import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Field, NumberInput, Select } from '../../components/Field';
import { useToast } from '../../components/Toast';
import { data, etichettaCampione, finiture, misureMm, posizione } from '../../lib/format';
import type { NewItem } from '../../lib/geometry';
import type { Elemento, Giacenza } from '../../lib/types';
import { rpc } from '../data/api';
import { useApp } from '../data/contesto';
import {
  ArticoloFields,
  articoloPerRpc,
  articoloVuoto,
  type ArticoloScelto,
} from '../lookups/ArticoloFields';
import { AzioniElemento } from '../shelves/AzioniElemento';
import { chiaveArticolo } from '../shelves/model';
import { BoxSuggerimento, useSuggerimento } from '../shelves/Suggerimento';

const num = (s: string) => Number(String(s).replace(',', '.'));
// Nella sezione Campioni le misure si inseriscono in mm (arrotondate al mm); nel database restano in cm
const daMm = (s: string) => Math.round(num(s)) / 10;
const inMm = (cmVal: number) => String(Math.round(cmVal * 10));
const misuraValida = (s: string) => s.trim() !== '' && daMm(s) > 0;
const completo = (a: ArticoloScelto) => !!(a.specie_id && a.scelta_id);

/** Giacenze a scaffale dello stesso articolo (stessa specie, scelta e finiture 1–4). */
function useDoppioni(a: ArticoloScelto, escludi?: string): Giacenza[] {
  const { giacenzeAttive } = useApp();
  return useMemo(() => {
    if (!completo(a)) return [];
    const k = chiaveArticolo(articoloPerRpc(a) as never);
    return giacenzeAttive.filter(
      (g): g is Elemento & Giacenza => g.tipo === 'giacenza' && g.id !== escludi && chiaveArticolo(g) === k,
    );
  }, [a, giacenzeAttive, escludi]);
}

function AvvisoDoppione({
  doppioni,
  onAggiungi,
}: {
  doppioni: Giacenza[];
  onAggiungi?: (g: Giacenza) => void;
}) {
  const { mostraRipiano, lampeggia } = useApp();
  if (!doppioni.length) return null;
  return (
    <div className="notice doppione stack" style={{ gap: 8 }} role="alert" data-testid="avviso-doppione">
      <b>Questo campione è già in magazzino</b>
      {doppioni.map((g) => (
        <div key={g.id} className="row" style={{ justifyContent: 'space-between' }}>
          <span>
            {g.ripiano_codice} · {g.pezzi} pz · {g.codice}
          </span>
          <span className="row">
            <Button
              piccolo
              onClick={() => {
                if (g.ripiano_id) mostraRipiano(g.ripiano_id);
                lampeggia(g.id);
              }}
            >
              Mostra
            </Button>
            {onAggiungi && (
              <Button piccolo variante="primary" onClick={() => onAggiungi(g)}>
                Aggiungi i pezzi qui
              </Button>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Modulo "Nuovi campioni" (cap. 5.5). */
export function NuovaGiacenza() {
  const { ripiani, permessi, aggiorna, apriDettaglio, chiudiPannello } = useApp();
  const toast = useToast();
  const [art, setArt] = useState<ArticoloScelto>(articoloVuoto);
  const [pezzi, setPezzi] = useState('');
  const [w, setW] = useState('');
  const [d, setD] = useState('');
  const [note, setNote] = useState('');
  const [ripiano, setRipiano] = useState('');
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);
  const doppioni = useDoppioni(art);

  const item: NewItem | null = useMemo(
    () =>
      misuraValida(w) && misuraValida(d)
        ? {
            w: daMm(w),
            d: daMm(d),
            related: { articolo: completo(art) ? chiaveArticolo(art) : '', specie: art.specie_id },
          }
        : null,
    [w, d, art],
  );
  const s = useSuggerimento(item, ripiano || null);
  const pezziOk = Number(pezzi) >= 1 && Number.isInteger(Number(pezzi));

  async function salva(e: FormEvent) {
    e.preventDefault();
    setErrore('');
    if (!completo(art)) return setErrore('Scegli specie legnosa e scelta');
    if (!pezziOk) return setErrore('Il numero di pezzi deve essere almeno 1');
    if (!item) return setErrore('Indica larghezza e profondità');
    if (!s) return setErrore('Non c’è una posizione libera');
    setAttesa(true);
    try {
      const riga = await rpc<Giacenza>('salva_giacenza', {
        p_id: null,
        p: {
          ...articoloPerRpc(art),
          pezzi: Number(pezzi),
          larghezza_cm: s.w,
          profondita_cm: s.d,
          ripiano_id: s.shelf.id,
          x_cm: s.x,
          y_cm: s.y,
          note,
        },
      });
      await aggiorna();
      toast.mostra(`Giacenza ${riga.codice} salvata`);
      apriDettaglio(riga.id, { lampeggia: true });
    } catch (err) {
      toast.errore(err);
    } finally {
      setAttesa(false);
    }
  }

  async function aggiungiQui(g: Giacenza) {
    if (!pezziOk) return setErrore('Indica il numero di pezzi da aggiungere');
    setAttesa(true);
    try {
      await rpc('aggiungi_pezzi', { p_id: g.id, p_pezzi: Number(pezzi) });
      await aggiorna();
      toast.mostra(`Aggiunti ${pezzi} pezzi a ${g.codice}`);
      chiudiPannello();
    } catch (err) {
      toast.errore(err);
    } finally {
      setAttesa(false);
    }
  }

  if (!permessi.scriviGiacenze) return <p className="muted">Non hai i permessi per aggiungere campioni.</p>;

  return (
    <form className="stack" onSubmit={salva} noValidate>
      <ArticoloFields valore={art} onChange={setArt} />
      <NumberInput label="N. di pezzi*" step={1} min={1} value={pezzi} onValue={setPezzi} required />
      <AvvisoDoppione doppioni={doppioni} onAggiungi={aggiungiQui} />
      <div className="grid2">
        <NumberInput label="Larghezza (mm)*" step={1} min={1} value={w} onValue={setW} required />
        <NumberInput label="Profondità (mm)*" step={1} min={1} value={d} onValue={setD} required />
      </div>
      <Field label="Note">
        {(id) => (
          <textarea id={id} className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        )}
      </Field>
      <Select
        label="Ripiano"
        value={ripiano}
        onValue={setRipiano}
        vuota="Consigliato automaticamente"
        opzioni={ripiani.map((r) => ({ value: r.id, label: r.codice + (r.nome ? ` · ${r.nome}` : '') }))}
      />
      <BoxSuggerimento
        item={item}
        s={s}
        notaVicino={
          doppioni.length ? 'Accanto alla giacenza uguale' : 'Vicino alle giacenze della stessa specie'
        }
      />
      {errore && (
        <div className="notice errore" role="alert">
          {errore}
        </div>
      )}
      <Button type="submit" variante="primary" disabled={attesa || !s}>
        Salva nella posizione consigliata
      </Button>
    </form>
  );
}

/** Dettaglio di una giacenza. */
export function DettaglioGiacenza({ el }: { el: Giacenza & { tipo: 'giacenza' } }) {
  const { permessi, aggiorna } = useApp();
  const toast = useToast();
  const puo = permessi.scriviGiacenze;
  const [art, setArt] = useState<ArticoloScelto>({
    specie_id: el.specie_id,
    scelta_id: el.scelta_id,
    finitura1_id: el.finitura1_id ?? '',
    finitura2_id: el.finitura2_id ?? '',
    finitura3_id: el.finitura3_id ?? '',
    finitura4_id: el.finitura4_id ?? '',
  });
  const [pezzi, setPezzi] = useState(String(el.pezzi));
  const [w, setW] = useState(inMm(el.larghezza_cm));
  const [d, setD] = useState(inMm(el.profondita_cm));
  const [note, setNote] = useState(el.note);
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);
  const doppioni = useDoppioni(art, el.id);

  async function salva(e: FormEvent) {
    e.preventDefault();
    setErrore('');
    if (!completo(art)) return setErrore('Scegli specie legnosa e scelta');
    if (!(Number(pezzi) >= 1)) return setErrore('Il numero di pezzi deve essere almeno 1');
    if (!misuraValida(w) || !misuraValida(d)) return setErrore('Indica larghezza e profondità');
    setAttesa(true);
    try {
      await rpc('salva_giacenza', {
        p_id: el.id,
        p: {
          ...articoloPerRpc(art),
          pezzi: Number(pezzi),
          larghezza_cm: daMm(w),
          profondita_cm: daMm(d),
          note,
        },
      });
      await aggiorna();
      toast.mostra('Modifiche salvate');
    } catch (err) {
      toast.errore(err);
    } finally {
      setAttesa(false);
    }
  }

  return (
    <div className="stack">
      <dl className="kv">
        <dt>Codice</dt>
        <dd>
          <b>{el.codice}</b>
        </dd>
        <dt>Campione</dt>
        <dd>{etichettaCampione({ specie: el.specie, scelta: el.scelta })}</dd>
        {finiture(el) && (
          <>
            <dt>Finitura</dt>
            <dd>{finiture(el)}</dd>
          </>
        )}
        {el.stato === 'a_scaffale' && el.ripiano_codice ? (
          <>
            <dt>Posizione</dt>
            <dd>{posizione(el.ripiano_codice, el.x_cm ?? 0, el.y_cm ?? 0)}</dd>
          </>
        ) : (
          <>
            <dt>Stato</dt>
            <dd>Tolto dal magazzino il {data(el.ritirato_at)}</dd>
          </>
        )}
        <dt>Misure</dt>
        <dd>{misureMm(el.larghezza_cm, el.profondita_cm)}</dd>
        <dt>Inserito il</dt>
        <dd>{data(el.created_at)}</dd>
      </dl>
      <AzioniElemento el={el} />
      <hr className="sep" />
      <form className="stack" onSubmit={salva} noValidate>
        <ArticoloFields valore={art} onChange={setArt} disabled={!puo} />
        <AvvisoDoppione doppioni={doppioni} />
        <NumberInput label="N. di pezzi*" step={1} min={1} value={pezzi} onValue={setPezzi} disabled={!puo} />
        <div className="grid2">
          <NumberInput label="Larghezza (mm)*" step={1} min={1} value={w} onValue={setW} disabled={!puo} />
          <NumberInput label="Profondità (mm)*" step={1} min={1} value={d} onValue={setD} disabled={!puo} />
        </div>
        <Field label="Note">
          {(id) => (
            <textarea
              id={id}
              className="input"
              value={note}
              disabled={!puo}
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </Field>
        {errore && (
          <div className="notice errore" role="alert">
            {errore}
          </div>
        )}
        {puo && (
          <Button type="submit" variante="primary" disabled={attesa}>
            Salva modifiche
          </Button>
        )}
      </form>
    </div>
  );
}
