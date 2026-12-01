import { useEffect, useState } from 'react';
import { ClientView } from '../components/ClientView';
import { isShareKey, readSnapshot } from '../services/share';
import { openLiveShare } from '../services/liveShare';
import type { LiveShareMessage } from '../services/liveShare';
import type { ShareSnapshot } from '../types/moodboard';

/** Live read-only view, same browser/origin. Storage is a fallback and a refresh cache. */
export function ClientRoute({ shareId }: { shareId: string }) {
  const [snapshot, setSnapshot] = useState(() => readSnapshot(shareId));
  useEffect(() => {
    const receive = (next: ShareSnapshot | null) => {
      if (next) setSnapshot(previous => !previous || next.updatedAt >= previous.updatedAt ? next : previous);
    };
    const onStorage = (event: StorageEvent) => { if (isShareKey(event.key)) receive(readSnapshot(shareId)); };
    window.addEventListener('storage', onStorage);
    const channel = openLiveShare(shareId);
    if (channel) {
      channel.onmessage = (event: MessageEvent<LiveShareMessage>) => { if (event.data?.type === 'snapshot') receive(event.data.snapshot); };
      channel.postMessage({ type: 'request' });
    }
    receive(readSnapshot(shareId));
    return () => { window.removeEventListener('storage', onStorage); channel?.close(); };
  }, [shareId]);
  return <ClientView snapshot={snapshot} />;
}
