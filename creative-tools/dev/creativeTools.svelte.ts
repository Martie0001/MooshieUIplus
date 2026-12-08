import { tick } from "svelte";
import { generation, EDIT_REFERENCE_SLOTS } from "./generation.svelte.js";
import { models } from "./models.svelte.js";
import { gallery, isVideoImage } from "./gallery.svelte.js";
import { progress } from "./progress.svelte.js";
import { generationTabs } from "./generationTabs.svelte.js";
import {
  uploadImageBytes,
  checkNodeAvailable,
  getModels,
  generateControlnetPreprocessorPreview,
  getHistory,
} from "../utils/api.js";
import { checkStyleTransferNodesReady } from "../utils/styleTransferNodes.js";
import {
  imageUrlToPngBytes,
  loadOutputImageForGenerationInput,
} from "../utils/galleryActions.js";
import {
  prepareOutpaint,
  type OutpaintDirection,
  type OutpaintAmountUnit,
  type OutpaintLayout,
} from "../utils/creativeOutpaint.js";
import { getPresetModel } from "../config/controlnet-presets.js";
import {
  planReferenceHandoff,
  checkCreativeIPAdapter,
  REFERENCE_KINDS,
  REFERENCE_LABELS,
  type ReferenceKind,
  type ReferenceSettings,
} from "../utils/creativeReference.js";
import {
  MAX_INPUT_PIXELS_INPAINT,
  normalizeGenerationInputBytes,
} from "../utils/editImagePreparation.js";
import { submitGeneration } from "../utils/generationSubmit.js";
import {
  blobBytes,
  context as creativeRasterContext,
  loadRaster,
  raster,
  rasterBlob,
  type CreativeAsset,
  type CreativeAssetPicker,
  type CreativeImageTarget,
} from "../utils/creativeRaster.js";
import type { GenerationParams, OutputImage } from "../types/index.js";

export type CreativeTool =
  | "reference"
  | "outpaint"
  | "pose"
  | "postprocess"
  | "comic"
  | "cutout"
  | "composite";

export interface CreativeReferenceEntry {
  name: string;
  previewUrl: string;
  blob: Blob;
  width: number;
  height: number;
  workerId: number | null;
}

export interface CreativeHandoffRequest {
  id: number;
  image: OutputImage;
  tool: CreativeTool;
  kind?: ReferenceKind;
}

export type CreativePickerTarget = {
  tool: CreativeTool;
  kind?: ReferenceKind;
  receive?: (asset: CreativeAsset) => Promise<void>;
};

export type CreativeAssetHandoff = {
  id: number;
  tool: "cutout" | "composite" | "comic";
  asset: CreativeAsset;
};

/**
 * Controller store for Creative Tools workspace state, reference/source loading,
 * and detached ComfyUI execution. Extracted from GenerationPage.svelte so
 * Creative Tools can evolve without colliding with upstream page updates.
 */
export class CreativeToolsController {
  open = $state(false);
  mounted = $state(false);
  tool = $state<CreativeTool>("outpaint");
  source = $state<OutputImage | null>(null);
  localUrl = $state<string | null>(null);
  localBytes = $state.raw<number[] | null>(null);
  outpaintBytes = $state.raw<number[] | null>(null);
  sourceSize = $state<{ width: number; height: number } | null>(null);
  sourceLoading = $state(false);
  busy = $state(false);
  error = $state<string | null>(null);
  jobId = $state<string | null>(null);
  result = $state<OutputImage | null>(null);
  resultTool = $state<CreativeTool | null>(null);
  references = $state<Record<ReferenceKind, CreativeReferenceEntry | null>>({
    character: null,
    outfit: null,
    style: null,
  });
  referenceUploading = $state<ReferenceKind | null>(null);
  referencePickTarget = $state<ReferenceKind>("character");
  picker = $state<CreativePickerTarget | null>(null);
  assetHandoff = $state.raw<CreativeAssetHandoff | null>(null);

  private disposed = false;
  private requestId = 0;
  private referenceEpoch: Record<ReferenceKind, number> = {
    character: 0,
    outfit: 0,
    style: 0,
  };
  private lastReferencePrompt = "";
  private lastHandoffId = 0;

  get localBackend(): boolean {
    return !generation.isNovelAi && !generation.isComfyPartner && !models.targetIsRemote;
  }

  get hasImage(): boolean {
    return this.source !== null || this.localBytes !== null;
  }

  get sourceUrl(): string | null {
    return this.localUrl || this.source?.thumbnailUrl || this.source?.url || null;
  }

  get resultUrl(): string | null {
    return this.resultTool === this.tool
      ? (this.result?.url || this.result?.thumbnailUrl || this.result?.fullImageUrl || null)
      : null;
  }

  get pickerTitle(): string {
    return this.picker?.kind
      ? `選擇${REFERENCE_LABELS[this.picker.kind]}`
      : "選擇來源圖片";
  }

  private requireLocalBackend(): void {
    if (!this.localBackend) {
      throw new Error("此創作工具的 AI 處理需要本機 ComfyUI；遠端 GPU 請使用原生生成工具。");
    }
  }

  openTool(tool: CreativeTool): void {
    this.tool = tool;
    this.open = true;
    this.mounted = true;
  }

  selectTool(tool: CreativeTool): void {
    this.tool = tool;
    this.error = null;
  }

  close(): void {
    this.open = false;
  }

  handleHandoff(request: CreativeHandoffRequest | null): void {
    if (!request || request.id === this.lastHandoffId) return;
    this.lastHandoffId = request.id;
    if (request.tool === "reference") {
      this.selectReference(
        request.image,
        request.kind ?? (generation.modelFamily === "anima" ? "style" : "character"),
      );
    } else {
      this.selectSource(request.image, request.tool);
    }
  }

  clearReference(kind: ReferenceKind): void {
    ++this.referenceEpoch[kind];
    const old = this.references[kind];
    if (old) URL.revokeObjectURL(old.previewUrl);
    this.references[kind] = null;
    if (this.referenceUploading === kind) this.referenceUploading = null;
  }

  copyReference(from: ReferenceKind, to: ReferenceKind): void {
    const source = this.references[from];
    if (!source || from === to || this.busy || this.referenceUploading) return;
    this.clearReference(to);
    this.references[to] = {
      ...source,
      previewUrl: URL.createObjectURL(source.blob),
    };
    this.error = null;
  }

  async loadReference(kind: ReferenceKind, loadBytes: () => Promise<number[]>): Promise<boolean> {
    if (this.busy || this.referenceUploading || this.disposed) return false;
    if (!this.localBackend) {
      this.error = "參考圖交接需要本機 ComfyUI。";
      return false;
    }
    const workerId = generation.targetWorker;
    const epoch = ++this.referenceEpoch[kind];
    this.referenceUploading = kind;
    this.error = null;
    let previewUrl: string | null = null;
    try {
      const bytes = await loadBytes();
      if (epoch !== this.referenceEpoch[kind] || this.disposed) return false;
      const normalized = await normalizeGenerationInputBytes(
        bytes,
        `creative_reference_${kind}.png`,
      );
      previewUrl = normalized.previewUrl;
      if (epoch !== this.referenceEpoch[kind] || this.disposed) return false;
      const uploaded = await uploadImageBytes(
        normalized.bytes,
        `creative_reference_${kind}_${Date.now()}.png`,
        false,
        workerId,
      );
      if (epoch !== this.referenceEpoch[kind] || this.disposed) return false;
      if (!this.localBackend || generation.targetWorker !== workerId) {
        throw new Error("目標 GPU 已變更，請重新選擇參考圖。");
      }
      const old = this.references[kind];
      if (old) URL.revokeObjectURL(old.previewUrl);
      this.references[kind] = {
        name: uploaded.name,
        blob: normalized.previewBlob,
        previewUrl: normalized.previewUrl,
        width: normalized.width,
        height: normalized.height,
        workerId,
      };
      previewUrl = null; // Adopted by references.
      return true;
    } catch (e) {
      if (epoch === this.referenceEpoch[kind]) {
        this.error = e instanceof Error ? e.message : String(e);
      }
      return false;
    } finally {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (epoch === this.referenceEpoch[kind]) this.referenceUploading = null;
    }
  }

  pickReference(kind: ReferenceKind): void {
    this.referencePickTarget = kind;
    this.tool = "reference";
    this.open = true;
    this.mounted = true;
    this.picker = { tool: "reference", kind };
  }

  selectReference(image: OutputImage, kind: ReferenceKind = this.referencePickTarget): void {
    if (isVideoImage(image) || generation.mode === "video") {
      gallery.showToast("參考圖工具只支援靜態圖片，請先切換至圖片生圖模式。", "warning");
      return;
    }
    if (this.busy || this.referenceUploading) {
      gallery.showToast("創作工具正在處理，請稍後再更換參考圖。", "error");
      return;
    }
    this.referencePickTarget = kind;
    this.tool = "reference";
    this.open = true;
    this.mounted = true;
    void this.loadReference(kind, async () =>
      (await loadOutputImageForGenerationInput(image, `creative_reference_${kind}.png`)).bytes,
    );
  }

  async referenceLocal(kind: ReferenceKind, file: File): Promise<boolean> {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      this.error = "參考圖僅接受 PNG、JPEG 或 WebP";
      return false;
    }
    return this.loadReference(kind, async () => {
      // Decode every accepted format to actual PNG bytes before uploading under a .png name.
      const objectUrl = URL.createObjectURL(file);
      try {
        return await imageUrlToPngBytes(objectUrl);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    });
  }

  referenceFromSource(kind: ReferenceKind): void {
    if (this.busy || this.sourceLoading || this.referenceUploading) return;
    const source = this.source;
    const bytes = this.localBytes;
    if (!source && !bytes) return;
    void this.loadReference(
      kind,
      async () =>
        bytes ??
        (await loadOutputImageForGenerationInput(source!, "creative_reference_source.png")).bytes,
    );
  }

  loadSourceImage = async (): Promise<Blob> => {
    if (this.busy || this.sourceLoading) throw new Error("圖片仍在處理");
    const source = this.source;
    const bytes =
      this.localBytes ??
      (source
        ? (await loadOutputImageForGenerationInput(source, "creative_comic_source.png")).bytes
        : null);
    if (!bytes) throw new Error("尚未選擇工作區圖片");
    return new Blob([new Uint8Array(bytes)], { type: "image/png" });
  };

  useResult(tool: CreativeTool): void {
    if (this.busy || this.sourceLoading || !this.result) return;
    this.selectSource(this.result, tool);
  }

  // Adopt the actual rendered PNG directly into the shared workspace without
  // writing to the gallery, modifying generation settings, or flattening alpha.
  sendImage = async (image: Blob, target: CreativeImageTarget): Promise<void> => {
    if (this.busy || this.sourceLoading || this.referenceUploading || this.disposed) {
      throw new Error("創作工具正在處理，請稍後再試");
    }
    if (target !== "outpaint" && target !== "postprocess") {
      throw new Error("不支援的工作區傳遞目標");
    }
    this.busy = true;
    this.error = null;
    let nextUrl: string | null = null;
    try {
      const normalized = await normalizeGenerationInputBytes(
        await blobBytes(image),
        "creative_transfer.png",
        MAX_INPUT_PIXELS_INPAINT,
      );
      nextUrl = normalized.previewUrl;
      if (this.disposed) throw new Error("工作區已關閉");
      ++this.requestId;
      this.assetHandoff = null;
      if (this.localUrl) URL.revokeObjectURL(this.localUrl);
      this.localUrl = nextUrl;
      nextUrl = null;
      this.localBytes = normalized.bytes;
      this.outpaintBytes = normalized.bytes;
      this.source = null;
      this.sourceSize = { width: normalized.width, height: normalized.height };
      this.result = null;
      this.resultTool = null;
      this.tool = target;
      this.open = true;
      this.mounted = true;
    } finally {
      if (nextUrl) URL.revokeObjectURL(nextUrl);
      this.busy = false;
    }
  };

  async applyReference(
    settings: ReferenceSettings,
    targetTab: "new" | "current" = "new",
  ): Promise<void> {
    if (this.busy || this.referenceUploading) return;
    if (!this.localBackend || !generation.checkpoint) {
      this.error = "請先選擇本地 ComfyUI 模型";
      return;
    }
    const handoffTab = generationTabs.activeId;
    const handoffCheckpoint = generation.checkpoint;
    const handoffFamily = generation.modelFamily;
    const handoffWorker = generation.targetWorker;
    const prepareHandoffTab = () => {
      if (
        !this.localBackend ||
        generation.targetWorker !== handoffWorker ||
        generationTabs.activeId !== handoffTab ||
        generation.checkpoint !== handoffCheckpoint ||
        generation.modelFamily !== handoffFamily
      ) {
        throw new Error("目前工作分頁或模型已變更，請重新確認參考配置。");
      }
      if (targetTab === "new") generationTabs.newTab();
    };
    const names = {
      character: this.references.character?.name ?? null,
      outfit: this.references.outfit?.name ?? null,
      style: this.references.style?.name ?? null,
    };
    this.busy = true;
    this.error = null;
    try {
      const plan = planReferenceHandoff(generation.modelFamily, names, settings);
      const primary = this.references[plan.ordered[0]];
      if (!primary) throw new Error("參考圖片未載入");
      if (plan.ordered.some((kind) => this.references[kind]?.workerId !== handoffWorker)) {
        throw new Error("目標 GPU 已變更，請重新選擇參考圖片。");
      }
      if (plan.route === "qwen_edit") {
        prepareHandoffTab();
        const previousMode = generation.mode;
        const previousModePrompt = generation.positivePrompt;
        generation.mode = "image_edit";
        await tick();
        const next = Array<string | null>(EDIT_REFERENCE_SLOTS).fill(null);
        plan.ordered.forEach((kind, index) => {
          next[index] = this.references[kind]!.name;
        });
        generation.editReferenceImages = next;
        generation.width = Math.max(16, Math.round(primary.width / 16) * 16);
        generation.height = Math.max(16, Math.round(primary.height / 16) * 16);
        // Update only a preamble previously applied by this tool, not arbitrary prompt text.
        const previous = this.lastReferencePrompt;
        const current =
          generation.positivePrompt ||
          (previousMode !== "image_edit" ? previousModePrompt : "");
        const userPrompt =
          previous && current.startsWith(previous + "\n")
            ? current.slice(previous.length + 1)
            : current === previous
              ? ""
              : current;
        generation.positivePrompt = [plan.instructions, userPrompt].filter(Boolean).join("\n");
        this.lastReferencePrompt = plan.instructions;
      } else if (plan.route === "anima_style") {
        if (targetTab === "current" && generation.controlnetEnabled) {
          throw new Error("Anima 風格轉換不能與 ControlNet 姿勢並用；請使用新分頁，或先停用目前分頁的姿勢控制。");
        }
        if (!(await checkStyleTransferNodesReady())) {
          throw new Error(
            "Anima 風格轉換需要 Untwisting RoPE 與 ImageScaleToTotalPixelsX 節點，尚未確認可用",
          );
        }
        if (targetTab === "current" && generation.controlnetEnabled) {
          throw new Error("目前分頁已啟用 ControlNet；請改用新分頁。");
        }
        prepareHandoffTab();
        if (targetTab === "new" || generation.mode !== "txt2img") {
          generation.mode = "txt2img";
          await tick();
        }
        generation.styleReferenceImage = primary.name;
        generation.styleTransferLowScaleEnd = 1 + settings.style.strength / 200;
        generation.styleTransferEnabled = true;
        generation.styleRefEnabled = false;
        generation.guideImageEnabled = false;
        generation.controlnetEnabled = false;
        generation.upscaleEnabled = false;
        generation.facefixEnabled = false;
        if (!["euler_ancestral", "euler_a"].includes(generation.samplerName)) {
          generation.samplerName = "euler_ancestral";
        }
      } else {
        if (
          plan.route === "anima_character" &&
          !(await checkNodeAvailable("AnimaRefAdapter"))
        ) {
          throw new Error("尚未偵測到 AnimaRefAdapter 節點；請先確認原生 Anima 角色參考依賴");
        }
        if (
          plan.route === "anima_character" &&
          !models.loras.some((name) => name.endsWith("anima_ref_adapter_v2_r64.safetensors"))
        ) {
          throw new Error(
            "尚未找到 Anima Reference Adapter v2 LoRA；請先在原生風格參考區安裝，然後重試",
          );
        }
        if (plan.route === "sdxl_adapter") {
          const adapter = await checkCreativeIPAdapter(
            handoffFamily,
            checkNodeAvailable,
            getModels,
          );
          if (!adapter.ready) throw new Error(adapter.message);
        }
        prepareHandoffTab();
        if (
          targetTab === "new" ||
          generation.mode === "video" ||
          generation.mode === "image_edit"
        ) {
          generation.mode = "txt2img";
          await tick();
        }
        generation.styleRefImage = primary.name;
        generation.styleRefImage2 = null;
        generation.styleRefEnabled = true;
        generation.styleTransferEnabled = false;
        generation.guideImageEnabled = false;
        if (plan.route === "anima_character") {
          generation.animaRefMethod = "anima_ref_adapter";
          generation.animaRefGuidance = 1 + settings.character.strength * 0.09;
        } else {
          generation.styleRefStrength = plan.nativeStrength ?? 0.6;
          generation.styleRefWeightType =
            plan.ordered[0] === "style" ? "style transfer" : "linear";
        }
      }
      generation.saveSettings();
      this.open = false;
      const targetLabel = targetTab === "current" ? "目前生圖分頁" : "新的生圖分頁";
      gallery.showToast(
        `08 參考圖片已帶入${targetLabel}；` +
          (targetTab === "current"
            ? (plan.route === "anima_style"
              ? "Anima 風格轉換已啟用，姿勢、導引圖、放大及臉修不並用；請確認設定後按「生成」。"
              : plan.route === "qwen_edit"
                ? "已更新參考圖片與編輯指令，請確認目前分頁設定後按「生成」。"
                : "請確認目前分頁的提示詞及參考設定後按「生成」。")
            : "原工作分頁保留，確認設定後按「生成」。"),
        "success",
      );
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.busy = false;
    }
  }

  private async readSourceSize(
    image: OutputImage | null,
    localBytes: number[] | null,
    assetTool?: "cutout" | "composite" | "comic",
  ): Promise<void> {
    const requestId = ++this.requestId;
    this.assetHandoff = null;
    this.sourceSize = null;
    this.outpaintBytes = null;
    this.sourceLoading = true;
    try {
      const bytes =
        localBytes ??
        (await loadOutputImageForGenerationInput(image!, "creative_outpaint_source.png")).bytes;
      const normalized = await normalizeGenerationInputBytes(
        bytes,
        "creative_outpaint_source.png",
        MAX_INPUT_PIXELS_INPAINT,
      );
      // Outpainting and the dimensions preview must use identical normalized pixels.
      // Large sources are capped by the existing inpaint limit (4MP), not img2img's 1MP.
      URL.revokeObjectURL(normalized.previewUrl);
      if (requestId !== this.requestId) return;
      this.outpaintBytes = normalized.bytes;
      this.sourceSize = { width: normalized.width, height: normalized.height };
      if (assetTool) {
        this.assetHandoff = {
          id: requestId,
          tool: assetTool,
          asset: { name: image?.filename || "工作區圖片", image: normalized.previewBlob },
        };
      }
    } catch (error) {
      if (requestId === this.requestId) {
        this.error = error instanceof Error ? error.message : String(error);
      }
    } finally {
      if (requestId === this.requestId) this.sourceLoading = false;
    }
  }

  selectSource(image: OutputImage, tool: CreativeTool): void {
    if (isVideoImage(image) || generation.mode === "video") {
      gallery.showToast("創作工具只支援靜態圖片，請先切換至圖片生圖模式。", "warning");
      return;
    }
    if (this.busy || this.referenceUploading) {
      gallery.showToast("創作工具正在處理，請在本次工作完成後更換圖片。", "error");
      return;
    }
    this.result = null;
    this.resultTool = null;
    if (this.localUrl) URL.revokeObjectURL(this.localUrl);
    this.localUrl = null;
    this.localBytes = null;
    this.source = image;
    this.tool = tool;
    this.error = null;
    this.open = true;
    this.mounted = true;
    void this.readSourceSize(
      image,
      null,
      tool === "cutout" || tool === "composite" || tool === "comic" ? tool : undefined,
    );
  }

  async selectLocal(file: File): Promise<void> {
    if (this.busy || this.referenceUploading) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      this.error = "請選擇 PNG、JPEG 或 WebP 圖片。";
      return;
    }
    this.busy = true;
    this.error = null;
    const localUrl = URL.createObjectURL(file);
    try {
      const bytes = await imageUrlToPngBytes(localUrl);
      if (this.localUrl) URL.revokeObjectURL(this.localUrl);
      this.localUrl = localUrl;
      this.localBytes = bytes;
      this.source = null;
      this.result = null;
      this.resultTool = null;
      void this.readSourceSize(null, bytes);
    } catch (error) {
      URL.revokeObjectURL(localUrl);
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.busy = false;
    }
  }

  /** Run only the selected image tool using a detached native generation request.
   * The user's current work tab, model settings, and canvas stay intact.
   */
  private buildImageParams(overrides: Partial<GenerationParams>): GenerationParams {
    this.requireLocalBackend();
    if (generation.mode === "video" || !generation.checkpoint) {
      throw new Error("請先選擇本地 ComfyUI 圖片模型。");
    }
    return generation.toParams({
      outsidePausedRun: true,
      includeConditioningRegions: false,
      overrides: {
        batch_size: 1,
        input_image: null,
        mask_image: null,
        grow_mask_by: 0,
        outpaint_top: 0,
        outpaint_bottom: 0,
        outpaint_left: 0,
        outpaint_right: 0,
        refine_only: false,
        upscale_enabled: false,
        facefix_enabled: false,
        save_pre_upscale_image: false,
        controlnet: null,
        style_ref_enabled: false,
        style_transfer_enabled: false,
        guide_image_enabled: false,
        positive_regions: [],
        detail_segments: [],
        edit_reference_images: [],
        moody_moss_hd: false,
        moody_moss: undefined,
        transparent_background: false,
        self_correction: false,
        ...overrides,
      },
    });
  }

  private async runImageJob(
    params: GenerationParams,
    tool: "outpaint" | "postprocess" | "cutout" | "composite",
  ): Promise<void> {
    if (this.disposed) return;
    this.requireLocalBackend();
    if ((params.target_worker ?? null) !== generation.targetWorker) {
      throw new Error("目標 GPU 已變更，請重新執行創作工具。");
    }
    const id = await submitGeneration(params);
    this.jobId = id;
    let leftQueueAt = 0;
    while (!this.disposed) {
      const pending = progress.pendingPrompts.some((p) => p.promptId === id);
      if (!pending && progress.takeFailed(id)) {
        throw new Error("本次工作執行失敗，請查看原生生成佇列。原圖已保留。");
      }
      const image = gallery.sessionImages.find((i) => i.prompt_id === id && !isVideoImage(i));
      if (image && !pending) {
        this.result = image;
        this.resultTool = tool;
        gallery.showToast(
          ({
            outpaint: "擴圖完成",
            postprocess: "後製完成",
            cutout: "局部重繪完成",
            composite: "AI 融合完成",
          })[tool],
          "success",
        );
        return;
      }
      if (pending) leftQueueAt = 0;
      else if (!leftQueueAt) leftQueueAt = Date.now();
      else if (Date.now() - leftQueueAt > 60_000) {
        throw new Error("未收到本次工作的圖片結果，請查看生成佇列及圖庫。");
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 300));
    }
  }

  async runOutpaint(
    direction: OutpaintDirection,
    amount: number,
    unit: OutpaintAmountUnit,
    denoise: number,
    feather: number,
    layout?: OutpaintLayout,
    prompt = "",
  ): Promise<void> {
    if ((!this.source && !this.localBytes) || this.busy || this.sourceLoading) return;
    if (!this.outpaintBytes || !this.sourceSize) {
      this.error = "尚未取得來源圖片尺寸，無法計算延伸範圍";
      return;
    }
    this.busy = true;
    this.error = null;
    try {
      const params = this.buildImageParams({ mode: "inpainting", denoise });
      if (prompt.trim()) params.positive_prompt = prompt.trim();
      const prepared = await prepareOutpaint(
        this.outpaintBytes,
        direction,
        amount,
        unit,
        feather,
        layout,
      );
      const unique = Date.now();
      const input = await uploadImageBytes(
        prepared.imageBytes,
        `creative_outpaint_${unique}.png`,
        false,
        params.target_worker ?? null,
      );
      const mask = await uploadImageBytes(
        prepared.maskBytes,
        `creative_outpaint_mask_${unique}.png`,
        false,
        params.target_worker ?? null,
      );
      Object.assign(params, {
        input_image: input.name,
        mask_image: mask.name,
        width: prepared.imageWidth,
        height: prepared.imageHeight,
      });
      await this.runImageJob(params, "outpaint");
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.jobId = null;
      this.busy = false;
    }
  }

  async runRasterInpaint(
    tool: "cutout" | "composite",
    image: Blob,
    mask: Blob,
    denoise: number,
    prompt: string,
  ): Promise<void> {
    if (this.busy || this.sourceLoading) throw new Error("目前有其他創作工具工作正在執行");
    this.busy = true;
    this.error = null;
    this.result = null;
    this.resultTool = null;
    try {
      const params = this.buildImageParams({
        mode: "inpainting",
        denoise: Math.max(0.1, Math.min(1, denoise)),
      });
      if (prompt.trim()) params.positive_prompt = prompt.trim();
      const source = await loadRaster(image);
      const sourceMask = await loadRaster(mask, source);
      // Inpaint inputs must match exactly and respect the existing 8-pixel grid.
      const width = Math.max(8, Math.floor(source.width / 8) * 8);
      const height = Math.max(8, Math.floor(source.height / 8) * 8);
      const alignedImage = raster(width, height);
      const alignedMask = raster(width, height);
      creativeRasterContext(alignedImage).drawImage(source, 0, 0, width, height);
      creativeRasterContext(alignedMask).drawImage(sourceMask, 0, 0, width, height);
      const unique =
        crypto.randomUUID?.() ??
        Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
      const input = await uploadImageBytes(
        await blobBytes(await rasterBlob(alignedImage)),
        "creative_" + unique + ".png",
        false,
        params.target_worker ?? null,
      );
      const uploadedMask = await uploadImageBytes(
        await blobBytes(await rasterBlob(alignedMask)),
        "creative_mask_" + unique + ".png",
        false,
        params.target_worker ?? null,
      );
      Object.assign(params, {
        input_image: input.name,
        mask_image: uploadedMask.name,
        width,
        height,
      });
      await this.runImageJob(params, tool);
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      this.jobId = null;
      this.busy = false;
    }
  }

  detectPose = async (): Promise<string> => {
    if ((!this.source && !this.localBytes) || this.sourceLoading || !this.outpaintBytes) {
      throw new Error("請先選擇照片並等待載入完成");
    }
    if (this.busy) throw new Error("目前有其他 creative-tools 操作正在執行");
    this.requireLocalBackend();
    const workerId = generation.targetWorker;
    this.busy = true;
    this.error = null;
    try {
      const nodes = await Promise.all([
        checkNodeAvailable("OpenposePreprocessor", ["image"], workerId),
        checkNodeAvailable("PreviewAny", ["source"], workerId),
      ]);
      if (!nodes.every(Boolean)) {
        throw new Error("缺少 OpenposePreprocessor 或 PreviewAny 節點，無法取得實際關節座標");
      }
      const uploaded = await uploadImageBytes(
        this.outpaintBytes,
        `creative_pose_photo_${Date.now()}.png`,
        false,
        workerId,
      );
      if (!this.localBackend || generation.targetWorker !== workerId) {
        throw new Error("目標 GPU 已變更，請重新辨識照片。");
      }
      const { prompt_id } = await generateControlnetPreprocessorPreview(
        uploaded.name,
        "OpenposePreprocessor",
        workerId,
      );
      for (let attempt = 0; attempt < 120; attempt++) {
        await new Promise<void>((resolve) => setTimeout(resolve, 1000));
        const history = await getHistory(prompt_id);
        const result = history[prompt_id] as
          | {
              status?: { status_str?: string };
              outputs?: Record<string, { text?: unknown; openpose_json?: unknown }>;
            }
          | undefined;
        if (!result) continue;
        if (result.status?.status_str === "error") {
          throw new Error("ComfyUI OpenPose 辨識失敗，請檢查 ComfyUI 錯誤訊息");
        }
        for (const output of Object.values(result.outputs ?? {})) {
          for (const candidate of [output?.text, output?.openpose_json]) {
            if (!Array.isArray(candidate)) continue;
            const text = candidate.find((item): item is string => typeof item === "string");
            if (text) return text;
          }
        }
        throw new Error("OpenPose 工作已完成，但未取得可編輯的關節資料");
      }
      throw new Error("等待照片關節辨識逾時，請確認 ComfyUI 執行狀態");
    } finally {
      this.busy = false;
    }
  };

  applyPose = async (
    bytes: number[],
    strength = 1,
    targetTab: "new" | "current" = "new",
  ): Promise<void> => {
    if (this.busy) return;
    this.error = null;
    const family = generation.modelFamily;
    const handoffTab = generationTabs.activeId;
    const handoffCheckpoint = generation.checkpoint;
    const handoffWorker = generation.targetWorker;
    if (
      !this.localBackend ||
      !generation.checkpoint ||
      !["anima", "illustrious", "sdxl", "pony", "kolors", "sd15"].includes(family)
    ) {
      this.error = "目前選擇的模型不支援已確認的原生 OpenPose ControlNet 路徑";
      return;
    }
    const entry = getPresetModel("openpose", family);
    const installed = family === "anima" ? models.modelPatches : models.controlnetModels;
    if (!entry || !installed.includes(entry.filename)) {
      this.error = `未安裝相容的姿勢控制權重：${entry?.filename ?? "未知"}`;
      return;
    }
    this.busy = true;
    try {
      const checks =
        family === "anima"
          ? [
              checkNodeAvailable("ModelPatchLoader"),
              checkNodeAvailable("AnimaLLLiteApply", ["model_patch"]),
            ]
          : [
              checkNodeAvailable("ControlNetLoader"),
              checkNodeAvailable("ControlNetApplyAdvanced"),
            ];
      if (!(await Promise.all(checks)).every(Boolean)) {
        throw new Error("缺少適用於目前模型的姿勢控制節點");
      }
      const uploaded = await uploadImageBytes(
        bytes,
        `creative_pose_${Date.now()}.png`,
        false,
        handoffWorker,
      );
      if (
        !this.localBackend ||
        generation.targetWorker !== handoffWorker ||
        generationTabs.activeId !== handoffTab ||
        generation.checkpoint !== handoffCheckpoint ||
        generation.modelFamily !== family
      ) {
        throw new Error("目前工作分頁或模型已變更，請重新確認姿勢配置。");
      }
      if (targetTab === "new") {
        generationTabs.newTab();
        generation.mode = "txt2img";
        await tick();
      } else if (generation.mode === "video" || generation.mode === "image_edit") {
        generation.mode = "txt2img";
        await tick();
      }
      generation.controlnetMode = "custom";
      generation.controlnetPreset = null;
      generation.controlnetModel = entry.filename;
      generation.controlnetPreprocessor = null; // Skeleton pixels are already OpenPose output.
      generation.controlnetImage = uploaded.name;
      generation.controlnetEnabled = true;
      generation.controlnetStrength = Math.max(
        0.1,
        Math.min(1, Number.isFinite(strength) ? strength : 1),
      );
      generation.controlnetStartPercent = 0;
      generation.controlnetEndPercent = 1;
      generation.styleTransferEnabled = false;
      generation.saveSettings();
      this.open = false;
      const targetLabel = targetTab === "current" ? "目前分頁" : "新分頁";
      gallery.showToast(
        family === "anima"
          ? `22 骨架已套用至${targetLabel}的 Anima LLLite Pose；確認後按生成。`
          : `22 骨架已套用至${targetLabel}的原生 ControlNet；確認設定後按生成。`,
        "success",
      );
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.busy = false;
    }
  };

  async runPostprocess(
    facefix: boolean,
    upscale: boolean,
    overrides: Partial<GenerationParams> = {},
  ): Promise<void> {
    if ((!this.source && !this.localBytes) || this.busy || this.sourceLoading || (!facefix && !upscale)) {
      return;
    }
    this.busy = true;
    this.error = null;
    try {
      // The existing native refine-only graph loads the image directly and
      // runs the selected upscale/face pass, without a base img2img sampler.
      const params = this.buildImageParams({
        mode: "img2img",
        refine_only: true,
        upscale_enabled: upscale,
        facefix_enabled: facefix,
        ...overrides,
      });
      if (facefix && !(await checkNodeAvailable("MooshieFaceDetailer"))) {
        throw new Error("缺少臉部修復節點 MooshieFaceDetailer。");
      }
      if (upscale && params.upscale_method === "model") {
        if (!params.upscale_model || !models.upscaleModels.includes(params.upscale_model)) {
          throw new Error("目前設定的放大模型未安裝。請在後製工具選擇已安裝的模型。");
        }
        if (!(await checkNodeAvailable("UpscaleModelLoader"))) {
          throw new Error("缺少放大模型載入節點 UpscaleModelLoader。");
        }
      }
      if (upscale && params.upscale_method === "seedvr2") {
        if (
          !models.diffusionModels.some((name) =>
            name.endsWith("seedvr2_3b_int8_convrot.safetensors"),
          ) ||
          !models.vaes.some((name) => name.endsWith("seedvr2_ema_vae_fp16.safetensors"))
        ) {
          throw new Error("缺少 SeedVR2 diffusion model 或 VAE；不會自動下載。");
        }
        if (
          !(
            await Promise.all([
              checkNodeAvailable("SeedVR2Preprocess"),
              checkNodeAvailable("SeedVR2Conditioning"),
              checkNodeAvailable("SeedVR2PostProcessing"),
            ])
          ).every(Boolean)
        ) {
          throw new Error("缺少 SeedVR2 後製節點。");
        }
      }
      if (facefix) {
        const detector = params.facefix_detector ?? "Anzhc Face seg 640 v4 y11n.pt";
        if (!models.ultralyticsModels.includes(detector)) {
          // Reuse a known installed default only when the user has not selected a detector.
          const fallback =
            !params.facefix_detector && models.ultralyticsModels.includes("face_yolov8n.pt")
              ? "face_yolov8n.pt"
              : null;
          if (!fallback) {
            throw new Error(
              `缺少臉部偵測模型：${detector}。請在後製工具選擇已安裝的臉部偵測模型。`,
            );
          }
          params.facefix_detector = fallback;
        }
      }
      const source =
        this.localBytes ??
        (await loadOutputImageForGenerationInput(this.source!, "creative_postprocess.png")).bytes;
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(source)]));
      try {
        params.width = bitmap.width;
        params.height = bitmap.height;
      } finally {
        bitmap.close();
      }
      const uploaded = await uploadImageBytes(
        source,
        `creative_postprocess_${Date.now()}.png`,
        false,
        params.target_worker ?? null,
      );
      params.input_image = uploaded.name;
      await this.runImageJob(params, "postprocess");
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.jobId = null;
      this.busy = false;
    }
  }

  revealGallery = (): void => {
    if (this.busy || this.sourceLoading) return;
    this.picker = { tool: this.tool };
  };

  revealAsset: CreativeAssetPicker = (receive) => {
    if (this.busy || this.sourceLoading) return;
    this.picker = { tool: this.tool, receive };
  };

  async chooseGalleryImage(images: OutputImage[]): Promise<void> {
    const target = this.picker;
    const selected = images[0];
    if (!target || !selected) return;
    this.picker = null;
    if (target.receive) {
      this.busy = true;
      this.error = null;
      let asset: CreativeAsset;
      try {
        const loaded = await loadOutputImageForGenerationInput(selected, "creative_asset.png");
        asset = {
          name: selected.filename || "圖庫圖片",
          image: new Blob([new Uint8Array(loaded.bytes)]),
        };
      } catch (error) {
        this.error = error instanceof Error ? error.message : String(error);
        return;
      } finally {
        this.busy = false;
      }
      await tick();
      if (!this.disposed) await target.receive(asset);
    } else if (target.tool === "reference") {
      this.selectReference(selected, target.kind);
    } else {
      this.selectSource(selected, target.tool);
    }
  }

  consumeAssetHandoff = (id: number): void => {
    if (this.assetHandoff?.id === id) this.assetHandoff = null;
  };

  dispose(): void {
    this.disposed = true;
    ++this.requestId;
    if (this.localUrl) URL.revokeObjectURL(this.localUrl);
    for (const kind of REFERENCE_KINDS) this.clearReference(kind);
  }
}
