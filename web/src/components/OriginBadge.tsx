import type { Origin } from '../types/moodboard';
import { ORIGIN_LABELS } from '../constants/origins';

/** Étiquette d'origine : libellé + repère de statut propres à chaque origine (jamais la couleur seule). */
export function OriginBadge({ origin, compact = false }: { origin: Origin; compact?: boolean }) {
  return (
    <span className={`origin-badge origin-${origin}`} title={ORIGIN_LABELS[origin]} aria-label={ORIGIN_LABELS[origin]}>
      {compact && origin === 'interpretation' ? 'Interprétation' : ORIGIN_LABELS[origin]}
    </span>
  );
}
