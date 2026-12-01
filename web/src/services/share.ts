import type {
  ChoiceInteraction,
  Insight,
  Keyword,
  MoodboardImage,
  ShareSnapshot,
} from '../types/moodboard.ts';

// Nouveau stockage : les anciens instantanés simulés ne sont jamais relus.
const KEY = 'accordel:live-share:v2';
const CLIENT_HASH = '#client-live-';
const validId = (id: string) => /^[a-f0-9]{32}$/.test(id);

export function createShareId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export function buildSnapshot(
  company: string,
  keywords: Keyword[],
  insights: Insight[],
  images: MoodboardImage[],
<<<<<<< HEAD
): ShareSnapshot {
  return { company, keywords, insights, images, updatedAt: Date.now() };
=======
  status?: MeetingStatus,
  interaction?: ChoiceInteraction,
): ShareSnapshot {
  return {
    company,
    keywords,
    insights,
    images,
    updatedAt: Date.now(),
    ...(status ? { status } : {}),
    ...(interaction ? { interaction } : {}),
  };
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
}
export function writeSnapshot(
  shareId: string,
  snapshot: ShareSnapshot,
): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ shareId, snapshot }));
    return true;
  } catch {
    return false;
  }
}
export function readSnapshot(shareId: string): ShareSnapshot | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as {
      shareId?: string;
      snapshot?: ShareSnapshot;
    };
    if (!validId(shareId) || stored.shareId !== shareId) return null;
    const snapshot = stored.snapshot;
    return typeof snapshot?.company === 'string' &&
      Array.isArray(snapshot.images) &&
      Array.isArray(snapshot.insights) &&
      Array.isArray(snapshot.keywords)
      ? snapshot
      : null;
  } catch {
    return null;
  }
}
export function isShareKey(key: string | null) {
  return key === KEY || key === null;
}
export function isClientHash(hash: string) {
  return (
    hash.startsWith(CLIENT_HASH) && validId(hash.slice(CLIENT_HASH.length))
  );
}
export function shareIdFromHash(hash: string) {
  return isClientHash(hash) ? hash.slice(CLIENT_HASH.length) : '';
}
export function shareUrl(shareId: string) {
  return window.location.href.split('#')[0] + CLIENT_HASH + shareId;
}
