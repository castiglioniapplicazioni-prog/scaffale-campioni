import { useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { wallSlide, type Rect } from '../../lib/geometry';
import type { Elemento, Ripiano } from '../../lib/types';
import { chiaveColore } from './model';

interface Props {
  ripiano: Ripiano;
  elementi: readonly Elemento[];
  colori: ReadonlyMap<string, string>;
  /** id degli elementi che corrispondono alla ricerca (null = nessuna ricerca) */
  trovati: ReadonlySet<string> | null;
  evidenzia: string | null;
  ghost: Rect | null;
  lampeggio: { id: string; n: number } | null;
  selezionato: string | null;
  puoSpostare: (e: Elemento) => boolean;
  onApri: (e: Elemento) => void;
  onSposta: (e: Elemento, r: Rect) => void;
  onTrascina: (attivo: boolean) => void;
  descrivi: (e: Elemento) => ReactNode;
}

interface Drag {
  id: string;
  pointerId: number;
  px: number;
  py: number;
  start: Rect;
  ultimo: Rect;
  scala: number;
  mosso: boolean;
}

const pct = (v: number, tot: number) => `${(v / tot) * 100}%`;

export function ShelfView(props: Props) {
  const { ripiano, elementi, colori, trovati, evidenzia, ghost, lampeggio, selezionato } = props;
  const W = ripiano.larghezza_cm;
  const D = ripiano.profondita_cm;
  const shelfRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const appenaTrascinato = useRef(false);
  const [pos, setPos] = useState<{ id: string; r: Rect } | null>(null);
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);

  const tacche = useMemo(() => {
    const t: number[] = [];
    for (let v = 0; v <= D + 0.01; v += 20) t.push(v);
    return t;
  }, [D]);

  function rect(e: Elemento): Rect {
    if (pos && pos.id === e.id) return pos.r;
    return { x: e.x_cm ?? 0, y: e.y_cm ?? 0, w: e.larghezza_cm, d: e.profondita_cm };
  }

  function down(ev: RPointerEvent<HTMLButtonElement>, e: Elemento) {
    if (ev.button !== 0 || !props.puoSpostare(e)) return;
    const box = shelfRef.current?.getBoundingClientRect();
    if (!box) return;
    const r = rect(e);
    drag.current = {
      id: e.id,
      pointerId: ev.pointerId,
      px: ev.clientX,
      py: ev.clientY,
      start: r,
      ultimo: r,
      scala: box.height / D,
      mosso: false,
    };
    ev.currentTarget.setPointerCapture(ev.pointerId);
  }

  function move(ev: RPointerEvent<HTMLButtonElement>, e: Elemento) {
    if (ev.pointerType === 'mouse' && !drag.current) setTip({ id: e.id, x: ev.clientX, y: ev.clientY });
    const d = drag.current;
    if (!d || d.id !== e.id || d.pointerId !== ev.pointerId) return;
    const dx = ev.clientX - d.px;
    const dy = ev.clientY - d.py;
    if (!d.mosso) {
      if (Math.hypot(dx, dy) < 5) return; // sotto i 5 px è un clic
      d.mosso = true;
      setTip(null);
      props.onTrascina(true);
    }
    const target = { x: d.start.x + dx / d.scala, y: d.start.y - dy / d.scala }; // il fronte è in basso
    const altri = elementi
      .filter((o) => o.id !== e.id)
      .map((o) => ({ x: o.x_cm ?? 0, y: o.y_cm ?? 0, w: o.larghezza_cm, d: o.profondita_cm }));
    d.ultimo = wallSlide(d.ultimo, target, altri, { W, D });
    setPos({ id: e.id, r: d.ultimo });
  }

  function up(ev: RPointerEvent<HTMLButtonElement>, e: Elemento) {
    const d = drag.current;
    if (!d || d.pointerId !== ev.pointerId) return;
    drag.current = null;
    if (d.mosso) {
      appenaTrascinato.current = true;
      window.setTimeout(() => (appenaTrascinato.current = false), 0);
      props.onTrascina(false);
      const r = d.ultimo;
      if (r.x !== d.start.x || r.y !== d.start.y) props.onSposta(e, r);
      setPos(null);
    }
  }

  function cancel() {
    if (drag.current?.mosso) props.onTrascina(false);
    drag.current = null;
    setPos(null);
  }

  const tipEl = tip ? elementi.find((e) => e.id === tip.id) : null;

  return (
    <div className="shelf-area">
      <div className="ruler" aria-hidden="true" style={{ height: 'var(--shelf-h)' }}>
        {tacche.map((t) => (
          <span key={t} style={{ bottom: pct(t, D) }}>
            {t}
          </span>
        ))}
      </div>
      <div className="shelf-col">
        <div
          ref={shelfRef}
          className="shelf"
          data-testid="ripiano"
          style={{ height: 'var(--shelf-h)', width: `calc(var(--shelf-h) * ${W / D})` }}
          role="group"
          aria-label={`Ripiano ${ripiano.codice}`}
        >
          <div className="shelf-grid" style={{ backgroundSize: `${pct(10, W)} ${pct(10, D)}` }} />
          {elementi.map((e) => {
            const r = rect(e);
            const k = chiaveColore(e);
            const attenuato =
              (trovati !== null && !trovati.has(e.id)) || (evidenzia !== null && evidenzia !== k);
            const cls = [
              'el',
              !props.puoSpostare(e) && 'sola-lettura',
              pos?.id === e.id && 'trascina',
              attenuato && 'attenuato',
              selezionato === e.id && 'selezionato',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={lampeggio?.id === e.id ? `${e.id}-${lampeggio.n}` : e.id}
                type="button"
                className={cls + (lampeggio?.id === e.id ? ' lampeggia' : '')}
                data-codice={e.codice}
                data-x={r.x}
                data-y={r.y}
                aria-label={`${e.codice}`}
                style={{
                  left: pct(r.x, W),
                  bottom: pct(r.y, D),
                  width: pct(r.w, W),
                  height: pct(r.d, D),
                  background: colori.get(k) ?? '#ddd',
                }}
                onPointerDown={(ev) => down(ev, e)}
                onPointerMove={(ev) => move(ev, e)}
                onPointerUp={(ev) => up(ev, e)}
                onPointerCancel={cancel}
                onPointerLeave={() => setTip(null)}
                onClick={() => {
                  if (appenaTrascinato.current) return;
                  setTip(null);
                  props.onApri(e);
                }}
              />
            );
          })}
          {ghost && (
            <div
              className="ghost"
              data-testid="suggerimento"
              style={{
                left: pct(ghost.x, W),
                bottom: pct(ghost.y, D),
                width: pct(ghost.w, W),
                height: pct(ghost.d, D),
              }}
            >
              qui
            </div>
          )}
        </div>
        <div className="front" style={{ width: `calc(var(--shelf-h) * ${W / D} )` }}>
          Fronte
        </div>
      </div>
      {tipEl && tip && (
        <div
          className="tooltip"
          role="tooltip"
          style={{
            left: Math.min(tip.x + 14, window.innerWidth - 310),
            top: Math.min(tip.y + 14, window.innerHeight - 160),
          }}
        >
          {props.descrivi(tipEl)}
        </div>
      )}
    </div>
  );
}
