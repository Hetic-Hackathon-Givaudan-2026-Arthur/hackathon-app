import { useState, type ReactNode, type CSSProperties } from 'react';
import { Brand } from './Brand';
import type { MoodboardImage, ShareSnapshot } from '../types/moodboard';
import { OriginBadge } from './OriginBadge';
import { Atmosphere, PaletteSwatches } from '../features/experience/Atmosphere';
import { DEFAULT_PALETTE } from '../features/experience/palette';
import type { Palette } from '../features/experience/palette';
import { usePalette } from '../features/experience/usePalette';

function ClientImage({ image, onOpen, staticView }: { image: MoodboardImage; onOpen?: () => void; staticView: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return <figure className={`client-image scent-card ${loaded || staticView ? 'is-developed' : ''}`}>
    <img crossOrigin="anonymous" src={image.src} alt={image.alt} draggable={false} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
    <div className="image-shade"/><span className="scent-sweep" aria-hidden="true"/>
    <span className="client-image-badge"><OriginBadge origin={image.origin} compact /></span>
    <figcaption><span>{image.category}</span><strong>{image.title}</strong></figcaption>
    {onOpen && <button className="client-image-open" type="button" onClick={onOpen} aria-label={`Explorer ${image.title}`}><span aria-hidden="true">↗</span></button>}
  </figure>;
}

function SensoryEmblem({ palette }: { palette: Palette }) {
  return <div className="sensory-emblem" aria-hidden="true" style={{ '--orb-a': palette[0], '--orb-b': palette[1], '--orb-c': palette[2] } as CSSProperties}>
          <div className="emblem-aura"/><div className="emblem-shadow"/>
          <div className="emblem-ring ring-a"/><div className="emblem-ring ring-b"/><div className="emblem-ring ring-c"/>
          <div className="emblem-core"><div className="emblem-colors"/><div className="emblem-gloss"/></div>
          <div className="emblem-ring ring-front"/><span>ACCORD<br/>EL</span>
        </div>;
}

/** Spacious composition for the downloadable, printable HTML brief. */
export function ClientComposition({ snapshot, logoSrc, palette = DEFAULT_PALETTE }: { snapshot: ShareSnapshot | null; logoSrc?: string; palette?: Palette }) {
  const images = snapshot?.images ?? [];
  const finished = !!snapshot && (!snapshot.status || snapshot.status === 'finished');
  const hasContent = !!(images.length || snapshot?.keywords.length || snapshot?.insights.length);
  return <div className={`client-page sensory-page ${finished ? 'is-revealed' : ''} is-static`}>
    <Atmosphere palette={palette}/>{finished && <div className="reveal-curtain" aria-hidden="true"/>}
    <div className="client-inner sensory-inner">
      <header className="client-header"><Brand compact logoSrc={logoSrc}/><div className="client-header-right">{snapshot?.company && <span className="client-company">{snapshot.company}</span>}</div></header>
      <section className="sensory-hero" aria-labelledby="sensory-title">
        <div className="sensory-hero-copy" key={finished ? 'reveal' : 'live'}>
          <div className="studio-kicker"><span className="sensory-dot"/> LA RÉVÉLATION</div>
          <h1 id="sensory-title">Votre univers,<br/><em>révélé.</em></h1>
          <p>Des mots, des nuances et des matières. Voici les inspirations retenues ensemble.</p>
          <PaletteSwatches palette={palette}/>
        </div>
        <SensoryEmblem palette={palette}/>
      </section>
      {snapshot && !hasContent && <section className="sensory-wait"><span className="studio-kicker">{finished ? 'FIN DE L’EXPLORATION' : 'LE PREMIER SOUFFLE'}</span><h2>{finished ? 'Aucune inspiration reçue pour le moment.' : 'Tout commence par une conversation.'}</h2><p>{finished ? 'Les résultats encore en cours pourront rejoindre cette composition.' : 'Les inspirations apparaîtront ici au fil de vos échanges.'}</p></section>}
      {snapshot && hasContent && <>
        {images.length > 0 && <section className="sensory-gallery" aria-labelledby="c-board"><div className="sensory-section-head"><div><div className="studio-kicker">01 / LES MATIÈRES DE VOTRE IMAGINAIRE</div><h2 id="c-board">Un monde d’inspirations.</h2></div><span className="sensory-count" aria-live="polite">{String(images.length).padStart(2, '0')} VISUELS</span></div><div className="client-board">{images.map(image => <ClientImage key={image.id} image={image} staticView={true}/>)}</div></section>}
        {snapshot.keywords.length > 0 && <section className="sensory-values" aria-labelledby="c-values"><div className="studio-kicker">02 / VOS INTENTIONS</div><h2 id="c-values">Les mots qui restent.</h2><ul className="client-chips">{snapshot.keywords.map(keyword => <li key={keyword.text} className="client-chip"><span>{keyword.text}</span><OriginBadge origin={keyword.origin}/></li>)}</ul></section>}
        {snapshot.insights.length > 0 && <section className="sensory-ideas" aria-labelledby="c-ideas"><div className="studio-kicker">03 / LE FIL CRÉATIF</div><h2 id="c-ideas">Ce que nous avons entendu.</h2><ul className="client-ideas">{snapshot.insights.map((insight, i) => <li key={`${i}:${insight.text}`} className="client-idea"><OriginBadge origin={insight.origin}/><p>{insight.text}</p></li>)}</ul></section>}
      </>}
      <footer className="client-legend"><span>Accordel — Imaginé ensemble, inspiré par vous.</span>{hasContent && <><span><OriginBadge origin="client"/> vos mots</span><span><OriginBadge origin="interpretation"/> notre lecture</span><span><OriginBadge origin="selection"/> choix interactifs</span></>}</footer>
    </div>
  </div>;
}

/** The live view stays within the viewport. Newest images are at the top,
 * so the client never needs to scroll back to the evolving sphere. */
function LiveComposition({ snapshot, logoSrc, palette, onOpen, onFullscreen, choicesPanel, microphone, connected }: {
  snapshot: ShareSnapshot | null;
  logoSrc?: string;
  palette: Palette;
  onOpen: (image: MoodboardImage) => void;
  onFullscreen: () => void;
  choicesPanel?: ReactNode;
  microphone?: ReactNode;
  connected: boolean;
}) {
  const images = snapshot?.images ?? [];
  const keywords = snapshot?.keywords ?? [];
  const insights = snapshot?.insights ?? [];
  const finished = snapshot?.status === 'finished';
  const active = connected && snapshot?.status === 'running';
  const statusLabel = finished ? 'Composition finale' : !connected ? 'En attente de l’atelier' : active ? 'En direct' : snapshot?.status === 'paused' ? 'En pause' : 'Atelier prêt';
  return <div className={`client-page sensory-page client-live ${finished ? 'is-revealed' : ''}`}>
    <Atmosphere palette={palette}/>{finished && <div className="reveal-curtain" aria-hidden="true"/>}
    <div className="client-live-inner">
      <header className="client-live-header">
        <div className="client-live-identity"><Brand compact logoSrc={logoSrc}/>{snapshot?.company && <span className="client-live-company">{snapshot.company}</span>}</div>
        <div className="client-live-controls">
          <span className="client-live-status" role="status" data-active={active}><i aria-hidden="true"/>{statusLabel}</span>
          {microphone}
          <button className="client-live-fullscreen" onClick={onFullscreen} type="button" aria-label="Basculer en plein écran" title="Plein écran"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg></button>
        </div>
      </header>
      <main className="client-live-layout" aria-label="Composition créative">
        <section className="client-live-gallery" aria-labelledby="live-board-title">
          <div className="client-live-section-head"><h1 id="live-board-title">Moodboard</h1><span className="client-live-count" aria-live="polite">{images.length} {images.length === 1 ? 'visuel' : 'visuels'}</span></div>
          <div className="client-live-gallery-scroll" tabIndex={0} role="region" aria-label="Visuels, les plus récents en premier">
            {images.length ? <div className="client-board">{[...images].reverse().map(image => <ClientImage key={image.id} image={image} staticView={false} onOpen={() => onOpen(image)}/>)}</div> : <div className="client-live-empty"><span className="client-live-empty-mark" aria-hidden="true">✳</span><p>{finished ? 'Aucun visuel retenu.' : 'Vos inspirations apparaîtront ici.'}</p></div>}
          </div>
        </section>
        <aside className="client-live-aside" aria-label="Votre univers créatif">
          <div className="client-live-orb"><SensoryEmblem palette={palette}/><PaletteSwatches palette={palette}/></div>
          <section className="client-live-words" aria-labelledby="live-words-title">
            <div className="client-live-section-head"><h2 id="live-words-title">Vos mots</h2><span className="client-live-count">{keywords.length}</span></div>
            <div className="client-live-text-scroll" tabIndex={0} role="region" aria-label="Mots et intentions">
              {keywords.length ? <ul className="client-chips">{[...keywords].reverse().map(keyword => <li key={keyword.text} className="client-chip"><span>{keyword.text}</span><OriginBadge origin={keyword.origin} compact/></li>)}</ul> : <p className="client-live-placeholder">Les mots de votre échange.</p>}
            </div>
          </section>
          <section className="client-live-ideas" aria-labelledby="live-ideas-title">
            <div className="client-live-section-head"><h2 id="live-ideas-title">Inspirations</h2><span className="client-live-count">{insights.length}</span></div>
            <div className="client-live-text-scroll" tabIndex={0} role="region" aria-label="Inspirations et interprétations">
              {insights.length ? <ul className="client-ideas">{[...insights].reverse().map((insight, i) => <li key={`${insights.length - i}:${insight.text}`} className="client-idea"><OriginBadge origin={insight.origin}/><p>{insight.text}</p></li>)}</ul> : <p className="client-live-placeholder">Le fil créatif se dessine.</p>}
            </div>
          </section>
        </aside>
      </main>
      {choicesPanel}
    </div>
  </div>;
}

export function ClientView({ snapshot, logoSrc, choicesPanel, microphone, connected = false }: { snapshot: ShareSnapshot | null; logoSrc?: string; choicesPanel?: ReactNode; microphone?: ReactNode; connected?: boolean }) {
  const palette = usePalette(snapshot?.images);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = snapshot?.images.find(image => image.id === selectedId);
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { /* Fullscreen can be unavailable in some browsers. */ }
  }
  return <><LiveComposition snapshot={snapshot} logoSrc={logoSrc} palette={palette} choicesPanel={choicesPanel} microphone={microphone} connected={connected} onOpen={image => setSelectedId(image.id)} onFullscreen={() => void fullscreen()}/>{selected && <ImageDetail key={selected.id} image={selected} onClose={() => setSelectedId(null)}/>}</>;
}

function ImageDetail({ image, onClose }: { image: MoodboardImage; onClose: () => void }) {
  return <dialog aria-label={image.title} className="sensory-detail" ref={node => { if (node && !node.open) node.showModal(); }} onCancel={event => {event.preventDefault(); onClose();}} onClick={event => {if (event.target === event.currentTarget) onClose();}}>
    <div className="sensory-detail-inner"><button autoFocus type="button" className="sensory-close" onClick={onClose} aria-label="Fermer">×</button><img crossOrigin="anonymous" src={image.src} alt={image.alt}/><div><div className="studio-kicker">{image.category}</div><h2>{image.title}</h2><OriginBadge origin={image.origin}/></div></div>
  </dialog>;
}
