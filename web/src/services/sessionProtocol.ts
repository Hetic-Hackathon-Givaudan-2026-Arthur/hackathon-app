import { analysisSocketUrl } from './liveProtocol.ts';
import type { ShareSnapshot } from '../types/moodboard.ts';

export const SNAPSHOT_CHUNK = 256 * 1024;
export const MAX_SNAPSHOT = 64 * 1024 * 1024;

/** The invitation cannot be used to impersonate the commercial. */
export async function roomIdForOwner(ownerKey: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(ownerKey),
  );
  return Array.from(new Uint8Array(digest).slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export function sessionSocketUrl(
  analysisBase: string,
  pageUrl: string,
): string {
  const url = new URL(analysisSocketUrl(analysisBase, pageUrl));
  url.pathname = url.pathname.replace(/\/ws\/analyse$/, '/ws/session');
  return url.href;
}

/** Do not split UTF-16 surrogate pairs at a WebSocket message boundary. */
export function* snapshotChunks(text: string): Generator<string> {
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + SNAPSHOT_CHUNK, text.length);
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--;
    yield text.slice(start, end);
    start = end;
  }
}

const SNAPSHOT_FIELDS = [
  'company',
  'keywords',
  'insights',
  'images',
  'status',
  'interaction',
  'updatedAt',
] as const;

/** A patch includes only changed fields. URLs are tiny; image bytes never enter new snapshots. */
export function snapshotPatch(
  previous: ShareSnapshot,
  next: ShareSnapshot,
): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  for (const key of SNAPSHOT_FIELDS) {
    if (JSON.stringify(previous[key]) !== JSON.stringify(next[key]))
      changes[key] = next[key] ?? null;
  }
  return changes;
}

function validatedSnapshot(value: unknown): ShareSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const snapshot = value as ShareSnapshot;
  return typeof snapshot.company === 'string' &&
    Array.isArray(snapshot.images) &&
    Array.isArray(snapshot.keywords) &&
    Array.isArray(snapshot.insights) &&
    typeof snapshot.updatedAt === 'number'
    ? snapshot
    : null;
}

export class SnapshotReceiver {
  private chunks: string[] | null = null;
  private size = 0;
  private baseline: ShareSnapshot | null = null;
  reset() {
    this.chunks = null;
    this.size = 0;
    this.baseline = null;
  }
  receive(message: Record<string, unknown>): ShareSnapshot | null {
    if (message.type === 'snapshot-patch' && this.baseline && !this.chunks) {
      if (
        !message.changes ||
        typeof message.changes !== 'object' ||
        Array.isArray(message.changes)
      )
        return null;
      const changes = message.changes as Record<string, unknown>;
      const next = { ...this.baseline } as Record<string, unknown>;
      for (const key of SNAPSHOT_FIELDS) {
        if (!Object.hasOwn(changes, key)) continue;
        if (
          changes[key] === null &&
          (key === 'status' || key === 'interaction')
        )
          delete next[key];
        else next[key] = changes[key];
      }
      const snapshot = validatedSnapshot(next);
      if (snapshot) this.baseline = snapshot;
      return snapshot;
    }
    if (message.type === 'snapshot-begin') {
      this.chunks = [];
      this.size = 0;
    } else if (message.type === 'snapshot-chunk' && this.chunks) {
      const data = message.data;
      if (
        typeof data !== 'string' ||
        data.length > SNAPSHOT_CHUNK * 2 ||
        this.size + data.length > MAX_SNAPSHOT
      ) {
        this.reset();
      } else if (data) {
        this.chunks.push(data);
        this.size += data.length;
      }
    } else if (message.type === 'snapshot-end' && this.chunks) {
      const text = this.chunks.join('');
      this.chunks = null;
      this.size = 0;
      try {
        const snapshot = validatedSnapshot(JSON.parse(text));
        if (snapshot) this.baseline = snapshot;
        return snapshot;
      } catch {
        /* ignore incomplete or invalid snapshot */
      }
    }
    return null;
  }
}
