import type { ReactNode } from 'react';
import { Brand } from './Brand';
import { CropMarks } from './CropMarks';

export function WidgetLayout({ label, headerAction, footer, children, variant = 'session' }: {
  label: string; headerAction: ReactNode; footer: ReactNode; children: ReactNode; variant?: 'home' | 'session';
}) {
  return (
    <div className={`desktop-scene ac-app ac-${variant}-page`}>
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <div className="ambient ambient-three" aria-hidden="true" />
      <main className="widget" aria-label={label}>
        <header className="widget-header ac-nav ac-marks ac-marks--nav"><CropMarks/><Brand compact />{headerAction}</header>
        {children}
        <footer className="widget-footer">{footer}</footer>
      </main>
    </div>
  );
}
