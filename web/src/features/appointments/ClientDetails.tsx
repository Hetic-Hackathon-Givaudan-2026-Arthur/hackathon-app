import { SECTOR_LABELS } from '../../types/client';
import type { ClientDraft } from '../../types/client';

// Présente le contexte CRM et l'heure du rendez-vous sélectionné.
export function ClientDetails({ draft, meetingTime }: { draft: ClientDraft; meetingTime: string }) {
  const companyWords = draft.company.trim().split(/\s+/);
  // Le nom suit l'emphase du design system selon son nombre de mots.
  const companyTitle = companyWords.length > 1
    ? <>{companyWords.slice(0, -1).join(' ')} <em>{companyWords.at(-1)}</em></>
    : companyWords[0];
  const rows: [string, string][] = [
    ['Avec', draft.contactName],
    ['Région', draft.region],
    ['Secteur', draft.sector ? SECTOR_LABELS[draft.sector] : ''],
    ['Objet', draft.subject],
  ];

  return (
    <section className="ac-panel ac-fiche" aria-label="Fiche client">
      <p className="ac-fiche__time">{meetingTime}</p>
      <h2 className="ac-fiche__title">{companyTitle}</h2>
      <dl className="ac-dl">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || 'Non renseigné'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
