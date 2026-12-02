import { OriginBadge } from '../../components/OriginBadge';
import type { SourceTarget } from '../../components/SourceBubble';
import type { useLiveMoodboard } from '../../hooks/useLiveMoodboard';

type Board = ReturnType<typeof useLiveMoodboard>;
const CONNECTION_LABELS: Record<Board['socketState'], string> = {
  connected: 'Serveur connecté · WebSocket actif',
  connecting: 'Connexion à l’IA…', reconnecting: 'IA déconnectée · reconnexion…',
  disconnected: 'IA déconnectée', 'not-configured': 'WebSocket non configuré',
};
/** Présente l'état d'écoute et le niveau de confiance de l'analyse courante. */
export function ListeningPanel({ board, onOpenSource }: { board: Board; onOpenSource: (target: SourceTarget, anchor: HTMLElement) => void }) {
  const { status, listening, insight, transcript, interim, socketState, segmentCount, filteredCount, error } = board;
  const active = status === 'running' && listening;
  const label = status === 'idle' ? 'Micro arrêté' : status === 'paused' ? 'Micro en pause' : status === 'finished' ? 'Écoute terminée' : active ? 'Micro actif · écoute en cours' : 'Démarrage du micro…';
  return (
    <section className={`listening-panel glass-inset ${active ? 'is-running' : ''}`} aria-label="Transcription et connexion Data IA">
      <div className="listening-top">
        <span className={`live-indicator ${active ? 'active' : ''}`}><span className="live-dot" />{label}</span>
        <div className={`sound-bars ${active ? 'animated' : ''}`} aria-hidden="true">{[7, 14, 10, 20, 12, 17, 8, 13, 6].map((height, index) => <span key={index} style={{ height }} />)}</div>
      </div>
      {insight.origin ? <button type="button" className="insight-trigger" data-source-trigger onClick={event => onOpenSource({ id: 'insight', title: 'Intention détectée', origin: insight.origin!, sources: insight.sources, confidence: insight.confidence }, event.currentTarget)}><OriginBadge origin={insight.origin} confidence={insight.confidence} /><span className="insight" aria-live="polite">{insight.text}</span></button> : <p className="insight" aria-live="polite">{insight.text}</p>}
      <div className="transcript-paper" aria-live="polite" aria-label="Transcription en direct">
        {transcript || interim ? <><span>{transcript}</span><span className="transcript-interim"> {interim}</span></> : <span className="transcript-placeholder">Les paroles apparaîtront ici. Seuls les segments confirmés sont envoyés à l’IA.</span>}
      </div>
      <p className="ws-indicator" role="status"><span className={`ws-dot ws-${socketState}`} />{CONNECTION_LABELS[socketState]}</p>
      <p className="ws-indicator">{segmentCount} segment(s) transmis ou en attente d’envoi à l’IA · {filteredCount} segment(s) filtré(s) pour les choix locaux.</p>
      {status === 'finished' && <p className="ws-indicator">Les résultats en cours peuvent encore arriver. Le dernier lot incomplet n’est pas forcé par le front.</p>}
      {error && <p className="live-error" role="alert">{error}</p>}
    </section>
  );
}
