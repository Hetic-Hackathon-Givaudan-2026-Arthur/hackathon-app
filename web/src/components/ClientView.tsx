import { useState, type ReactNode } from 'react';
import { Brand } from './Brand';
import type { MoodboardImage, ShareSnapshot } from '../types/moodboard';

/** Présente la composition Accordel partagée, en direct ou dans un export HTML. */
export function ClientComposition({ snapshot, logoSrc, onOpen, onFullscreen, choicesPanel }: { snapshot: ShareSnapshot | null; logoSrc?: string; onOpen?: (image: MoodboardImage) => void; onFullscreen?: () => void; choicesPanel?: ReactNode }) {
  const images = snapshot?.images ?? [];
  const insights = snapshot?.insights ?? [];
  const fruitChoice = snapshot?.interaction?.choices.fruit;
  const selectedChoices = fruitChoice ? [fruitChoice] : [];
  const pairs = images.length ? images : insights.map((insight, index) => ({
    id: `insight-${index}`,
    src: '',
    alt: insight.text,
    title: insight.text,
    category: '',
    origin: insight.origin,
    sources: insight.sources,
    confidence: insight.confidence,
  }));
  return <div className="ac-app">
    <div className="ac-nav-wrap">
      <nav className="ac-nav ac-marks ac-marks--nav" aria-label="Vue client">
        <i className="ac-mark" aria-hidden="true" />
        <i className="ac-mark" aria-hidden="true" />
        <i className="ac-mark" aria-hidden="true" />
        <i className="ac-mark" aria-hidden="true" />
        <Brand logoSrc={logoSrc} />
        <div className="ac-nav__group"><span className="ac-nav__context">Pour {snapshot?.company || 'votre atelier'}</span></div>
      </nav>
    </div>
    <main className="ac-main ac-main--client" aria-label="Composition partagée">
      <div className="ac-headline-wrap">
        <h1 className="ac-headline ac-headline--l"><span className="ac-headline__sans">Ce que vous avez dit,</span><span className="ac-headline__serif">ce que nous avons compris.</span></h1>
      </div>
      {pairs.length > 0
        ? <section className="ac-pairs" aria-label="Vos mots et les inspirations">
          {pairs.map((image, index) => {
            const quote = image.sources[0] ?? insights[index]?.text ?? image.title;
            return (
              <article className="ac-pair" key={image.id}>
                <p className="ac-quote">{`« ${quote} »`}</p>
                <figure className="ac-polaroid ac-polaroid--l">
                  {image.src
                    ? <button className="ac-polaroid__source" type="button" aria-label={`Explorer ${image.title}`} onClick={() => onOpen?.(image)}><img className="ac-polaroid__photo" src={image.src} alt={image.alt} draggable={false} /><span className="ac-polaroid__on-photo">{image.title}</span></button>
                    : <div className="ac-polaroid__photo ac-client-placeholder"><span className="ac-polaroid__on-photo">{image.title}</span></div>}
                  <figcaption className="ac-polaroid__caption" />
                </figure>
              </article>
            );
          })}
        </section>
        : <p className="ac-stage-empty">{snapshot ? 'Les inspirations apparaîtront ici au fil de la conversation.' : 'En attente de la composition partagée.'}</p>}
      {choicesPanel}
    </main>
    <aside className="ac-panel ac-client-picks" aria-label="Vos agrumes">
      <h2 className="ac-h3">Vos agrumes</h2>
      <div className="ac-fruits ac-fruits--tight">
        {selectedChoices.length
          ? selectedChoices.map(choice => <figure className="ac-fruit" key={choice.option.id}>
            <img className="ac-fruit__photo" src={choice.src} alt={choice.option.label} />
            <figcaption className="ac-fruit__name">{choice.option.label}</figcaption>
          </figure>)
          : <p>Aucun agrume sélectionné.</p>}
      </div>
    </aside>
    {onFullscreen && <footer className="ac-action-bar"><button type="button" className="ac-btn ac-btn--secondary" onClick={onFullscreen}>Plein écran</button></footer>}
  </div>;
}

export function ClientView({ snapshot, logoSrc, choicesPanel }: { snapshot: ShareSnapshot | null; logoSrc?: string; choicesPanel?: ReactNode }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = snapshot?.images.find(image => image.id === selectedId);
  // Bascule le document en plein écran lorsque le client le demande.
  async function fullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }
  return <><ClientComposition snapshot={snapshot} logoSrc={logoSrc} choicesPanel={choicesPanel} onOpen={image => setSelectedId(image.id)} onFullscreen={() => void fullscreen()}/>{selected && <ImageDetail key={selected.id} image={selected} onClose={() => setSelectedId(null)}/>}</>;
}

/** Affiche le détail d'une image avec la même provenance que sa vignette. */
function ImageDetail({ image, onClose }: { image: MoodboardImage; onClose: () => void }) {
  return <dialog aria-label={image.title} className="sensory-detail" ref={node => { if (node && !node.open) node.showModal(); }} onCancel={event => {event.preventDefault(); onClose();}} onClick={event => {if (event.target === event.currentTarget) onClose();}}>
    <div className="sensory-detail-inner"><button autoFocus type="button" className="sensory-close" onClick={onClose} aria-label="Fermer">×</button><img src={image.src} alt={image.alt}/>        <div><p>{image.category}</p><h2>{image.title}</h2><span className="ac-status ac-status--understood">{image.origin === 'client' ? 'Dit' : 'Compris'} · {image.confidence ?? 'non précisé'}</span></div></div>
  </dialog>;
}
