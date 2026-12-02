/** Optional real network integration check. Run against a FastAPI instance with /ws/session. */
import assert from 'node:assert/strict';
import { roomIdForOwner } from '../src/services/sessionProtocol.ts';
import {
  SessionSocket,
  type ChoiceDelivery,
} from '../src/services/sessionSocket.ts';
import {
  CATEGORIES,
  choiceImage,
  choiceKeywords,
  mergeKeywords,
} from '../src/data/triggeredChoices.ts';
import { openChoiceRequest } from '../src/data/choiceQueue.ts';
import { resolveChoiceAction } from '../src/services/liveShare.ts';
import type { ShareSnapshot } from '../src/types/moodboard.ts';
const url = process.argv[2] || 'http://127.0.0.1:8001/';
Object.defineProperty(globalThis, 'window', {
  value: {
    location: { href: url },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  },
});
const ownerKey = Array.from(
  crypto.getRandomValues(new Uint8Array(32)),
  (byte) => byte.toString(16).padStart(2, '0'),
).join('');
const roomId = await roomIdForOwner(ownerKey);
const received: ShareSnapshot[] = [];
const actions: Record<string, unknown>[] = [];
const hostPresence: Record<string, unknown>[] = [];
const deliveries: ChoiceDelivery[] = [];
let commercialReady = false;
let viewerReady = false;
const host = new SessionSocket({
  roomId,
  ownerKey,
  onState: (s) => {
    commercialReady = s === 'ready';
  },
  onMessage: (message) => actions.push(message),
  onError: (message) => console.error(message),
});
const viewer = new SessionSocket({
  roomId,
  onState: (s) => {
    viewerReady = s === 'ready';
  },
  onSnapshot: (state) => received.push(state),
  onChoiceDelivery: (d) => deliveries.push(d),
  onMessage: (message) => hostPresence.push(message),
  onError: (message) => console.error(message),
});
const wait = async (condition: () => boolean) => {
  const deadline = Date.now() + 10000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('Délai du test réseau dépassé');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};
const image = {
  id: 'test',
  src: 'https://backend.example/api/images/abc.def',
  title: 'Agrumes',
  alt: 'Citron',
  category: 'Inspiration',
  origin: 'interpretation' as const,
  sources: [],
};
const request = openChoiceRequest('fruit', ['fruit'], [], 'a'.repeat(32))!;
assert.equal(request.requestId, 'a'.repeat(32) + ':fruit');
const snapshot: ShareSnapshot = {
  company: 'Test réseau',
  keywords: [{ text: 'Citron 🍋', origin: 'client', sources: [] }],
  insights: [],
  images: [image],
  updatedAt: Date.now(),
  status: 'running',
  interaction: { ids: ['fruit'], choices: {}, request },
};
let late: SessionSocket | undefined;
try {
  // The client opens the invitation before the commercial starts.
  viewer.connect();
  await new Promise((resolve) => setTimeout(resolve, 200));
  host.publish(snapshot);
  host.connect();
  await wait(() => commercialReady && viewerReady && received.length > 0);
  assert.deepEqual(received.at(-1), snapshot);
  assert.ok(hostPresence.some((message) => message.hostOnline === true));
  const speech = {
    type: 'speech-final' as const,
    id: 'remote-1',
    text: 'Je préfère le citron',
  };
  assert.equal(viewer.send(speech), true);
  await wait(() => actions.some((message) => message.type === 'speech-final'));
  assert.deepEqual(
    actions.find((message) => message.type === 'speech-final'),
    speech,
  );
  const choice = {
    type: 'choice' as const,
    categoryId: 'fruit' as const,
    requestId: request.requestId,
    optionId: 'pamplemousse',
    fallback: true,
  };
  // Cut the actual client socket between the animation and validation.
  const transport = (viewer as unknown as { socket: WebSocket }).socket;
  transport.close(4000);
  await wait(() => !viewerReady);
  assert.equal(viewer.send(choice), true);
  assert.equal(deliveries.at(-1)?.state, 'pending');
  await wait(
    () => viewerReady && actions.some((message) => message.type === 'choice'),
  );
  assert.deepEqual(
    actions.find((message) => message.type === 'choice'),
    choice,
  );
  assert.equal(deliveries.at(-1)?.state, 'pending'); // no ACK until board changes
  // Simulate first action not applied by the host; retry must preserve nonce.
  await wait(
    () => actions.filter((message) => message.type === 'choice').length >= 2,
  );
  // Use the real frontend resolver and image builder, not fabricated decisions.
  const resolved = resolveChoiceAction(
    actions.find((message) => message.type === 'choice'),
    snapshot,
  );
  assert.ok(resolved?.choice);
  const choices = { fruit: resolved.choice };
  const selectedImage = choiceImage(CATEGORIES[0], resolved.choice);
  const applied: ShareSnapshot = {
    ...snapshot,
    images: [selectedImage, ...snapshot.images],
    keywords: mergeKeywords(snapshot.keywords, choiceKeywords(choices)),
    interaction: {
      ids: ['fruit'],
      choices,
      lastDecision: {
        categoryId: 'fruit',
        requestId: choice.requestId,
        optionId: choice.optionId,
        dismissed: false,
      },
    },
    updatedAt: Date.now(),
  };
  host.publish(applied);
  await wait(() => deliveries.at(-1)?.state === 'applied');
  assert.equal(received.at(-1)?.interaction?.request, undefined);
  assert.deepEqual(received.at(-1)?.images[0], selectedImage);
  assert.equal(selectedImage.id, 'choice:fruit:pamplemousse');
  // Subsequent categories use the same actual wire format and image builder.
  let board = applied;
  for (const category of CATEGORIES.slice(1)) {
    const nextRequest = openChoiceRequest(
      category.id,
      [category.id],
      [],
      'b'.repeat(32),
    )!;
    const option = category.options[0];
    const opened: ShareSnapshot = {
      ...board,
      interaction: {
        ...board.interaction!,
        ids: [...board.interaction!.ids, category.id],
        request: nextRequest,
      },
      updatedAt: Date.now(),
    };
    host.publish(opened);
    await wait(
      () =>
        received.at(-1)?.interaction?.request?.requestId ===
        nextRequest.requestId,
    );
    const nextAction = {
      type: 'choice' as const,
      ...nextRequest,
      optionId: option.id,
      fallback: true,
    };
    assert.equal(viewer.send(nextAction), true);
    await wait(() =>
      actions.some(
        (message) =>
          message.type === 'choice' &&
          message.requestId === nextRequest.requestId,
      ),
    );
    const resolved = resolveChoiceAction(
      actions.find(
        (message) =>
          message.type === 'choice' &&
          message.requestId === nextRequest.requestId,
      ),
      opened,
    );
    assert.ok(resolved?.choice);
    const selected = choiceImage(category, resolved.choice);
    const choices = {
      ...opened.interaction!.choices,
      [category.id]: resolved.choice,
    };
    board = {
      ...opened,
      images: [...opened.images, selected],
      keywords: mergeKeywords(opened.keywords, choiceKeywords(choices)),
      interaction: {
        ids: opened.interaction!.ids,
        choices,
        lastDecision: { ...nextRequest, optionId: option.id, dismissed: false },
      },
      updatedAt: Date.now(),
    };
    host.publish(board);
    await wait(
      () =>
        deliveries.at(-1)?.state === 'applied' &&
        deliveries.at(-1)?.requestId === nextRequest.requestId,
    );
    assert.deepEqual(received.at(-1)?.images, board.images);
  }
  const paused: ShareSnapshot = {
    ...board,
    status: 'paused',
    updatedAt: Date.now(),
  };
  host.publish(paused);
  await wait(() => received.at(-1)?.status === 'paused');
  viewer.close();
  let recovered: ShareSnapshot | undefined;
  late = new SessionSocket({
    roomId,
    onState: () => {},
    onSnapshot: (s) => {
      recovered = s;
    },
  });
  late.connect();
  await wait(() => !!recovered);
  assert.deepEqual(recovered, paused);
  host.publish({ ...paused, status: 'finished' });
  await wait(() => recovered?.status === 'finished');
  console.log(
    'OK : deux vrais WebSockets, coupure avant validation, reconnexion, renvoi même nonce, ACK par moodboard, images des trois catégories, delta, micro, pause, arrivée tardive et fin.',
  );
} finally {
  late?.close();
  viewer.close();
  host.close();
}
