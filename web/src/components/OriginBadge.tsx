import type { Confidence, Origin } from '../types/moodboard';
import { originLabel } from '../constants/origins';
import { Icon } from './Icon';

/** Étiquette d'origine : libellé + icône + style propres à chaque origine (jamais la couleur seule). */
export function OriginBadge({
  origin,
  confidence,
  compact = false,
}: {
  origin: Origin;
  confidence?: Confidence;
  compact?: boolean;
}) {
  const label = originLabel(origin, confidence);
  return (
    <span className={`origin-badge origin-${origin}${compact ? ' origin-compact' : ''}`} title={label} aria-label={label}>
      <Icon
        name={origin === 'client' ? 'quote' : origin === 'selection' ? 'check' : 'sparkles'}
        size={11}
        strokeWidth={2.1}
      />
      {label}
    </span>
  );
}
