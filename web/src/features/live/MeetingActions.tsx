import { Icon } from '../../components/Icon';
import type { MeetingStatus } from '../../types/moodboard';

export function MeetingActions({ status, shared, message, onStart, onPause, onFinish, onModify, onShare, onExport }: {
  status: MeetingStatus; shared: boolean; message: string;
  onStart: () => void; onPause: () => void; onFinish: () => void; onModify: () => void; onShare: () => void; onExport: () => void;
}) {
  return <>
    <div className="footer-actions">
      {status === 'idle' ? <button type="button" className="action-button primary" onClick={onStart}><Icon name="play" size={17} /> Démarrer l’écoute</button>
        : status === 'finished' ? <>
          <button type="button" className="action-button primary" onClick={onShare}><Icon name="share" size={17} />{shared ? 'Ouvrir la révélation' : 'Révéler au client'}</button>
          <button type="button" className="action-button secondary" onClick={onExport}><Icon name="download" size={17} /> Exporter</button>
          <button type="button" className="action-button secondary" onClick={onModify}><Icon name="edit" size={15} /> Modifier</button>
        </> : <>
          <button type="button" className="action-button primary" onClick={onPause}><Icon name={status === 'running' ? 'pause' : 'play'} size={17} />{status === 'running' ? 'Couper le micro' : 'Reprendre'}</button>
          <button type="button" className="action-button secondary" onClick={onFinish}><Icon name="stop" size={15} /> Terminer</button>
        </>}
    </div>
    {message && <p className="footer-hint" role="status">{message}</p>}
  </>;
}
