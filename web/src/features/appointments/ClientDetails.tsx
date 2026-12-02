import { Icon } from '../../components/Icon';
import { SCALE_LABELS, SECTOR_LABELS } from '../../types/client';
import type { ClientDraft } from '../../types/client';

export function ClientDetails({ draft, onChange, sourceLabel }: { draft: ClientDraft; onChange: (draft: ClientDraft) => void; sourceLabel: string }) {
  const rows: [string, string][] = [
        [
          'Interlocuteur',
          [draft.contactName, draft.contactRole].filter(Boolean).join(' · '),
        ],
        ['Région', draft.region],
        ['Type de client', draft.scale ? SCALE_LABELS[draft.scale] : ''],
        ['Secteur', draft.sector ? SECTOR_LABELS[draft.sector] : ''],
        ['Objet', draft.subject],
      ];

  return (
            <section
              className="fiche glass-inset"
              aria-label="Fiche client importée"
            >
              <div className="fiche-head">
                <div className="crm-avatar big">
                  {draft.company.slice(0, 1)}
                </div>

                <div className="fiche-title">
                  <strong>{draft.company}</strong>
                  <span>
                    <Icon name="database" size={11} />
                    {sourceLabel}
                  </span>
                </div>
              </div>

              <dl className="fiche-grid">
                {rows.map(([label, value]) => (
                  <div key={label} className="fiche-row">
                    <dt>{label}</dt>
                    <dd className={value ? '' : 'is-missing'}>
                      {value || 'Non renseigné'}
                    </dd>
                  </div>
                ))}
              </dl>

              <label
                className={`consent ${draft.consent ? 'is-on' : ''}`}
                htmlFor="f-consent"
              >
                <input
                  id="f-consent"
                  type="checkbox"
                  checked={draft.consent}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      consent: e.target.checked,
                    })
                  }
                />

                <span className="consent-box" aria-hidden="true">
                  <Icon name="check" size={13} />
                </span>

                <span>
                  <strong>Le client a donné son accord</strong>
                  <span>
                    Pour l’écoute pendant le rendez-vous. Un indicateur reste
                    visible à l’écran.
                  </span>
                </span>
              </label>
            </section>
  );
}
