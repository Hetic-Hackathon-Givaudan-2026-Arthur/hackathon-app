import { Icon } from '../../components/Icon';
import type { CrmClient } from '../../types/client';
import type { useMeetings } from './useMeetings';

export function MeetingList({ state, selectedId, onSelect }: {
  state: ReturnType<typeof useMeetings>; selectedId: string | null; onSelect: (meeting: CrmClient) => void;
}) {
  const { status, meetings, sourceLabel, reload } = state;
  return (
    <section aria-label="Rendez-vous">
      <div className="section-heading">
        <span className="sync-label"><span className={`sync-dot ${status}`} />
          {status === 'loading' ? 'Chargement…' : status === 'error' ? 'Source indisponible' : sourceLabel}
        </span>
        <button type="button" className="link-button" onClick={reload} disabled={status === 'loading'}>
          <Icon name="refresh" size={12} /> Actualiser
        </button>
      </div>
      {status === 'loading' && <div className="crm-loading" role="status"><span /><span /><span /></div>}
      {status === 'error' && <p className="crm-empty" role="alert">Impossible de charger les rendez-vous. Réessayez.</p>}
      {status === 'ready' && (meetings.length ? (
        <ul className="crm-list meeting-list">
          {meetings.map(meeting => (
            <li key={meeting.id}>
              <button type="button" aria-pressed={selectedId === meeting.id} className={selectedId === meeting.id ? 'is-selected' : ''} onClick={() => onSelect(meeting)}>
                <span className="meeting-time">{meeting.meetingTime}</span>
                <span className="crm-item-main"><strong>{meeting.company}</strong><span>{meeting.contactName} · {meeting.contactRole}</span></span>
                <span className="meeting-check" aria-hidden="true"><Icon name="check" size={13} /></span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="crm-empty">Aucun rendez-vous pour cette date.</p>)}
    </section>
  );
}
