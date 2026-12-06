import { useState } from 'react';
import { WidgetLayout } from '../components/WidgetLayout';
import { ClientDetails, ClientConsent } from '../features/appointments/ClientDetails';
import { MeetingList } from '../features/appointments/MeetingList';
import { localDateKey } from '../features/appointments/meetingSource';
import { useMeetings } from '../features/appointments/useMeetings';
import { emptyDraft, toClientDraft } from '../types/client';
import type { ClientDraft } from '../types/client';

interface HomeScreenProps {
  draft: ClientDraft;
  onChange: (draft: ClientDraft) => void;
  onStart: () => void;
}

export function HomeScreen({ draft, onChange, onStart }: HomeScreenProps) {
  const [date, setDate] = useState(() => new Date());
  const dateKey = localDateKey(date);
  const state = useMeetings(dateKey);
  const selected = state.status === 'ready' && state.meetings.some(meeting => meeting.id === draft.crmId);
  const today = dateKey === localDateKey(new Date());
  function changeDay(delta: number) {
    const next = new Date(date);
    next.setDate(next.getDate() + delta);
    onChange(emptyDraft);
    setDate(next);
  }
  const selectedMeeting = state.status === 'ready' ? state.meetings.find(meeting => meeting.id === draft.crmId) : undefined;
  const dateLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  return (
    <WidgetLayout variant="home" label="Préparation du rendez-vous" headerAction={<><span className="ac-navlink" aria-current="page">Agenda</span><span className="ac-nav__date">{dateLabel}</span></>}
      footer={<>{selected && <ClientConsent draft={draft} onChange={onChange}/>}<button type="button" className="action-button primary" disabled={!selected || !draft.consent} onClick={onStart}>Démarrer le rendez-vous</button></>}>
      <div className="widget-scroll ac-home-content">
        <section className="ac-col-main">
          <h1 className="ac-headline"><span className="ac-headline__sans">{today ? 'Aujourd’hui' : `${dateLabel},`}</span><span className="ac-headline__serif">{state.status === 'ready' && state.meetings.length === 1 ? '' : ''}</span></h1>
          <div className="ac-btn-row">
            <button type="button" className="ac-btn ac-btn--secondary" onClick={() => changeDay(-1)}>Jour précédent</button>
            <button type="button" className="ac-btn ac-btn--secondary" onClick={() => changeDay(1)}>Jour suivant</button>
          </div>
          <MeetingList state={state} selectedId={draft.crmId} onSelect={meeting => onChange(toClientDraft(meeting))} />
        </section>
        {selected && <ClientDetails draft={draft} sourceLabel={state.sourceLabel} meetingTime={selectedMeeting?.meetingTime}/>}
      </div>
    </WidgetLayout>
  );
}
