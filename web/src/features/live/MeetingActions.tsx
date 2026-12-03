import type { MeetingStatus } from '../../types/moodboard';

export function MeetingActions({ status, copied, manualLink, message, onStart, onPause, onFinish, onModify, onShare, onExport }: {
  status: MeetingStatus; copied: boolean; manualLink: string; message: string;
  onStart: () => void; onPause: () => void; onFinish: () => void; onModify: () => void; onShare: () => void; onExport: () => void;
}) {
  return <>
    <div className="footer-actions">
      {status === 'idle' ? <button type="button" className="action-button primary" onClick={onStart}>Démarrer la session</button>
        : status === 'finished' ? <>
          <button type="button" className="action-button primary" onClick={onShare}>{copied ? 'Lien copié' : 'Partager la révélation'}</button>
          <button type="button" className="action-button secondary" onClick={onExport}>Exporter</button>
          <button type="button" className="action-button secondary" onClick={onModify}>Modifier</button>
        </> : <>
          <button type="button" className="action-button secondary" onClick={onPause}>{status === 'running' ? 'Mettre en pause' : 'Reprendre'}</button>
          <button type="button" className="action-button primary" onClick={onFinish}>Terminer la session</button>
        </>}
    </div>
    {message && <p className="footer-hint" role="status">{message}</p>}
    {manualLink && <input className="share-manual-link" aria-label="Lien de la vue client à copier" readOnly value={manualLink} onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()}/>}
  </>;
}
