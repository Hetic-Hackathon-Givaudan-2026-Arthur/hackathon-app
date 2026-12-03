import type { ReactNode } from 'react';
import { Brand } from './Brand';

// Encadre l’agenda et l’atelier avec la navigation et la barre d’action Accordel.
export function WidgetLayout({ label, navContext, navEnd, footer, children }: {
  label: string; navContext: ReactNode; navEnd?: ReactNode; footer: ReactNode; children: ReactNode;
}) {
  return (
    <div className="ac-app">
      <div className="ac-nav-wrap">
        <nav className="ac-nav ac-marks ac-marks--nav" aria-label={label}>
          <i className="ac-mark" aria-hidden="true" />
          <i className="ac-mark" aria-hidden="true" />
          <i className="ac-mark" aria-hidden="true" />
          <i className="ac-mark" aria-hidden="true" />
          <Brand />
          <div className="ac-nav__group">{navContext}</div>
          {navEnd && <div className="ac-nav__group ac-nav__group--end">{navEnd}</div>}
        </nav>
      </div>
      {children}
      <footer className="ac-action-bar">{footer}</footer>
    </div>
  );
}
