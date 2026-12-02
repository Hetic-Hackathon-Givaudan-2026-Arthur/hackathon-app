import { CATEGORIES } from './triggeredChoices.ts';

export interface PhotoCredit {
  author: string;
  source: string;
  license: string;
  licenseUrl: string;
}
// Renseigner les crédits réels de la banque de l'équipe avant diffusion. Ne pas inventer de licence.
export const PHOTO_CREDITS: Record<string, PhotoCredit> = {};
// Les quatre photographies AVIF sont présentes dans bank et fallback ; port reste en JPG.
const AVIF_OPTIONS = new Set([
  'calanques',
  'village-pierre',
  'oliveraie',
  'marche',
]);
export const imageBank = Object.fromEntries(
  CATEGORIES.flatMap((category) =>
    category.options.map((option) => [
      option.id,
      {
        src: `/images/bank/${option.id}.${AVIF_OPTIONS.has(option.id) ? 'avif' : 'jpg'}`,
        fallback: `/images/fallback/${option.id}.${AVIF_OPTIONS.has(option.id) ? 'avif' : 'jpg'}`,
        credit: PHOTO_CREDITS[option.id] ?? null,
        fallbackCredit: {
          author: 'Accordel — illustrations provisoires originales',
          source: 'scripts/generate-choice-fallbacks.py',
          license:
            'Illustration de démonstration fournie avec le code ; pas une photographie tierce.',
        },
      },
    ]),
  ),
);
