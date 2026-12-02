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
import { createShareId } from '../services/share';
import { availableChoices, openChoiceRequest } from '../data/choiceQueue';
import type { ChoiceRequest, ChoiceDecision } from '../types/moodboard';
import type { ResolvedChoiceAction } from '../services/liveShare';

export function PlayScreen({ client, onBack }: { client: ClientDraft; onBack: () => void }) {
  const board = useLiveMoodboard();
  const [choices, setChoices] = useState<Choices>({});
  const [completedIds, setCompletedIds] = useState<CategoryId[]>([]);
  const handledRequests = useRef(new Set<string>());
  const canLaunch = board.status === 'running' || board.status === 'paused';
  const [lastDecision, setLastDecision] = useState<ChoiceDecision>();
  const [activeRequest, setActiveRequest] = useState<ChoiceRequest>();
  const request = canLaunch ? activeRequest : undefined;
  const available = availableChoices(board.triggeredCategories, completedIds, activeRequest);
  function launchChoice(id: CategoryId) {
    if (!canLaunch) return;
    const nonce = createShareId();
    setActiveRequest(previous => previous ?? openChoiceRequest(id, board.triggeredCategories, completedIds, nonce));
  }
  const openedIds = useMemo(() => [...completedIds, ...(request ? [request.categoryId] : [])], [completedIds, request]);
  const images = board.images;
  const keywords = useMemo(() => mergeKeywords(board.keywords, choiceKeywords(choices)), [board.keywords, choices]);
  const interaction = useMemo(() => ({ids: openedIds, choices, request: canLaunch ? request : undefined, lastDecision}), [openedIds, choices, request, canLaunch, lastDecision]);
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
  // Client decision is final: apply directly, without commercial approval.
  function receiveChoice(action: ResolvedChoiceAction) {
    if (!canLaunch || request?.requestId !== action.requestId || request.categoryId !== action.categoryId) return;
    if (handledRequests.current.has(action.requestId)) return;
    handledRequests.current.add(action.requestId);
    setActiveRequest(undefined);
    setLastDecision({requestId: action.requestId, categoryId: action.categoryId,
      optionId: action.choice?.option.id ?? null, dismissed: action.dismissed});
    if (action.dismissed) return;
    setCompletedIds(previous => previous.includes(action.categoryId) ? previous : [...previous, action.categoryId]);
    if (action.choice) select(action.categoryId, action.choice);
    else clear(action.categoryId);
  }
  const brief = useBrief(client.company, keywords, board.insights, images, board.status, interaction, receiveChoice, board.receiveSpeech);
  function start() { board.start(); if (!brief.shared) brief.publish(); }
  function finish() { setActiveRequest(undefined); board.finish(); }
  function remove(id: string) { const category = CATEGORIES.find(item => id.startsWith(`choice:${item.id}:`)); if (category) clear(category.id); else board.removeImage(id); }
  const { bubble, openSource, closeBubble } = useSourceBubble();
  function back() {
    if (board.status !== 'idle' && !window.confirm('Quitter ce rendez-vous ? Les résultats non exportés seront perdus.')) return;
    onBack();
  }
  return <>
    <WidgetLayout label="Moodboard en direct" headerAction={<div className="studio-header-actions"><button type="button" className="back-button studio-present" onClick={brief.share}><Icon name={brief.copied ? "check" : "share"} size={15} /> {brief.copied ? "Lien copié" : "Partager la vue client"}</button><button type="button" className="back-button" onClick={back}><Icon name="arrow-left" size={14} /> Préparation</button></div>}
      footer={<MeetingActions status={board.status} copied={brief.copied} manualLink={brief.manualLink} message={brief.message} onStart={start} onPause={board.togglePause} onFinish={finish} onModify={() => { closeBubble(); board.reopen(); }} onShare={brief.share} onExport={brief.exportBrief} />}>
      <div className="client-strip" aria-label="Client du rendez-vous">
        <div className="client-strip-main"><div className="client-strip-top"><strong>{client.company || 'Client sans nom'}</strong>{client.sector && <span className="client-sector">{SECTOR_LABELS[client.sector]}</span>}</div><span>{[client.contactName, client.contactRole].filter(Boolean).join(' · ') || 'Interlocuteur non renseigné'}</span></div>
      </div>
      <div className="widget-scroll studio-workspace">
        <div className="studio-listen"><div className="studio-kicker">01 / LA CONVERSATION</div><h2>À votre écoute.</h2><ListeningPanel board={board} onOpenSource={openSource} />
          {canLaunch && (available.length > 0 || request) && <section className="studio-choice-cue" aria-label="Choix à proposer"><div className="studio-kicker">Moments de choix</div><p role="status">{request ? `Chez le client : ${CATEGORIES.find(category => category.id === request.categoryId)?.title}` : 'Une piste à explorer ensemble.'}</p><div className="studio-choice-actions">{available.map(id => <button key={id} type="button" className="studio-choice-launch" disabled={!!request} onClick={() => launchChoice(id)}>{CATEGORIES.find(category => category.id === id)?.title}<span aria-hidden="true">↗</span></button>)}</div></section>}
        </div>
        <div className="studio-results">
          <CreativeResults keywords={keywords} images={images} status={board.status} onRemove={remove} onOpenSource={openSource} />
        </div>
      </div>
    </WidgetLayout>
    {bubble && <SourceBubble target={bubble.target} anchor={bubble.anchor} onClose={closeBubble} />}
  </>;
}
