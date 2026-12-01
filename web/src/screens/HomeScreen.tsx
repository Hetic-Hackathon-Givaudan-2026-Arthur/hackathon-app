import { useState } from 'react';
import { Icon } from '../components/Icon';
import { WidgetLayout } from '../components/WidgetLayout';
import { ClientDetails } from '../features/appointments/ClientDetails';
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
  return (
    <WidgetLayout label="Préparation du rendez-vous" headerAction={<span className="section-pill">PRÉPARATION</span>}
      footer={<button type="button" className="action-button primary full" disabled={!selected || !draft.consent} onClick={onStart}><Icon name="play" size={17} /> Démarrer le rendez-vous</button>}>
      <div className="widget-scroll">
        <section className="hero">
          <div className="hero-eyebrow">ATELIER DE CRÉATION / AGENDA</div>
          <div className="day-nav">
            <button type="button" className="day-arrow" aria-label="Jour précédent" onClick={() => changeDay(-1)}><Icon name="chevron-left" size={16} /></button>
            <h1>{today ? 'Aujourd’hui' : new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)}</h1>
            <button type="button" className="day-arrow" aria-label="Jour suivant" onClick={() => changeDay(1)}><Icon name="chevron-right" size={16} /></button>
          </div><p>Chaque rencontre est le début d’une histoire olfactive.</p>
        </section>
        <MeetingList state={state} selectedId={draft.crmId} onSelect={meeting => onChange(toClientDraft(meeting))} />
        {selected && <ClientDetails draft={draft} onChange={onChange} sourceLabel={state.sourceLabel} />}
      </div>
    </WidgetLayout>
  );
}
