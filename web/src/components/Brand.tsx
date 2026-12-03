import logo from '../assets/accordel-icon.png';

// Affiche la marque Accordel avec l’icône et la typographie du kit officiel.
export function Brand({ logoSrc = logo }: { logoSrc?: string }) {
  return (
    <div className="ac-brand">
      <img src={logoSrc} alt="" />
      <span className="ac-brand__name">Accordel</span>
    </div>
  );
}
