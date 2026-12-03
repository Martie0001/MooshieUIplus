/** Pixel-based color adjustments shared by preview and PNG export. Alpha is unchanged. */
export type ColorAdjustments = {
  brightness: number; contrast: number; saturation: number; temperature: number; sharpness: number;
  gamma?: number; vignette?: number;
};
export const DEFAULT_COLOR_ADJUSTMENTS: Required<ColorAdjustments> = {
  brightness: 0, contrast: 0, saturation: 0, temperature: 0, sharpness: 0, gamma: 0, vignette: 0,
};
export const COLOR_ADJUSTMENT_CONTROLS: { key: keyof Required<ColorAdjustments>; label: string; min: number; max: number }[] = [
  { key: "brightness", label: "亮度", min: -50, max: 50 },
  { key: "contrast", label: "對比", min: -50, max: 50 },
  { key: "saturation", label: "飽和度", min: -100, max: 100 },
  { key: "temperature", label: "色溫", min: -100, max: 100 },
  { key: "gamma", label: "中間調", min: -50, max: 50 },
  { key: "sharpness", label: "銳化", min: 0, max: 100 },
  { key: "vignette", label: "暗角", min: 0, max: 100 },
];
export const COLOR_ADJUSTMENT_PRESETS: { id: string; label: string; settings: Required<ColorAdjustments> }[] = [
  { id: "default", label: "原圖重設", settings: { ...DEFAULT_COLOR_ADJUSTMENTS } },
  { id: "anime_clear", label: "通透日系", settings: { brightness: 6, contrast: 8, saturation: 14, temperature: -4, gamma: 6, sharpness: 18, vignette: 0 } },
  { id: "warm_cinema", label: "暖陽電影", settings: { brightness: -2, contrast: 12, saturation: 6, temperature: 24, gamma: -4, sharpness: 10, vignette: 28 } },
  { id: "cool_cyber", label: "冷調清冽", settings: { brightness: 0, contrast: 14, saturation: 12, temperature: -26, gamma: -2, sharpness: 16, vignette: 20 } },
  { id: "soft_pastel", label: "柔和粉彩", settings: { brightness: 10, contrast: -10, saturation: -8, temperature: 8, gamma: 10, sharpness: 0, vignette: 0 } },
  { id: "mono_high", label: "高對比黑白", settings: { brightness: 0, contrast: 22, saturation: -100, temperature: 0, gamma: -4, sharpness: 20, vignette: 24 } },
];

function bounded(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) throw new Error("色彩參數無效");
  return Math.max(min, Math.min(max, value));
}

export function normalizeColorAdjustments(
  raw: Partial<ColorAdjustments> | null | undefined,
): Required<ColorAdjustments> {
  const result = { ...DEFAULT_COLOR_ADJUSTMENTS };
  if (!raw || typeof raw !== "object") return result;
  for (const control of COLOR_ADJUSTMENT_CONTROLS) {
    const value = raw[control.key];
    if (value === undefined) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value < control.min || value > control.max) {
      throw new Error(`色彩參數「${control.label}」格式不正確或超出範圍`);
    }
    result[control.key] = value;
  }
  return result;
}

export function applyColorAdjustments(pixels: Uint8ClampedArray, width: number, height: number, settings: ColorAdjustments) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      pixels.length !== width * height * 4) throw new Error("圖片像素尺寸不正確");
  const brightness = bounded(settings.brightness, -50, 50) * 2.55;
  const contrast = 1 + bounded(settings.contrast, -50, 50) / 100;
  const saturation = 1 + bounded(settings.saturation, -100, 100) / 100;
  const temperature = bounded(settings.temperature, -100, 100) * .45;
  const gamma = bounded(settings.gamma ?? 0, -50, 50);
  const sharpness = bounded(settings.sharpness, 0, 100) / 100;
  const vignette = bounded(settings.vignette ?? 0, 0, 100) / 100;
  if (brightness || contrast !== 1 || saturation !== 1 || temperature) {
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i+3]) continue;
      const r = (pixels[i]-128)*contrast+128+brightness;
      const g = (pixels[i+1]-128)*contrast+128+brightness;
      const b = (pixels[i+2]-128)*contrast+128+brightness;
      const luma = .2126*r + .7152*g + .0722*b;
      pixels[i] = luma+(r-luma)*saturation+temperature;
      pixels[i+1] = luma+(g-luma)*saturation;
      pixels[i+2] = luma+(b-luma)*saturation-temperature;
    }
  }
  if (gamma !== 0) {
    const exp = Math.pow(2, -gamma / 50);
    const lut = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) lut[v] = Math.round(Math.pow(v / 255, exp) * 255);
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      pixels[i] = lut[pixels[i]];
      pixels[i + 1] = lut[pixels[i + 1]];
      pixels[i + 2] = lut[pixels[i + 2]];
    }
  }
  if (vignette > 0) {
    const rx = Math.max(1, width / 2);
    const ry = Math.max(1, height / 2);
    const cx = (width - 1) / 2;
    const cy = (height - 1) / 2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (!pixels[i + 3]) continue;
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        const t = Math.max(0, Math.min(1, (d - 0.45) / 0.85));
        if (t <= 0) continue;
        const factor = 1 - vignette * 0.72 * t * t;
        pixels[i] = pixels[i] * factor;
        pixels[i + 1] = pixels[i + 1] * factor;
        pixels[i + 2] = pixels[i + 2] * factor;
      }
    }
  }
  if (!sharpness) return;
  // An alpha-weighted 4-neighbor unsharp filter avoids dark transparent halos.
  const original = new Uint8ClampedArray(pixels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!original[i+3]) continue;
      let weight = 0, r = 0, g = 0, b = 0;
      for (let direction = 0; direction < 4; direction++) {
        const nx = x + (direction === 0 ? -1 : direction === 1 ? 1 : 0);
        const ny = y + (direction === 2 ? -1 : direction === 3 ? 1 : 0);
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const j = (ny * width + nx) * 4, a = original[j+3] / 255;
        if (!a) continue;
        weight += a; r += original[j]*a; g += original[j+1]*a; b += original[j+2]*a;
      }
      if (!weight) continue;
      pixels[i] = original[i] + sharpness * (original[i] - r/weight);
      pixels[i+1] = original[i+1] + sharpness * (original[i+1] - g/weight);
      pixels[i+2] = original[i+2] + sharpness * (original[i+2] - b/weight);
    }
  }
}
