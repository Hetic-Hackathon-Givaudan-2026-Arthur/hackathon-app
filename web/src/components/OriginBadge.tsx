import type { Confidence, Origin } from '../types/moodboard';
import { originLabel } from '../constants/origins';

/** Affiche l’origine avec un libellé et un point de statut explicites. */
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
    <span
      className={`ac-status ${origin === 'interpretation' ? 'ac-status--understood' : 'ac-status--said'}${compact ? ' ac-origin-compact' : ''}`}
      title={label}
      aria-label={label}
    >
      {label}
    </span>
  );
}
