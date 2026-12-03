import logo from '../assets/logo-accordel.png';

export function Brand({ compact = false, logoSrc = logo }: { compact?: boolean; logoSrc?: string }) {
  return (
    <div className="brand ac-brand">
      <div className="brand-mark"><img className="accordel-logo" src={logoSrc} alt="Accordel" /></div>
      <div>
        <div className="brand-name ac-brand__name">Accordel</div>
        {!compact && <div className="brand-subtitle">Creative companion</div>}
      </div>
    </div>
  );
}
