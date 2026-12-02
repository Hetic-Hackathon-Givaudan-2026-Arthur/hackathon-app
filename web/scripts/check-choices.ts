import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  CATEGORIES,
  detectCategories,
  searchOptions,
  choiceImage,
  choiceKeywords,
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
console.log(
  'OK : déclencheurs, accents, mots entiers, recherche FR/EN, options complémentaires, 19 illustrations, provenance et dédoublonnage.',
);

const { routeSegment } = await import('../src/data/choiceRouting.ts');
const { encodeSegment } = await import('../src/services/liveProtocol.ts');
assert.deepEqual(routeSegment('  AGRUMES !  '), {
  categories: ['fruit'],
  backendText: 'AGRUMES !',
});
for (const text of [
  'Je voudrais des agrumes.',
  'Citron, orange et mandarine.',
  'Je ne veux pas de sucre ni de citron.',
  'Une mousse légère sur la peau.',
  'Un accord boisé.',
]) {
  const routed = routeSegment(text);
  assert.equal(routed.backendText, text);
  assert.equal(
    JSON.parse(encodeSegment('session', 'segment', routed.backendText)).text,
    text,
  );
}
assert.equal(routeSegment('   ').backendText, '');
console.log(
  'OK : les déclencheurs sont détectés localement et le texte final intégral reste compatible avec le WebSocket.',
);

for (const id of ['calanques', 'village-pierre', 'oliveraie', 'marche']) {
  assert.equal(imageBank[id].src, `/images/bank/${id}.avif`);
  assert.ok(existsSync(`public${imageBank[id].src}`));
  assert.ok(existsSync(`public${imageBank[id].fallback}`));
}
assert.equal(imageBank.port.fallback, '/images/fallback/port.jpg');
console.log('OK : les quatre photographies AVIF du Sud et le port JPG.');
