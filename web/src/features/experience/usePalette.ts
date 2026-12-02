import { useEffect, useRef, useState } from 'react';
import { DEFAULT_PALETTE, paletteFromImages } from './palette';
import type { Palette } from './palette';

export function usePalette(images?: readonly { src: string }[]): Palette {
  const [palette, setPalette] = useState<Palette>(DEFAULT_PALETTE);
  const cache = useRef(new Map<string, Promise<Palette | null>>());
  useEffect(() => {
    let active = true;
    void paletteFromImages(
      (images ?? []).map((image) => image.src),
      cache.current,
    ).then((value) => {
      if (active) setPalette(value);
    });
    return () => {
      active = false;
    };
  }, [images]);
  return palette;
}
