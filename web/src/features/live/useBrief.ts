import { useEffect, useRef, useState } from 'react';
import {
  buildSnapshot,
  createShareId,
  shareUrl,
  writeSnapshot,
} from '../../services/share';
import { openLiveShare, resolveChoiceAction } from '../../services/liveShare';
import type {
  LiveShareMessage,
  ResolvedChoiceAction,
} from '../../services/liveShare';
import { exportClientPage } from '../../services/exportClientPage';
import type {
  ChoiceInteraction,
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
  interaction: ChoiceInteraction,
  onChoice: (action: ResolvedChoiceAction) => void,
) {
  const [shareId] = useState(createShareId);
  const [shared, setShared] = useState(false);
  const [message, setMessage] = useState('');
  const channelRef = useRef<BroadcastChannel | null>(null);
  const latestRef = useRef<ShareSnapshot | null>(null);

  const onChoiceRef = useRef(onChoice);
  useEffect(() => {
    onChoiceRef.current = onChoice;
  }, [onChoice]);

  useEffect(() => {
    if (!shared) return;
    const channel = openLiveShare(shareId);
    channelRef.current = channel;
    if (!channel) return;
    channel.onmessage = (event: MessageEvent<LiveShareMessage>) => {
      if (event.data?.type === 'request' && latestRef.current)
        channel.postMessage({ type: 'snapshot', snapshot: latestRef.current });
      if (event.data?.type === 'ping') channel.postMessage({ type: 'pong' });
      if (
        event.data?.type === 'choice' ||
        event.data?.type === 'choice-dismiss'
      ) {
        const action = resolveChoiceAction(event.data, latestRef.current);
        if (action) onChoiceRef.current(action);
        else if (latestRef.current)
          channel.postMessage({
            type: 'snapshot',
            snapshot: latestRef.current,
          });
      }
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [shareId, shared]);

  useEffect(() => {
    if (!shared) return;
    const snapshot = buildSnapshot(
      company,
      keywords,
      insights,
      images,
      status,
      interaction,
    );
    latestRef.current = snapshot;
    channelRef.current?.postMessage({ type: 'snapshot', snapshot });
    if (!writeSnapshot(shareId, snapshot)) {
      setMessage(
        channelRef.current
          ? 'Vue client en direct. Stockage local plein : gardez l’atelier ouvert ou exportez le brief.'
          : 'Stockage local indisponible. Exportez le brief en HTML.',
      );
    }
  }, [
    shareId,
    shared,
    company,
    keywords,
    insights,
    images,
    status,
    interaction,
  ]);

  function share() {
    const snapshot = buildSnapshot(
      company,
      keywords,
      insights,
      images,
      status,
      interaction,
    );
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
      'Vue client ouverte : le client choisit les inspirations dans son onglet.',
    );
  }
  async function exportBrief() {
    try {
      const { fileName, outcome } = await exportClientPage(
        buildSnapshot(company, keywords, insights, images, status, interaction),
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
