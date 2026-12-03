import { isTauri } from "./ipc.js";
import { saveImageFile, saveToGalleryBytes } from "./api.js";
import { gallery } from "../stores/gallery.svelte.js";

export type CreativeAsset = { name: string; image: Blob; mask?: Blob };
export type CreativeAssetPicker = (receive: (asset: CreativeAsset) => Promise<void>) => void;
export type CreativeImageTarget = "cutout" | "composite" | "outpaint" | "postprocess" | "comic";
export type CreativeImageSender = (image: Blob, target: CreativeImageTarget) => Promise<void>;
export const CREATIVE_RASTER_TARGETS = [
  { id: "outpaint", label: "擴圖" },
  { id: "postprocess", label: "後製" },
  { id: "comic", label: "漫畫" },
] as const;
export type CreativeInpaint = (image: Blob, mask: Blob, denoise: number, prompt: string) => Promise<void>;
export const CREATIVE_BLEND_MODES = [
  { id: "source-over", label: "正常" },
  { id: "multiply", label: "色彩增值 (Multiply)" },
  { id: "screen", label: "濾色 (Screen)" },
  { id: "overlay", label: "覆蓋 (Overlay)" },
  { id: "darken", label: "變暗 (Darken)" },
  { id: "lighten", label: "變亮 (Lighten)" },
  { id: "soft-light", label: "柔光 (Soft Light)" },
] as const;
export type CreativeBlendMode = (typeof CREATIVE_BLEND_MODES)[number]["id"];
export type CreativeLayer = {
  id: number; asset: CreativeAsset; image: HTMLCanvasElement;
  x: number; y: number; scale: number; angle: number;
  opacity: number; visible: boolean; locked: boolean;
  flipX?: boolean; flipY?: boolean; blendMode?: CreativeBlendMode;
};

export const MAX_CREATIVE_PIXELS = 2048 * 2048;
export const MAX_CREATIVE_SIDE = 4096;

export function fitRasterSize(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error("圖片尺寸無效");
  }
  const ratio = Math.min(1, MAX_CREATIVE_SIDE / width, MAX_CREATIVE_SIDE / height,
    Math.sqrt(MAX_CREATIVE_PIXELS / (width * height)));
  return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
}

export function raster(width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
    width > MAX_CREATIVE_SIDE || height > MAX_CREATIVE_SIDE || width * height > MAX_CREATIVE_PIXELS) {
    throw new Error("畫布尺寸超出 4096 px／4MP 上限");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  return canvas;
}

export function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("無法建立圖片畫布");
  return ctx;
}

export async function loadRaster(blob: Blob, expected?: { width: number; height: number }) {
  if (blob.size > 64 * 1024 * 1024) throw new Error("單張圖片不得超過 64 MB");
  const bitmap = await createImageBitmap(blob);
  try {
    if (expected && (bitmap.width !== expected.width || bitmap.height !== expected.height)) {
      throw new Error("遮罩尺寸與來源圖片不符");
    }
    const size = expected ?? fitRasterSize(bitmap.width, bitmap.height);
    const canvas = raster(size.width, size.height);
    context(canvas).drawImage(bitmap, 0, 0, size.width, size.height);
    return canvas;
  } finally { bitmap.close(); }
}

export function rasterBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error("PNG 編碼失敗")), "image/png"));
}

export async function blobBytes(blob: Blob) {
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}

export function alphaPixels(canvas: HTMLCanvasElement) {
  const data = context(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
  const alpha = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[4 * i + 3];
  return alpha;
}

export function setAlpha(canvas: HTMLCanvasElement, alpha: Uint8Array) {
  if (alpha.length !== canvas.width * canvas.height) throw new Error("遮罩尺寸不符");
  const ctx = context(canvas);
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < alpha.length; i++) {
    image.data[4*i] = 255; image.data[4*i+1] = 255;
    image.data[4*i+2] = 255; image.data[4*i+3] = alpha[i];
  }
  ctx.putImageData(image, 0, 0);
}

export function filledMask(width: number, height: number) {
  const mask = raster(width, height);
  const ctx = context(mask);
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
  return mask;
}

/** The editor mask is source-space alpha: white opaque retains, transparent removes. */
export function drawCutout(target: HTMLCanvasElement, source: HTMLCanvasElement, mask: HTMLCanvasElement) {
  const ctx = context(target);
  ctx.save(); ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0); ctx.restore();
}

/** Opaque grayscale mask for the existing ComfyUI inpaint workflow. */
export function grayscaleMask(width: number, height: number, values: Uint8Array, invert = false) {
  const canvas = raster(width, height), ctx = context(canvas);
  const image = ctx.createImageData(width, height);
  if (values.length !== width * height) throw new Error("遮罩尺寸不符");
  for (let i = 0; i < values.length; i++) {
    const v = invert ? 255 - values[i] : values[i];
    image.data[4*i] = image.data[4*i+1] = image.data[4*i+2] = v;
    image.data[4*i+3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Derive a retention mask relative to the original alpha, not the cropped RGB. */
export function relativeAlpha(original: Uint8Array, cutout: Uint8Array) {
  if (original.length !== cutout.length) throw new Error("去背結果尺寸不符");
  return Uint8Array.from(original, (a, i) => a ? Math.min(255, Math.round(cutout[i] * 255 / a)) : 255);
}

/** Separable sliding-window morphology/box blur, linear in pixel count. */
export function filterAlpha(values: Uint8Array, width: number, height: number, radius: number,
  op: "expand" | "contract" | "feather") {
  if (values.length !== width * height) throw new Error("遮罩尺寸不符");
  const r = Math.max(0, Math.min(64, Math.round(radius)));
  if (!r) return values.slice();
  function pass(src: Uint8Array, horizontal: boolean) {
    const len = horizontal ? width : height, lines = horizontal ? height : width;
    const dst = new Uint8Array(src.length);
    const index = (line: number, pos: number) => horizontal ? line * width + pos : pos * width + line;
    const deque = new Int32Array(len + 2*r + 1);
    for (let line = 0; line < lines; line++) {
      const get = (p: number) => src[index(line, Math.max(0, Math.min(len - 1, p)))];
      if (op === "feather") {
        let sum = 0;
        for (let p = -r; p <= r; p++) sum += get(p);
        for (let p = 0; p < len; p++) {
          dst[index(line,p)] = Math.round(sum / (2*r+1));
          sum += get(p+r+1) - get(p-r);
        }
      } else {
        let start = 0, end = 0;
        for (let p = -r; p < len + r; p++) {
          while (end > start && (op === "expand" ? get(deque[end-1]) <= get(p) : get(deque[end-1]) >= get(p))) end--;
          deque[end++] = p;
          while (end > start && deque[start] < p - 2*r) start++;
          if (p >= r) dst[index(line,p-r)] = get(deque[start]);
        }
      }
    }
    return dst;
  }
  return pass(pass(values, true), false);
}

export function drawLayer(ctx: CanvasRenderingContext2D, layer: CreativeLayer) {
  if (!layer.visible || layer.opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.globalCompositeOperation = layer.blendMode ?? "source-over";
  ctx.translate(layer.x, layer.y);
  ctx.rotate(layer.angle * Math.PI / 180);
  ctx.scale(layer.scale * (layer.flipX ? -1 : 1), layer.scale * (layer.flipY ? -1 : 1));
  ctx.drawImage(layer.image, -layer.image.width / 2, -layer.image.height / 2);
  ctx.restore();
}

export function drawComposition(target: HTMLCanvasElement, layers: CreativeLayer[], background: string | null) {
  const ctx = context(target);
  ctx.clearRect(0, 0, target.width, target.height);
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, target.width, target.height); }
  for (const layer of layers) drawLayer(ctx, layer);
}

export function layerContains(layer: CreativeLayer, x: number, y: number) {
  if (!layer.visible || layer.opacity <= 0) return false;
  const a = -layer.angle * Math.PI / 180, dx = x - layer.x, dy = y - layer.y;
  const sx = layer.scale * (layer.flipX ? -1 : 1);
  const sy = layer.scale * (layer.flipY ? -1 : 1);
  const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / sx;
  const ly = (dx * Math.sin(a) + dy * Math.cos(a)) / sy;
  const px = Math.floor(lx + layer.image.width / 2), py = Math.floor(ly + layer.image.height / 2);
  if (px < 0 || py < 0 || px >= layer.image.width || py >= layer.image.height) return false;
  return context(layer.image).getImageData(px, py, 1, 1).data[3] > 8;
}

export function layerTransformHandles(
  layer: Pick<CreativeLayer, "x" | "y" | "scale" | "angle"> & { image: { width: number; height: number } },
  rotateOffset: number,
) {
  const hw = (layer.image.width * layer.scale) / 2;
  const hh = (layer.image.height * layer.scale) / 2;
  const rad = (layer.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const toCanvas = (lx: number, ly: number) => ({
    x: layer.x + lx * cos - ly * sin,
    y: layer.y + lx * sin + ly * cos,
  });
  return {
    corners: [
      { id: "nw" as const, ...toCanvas(-hw, -hh) },
      { id: "ne" as const, ...toCanvas(hw, -hh) },
      { id: "sw" as const, ...toCanvas(-hw, hh) },
      { id: "se" as const, ...toCanvas(hw, hh) },
    ],
    topCenter: toCanvas(0, -hh),
    rotate: toCanvas(0, -hh - rotateOffset),
  };
}

export function compositionFusionMask(width: number, height: number, layer: CreativeLayer, radius: number, full: boolean) {
  const alpha = raster(width, height);
  drawLayer(context(alpha), { ...layer, opacity: 1, blendMode: "source-over" });
  const pixels = Uint8Array.from(alphaPixels(alpha), a => a > 12 ? 255 : 0);
  if (!pixels.some(Boolean)) throw new Error("選取圖層在畫布中沒有可融合的像素");
  const expanded = filterAlpha(pixels, width, height, radius, "expand");
  const inner = full ? null : filterAlpha(pixels, width, height, radius, "contract");
  const band = inner ? Uint8Array.from(expanded, (v, i) => Math.max(0, v - inner[i])) : expanded;
  if (!band.some(Boolean)) throw new Error("目前圖層沒有可融合的邊界；請選擇前景圖層或使用整個圖層重繪");
  return grayscaleMask(width, height, filterAlpha(band, width, height, 2, "feather"));
}

export async function exportCreativePng(blob: Blob, filename: string): Promise<boolean> {
  if (isTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = await save({ defaultPath: filename, filters: [{ name: "PNG", extensions: ["png"] }] });
    if (!path) return false;
    await saveImageFile(await blobBytes(blob), path);
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return true;
}

export async function saveCreativeGallery(blob: Blob, kind: string) {
  const id = kind + "-" + (crypto.randomUUID?.() ?? Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
  const saved = await saveToGalleryBytes(await blobBytes(blob), id + ".png", id, undefined, undefined, undefined, false);
  await gallery.addPersistedImage(saved, undefined, true);
  return saved;
}
