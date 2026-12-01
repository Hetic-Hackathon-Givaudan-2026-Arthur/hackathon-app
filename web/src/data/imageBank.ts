import { CATEGORIES } from './triggeredChoices.ts';

export interface PhotoCredit {
  author: string;
  source: string;
  license: string;
  licenseUrl: string;
}
// Renseigner les crédits réels de la banque de l'équipe avant diffusion. Ne pas inventer de licence.
export const PHOTO_CREDITS: Record<string, PhotoCredit> = {};
export const imageBank = Object.fromEntries(
  CATEGORIES.flatMap((category) =>
    category.options.map((option) => [
      option.id,
      {
        src: `/images/bank/${option.id}.jpg`,
        fallback: `/images/fallback/${option.id}.jpg`,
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
