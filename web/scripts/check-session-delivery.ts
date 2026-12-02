import assert from 'node:assert/strict';
import {
  SessionSocket,
  type ChoiceDelivery,
} from '../src/services/sessionSocket.ts';
import type { ShareSnapshot } from '../src/types/moodboard.ts';

// Deterministic clock and transport: verify the development mount/cleanup cycle,
// timeout recovery, and a fresh attempt. No remote service or browser needed.
let now = 1000;
let sequence = 0;
const timers = new Map<number, { at: number; callback: () => void }>();
const setTimer = (callback: () => void, delay = 0) => {
  const id = ++sequence;
  timers.set(id, { at: now + delay, callback });
  return id;
};
const clearTimer = (id: number) => {
  timers.delete(id);
};
function advance(ms: number) {
  const end = now + ms;
  while (true) {
    const next = [...timers]
      .filter(([, t]) => t.at <= end)
      .sort((a, b) => a[1].at - b[1].at)[0];
    if (!next) break;
    timers.delete(next[0]);
    now = next[1].at;
    next[1].callback();
  }
  now = end;
}
class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;
  static all: FakeSocket[] = [];
  readyState = 0;
  bufferedAmount = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeSocket.all.push(this);
  }
  send(text: string) {
    this.sent.push(text);
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  close(code = 1000) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}
Object.defineProperty(globalThis, 'window', {
  value: {
    location: { href: 'https://test.example/' },
    setTimeout: setTimer,
    clearTimeout: clearTimer,
    setInterval: () => ++sequence,
    clearInterval: clearTimer,
  },
});
Object.defineProperty(globalThis, 'WebSocket', { value: FakeSocket });
const realNow = Date.now;
Date.now = () => now;
const options = { roomId: 'a'.repeat(32), onState: () => {} };
const discarded = new SessionSocket(options);
discarded.connect();
discarded.close();
advance(1);
assert.equal(
  FakeSocket.all.length,
  0,
  'StrictMode cleanup cancels the deferred connection',
);
const delivery: ChoiceDelivery[] = [];
const viewer = new SessionSocket({
  ...options,
  onChoiceDelivery: (d) => delivery.push(d),
});
try {
  viewer.connect();
  viewer.connect();
  advance(1);
  assert.equal(FakeSocket.all.length, 1);
  const socket = FakeSocket.all[0];
  socket.open();
  socket.receive({ type: 'ready', delta: true });
  socket.receive({ type: 'presence', hostOnline: true });
  const requestId = 'b'.repeat(32) + ':fruit';
  const state: ShareSnapshot = {
    company: 'Test',
    status: 'running',
    keywords: [],
    images: [],
    insights: [],
    updatedAt: now,
    interaction: {
      ids: ['fruit'],
      choices: {},
      request: { categoryId: 'fruit', requestId },
    },
  };
  socket.receive({ type: 'snapshot-begin' });
  socket.receive({ type: 'snapshot-chunk', data: JSON.stringify(state) });
  socket.receive({ type: 'snapshot-end' });
  const action = {
    type: 'choice' as const,
    categoryId: 'fruit' as const,
    requestId,
    optionId: 'citron',
    fallback: true,
  };
  assert.equal(viewer.send(action), true);
  assert.equal(
    viewer.send(action),
    false,
    'a pending decision cannot be duplicated by clicking',
  );
  socket.receive({ type: 'choice-receipt', requestId, status: 'rejected' });
  assert.equal(
    delivery.at(-1)?.state,
    'failed',
    'explicit rejection releases the UI immediately',
  );
  assert.equal(viewer.send(action), true);
  socket.receive({ type: 'choice-receipt', requestId, status: 'forwarded' });
  assert.equal(delivery.at(-1)?.state, 'pending', 'forwarded is not applied');
  // The host never confirms. The network timeout must release the UI.
  advance(21000);
  assert.equal(delivery.at(-1)?.state, 'failed');
  assert.equal(viewer.send(action), true, 'user can retry after timeout');
  socket.receive({
    type: 'snapshot-patch',
    changes: {
      interaction: {
        ids: ['fruit'],
        choices: {},
        lastDecision: {
          categoryId: 'fruit',
          requestId,
          optionId: 'citron',
          dismissed: false,
        },
      },
    },
  });
  assert.equal(delivery.at(-1)?.state, 'applied');
  const sent = socket.sent.length;
  advance(2000);
  assert.equal(
    socket.sent.length,
    sent,
    'no retry after authoritative confirmation',
  );
  console.log(
    'OK : montage StrictMode annulé, confirmation réelle, délai de secours, nouvelle tentative, arrêt des renvois.',
  );
} finally {
  viewer.close();
  Date.now = realNow;
}
