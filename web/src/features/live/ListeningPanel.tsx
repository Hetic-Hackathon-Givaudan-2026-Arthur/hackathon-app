import { useEffect, useRef } from 'react';
import { OriginBadge } from '../../components/OriginBadge';
import type { SourceTarget } from '../../components/SourceBubble';
import type { useLiveMoodboard } from '../../hooks/useLiveMoodboard';

type Board = ReturnType<typeof useLiveMoodboard>;
const CONNECTION_LABELS: Record<Board['socketState'], string> = {
  connected: 'Serveur connecté · WebSocket actif',
  connecting: 'Connexion à l’IA…', reconnecting: 'IA déconnectée · reconnexion…',
  disconnected: 'IA déconnectée', 'not-configured': 'WebSocket non configuré',
};
export function ListeningPanel({ board, onOpenSource }: { board: Board; onOpenSource: (target: SourceTarget, anchor: HTMLElement) => void }) {
  const { status, listening, insight, transcript, interim, socketState, segmentCount, error, commercialMic } = board;
  const transcriptRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = transcriptRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [transcript, interim, commercialMic.interim]);
  const active = status === 'running' && (listening || commercialMic.listening);
  const label = status === 'idle' ? 'Session non démarrée' : status === 'paused' ? 'Micros en pause' : status === 'finished' ? 'Écoute terminée' : active ? 'Écoute en cours' : 'Activez un microphone pour commencer';
  return (
    <section className={`listening-panel glass-inset ${active ? 'is-running' : ''}`} aria-label="Transcription et connexion Data IA">
      <div className="listening-top">
        <span className={`live-indicator ${active ? 'active' : ''}`}><span className="live-dot" />{label}</span>
        <div className={`sound-bars ${active ? 'animated' : ''}`} aria-hidden="true">{[7, 14, 10, 20, 12, 17, 8, 13, 6].map((height, index) => <span key={index} style={{ height }} />)}</div>
      </div>
      <div className="studio-microphones">
        <button type="button" className="studio-mic-toggle" disabled={status !== 'running' || !commercialMic.supported} aria-pressed={commercialMic.listening} onClick={() => commercialMic.listening ? commercialMic.stop() : commercialMic.start()}><span className={`mic-status-dot ${commercialMic.listening ? 'is-on' : ''}`} />{commercialMic.listening ? 'Couper mon micro' : 'Activer mon micro'}</button>
        <span className="studio-mic-remote"><span className={`mic-status-dot ${listening ? 'is-on' : ''}`} />Micro client {listening ? 'actif' : 'inactif'}</span>
      </div>
      {commercialMic.error && <p className="live-error" role="alert">{commercialMic.error}</p>}
      {insight.origin ? <button type="button" className="insight-trigger" data-source-trigger onClick={event => onOpenSource({ id: 'insight', title: 'Intention détectée', origin: insight.origin!, sources: insight.sources }, event.currentTarget)}><OriginBadge origin={insight.origin} /><span className="insight" aria-live="polite">{insight.text}</span></button> : <p className="insight" aria-live="polite">{insight.text}</p>}
      <div ref={transcriptRef} className="transcript-paper" aria-live="polite" aria-label="Transcription en direct">
        {transcript || interim || commercialMic.interim ? <><span>{transcript}</span><span className="transcript-interim">{interim && `\nMicro client : ${interim}`}{commercialMic.interim && `\nMicro commercial : ${commercialMic.interim}`}</span></> : <span className="transcript-placeholder">Les paroles apparaîtront ici. Seuls les segments confirmés sont envoyés à l’IA.</span>}
      </div>
      <p className="ws-indicator" role="status"><span className={`ws-dot ws-${socketState}`} />{CONNECTION_LABELS[socketState]}</p>
      <p className="ws-indicator">{segmentCount} segment(s) transmis ou en attente d’envoi à l’IA · Les deux micros alimentent la même session.</p>
      {status === 'finished' && <p className="ws-indicator">Les résultats en cours peuvent encore arriver. Le dernier lot incomplet n’est pas forcé par le front.</p>}
      {error && <p className="live-error" role="alert">{error}</p>}
    </section>
  );
}
