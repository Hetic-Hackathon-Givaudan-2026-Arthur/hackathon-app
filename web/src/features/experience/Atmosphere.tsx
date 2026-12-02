import type { CSSProperties } from 'react';
import type { Palette } from './palette';
export function Atmosphere({ palette }: { palette: Palette }) {
  return <div className="scent-atmosphere" aria-hidden="true" style={{ '--scent-a': palette[0], '--scent-b': palette[1], '--scent-c': palette[2] } as CSSProperties}>
    <i /><i /><i />
  </div>;
}
export function PaletteSwatches({ palette }: { palette: Palette }) {
  return <div className="scent-swatches" aria-label="Palette chromatique de l’ensemble des inspirations">{palette.map((color, i) => <span key={i} style={{ backgroundColor: color }} />)}</div>;
}
