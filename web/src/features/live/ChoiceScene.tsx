import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { imageBank } from '../../data/imageBank';
import { searchOptions, type Category, type Choice, type Option } from '../../data/triggeredChoices';

// Charge la vraie image d’une option et signale son choix au dialogue.
function OptionPhoto({ option, onReady, className }: { option: Option; onReady?: (choice: Choice) => void; className?: string }) {
  const entry = imageBank[option.id];
  const [fallback, setFallback] = useState(false);
  const src = fallback ? entry.fallback : entry.src;
  return <img
    className={className}
    src={src}
    alt={option.label}
    draggable={false}
    onError={() => { if (!fallback) setFallback(true); }}
    onLoad={() => onReady?.({ option, src, fallback })}
  />;
}

// Affiche les agrumes comme des cartes photo sélectionnables.
function FruitTile({ option, index, selected, disabled, onSelect, onReady }: { option: Option; index: number; selected: boolean; disabled: boolean; onSelect: () => void; onReady: (choice: Choice) => void }) {
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setLanded(true), reduced ? 0 : 550 + index * 110);
    return () => window.clearTimeout(timer);
  }, [index]);
  return <div className={`rf-fruit ${landed ? 'has-landed' : ''} ${selected ? 'is-on' : ''}`} style={{ '--i': index } as CSSProperties}>
    <button type="button" disabled={disabled} aria-pressed={selected} onClick={onSelect}>
      <OptionPhoto option={option} className="ac-fruit__photo" onReady={onReady} />
      <span className="ac-fruit__name">{option.label}</span>
    </button>
  </div>;
}

/** Présente un choix client en conservant les callbacks et le protocole de session. */
export function ChoiceScene({ category, choice, onConfirm, onClose, onClear }: { category: Category; choice?: Choice; onConfirm: (value: Choice) => void; onClose: () => void; onClear: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmationRef = useRef<number | undefined>(undefined);
  const [query, setQuery] = useState(choice?.option.extra ? choice.option.label : '');
  const [selectedId, setSelectedId] = useState<string | null>(choice?.option.id ?? null);
  const [assets, setAssets] = useState<Record<string, Choice>>({});
  const [committing, setCommitting] = useState(false);
  const options = searchOptions(category, query);
  const selected = selectedId ? assets[selectedId] : undefined;
  const fruits = category.shape === 'token';
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      if (dialog?.open) dialog.close();
      document.body.style.overflow = overflow;
      window.clearTimeout(confirmationRef.current);
    };
  }, []);

  // Conserve l’image chargée afin de confirmer exactement l’option affichée.
  function ready(value: Choice) {
    setAssets(previous => previous[value.option.id]?.src === value.src ? previous : { ...previous, [value.option.id]: value });
  }

  // Garde la sélection immuable pendant l’animation de validation.
  function select(id: string) {
    if (!committing) setSelectedId(id);
  }

  // Confirme l’option sélectionnée après le délai d’animation existant.
  function confirm() {
    if (!selected || committing) return;
    setCommitting(true);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    confirmationRef.current = window.setTimeout(() => onConfirm(selected), reduced ? 0 : fruits ? 620 : 1750);
  }

  return <dialog
    ref={dialogRef}
    className={`rf-dialog rf-scene ${fruits ? 'rf-fruits' : 'rf-places'}`}
    aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!committing) onClose(); }}
  >
    <header className="rf-head">
      <p className="rf-eyebrow">À préciser ensemble · {category.title}</p>
      <h2 id={titleId}><span>{category.prompt}</span></h2>
      <p className="rf-hint">{fruits ? 'Un fruit, une sensation. Lequel vous parle ?' : 'Explorez les ambiances, puis choisissez celle qui vous parle.'}</p>
      <button autoFocus type="button" className="rf-close ac-btn ac-btn--secondary" disabled={committing} onClick={onClose} aria-label="Fermer et choisir plus tard">Fermer</button>
    </header>
    <div className={fruits ? 'rf-stage' : 'rf-places-row'}>
      {options.map((option, index) => fruits
        ? <FruitTile key={option.id} option={option} index={index} selected={selectedId === option.id} disabled={committing} onSelect={() => select(option.id)} onReady={ready} />
        : <button
          key={option.id}
          type="button"
          className={`rf-place ${selectedId === option.id ? 'is-on' : ''}`}
          style={{ '--i': index } as CSSProperties}
          aria-pressed={selectedId === option.id}
          disabled={committing}
          onClick={() => select(option.id)}
        >
          <span className="rf-place-frame"><OptionPhoto option={option} onReady={ready} /></span>
          <span className="rf-place-name">{option.label}</span>
          {assets[option.id]?.fallback && <small className="rf-provisional">Illustration provisoire</small>}
        </button>)}
      {!options.length && <p className="rf-no-result">Aucun visuel préparé pour cette recherche. Vous pouvez continuer l’atelier.</p>}
    </div>
    <footer className="rf-foot">
      <form className="rf-other" onSubmit={event => { event.preventDefault(); if (options.length === 1) select(options[0].id); }}>
        <label htmlFor={`${titleId}-search`}>Autre idée</label>
        <input
          id={`${titleId}-search`}
          type="search"
          value={query}
          disabled={committing}
          placeholder={fruits ? 'Ex. kiwi' : category.id === 'sud' ? 'Ex. un port' : 'Ex. soyeuse, brume'}
          onChange={event => { setQuery(event.target.value); setSelectedId(null); }}
        />
        <button className="ac-btn ac-btn--secondary" type="submit" disabled={committing || options.length !== 1}>Choisir</button>
      </form>
      <div className="rf-actions">
        {choice && <button type="button" className="rf-clear" disabled={committing} onClick={onClear}>Retirer le choix</button>}
        <button type="button" className="rf-confirm ac-btn ac-btn--primary" disabled={!selected || committing} onClick={confirm}>
          {committing ? 'Votre sélection rejoint le moodboard…' : selected ? `Valider · ${selected.option.label}` : 'Choisissez un visuel'}
        </button>
        {selected?.fallback && <small className="rf-provisional">Le moodboard utilisera une illustration provisoire.</small>}
      </div>
    </footer>
  </dialog>;
}
