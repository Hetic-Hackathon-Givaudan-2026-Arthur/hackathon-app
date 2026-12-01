import { Atmosphere, PaletteSwatches } from './Atmosphere';
import { usePalette } from './usePalette';
import type { MoodboardImage, MeetingStatus } from '../../types/moodboard';
import type { ReactNode } from 'react';
export function StudioBoard({ images, status, children }: { images: MoodboardImage[]; status: MeetingStatus; children: ReactNode }) {
  const latest = images.at(-1);
  const palette = usePalette(latest?.src);
  return <section className="studio-board" aria-label="Atelier des inspirations">
    <Atmosphere palette={palette} />
    <div className="studio-intro"><div><div className="studio-kicker">02 / LE TERRITOIRE CRÉATIF</div><h2>De la parole à la matière.</h2><p>{latest ? 'Une nouvelle nuance rejoint votre univers.' : 'Chaque inspiration donnera une couleur à votre histoire.'}</p></div><PaletteSwatches palette={palette} /></div>
    {children}
    {!images.length && <div className="scent-orbit" aria-hidden="true" data-active={status === 'running'}><i/><i/><i/><span/></div>}
  </section>;
}
