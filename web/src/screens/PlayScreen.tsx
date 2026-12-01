import { useMemo, useRef, useState } from 'react';
import { CATEGORIES, choiceImage, choiceKeywords, mergeKeywords, type CategoryId, type Choice, type Choices } from '../data/triggeredChoices';
import { Icon } from '../components/Icon';
import { WidgetLayout } from '../components/WidgetLayout';
import { SourceBubble } from '../components/SourceBubble';
import { useLiveMoodboard } from '../hooks/useLiveMoodboard';
import { ListeningPanel } from '../features/live/ListeningPanel';
import { CreativeResults } from '../features/live/CreativeResults';
import { MeetingActions } from '../features/live/MeetingActions';
import { useBrief } from '../features/live/useBrief';
import { useSourceBubble } from '../features/live/useSourceBubble';
import { SECTOR_LABELS } from '../types/client';
import type { ClientDraft } from '../types/client';
import type { ChoiceRequest } from '../types/moodboard';
import type { ResolvedChoiceAction } from '../services/liveShare';

export function PlayScreen({ client, onBack }: { client: ClientDraft; onBack: () => void }) {
  const board = useLiveMoodboard();
<<<<<<< HEAD
  const brief = useBrief(client.company, board.keywords, board.insights, board.images);
=======
  const [choices, setChoices] = useState<Choices>({});
  const [request, setRequest] = useState<ChoiceRequest | undefined>();
  const requestRef = useRef<ChoiceRequest | undefined>(undefined);
  const [openedIds, setOpenedIds] = useState<CategoryId[]>([]);
  const canLaunch = board.status === 'running' || board.status === 'paused';
  const images = board.images;
  const keywords = useMemo(() => mergeKeywords(board.keywords, choiceKeywords(choices)), [board.keywords, choices]);
  const interaction = useMemo(() => ({ids: openedIds, choices, request: canLaunch ? request : undefined}), [openedIds, choices, request, canLaunch]);
  function select(id: CategoryId, choice: Choice) {
    const category = CATEGORIES.find(item => item.id === id);
    if (!category) return;
    setChoices(previous => ({...previous, [id]: choice}));
    board.insertChoiceImage(id, choiceImage(category, choice));
  }
  function clear(id: CategoryId) {
    setChoices(previous => { const next = {...previous}; delete next[id]; return next; });
    board.clearChoiceImage(id);
  }
  function cancelRequest() {
    requestRef.current = undefined;
    setRequest(undefined);
  }
  function receiveChoice(action: ResolvedChoiceAction) {
    if (!canLaunch || requestRef.current?.requestId !== action.requestId || requestRef.current.categoryId !== action.categoryId) return;
    cancelRequest();
    if (action.dismissed) return;
    if (action.choice) select(action.categoryId, action.choice);
    else clear(action.categoryId);
  }
  const brief = useBrief(client.company, keywords, board.insights, images, board.status, interaction, receiveChoice);
  function launch(id: CategoryId) {
    if (!canLaunch || requestRef.current) return;
    const next = {categoryId: id, requestId: Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')};
    requestRef.current = next;
    setOpenedIds(previous => previous.includes(id) ? previous : [...previous, id]);
    setRequest(next);
    if (!brief.shared) brief.share();
  }
  function finish() { cancelRequest(); board.finish(); }
  function remove(id: string) { const category = CATEGORIES.find(item => id.startsWith(`choice:${item.id}:`)); if (category) clear(category.id); else board.removeImage(id); }
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
  const { bubble, openSource, closeBubble } = useSourceBubble();
  function back() {
    if (board.status !== 'idle' && !window.confirm('Quitter ce rendez-vous ? Les résultats non exportés seront perdus.')) return;
    onBack();
  }
  return <>
<<<<<<< HEAD
    <WidgetLayout label="Moodboard en direct" headerAction={<button type="button" className="back-button" onClick={back}><Icon name="arrow-left" size={14} /> Préparation</button>}
      footer={<MeetingActions status={board.status} shared={brief.shared} message={brief.message} onStart={board.start} onPause={board.togglePause} onFinish={board.finish} onModify={() => { closeBubble(); board.reopen(); }} onShare={brief.share} onExport={brief.exportBrief} />}>
      <div className="client-strip" aria-label="Client du rendez-vous">
        <div className="client-strip-main"><div className="client-strip-top"><strong>{client.company || 'Client sans nom'}</strong>{client.sector && <span className="client-sector">{SECTOR_LABELS[client.sector]}</span>}</div><span>{[client.contactName, client.contactRole].filter(Boolean).join(' · ') || 'Interlocuteur non renseigné'}</span></div>
      </div>
      <div className="widget-scroll">
        <ListeningPanel board={board} onOpenSource={openSource} />
        <CreativeResults keywords={board.keywords} images={board.images} status={board.status} onRemove={board.removeImage} onOpenSource={openSource} />
=======
    <WidgetLayout label="Moodboard en direct" headerAction={<div className="studio-header-actions"><button type="button" className="back-button studio-present" onClick={brief.share}><Icon name="sparkles" size={15} /> Vue client</button><button type="button" className="back-button" onClick={back}><Icon name="arrow-left" size={14} /> Préparation</button></div>}
      footer={<MeetingActions status={board.status} shared={brief.shared} message={brief.message} onStart={board.start} onPause={board.togglePause} onFinish={finish} onModify={() => { closeBubble(); board.reopen(); }} onShare={brief.share} onExport={brief.exportBrief} />}>
      <div className="client-strip" aria-label="Client du rendez-vous">
        <div className="client-strip-main"><div className="client-strip-top"><strong>{client.company || 'Client sans nom'}</strong>{client.sector && <span className="client-sector">{SECTOR_LABELS[client.sector]}</span>}</div><span>{[client.contactName, client.contactRole].filter(Boolean).join(' · ') || 'Interlocuteur non renseigné'}</span></div>
      </div>
      <div className="widget-scroll studio-workspace">
        <div className="studio-listen"><div className="studio-kicker">01 / LA CONVERSATION</div><h2>À votre écoute.</h2><ListeningPanel board={board} onOpenSource={openSource} /></div>
        <div className="studio-results">
          <section className="operator-decisions" aria-label="Pilotage des choix client">
            <div className="studio-kicker">Choix interactifs · pilotage commercial</div>
            <p className="operator-decision-hint">Les mots détectés signalent une opportunité. Seul votre bouton ouvre la scène sur la vue client.</p>
            {CATEGORIES.map(category => {
              const active = request?.categoryId === category.id;
              const detected = board.triggeredCategories.includes(category.id);
              return <div key={category.id} className={`operator-decision-row ${detected && !choices[category.id] && !active ? 'is-detected' : ''}`}>
                <div className="operator-decision-copy"><strong>{category.title}</strong><span>{active ? 'Scène demandée · en attente du client' : choices[category.id]?.option.label ?? (detected ? 'Mot détecté · à lancer' : 'Disponible')}</span></div>
                {active ? <button className="back-button" type="button" onClick={cancelRequest}>Annuler</button> : <button className="back-button studio-present" type="button" disabled={!canLaunch || Boolean(request)} onClick={() => launch(category.id)}>{choices[category.id] ? 'Modifier le choix' : 'Lancer le choix'}</button>}
              </div>;
            })}
            {!brief.shared && <button className="back-button" type="button" onClick={brief.share}>Ouvrir la vue client</button>}
          </section>
          <CreativeResults keywords={keywords} images={images} status={board.status} onRemove={remove} onOpenSource={openSource} />
        </div>
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
      </div>
    </WidgetLayout>
    {bubble && <SourceBubble target={bubble.target} anchor={bubble.anchor} onClose={closeBubble} />}
  </>;
}
