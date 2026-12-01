/** Native workflow handoff for Creative Tools 08. No model or node is installed here. */
export type ReferenceKind = "character" | "outfit" | "style";
export const REFERENCE_KINDS: ReferenceKind[] = ["character", "outfit", "style"];
export const REFERENCE_LABELS: Record<ReferenceKind, string> = {
  character: "角色外觀", outfit: "服裝樣式", style: "畫風參考",
};
export interface ReferenceSlotSetting {
  enabled: boolean;
  strength: number; // 10-100. Qwen uses semantic emphasis, not numeric conditioning.
  role?: ReferenceKind; // Qwen Plus: the role is independent of the physical slot.
  order?: number; // Qwen Plus only, smaller ranks are handed off first.
}
export type ReferenceSettings = Record<ReferenceKind, ReferenceSlotSetting>;
export type ReferenceImageNames = Record<ReferenceKind, string | null>;
export type ReferenceRoute = "qwen_edit" | "anima_character" | "anima_style" | "sdxl_adapter";
export interface ReferencePlan {
  route: ReferenceRoute;
  ordered: ReferenceKind[]; // physical slots in native input order
  instructions: string;
  nativeStrength?: number;
}

/** Image numbering must follow backend's filtered reference order, not UI slot number. */
export function planReferenceHandoff(
  modelFamily: string,
  images: ReferenceImageNames,
  settings: ReferenceSettings,
): ReferencePlan {
  const selected = REFERENCE_KINDS.filter(kind => {
    const config = settings[kind];
    if (!config.enabled) return false;
    if (!Number.isInteger(config.strength) || config.strength < 10 || config.strength > 100) {
      throw new Error(`「${REFERENCE_LABELS[kind]}」強度必須介於 10–100%`);
    }
    if (!images[kind]) throw new Error(`請先為「${REFERENCE_LABELS[kind]}」選擇圖片`);
    return true;
  });
  if (!selected.length) throw new Error("至少開啟並上傳一種參考圖片");
  if (modelFamily === "qwen_edit_plus") {
    selected.sort((a, b) => (settings[a].order ?? REFERENCE_KINDS.indexOf(a)) - (settings[b].order ?? REFERENCE_KINDS.indexOf(b)));
  }
  const only = selected[0];

  if (modelFamily === "qwen_edit_plus" || modelFamily === "qwen_edit") {
    if (modelFamily === "qwen_edit" && selected.length > 1) {
      throw new Error("目前 Qwen Image Edit 僅支援一張參考圖；同時使用角色＋服裝請選擇 Qwen Image Edit Plus");
    }
    const instructions = selected.map((slot, i) => {
      const kind = modelFamily === "qwen_edit_plus" ? settings[slot].role ?? slot : slot;
      if (!REFERENCE_KINDS.includes(kind)) throw new Error("參考圖用途不正確");
      const strength = settings[slot].strength;
      const emphasis = strength >= 75 ? "Preserve closely" : strength >= 40 ? "Preserve faithfully" : "Use as a light guide";
      if (kind === "character")
        return `Reference image ${i + 1} is ONLY the character identity reference. ${emphasis} the face, hair and recognizable character features; do not copy its outfit or art style unless separately requested.`;
      if (kind === "outfit")
        return `Reference image ${i + 1} is ONLY the clothing reference. ${emphasis} its garment shapes, layers and details; do not copy the person's face or the image's art style.`;
      return `Reference image ${i + 1} is ONLY the art style reference. ${emphasis} the rendering, linework, palette and texture; do not copy its character identity or clothing.`;
    }).join("\n");
    return { route: "qwen_edit", ordered: selected, instructions };
  }

  if (modelFamily === "anima") {
    if (selected.length > 1) {
      throw new Error("Anima 的角色參考與風格轉換使用不同原生流程，無法同時獨立套用；角色＋服裝雙參考請選 Qwen Image Edit Plus");
    }
    if (only === "outfit") throw new Error("Anima 目前沒有可獨立鎖定服裝的參考工作流");
    return {
      route: only === "character" ? "anima_character" : "anima_style",
      ordered: selected, instructions: "",
      nativeStrength: settings[only].strength / 100,
    };
  }

  if (["sd15", "sdxl", "illustrious", "pony"].includes(modelFamily)) {
    if (selected.length > 1) throw new Error("此模型的 IP-Adapter 原生流程目前只接受一張參考圖，不能分離角色、服裝、風格");
    if (only === "outfit") throw new Error("單張 IP-Adapter 無法可靠地獨立保留服裝，請選擇角色或風格參考");
    return {
      route: "sdxl_adapter",
      ordered: selected, instructions: "",
      nativeStrength: settings[only].strength / 100,
    };
  }

  throw new Error("目前選擇的模型沒有已串接的 08 參考工作流；多圖角色＋服裝請使用 Qwen Image Edit Plus");
}

/** The native PLUS route needs both node classes and matching adapter/vision weights.
 * A backend that cannot enumerate a category is reported as unverified, not missing.
 */
export async function checkCreativeIPAdapter(
  family: string,
  checkNode: (name: string, inputs?: string[]) => Promise<boolean>,
  listModels: (category: string) => Promise<string[]>,
): Promise<{ ready: boolean; message: string }> {
  const [loader, apply] = await Promise.all([
    checkNode("IPAdapterUnifiedLoader", ["model", "preset"]),
    checkNode("IPAdapterAdvanced", ["model", "ipadapter", "image"]),
  ]);
  if (!loader || !apply) {
    return { ready: false, message: "缺少 IPAdapterUnifiedLoader 或 IPAdapterAdvanced 節點；請先準備 IP-Adapter Plus。" };
  }
  const [adapters, vision] = await Promise.all([
    listModels("ipadapter").catch(() => null),
    listModels("clip_vision").catch(() => null),
  ]);
  const expected = family === "sd15" ? "ip-adapter-plus_sd15" : "ip-adapter-plus_sdxl_vit-h";
  if (adapters && !adapters.some(name => name.toLowerCase().includes(expected))) {
    return { ready: false, message: "未找到相容參考權重：" + expected + ".safetensors" };
  }
  // ViT-H alone is not a CLIP identifier: DINOv3 ViT-H is a different encoder.
  const knownClipViTH = vision?.some(name => {
    const filename = name.split(/[\\/]/).pop() ?? "";
    return /^(?:clip[-_. ]?vit[-_. ]?h[-_. ]?14|vit[-_. ]?h[-_. ]?14.*(?:laion|s32b)|clip[-_. ]?vision[-_. ]?vit[-_. ]?h)/i.test(filename);
  });
  if (vision && !knownClipViTH) {
    return { ready: false, message: "未找到已確認相容的 CLIP ViT-H 權重；DINO 等其他視覺編碼器無法取代，請至原生參考區確認。" };
  }
  if (!adapters || !vision) {
    return { ready: false, message: "IP-Adapter 節點已確認，但 ViT-H 或權重清單尚未取得；請重新整理模型清單或確認 ComfyUI 連線後重試。" };
  }
  return { ready: true, message: "IP-Adapter Plus 節點及相容權重已偵測；實際生成效果尚未驗收。" };
}
