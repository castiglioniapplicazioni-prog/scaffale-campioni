import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { messaggioErrore } from '../lib/errors';

interface ToastApi {
  mostra: (testo: string) => void;
  errore: (e: unknown) => void;
}

const Ctx = createContext<ToastApi>({ mostra: () => {}, errore: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; testo: string }[]>([]);
  const seq = useRef(0);
  const mostra = useCallback((testo: string) => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-2), { id, testo }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  const errore = useCallback((e: unknown) => mostra(messaggioErrore(e)), [mostra]);
  return (
    <Ctx.Provider value={{ mostra, errore }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.testo}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
