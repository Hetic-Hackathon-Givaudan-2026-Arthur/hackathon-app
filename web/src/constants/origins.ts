import type { Confidence, Origin } from '../types/moodboard';

export const ORIGIN_LABELS: Record<Origin, string> = {
  client: 'Vos mots',
  selection: 'Choix validé',
  interpretation: 'Interprétation',
};

/** Choisit le libellé de provenance selon le niveau de confiance disponible. */
export function originLabel(origin: Origin, confidence?: Confidence): string {
  if (origin === 'interpretation') {
    if (confidence === 'high') return 'Certitudes';
    if (confidence === 'medium' || confidence === 'low')
      return 'Interprétations incertaines';
  }
  return ORIGIN_LABELS[origin];
}
