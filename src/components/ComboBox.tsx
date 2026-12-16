import { forwardRef, useId, useMemo, useState, type KeyboardEvent } from 'react';

export interface ComboOption {
  id: string;
  label: string;
  /** numero di pacchetti, mostrato a destra */
  n?: number;
}

/** Filtra per sottostringa senza distinzione di maiuscole; prima i nomi che iniziano con il testo. */

export function filtraOpzioni(opzioni: readonly ComboOption[], testo: string): ComboOption[] {
  const q = testo.trim().toLowerCase();
  if (!q) return [...opzioni];
  const inizio: ComboOption[] = [];
  const dentro: ComboOption[] = [];
  for (const o of opzioni) {
    const l = o.label.toLowerCase();
    if (l.startsWith(q)) inizio.push(o);
    else if (l.includes(q)) dentro.push(o);
  }
  return [...inizio, ...dentro];
}

interface Props {
  label: string;
  value: string;
  onChange: (testo: string) => void;
  /** chiamata quando si sceglie una voce esistente */
  onPick: (o: ComboOption) => void;
  opzioni: readonly ComboOption[];
  intestazione?: string;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
}

/** Combo box con menu a tendina personalizzato (cap. 5.4), non un datalist. */
export const ComboBox = forwardRef<HTMLInputElement, Props>(function ComboBox(
  { label, value, onChange, onPick, opzioni, intestazione, placeholder, disabled, name },
  ref,
) {
  const id = useId();
  const listId = `${id}-list`;
  const [aperto, setAperto] = useState(false);
  const [attivo, setAttivo] = useState(-1);
  const [filtro, setFiltro] = useState<string | null>(null);

  // All'apertura si mostrano tutti i valori; il filtro si applica solo mentre si scrive.
  const visibili = useMemo(() => filtraOpzioni(opzioni, filtro ?? ''), [opzioni, filtro]);
  const esatto = opzioni.some((o) => o.label.trim().toLowerCase() === value.trim().toLowerCase());

  function scegli(o: ComboOption) {
    onChange(o.label);
    onPick(o);
    setAperto(false);
    setFiltro(null);
    setAttivo(-1);
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAperto(true);
      setAttivo((a) => Math.min(visibili.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setAttivo((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      if (aperto && attivo >= 0 && visibili[attivo]) {
        e.preventDefault();
        scegli(visibili[attivo]);
      } else if (aperto) {
        e.preventDefault();
        setAperto(false);
      }
    } else if (e.key === 'Escape') {
      if (aperto) {
        e.preventDefault();
        e.stopPropagation();
        setAperto(false);
      }
    }
  }

  return (
    <div className="field combo">
      <label htmlFor={id}>{label}</label>
      <input
        ref={ref}
        id={id}
        name={name}
        className="input"
        role="combobox"
        aria-expanded={aperto}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={aperto && attivo >= 0 ? `${id}-o${attivo}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        onFocus={() => {
          setFiltro(null);
          setAperto(true);
        }}
        onClick={() => setAperto(true)}
        onBlur={() => window.setTimeout(() => setAperto(false), 120)}
        onChange={(e) => {
          onChange(e.target.value);
          setFiltro(e.target.value);
          setAperto(true);
          setAttivo(-1);
        }}
        onKeyDown={onKey}
      />
      {aperto && (visibili.length > 0 || (value.trim() && !esatto)) && (
        <ul className="combo-list" id={listId} role="listbox" aria-label={label}>
          {intestazione && <li className="combo-head">{intestazione}</li>}
          {visibili.map((o, i) => (
            <li
              key={o.id}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={i === attivo}
              className="combo-opt"
              onMouseDown={(e) => {
                e.preventDefault();
                scegli(o);
              }}
              onMouseEnter={() => setAttivo(i)}
            >
              <span>{o.label}</span>
              {o.n !== undefined && <span className="n">{o.n}</span>}
            </li>
          ))}
          {value.trim() && !esatto && (
            <li className="combo-head combo-new">Nuovo: «{value.trim()}» verrà creato al salvataggio</li>
          )}
        </ul>
      )}
    </div>
  );
});
