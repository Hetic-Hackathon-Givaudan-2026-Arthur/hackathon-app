import { CropMarks } from '../../components/CropMarks';
import type { MoodboardImage, MeetingStatus } from '../../types/moodboard';
import type { ReactNode } from 'react';
export function StudioBoard({ images, status, children }: { images: MoodboardImage[]; status: MeetingStatus; children: ReactNode }) {
  const latest = images.at(-1);
  return <section className="studio-board ac-panel ac-marks ac-marks--stage" aria-label="Atelier des inspirations">
    <CropMarks/>
    <div className="studio-intro"><div><h2 className="ac-h2-mixed"><span className="ac-h2-mixed__sans">Moodboard,</span><span className="ac-h2-mixed__serif">du client</span></h2><p>{latest ? 'Une nouvelle nuance rejoint votre univers.' : 'Chaque inspiration donnera une couleur à votre histoire.'}</p></div></div>
    {children}
    {!images.length && <div className="scent-orbit" aria-hidden="true" data-active={status === 'running'}><i/><i/><i/><span/></div>}
  </section>;
}
