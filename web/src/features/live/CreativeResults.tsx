import { MoodboardCard } from '../../components/MoodboardCard';
import type { SourceTarget } from '../../components/SourceBubble';
import type { MoodboardImage, MeetingStatus } from '../../types/moodboard';
import type { ReactNode } from 'react';

type OpenSource = (target: SourceTarget, anchor: HTMLElement) => void;
/** Présente les catégories à préciser et le moodboard sous forme de panneau Accordel. */
export function CreativeResults({ images, status, onRemove, onOpenSource, controls }: { images: MoodboardImage[]; status: MeetingStatus; onRemove: (id: string) => void; onOpenSource: OpenSource; controls: ReactNode }) {
  return <section className="ac-col-stage ac-panel ac-stage ac-marks ac-marks--stage" aria-label="Univers créatif">
    <i className="ac-mark" aria-hidden="true" />
    <i className="ac-mark" aria-hidden="true" />
    <i className="ac-mark" aria-hidden="true" />
    <i className="ac-mark" aria-hidden="true" />
    <div className="ac-headline-wrap">
      <h2 className="ac-headline ac-headline--m"><span className="ac-headline__sans">L’univers qui se dessine,</span><span className="ac-headline__serif">au fil des mots.</span></h2>
    </div>
    {controls}
    <section aria-label="Images du moodboard">
      <h3 className="ac-h3">L’univers qui se dessine</h3>
      {images.length
        ? <div className="ac-moodboard">{images.map(image => <MoodboardCard key={image.id} image={image} onRemove={onRemove} onOpenSource={onOpenSource} />)}</div>
        : <p className="ac-stage-empty">{status === 'idle' ? 'Votre toile est prête.' : status === 'finished' ? 'Aucun visuel reçu pour le moment.' : 'Les inspirations apparaîtront ici.'}</p>}
    </section>
  </section>;
}
