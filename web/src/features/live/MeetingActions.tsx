import type { MeetingStatus } from '../../types/moodboard';

// Place les actions existantes de la session dans la barre Accordel sans changer leurs handlers.
export function MeetingActions({ status, shared, message, onStart, onPause, onFinish, onModify, onShare, onExport, onBack }: {
  status: MeetingStatus; shared: boolean; message: string;
  onStart: () => void; onPause: () => void; onFinish: () => void; onModify: () => void; onShare: () => void; onExport: () => void; onBack: () => void;
}) {
  return <>
    <div className="ac-btn-row">
      {status === 'idle' ? <button type="button" className="ac-btn ac-btn--primary" onClick={onStart}>Démarrer la session</button>
        : status === 'finished' ? <>
          <button type="button" className="ac-btn ac-btn--primary" onClick={onShare}>{shared ? 'Ouvrir la vue client' : 'Partager la vue'}</button>
          <button type="button" className="ac-btn ac-btn--secondary" onClick={onExport}>Exporter le brief</button>
          <button type="button" className="ac-btn ac-btn--secondary" onClick={onModify}>Modifier</button>
        </> : <>
          <button type="button" className="ac-btn ac-btn--primary" onClick={onFinish}>Terminer la session</button>
          <button type="button" className="ac-btn ac-btn--secondary" onClick={onPause}>{status === 'running' ? 'Mettre en pause' : 'Reprendre l’écoute'}</button>
          <button type="button" className="ac-btn ac-btn--secondary" onClick={onShare}>{shared ? 'Ouvrir la vue client' : 'Partager la vue'}</button>
        </>}
      <button type="button" className="ac-btn ac-btn--secondary" onClick={onBack}>Préparation</button>
    </div>
    {message && <p role="status">{message}</p>}
  </>;
}
