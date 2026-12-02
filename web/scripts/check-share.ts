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

// Seul le commercial ouvre une scène, les messages d'une scène ancienne sont rejetés.
const { resolveChoiceAction } = await import('../src/services/liveShare.ts');
const request = { categoryId: 'fruit' as const, requestId: 'request-1' };
const interactive = buildSnapshot('Parfumeur', [], [], [], 'running', {
  ids: ['fruit'],
  choices: {},
  request,
});
const action = {
  type: 'choice',
  ...request,
  optionId: 'citron',
  fallback: false,
};
const choice = resolveChoiceAction(
  { ...action, src: 'https://invalid.example' },
  interactive,
);
assert.equal(choice?.choice?.src, '/images/bank/citron.jpg');
assert.equal(choice?.choice?.option.label, 'Citron');
assert.equal(
  resolveChoiceAction(
    { ...action, optionId: 'kiwi', fallback: true },
    interactive,
  )?.choice?.src,
  '/images/fallback/kiwi.jpg',
);
assert.deepEqual(
  resolveChoiceAction({ ...action, optionId: null }, interactive),
  { ...request, choice: null, dismissed: false },
);
assert.deepEqual(
  resolveChoiceAction({ type: 'choice-dismiss', ...request }, interactive),
  { ...request, choice: null, dismissed: true },
);
assert.equal(
  resolveChoiceAction(
    { ...action, categoryId: 'sud', optionId: 'calanques' },
    interactive,
  ),
  null,
);
assert.equal(
  resolveChoiceAction({ ...action, optionId: 'calanques' }, interactive),
  null,
);
assert.equal(
  resolveChoiceAction({ ...action, fallback: undefined }, interactive),
  null,
);
assert.equal(
  resolveChoiceAction({ ...action, requestId: 'old' }, interactive),
  null,
);
assert.equal(
  resolveChoiceAction({ ...action, requestId: undefined }, interactive),
  null,
);
assert.equal(
  resolveChoiceAction(action, {
    ...interactive,
    interaction: { ids: ['fruit'], choices: {} },
  }),
  null,
);
assert.equal(
  resolveChoiceAction(action, { ...interactive, status: 'finished' }),
  null,
);
assert.equal(
  resolveChoiceAction(action, { ...interactive, status: 'idle' }),
  null,
);
console.log(
  'OK : ouverture de scène autorisée, nonce, annulation, retrait et refus des réponses anciennes.',
);

import { resolveSpeechMessage } from '../src/services/liveShare.ts';
import {
  availableChoices,
  openChoiceRequest,
} from '../src/data/choiceQueue.ts';
assert.deepEqual(
  resolveSpeechMessage({
    type: 'speech-final',
    id: 'segment-1',
    text: '  Un accord boisé  ',
  }),
  { type: 'speech-final', id: 'segment-1', text: 'Un accord boisé' },
);
assert.equal(
  resolveSpeechMessage({ type: 'speech-final', id: 'segment-1', text: '  ' }),
  null,
);
assert.equal(
  resolveSpeechMessage({ type: 'speech-final', text: 'Ambre' }),
  null,
);
assert.equal(
  resolveSpeechMessage({ type: 'speech-state', listening: 'true' }),
  null,
);
assert.deepEqual(
  resolveSpeechMessage({
    type: 'speech-state',
    listening: true,
    supported: true,
    interim: 'Une note',
    error: '',
  }),
  {
    type: 'speech-state',
    listening: true,
    supported: true,
    interim: 'Une note',
    error: '',
  },
);
assert.deepEqual(availableChoices([], []), []);
assert.deepEqual(availableChoices(['fruit', 'sud'], []), ['fruit', 'sud']);
assert.equal(openChoiceRequest('fruit', [], [], 'session'), undefined);
const opened = openChoiceRequest('fruit', ['fruit', 'sud'], [], 'session');
assert.deepEqual(opened, { categoryId: 'fruit', requestId: 'session:fruit' });
assert.equal(
  openChoiceRequest('sud', ['fruit', 'sud'], [], 'session', opened),
  undefined,
);
assert.deepEqual(availableChoices(['fruit', 'sud'], ['fruit']), ['sud']);
assert.equal(
  openChoiceRequest('fruit', ['fruit'], ['fruit'], 'session'),
  undefined,
);
assert.notEqual(
  openChoiceRequest('fruit', ['fruit'], [], 'session')?.requestId,
  openChoiceRequest('fruit', ['fruit'], [], 'new-session')?.requestId,
);
console.log(
  'OK : détection sans ouverture, déclenchement manuel, scène unique et nonce par session.',
);

// Clipboard success and explicit fallback when permission is denied or unavailable.
const { copyShareLink } = await import('../src/services/share.ts');
let copiedText = '';
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {
    clipboard: {
      async writeText(text: string) {
        copiedText = text;
      },
    },
  },
});
assert.equal(await copyShareLink(shareUrl(id)), true);
assert.equal(copiedText, shareUrl(id));
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {
    clipboard: {
      async writeText() {
        throw new Error('Permission denied');
      },
    },
  },
});
assert.equal(await copyShareLink(shareUrl(id)), false);
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {},
});
assert.equal(await copyShareLink(shareUrl(id)), false);
console.log(
  'OK : copie du lien, refus de permission et presse-papiers indisponible.',
);
