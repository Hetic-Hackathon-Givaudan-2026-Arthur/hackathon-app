import { CATEGORIES, type Category, type CategoryId, type Choice, type Choices } from '../../data/triggeredChoices';
import type { ChoiceRequest } from '../../types/moodboard';
import type { ChoiceDelivery } from '../../services/sessionSocket';
import { ChoiceScene } from './ChoiceScene';

/** Une scène à la fois : le nonce est créé lors du clic explicite du commercial. */
export function TriggeredChoices({ ids, choices, request, onSelect, onClear, onDismiss, finished, online = true, delivery, showConfirmed = true }: {ids: CategoryId[]; choices: Choices; request?: ChoiceRequest; onSelect: (request: ChoiceRequest, choice: Choice) => void; onClear: (request: ChoiceRequest) => void; onDismiss: (request: ChoiceRequest) => void; finished: boolean; online?: boolean; delivery?: ChoiceDelivery | null; showConfirmed?: boolean}) {
  const visible = ids.map(id=>CATEGORIES.find(category=>category.id===id)).filter((category):category is Category=>!!category);
  const active = finished || !request ? undefined : visible.find(category=>category.id===request.categoryId);
  const confirmed = visible.filter(category=>choices[category.id]);
  return <>
    {showConfirmed&&confirmed.length>0&&<div className="decision-stack" aria-label="Choix interactifs validés">
      {confirmed.map(category=><section className="decision-panel" key={category.id} aria-label={category.title}>
        <div className="decision-head"><div><div className="studio-kicker">Choix validé · {category.title}</div><h3>{choices[category.id]?.option.label}</h3></div></div>
        <p className="decision-confirmed">Votre choix rejoint la composition.</p>
      </section>)}
    </div>}
    {active&&request&&<ChoiceScene key={request.requestId} category={active} online={online} delivery={delivery} choice={choices[active.id]} onClose={()=>onDismiss(request)} onConfirm={choice=>onSelect(request,choice)} onClear={()=>onClear(request)}/>}
  </>;
}
