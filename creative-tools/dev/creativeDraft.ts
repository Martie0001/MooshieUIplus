import { CREATIVE_BLEND_MODES, type CreativeAsset, type CreativeLayer } from "./creativeRaster.js";

const DB_NAME = "mooshie-creative-raster-drafts";
const STORE = "drafts";
const MAX_IMAGE_BYTES = 64 * 1024 * 1024;
const VALID_BLEND_MODES = new Set<string>(CREATIVE_BLEND_MODES.map((m) => m.id));
type LayerDraft = Omit<CreativeLayer, "image">;
export type CutoutDraft = {
  version: 1; tool: "cutout"; asset: CreativeAsset;
  brush: "keep" | "remove"; brushSize: number; brushHardness?: number; radius: number;
  view: "overlay" | "cutout" | "mask"; denoise: number; prompt: string;
};
export type CompositeDraft = {
  version: 1; tool: "composite"; layers: LayerDraft[];
  selectedId: number | null; width: number; height: number;
  transparent: boolean; background: string; customSize: boolean;
  denoise: number; prompt: string; blendRadius: number; blendFull: boolean;
};
type Draft = CutoutDraft | CompositeDraft;

async function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

/** Explicit, atomic save; one latest draft per editor and local browser origin. */
export async function saveRasterDraft(draft: Draft): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("草稿儲存已取消"));
      tx.objectStore(STORE).put(draft, draft.tool);
    });
  } finally { db.close(); }
}

async function readDraft(tool: Draft["tool"]): Promise<unknown> {
  const db = await openDb();
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(tool);
      let value: unknown;
      request.onsuccess = () => { value = request.result; };
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error ?? new Error("草稿讀取已取消"));
    });
  } finally { db.close(); }
}

function finite(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}
function validBlob(blob: unknown): blob is Blob {
  return blob instanceof Blob && blob.size > 0 && blob.size <= MAX_IMAGE_BYTES && blob.type === "image/png";
}
function validAsset(asset: unknown, requireMask = false): asset is CreativeAsset {
  if (!asset || typeof asset !== "object") return false;
  const a = asset as CreativeAsset;
  return typeof a.name === "string" && a.name.length <= 4096 && validBlob(a.image) &&
    (a.mask === undefined ? !requireMask : validBlob(a.mask));
}
function validId(id: unknown): id is number {
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 && id < Number.MAX_SAFE_INTEGER;
}

export function parseCutoutDraft(raw: unknown): CutoutDraft {
  const d = raw as CutoutDraft | null;
  if (!d || d.version !== 1 || d.tool !== "cutout" || !validAsset(d.asset, true) ||
      !["keep", "remove"].includes(d.brush) || !["overlay", "cutout", "mask"].includes(d.view) ||
      !finite(d.brushSize, 2, 200) ||
      (d.brushHardness !== undefined && !finite(d.brushHardness, 0, 100)) ||
      !finite(d.radius, 1, 64) ||
      !finite(d.denoise, 0.1, 1) || typeof d.prompt !== "string") {
    throw new Error("去背草稿格式不支援或已損壞");
  }
  return d;
}

export function parseCompositeDraft(raw: unknown): CompositeDraft {
  const d = raw as CompositeDraft | null;
  if (!d || d.version !== 1 || d.tool !== "composite" ||
      !Number.isInteger(d.width) || !Number.isInteger(d.height) ||
      !finite(d.width, 1, 4096) || !finite(d.height, 1, 4096) || d.width * d.height > 2048 * 2048 ||
      typeof d.transparent !== "boolean" || typeof d.customSize !== "boolean" ||
      typeof d.background !== "string" || !/^#[0-9a-f]{6}$/i.test(d.background) ||
      !finite(d.denoise, 0.1, 1) || typeof d.prompt !== "string" ||
      !finite(d.blendRadius, 2, 64) || typeof d.blendFull !== "boolean" ||
      !Array.isArray(d.layers) || d.layers.length > 12) {
    throw new Error("合成草稿格式不支援或已損壞");
  }
  const ids = new Set<number>();
  for (const l of d.layers) {
    if (!l || !validId(l.id) || ids.has(l.id) || !validAsset(l.asset) ||
        !finite(l.x, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) ||
        !finite(l.y, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) ||
        !finite(l.scale, Number.MIN_VALUE, Number.MAX_SAFE_INTEGER) ||
        !finite(l.angle, -180, 180) || !finite(l.opacity, 0, 1) ||
        typeof l.visible !== "boolean" || typeof l.locked !== "boolean" ||
        (l.flipX !== undefined && typeof l.flipX !== "boolean") ||
        (l.flipY !== undefined && typeof l.flipY !== "boolean") ||
        (l.blendMode !== undefined && !VALID_BLEND_MODES.has(l.blendMode))) {
      throw new Error("合成圖層草稿格式不正確");
    }
    ids.add(l.id);
  }
  if (d.selectedId !== null && !ids.has(d.selectedId)) throw new Error("草稿選取圖層不存在");
  return d;
}

export async function loadCutoutDraft(): Promise<CutoutDraft | null> {
  const raw = await readDraft("cutout");
  return raw === undefined ? null : parseCutoutDraft(raw);
}
export async function loadCompositeDraft(): Promise<CompositeDraft | null> {
  const raw = await readDraft("composite");
  return raw === undefined ? null : parseCompositeDraft(raw);
}
