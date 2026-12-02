import { useEffect, useState } from 'react';
import { DEFAULT_PALETTE, paletteFromImage } from './palette';
import type { Palette } from './palette';

export function usePalette(src?: string): Palette {
  const [palette, setPalette] = useState<Palette>(DEFAULT_PALETTE);
  useEffect(() => {
    let active = true;
    const work = src ? paletteFromImage(src) : Promise.resolve(DEFAULT_PALETTE);
    void work.then((value) => {
      if (active) setPalette(value);
    });
    return () => {
      active = false;
    };
  }, [src]);
  return palette;
}
