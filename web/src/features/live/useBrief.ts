import { useEffect, useRef, useState } from 'react';
import {
  buildSnapshot,
  createShareId,
  copyShareLink,
  shareUrl,
} from '../../services/share';
import {
  resolveChoiceAction,
  resolveSpeechMessage,
} from '../../services/liveShare';
import type {
  ResolvedChoiceAction,
  SpeechMessage,
} from '../../services/liveShare';
import { SessionSocket } from '../../services/sessionSocket';
import type { SessionState } from '../../services/sessionSocket';
import { roomIdForOwner } from '../../services/sessionProtocol';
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
  onSpeech: (message: SpeechMessage) => void,
) {
  const [ownerKey] = useState(() => createShareId() + createShareId());
  const [shareId, setShareId] = useState('');
  const [networkState, setNetworkState] =
    useState<SessionState>('disconnected');
  const [clientCount, setClientCount] = useState(0);
  const [networkError, setNetworkError] = useState('');
  useEffect(() => {
    let active = true;
    roomIdForOwner(ownerKey)
      .then((id) => {
        if (active) setShareId(id);
      })
      .catch(() => {
        if (active) setNetworkError('Le partage nécessite HTTPS ou localhost.');
      });
    return () => {
      active = false;
    };
  }, [ownerKey]);
  const [shared, setShared] = useState(false);
  const [message, setMessage] = useState('');
  const [manualLink, setManualLink] = useState('');
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  const channelRef = useRef<SessionSocket | null>(null);
  const latestRef = useRef<ShareSnapshot | null>(null);

  const onChoiceRef = useRef(onChoice);
  const onSpeechRef = useRef(onSpeech);
  useEffect(() => {
    onChoiceRef.current = onChoice;
    onSpeechRef.current = onSpeech;
  }, [onChoice, onSpeech]);

  useEffect(() => {
    if (!shared || !shareId) return;
    const channel = new SessionSocket({
      roomId: shareId,
      ownerKey,
      onState: (state) => {
        setNetworkState(state);
        if (state === 'ready') setNetworkError('');
        else setClientCount(0);
      },
      onError: setNetworkError,
      onMessage: (data) => {
        if (data.type === 'presence' && typeof data.clientCount === 'number') {
          setClientCount(data.clientCount);
          return;
        }
        const speech = resolveSpeechMessage(data);
        if (speech) onSpeechRef.current(speech);
        else {
          const action = resolveChoiceAction(data, latestRef.current);
          if (action) onChoiceRef.current(action);
          else if (
            latestRef.current &&
            (data.type === 'choice' || data.type === 'choice-dismiss')
          )
            channel.publish(latestRef.current);
        }
      },
    });
    channelRef.current = channel;
    if (latestRef.current) channel.publish(latestRef.current);
    channel.connect();
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [shareId, shared, ownerKey]);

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
    channelRef.current?.publish(snapshot);
  }, [shared, company, keywords, insights, images, status, interaction]);

  function publish() {
    const snapshot = buildSnapshot(
      company,
      keywords,
      insights,
      images,
      status,
      interaction,
    );
    latestRef.current = snapshot;
    setShared(true);
    channelRef.current?.publish(snapshot);
    return true;
  }
  async function share() {
    if (!publish()) return;
    let id: string;
    try {
      id = shareId || (await roomIdForOwner(ownerKey));
    } catch {
      setMessage('Partage indisponible : utilisez HTTPS ou localhost.');
      return;
    }
    const url = shareUrl(id);
    window.clearTimeout(copyTimer.current);
    setCopied(false);
    setManualLink('');
    if (await copyShareLink(url)) {
      setCopied(true);
      setMessage('Lien copié. Envoyez-le au client sur son appareil.');
      copyTimer.current = window.setTimeout(() => setCopied(false), 3000);
    } else {
      setManualLink(url);
      setMessage('Copiez le lien ci-dessous et envoyez-le au client.');
    }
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
  const networkLabel = !shared
    ? ''
    : networkError ||
      (networkState === 'ready'
        ? clientCount
          ? `${clientCount} vue${clientCount > 1 ? 's' : ''} client connectée${clientCount > 1 ? 's' : ''}.`
          : 'Atelier accessible · en attente du client.'
        : 'Connexion au partage de l’atelier…');
  return {
    shared,
    message: [message, networkLabel].filter(Boolean).join(' '),
    manualLink,
    copied,
    publish,
    share,
    exportBrief,
  };
}
