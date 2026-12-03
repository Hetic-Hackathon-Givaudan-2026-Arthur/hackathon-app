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
    <section className="ac-panel ac-listening" aria-label="Transcription et connexion Data IA">
      <p className={`ac-status ${active ? 'ac-status--live' : 'ac-status--missing'}`} role="status">{label}</p>
      {insight.origin ? (
        <section className="ac-panel ac-live-quote ac-marks ac-marks--quote">
          <i className="ac-mark" aria-hidden="true" />
          <i className="ac-mark" aria-hidden="true" />
          <i className="ac-mark" aria-hidden="true" />
          <i className="ac-mark" aria-hidden="true" />
          <button type="button" className="ac-live-quote__source" data-source-trigger onClick={event => onOpenSource({ id: 'insight', title: 'Intention détectée', origin: insight.origin!, sources: insight.sources, confidence: insight.confidence }, event.currentTarget)}>
            <span className="ac-live-quote__text" aria-live="polite">{`« ${insight.text} »`}</span>
          </button>
        </section>
      ) : <p className="ac-quote" aria-live="polite">{insight.text}</p>}
      <ol className="ac-transcript" aria-live="polite" aria-label="Transcription en direct">
        {transcript || interim
          ? <li><span className="ac-transcript__text">{`« ${transcript}${interim ? ` ${interim}` : ''} »`}</span></li>
          : <li><span className="ac-transcript__text">Les paroles apparaîtront ici. Seuls les segments confirmés sont envoyés à l’IA.</span></li>}
      </ol>
      <p>{CONNECTION_LABELS[socketState]}</p>
      <p>{segmentCount} segment(s) transmis ou en attente d’envoi à l’IA · {filteredCount} segment(s) filtré(s) pour les choix locaux.</p>
      {status === 'finished' && <p>Les résultats en cours peuvent encore arriver. Le dernier lot incomplet n’est pas forcé par le front.</p>}
      {error && <div className="ac-alert" role="alert"><strong>Écoute indisponible</strong><p>{error}</p></div>}
    </section>
  );
}
