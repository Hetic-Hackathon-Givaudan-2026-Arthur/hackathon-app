<<<<<<< HEAD
=======
import { useState, type ReactNode } from 'react';
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9
import { Brand } from './Brand';
import type { ShareSnapshot } from '../types/moodboard';
import { OriginBadge } from './OriginBadge';
<<<<<<< HEAD

/** Vue client : ce qui est partagé dans la visio. Lecture seule, sans sources ni réglages. */
export function ClientView({ snapshot, logoSrc }: { snapshot: ShareSnapshot | null; logoSrc?: string }) {
  const images = snapshot?.images ?? [];
=======
import { Atmosphere, PaletteSwatches } from '../features/experience/Atmosphere';
import { DEFAULT_PALETTE } from '../features/experience/palette';
import type { Palette } from '../features/experience/palette';
import { usePalette } from '../features/experience/usePalette';

function ClientImage({ image, onOpen, staticView }: { image: MoodboardImage; onOpen?: () => void; staticView: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return <figure className={`client-image scent-card ${loaded || staticView ? 'is-developed' : ''}`}>
    <img src={image.src} alt={image.alt} draggable={false} onLoad={() => setLoaded(true)} onError={() => setLoaded(true)} />
    <div className="image-shade"/><span className="scent-sweep" aria-hidden="true"/>
    <span className="client-image-badge"><OriginBadge origin={image.origin} compact /></span>
    <figcaption><span>{image.category}</span><strong>{image.title}</strong></figcaption>
    {onOpen && <button className="client-image-open" type="button" onClick={onOpen} aria-label={`Explorer ${image.title}`}><span aria-hidden="true">↗</span></button>}
  </figure>;
}

/** Pure presentation shared by the live view and static HTML export. */
export function ClientComposition({ snapshot, logoSrc, palette = DEFAULT_PALETTE, onOpen, onFullscreen, choicesPanel }: { snapshot: ShareSnapshot | null; logoSrc?: string; palette?: Palette; onOpen?: (image: MoodboardImage) => void; onFullscreen?: () => void; choicesPanel?: ReactNode }) {
  const images = snapshot?.images ?? [];
  const finished = !!snapshot && (!snapshot.status || snapshot.status === 'finished');
  const hasContent = !!(images.length || snapshot?.keywords.length || snapshot?.insights.length);
  return <div className={`client-page sensory-page ${finished ? 'is-revealed' : ''} ${!onOpen ? 'is-static' : ''}`}>
    <Atmosphere palette={palette}/>{finished && <div className="reveal-curtain" aria-hidden="true"/>}
    <div className="client-inner sensory-inner">
      <header className="client-header"><Brand compact logoSrc={logoSrc}/><div className="client-header-right">{snapshot?.company && <span className="client-company">{snapshot.company}</span>}{onFullscreen && <button className="back-button" onClick={onFullscreen} type="button">Plein écran <span aria-hidden="true">↗</span></button>}</div></header>
      <section className="sensory-hero" aria-labelledby="sensory-title">
        <div className="sensory-hero-copy" key={finished ? 'reveal' : 'live'}>
          <div className="studio-kicker"><span className="sensory-dot"/> {finished ? 'LA RÉVÉLATION' : 'UNE CRÉATION ENSEMBLE'}</div>
          <h1 id="sensory-title">{finished ? <>Votre univers,<br/><em>révélé.</em></> : <>Votre histoire<br/><em>prend forme.</em></>}</h1>
          <p>{!snapshot ? 'Votre atelier créatif vous attend. Ouvrez la vue client depuis le rendez-vous.' : finished ? 'Des mots, des nuances et des matières. Voici les inspirations retenues ensemble.' : 'Un dialogue entre vos mots, vos émotions et le monde qui nous inspire.'}</p>
          <PaletteSwatches palette={palette}/>
        </div>
        <div className="sensory-emblem" aria-hidden="true"><div className="emblem-ring ring-a"/><div className="emblem-ring ring-b"/><div className="emblem-ring ring-c"/><div className="emblem-core" style={{background: `radial-gradient(circle at 30% 25%, #fff8, transparent 55%), linear-gradient(135deg, ${palette[0]}, ${palette[1]}, ${palette[2]})`}}/><span>ACCORD<br/>EL</span></div>
      </section>
      {choicesPanel}
      {snapshot && !hasContent && <section className="sensory-wait"><span className="studio-kicker">{finished ? 'FIN DE L’EXPLORATION' : 'LE PREMIER SOUFFLE'}</span><h2>{finished ? 'Aucune inspiration reçue pour le moment.' : 'Tout commence par une conversation.'}</h2><p>{finished ? 'Les résultats encore en cours pourront rejoindre cette composition.' : 'Les inspirations apparaîtront ici au fil de vos échanges.'}</p></section>}
      {snapshot && hasContent && <>
        {images.length > 0 && <section className="sensory-gallery" aria-labelledby="c-board"><div className="sensory-section-head"><div><div className="studio-kicker">01 / LES MATIÈRES DE VOTRE IMAGINAIRE</div><h2 id="c-board">Un monde d’inspirations.</h2></div><span className="sensory-count" aria-live="polite">{String(images.length).padStart(2, '0')} VISUELS</span></div><div className="client-board">{images.map(image => <ClientImage key={image.id} image={image} staticView={!onOpen} onOpen={onOpen ? () => onOpen(image) : undefined}/>)}</div></section>}
        {snapshot.keywords.length > 0 && <section className="sensory-values" aria-labelledby="c-values"><div className="studio-kicker">02 / VOS INTENTIONS</div><h2 id="c-values">Les mots qui restent.</h2><ul className="client-chips">{snapshot.keywords.map(keyword => <li key={keyword.text} className="client-chip"><span>{keyword.text}</span><OriginBadge origin={keyword.origin}/></li>)}</ul></section>}
        {snapshot.insights.length > 0 && <section className="sensory-ideas" aria-labelledby="c-ideas"><div className="studio-kicker">03 / LE FIL CRÉATIF</div><h2 id="c-ideas">Ce que nous avons entendu.</h2><ul className="client-ideas">{snapshot.insights.map((insight, i) => <li key={`${i}:${insight.text}`} className="client-idea"><OriginBadge origin={insight.origin}/><p>{insight.text}</p></li>)}</ul></section>}
      </>}
      <footer className="client-legend"><span>Accordel — Imaginé ensemble, inspiré par vous.</span>{hasContent && <><span><OriginBadge origin="client"/> vos mots</span><span><OriginBadge origin="interpretation"/> notre lecture</span><span><OriginBadge origin="selection"/> choix interactifs</span></>}</footer>
    </div>
  </div>;
}

export function ClientView({ snapshot, logoSrc, choicesPanel }: { snapshot: ShareSnapshot | null; logoSrc?: string; choicesPanel?: ReactNode }) {
  const palette = usePalette(snapshot?.images.at(-1)?.src);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = snapshot?.images.find(image => image.id === selectedId);
  async function fullscreen() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { /* Fullscreen can be unavailable in some browsers. */ }
  }
  return <><ClientComposition snapshot={snapshot} logoSrc={logoSrc} palette={palette} choicesPanel={choicesPanel} onOpen={image => setSelectedId(image.id)} onFullscreen={() => void fullscreen()}/>{selected && <ImageDetail key={selected.id} image={selected} onClose={() => setSelectedId(null)}/>}</>;
}
>>>>>>> 69a0ee48d3f49991aa4fc2135b19a90a3a9289e9

  return (
    <div className="client-page">
      <div className="client-inner">
        <header className="client-header">
          <Brand compact logoSrc={logoSrc} />
          {snapshot?.company && (
            <span className="client-company">{snapshot.company}</span>
          )}
        </header>

        {!snapshot ? (
          <section className="client-empty">
            <h1>Rien à afficher pour le moment</h1>
            <p>
              Dans l’outil, terminez le rendez-vous puis appuyez sur Partager : cet
              onglet se remplit alors tout seul.
            </p>
          </section>
        ) : (
          <>
            <h1 className="client-title">Ce que nous avons retenu ensemble</h1>

            <section aria-labelledby="c-values">
              <h2 id="c-values" className="client-h2">
                Grandes valeurs
              </h2>
              <ul className="client-chips">
                {snapshot.keywords.map((keyword) => (
                  <li key={keyword.text} className="client-chip">
                    <span>{keyword.text}</span>
                    <OriginBadge origin={keyword.origin} />
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="c-ideas">
              <h2 id="c-ideas" className="client-h2">
                Grandes idées
              </h2>
              <ul className="client-ideas">
                {snapshot.insights.map((insight) => (
                  <li key={insight.text} className="client-idea">
                    <OriginBadge origin={insight.origin} />
                    <p>{insight.text}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="c-board">
              <h2 id="c-board" className="client-h2">
                Moodboard
              </h2>
              {images.length === 0 && <p>Aucun visuel reçu.</p>}
              <div className="client-board">
                {images.map((image) => (
                  <figure key={image.id} className="client-image">
                    <img src={image.src} alt={image.alt} draggable={false} />
                    <div className="image-shade" />
                    <span className="client-image-badge">
                      <OriginBadge origin={image.origin} compact />
                    </span>
                    <figcaption>
                      <span>{image.category}</span>
                      <strong>{image.title}</strong>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>

            <footer className="client-legend">
              <span>
                <OriginBadge origin="client" /> vous l’avez dit
              </span>
              <span>
                <OriginBadge origin="interpretation" /> déduit de vos propos
              </span>
              <span className="client-ask">
                Dites-nous si quelque chose ne vous ressemble pas.
              </span>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
