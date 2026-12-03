import type { CrmClient } from '../../types/client';
import type { useMeetings } from './useMeetings';

// Affiche les rendez-vous CRM, leur sélection et les états de chargement.
export function MeetingList({
  state,
  selectedId,
  onSelect,
}: {
  state: ReturnType<typeof useMeetings>;
  selectedId: string | null;
  onSelect: (meeting: CrmClient) => void;
}) {
  const { status, meetings, reload } = state;
  return (
    <section aria-label="Rendez-vous">
      {status === 'loading' && (
        <div className="ac-loading" role="status">
          <video
            src="/accordel/assets/accordel-loader.webm"
            autoPlay
            loop
            muted
            playsInline
            aria-hidden="true"
          />
          <span>Chargement des rendez-vous…</span>
        </div>
      )}
      {status === 'error' && (
        <div className="ac-alert" role="alert">
          <strong>Rendez-vous indisponibles</strong>
          <p>Impossible de charger les rendez-vous.</p>
          <button
            className="ac-btn ac-btn--secondary"
            type="button"
            onClick={reload}
          >
            Réessayer
          </button>
        </div>
      )}
      {status === 'ready' &&
        (meetings.length ? (
          <ul className="ac-agenda">
            {meetings.map((meeting) => (
              <li key={meeting.id}>
                <button
                  type="button"
                  aria-pressed={selectedId === meeting.id}
                  className={`ac-appt ${selectedId === meeting.id ? 'ac-marks' : ''}`}
                  onClick={() => onSelect(meeting)}
                >
                  {selectedId === meeting.id && (
                    <>
                      <i className="ac-mark" aria-hidden="true" />
                      <i className="ac-mark" aria-hidden="true" />
                      <i className="ac-mark" aria-hidden="true" />
                      <i className="ac-mark" aria-hidden="true" />
                    </>
                  )}
                  <span className="ac-time">{meeting.meetingTime}</span>
                  <span className="ac-appt__who">
                    <span className="ac-appt__client">{meeting.company}</span>
                    <span className="ac-appt__contact">
                      {meeting.contactName}, {meeting.contactRole}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>Aucun rendez-vous pour cette date.</p>
        ))}
    </section>
  );
}
