import { StudioBoard } from '../experience/StudioBoard';
import { MoodboardCard } from '../../components/MoodboardCard';
import { OriginBadge } from '../../components/OriginBadge';
import type { SourceTarget } from '../../components/SourceBubble';
import type { Keyword, MoodboardImage, MeetingStatus } from '../../types/moodboard';

type OpenSource = (target: SourceTarget, anchor: HTMLElement) => void;
export function CreativeResults({ keywords, images, status, onRemove, onOpenSource }: { keywords: Keyword[]; images: MoodboardImage[]; status: MeetingStatus; onRemove: (id: string) => void; onOpenSource: OpenSource }) {
  return <StudioBoard images={images} status={status}>
    <section className="keywords-section" aria-label="Intentions créatives détectées">
      <div className="section-heading"><span>Compris jusqu’ici</span></div>
      <div className="keywords">
        {keywords.length ? keywords.map(keyword => <button key={keyword.text} type="button" className="keyword-chip" data-source-trigger onClick={event => onOpenSource({ id: `kw:${keyword.text}`, title: keyword.text, origin: keyword.origin, sources: keyword.sources }, event.currentTarget)}><span className="chip-text">{keyword.text}</span><OriginBadge origin={keyword.origin} /></button>) : <span className="keywords-placeholder">Les premières intentions se dessineront ici.</span>}
      </div>
    </section>
    <section className="moodboard-section" aria-label="Images du moodboard">
      <div className="section-heading board-heading"><span>L’univers qui se dessine</span><span className="image-count">{images.length} visuel{images.length !== 1 ? 's' : ''}</span></div>
      {images.length ? <div className="moodboard-grid">{images.map(image => <MoodboardCard key={image.id} image={image} onRemove={onRemove} onOpenSource={onOpenSource} />)}</div> : <div className="empty-board"><strong>{status === 'idle' ? 'Votre toile est prête' : status === 'finished' ? 'Aucun visuel reçu pour le moment' : 'Recherche des premières inspirations…'}</strong></div>}
    </section>
  </StudioBoard>;
}
