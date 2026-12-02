import type { ReactNode } from 'react';
import { Brand } from './Brand';

export function WidgetLayout({ label, headerAction, footer, children }: {
  label: string; headerAction: ReactNode; footer: ReactNode; children: ReactNode;
}) {
  return (
    <div className="desktop-scene">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />
      <div className="ambient ambient-three" aria-hidden="true" />
      <main className="widget" aria-label={label}>
        <header className="widget-header"><Brand />{headerAction}</header>
        {children}
        <footer className="widget-footer">{footer}</footer>
      </main>
    </div>
  );
}
