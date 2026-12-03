<script lang="ts">
  import {
    calculateOutpaintGeometry, calculateOutpaintLayout, outpaintAspectTarget,
    type OutpaintLayout,
    type OutpaintDirection,
    type OutpaintAmountUnit,
    type OutpaintGeometry,
  } from "../../utils/creativeOutpaint.js";

  import {
    REFERENCE_KINDS, REFERENCE_LABELS, planReferenceHandoff, checkCreativeIPAdapter,
    type ReferenceKind, type ReferenceSettings,
  } from "../../utils/creativeReference.js";
  import { checkNodeAvailable, getModels } from "../../utils/api.js";
  import { untrack, tick } from "svelte";
  import { extractScaleFromModel } from "../../utils/upscalers.js";
  import type { GenerationParams } from "../../types/index.js";
  import { checkStyleTransferNodesReady } from "../../utils/styleTransferNodes.js";
  import { models } from "../../stores/models.svelte.js";
  import { generation } from "../../stores/generation.svelte.js";
  import { getPresetModel } from "../../config/controlnet-presets.js";
  import CreativePoseEditor from "./CreativePoseEditor.svelte";
  import CreativeComicEditor from "./CreativeComicEditor.svelte";
  import CreativeCutoutEditor from "./CreativeCutoutEditor.svelte";
  import CreativeCompositeEditor from "./CreativeCompositeEditor.svelte";
  import CreativeAdjustEditor from "./CreativeAdjustEditor.svelte";
  import type { CreativeAsset, CreativeAssetPicker, CreativeInpaint, CreativeImageSender, CreativeImageTarget } from "../../utils/creativeRaster.js";

  type CreativeTool = "reference" | "outpaint" | "pose" | "postprocess" | "comic" | "cutout" | "composite";
  type ReferencePreview = { name: string; previewUrl: string } | null;
  interface Props {
    selected: CreativeTool;
    hasImage: boolean;
    sourceUrl?: string | null;
    sourceSize?: { width: number; height: number } | null;
    sourceLoading?: boolean;
    resultUrl?: string | null;
    jobId?: string | null;
    busy?: boolean;
    error?: string | null;
    modelName?: string;
    localBackend?: boolean;
    modelFamily?: string;
    referenceImages?: Record<ReferenceKind, ReferencePreview>;
    referenceUploading?: ReferenceKind | null;
    referencePickTarget?: ReferenceKind;
    onReferencePick: (kind: ReferenceKind) => void;
    onReferenceLocal: (kind: ReferenceKind, file: File) => Promise<boolean>;
    onReferenceCopy: (from: ReferenceKind, to: ReferenceKind) => void;
    onReferenceClear: (kind: ReferenceKind) => void;
    onReferenceSource: (kind: ReferenceKind) => void;
    onReferenceApply: (settings: ReferenceSettings, targetTab?: "new" | "current") => void;
    onSelect: (tool: CreativeTool) => void;
    onPickImage: () => void;
    onLocalImage: (file: File) => void;
    onOutpaint: (direction: OutpaintDirection, amount: number, unit: OutpaintAmountUnit, denoise: number, feather: number, layout?: OutpaintLayout, prompt?: string) => void;
    onNativeUpscale: (facefix: boolean, upscale: boolean, overrides: Partial<GenerationParams>) => void;
    onUseResult: (tool: CreativeTool) => void;
    loadSourceImage: () => Promise<Blob>;
    onPickAsset: CreativeAssetPicker;
    assetHandoff?: { id: number; tool: "cutout" | "composite" | "comic"; asset: CreativeAsset } | null;
    onSendImage?: CreativeImageSender;
    visible?: boolean;
    onAssetHandoffConsumed?: (id: number) => void;
    onCutoutInpaint: CreativeInpaint;
    onCompositeInpaint: CreativeInpaint;
    poseWidth: number;
    poseHeight: number;
    onPoseApply: (bytes: number[], strength: number, targetTab?: "new" | "current") => Promise<void>;
    onPoseDetect: () => Promise<string>;
    onClose: () => void;
  }

  let {
    selected, hasImage, sourceUrl = null, sourceSize = null, sourceLoading = false,
    resultUrl = null, jobId = null, busy = false, error = null, modelName = "", localBackend = true, modelFamily = "",
    referenceImages = { character: null, outfit: null, style: null },
    referenceUploading = null,
    onReferencePick, onReferenceLocal, onReferenceCopy, onReferenceClear, onReferenceApply, onReferenceSource,
    onSelect, onPickImage, onLocalImage, onOutpaint, onNativeUpscale, onUseResult, loadSourceImage, onClose,
    onPickAsset, assetHandoff = null, onAssetHandoffConsumed, onCutoutInpaint, onCompositeInpaint,
    onSendImage, visible = true,
    poseWidth, poseHeight, onPoseApply, onPoseDetect,
  }: Props = $props();

  const tools: { id: CreativeTool; title: string; description: string; icon: string }[] = [
    { id: "reference", title: "參考圖", description: "選擇角色、服裝或畫風圖片，套用到新的生圖分頁。", icon: "images" },
    { id: "outpaint", title: "圖片擴圖", description: "選擇方向及延伸範圍，保留原圖並生成新的畫面。", icon: "expand" },
    { id: "pose", title: "姿勢控制", description: "選擇預設姿勢或辨識照片，拖曳骨架後帶入生圖。", icon: "person" },
    { id: "postprocess", title: "圖片後製", description: "本地色彩調整、放大圖片與臉部修復。", icon: "sparkles" },
    { id: "comic", title: "漫畫製作", description: "選擇版型、放入圖片、加入對話，最後匯出。", icon: "panels" },
    { id: "cutout", title: "智慧去背", description: "自動分割主體，手動修正遮罩，輸出透明圖片。", icon: "cutout" },
    { id: "composite", title: "圖片合成", description: "疊放、移動及變形圖層，調整遮罩或進行 AI 融合。", icon: "layers" },
  ];
  let cutoutMounted = $state(false), compositeMounted = $state(false), comicMounted = $state(false);
  let cutoutEditor = $state<CreativeCutoutEditor>();
  let compositeEditor = $state<CreativeCompositeEditor>();
  let comicEditor = $state<CreativeComicEditor>();
  let handoffError = $state("");
  let handledAssetId = 0;
  const segmentationModels = $derived(models.targetIsRemote ? [] : models.ultralyticsModels.filter(name => /seg/i.test(name)));
  let cutoutNodeReady = $state<boolean | null>(null);
  $effect(() => {
    void dependencyRevision;
    void models.cacheScope;
    cutoutNodeReady = null;
    if (!visible || selected !== "cutout" || models.targetIsRemote || !models.inventoryReady || !segmentationModels.length) return;
    let cancelled = false;
    void checkNodeAvailable("MooshieFaceDetect").then(ready => {
      if (!cancelled) cutoutNodeReady = ready;
    }).catch(() => { if (!cancelled) cutoutNodeReady = false; });
    return () => { cancelled = true; };
  });
  const canRasterInpaint = $derived(localBackend && !!modelName && generation.mode !== "video");
  $effect(() => {
    if (selected === "cutout") cutoutMounted = true;
    if (selected === "composite") compositeMounted = true;
    if (selected === "comic") comicMounted = true;
  });
  $effect(() => {
    const request = assetHandoff;
    if (!request || request.id === handledAssetId || blocked || selected !== request.tool) return;
    const receive = request.tool === "cutout" && cutoutEditor
      ? () => cutoutEditor!.loadAsset(request.asset)
      : request.tool === "composite" && compositeEditor
        ? () => compositeEditor!.addAsset(request.asset)
        : request.tool === "comic" && comicEditor
          ? () => comicEditor!.receiveImage(request.asset.image) : null;
    if (!receive) return;
    handledAssetId = request.id;
    handoffError = "";
    void untrack(async () => {
      try {
        if (!await receive() && handledAssetId === request.id) handoffError = "圖片未送入目標工具；工作區來源仍保留，可再次使用。";
      } catch (error) {
        if (handledAssetId === request.id) handoffError = "圖片傳遞失敗：" + String(error);
      } finally { onAssetHandoffConsumed?.(request.id); }
    });
  });
  async function sendRasterImage(image: Blob, target: CreativeImageTarget) {
    handoffError = "";
    if (target === "cutout") {
      cutoutMounted = true;
      await tick();
      if (!cutoutEditor || !await cutoutEditor.loadAsset({ name: "合成圖片", image }))
        throw new Error("去背工具未載入圖片，原合成作品保留");
      onSelect(target);
    } else if (target === "comic") {
      comicMounted = true;
      await tick();
      if (!comicEditor || !await comicEditor.receiveImage(image))
        throw new Error("漫畫格未新增圖片，原作品保留");
      onSelect(target);
    } else if (target === "composite") {
      compositeMounted = true;
      await tick();
      if (!compositeEditor || !await compositeEditor.addAsset({ name: "工具傳入圖片", image }))
        throw new Error("合成工具未新增圖層，原作品保留");
      onSelect(target);
    } else {
      if (!onSendImage) throw new Error("未設定工作區圖片傳遞");
      await onSendImage(image, target);
    }
  }
  async function addCutoutToComposite(asset: CreativeAsset) {
    compositeMounted = true;
    await tick();
    if (!compositeEditor || !await compositeEditor.addAsset(asset)) throw new Error("合成圖層未新增，請確認畫布容量");
    onSelect("composite");
  }
  async function editCompositeMask(asset: CreativeAsset, apply: (updated: CreativeAsset) => Promise<void>) {
    cutoutMounted = true;
    await tick();
    if (!cutoutEditor || !await cutoutEditor.loadAsset(asset, async updated => {
      await apply(updated);
      onSelect("composite");
    })) return false;
    onSelect("cutout");
    return true;
  }
  const activeTool = $derived(tools.find(tool => tool.id === selected)!);
  const directions: { id: OutpaintDirection; title: string }[] = [
    { id: "top", title: "上" }, { id: "bottom", title: "下" },
    { id: "left", title: "左" }, { id: "right", title: "右" }, { id: "all", title: "四周" },
  ];

  let direction = $state<OutpaintDirection>("right");
  let unit = $state<OutpaintAmountUnit>("percent");
  let percent = $state(25);
  let pixels = $state(256);
  let outpaintDenoise = $state(1);
  let outpaintFeather = $state(32);
  let outpaintPrompt = $state("");
  let referenceTargetTab = $state<"new" | "current">("new");
  let layoutMode = $state<"simple" | "target" | "edges">("simple");
  let targetWidth = $state(1024);
  let targetHeight = $state(1024);
  let horizontalAnchor = $state<"left" | "center" | "right">("center");
  let verticalAnchor = $state<"top" | "center" | "bottom">("center");
  let edgePixels = $state({ left: 0, right: 256, top: 0, bottom: 0 });
  const advancedLayout = $derived.by((): OutpaintLayout | undefined => layoutMode === "edges"
    ? { type: "edges", ...edgePixels }
    : layoutMode === "target" ? { type: "target", width: targetWidth, height: targetHeight, horizontalAnchor, verticalAnchor } : undefined);
  function chooseLayout(mode: typeof layoutMode) {
    if (layoutMode === mode) return;
    if (mode === "target" && sourceSize) {
      targetWidth = sourceSize.width + 256;
      targetHeight = sourceSize.height;
    }
    layoutMode = mode;
  }
  function chooseAspect(ratio: number) {
    if (!sourceSize) return;
    const target = outpaintAspectTarget(sourceSize.width, sourceSize.height, ratio);
    targetWidth = target.width;
    targetHeight = target.height;
  }
  let postMode = $state<"native" | "adjust">("native");
  async function sendAdjustedImage(image: Blob, target: CreativeImageTarget) {
    await sendRasterImage(image, target);
    if (target === "postprocess") postMode = "native";
  }
  let postUpscale = $state(true);
  let postFacefix = $state(false);
  let postMethod = $state<"algorithmic" | "model" | "seedvr2">(untrack(() => generation.upscaleMethod));
  let postModel = $state<string | null>(untrack(() => generation.upscaleModel));
  let postScale = $state(untrack(() => generation.upscaleTargetScaleEnabled && generation.upscaleMethod === "model"
    ? generation.upscaleTargetScale : generation.upscaleScale));
  let postDetector = $state<string | null>(untrack(() => generation.facefixDetector));
  let postFaceDenoise = $state(untrack(() => generation.facefixDenoise));
  const postNativeScale = $derived(postModel ? extractScaleFromModel(postModel) : null);
  const postScaleLimit = $derived(postMethod === "model" ? postNativeScale ?? 4 : 4);
  const postEffectiveScale = $derived(Math.min(postScaleLimit, Math.max(1, postScale)));
  function restorePostSettings() {
    postMethod = generation.upscaleMethod;
    postModel = generation.upscaleModel;
    postScale = generation.upscaleMethod === "model" && generation.upscaleTargetScaleEnabled
      ? generation.upscaleTargetScale : generation.upscaleScale;
    postDetector = generation.facefixDetector;
    postFaceDenoise = generation.facefixDenoise;
  }
  function choosePostModel(model: string) {
    postModel = model || null;
    if (postNativeScale) postScale = Math.min(postScale, postNativeScale);
  }
  function postOverrides(): Partial<GenerationParams> {
    return {
      upscale_method: postMethod,
      upscale_model: postModel,
      upscale_scale: postMethod === "model" ? postNativeScale ?? 4 : postEffectiveScale,
      upscale_model_downscale_ratio: postMethod === "model" && postNativeScale
        ? postEffectiveScale / postNativeScale : 1,
      facefix_detector: postDetector,
      facefix_denoise: postFaceDenoise,
    };
  }
  let dependencyRevision = $state(0);
  let refreshingDependencies = $state(false);
  async function refreshDependencies() {
    if (refreshingDependencies || blocked) return;
    refreshingDependencies = true;
    try { await models.refresh(); } catch { /* Dependency checks report unavailable data. */ }
    finally { dependencyRevision++; refreshingDependencies = false; }
  }
  let referenceSettings = $state<ReferenceSettings>({
    character: { enabled: false, strength: 75, role: "character", order: 0 },
    outfit: { enabled: false, strength: 75, role: "outfit", order: 1 },
    style: { enabled: false, strength: 60, role: "style", order: 2 },
  });
  let referenceBatchBusy = $state(false);
  let referenceBatchMessage = $state("");
  const referenceOrder = $derived([...REFERENCE_KINDS].sort((a, b) => (referenceSettings[a].order ?? 0) - (referenceSettings[b].order ?? 0)));
  const referenceFreeCount = $derived(REFERENCE_KINDS.filter(slot => !referenceImages[slot]).length);
  function referenceRole(slot: ReferenceKind) {
    return modelFamily === "qwen_edit_plus" ? referenceSettings[slot].role ?? slot : slot;
  }
  function moveReference(slot: ReferenceKind, offset: number) {
    if (blocked || modelFamily !== "qwen_edit_plus") return;
    const order = [...referenceOrder], index = order.indexOf(slot), next = index + offset;
    if (next < 0 || next >= order.length) return;
    [order[index], order[next]] = [order[next], order[index]];
    order.forEach((item, rank) => referenceSettings[item].order = rank);
  }
  async function addReferenceBatch(files: File[]) {
    if (blocked || modelFamily !== "qwen_edit_plus" || !files.length) return;
    const available = referenceOrder.filter(slot => !referenceImages[slot]);
    referenceBatchMessage = "";
    if (files.length > available.length) {
      referenceBatchMessage = `尚有 ${available.length} 個空槽；請減少選取數量，既有圖片不會被覆蓋。`;
      return;
    }
    referenceBatchBusy = true;
    let count = 0;
    const failed: string[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        try {
          if (await onReferenceLocal(available[i], files[i])) { count++; enableReference(available[i]); }
          else failed.push(files[i].name);
        } catch { failed.push(files[i].name); }
      }
      referenceBatchMessage = `已新增 ${count} 張參考圖。` + (failed.length ? " 未成功：" + failed.join("、") : "");
    } finally { referenceBatchBusy = false; }
  }
  let draggingSource = $state(false);
  const blocked = $derived(busy || sourceLoading || referenceUploading !== null || referenceBatchBusy);
  function acceptSource(file: File | undefined) {
    if (file && !blocked) onLocalImage(file);
  }
  function dropSource(event: DragEvent) {
    event.preventDefault();
    draggingSource = false;
    acceptSource(event.dataTransfer?.files[0]);
  }
  let animaCharacterReady = $state<boolean | null>(null);
  let sdxlAdapterReady = $state<boolean | null>(null);
  let sdxlAdapterMessage = $state("正在確認 IP-Adapter 依賴…");
  $effect(() => {
    const family = modelFamily;
    void dependencyRevision;
    const enabled = visible && localBackend && selected === "reference";
    void models.cacheScope;
    const inventoryReady = models.inventoryReady;
    let cancelled = false;
    animaCharacterReady = null;
    sdxlAdapterReady = null;
    sdxlAdapterMessage = "正在確認 IP-Adapter 依賴…";
    if (enabled && family === "anima" && inventoryReady) {
      if (!models.loras.some(name => name.endsWith("anima_ref_adapter_v2_r64.safetensors"))) {
        animaCharacterReady = false;
      } else {
        void checkNodeAvailable("AnimaRefAdapter").then(ready => {
          if (!cancelled) animaCharacterReady = ready;
        }).catch(() => { if (!cancelled) animaCharacterReady = false; });
      }
    }
    if (enabled && ["sd15", "sdxl", "illustrious", "pony"].includes(family)) {
      void checkCreativeIPAdapter(family, checkNodeAvailable, getModels).then(status => {
        if (!cancelled) {
          sdxlAdapterReady = status.ready;
          sdxlAdapterMessage = status.message;
        }
      }).catch(() => {
        if (!cancelled) {
          sdxlAdapterReady = false;
          sdxlAdapterMessage = "無法確認 IP-Adapter 依賴，請檢查 ComfyUI 連線。";
        }
      });
    }
    return () => { cancelled = true; };
  });
  const supportedReferenceKinds = $derived.by((): ReferenceKind[] => {
    if (!localBackend || !modelName) return [];
    if (["qwen_edit", "qwen_edit_plus"].includes(modelFamily)) return REFERENCE_KINDS;
    if (["anima", "sd15", "sdxl", "illustrious", "pony"].includes(modelFamily)) return ["character", "style"];
    return [];
  });
  const referenceSlots = $derived(modelFamily === "qwen_edit_plus" && supportedReferenceKinds.length ? referenceOrder : supportedReferenceKinds);
  function enableReference(kind: ReferenceKind) {
    if (modelFamily !== "qwen_edit_plus") {
      for (const other of REFERENCE_KINDS) {
        if (other !== kind) referenceSettings[other].enabled = false;
      }
    }
    referenceSettings[kind].enabled = true;
  }
  const seenReferenceNames: Record<ReferenceKind, string | null> = {
    character: null, outfit: null, style: null,
  };
  $effect(() => {
    for (const kind of REFERENCE_KINDS) {
      const current = referenceImages[kind]?.previewUrl ?? null;
      if (current && current !== seenReferenceNames[kind] && supportedReferenceKinds.includes(kind)) enableReference(kind);
      seenReferenceNames[kind] = current;
    }
  });
  $effect(() => {
    for (const kind of REFERENCE_KINDS) {
      if (!supportedReferenceKinds.includes(kind) && referenceSettings[kind].enabled) referenceSettings[kind].enabled = false;
    }
  });
  const referencePlan = $derived.by(() => {
    try {
      return {
        plan: planReferenceHandoff(modelFamily, {
          character: referenceImages.character?.name ?? null,
          outfit: referenceImages.outfit?.name ?? null,
          style: referenceImages.style?.name ?? null,
        }, referenceSettings),
        error: null,
      };
    } catch (e) {
      return { plan: null, error: e instanceof Error ? e.message : String(e) };
    }
  });

  const referenceRoute = $derived(referencePlan.plan?.route ?? null);
  let dependencyReady = $state<boolean | null>(null);
  let dependencyMessage = $state<string | null>(null);
  $effect(() => {
    const route = visible && selected === "reference" ? referenceRoute : null;
    void dependencyRevision;
    void models.cacheScope;
    void models.inventoryReady;
    let cancelled = false;
    dependencyReady = null;
    dependencyMessage = route ? "正在確認模型參考依賴…" : null;
    if (route === "sdxl_adapter") {
      dependencyReady = sdxlAdapterReady;
      dependencyMessage = sdxlAdapterMessage;
      return;
    }
    if (route === "anima_character") {
      dependencyReady = animaCharacterReady;
      dependencyMessage = animaCharacterReady === true ? "Anima 角色參考依賴已偵測" :
        animaCharacterReady === null ? "尚未完成 Anima 角色參考依賴確認，請檢查模型清單及連線。" :
        "缺少 AnimaRefAdapter 節點或參考 LoRA，請至原生參考區確認";
      return;
    }
    if (route) {
      void (async () => {
        try {
          let ready = false;
          let message = "";
          if (route === "qwen_edit") {
            ready = true;
            message = "原生 Image Edit 參考圖輸入已串接；實際生成效果尚未驗收";
          } else if (route === "anima_style") {
            ready = await checkStyleTransferNodesReady();
            message = ready ? "Anima 風格轉換節點已偵測" :
              "缺少 Untwisting RoPE 或 ImageScaleToTotalPixelsX 節點";
          }
          if (!cancelled) { dependencyReady = ready; dependencyMessage = message; }
        } catch {
          if (!cancelled) { dependencyReady = false; dependencyMessage = "無法連線確認參考依賴"; }
        }
      })();
    }
    return () => { cancelled = true; };
  });

  const amount = $derived(unit === "percent" ? percent : pixels);
  const preview = $derived.by((): { geometry: OutpaintGeometry | null; error: string | null } => {
    if (!sourceSize) return { geometry: null, error: null };
    try {
      return {
        geometry: advancedLayout
          ? calculateOutpaintLayout(sourceSize.width, sourceSize.height, advancedLayout)
          : calculateOutpaintGeometry(sourceSize.width, sourceSize.height, direction, unit, amount),
        error: null,
      };
    } catch (e) {
      return { geometry: null, error: e instanceof Error ? e.message : String(e) };
    }
  });
  const poseModelEntry = $derived(
    ["anima", "illustrious", "sdxl", "pony", "kolors", "sd15"].includes(modelFamily)
      ? getPresetModel("openpose", modelFamily) : null,
  );
  const poseWeightReady = $derived(!!poseModelEntry &&
    (modelFamily === "anima" ? models.modelPatches : models.controlnetModels).includes(poseModelEntry.filename));
  let poseNodesReady = $state<boolean | null>(null);
  $effect(() => {
    void dependencyRevision;
    void models.cacheScope;
    if (!visible || selected !== "pose" || !localBackend || !models.inventoryReady || !poseModelEntry || !poseWeightReady) {
      poseNodesReady = null;
      return;
    }
    let cancelled = false;
    poseNodesReady = null;
    const nodes = modelFamily === "anima"
      ? [checkNodeAvailable("ModelPatchLoader"), checkNodeAvailable("AnimaLLLiteApply", ["model_patch"])]
      : [checkNodeAvailable("ControlNetLoader"), checkNodeAvailable("ControlNetApplyAdvanced")];
    void Promise.all(nodes).then(values => {
      if (!cancelled) poseNodesReady = values.every(Boolean);
    }).catch(() => {
      if (!cancelled) poseNodesReady = false;
    });
    return () => { cancelled = true; };
  });
  let poseDetectReady = $state<boolean | null>(null);
  $effect(() => {
    void dependencyRevision;
    void models.cacheScope;
    void models.inventoryReady;
    let cancelled = false;
    poseDetectReady = null;
    if (visible && selected === "pose" && localBackend) {
      void Promise.all([
        checkNodeAvailable("OpenposePreprocessor", ["image"]),
        checkNodeAvailable("PreviewAny", ["source"]),
      ]).then(values => {
        if (!cancelled) poseDetectReady = values.every(Boolean);
      }).catch(() => {
        if (!cancelled) poseDetectReady = false;
      });
    }
    return () => { cancelled = true; };
  });
  const poseDetectAvailability = $derived(!localBackend ? "照片辨識需要本地 ComfyUI。" :
    poseDetectReady === null ? "正在確認照片辨識節點…" :
    poseDetectReady ? null : "缺少 OpenposePreprocessor 或 PreviewAny，或無法確認後端連線；仍可手動編輯骨架。");
  const poseUsable = $derived(localBackend && !!modelName && poseWeightReady && poseNodesReady === true && !busy);
  const poseAvailability = $derived(!localBackend ? "目前模型來源不是本地 ComfyUI" :
    !modelName ? "請先選擇模型" :
    !poseModelEntry ? "此模型尚無已確認的姿勢控制權重（Qwen 等暫未開放）" :
    !models.inventoryReady ? "尚未取得 ComfyUI 模型清單，無法確認姿勢權重。" :
    !poseWeightReady ? `缺少相容權重：${poseModelEntry.filename}，目前不會自動下載` :
    poseNodesReady === null ? "正在檢查姿勢控制節點…" :
    poseNodesReady ? modelFamily === "anima"
      ? "已偵測 Anima LLLite Pose；屬柔性姿勢引導，手部／臉部細節無法由目前骨架編輯器完整控制"
      : "ControlNet 節點與姿勢權重已偵測，可帶入原生流程（生圖品質尚未驗收）"
    : modelFamily === "anima" ? "缺少 ModelPatchLoader 或原生 AnimaLLLiteApply 節點" :
      "缺少 ControlNetLoader 或 ControlNetApplyAdvanced，無法交接");
  let postNodesReady = $state<boolean | null>(null);
  let missingPostNodes = $state<string[]>([]);
  $effect(() => {
    void models.cacheScope;
    void models.inventoryReady;
    const method = postMethod;
    void dependencyRevision;
    let cancelled = false;
    postNodesReady = null;
    missingPostNodes = [];
    if (visible && selected === "postprocess" && postMode === "native" && localBackend) {
      const names: string[] = [];
      if (postFacefix) names.push("MooshieFaceDetailer");
      if (postUpscale && method === "model") names.push("UpscaleModelLoader");
      if (postUpscale && method === "seedvr2") names.push("SeedVR2Preprocess", "SeedVR2Conditioning", "SeedVR2PostProcessing");
      void Promise.all(names.map(name => checkNodeAvailable(name))).then(values => {
        if (!cancelled) {
          missingPostNodes = names.filter((_, i) => !values[i]);
          postNodesReady = !missingPostNodes.length;
        }
      }).catch(() => {
        if (!cancelled) postNodesReady = false;
      });
    }
    return () => { cancelled = true; };
  });
  const postDependencyProblem = $derived.by((): string | null => {
    if (!postUpscale && !postFacefix) return "請選擇至少一項後製功能";
    if (postNodesReady === null) return "正在確認後製節點…";
    if (!postNodesReady) return (missingPostNodes.length
      ? "缺少或尚未載入節點：" + missingPostNodes.join("、")
      : "無法確認 ComfyUI 連線或後製節點。") + "。可切換插值放大或停用臉部修復。";
    if (!models.inventoryReady) return "尚未取得 ComfyUI 模型清單";
    if (postUpscale && postMethod === "model" &&
      (!postModel || !models.upscaleModels.includes(postModel)))
      return "請在上方選擇已安裝的放大模型。";
    if (postUpscale && postMethod === "seedvr2" &&
      (!models.diffusionModels.some(name => name.endsWith("seedvr2_3b_int8_convrot.safetensors")) ||
        !models.vaes.some(name => name.endsWith("seedvr2_ema_vae_fp16.safetensors"))))
      return "缺少 SeedVR2 diffusion model 或 VAE；可改用插值放大或已安裝的放大模型，不會自動下載。";
    if (postFacefix) {
      const detector = postDetector ?? "Anzhc Face seg 640 v4 y11n.pt";
      if (!models.ultralyticsModels.includes(detector) &&
        (postDetector || !models.ultralyticsModels.includes("face_yolov8n.pt")))
        return "缺少臉部偵測模型：" + detector;
    }
    return null;
  });
  const actionProblem = $derived.by((): string | null => {
    if (busy || referenceUploading !== null || referenceBatchBusy) return null;
    if (!localBackend) return "目前模型模式不支援此工具";
    if (!modelName) return "請先選擇生圖模型";
    if (selected === "reference") {
      if (!referencePlan.plan) return referencePlan.error ?? "請選擇參考圖片";
      if (referenceTargetTab === "current" && referenceRoute === "anima_style" && generation.controlnetEnabled)
        return "Anima 風格轉換不能與 ControlNet 姿勢並用，請取消「套用到目前分頁」或先停用姿勢控制。";
      return dependencyReady === true ? null : dependencyMessage ?? "正在確認參考依賴…";
    }
    if (sourceLoading) return "正在讀取圖片…";
    if (!hasImage) return "請先選擇來源圖片";
    if (selected === "outpaint" && !preview.geometry) return preview.error ?? "尚未取得圖片尺寸";
    if (generation.mode === "video") return "請先切換至圖片生圖模式";
    if (selected === "postprocess") return postDependencyProblem;
    return null;
  });
  function executeSelected() {
    if (blocked || actionProblem) return;
    if (selected === "outpaint") onOutpaint(direction, amount, unit, outpaintDenoise, outpaintFeather, advancedLayout, outpaintPrompt);
    else if (selected === "postprocess") onNativeUpscale(postFacefix, postUpscale, postOverrides());
    else if (selected === "reference") onReferenceApply(referenceSettings, referenceTargetTab);
  }
</script>

<div class="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-3 text-neutral-200 sm:p-4">
  <header class="flex shrink-0 flex-wrap items-center justify-between gap-2">
    <h2 class="text-base font-semibold">創作工具 <span class="ml-1 text-xs font-normal text-neutral-500">Creative Tools</span></h2>
    <button class="rounded-lg border border-neutral-700 px-3 py-2 text-xs hover:bg-neutral-800 disabled:opacity-40" disabled={busy || referenceUploading !== null || referenceBatchBusy} onclick={onClose}>返回生圖</button>
  </header>
  <nav class="grid shrink-0 grid-cols-4 gap-1 sm:grid-cols-7 sm:gap-2" aria-label="創作工具">
    {#each tools as tool}
      <button aria-current={selected === tool.id ? "page" : undefined}
        class="flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-xs transition-colors sm:px-2 {selected === tool.id ? 'border-indigo-400 bg-indigo-600/25 font-semibold text-white' : 'border-neutral-800 bg-neutral-900 hover:bg-neutral-800'}"
        disabled={busy || referenceUploading !== null || referenceBatchBusy} onclick={() => onSelect(tool.id)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5" aria-hidden="true">
          {#if tool.icon === "images"}<rect x="3" y="5" width="15" height="15" rx="2"/><path d="M7 2h13a2 2 0 0 1 2 2v13M4 17l5-5 4 4 2-2 3 3"/><circle cx="8" cy="9" r="1"/>
          {:else if tool.icon === "expand"}<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/><rect x="8" y="8" width="8" height="8" rx="1"/>
          {:else if tool.icon === "person"}<circle cx="12" cy="4" r="2"/><path d="m5 9 7 2 7-2M12 7v8m0 0-4 6m4-6 4 6"/>
          {:else if tool.icon === "sparkles"}<path d="m3 21 12-12 3 3L6 24M12 3v4m-2-2h4m6-3v6m-3-3h6m-2 12v4m-2-2h4"/>
          {:else if tool.icon === "cutout"}<path stroke-dasharray="2 2" d="M4 4h16v16H4z"/><circle cx="12" cy="9" r="3"/><path d="M7 18c0-4 10-4 10 0"/>
          {:else if tool.icon === "layers"}<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>
          {:else}<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18M3 12h18"/>{/if}
        </svg>
        <span class="truncate">{tool.title}</span>
      </button>
    {/each}
  </nav>
  <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-800 bg-neutral-900/60 px-3 py-2">
    <div class="min-w-0"><h3 class="text-sm font-semibold">{activeTool.title}</h3><p class="text-xs text-neutral-400">{activeTool.description}</p></div>
    {#if selected === "postprocess" && postMode === "adjust"}
      <p class="text-xs text-neutral-400">色彩調整不需要生圖模型</p>
    {:else if selected !== "comic" && selected !== "cutout" && selected !== "composite"}
      <div class="flex max-w-full flex-wrap items-center gap-2">
        <p class="truncate text-xs {localBackend && modelName ? 'text-neutral-400' : 'text-amber-300'}" title={modelName}>模型：{modelName || "尚未選擇"}{localBackend ? "" : "（非本地模型）"}</p>
        <button class="rounded border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800 disabled:opacity-40" onclick={() => void refreshDependencies()} disabled={blocked || refreshingDependencies}>{refreshingDependencies ? "更新中…" : "重新整理依賴"}</button>
      </div>
    {:else if selected === "cutout" || selected === "composite"}
      <p class="text-xs text-neutral-400">手動工具不需生圖模型；AI 重繪：{canRasterInpaint ? modelName : "尚未選擇本地生圖模型"}</p>
    {/if}
  </div>
  {#if error || handoffError}<p role="alert" class="shrink-0 rounded-lg border border-red-700/60 bg-red-950/30 p-3 text-xs text-red-300">{error || handoffError}</p>{/if}

  <div class="min-h-0 flex-1 overflow-y-auto pb-2">
    {#if selected === "postprocess"}
      <div class="mb-3 grid grid-cols-2 gap-2 text-xs">
        {#each [{id:"native" as const,label:"AI 放大／臉修"},{id:"adjust" as const,label:"本地色彩調整"}] as option}
          <button class="rounded-lg border px-3 py-2.5 {postMode===option.id ? 'border-indigo-400 bg-indigo-600/25 font-semibold' : 'border-neutral-700 bg-neutral-900'}" aria-pressed={postMode===option.id} disabled={blocked} onclick={() => postMode=option.id}>{option.label}</button>
        {/each}
      </div>
    {/if}
    {#if selected === "postprocess" && postMode === "adjust"}
      <CreativeAdjustEditor shown={visible} canUseSource={hasImage && !blocked} sourceKey={sourceSize} {sourceUrl} {blocked} {loadSourceImage}
        {onPickImage} {onLocalImage} onSendImage={onSendImage ? sendAdjustedImage : undefined}/>
    {:else if selected === "outpaint" || selected === "postprocess"}
      <div class="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(250px,320px)]">
        <section class="min-w-0 space-y-3 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3 sm:p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold">圖片工作區</h3>
            <div class="flex gap-2">
              <button class="rounded-lg border border-neutral-600 bg-neutral-800 px-3 py-2 text-xs hover:bg-neutral-700 disabled:opacity-40" disabled={blocked} onclick={onPickImage}>從圖庫選擇</button>
              <label class="cursor-pointer rounded-lg border border-neutral-600 bg-neutral-800 px-3 py-2 text-xs hover:bg-neutral-700">本地上傳
                <input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={blocked}
                  onchange={(event) => { acceptSource(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
              </label>
            </div>
          </div>
          <div role="group" aria-label="來源圖片拖曳區" class="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-3 {draggingSource ? 'border-indigo-400 bg-indigo-900/30' : 'border-neutral-700 bg-neutral-950/60'}"
            ondragover={(event) => { event.preventDefault(); if (!blocked) draggingSource = true; }}
            ondragleave={() => draggingSource = false} ondrop={dropSource}>
            {#if sourceUrl && hasImage}
              {#if selected === "outpaint" && preview.geometry && sourceSize}
                <div class="relative mx-auto w-full max-w-lg overflow-hidden rounded border-2 border-dashed border-indigo-500/70 bg-neutral-700" style={`aspect-ratio: ${preview.geometry.width} / ${preview.geometry.height};`}>
                  <img src={sourceUrl} alt="擴圖範圍預覽" class="absolute max-w-none object-fill"
                    style={`left:${preview.geometry.left / preview.geometry.width * 100}%; top:${preview.geometry.top / preview.geometry.height * 100}%; width:${sourceSize.width / preview.geometry.width * 100}%; height:${sourceSize.height / preview.geometry.height * 100}%;`} />
                </div>
                <p class="text-center text-xs text-neutral-400">灰色為待生成範圍；相鄰原圖邊緣會融合（示意）。</p>
              {:else}
                <img src={sourceUrl} alt="原始圖片" class="max-h-[50vh] w-full object-contain" />
              {/if}
            {:else}
              <p class="text-sm text-neutral-300">選擇圖片或拖曳至此</p>
              <p class="text-xs text-neutral-500">PNG、JPEG、WebP</p>
            {/if}
          </div>
          {#if sourceLoading}<p role="status" class="text-xs text-neutral-400">正在讀取圖片…</p>{/if}
          {#if selected === "outpaint" && preview.geometry && sourceSize}
            <p class="text-center text-xs text-neutral-300">{sourceSize.width} × {sourceSize.height} → <strong class="text-white">{preview.geometry.width} × {preview.geometry.height} px</strong></p>
          {/if}
          {#if resultUrl}
            <div class="space-y-2 border-t border-neutral-800 pt-3">
              <h4 class="text-sm font-semibold">處理前後比較</h4>
              <div class="grid grid-cols-2 gap-2">
                <div class="space-y-1 rounded-lg bg-neutral-950/60 p-2">{#if sourceUrl}<img src={sourceUrl} alt="處理前" class="max-h-64 w-full object-contain" />{/if}<p class="text-center text-xs text-neutral-400">原圖</p></div>
                <div class="space-y-1 rounded-lg bg-neutral-950/60 p-2"><img src={resultUrl} alt="本次處理結果" class="max-h-64 w-full object-contain" /><p class="text-center text-xs text-neutral-400">結果（已存圖庫）</p></div>
              </div>
              <div class="flex flex-wrap gap-2 text-xs">
                <span class="self-center text-neutral-400">使用本次結果：</span>
                {#each [{id:"outpaint" as const,label:"繼續擴圖"},{id:"postprocess" as const,label:"後製"},{id:"reference" as const,label:"參考圖"},{id:"pose" as const,label:"姿勢辨識"},{id:"comic" as const,label:"漫畫"},{id:"cutout" as const,label:"去背"},{id:"composite" as const,label:"合成"}] as next}
                  <button class="rounded border border-neutral-600 px-2 py-1.5 hover:bg-neutral-800 disabled:opacity-40" disabled={blocked} onclick={() => onUseResult(next.id)}>{next.label}</button>
                {/each}
              </div>
            </div>
          {/if}
          <p class="text-xs text-neutral-500">原始圖片不會被覆蓋。</p>
        </section>
        <section class="space-y-4 rounded-xl border border-neutral-700 bg-neutral-900/60 p-3 sm:p-4">
          <h3 class="text-sm font-semibold">{selected === "outpaint" ? "延伸設定" : "後製設定"}</h3>
          {#if selected === "outpaint"}
            <div class="grid grid-cols-3 gap-1 text-xs">
              {#each [{id:"simple" as const,label:"方向比例"},{id:"target" as const,label:"目標尺寸"},{id:"edges" as const,label:"四邊自訂"}] as mode}
                <button class="rounded border px-2 py-2 {layoutMode === mode.id ? 'border-indigo-400 bg-indigo-600/25' : 'border-neutral-700 bg-neutral-800'}" aria-pressed={layoutMode === mode.id} disabled={blocked} onclick={() => chooseLayout(mode.id)}>{mode.label}</button>
              {/each}
            </div>
            {#if layoutMode === "simple"}
            <div class="space-y-2">
              <p class="text-xs font-medium text-neutral-300">延伸方向</p>
              <div class="grid grid-cols-3 gap-1 text-xs">
                {#each [null, directions[0], null, directions[2], directions[4], directions[3], null, directions[1], null] as option}
                  {#if option}
                    <button aria-pressed={direction === option.id} disabled={blocked}
                      class="rounded-lg border px-2 py-3 {direction === option.id ? 'border-indigo-400 bg-indigo-600/30 text-white' : 'border-neutral-700 bg-neutral-800 hover:bg-neutral-700'}" onclick={() => direction = option.id}>{option.title}</button>
                  {:else}<span></span>{/if}
                {/each}
              </div>
            </div>
            <div class="space-y-2">
              <p class="flex items-center justify-between gap-2 text-xs">延伸比例 <span>{percent}%</span></p>
              {#if unit === "percent"}
                <input aria-label="延伸百分比" class="w-full accent-indigo-500" type="range" min="5" max="100" step="5" bind:value={percent} disabled={blocked} />
                <div class="grid grid-cols-3 gap-1 text-xs">{#each [25,50,100] as value}<button disabled={blocked} aria-pressed={percent === value} class="rounded border px-2 py-1.5 {percent === value ? 'border-indigo-400 bg-indigo-600/30' : 'border-neutral-700'}" onclick={() => percent = value}>{value}%</button>{/each}</div>
              {:else}<p class="text-xs text-neutral-400">目前使用自訂像素：{pixels} px</p><button class="text-xs text-indigo-300" disabled={blocked} onclick={() => unit = "percent"}>改用比例</button>{/if}
            </div>
            {:else if layoutMode === "target"}
              <div class="space-y-2 text-xs">
                <p class="font-medium">目標比例（不裁切原圖）</p>
                <div class="grid grid-cols-3 gap-1">
                  {#each [{label:"1:1",ratio:1},{label:"4:3",ratio:4/3},{label:"3:4",ratio:3/4},{label:"2:3",ratio:2/3},{label:"16:9",ratio:16/9},{label:"9:16",ratio:9/16}] as option}
                    <button class="rounded border border-neutral-700 px-2 py-2 hover:bg-neutral-800 disabled:opacity-40" disabled={blocked || !sourceSize} onclick={() => chooseAspect(option.ratio)}>{option.label}</button>
                  {/each}
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <label>寬度 px<input class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" type="number" min="1" max="4096" bind:value={targetWidth} disabled={blocked}/></label>
                  <label>高度 px<input class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" type="number" min="1" max="4096" bind:value={targetHeight} disabled={blocked}/></label>
                  <label>水平位置<select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={horizontalAnchor} disabled={blocked}><option value="left">靠左</option><option value="center">置中</option><option value="right">靠右</option></select></label>
                  <label>垂直位置<select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={verticalAnchor} disabled={blocked}><option value="top">靠上</option><option value="center">置中</option><option value="bottom">靠下</option></select></label>
                </div>
              </div>
            {:else}
              <div class="grid grid-cols-2 gap-2 text-xs">
                {#each [{id:"top" as const,label:"上"},{id:"bottom" as const,label:"下"},{id:"left" as const,label:"左"},{id:"right" as const,label:"右"}] as edge}
                  <label>{edge.label}方延伸 px<input class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" type="number" min="0" max="4096" step="8" bind:value={edgePixels[edge.id]} disabled={blocked}/></label>
                {/each}
              </div>
            {/if}
            {#if preview.error}<p role="alert" class="text-xs text-amber-300">{preview.error}</p>{/if}
            <label class="block text-xs">延伸區提示詞（選填）
              <textarea aria-label="延伸區提示詞" rows="2" placeholder="留空沿用目前提示詞；可描述延伸背景內容" class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={outpaintPrompt} disabled={blocked}></textarea>
            </label>
            <details class="rounded-lg border border-neutral-800 p-3 text-xs">
              <summary class="cursor-pointer font-medium text-neutral-300">進階設定</summary>
              <div class="mt-3 space-y-3">
                {#if layoutMode === "simple"}
                  <label class="block">延伸單位
                    <select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={unit} disabled={blocked}><option value="percent">百分比</option><option value="pixels">像素</option></select>
                  </label>
                  {#if unit === "pixels"}<label class="block">延伸像素
                    <input class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" type="number" min="64" max="768" step="8" bind:value={pixels} disabled={blocked} />
                  </label>{/if}
                {/if}
                <label class="block">延伸區重繪強度：{Math.round(outpaintDenoise * 100)}%
                  <input class="mt-1 w-full accent-indigo-500" type="range" min="0.85" max="1" step="0.05" bind:value={outpaintDenoise} disabled={blocked} />
                </label>
                <label class="block">邊緣融合：{outpaintFeather} px
                  <input class="mt-1 w-full accent-indigo-500" type="range" min="0" max="64" step="8" bind:value={outpaintFeather} disabled={blocked} />
                </label>
                <p class="text-neutral-500">融合帶會少量重繪原圖邊緣，以改善接縫；原始檔保留。尺寸依 8px 對齊，總面積上限 4MP。沿用目前模型、提示詞與 LoRA。</p>
              </div>
            </details>
          {:else}
            <p class="text-xs text-neutral-400">選擇一項或兩項處理；此工具的設定不會修改原生圖分頁。</p>
            <label class="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-700 bg-neutral-800/60 p-3">
              <input class="mt-1 accent-indigo-500" type="checkbox" bind:checked={postUpscale} disabled={blocked} />
              <span><span class="block text-sm font-medium">圖片放大</span><span class="block text-xs text-neutral-400">提高解析度及細節</span></span>
            </label>
            <label class="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-700 bg-neutral-800/60 p-3">
              <input class="mt-1 accent-indigo-500" type="checkbox" bind:checked={postFacefix} disabled={blocked} />
              <span><span class="block text-sm font-medium">臉部修復</span><span class="block text-xs text-neutral-400">修正臉部細節</span></span>
            </label>
            {#if postUpscale}
              <div class="space-y-3 text-xs">
                <label class="block">放大方式<select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" bind:value={postMethod} disabled={blocked}><option value="algorithmic">插值放大</option><option value="model">AI 放大模型</option><option value="seedvr2">SeedVR2</option></select></label>
                {#if postMethod === "model"}
                  <label class="block">已安裝放大模型<select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" value={postModel ?? ""} disabled={blocked} onchange={e => choosePostModel(e.currentTarget.value)}><option value="">請選擇</option>{#if postModel && !models.upscaleModels.includes(postModel)}<option value={postModel} disabled>{postModel}（未安裝）</option>{/if}{#each models.upscaleModels as name}<option value={name}>{name}</option>{/each}</select></label>
                {/if}
                {#if postMethod !== "model" || postNativeScale}
                  <label class="block">目標倍率：{postEffectiveScale.toFixed(1)}×<input aria-label="後製放大倍率" class="mt-1 w-full accent-indigo-500" type="range" min="1" max={postScaleLimit} step="0.5" value={postEffectiveScale} disabled={blocked} oninput={e => postScale = Number(e.currentTarget.value)}/></label>
                {:else}<p class="text-neutral-500">模型原生倍率未知，按模型自身倍率放大。</p>{/if}
              </div>
            {/if}
            {#if postFacefix}
              <div class="space-y-3 text-xs">
                <label class="block">臉部偵測模型<select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" value={postDetector ?? ""} disabled={blocked} onchange={e => postDetector = e.currentTarget.value || null}><option value="">自動（既有預設）</option>{#if postDetector && !models.ultralyticsModels.includes(postDetector)}<option value={postDetector} disabled>{postDetector}（未安裝）</option>{/if}{#each models.ultralyticsModels as name}<option value={name}>{name}</option>{/each}</select></label>
                <label class="block">臉部修復強度：{Math.round(postFaceDenoise * 100)}%<input class="mt-1 w-full accent-indigo-500" type="range" min="0" max="1" step="0.05" bind:value={postFaceDenoise} disabled={blocked}/></label>
              </div>
            {/if}
            <button class="text-xs text-indigo-300 disabled:opacity-40" onclick={restorePostSettings} disabled={blocked}>還原為目前生圖設定</button>
            {#if postDependencyProblem}<p role="status" class="rounded border border-amber-800/60 p-2 text-xs text-amber-300">{postDependencyProblem}</p>{/if}
            <details class="rounded-lg border border-neutral-800 p-3 text-xs"><summary class="cursor-pointer font-medium text-neutral-300">處理方式</summary><p class="mt-2 text-neutral-400">沿用原生 Upscale／Face Fix，跳過基礎重繪。其他進階取樣參數仍取自目前生圖分頁；缺少模型或節點時將顯示原因，不自動下載。</p></details>
          {/if}
        </section>
      </div>
    {:else if selected === "reference"}
      <section class="mb-3 space-y-1 rounded-lg border border-neutral-800 bg-neutral-900/60 p-3 text-xs text-neutral-400">
        <p>{modelFamily === "qwen_edit_plus" ? "最多三張圖，可重複指定用途並調整輸入順序。語意強度並非獨立數值權重；第一張決定輸出尺寸。" : "此模型每次使用一種參考用途。要同時保留角色＋服裝，請選 Qwen Image Edit Plus。"}</p>
        {#if modelFamily === "anima"}<p class="text-amber-300">Anima 不支援獨立服裝參考。{animaCharacterReady === true ? "已找到角色參考依賴。" : animaCharacterReady === null ? "正在確認角色參考依賴。" : "角色參考需要 AnimaRefAdapter 節點與 anima_ref_adapter_v2_r64.safetensors。"}</p>
        {:else if ["sd15", "sdxl", "illustrious", "pony"].includes(modelFamily)}<p class={sdxlAdapterReady === true ? "text-neutral-400" : "text-amber-300"}>{sdxlAdapterMessage}</p>{/if}
        {#if supportedReferenceKinds.length === 0}<p class="text-amber-300">目前沒有可用的參考路線，請選擇支援的模型或準備所需依賴。</p>{/if}
      </section>
      {#if modelFamily === "qwen_edit_plus" && supportedReferenceKinds.length}
        <div class="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900/60 p-3 text-xs">
          <label class="cursor-pointer rounded border border-indigo-500/70 px-3 py-2 text-indigo-200 {blocked || !referenceFreeCount ? 'opacity-40' : ''}">批次上傳參考圖
            <input class="sr-only" type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={blocked || !referenceFreeCount} onchange={event => {const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; void addReferenceBatch(files);}}/>
          </label>
          <span class="text-neutral-400">{3-referenceFreeCount}/3 張已載入；只填入空槽</span>
          {#if referenceBatchBusy}<span role="status">正在依序載入…</span>{/if}
          {#if referenceBatchMessage}<p class="w-full text-neutral-300" role="status">{referenceBatchMessage}</p>{/if}
        </div>
      {/if}
      <div class="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-3">
        {#each referenceSlots as kind, index (kind)}
          <section class="space-y-3 rounded-xl border bg-neutral-900/60 p-3 {referenceSettings[kind].enabled ? 'border-indigo-500/70' : 'border-neutral-700'}">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-sm font-semibold">{modelFamily === "qwen_edit_plus" ? `參考槽 ${index + 1}` : REFERENCE_LABELS[kind]}</h3>
              <label class="flex items-center gap-1 text-xs"><input type="checkbox" class="accent-indigo-500" checked={referenceSettings[kind].enabled} disabled={blocked || !referenceImages[kind]} onchange={e => { if (e.currentTarget.checked) enableReference(kind); else referenceSettings[kind].enabled = false; }} />使用</label>
            </div>
            {#if modelFamily === "qwen_edit_plus"}
              <div class="flex items-center gap-2 text-xs">
                <label class="min-w-0 flex-1">用途
                  <select class="mt-1 w-full rounded border border-neutral-700 bg-neutral-800 p-2" value={referenceRole(kind)} disabled={blocked} onchange={event => referenceSettings[kind].role = event.currentTarget.value as ReferenceKind}>
                    {#each REFERENCE_KINDS as role}<option value={role}>{REFERENCE_LABELS[role]}</option>{/each}
                  </select>
                </label>
                <button class="rounded border border-neutral-600 px-2 py-1 disabled:opacity-40" aria-label={`參考槽 ${index+1} 前移`} disabled={blocked || index === 0} onclick={() => moveReference(kind, -1)}>←</button>
                <button class="rounded border border-neutral-600 px-2 py-1 disabled:opacity-40" aria-label={`參考槽 ${index+1} 後移`} disabled={blocked || index === referenceSlots.length-1} onclick={() => moveReference(kind, 1)}>→</button>
              </div>
            {/if}
            <div class="flex min-h-36 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-700 bg-neutral-950/60 p-2">
              {#if referenceImages[kind]}<img src={referenceImages[kind]?.previewUrl} alt={REFERENCE_LABELS[referenceRole(kind)]} class="max-h-48 w-full object-contain" />
              {:else}<p class="text-xs text-neutral-500">選擇{REFERENCE_LABELS[referenceRole(kind)]}圖片</p>{/if}
              {#if referenceUploading === kind}<p role="status" class="text-xs text-indigo-300">正在處理參考圖…</p>{/if}
            </div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <button class="rounded-lg border border-neutral-600 bg-neutral-800 px-2 py-2 hover:bg-neutral-700 disabled:opacity-40" disabled={busy || referenceUploading !== null || referenceBatchBusy} onclick={() => onReferencePick(kind)}>從圖庫選擇</button>
              <label class="cursor-pointer rounded-lg border border-neutral-600 bg-neutral-800 px-2 py-2 text-center hover:bg-neutral-700">本地上傳
                <input class="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy || referenceUploading !== null || referenceBatchBusy} onchange={event => { const file = event.currentTarget.files?.[0]; if (file) void onReferenceLocal(kind, file); event.currentTarget.value = ""; }} />
              </label>
              {#if hasImage}<button class="col-span-2 rounded border border-neutral-700 px-2 py-2 hover:bg-neutral-800 disabled:opacity-40" disabled={blocked} onclick={() => onReferenceSource(kind)}>使用目前工作區圖片</button>{/if}
            </div>
            {#if referenceImages[kind]}
              <label class="block text-xs text-neutral-300">{modelFamily.startsWith("qwen_edit") ? "語意參考強度" : "參考強度"}：{referenceSettings[kind].strength}%
                <input class="mt-1 w-full accent-indigo-500" type="range" min="10" max="100" step="5" bind:value={referenceSettings[kind].strength} disabled={blocked || !referenceSettings[kind].enabled} />
              </label>
              <button class="text-xs text-red-300 disabled:opacity-40" disabled={busy || referenceUploading !== null || referenceBatchBusy} onclick={() => { referenceSettings[kind].enabled = false; onReferenceClear(kind); }}>移除參考圖</button>
            {/if}
            {#if REFERENCE_KINDS.some(other => other !== kind && !!referenceImages[other])}
              <details class="text-xs text-neutral-400"><summary class="cursor-pointer">沿用其他參考圖片</summary><div class="mt-2 flex flex-wrap gap-2">{#each REFERENCE_KINDS.filter(other => other !== kind && !!referenceImages[other]) as other}<button class="rounded border border-neutral-700 px-2 py-1" disabled={busy || referenceUploading !== null || referenceBatchBusy} onclick={() => onReferenceCopy(other, kind)}>{modelFamily === "qwen_edit_plus" ? `槽 ${referenceOrder.indexOf(other)+1}：${REFERENCE_LABELS[referenceRole(other)]}` : REFERENCE_LABELS[other]}</button>{/each}</div></details>
            {/if}
          </section>
        {/each}
      </div>
      {#if referencePlan.plan}
        <div class="mt-3 rounded-lg border border-neutral-800 p-3 text-xs text-neutral-300">
          <p class="mb-1 font-medium">將套用的參考圖</p>
          {#each referencePlan.plan.ordered as kind, i}<p>圖片 {i + 1}：{REFERENCE_LABELS[referenceRole(kind)]}（{referenceSettings[kind].strength}%）</p>{/each}
          {#if dependencyMessage}<p class="mt-2 {dependencyReady ? 'text-neutral-400' : 'text-amber-300'}">{dependencyMessage}</p>{/if}
        </div>
      {/if}
    {/if}

    <!-- Keep editors mounted while switching tools, including unsaved edits. -->
    <div class={selected === "pose" ? "h-full min-h-0" : "hidden"}>
      <CreativePoseEditor width={poseWidth} height={poseHeight} {sourceUrl} {sourceSize} busy={busy || sourceLoading}
        shown={visible && selected === "pose"}
        canApply={poseUsable && !sourceLoading} availability={poseAvailability}
        canDetect={localBackend && poseDetectReady === true} detectAvailability={poseDetectAvailability}
        {onPickImage} {onLocalImage} onDetect={onPoseDetect} onApply={onPoseApply} />
    </div>
    {#if comicMounted}
      <div class={selected === "comic" ? "h-full min-h-0" : "hidden"}>
        <CreativeComicEditor bind:this={comicEditor} shown={visible && selected === "comic"} canUseSource={hasImage && !blocked} {loadSourceImage}
          onSendImage={onSendImage ? sendRasterImage : undefined} />
      </div>
    {/if}
    {#if cutoutMounted}
      <div class:hidden={selected !== "cutout"}>
        <CreativeCutoutEditor bind:this={cutoutEditor} canUseSource={hasImage && !blocked} {loadSourceImage}
          pickAsset={onPickAsset} {segmentationModels} segmentationNodeReady={cutoutNodeReady} inventoryReady={models.inventoryReady} refreshModels={refreshDependencies}
          {blocked} shown={visible && selected === "cutout"} canInpaint={canRasterInpaint} onComposite={addCutoutToComposite} onInpaint={onCutoutInpaint}
          onSendImage={onSendImage ? sendRasterImage : undefined} />
      </div>
    {/if}
    {#if compositeMounted}
      <div class:hidden={selected !== "composite"}>
        <CreativeCompositeEditor bind:this={compositeEditor} canUseSource={hasImage && !blocked} {loadSourceImage}
          pickAsset={onPickAsset} {blocked} shown={visible && selected === "composite"} canInpaint={canRasterInpaint} onEditMask={editCompositeMask} onInpaint={onCompositeInpaint}
          onSendImage={onSendImage ? sendRasterImage : undefined} />
      </div>
    {/if}
    {#if selected === "cutout" || selected === "composite"}
      {#if busy}<p role="status" class="mt-3 rounded-lg border border-indigo-800 p-3 text-xs text-indigo-300">{jobId ? "已提交 ComfyUI 工作，等待結果…" : "正在準備圖片…"}</p>{/if}
      {#if resultUrl}
        <section class="mt-3 space-y-2 rounded-xl border border-neutral-700 p-3">
          <h4 class="text-sm font-semibold">AI 處理結果（依原生儲存設定）</h4>
          <img src={resultUrl} alt="AI 處理結果" class="mx-auto max-h-[50vh] max-w-full object-contain"/>
          <div class="flex flex-wrap gap-2 text-xs">
            {#each [{id:"cutout" as const,label:"送到去背"},{id:"composite" as const,label:selected === "composite" ? "疊加回合成圖層" : "加入合成"},{id:"outpaint" as const,label:"擴圖"},{id:"postprocess" as const,label:"後製"},{id:"comic" as const,label:"漫畫"}] as next}
              <button class="rounded border border-neutral-600 px-2 py-1.5 disabled:opacity-40" disabled={blocked} onclick={() => onUseResult(next.id)}>{next.label}</button>
            {/each}
          </div>
        </section>
      {/if}
    {/if}
  </div>

  {#if selected === "reference" || selected === "outpaint" || (selected === "postprocess" && postMode === "native")}
    <footer class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-neutral-800 pt-3">
      <div class="min-w-0 flex-1 space-y-1 text-xs">
        {#if selected === "reference"}
          <label class="flex items-center gap-1.5 text-neutral-300">
            <input type="checkbox" checked={referenceTargetTab === "current"} onchange={e => referenceTargetTab = e.currentTarget.checked ? "current" : "new"} disabled={blocked} />
            套用到目前分頁
          </label>
        {/if}
        {#if busy || referenceUploading !== null || referenceBatchBusy}<p role="status" class="text-indigo-300">{jobId ? "工作已提交，等待生成結果…" : "正在準備…"}</p>
        {:else if actionProblem}<p role="status" class="text-amber-300">{actionProblem}</p>
        {:else}<p class="text-neutral-400">{selected === "reference" ? (referenceTargetTab === "current" ? (referenceRoute === "anima_style" ? "Anima 風格轉換不與 ControlNet 姿勢、導引圖、放大及臉修並用。" : "將更新目前分頁的參考設定；請確認提示詞與模型支援的控制方式。") : "將開啟新分頁，確認提示詞後即可生成。") : "沿用目前模型設定，結果另存圖庫。"}</p>{/if}
      </div>
      <button class="shrink-0 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
        disabled={blocked || !!actionProblem} onclick={executeSelected}>{busy ? "處理中…" : selected === "reference" ? "帶入生圖" : selected === "outpaint" ? "開始擴圖" : "開始後製"}</button>
    </footer>
  {/if}
</div>
