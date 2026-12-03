import { SCALE_LABELS, SECTOR_LABELS } from '../../types/client';
import type { ClientDraft } from '../../types/client';

export function ClientDetails({ draft, sourceLabel, meetingTime }: { draft: ClientDraft; sourceLabel: string; meetingTime?: string }) {
  const rows: [string, string][] = [
    ['Interlocuteur', [draft.contactName, draft.contactRole].filter(Boolean).join(' · ')],
    ['Région', draft.region],
    ['Type de client', draft.scale ? SCALE_LABELS[draft.scale] : ''],
    ['Secteur', draft.sector ? SECTOR_LABELS[draft.sector] : ''],
    ['Objet', draft.subject],
  ];
  return <aside className="ac-col-side ac-panel ac-fiche" aria-label="Fiche client importée">
    {meetingTime && <p className="ac-fiche__time">{meetingTime}</p>}
    <h2 className="ac-fiche__title">{draft.company}</h2>
    <p className="ac-fiche-source">{sourceLabel}</p>
    <dl className="ac-dl">{rows.map(([label, value]) => <div className="ac-dl-row" key={label}><dt>{label}</dt><dd>{value || 'Non renseigné'}</dd></div>)}</dl>
  </aside>;
}

export function ClientConsent({ draft, onChange }: { draft: ClientDraft; onChange: (draft: ClientDraft) => void }) {
  return <label className="ac-consent" htmlFor="f-consent" title="Pour l’écoute pendant le rendez-vous. Un indicateur reste visible à l’écran.">
    <input id="f-consent" type="checkbox" checked={draft.consent} onChange={e => onChange({ ...draft, consent: e.target.checked })}/>
    <span className="ac-consent-text"><strong>Le client a donné son accord</strong><small>Pour l’écoute pendant le rendez-vous. Un indicateur reste visible à l’écran.</small></span>
  </label>;
}
