import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  CATEGORIES,
  detectCategories,
  searchOptions,
  choiceImage,
  choiceKeywords,
  matchesKeywordConcept,
  mergeKeywords,
} from '../src/data/triggeredChoices.ts';
import { imageBank } from '../src/data/imageBank.ts';
assert.deepEqual(detectCategories('Des AGRUMES, et la Provence !'), [
  'fruit',
  'sud',
]);
assert.deepEqual(detectCategories('Une mousse légère sur la peau.'), ['peau']);
assert.deepEqual(detectCategories('Un gel douche en bâtonnet.'), []);
assert.deepEqual(
  detectCategories('sudiste, agrumeraie, peaufiné, support'),
  [],
);
assert.deepEqual(detectCategories('La lumière de fin d’après-midi'), []);
assert.deepEqual(detectCategories('Une texture, agrume et Méditerranée.'), [
  'fruit',
  'sud',
  'peau',
]);
assert.deepEqual(
  CATEGORIES.map((c) => searchOptions(c, '').length),
  [4, 4, 4],
);
assert.equal(searchOptions(CATEGORIES[0], 'kiwi')[0].id, 'kiwi');
assert.equal(searchOptions(CATEGORIES[1], 'un port')[0].id, 'port');
assert.equal(searchOptions(CATEGORIES[2], 'soyeuse')[0].id, 'soyeuse');
assert.equal(searchOptions(CATEGORIES[2], 'cremeuse')[0].id, 'mousse-cremeuse');
assert.equal(searchOptions(CATEGORIES[2], 'fine sand')[0].id, 'sable-fin');
assert.equal(searchOptions(CATEGORIES[2], 'inexistant').length, 0);
assert.equal(Object.keys(imageBank).length, 19);
for (const item of Object.values(imageBank))
  assert.ok(existsSync(`public${item.fallback}`));
const choice = {
  option: CATEGORIES[0].options[0],
  src: imageBank.citron.fallback,
  fallback: true,
};
assert.equal(choiceImage(CATEGORIES[0], choice).origin, 'selection');
assert.equal(choiceImage(CATEGORIES[0], choice).id, 'choice:fruit:citron');
assert.deepEqual(choiceImage(CATEGORIES[0], choice).sources, []);
assert.equal(
  mergeKeywords(
    [{ text: 'CITRON', origin: 'interpretation', sources: [] }],
    choiceKeywords({ fruit: choice }),
  )[0].origin,
  'selection',
);
assert.deepEqual(
  mergeKeywords(
    [
      '7 ou 8 tomates',
      'Des tomates',
      'produit shampooing',
      'sensation douce',
      'France',
      'Marseille',
      'de la France',
      'de Marseille',
    ].map((text) => ({ text, origin: 'interpretation' as const, sources: [] })),
    [],
  ).map((keyword) => keyword.text),
  [
    'Des tomates',
    'produit shampooing',
    'sensation douce',
    'France',
    'Marseille',
  ],
);
assert.equal(matchesKeywordConcept('7 ou 8 tomates', 'tomate'), true);
assert.equal(matchesKeywordConcept('de la France', 'France'), true);
assert.equal(matchesKeywordConcept('sensation douce', 'tomate'), false);
console.log(
  'OK : déclencheurs, accents, mots entiers, recherche FR/EN, options complémentaires, 19 illustrations, provenance et dédoublonnage.',
);

const { routeSegment } = await import('../src/data/choiceRouting.ts');
assert.deepEqual(routeSegment('AGRUMES !'), {
  categories: ['fruit'],
  backendText: '',
  filtered: true,
});
assert.equal(routeSegment('Je voudrais des agrumes.').backendText, '');
assert.equal(routeSegment('Citron, orange et mandarine.').backendText, '');
assert.equal(routeSegment('Je préfère une mousse crémeuse.').backendText, '');
assert.equal(
  routeSegment('Un gel douche en bâtonnet.').backendText,
  'Un gel douche en bâtonnet.',
);
assert.equal(
  routeSegment('Un support peaufiné.').backendText,
  'Un support peaufiné.',
);
const mixed = routeSegment('Je veux des AGRUMES et une fraîcheur acidulée.');
assert.deepEqual(mixed.categories, ['fruit']);
assert.equal(mixed.backendText, 'Je veux une fraîcheur acidulée.');
assert.ok(!/agrume/i.test(mixed.backendText));
assert.equal(routeSegment('Je choisis le marché provençal.').backendText, '');
assert.equal(
  routeSegment('Provence, citron, texture, pamplemousse.').backendText,
  '',
);
assert.ok(
  routeSegment(
    'Sensation sur la peau, lancement au printemps.',
  ).backendText.includes('lancement au printemps'),
);
assert.equal(
  routeSegment('Je veux une fraîcheur acidulée qui évoque les agrumes.')
    .backendText,
  'Je veux une fraîcheur acidulée.',
);
assert.equal(
  routeSegment('Je ne veux pas de sucre ni de citron.').backendText,
  'Je ne veux pas de sucre.',
);
assert.equal(
  routeSegment('Pas de citron, mais une ambiance boisée.').backendText,
  'une ambiance boisée.',
);
const { encodeSegment } = await import('../src/services/liveProtocol.ts');
assert.equal(
  JSON.parse(encodeSegment('session', 'segment', mixed.backendText)).text,
  'Je veux une fraîcheur acidulée.',
);
console.log(
  'OK : filtrage avant WebSocket, mots entiers, options locales, segments vides ignorés, contexte non réservé conservé.',
);
