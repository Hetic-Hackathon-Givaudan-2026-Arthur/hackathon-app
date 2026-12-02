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

async function sampleImage(src: string): Promise<Palette | null> {
  try {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:'))
      img.crossOrigin = 'anonymous';
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 48, 48);
    return extractPalette(ctx.getImageData(0, 0, 48, 48).data);
  } catch {
    return null;
  }
}

export async function paletteFromImage(src: string): Promise<Palette> {
  return (await sampleImage(src)) ?? DEFAULT_PALETTE;
}

/** Each image contributes equally. Cluster its dominant hues rather than averaging
 * complementary colours into a muddy grey; preserve up to three colour families. */
export function combinePalettes(palettes: readonly Palette[]): Palette {
  if (!palettes.length) return DEFAULT_PALETTE;
  if (palettes.length === 1) return palettes[0];
  const points = palettes.flatMap((palette) =>
    palette.map((hex, i) => ({
      rgb: [1, 3, 5].map((offset) =>
        parseInt(hex.slice(offset, offset + 2), 16),
      ),
      weight: [3, 2, 1][i],
    })),
  );
  const distance = (a: number[], b: number[]) =>
    Math.hypot(...a.map((v, i) => v - b[i]));
  // Deterministic initialization independent of image order.
  points.sort(
    (a, b) =>
      b.weight - a.weight || a.rgb.join(',').localeCompare(b.rgb.join(',')),
  );
  const centers = [points[0].rgb];
  while (centers.length < 3) {
    const farthest = [...points].sort(
      (a, b) =>
        Math.min(...centers.map((c) => distance(b.rgb, c))) -
        Math.min(...centers.map((c) => distance(a.rgb, c))),
    )[0];
    centers.push(farthest.rgb);
  }
  let weights = [0, 0, 0];
  for (let iteration = 0; iteration < 8; iteration++) {
    const sums = centers.map(() => [0, 0, 0]);
    weights = [0, 0, 0];
    for (const point of points) {
      const distances = centers.map((c) => distance(c, point.rgb));
      const index = distances.indexOf(Math.min(...distances));
      weights[index] += point.weight;
      point.rgb.forEach((v, i) => {
        sums[index][i] += v * point.weight;
      });
    }
    centers.forEach((_, i) => {
      if (weights[i]) centers[i] = sums[i].map((v) => v / weights[i]);
    });
  }
  const hex = (rgb: number[]) =>
    '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const ordered = centers
    .map((rgb, i) => ({ rgb, weight: weights[i] }))
    .sort((a, b) => b.weight - a.weight);
  return [hex(ordered[0].rgb), hex(ordered[1].rgb), hex(ordered[2].rgb)];
}

export async function paletteFromImages(
  sources: readonly string[],
  cache = new Map<string, Promise<Palette | null>>(),
): Promise<Palette> {
  const unique = [...new Set(sources)];
  for (const key of cache.keys()) if (!unique.includes(key)) cache.delete(key);
  const values = await Promise.all(
    unique.map((src) => {
      let pending = cache.get(src);
      if (!pending) {
        pending = sampleImage(src);
        cache.set(src, pending);
      }
      return pending;
    }),
  );
  return combinePalettes(
    values.filter((value): value is Palette => value !== null),
  );
}
