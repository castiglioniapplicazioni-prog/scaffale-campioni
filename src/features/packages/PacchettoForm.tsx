import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Field, NumberInput, Select } from '../../components/Field';
import { useToast } from '../../components/Toast';
import { data, misure } from '../../lib/format';
import type { NewItem } from '../../lib/geometry';
import type { Pacchetto } from '../../lib/types';
import { rpc } from '../data/api';
import { useApp } from '../data/contesto';
import { AzioniElemento } from '../shelves/AzioniElemento';
import { doveSta } from '../shelves/model';
import { BoxSuggerimento, useSuggerimento } from '../shelves/Suggerimento';
import {
  CampioniEditor,
  CampioniLettura,
  contenutoPerRpc,
  righeDaContenuto,
  righeValide,
  type RigaCampione,
} from './Campioni';
import { Riferimenti, rifCompilato, rifPerRpc, type Rif } from './Riferimenti';

const num = (s: string) => Number(String(s).replace(',', '.'));
const misuraValida = (s: string) => s.trim() !== '' && num(s) > 0;

/** Modulo "Nuovo pacchetto" (cap. 5.4). */
export function NuovoPacchetto() {
  const { ripiani, permessi, aggiorna, apriDettaglio } = useApp();
  const toast = useToast();
  const [w, setW] = useState('');
  const [d, setD] = useState('');
  const [rif, setRif] = useState<Rif>({
    cliente: '',
    cantiere: '',
    cantiere_id: '',
    quotazione: '',
    quotazione_id: '',
  });
  const [note, setNote] = useState('');
  const [righe, setRighe] = useState<RigaCampione[]>([]);
  const [ripiano, setRipiano] = useState('');
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);

  const item: NewItem | null = useMemo(
    () =>
      misuraValida(w) && misuraValida(d)
        ? { w: num(w), d: num(d), related: { cliente: rif.cliente, cantiere: rif.cantiere } }
        : null,
    [w, d, rif.cliente, rif.cantiere],
  );
  const s = useSuggerimento(item, ripiano || null);

  // Con "posiziona" il pacchetto va subito sullo scaffale; altrimenti finisce in "Campioni da ordinare"
  async function salva(e: FormEvent, posiziona = true) {
    e.preventDefault();
    setErrore('');
    if (!item) return setErrore('Indica larghezza e profondità');
    if (!rifCompilato(rif)) return setErrore('Serve almeno uno tra cliente, cantiere e quotazione');
    if (!righeValide(righe)) return setErrore('Ogni campione deve avere specie legnosa, scelta e quantità');
    if (posiziona && !s) return setErrore('Non c’è una posizione libera');
    setAttesa(true);
    try {
      const posizione =
        posiziona && s
          ? { larghezza_cm: s.w, profondita_cm: s.d, ripiano_id: s.shelf.id, x_cm: s.x, y_cm: s.y }
          : { larghezza_cm: item.w, profondita_cm: item.d };
      const riga = await rpc<Pacchetto>('salva_pacchetto', {
        p_id: null,
        p: {
          ...rifPerRpc(rif),
          ...posizione,
          note,
          contenuto: contenutoPerRpc(righe),
        },
      });
      await aggiorna();
      toast.mostra(
        posiziona
          ? `Pacchetto ${riga.codice} salvato`
          : `Pacchetto ${riga.codice} salvato in Campioni da ordinare`,
      );
      apriDettaglio(riga.id, { lampeggia: true });
    } catch (err) {
      toast.errore(err);
    } finally {
      setAttesa(false);
    }
  }

  if (!permessi.scriviPacchetti) return <p className="muted">Non hai i permessi per creare pacchetti.</p>;

  return (
    <form className="stack" onSubmit={salva} noValidate>
      <div className="grid2">
        <NumberInput label="Larghezza (cm)*" min={0.5} value={w} onValue={setW} required />
        <NumberInput label="Profondità (cm)*" min={0.5} value={d} onValue={setD} required />
      </div>
      <Riferimenti valore={rif} onChange={setRif} />
      <Field label="Note">
        {(id) => (
          <textarea id={id} className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        )}
      </Field>
      <CampioniEditor righe={righe} onChange={setRighe} />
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
        notaVicino="Vicino agli altri pacchetti dello stesso cliente o cantiere"
      />
      {errore && (
        <div className="notice errore" role="alert">
          {errore}
        </div>
      )}
      <Button type="submit" variante="primary" disabled={attesa || !s}>
        Salva nella posizione consigliata
      </Button>
      <Button disabled={attesa} onClick={(e) => void salva(e, false)}>
        Salva senza posizionare (da ordinare)
      </Button>
    </form>
  );
}

/** Dettaglio di un pacchetto. Lo stato del modulo è locale: gli aggiornamenti dei colleghi non lo toccano. */
export function DettaglioPacchetto({ el }: { el: Pacchetto & { tipo: 'pacchetto' } }) {
  const { permessi, contenuto, aggiorna } = useApp();
  const toast = useToast();
  const puo = permessi.scriviPacchetti;
  const [w, setW] = useState(String(el.larghezza_cm));
  const [d, setD] = useState(String(el.profondita_cm));
  const [rif, setRif] = useState<Rif>({
    cliente: el.cliente ?? '',
    cantiere: el.cantiere ?? '',
    cantiere_id: el.cantiere_id ?? '',
    quotazione: el.quotazione ?? '',
    quotazione_id: el.quotazione_id ?? '',
  });
  const [note, setNote] = useState(el.note);
  const [righe, setRighe] = useState<RigaCampione[] | null>(null);
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState('');
  const mieiCampioni = contenuto.get(el.id) ?? [];

  async function salva(e: FormEvent) {
    e.preventDefault();
    setErrore('');
    if (!misuraValida(w) || !misuraValida(d)) return setErrore('Indica larghezza e profondità');
    if (!rifCompilato(rif)) return setErrore('Serve almeno uno tra cliente, cantiere e quotazione');
    if (righe && !righeValide(righe))
      return setErrore('Ogni campione deve avere specie legnosa, scelta e quantità');
    setAttesa(true);
    try {
      await rpc('salva_pacchetto', {
        p_id: el.id,
        p: {
          ...rifPerRpc(rif),
          larghezza_cm: num(w),
          profondita_cm: num(d),
          note,
          ...(righe ? { contenuto: contenutoPerRpc(righe) } : {}),
        },
      });
      await aggiorna();
      setRighe(null);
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
        <dt>{el.stato === 'a_scaffale' ? 'Posizione' : 'Stato'}</dt>
        <dd>{doveSta(el)}</dd>
        <dt>Misure</dt>
        <dd>{misure(el.larghezza_cm, el.profondita_cm)}</dd>
        <dt>Inserito il</dt>
        <dd>{data(el.created_at)}</dd>
      </dl>
      <AzioniElemento el={el} />
      <hr className="sep" />
      <form className="stack" onSubmit={salva} noValidate>
        <div className="grid2">
          <NumberInput label="Larghezza (cm)*" min={0.5} value={w} onValue={setW} disabled={!puo} />
          <NumberInput label="Profondità (cm)*" min={0.5} value={d} onValue={setD} disabled={!puo} />
        </div>
        <Riferimenti valore={rif} onChange={setRif} disabled={!puo} />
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
        {righe ? (
          <CampioniEditor righe={righe} onChange={setRighe} />
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            <h3>Campioni nel pacchetto</h3>
            <CampioniLettura contenuto={mieiCampioni} />
            {puo && (
              <div>
                <Button piccolo onClick={() => setRighe(righeDaContenuto(mieiCampioni))}>
                  Modifica campioni
                </Button>
              </div>
            )}
          </div>
        )}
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
