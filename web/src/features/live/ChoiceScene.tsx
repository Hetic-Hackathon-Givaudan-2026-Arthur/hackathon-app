import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { ChoiceDelivery } from '../../services/sessionSocket';
import { imageBank } from '../../data/imageBank';
import { searchOptions, type Category, type Choice, type Option } from '../../data/triggeredChoices';

// Le HTML reçu s'arrête dans le CSS : les illustrations SVG et le séquencement
// ci-dessous sont une adaptation locale, pas une extraction du JavaScript original.
const colors: Record<string, [string, string, string]> = {
  citron: ['#f7d34a', '#b48b16', '#f9e99c'],
  orange: ['#f49b31', '#b94710', '#f6ae45'],
  mandarine: ['#f28a2b', '#a8400b', '#ffbc68'],
  pamplemousse: ['#f6c982', '#b98932', '#e88b8a'],
  kiwi: ['#a38b5d', '#655039', '#9bc765'],
};

function FruitArt({ option }: { option: Option }) {
  const uid = useId().replace(/:/g, '');
  const [light, dark, flesh] = colors[option.id] ?? colors.orange;
  const lemon = option.id === 'citron';
  const kiwi = option.id === 'kiwi';
  const outline = lemon ? 'M15 50 Q14 39 22 38 Q30 12 50 13 Q75 14 81 39 Q88 42 86 50 Q85 58 79 61 Q72 87 50 87 Q26 86 20 61 Q13 58 15 50Z' : 'M11 53 C10 28 27 13 51 13 C76 13 90 32 89 56 C88 81 71 91 49 90 C25 90 12 77 11 53Z';
  return <span className="rf-fruit-art" aria-hidden="true">
    <svg className="fruit-svg" viewBox="-12 -12 124 124" focusable="false">
      <defs>
        <radialGradient id={`${uid}-skin`} cx=".29" cy=".24" r=".77"><stop stopColor={light}/><stop offset=".62" stopColor={light}/><stop offset="1" stopColor={dark}/></radialGradient>
        <radialGradient id={`${uid}-flesh`} cx=".44" cy=".38" r=".65"><stop stopColor="#fff3d4"/><stop offset=".16" stopColor={flesh}/><stop offset="1" stopColor={flesh}/></radialGradient>
        <clipPath id={`${uid}-skinclip`}><path d={outline}/></clipPath>
        <clipPath id={`${uid}-slice`}><circle cx="50" cy="51" r="33"/></clipPath>
      </defs>
      <g className="rf-whole">
        <path d={outline} fill={`url(#${uid}-skin)`}/>
        <g clipPath={`url(#${uid}-skinclip)`}>
          {Array.from({length:110}, (_,i) => <circle key={i} cx={(i*37.31)%100} cy={(i*61.73)%100} r={.25+i%4*.19} fill={i%2 ? '#fff7d1' : dark} opacity={i%2 ? .24 : .22}/>)}
          <ellipse cx="33" cy="29" rx="13" ry="6" fill="#fff" opacity=".15" transform="rotate(-22 33 29)"/>
        </g>
        {!kiwi && <><path d="M50 17 Q55 12 53 7" stroke="#796348" strokeWidth="2.5" fill="none"/><path d="M53 12 Q67 1 77 12 Q67 20 53 12Z" fill="#608153"/></>}
      </g>
      <g className="rf-halves">
        {(['left','right'] as const).map(side => <g key={side} className={`fruit-half half-${side}`}>
          <circle cx="50" cy="51" r="39" fill={`url(#${uid}-skin)`}/>
          <circle cx="50" cy="51" r="35" fill="#fff0c8"/>
          <circle cx="50" cy="51" r="33" fill={`url(#${uid}-flesh)`}/>
          <g clipPath={`url(#${uid}-slice)`}>
            {Array.from({length:kiwi ? 30 : 10},(_,i) => {const a=i*2*Math.PI/(kiwi ? 30 : 10);return kiwi ? <ellipse key={i} cx={50+15*Math.cos(a)} cy={51+15*Math.sin(a)} rx=".8" ry="1.7" fill="#343324" transform={`rotate(${a*180/Math.PI+90} ${50+15*Math.cos(a)} ${51+15*Math.sin(a)})`}/> : <line key={i} x1="50" y1="51" x2={50+36*Math.cos(a)} y2={51+36*Math.sin(a)} stroke="#fff0d3" strokeWidth="1.3"/>;})}
            {Array.from({length:90},(_,i)=><circle key={i} cx={(i*31.7)%100} cy={(i*47.9)%100} r=".65" fill="#fff3dc" opacity=".25"/>)}
          </g>
          <circle cx="50" cy="51" r={kiwi ? 8 : 3.2} fill="#fff3d2"/>
        </g>)}
      </g>
    </svg>
    <span className="rf-juice">{[1,2,3,4,5].map(i=><i key={i}/>)}</span>
  </span>;
}

function OptionPhoto({option, onReady, className}: {option: Option; onReady?: (choice: Choice) => void; className?: string}) {
  const entry = imageBank[option.id];
  const [fallback,setFallback] = useState(false);
  const src = fallback ? entry.fallback : entry.src;
  return <img className={className} src={src} alt={option.label} draggable={false}
    onError={() => {if (!fallback) setFallback(true);}}
    onLoad={() => onReady?.({option,src,fallback})}/>;
}

function FruitTile({option,index,selected,disabled,onSelect,onReady}: {option:Option;index:number;selected:boolean;disabled:boolean;onSelect:()=>void;onReady:(choice:Choice)=>void}) {
  const [landed,setLanded]=useState(false);
  const [split,setSplit]=useState(false);
  useEffect(()=>{
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const a=window.setTimeout(()=>setLanded(true),reduced?0:560+index*125);
    return ()=>window.clearTimeout(a);
  },[index]);
  return <div className={`rf-fruit ${landed?'has-landed':''} ${split?'is-split':''} ${selected?'is-on':''}`} style={{'--i':index,'--k':option.id==='mandarine'?.88:option.id==='pamplemousse'?1.08:1} as CSSProperties}>
    <button type="button" disabled={disabled} aria-pressed={selected} onClick={onSelect} onPointerEnter={()=>setSplit(true)} onPointerLeave={()=>setSplit(false)} onFocus={()=>setSplit(true)} onBlur={()=>setSplit(false)}>
      <FruitArt option={option}/><span className="rf-name">{option.label}</span>
    </button>
    <OptionPhoto option={option} className="rf-preload" onReady={onReady}/>
  </div>;
}

/** A single full-screen client decision. The live protocol is unchanged. */
export function ChoiceScene({category,choice,onConfirm,onClose,onClear,online=true,delivery}: {category:Category;choice?:Choice;onConfirm:(value:Choice)=>void;onClose:()=>void;onClear:()=>void;online?:boolean;delivery?:ChoiceDelivery|null}) {
  const dialogRef=useRef<HTMLDialogElement>(null);
  const confirmationRef=useRef<number|undefined>(undefined);
  const [query,setQuery]=useState(choice?.option.extra?choice.option.label:'');
  const [selectedId,setSelectedId]=useState<string|null>(choice?.option.id??null);
  const [assets,setAssets]=useState<Record<string,Choice>>({});
  const [hoverId,setHoverId]=useState<string|null>(null);
  const [committing,setCommitting]=useState(false);
  const pending=delivery?.state==='pending';
  const busy=committing||pending;
  const options=searchOptions(category,query);
  const selected=selectedId ? assets[selectedId] : undefined;
  const fruits=category.shape==='token';
  const backdrop=hoverId ? assets[hoverId] : selected;
  const titleId=useId();
  useEffect(()=>{
    const dialog=dialogRef.current;
    if(dialog&&!dialog.open) dialog.showModal();
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return ()=>{if(dialog?.open)dialog.close();document.body.style.overflow=overflow;window.clearTimeout(confirmationRef.current);};
  },[]);
  function ready(value:Choice){setAssets(previous=>previous[value.option.id]?.src===value.src?previous:{...previous,[value.option.id]:value});}
  function select(id:string){if(!busy)setSelectedId(id);}
  function confirm(){
    if(!selected||busy||!online)return;
    setCommitting(true);
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    confirmationRef.current=window.setTimeout(()=>{
      setCommitting(false);
      onConfirm(selected);
    },reduced?0:fruits?620:1750);
  }
  return <dialog ref={dialogRef} className={`rf-dialog rf-scene ${fruits?'rf-fruits':'rf-places'} ${committing?(fruits?'is-leaving':'is-entering'):''}`} aria-labelledby={titleId}
    onCancel={event=>{event.preventDefault();if(!busy&&online)onClose();}}>
    {!fruits&&<div className="rf-place-backdrop" aria-hidden="true">{backdrop&&<img key={backdrop.src} className="is-on" src={backdrop.src} alt=""/>}</div>}
    <header className="rf-head"><p className="rf-eyebrow">À préciser ensemble · {category.title}</p><h2 id={titleId}><span className="rv-line"><span>{category.prompt}</span></span></h2><p className="rf-hint">{fruits?'Un fruit, une sensation. Lequel vous parle ?':'Explorez les ambiances, puis choisissez celle qui vous parle.'}</p><button autoFocus type="button" className="rf-close" disabled={busy||!online} onClick={onClose} aria-label="Fermer et choisir plus tard">×</button></header>
    <div className={fruits?'rf-stage':'rf-places-row'}>
      {options.map((option,index)=>fruits?<FruitTile key={option.id} option={option} index={index} selected={selectedId===option.id} disabled={busy} onSelect={()=>select(option.id)} onReady={ready}/>:<button key={option.id} type="button" className={`rf-place ${selectedId===option.id?'is-on':''}`} style={{'--i':index} as CSSProperties} aria-pressed={selectedId===option.id} disabled={busy} onClick={()=>select(option.id)} onPointerEnter={()=>setHoverId(option.id)} onPointerLeave={()=>setHoverId(null)} onFocus={()=>setHoverId(option.id)} onBlur={()=>setHoverId(null)}>
        <span className="rf-place-frame"><OptionPhoto option={option} onReady={ready}/></span><span className="rf-place-name"><span>{String(index+1).padStart(2,'0')}</span>{option.label}</span>{assets[option.id]?.fallback&&<small className="rf-provisional">Illustration provisoire</small>}
      </button>)}
      {!options.length&&<p className="rf-no-result">Aucun visuel préparé pour cette recherche. Vous pouvez continuer l’atelier.</p>}
    </div>
    <footer className="rf-foot"><form className="rf-other" onSubmit={event=>{event.preventDefault();if(options.length===1)select(options[0].id);}}><label htmlFor={`${titleId}-search`}>Autre idée</label><input id={`${titleId}-search`} type="search" value={query} disabled={busy} placeholder={fruits?'Ex. kiwi':category.id==='sud'?'Ex. un port':'Ex. soyeuse, brume'} onChange={event=>{setQuery(event.target.value);setSelectedId(null);}}/><button type="submit" disabled={busy||options.length!==1}>Choisir</button></form><div className="rf-actions">{choice&&<button type="button" className="rf-clear" disabled={busy||!online} onClick={onClear}>Retirer le choix</button>}<button type="button" className="rf-confirm" disabled={!selected||busy||!online} onClick={confirm}>{busy?'Votre sélection rejoint le moodboard…':selected?`Valider · ${selected.option.label}`:'Choisissez un visuel'}</button>{(!online||pending||delivery?.state==='failed')&&<p className="rf-delivery" role="status">{delivery?.state==='failed'?delivery.message:!online?'Connexion interrompue. Votre choix est conservé pendant la reconnexion.':'Synchronisation du moodboard…'}</p>}{selected?.fallback&&<small className="rf-provisional">Le moodboard utilisera une illustration provisoire.</small>}</div></footer>
    {committing&&!fruits&&selected&&<div className="rf-enter" aria-hidden="true"><img src={selected.src} alt=""/><div className="rf-enter-title"><span className="rv-line"><span>{selected.option.label}</span></span></div></div>}
  </dialog>;
}
