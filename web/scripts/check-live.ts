import assert from 'node:assert/strict';
import {
  decodeDataAiMessage,
  encodeSegment,
  analysisSocketUrl,
  VisualFrames,
} from '../src/services/liveProtocol.ts';
import { originLabel } from '../src/constants/origins.ts';
import { DataAiSocket } from '../src/services/dataAiSocket.ts';
import type { DataAiEvent } from '../src/services/liveProtocol.ts';
import type { MoodboardImage } from '../src/types/moodboard.ts';

const session = 'session-test';
const analysisId = 'analysis_123';
const textMessage = JSON.stringify({
  event: 'analysis_result',
  session_id: session,
  analysis: {
    analysis_id: analysisId,
    text: {
      idea: 'Ambiance marine',
      details: ['Bleu', 'Lumière'],
      confidence: 'high',
    },
  },
  queued_at: '2026-01-01T00:00:00Z',
  sent: false,
});
const bytes = Uint8Array.from([137, 80, 78, 71]).buffer;
const visualMessage = JSON.stringify({
  event: 'visual_result',
  session_id: session,
  analysis: {
    analysis_id: analysisId,
    confidence: 'high',
    images: [
      { image_id: 'img_1', content_type: 'image/png', byte_length: 4 },
      { image_id: 'img_2', content_type: 'image/jpeg', byte_length: 4 },
    ],
  },
});
assert.deepEqual(JSON.parse(encodeSegment(session, 'seg-1', ' Bonjour ')), {
  session_id: session,
  segment_id: 'seg-1',
  text: 'Bonjour',
});
assert.equal(
  analysisSocketUrl('', 'http://localhost:5173/'),
  'ws://localhost:5173/ws/analyse',
);
assert.equal(
  analysisSocketUrl('http://localhost:8001', 'http://localhost:5173/'),
  'ws://localhost:8001/ws/analyse',
);
assert.equal(
  analysisSocketUrl('wss://example.org/ws/', 'https://example.org/'),
  'wss://example.org/ws/analyse',
);
assert.equal(
  analysisSocketUrl('/ws/analyse', 'http://localhost:5173/'),
  'ws://localhost:5173/ws/analyse',
);
assert.equal(
  analysisSocketUrl('wss://example.org/ws/analyse/', 'https://example.org/'),
  'wss://example.org/ws/analyse',
);
assert.equal(decodeDataAiMessage('{', session), null);
assert.equal(decodeDataAiMessage(textMessage, 'another-session'), null);
assert.equal(decodeDataAiMessage('{"type":"suggestions"}', session), null);
assert.deepEqual(decodeDataAiMessage(textMessage, session), {
  type: 'analysis',
  analysisId,
  confidence: 'high',
  insight: {
    text: 'Ambiance marine',
    origin: 'interpretation',
    sources: [],
    confidence: 'high',
  },
  keywords: ['Bleu', 'Lumière'].map((text) => ({
    text,
    origin: 'interpretation',
    sources: [],
    confidence: 'high',
  })),
});
const replacementEvent = decodeDataAiMessage(
  JSON.stringify({
    event: 'analysis_result',
    session_id: session,
    analysis: {
      analysis_id: 'analysis-new',
      supersedes_analysis_id: analysisId,
      removed_concepts: ['tomates'],
      visual_keywords: ['calanques'],
      text: { idea: 'Nouvelle direction', details: [], confidence: 'high' },
    },
  }),
  session,
);
assert.equal(replacementEvent?.type, 'analysis');
if (replacementEvent?.type !== 'analysis')
  throw new Error('Remplacement absent');
assert.equal(replacementEvent.supersedesAnalysisId, analysisId);
assert.deepEqual(replacementEvent.removedConcepts, ['tomates']);
assert.deepEqual(replacementEvent.visualKeywords, ['calanques']);
for (const level of ['medium', 'low'] as const) {
  const message = JSON.stringify({
    event: 'analysis_result',
    session_id: session,
    analysis: {
      analysis_id: analysisId,
      text: { idea: 'Sens ambigu', details: [], confidence: level },
    },
  });
  const event = decodeDataAiMessage(message, session);
  assert.equal(event?.type, 'analysis');
  if (event?.type !== 'analysis') throw new Error('Analyse absente');
  assert.equal(event.confidence, level);
  assert.equal(
    originLabel('interpretation', event.confidence),
    'Interprétations incertaines',
  );
}
assert.equal(originLabel('interpretation', 'high'), 'Certitudes');
assert.deepEqual(
  decodeDataAiMessage(
    '{"event":"error","code":"invalid_segment","message":"invalid"}',
    session,
  ),
  { type: 'error', code: 'invalid_segment', message: 'invalid' },
);
const visual = decodeDataAiMessage(visualMessage, session);
assert.equal(visual?.type, 'visual');
if (visual?.type !== 'visual') throw new Error('Descripteurs absents');
const frames = new VisualFrames();
frames.announce(analysisId, visual.images, visual.confidence);
const firstImage = frames.consume(bytes);
assert.equal(firstImage.src, 'data:image/png;base64,iVBORw==');
assert.equal(firstImage.confidence, 'high');
assert.equal(frames.consume(bytes).id, `${analysisId}:img_2`);
assert.throws(() => frames.consume(bytes));
frames.announce(analysisId, visual.images);
assert.throws(() => frames.consume(new ArrayBuffer(1)), /Taille/);
frames.reset();
assert.throws(() => frames.consume(bytes));

// Test du transport avec un WebSocket simulé (pas de serveur ni de micro requis).
class FakeSocket {
  static OPEN = 1;
  static instance: FakeSocket;
  readyState = 0;
  binaryType = '';
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string | ArrayBuffer }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.instance = this;
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(data: string | ArrayBuffer) {
    this.onmessage?.({ data });
  }
}
Object.defineProperty(globalThis, 'window', {
  value: {
    location: { href: 'http://localhost:5173/' },
    setTimeout,
    clearTimeout,
  },
});
Object.defineProperty(globalThis, 'WebSocket', { value: FakeSocket });
const events: DataAiEvent[] = [];
const images: MoodboardImage[] = [];
const states: string[] = [];
const errors: string[] = [];
const socket = new DataAiSocket('/ws', session, {
  onEvent: (event) => events.push(event),
  onImage: (image) => images.push(image),
  onState: (state) => states.push(state),
  onError: (message) => errors.push(message),
});
socket.connect();
const ws = FakeSocket.instance;
assert.equal(ws.url, 'ws://localhost:5173/ws/analyse');
assert.equal(ws.binaryType, 'arraybuffer');
assert.equal(socket.sendTranscript('Un'), true);
assert.equal(ws.sent.length, 0);
ws.open();
for (const text of ['Deux', 'Trois', 'Quatre', 'Cinq'])
  assert.equal(socket.sendTranscript(text), true);
assert.equal(ws.sent.length, 5);
const payloads = ws.sent.map((value) => JSON.parse(value));
assert.equal(new Set(payloads.map((value) => value.segment_id)).size, 5);
assert.ok(payloads.every((value) => value.session_id === session));
assert.deepEqual(
  payloads.map((value) => value.text),
  ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'],
);
assert.deepEqual(Object.keys(payloads[0]).sort(), [
  'segment_id',
  'session_id',
  'text',
]);
ws.receive(textMessage);
ws.receive(visualMessage);
ws.receive(bytes);
ws.receive(bytes);
assert.equal(events.length, 2);
assert.equal(images.length, 2);
assert.deepEqual(states, ['connecting', 'connected']);
assert.equal(errors.length, 0);
assert.equal(images[0].confidence, 'high');
socket.close();
assert.equal(socket.sendTranscript('Six'), false);
console.log(
  'OK : contrat backend, session, segments, analyse, erreurs, images binaires et transport simulé.',
);
