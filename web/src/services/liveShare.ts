import type { ShareSnapshot } from '../types/moodboard';

export type LiveShareMessage =
  { type: 'request' } | { type: 'snapshot'; snapshot: ShareSnapshot };

/** Dedicated same-origin channel: large data URLs do not have to fit in localStorage. */
export function openLiveShare(shareId: string): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === 'undefined'
      ? null
      : new BroadcastChannel(`accordel:experience:${shareId}`);
  } catch {
    return null;
  }
}
