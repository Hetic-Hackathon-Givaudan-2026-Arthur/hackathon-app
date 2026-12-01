import { useEffect, useRef, useState } from 'react';
import { ClientView } from '../components/ClientView';
import { TriggeredChoices } from '../features/live/TriggeredChoices';
import { isShareKey, readSnapshot } from '../services/share';
<<<<<<< HEAD

/** Vue locale en lecture seule ; les mises à jour viennent de l’autre onglet. */
=======
import { openLiveShare } from '../services/liveShare';
import type { ChoiceAction, LiveShareMessage } from '../services/liveShare';
import type { ShareSnapshot } from '../types/moodboard';

/** Interactive view on the same origin/browser profile. Storage is a read-only refresh cache. */
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
export function ClientRoute({ shareId }: { shareId: string }) {
  const [snapshot, setSnapshot] = useState(() => readSnapshot(shareId));
  const [connected, setConnected] = useState(false);
  const channelRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
<<<<<<< HEAD
    const onStorage = (event: StorageEvent) => { if (isShareKey(event.key)) setSnapshot(readSnapshot(shareId)); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
=======
    let lastSeen = 0;
    let hasLiveSnapshot = false;
    const receive = (next: ShareSnapshot | null) => {
      if (next) setSnapshot(previous => !previous || next.updatedAt >= previous.updatedAt ? next : previous);
    };
    const onStorage = (event: StorageEvent) => { if (isShareKey(event.key)) receive(readSnapshot(shareId)); };
    window.addEventListener('storage', onStorage);
    const channel = openLiveShare(shareId);
    channelRef.current = channel;
    if (channel) {
      channel.onmessage = (event: MessageEvent<LiveShareMessage>) => {
        if (event.data?.type === 'snapshot') {
          receive(event.data.snapshot);
          hasLiveSnapshot = true;
          lastSeen = Date.now();
          setConnected(true);
        } else if (event.data?.type === 'pong' && hasLiveSnapshot) {
          lastSeen = Date.now();
          setConnected(true);
        }
      };
      channel.postMessage({ type: 'request' });
    }
    const timer = window.setInterval(() => {
      if (!channel) return;
      if (!hasLiveSnapshot || Date.now() - lastSeen > 12000) {
        hasLiveSnapshot = false;
        setConnected(false);
        channel.postMessage({type: 'request'});
      } else channel.postMessage({type: 'ping'});
    }, 3000);
    receive(readSnapshot(shareId));
    return () => { window.clearInterval(timer); window.removeEventListener('storage', onStorage); channel?.close(); channelRef.current = null; };
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
  }, [shareId]);

  function send(action: ChoiceAction) {
    if (!connected || !channelRef.current) return;
    try { channelRef.current.postMessage(action); }
    catch { setConnected(false); }
  }
  const interaction = snapshot?.interaction;
  const finished = snapshot?.status === 'finished';
  const canChoose = connected && (snapshot?.status === 'running' || snapshot?.status === 'paused');
  const choicesPanel = interaction?.ids.length && !finished ? <section className="client-decisions" aria-label="Vos choix créatifs">
    <div className="studio-kicker">À vous de choisir</div>
    <h2>Affinons votre univers.</h2>
    <p className="client-decision-caption" role="status">{canChoose ? 'Votre commercial ouvre les moments de choix. Vos sélections rejoignent la composition en direct.' : 'Connexion à l’atelier en attente. Gardez l’onglet commercial ouvert dans ce même navigateur.'}</p>
    <TriggeredChoices ids={interaction.ids} choices={interaction.choices} request={interaction.request} finished={!canChoose} onSelect={(request, choice) => send({type: 'choice', ...request, optionId: choice.option.id, fallback: choice.fallback})} onClear={request => send({type: 'choice', ...request, optionId: null})} onDismiss={request => send({type: 'choice-dismiss', ...request})}/>
  </section> : undefined;
  return <ClientView snapshot={snapshot} choicesPanel={choicesPanel || undefined} />;
}
