import type { Origin } from '../types/moodboard';
import { ORIGIN_LABELS } from '../constants/origins';
import { Icon } from './Icon';

/** Étiquette d'origine : libellé + icône + style propres à chaque origine (jamais la couleur seule). */
export function OriginBadge({ origin, compact = false }: { origin: Origin; compact?: boolean }) {
  return (
    <span className={`origin-badge origin-${origin}`} title={ORIGIN_LABELS[origin]} aria-label={ORIGIN_LABELS[origin]}>
      <Icon
        name={origin === 'client' ? 'quote' : origin === 'selection' ? 'check' : 'sparkles'}
        size={11}
        strokeWidth={2.1}
      />
      {compact && origin === 'interpretation' ? 'Interprétation' : ORIGIN_LABELS[origin]}
    </span>
  );
}
