import { useEffect, useState } from 'react';
import {
  buildSnapshot,
  createShareId,
  shareUrl,
  writeSnapshot,
} from '../../services/share';
<<<<<<< HEAD
import { exportClientPage } from '../../services/exportClientPage';
import type { Insight, Keyword, MoodboardImage } from '../../types/moodboard';
=======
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
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9

export function useBrief(
  company: string,
  keywords: Keyword[],
  insights: Insight[],
  images: MoodboardImage[],
<<<<<<< HEAD
=======
  status: MeetingStatus,
  interaction: ChoiceInteraction,
  onChoice: (action: ResolvedChoiceAction) => void,
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
) {
  const [shareId] = useState(createShareId);
  const [shared, setShared] = useState(false);
  const [message, setMessage] = useState('');
<<<<<<< HEAD
  useEffect(() => {
    if (!shared) return;
    if (
      !writeSnapshot(
        shareId,
        buildSnapshot(company, keywords, insights, images),
      )
    ) {
      setShared(false);
=======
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
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
      setMessage(
        'Le stockage local est plein ou indisponible. Exportez le brief en HTML.',
      );
    }
<<<<<<< HEAD
  }, [shareId, shared, company, keywords, insights, images]);
  function share() {
    if (
      !writeSnapshot(
        shareId,
        buildSnapshot(company, keywords, insights, images),
      )
    ) {
=======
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
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
      setMessage('Partage local impossible. Exportez le brief en HTML.');
      return;
    }
    setShared(true);
    window.open(shareUrl(shareId), '_blank', 'noopener,noreferrer');
    setMessage(
<<<<<<< HEAD
      'Vue client ouverte dans un onglet : partagez-la pendant votre visio.',
=======
      'Vue client ouverte : le client choisit les inspirations dans son onglet.',
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
    );
  }
  async function exportBrief() {
    try {
      const { fileName, outcome } = await exportClientPage(
<<<<<<< HEAD
        buildSnapshot(company, keywords, insights, images),
=======
        buildSnapshot(company, keywords, insights, images, status, interaction),
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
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
