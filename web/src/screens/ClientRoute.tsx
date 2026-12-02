import { useCallback, useEffect, useRef, useState } from 'react';
import { ClientMicrophone } from '../features/live/ClientMicrophone';
import { ClientView } from '../components/ClientView';
import { TriggeredChoices } from '../features/live/TriggeredChoices';
import { SessionSocket, type ChoiceDelivery } from '../services/sessionSocket';
import type { ChoiceAction, SpeechMessage } from '../services/liveShare';
import type { ShareSnapshot } from '../types/moodboard';

/** Join the commercial's network session from any browser/device with the link. */
export function ClientRoute({ shareId }: { shareId: string }) {
  const [snapshot, setSnapshot] = useState<ShareSnapshot | null>(null);
  const [ready, setReady] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [hostOnline, setHostOnline] = useState(false);
  const [error, setError] = useState('');
  const [delivery, setDelivery] = useState<ChoiceDelivery | null>(null);
  const channelRef = useRef<SessionSocket | null>(null);
  useEffect(() => {
    const channel = new SessionSocket({
      roomId: shareId,
      onState: state => {
        setReady(state === 'ready');
        if (state !== 'ready') { setHostOnline(false); setFresh(false); }
        else setError('');
      },
      onSnapshot: value => { setSnapshot(value); setFresh(true); },
      onMessage: message => {
        if (message.type === 'presence' && typeof message.hostOnline === 'boolean')
          setHostOnline(message.hostOnline);
      },
      onError: setError,
      onChoiceDelivery: setDelivery,
    });
    channelRef.current = channel;
    channel.connect();
    return () => { channel.close(); channelRef.current = null; };
  }, [shareId]);

  const connected = ready && fresh && hostOnline && snapshot !== null;
  const send = useCallback((action: ChoiceAction | SpeechMessage) => {
    if (!connected || !channelRef.current) return;
    if (!channelRef.current.send(action)) setError('Connexion interrompue : réessayez après reconnexion.');
  }, [connected]);
  // The animation's delayed callback may run during a reconnect. Never capture
  // the old connected flag here; the socket queues the request until it is ready.
  const sendChoice = useCallback((action: ChoiceAction) => {
    if (!channelRef.current?.send(action)) {
      setDelivery({requestId: action.requestId, state: 'failed', message: 'Envoi indisponible. Réessayez.'});
      return false;
    }
    return true;
  }, []);
  const interaction = snapshot?.interaction;
  const finished = snapshot?.status === 'finished';
  const canChoose = connected && (snapshot?.status === 'running' || snapshot?.status === 'paused');
  const choicesPanel = interaction?.request && !finished ? <TriggeredChoices ids={interaction.ids} choices={interaction.choices} request={interaction.request} finished={false} online={canChoose} delivery={delivery?.requestId === interaction.request.requestId ? delivery : null} showConfirmed={false} onSelect={(request, choice) => sendChoice({type: 'choice', ...request, optionId: choice.option.id, fallback: choice.fallback})} onClear={request => sendChoice({type: 'choice', ...request, optionId: null})} onDismiss={request => sendChoice({type: 'choice-dismiss', ...request})}/> : undefined;
  return <><ClientView snapshot={snapshot} connected={connected} choicesPanel={choicesPanel} microphone={!finished ? <ClientMicrophone connected={connected} enabled={connected && snapshot?.status === 'running'} send={send}/> : undefined} />{error && <div role="alert" className="client-session-error">{error}</div>}</>;
}
