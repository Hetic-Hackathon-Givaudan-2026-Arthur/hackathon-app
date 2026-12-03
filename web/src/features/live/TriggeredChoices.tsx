import {
  CATEGORIES,
  type Category,
  type CategoryId,
  type Choice,
  type Choices,
} from '../../data/triggeredChoices';
import type { ChoiceRequest } from '../../types/moodboard';
import { ChoiceScene } from './ChoiceScene';

/** Aucune ouverture automatique à la détection : seul le nonce transmis par l'atelier ouvre une scène. */
export function TriggeredChoices({
  ids,
  choices,
  request,
  onSelect,
  onClear,
  onDismiss,
  finished,
}: {
  ids: CategoryId[];
  choices: Choices;
  request?: ChoiceRequest;
  onSelect: (request: ChoiceRequest, choice: Choice) => void;
  onClear: (request: ChoiceRequest) => void;
  onDismiss: (request: ChoiceRequest) => void;
  finished: boolean;
}) {
  const visible = ids
    .map((id) => CATEGORIES.find((category) => category.id === id))
    .filter((category): category is Category => !!category);
  const active =
    finished || !request
      ? undefined
      : visible.find((category) => category.id === request.categoryId);
  const confirmed = visible.filter((category) => choices[category.id]);
  return (
    <>
      {confirmed.length > 0 && (
        <div className="decision-stack" aria-label="Choix interactifs validés">
          {confirmed.map((category) => (
            <section
              className="decision-panel"
              key={category.id}
              aria-label={category.title}
            >
              <div className="decision-head">
                <div>
                  <p>Choix validé · {category.title}</p>
                  <h3>{choices[category.id]?.option.label}</h3>
                </div>
              </div>
              <p className="decision-confirmed">
                Votre choix rejoint la composition.
              </p>
            </section>
          ))}
        </div>
      )}
      {active && request && (
        <ChoiceScene
          key={request.requestId}
          category={active}
          choice={choices[active.id]}
          onClose={() => onDismiss(request)}
          onConfirm={(choice) => onSelect(request, choice)}
          onClear={() => onClear(request)}
        />
      )}
    </>
  );
}
