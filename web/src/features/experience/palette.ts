export type Palette = readonly [string, string, string];
export const DEFAULT_PALETTE: Palette = ['#b2c4ac', '#d4c1a8', '#92a9ac'];

/** Quantized, saturation-weighted palette, ignoring near-white/black and transparent pixels. */
export function extractPalette(pixels: Uint8ClampedArray): Palette {
  const buckets = new Map<
    number,
    { r: number; g: number; b: number; n: number; weight: number }
  >();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b);
    if (pixels[i + 3] < 180 || max < 24 || min > 242) continue;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0, weight: 0 };
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.n++;
    bucket.weight += 0.65 + (max - min) / 255;
    buckets.set(key, bucket);
  }
  const colors = [...buckets.values()]
    .sort((a, b) => b.weight - a.weight)
    .map((c) => [c.r / c.n, c.g / c.n, c.b / c.n]);
  if (!colors.length) return DEFAULT_PALETTE;
  const picked = [colors[0]];
  for (const color of colors.slice(1)) {
    if (picked.every((c) => Math.hypot(...color.map((v, i) => v - c[i])) > 55))
      picked.push(color);
    if (picked.length === 3) break;
  }
  const hex = (color: number[]) =>
    '#' +
    color.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  return [
    hex(picked[0]),
    hex(picked[1] ?? picked[0]),
    hex(picked[2] ?? picked[1] ?? picked[0]),
  ];
}

export async function paletteFromImage(src: string): Promise<Palette> {
  try {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:'))
      img.crossOrigin = 'anonymous';
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return DEFAULT_PALETTE;
    ctx.drawImage(img, 0, 0, 48, 48);
    return extractPalette(ctx.getImageData(0, 0, 48, 48).data);
  } catch {
    return DEFAULT_PALETTE;
  }
}
