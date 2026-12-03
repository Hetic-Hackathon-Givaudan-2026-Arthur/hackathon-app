import { useMemo, useRef, useState } from 'react';
import { CATEGORIES, choiceImage, choiceKeywords, mergeKeywords, type CategoryId, type Choice, type Choices } from '../data/triggeredChoices';
import { WidgetLayout } from '../components/WidgetLayout';
import { SourceBubble } from '../components/SourceBubble';
import { useLiveMoodboard } from '../hooks/useLiveMoodboard';
import { ListeningPanel } from '../features/live/ListeningPanel';
import { CreativeResults } from '../features/live/CreativeResults';
import { MeetingActions } from '../features/live/MeetingActions';
import { useBrief } from '../features/live/useBrief';
import { useSourceBubble } from '../features/live/useSourceBubble';
import type { ClientDraft } from '../types/client';
import type { ChoiceRequest } from '../types/moodboard';
import type { ResolvedChoiceAction } from '../services/liveShare';

// Orchestre l’écoute et les choix du rendez-vous dans la présentation du kit Accordel.
export function PlayScreen({ client, onBack }: { client: ClientDraft; onBack: () => void }) {
  const board = useLiveMoodboard();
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
  const { bubble, openSource, closeBubble } = useSourceBubble();
  function back() {
    if (board.status !== 'idle' && !window.confirm('Quitter ce rendez-vous ? Les résultats non exportés seront perdus.')) return;
    onBack();
  }
  const categoryControls = (
    <section aria-label="Choix interactifs pour le client">
      <h3 className="ac-h3">Choix à préciser ensemble</h3>
      <div className="ac-fruits">
        {CATEGORIES.map(category => {
          const active = request?.categoryId === category.id;
          const detected = board.triggeredCategories.includes(category.id);
          const label = choices[category.id]?.option.label;
          return (
            <div className="ac-panel" key={category.id} style={{ padding: 16 }}>
              <span className="ac-understood__topic">{category.title}</span>
              <p>{active ? 'Scène demandée · en attente du client' : label ?? (detected ? 'Mot détecté · à lancer' : 'Disponible')}</p>
              {active
                ? <button className="ac-btn ac-btn--secondary" type="button" onClick={cancelRequest}>Annuler</button>
                : <button className="ac-btn ac-btn--secondary" type="button" disabled={!canLaunch || Boolean(request)} onClick={() => launch(category.id)}>{label ? 'Modifier le choix' : 'Lancer le choix'}</button>}
            </div>
          );
        })}
      </div>
    </section>
  );
  return <>
    <WidgetLayout
      label="Atelier en direct"
      navContext={<><span className="ac-nav__context">{client.company || 'Rendez-vous'}</span><span className={`ac-status ${board.status === 'running' ? 'ac-status--live' : 'ac-status--missing'}`}>{board.status === 'running' ? 'En cours' : board.status === 'paused' ? 'En pause' : board.status === 'finished' ? 'Terminée' : 'En attente'}</span></>}
      navEnd={<button type="button" className="ac-btn ac-btn--secondary" onClick={brief.share}>{brief.shared ? 'Ouvrir la vue client' : 'Partager la vue'}</button>}
      footer={<MeetingActions status={board.status} shared={brief.shared} message={brief.message} onStart={board.start} onPause={board.togglePause} onFinish={finish} onModify={() => { closeBubble(); board.reopen(); }} onShare={brief.share} onExport={brief.exportBrief} onBack={back} />}>
      <main className="ac-main ac-main--session" aria-label="Atelier en direct">
        <section className="ac-col-talk">
          <h2 className="ac-h2-mixed"><span className="ac-h2-mixed__sans">La conversation,</span><span className="ac-h2-mixed__serif">en direct.</span></h2>
          <ListeningPanel board={board} onOpenSource={openSource} />
        </section>
        <CreativeResults
          images={images}
          status={board.status}
          onRemove={remove}
          onOpenSource={openSource}
          controls={categoryControls}
        />
        <aside className="ac-col-status ac-panel ac-understood">
          <h3 className="ac-h3">Compris jusqu’ici</h3>
          {keywords.length ? keywords.map(keyword => (
            <button
              type="button"
              className="ac-understood__row"
              key={keyword.text}
              data-source-trigger
              onClick={event => openSource({ id: `kw:${keyword.text}`, title: keyword.text, origin: keyword.origin, sources: keyword.sources, confidence: keyword.confidence }, event.currentTarget)}
            >
              <span className="ac-understood__topic">{keyword.text}</span>
              <span className={`ac-status ${keyword.origin === 'client' ? 'ac-status--said' : 'ac-status--understood'}`}>{keyword.origin === 'client' ? 'Dit' : 'Compris'}</span>
            </button>
          )) : <p>Les premiers sujets apparaîtront ici.</p>}
          {board.error && <div className="ac-alert" role="alert"><strong>Écoute indisponible</strong><p>{board.error}</p></div>}
        </aside>
      </main>
    </WidgetLayout>
    {bubble && <SourceBubble target={bubble.target} anchor={bubble.anchor} onClose={closeBubble} />}
  </>;
}
