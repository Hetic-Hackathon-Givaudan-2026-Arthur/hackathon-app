import { Icon } from '../../components/Icon';
import type { MeetingStatus } from '../../types/moodboard';

export function MeetingActions({ status, copied, manualLink, message, onStart, onPause, onFinish, onModify, onShare, onExport }: {
  status: MeetingStatus; copied: boolean; manualLink: string; message: string;
  onStart: () => void; onPause: () => void; onFinish: () => void; onModify: () => void; onShare: () => void; onExport: () => void;
}) {
  return <>
    <div className="footer-actions">
      {status === 'idle' ? <button type="button" className="action-button primary" onClick={onStart}><Icon name="play" size={17} /> Démarrer la session</button>
        : status === 'finished' ? <>
          <button type="button" className="action-button primary" onClick={onShare}><Icon name={copied ? 'check' : 'share'} size={17} />{copied ? 'Lien copié' : 'Partager la révélation'}</button>
          <button type="button" className="action-button secondary" onClick={onExport}><Icon name="download" size={17} /> Exporter</button>
          <button type="button" className="action-button secondary" onClick={onModify}><Icon name="edit" size={15} /> Modifier</button>
        </> : <>
          <button type="button" className="action-button primary" onClick={onPause}><Icon name={status === 'running' ? 'pause' : 'play'} size={17} />{status === 'running' ? 'Mettre en pause' : 'Reprendre'}</button>
          <button type="button" className="action-button secondary" onClick={onFinish}><Icon name="stop" size={15} /> Terminer</button>
        </>}
    </div>
    {message && <p className="footer-hint" role="status">{message}</p>}
    {manualLink && <input className="share-manual-link" aria-label="Lien de la vue client à copier" readOnly value={manualLink} onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()}/>}
  </>;
}
