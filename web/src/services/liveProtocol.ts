import type { Insight, Keyword, MoodboardImage } from '../types/moodboard';

export interface ImageMetadata {
  image_id: string;
  content_type: string;
  byte_length: number;
  image_url?: string;
}

export type DataAiEvent =
  | {
      type: 'analysis';
      analysisId: string;
      insight: Insight | null;
      keywords: Keyword[];
    }
  | { type: 'visual'; analysisId: string; images: ImageMetadata[] }
  | { type: 'error'; code: string; message: string };

export function encodeSegment(
  sessionId: string,
  segmentId: string,
  text: string,
): string {
  return JSON.stringify({
    session_id: sessionId,
    segment_id: segmentId,
    text: text.trim(),
  });
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function decodeDataAiMessage(
  raw: string,
  sessionId: string,
): DataAiEvent | null {
  let data: Record<string, unknown> | null;
  try {
    data = record(JSON.parse(raw));
  } catch {
    return null;
  }
  if (!data) return null;
  if (data.event === 'error') {
    return {
      type: 'error',
      code: nonempty(data.code) ? data.code : 'unknown',
      message: nonempty(data.message) ? data.message : 'Erreur du serveur.',
    };
  }
  if (data.session_id !== sessionId) return null;
  const analysis = record(data.analysis);
  if (!analysis || !nonempty(analysis.analysis_id)) return null;
  const analysisId = analysis.analysis_id;
  if (data.event === 'analysis_result') {
    const text = record(analysis.text);
    if (!text) return null;
    // Le backend ne fournit aucune citation ni preuve d'origine.
    const insight: Insight | null = nonempty(text.idea)
      ? { text: text.idea.trim(), origin: 'interpretation', sources: [] }
      : null;
    const keywords: Keyword[] = Array.isArray(text.details)
      ? text.details.filter(nonempty).map((value) => ({
          text: value.trim(),
          origin: 'interpretation',
          sources: [],
        }))
      : [];
    return { type: 'analysis', analysisId, insight, keywords };
  }
  if (data.event === 'visual_result' && Array.isArray(analysis.images)) {
    const images: ImageMetadata[] = [];
    // Ne pas filtrer un descripteur invalide : cela désynchroniserait les trames binaires.
    for (const value of analysis.images) {
      const img = record(value);
      if (
        !img ||
        !nonempty(img.image_id) ||
        !nonempty(img.content_type) ||
        typeof img.byte_length !== 'number' ||
        !Number.isSafeInteger(img.byte_length) ||
        img.byte_length < 0
      )
        return null;
      if (
        img.image_url !== undefined &&
        (typeof img.image_url !== 'string' ||
          !/^\/api\/images\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(
            img.image_url,
          ) ||
          img.byte_length !== 0 ||
          img.content_type !== 'image/webp')
      )
        return null;
      images.push({
        image_id: img.image_id,
        content_type: img.content_type,
        byte_length: img.byte_length,
        ...(typeof img.image_url === 'string'
          ? { image_url: img.image_url }
          : {}),
      });
    }
    return { type: 'visual', analysisId, images };
  }
  return null;
}

export function makeMoodboardImage(
  analysisId: string,
  meta: ImageMetadata,
  bytes: ArrayBuffer,
): MoodboardImage {
  if (bytes.byteLength !== meta.byte_length || !bytes.byteLength)
    throw new Error('Taille de l’image invalide.');
  const mime = meta.content_type.toLowerCase().trim();
  if (
    ![
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/avif',
    ].includes(mime)
  ) {
    throw new Error(`Format d’image non pris en charge : ${mime}`);
  }
  // URL autonome : utilisable dans le partage local et le brief HTML, sans endpoint REST.
  const view = new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < view.length; i += 8192)
    binary += String.fromCharCode(...view.subarray(i, i + 8192));
  return {
    id: `${analysisId}:${meta.image_id}`,
    src: `data:${mime};base64,${btoa(binary)}`,
    title: 'Inspiration visuelle',
    alt: 'Visuel proposé par le backend',
    category: 'Inspiration',
    origin: 'interpretation',
    sources: [],
  };
}

/** Resolve a signed image path against the API, never against a separate Netlify frontend. */
export function makeLinkedMoodboardImage(
  analysisId: string,
  meta: ImageMetadata,
  socketUrl: string,
): MoodboardImage {
  if (
    !meta.image_url ||
    !/^\/api\/images\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(meta.image_url)
  )
    throw new Error('URL image invalide.');
  const api = new URL(socketUrl);
  api.protocol = api.protocol === 'wss:' ? 'https:' : 'http:';
  const src = new URL(meta.image_url, api.origin).href;
  return {
    id: `${analysisId}:${meta.image_id}`,
    src,
    title: 'Inspiration visuelle',
    alt: 'Visuel proposé par le backend',
    category: 'Inspiration',
    origin: 'interpretation',
    sources: [],
  };
}

/** Une trame JSON visual_result annonce les trames binaires suivantes, dans l'ordre. */
export class VisualFrames {
  private queue: { analysisId: string; meta: ImageMetadata }[] = [];
  announce(analysisId: string, images: ImageMetadata[]) {
    if (this.queue.length)
      throw new Error('Un lot d’images précédent est incomplet.');
    this.queue = images
      .filter((meta) => !meta.image_url)
      .map((meta) => ({ analysisId, meta }));
  }
  consume(bytes: ArrayBuffer): MoodboardImage {
    const next = this.queue.shift();
    if (!next) throw new Error('Image reçue sans descripteur.');
    return makeMoodboardImage(next.analysisId, next.meta, bytes);
  }
  reset() {
    this.queue = [];
  }
}

/** La PR expose une route unique ; la session est transmise dans chaque message. */
export function analysisSocketUrl(base: string, pageUrl: string): string {
  const url = new URL(base || '/ws/analyse', pageUrl);
  if (url.protocol === 'http:') url.protocol = 'ws:';
  if (url.protocol === 'https:') url.protocol = 'wss:';
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:')
    throw new Error('URL WebSocket invalide.');
  const path = url.pathname.replace(/\/+$/, '');
  url.pathname = path.endsWith('/ws/analyse')
    ? path
    : path.endsWith('/ws')
      ? `${path}/analyse`
      : `${path}/ws/analyse`;
  url.hash = '';
  return url.href;
}
