import { useState } from 'react';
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

const frenchUnits = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
  'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize',
];
const frenchTens: Record<number, string> = {
  20: 'vingt',
  30: 'trente',
  40: 'quarante',
  50: 'cinquante',
  60: 'soixante',
};

// Écrit le nombre de rendez-vous en toutes lettres pour le sous-titre de l’agenda.
function numberInFrench(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError('Le nombre d’histoires doit être un entier positif.');
  }
  if (value < 17) return frenchUnits[value];
  if (value < 20) return `dix-${frenchUnits[value - 10]}`;
  if (value < 70) {
    const tens = Math.floor(value / 10) * 10;
    const remainder = value % 10;
    const tensWord = frenchTens[tens];
    if (remainder === 0) return tensWord;
    return `${tensWord}${remainder === 1 ? ' et ' : '-'}${frenchUnits[remainder]}`;
  }
  if (value < 80) {
    const remainder = value - 60;
    return remainder === 11 ? 'soixante et onze' : `soixante-${numberInFrench(remainder)}`;
  }
  if (value < 100) {
    const remainder = value - 80;
    return remainder === 0 ? 'quatre-vingts' : `quatre-vingt-${numberInFrench(remainder)}`;
  }
  if (value < 1000) {
    const hundreds = Math.floor(value / 100);
    const remainder = value % 100;
    const prefix = hundreds === 1 ? 'cent' : `${frenchUnits[hundreds]} cent${remainder === 0 ? 's' : ''}`;
    return remainder === 0 ? prefix : `${prefix} ${numberInFrench(remainder)}`;
  }
  const scale = value < 1_000_000 ? 1000 : value < 1_000_000_000 ? 1_000_000 : 1_000_000_000;
  const scaleWord = scale === 1000 ? 'mille' : scale === 1_000_000 ? 'million' : 'milliard';
  const group = Math.floor(value / scale);
  const remainder = value % scale;
  const prefix = `${numberInFrench(group)} ${scaleWord}${scale !== 1000 && group > 1 ? 's' : ''}`;
  return remainder === 0 ? prefix : `${prefix} ${numberInFrench(remainder)}`;
}

// Prépare le rendez-vous sélectionné, son consentement et l'accès à la session.
export function HomeScreen({ draft, onChange, onStart }: HomeScreenProps) {
  const [date, setDate] = useState(() => new Date());
  const dateKey = localDateKey(date);
  const state = useMeetings(dateKey);
  const selectedMeeting = state.status === 'ready'
    ? state.meetings.find(meeting => meeting.id === draft.crmId)
    : undefined;
  const selected = Boolean(selectedMeeting);
  const today = dateKey === localDateKey(new Date());
  const storyCount = state.status === 'ready'
    ? `${numberInFrench(state.meetings.length)} ${state.meetings.length === 1 ? 'histoire' : 'histoires'} olfactives`
    : state.status === 'loading'
      ? 'Chargement des histoires…'
      : 'Nombre d’histoires indisponible';
  function changeDay(delta: number) {
    const next = new Date(date);
    next.setDate(next.getDate() + delta);
    onChange(emptyDraft);
    setDate(next);
  }

  const footer = (
    <>
      {selected && (
        <label className="ac-consent" htmlFor="f-consent">
          <input
            id="f-consent"
            type="checkbox"
            checked={draft.consent}
            onChange={event => onChange({ ...draft, consent: event.target.checked })}
          />
          Le client a donné son accord
        </label>
      )}
      <button
        type="button"
        className="ac-btn ac-btn--primary"
        disabled={!selected || !draft.consent}
        onClick={onStart}
      >
        Démarrer le rendez-vous
      </button>
    </>
  );

  return (
    <WidgetLayout
      label="Préparation du rendez-vous"
      navContext={<span className="ac-navlink" aria-current="page">Agenda</span>}
      navEnd={<span className="ac-nav__date">{new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(date)}</span>}
      footer={footer}
    >
      <main className="ac-main" aria-label="Agenda du rendez-vous">
        <section className="ac-col-main">
          <div className="ac-headline-wrap">
            <h1 className="ac-headline">
              <span className="ac-headline__sans">{today ? 'Aujourd’hui,' : `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)},`}</span>
              <span className="ac-headline__serif">{`${storyCount.replace(/…$/, '')}.`}</span>
            </h1>
          </div>
          <div className="ac-btn-row">
            <button type="button" className="ac-btn ac-btn--secondary" onClick={() => changeDay(-1)}>Jour précédent</button>
            <button type="button" className="ac-btn ac-btn--secondary" onClick={() => changeDay(1)}>Jour suivant</button>
          </div>
          <MeetingList state={state} selectedId={draft.crmId} onSelect={meeting => onChange(toClientDraft(meeting))} />
        </section>
        {selectedMeeting && (
          <aside className="ac-col-side">
            <ClientDetails draft={draft} meetingTime={selectedMeeting.meetingTime} />
          </aside>
        )}
      </main>
    </WidgetLayout>
  );
}
