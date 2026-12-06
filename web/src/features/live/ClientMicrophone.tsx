import { useCallback, useEffect } from 'react';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import type { SpeechMessage } from '../../services/liveShare';

/** Client microphone; the operator has a separate consent control. */
export function ClientMicrophone({ enabled, connected, send }: {
  enabled: boolean;
  connected: boolean;
  send: (message: SpeechMessage) => void;
}) {
  const onFinal = useCallback((text: string) => {
    if (enabled) send({ type: 'speech-final', id: crypto.randomUUID(), text });
  }, [enabled, send]);
  const { supported, listening, interim, error, start, stop } = useSpeechRecognition(onFinal);

  useEffect(() => {
    if (!enabled) stop();
  }, [enabled, stop]);

  useEffect(() => {
    if (!connected) return;
    const publish = () => send({ type: 'speech-state', supported,
      listening: enabled && listening, interim: enabled ? interim : '', error });
    const off = () => send({ type: 'speech-state', supported,
      listening: false, interim: '', error: '' });
    publish();
    const timer = window.setInterval(publish, 3000);
    window.addEventListener('pagehide', off);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', off);
    };
  }, [connected, enabled, listening, supported, interim, error, send]);

  const label = !connected ? 'En attente de l’atelier' : !enabled ? 'Micro indisponible pendant la pause' : !supported ? 'Reconnaissance vocale indisponible : utilisez Chrome' : listening ? 'Couper mon micro' : 'Activer mon micro';
  return <section className="client-microphone" aria-label="Microphone de l’atelier">
    <button className={`client-mic-button ${listening && enabled ? 'is-listening' : ''}`}
      type="button" disabled={!enabled || !supported} aria-pressed={enabled && listening} aria-label={label} title={label}
      onClick={() => { if (listening) stop(); else start(); }}>
      
      <span>{listening && enabled ? 'Micro actif' : 'Micro'}</span>
    </button>
    {error && <span className="client-mic-error" role="alert">{error}</span>}
  </section>;
}
