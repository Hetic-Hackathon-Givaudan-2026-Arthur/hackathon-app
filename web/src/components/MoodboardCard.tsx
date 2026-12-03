import type { MoodboardImage } from '../types/moodboard';
import type { SourceTarget } from './SourceBubble';

interface MoodboardCardProps {
  image: MoodboardImage;
  onRemove: (id: string) => void;
  onOpenSource: (target: SourceTarget, anchor: HTMLElement) => void;
}

// Présente une inspiration en polaroid avec accès à sa provenance et au retrait.
export function MoodboardCard({
  image,
  onRemove,
  onOpenSource,
}: MoodboardCardProps) {
  const target: SourceTarget = {
    id: `img:${image.id}`,
    title: image.title,
    origin: image.origin,
    sources: image.sources,
    confidence: image.confidence,
  };

  return (
    <figure className="ac-polaroid">
      <button
        className="ac-polaroid__source"
        type="button"
        data-source-trigger
        aria-label={`Voir l’origine de ${image.title}`}
        onClick={event => onOpenSource(target, event.currentTarget)}
      >
        <img className="ac-polaroid__photo" src={image.src} alt={image.alt} loading="eager" draggable={false} />
      </button>
      <figcaption className="ac-polaroid__caption">
        <span>{image.title}</span>
        <button className="ac-image-remove" type="button" aria-label={`Retirer ${image.title} du moodboard`} onClick={() => onRemove(image.id)}>Retirer</button>
      </figcaption>
    </figure>
  );
}
