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

export function PlayScreen({ client, onBack }: { client: ClientDraft; onBack: () => void }) {
  const board = useLiveMoodboard();
  const brief = useBrief(client.company, board.keywords, board.insights, board.images, board.status);
  const { bubble, openSource, closeBubble } = useSourceBubble();
  function back() {
    if (board.status !== 'idle' && !window.confirm('Quitter ce rendez-vous ? Les résultats non exportés seront perdus.')) return;
    onBack();
  }
  return <>
    <WidgetLayout label="Moodboard en direct" headerAction={<div className="studio-header-actions"><button type="button" className="back-button studio-present" onClick={brief.share}><Icon name="sparkles" size={15} /> Vue client</button><button type="button" className="back-button" onClick={back}><Icon name="arrow-left" size={14} /> Préparation</button></div>}
      footer={<MeetingActions status={board.status} shared={brief.shared} message={brief.message} onStart={board.start} onPause={board.togglePause} onFinish={board.finish} onModify={() => { closeBubble(); board.reopen(); }} onShare={brief.share} onExport={brief.exportBrief} />}>
      <div className="client-strip" aria-label="Client du rendez-vous">
        <div className="client-strip-main"><div className="client-strip-top"><strong>{client.company || 'Client sans nom'}</strong>{client.sector && <span className="client-sector">{SECTOR_LABELS[client.sector]}</span>}</div><span>{[client.contactName, client.contactRole].filter(Boolean).join(' · ') || 'Interlocuteur non renseigné'}</span></div>
      </div>
      <div className="widget-scroll studio-workspace">
        <div className="studio-listen"><div className="studio-kicker">01 / LA CONVERSATION</div><h2>À votre écoute.</h2><ListeningPanel board={board} onOpenSource={openSource} /></div>
        <CreativeResults keywords={board.keywords} images={board.images} status={board.status} onRemove={board.removeImage} onOpenSource={openSource} />
      </div>
    </WidgetLayout>
    {bubble && <SourceBubble target={bubble.target} anchor={bubble.anchor} onClose={closeBubble} />}
  </>;
}
