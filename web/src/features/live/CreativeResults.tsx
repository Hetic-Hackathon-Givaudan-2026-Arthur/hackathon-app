import { StudioBoard } from '../experience/StudioBoard';
import { Icon } from '../../components/Icon';
import { MoodboardCard } from '../../components/MoodboardCard';
import { OriginBadge } from '../../components/OriginBadge';
import type { SourceTarget } from '../../components/SourceBubble';
import type { Keyword, MoodboardImage, MeetingStatus } from '../../types/moodboard';

type OpenSource = (target: SourceTarget, anchor: HTMLElement) => void;
/** Présente les mots-clés et les images avec leur niveau de confiance. */
export function CreativeResults({ keywords, images, status, onRemove, onOpenSource }: { keywords: Keyword[]; images: MoodboardImage[]; status: MeetingStatus; onRemove: (id: string) => void; onOpenSource: OpenSource }) {
  return <StudioBoard images={images} status={status}>
    <section className="keywords-section" aria-label="Intentions créatives détectées">
      <div className="section-heading"><span>UNIVERS DÉTECTÉ</span></div>
      <div className="keywords">
        {keywords.length ? keywords.map(keyword => <button key={keyword.text} type="button" className="keyword-chip" data-source-trigger onClick={event => onOpenSource({ id: `kw:${keyword.text}`, title: keyword.text, origin: keyword.origin, sources: keyword.sources, confidence: keyword.confidence }, event.currentTarget)}><span className="chip-text">{keyword.text}</span><OriginBadge origin={keyword.origin} confidence={keyword.confidence} /></button>) : <span className="keywords-placeholder">Les premières intentions se dessineront ici.</span>}
      </div>
    </section>
    <section className="moodboard-section" aria-label="Images du moodboard">
      <div className="section-heading board-heading"><span>MOODBOARD</span><span className="image-count"><Icon name="layers" size={14} /> {images.length} visuel{images.length !== 1 ? 's' : ''}</span></div>
      {images.length ? <div className="moodboard-grid">{images.map(image => <MoodboardCard key={image.id} image={image} onRemove={onRemove} onOpenSource={onOpenSource} />)}</div> : <div className="empty-board"><div className="empty-icon"><Icon name="layers" size={28} /></div><strong>{status === 'idle' ? 'Votre toile est prête' : status === 'finished' ? 'Aucun visuel reçu pour le moment' : 'Recherche des premières inspirations…'}</strong></div>}
    </section>
  </StudioBoard>;
}
