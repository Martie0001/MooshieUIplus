/** Pixel-based color adjustments shared by preview and PNG export. Alpha is unchanged. */
export type ColorAdjustments = {
  brightness: number; contrast: number; saturation: number; temperature: number; sharpness: number;
};
export const DEFAULT_COLOR_ADJUSTMENTS: ColorAdjustments = {
  brightness: 0, contrast: 0, saturation: 0, temperature: 0, sharpness: 0,
};
export const COLOR_ADJUSTMENT_CONTROLS: { key: keyof ColorAdjustments; label: string; min: number; max: number }[] = [
  { key: "brightness", label: "亮度", min: -50, max: 50 },
  { key: "contrast", label: "對比", min: -50, max: 50 },
  { key: "saturation", label: "飽和度", min: -100, max: 100 },
  { key: "temperature", label: "色溫", min: -100, max: 100 },
  { key: "sharpness", label: "銳化", min: 0, max: 100 },
];

function bounded(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) throw new Error("色彩參數無效");
  return Math.max(min, Math.min(max, value));
}

export function applyColorAdjustments(pixels: Uint8ClampedArray, width: number, height: number, settings: ColorAdjustments) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      pixels.length !== width * height * 4) throw new Error("圖片像素尺寸不正確");
  const brightness = bounded(settings.brightness, -50, 50) * 2.55;
  const contrast = 1 + bounded(settings.contrast, -50, 50) / 100;
  const saturation = 1 + bounded(settings.saturation, -100, 100) / 100;
  const temperature = bounded(settings.temperature, -100, 100) * .45;
  const sharpness = bounded(settings.sharpness, 0, 100) / 100;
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
