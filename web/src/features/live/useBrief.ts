import { useEffect, useRef, useState } from 'react';
import {
  buildSnapshot,
  createShareId,
  shareUrl,
  writeSnapshot,
} from '../../services/share';
import { openLiveShare } from '../../services/liveShare';
import type { LiveShareMessage } from '../../services/liveShare';
import { exportClientPage } from '../../services/exportClientPage';
import type {
  Insight,
  Keyword,
  MoodboardImage,
  MeetingStatus,
  ShareSnapshot,
} from '../../types/moodboard';

export function useBrief(
  company: string,
  keywords: Keyword[],
  insights: Insight[],
  images: MoodboardImage[],
  status: MeetingStatus,
) {
  const [shareId] = useState(createShareId);
  const [shared, setShared] = useState(false);
  const [message, setMessage] = useState('');
  const channelRef = useRef<BroadcastChannel | null>(null);
  const latestRef = useRef<ShareSnapshot | null>(null);

  useEffect(() => {
    if (!shared) return;
    const channel = openLiveShare(shareId);
    channelRef.current = channel;
    if (!channel) return;
    channel.onmessage = (event: MessageEvent<LiveShareMessage>) => {
      if (event.data?.type === 'request' && latestRef.current)
        channel.postMessage({ type: 'snapshot', snapshot: latestRef.current });
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [shareId, shared]);

  useEffect(() => {
    if (!shared) return;
    const snapshot = buildSnapshot(company, keywords, insights, images, status);
    latestRef.current = snapshot;
    channelRef.current?.postMessage({ type: 'snapshot', snapshot });
    if (!writeSnapshot(shareId, snapshot)) {
      setMessage(
        channelRef.current
          ? 'Vue client en direct. Stockage local plein : gardez l’atelier ouvert ou exportez le brief.'
          : 'Stockage local indisponible. Exportez le brief en HTML.',
      );
    }
  }, [shareId, shared, company, keywords, insights, images, status]);

  function share() {
    const snapshot = buildSnapshot(company, keywords, insights, images, status);
    latestRef.current = snapshot;
    const persisted = writeSnapshot(shareId, snapshot);
    if (!persisted && typeof BroadcastChannel === 'undefined') {
      setMessage('Partage local impossible. Exportez le brief en HTML.');
      return;
    }
    setShared(true);
    channelRef.current?.postMessage({ type: 'snapshot', snapshot });
    window.open(shareUrl(shareId), '_blank', 'noopener,noreferrer');
    setMessage(
      'Vue client ouverte : les inspirations évoluent en direct dans cet onglet.',
    );
  }
  async function exportBrief() {
    try {
      const { fileName, outcome } = await exportClientPage(
        buildSnapshot(company, keywords, insights, images, status),
      );
      setMessage(
        outcome === 'requested'
          ? `Téléchargement demandé : ${fileName}.`
          : 'Export impossible.',
      );
    } catch {
      setMessage('Export impossible.');
    }
  }
  return { shared, message, share, exportBrief };
}
