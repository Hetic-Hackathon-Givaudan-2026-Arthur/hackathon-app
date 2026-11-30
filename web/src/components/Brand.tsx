import logo from '../assets/logo-accordel.png';

export function Brand({ compact = false, logoSrc = logo }: { compact?: boolean; logoSrc?: string }) {
  return (
    <div className="brand">
      <div className="brand-mark"><img className="accordel-logo" src={logoSrc} alt="Accordel" /></div>
      <div>
        <div className="brand-name">Accordel<span>.</span></div>
        {!compact && <div className="brand-subtitle">Creative companion</div>}
      </div>
    </div>
  );
}
