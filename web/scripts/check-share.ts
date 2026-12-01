import assert from 'node:assert/strict';
import {
  buildSnapshot,
  isClientHash,
  isShareKey,
  readSnapshot,
  shareUrl,
  writeSnapshot,
} from '../src/services/share.ts';

const id = 'a'.repeat(32);
const otherId = 'b'.repeat(32);
const store = new Map<string, string>();
let fail = false;
Object.defineProperty(globalThis, 'window', {
  value: {
    location: { href: 'http://localhost:5173/#old' },
    localStorage: {
      setItem(key: string, value: string) {
        if (fail) throw new Error('quota');
        store.set(key, value);
      },
      getItem(key: string) {
        return store.get(key) ?? null;
      },
    },
  },
});
store.set('accordel:share', JSON.stringify({ company: 'Ancienne démo' }));
assert.equal(readSnapshot(id), null);
assert.equal(isClientHash(`#client-live-${id}`), true);
assert.equal(isClientHash('#client-crm-001-1-1'), false);
assert.equal(shareUrl(id), `http://localhost:5173/#client-live-${id}`);
const snapshot = buildSnapshot(
  'Parfumeur',
  [],
  [],
  [
    {
      id: '1',
      src: 'data:image/png;base64,iVBORw==',
      alt: 'Image',
      title: 'Ambre',
      category: 'Inspiration',
      origin: 'interpretation',
      sources: [],
    },
  ],
);
const liveSnapshot = buildSnapshot('Parfumeur', [], [], [], 'running');
assert.equal(liveSnapshot.status, 'running');
assert.equal(writeSnapshot(id, snapshot), true);
assert.deepEqual(readSnapshot(id), snapshot);
assert.equal(readSnapshot(otherId), null);
assert.equal(writeSnapshot(otherId, snapshot), true);
assert.equal(readSnapshot(id), null);
assert.equal(isShareKey('accordel:live-share:v2'), true);
fail = true;
assert.equal(writeSnapshot(id, snapshot), false);
console.log(
  'OK : partage réel, isolation de l’ancienne démo, images, erreur de stockage.',
);
