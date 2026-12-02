import type { Keyword, MoodboardImage } from '../types/moodboard.ts';
export type CategoryId = 'fruit' | 'sud' | 'peau';
export interface Option {
  id: string;
  label: string;
  fr: string[];
  en: string[];
  extra: boolean;
}
export interface Category {
  id: CategoryId;
  title: string;
  prompt: string;
  shape: 'token' | 'card';
  triggerTerms: string[];
  options: Option[];
}
export const CATEGORIES: Category[] = [
  {
    id: 'fruit',
    title: 'Agrumes',
    prompt: 'Quel fruit traduit le mieux votre intention ?',
    shape: 'token',
    triggerTerms: ['agrume', 'agrumes'],
    options: [
      {
        id: 'citron',
        label: 'Citron',
        fr: ['citron', 'citrons jaunes', 'agrume acidulé'],
        en: ['lemon', 'yellow lemons'],
        extra: false,
      },
      {
        id: 'orange',
        label: 'Orange',
        fr: ['orange', 'demi-orange', 'agrume rond'],
        en: ['orange', 'halved orange'],
        extra: false,
      },
      {
        id: 'mandarine',
        label: 'Mandarine',
        fr: ['mandarine', 'clémentine', 'feuilles vertes'],
        en: ['mandarin', 'clementine with leaves'],
        extra: false,
      },
      {
        id: 'pamplemousse',
        label: 'Pamplemousse',
        fr: ['pamplemousse rose', 'demi-pamplemousse'],
        en: ['pink grapefruit', 'halved grapefruit'],
        extra: false,
      },
      {
        id: 'kiwi',
        label: 'Kiwi',
        fr: ['kiwi', 'kiwi coupé en deux'],
        en: ['kiwi', 'halved kiwi'],
        extra: true,
      },
    ],
  },
  {
    id: 'sud',
    title: 'Le Sud',
    prompt: 'Quel paysage évoque votre Sud ?',
    shape: 'card',
    triggerTerms: [
      'sud',
      'provence',
      'provençal',
      'provençale',
      'méditerranée',
      'méditerranéen',
      'méditerranéenne',
    ],
    options: [
      {
        id: 'calanques',
        label: 'Calanques',
        fr: ['calanques', 'crique', 'falaise et mer', 'pins'],
        en: ['calanques', 'rocky cove', 'cliffs and sea'],
        extra: false,
      },
      {
        id: 'village-pierre',
        label: 'Village de pierre',
        fr: ['village de pierre', 'village perché', 'ruelles'],
        en: ['stone village', 'hilltop village'],
        extra: false,
      },
      {
        id: 'oliveraie',
        label: 'Oliveraie',
        fr: ['oliveraie', 'oliviers', 'feuillage argenté'],
        en: ['olive grove', 'olive trees'],
        extra: false,
      },
      {
        id: 'marche',
        label: 'Marché provençal',
        fr: ['marché provençal', 'étals', 'fruits et légumes'],
        en: ['provence market', 'market stalls'],
        extra: false,
      },
      {
        id: 'port',
        label: 'Port méditerranéen',
        fr: ['port', 'port méditerranéen', 'bateaux', 'façades'],
        en: ['mediterranean harbour', 'fishing boats'],
        extra: true,
      },
    ],
  },
  {
    id: 'peau',
    title: 'Sensation sur la peau',
    prompt: 'Quelle sensation souhaitez-vous retrouver ?',
    shape: 'card',
    triggerTerms: [
      'peau',
      'sensation sur la peau',
      'texture',
      'mousse',
      'eau fraîche',
      'gel fondant',
      'soyeuse',
    ],
    options: [
      {
        id: 'mousse-legere',
        label: 'Mousse légère',
        fr: [
          'mousse aérienne',
          'bulles de savon',
          'écume blanche',
          'mousse transparente',
        ],
        en: ['light foam', 'soap bubbles', 'airy lather', 'white foam'],
        extra: false,
      },
      {
        id: 'mousse-cremeuse',
        label: 'Mousse crémeuse',
        fr: [
          'mousse épaisse',
          'crème blanche',
          'texture onctueuse',
          'mousse dense',
        ],
        en: ['rich lather', 'creamy foam', 'thick white cream texture'],
        extra: false,
      },
      {
        id: 'eau-fraiche',
        label: 'Eau fraîche',
        fr: [
          'eau qui ruisselle',
          'gouttes sur la pierre',
          "jet d'eau clair",
          'eau cristalline',
        ],
        en: ['running water', 'water droplets on stone', 'clear water stream'],
        extra: false,
      },
      {
        id: 'gel-fondant',
        label: 'Gel fondant',
        fr: [
          'gel translucide',
          'texture gel',
          'goutte de gel',
          'gel transparent',
        ],
        en: ['clear gel texture', 'translucent gel drop', 'soft gel'],
        extra: false,
      },
      {
        id: 'soyeuse',
        label: 'Soyeuse',
        fr: ['soyeuse', 'soie', 'tissu fluide', 'satin clair', 'drapé'],
        en: ['silk fabric', 'flowing satin', 'soft drape'],
        extra: true,
      },
      {
        id: 'sable-fin',
        label: 'Sable fin',
        fr: ['sable fin', 'dunes'],
        en: ['fine sand', 'sand dunes'],
        extra: true,
      },
      {
        id: 'lait',
        label: 'Lait',
        fr: ['lait', 'texture lactée'],
        en: ['milk', 'milky texture'],
        extra: true,
      },
      {
        id: 'duvet',
        label: 'Duvet',
        fr: ['duvet', 'plumes douces'],
        en: ['down feathers', 'soft feathers'],
        extra: true,
      },
      {
        id: 'brume',
        label: 'Brume',
        fr: ['brume', 'brouillard'],
        en: ['mist', 'fog'],
        extra: true,
      },
    ],
  },
];

export const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const keywordFiller = new Set([
  'a',
  'au',
  'aux',
  'de',
  'des',
  'du',
  'd',
  'et',
  'la',
  'le',
  'les',
  'l',
  'ou',
  'un',
  'une',
  'produit',
  'produits',
]);
/** Build a shared key that ignores French filler words, counts, and simple plurals. */
export function keywordKey(text: string): string {
  return normalize(text)
    .split(' ')
    .filter((word) => word && !keywordFiller.has(word) && !/^\d+$/.test(word))
    .map((word) =>
      word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word,
    )
    .sort()
    .join(' ');
}
/** Check whether a displayed phrase contains all the significant words in a retraction. */
export function matchesKeywordConcept(text: string, concept: string): boolean {
  const phrase = new Set(keywordKey(text).split(' ').filter(Boolean));
  const terms = keywordKey(concept).split(' ').filter(Boolean);
  return terms.length > 0 && terms.every((term) => phrase.has(term));
}
const contains = (text: string, word: string) =>
  ` ${text} `.includes(` ${normalize(word)} `);
export function detectCategories(segment: string): CategoryId[] {
  const normalized = normalize(segment);
  return CATEGORIES.filter((category) =>
    category.triggerTerms.some((term) => contains(normalized, term)),
  ).map((category) => category.id);
}
export function searchOptions(category: Category, query: string): Option[] {
  const words = normalize(query)
    .split(' ')
    .filter(Boolean)
    .filter(
      (word) =>
        !['un', 'une', 'le', 'la', 'les', 'de', 'du', 'des', 'd', 'l'].includes(
          word,
        ),
    );
  if (!words.length) return category.options.filter((option) => !option.extra);
  return category.options.filter((option) =>
    words.every((word) =>
      normalize([option.label, ...option.fr, ...option.en].join(' ')).includes(
        word,
      ),
    ),
  );
}
export type Choice = { option: Option; src: string; fallback: boolean };
export type Choices = Partial<Record<CategoryId, Choice>>;
export function choiceImage(
  category: Category,
  choice: Choice,
): MoodboardImage {
  return {
    id: `choice:${category.id}:${choice.option.id}`,
    src: choice.src,
    title: choice.option.label,
    alt:
      choice.option.label +
      (choice.fallback ? ' — illustration provisoire' : ''),
    category:
      category.title + (choice.fallback ? ' · illustration provisoire' : ''),
    origin: 'selection',
    sources: [],
  };
}
export function choiceKeywords(choices: Choices): Keyword[] {
  return Object.values(choices).map((choice) => ({
    text: choice.option.label,
    origin: 'selection',
    sources: [],
  }));
}
/** Merge live terms and selections while keeping only one clear variant. */
export function mergeKeywords(live: Keyword[], choices: Keyword[]): Keyword[] {
  const map = new Map<string, Keyword>();
  for (const word of [...live, ...choices]) {
    const key = keywordKey(word.text);
    if (!key) continue;
    const existing = map.get(key);
    if (
      !existing ||
      word.origin === 'selection' ||
      (existing.origin !== 'selection' &&
        word.text.trim().length < existing.text.trim().length)
    )
      map.set(key, word);
  }
  return [...map.values()];
}
