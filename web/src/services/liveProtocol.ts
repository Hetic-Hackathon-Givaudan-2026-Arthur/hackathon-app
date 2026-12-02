import type {
  Confidence,
  Insight,
  Keyword,
  MoodboardImage,
} from '../types/moodboard';

export interface ImageMetadata {
  image_id: string;
  content_type: string;
  byte_length: number;
}

export type DataAiEvent =
  | {
      type: 'analysis';
      analysisId: string;
      supersedesAnalysisId?: string;
      removedConcepts?: string[];
      visualKeywords?: string[];
      confidence: Confidence;
      insight: Insight | null;
      keywords: Keyword[];
    }
  | {
      type: 'visual';
      analysisId: string;
      confidence: Confidence;
      images: ImageMetadata[];
    }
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

/** Convertit un niveau inconnu en prudence par défaut. */
function confidence(value: unknown): Confidence {
  return value === 'high' || value === 'medium' || value === 'low'
    ? value
    : 'low';
}

/** Décode les résultats backend et conserve leur niveau de confiance. */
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
    const supersedesAnalysisId = analysis.supersedes_analysis_id;
    if (supersedesAnalysisId !== undefined && !nonempty(supersedesAnalysisId))
      return null;
    const rawRemovedConcepts = analysis.removed_concepts;
    if (
      rawRemovedConcepts !== undefined &&
      (!Array.isArray(rawRemovedConcepts) ||
        rawRemovedConcepts.some((concept) => !nonempty(concept)))
    )
      return null;
    const removedConcepts = Array.isArray(rawRemovedConcepts)
      ? rawRemovedConcepts.filter(nonempty).map((concept) => concept.trim())
      : [];
    const rawVisualKeywords = analysis.visual_keywords;
    if (
      rawVisualKeywords !== undefined &&
      (!Array.isArray(rawVisualKeywords) ||
        rawVisualKeywords.some((keyword) => !nonempty(keyword)))
    )
      return null;
    const visualKeywords = Array.isArray(rawVisualKeywords)
      ? rawVisualKeywords.filter(nonempty).map((keyword) => keyword.trim())
      : [];
    const text = record(analysis.text);
    if (!text) return null;
    const level = confidence(text.confidence);
    // Le backend ne fournit aucune citation ni preuve d'origine.
    const insight: Insight | null = nonempty(text.idea)
      ? {
          text: text.idea.trim(),
          origin: 'interpretation',
          sources: [],
          confidence: level,
        }
      : null;
    const keywords: Keyword[] = Array.isArray(text.details)
      ? text.details.filter(nonempty).map((value) => ({
          text: value.trim(),
          origin: 'interpretation',
          sources: [],
          confidence: level,
        }))
      : [];
    return {
      type: 'analysis',
      analysisId,
      ...(nonempty(supersedesAnalysisId) ? { supersedesAnalysisId } : {}),
      ...(removedConcepts.length ? { removedConcepts } : {}),
      ...(visualKeywords.length ? { visualKeywords } : {}),
      confidence: level,
      insight,
      keywords,
    };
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
      images.push({
        image_id: img.image_id,
        content_type: img.content_type,
        byte_length: img.byte_length,
      });
    }
    return {
      type: 'visual',
      analysisId,
      confidence: confidence(analysis.confidence),
      images,
    };
  }
  return null;
}

/** Construit une image autonome et lui associe la confiance de son analyse. */
export function makeMoodboardImage(
  analysisId: string,
  meta: ImageMetadata,
  bytes: ArrayBuffer,
  confidenceLevel?: Confidence,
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
    ...(confidenceLevel ? { confidence: confidenceLevel } : {}),
  };
}

/** Une trame JSON visual_result annonce les trames binaires suivantes, dans l'ordre. */
export class VisualFrames {
  private queue: {
    analysisId: string;
    meta: ImageMetadata;
    confidence?: Confidence;
  }[] = [];
  /** Associe les prochains blocs binaires à leur analyse et à sa confiance. */
  announce(
    analysisId: string,
    images: ImageMetadata[],
    confidenceLevel?: Confidence,
  ) {
    if (this.queue.length)
      throw new Error('Un lot d’images précédent est incomplet.');
    this.queue = images.map((meta) => ({
      analysisId,
      meta,
      confidence: confidenceLevel,
    }));
  }
  /** Consomme le prochain bloc binaire annoncé par le protocole. */
  consume(bytes: ArrayBuffer): MoodboardImage {
    const next = this.queue.shift();
    if (!next) throw new Error('Image reçue sans descripteur.');
    return makeMoodboardImage(
      next.analysisId,
      next.meta,
      bytes,
      next.confidence,
    );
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
