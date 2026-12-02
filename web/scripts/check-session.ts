import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  roomIdForOwner,
  sessionSocketUrl,
  SNAPSHOT_CHUNK,
  snapshotChunks,
  SnapshotReceiver,
  snapshotPatch,
} from '../src/services/sessionProtocol.ts';

const owner = 'a'.repeat(64);
assert.equal(
  await roomIdForOwner(owner),
  createHash('sha256').update(owner).digest('hex').slice(0, 32),
);
assert.equal(
  sessionSocketUrl(
    '/ws/analyse',
    'https://test.ngrok-free.app/#client-live-abc',
  ),
  'wss://test.ngrok-free.app/ws/session',
);
assert.equal(
  sessionSocketUrl(
    'wss://backend.example/ws/analyse',
    'https://front.example/',
  ),
  'wss://backend.example/ws/session',
);
assert.equal(
  sessionSocketUrl('/ws/analyse', 'http://localhost:5173/'),
  'ws://localhost:5173/ws/session',
);
const text =
  'a'.repeat(SNAPSHOT_CHUNK - 1) + '🍋' + 'b'.repeat(SNAPSHOT_CHUNK + 4);
const chunks = [...snapshotChunks(text)];
assert.equal(chunks.join(''), text);
assert.equal(chunks[0].length, SNAPSHOT_CHUNK - 1);
assert.ok(chunks.every((chunk) => chunk.length <= SNAPSHOT_CHUNK));
const state = {
  company: '900.care',
  status: 'running',
  keywords: [],
  insights: [],
  images: [
    {
      id: '1',
      src: 'data:image/jpeg;base64,' + 'a'.repeat(2 * SNAPSHOT_CHUNK),
    },
  ],
  updatedAt: 1,
};
const receiver = new SnapshotReceiver();
assert.equal(receiver.receive({ type: 'snapshot-begin' }), null);
for (const data of snapshotChunks(JSON.stringify(state)))
  assert.equal(receiver.receive({ type: 'snapshot-chunk', data }), null);
assert.deepEqual(receiver.receive({ type: 'snapshot-end' }), state);
receiver.receive({ type: 'snapshot-begin' });
receiver.receive({ type: 'snapshot-chunk', data: '{' });
receiver.reset();
assert.equal(receiver.receive({ type: 'snapshot-end' }), null);
console.log(
  'OK : invitations séparées du jeton commercial, URL locale/ngrok/Azure, Unicode, grandes images et remise à zéro après coupure.',
);

const previous = {
  ...state,
  images: [
    { ...state.images[0], src: 'https://backend.example/api/images/abc.def' },
  ],
};
const next = { ...previous, status: 'paused', updatedAt: 2 };
assert.deepEqual(snapshotPatch(previous as never, next as never), {
  status: 'paused',
  updatedAt: 2,
});
receiver.receive({ type: 'snapshot-begin' });
receiver.receive({ type: 'snapshot-chunk', data: JSON.stringify(previous) });
assert.deepEqual(receiver.receive({ type: 'snapshot-end' }), previous);
assert.deepEqual(
  receiver.receive({
    type: 'snapshot-patch',
    changes: { status: 'paused', updatedAt: 2 },
  }),
  next,
);
receiver.reset();
assert.equal(
  receiver.receive({ type: 'snapshot-patch', changes: { status: 'running' } }),
  null,
);
console.log(
  'OK : delta sans retransmission des images, récupération complète après reconnexion.',
);
