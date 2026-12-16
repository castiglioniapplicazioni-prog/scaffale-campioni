import type { ReactNode } from 'react';
import { Button } from './Button';

export function Panel({
  titolo,
  onClose,
  children,
}: {
  titolo: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <aside className="card panel" aria-label="Pannello">
      <div className="panel-head">
        <h2>{titolo}</h2>
        <Button piccolo onClick={onClose}>
          Chiudi
        </Button>
      </div>
      {children}
    </aside>
  );
}
