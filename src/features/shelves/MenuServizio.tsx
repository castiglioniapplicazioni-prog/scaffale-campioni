import { useEffect, useRef, useState } from 'react';

export interface VoceMenu {
  nome: string;
  azione: () => void;
}

/** Icona dell'app in alto a sinistra: apre il menu di servizio (Elenchi, Dati, Utenti). */
export function MenuServizio({ voci }: { voci: VoceMenu[] }) {
  const [aperto, setAperto] = useState(false);
  const radice = useRef<HTMLDivElement>(null);
  const bottone = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aperto) return;
    const fuori = (e: PointerEvent) => {
      if (!radice.current?.contains(e.target as Node)) setAperto(false);
    };
    const tasto = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAperto(false);
        bottone.current?.focus();
      }
    };
    document.addEventListener('pointerdown', fuori);
    document.addEventListener('keydown', tasto);
    radice.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', fuori);
      document.removeEventListener('keydown', tasto);
    };
  }, [aperto]);

  return (
    <div className="menu-servizio" ref={radice}>
      <button
        ref={bottone}
        type="button"
        className="logo-btn"
        aria-label="Menu"
        aria-haspopup="menu"
        aria-expanded={aperto}
        onClick={() => setAperto((a) => !a)}
      >
        <span className="logo" aria-hidden="true">
          <span />
        </span>
      </button>
      {aperto && (
        <div className="menu-tendina" role="menu" aria-label="Menu">
          {voci.map((v) => (
            <button
              key={v.nome}
              type="button"
              role="menuitem"
              onClick={() => {
                setAperto(false);
                v.azione();
              }}
            >
              {v.nome}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
