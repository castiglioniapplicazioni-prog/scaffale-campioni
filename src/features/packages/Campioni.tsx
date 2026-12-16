import { useMemo, useState } from 'react';
import { Button } from '../../components/Button';
import { NumberInput } from '../../components/Field';
import { etichettaCampione, norm, righeCampione } from '../../lib/format';
import type { Contenuto } from '../../lib/types';
import { useApp } from '../data/contesto';
import { ArticoloFields, articoloVuoto, type ArticoloScelto } from '../lookups/ArticoloFields';
import { chiaveArticolo } from '../shelves/model';

export interface RigaCampione extends ArticoloScelto {
  key: string;
  quantita: string;
}

let seq = 0;
export const nuovaRiga = (a?: Partial<ArticoloScelto>, quantita = 1): RigaCampione => ({
  ...articoloVuoto(),
  ...a,
  key: `r${++seq}`,
  quantita: String(quantita),
});

export function righeDaContenuto(c: readonly Contenuto[]): RigaCampione[] {
  return c.map((x) =>
    nuovaRiga(
      {
        specie_id: x.specie_id,
        scelta_id: x.scelta_id,
        finitura1_id: x.finitura1_id ?? '',
        finitura2_id: x.finitura2_id ?? '',
        finitura3_id: x.finitura3_id ?? '',
        finitura4_id: x.finitura4_id ?? '',
      },
      x.quantita,
    ),
  );
}

export function righeValide(r: readonly RigaCampione[]): boolean {
  return r.every((x) => x.specie_id && x.scelta_id && Number(x.quantita) >= 1);
}

export function contenutoPerRpc(r: readonly RigaCampione[]) {
  const n = (v: string) => v || null;
  return r.map((x) => ({
    specie_id: x.specie_id,
    scelta_id: x.scelta_id,
    finitura1_id: n(x.finitura1_id),
    finitura2_id: n(x.finitura2_id),
    finitura3_id: n(x.finitura3_id),
    finitura4_id: n(x.finitura4_id),
    quantita: Math.max(1, Math.round(Number(x.quantita) || 1)),
  }));
}

/** Schede modificabili dei campioni nel pacchetto. */
export function CampioniEditor({
  righe,
  onChange,
}: {
  righe: RigaCampione[];
  onChange: (r: RigaCampione[]) => void;
}) {
  const [magazzino, setMagazzino] = useState(false);
  const aggiorna = (k: string, v: Partial<RigaCampione>) =>
    onChange(righe.map((r) => (r.key === k ? { ...r, ...v } : r)));

  return (
    <div className="stack" style={{ gap: 10 }}>
      <h3>Campioni nel pacchetto</h3>
      {righe.map((r, i) => (
        <div key={r.key} className="sample" data-testid="scheda-campione">
          <div className="sample-head">
            <span>Campione {i + 1}</span>
            <Button piccolo onClick={() => onChange(righe.filter((x) => x.key !== r.key))}>
              Rimuovi
            </Button>
          </div>
          <ArticoloFields valore={r} onChange={(a) => aggiorna(r.key, a)} />
          <NumberInput
            label="Quantità"
            step={1}
            min={1}
            value={r.quantita}
            onValue={(v) => aggiorna(r.key, { quantita: v })}
          />
        </div>
      ))}
      <div className="row">
        <Button onClick={() => onChange([...righe, nuovaRiga()])}>+ Aggiungi campione</Button>
        <Button onClick={() => setMagazzino((m) => !m)} aria-expanded={magazzino}>
          Prendi dal magazzino campioni
        </Button>
      </div>
      {magazzino && (
        <PrendiDalMagazzino
          onPrendi={(a) => {
            const k = chiaveArticolo(a);
            const esiste = righe.find((r) => chiaveArticolo(r) === k);
            if (esiste) aggiorna(esiste.key, { quantita: String((Number(esiste.quantita) || 0) + 1) });
            else onChange([...righe, nuovaRiga(a, 1)]);
          }}
        />
      )}
    </div>
  );
}

/** Elenco degli articoli in giacenza; un clic li aggiunge al pacchetto. Il magazzino non viene modificato. */
function PrendiDalMagazzino({ onPrendi }: { onPrendi: (a: ArticoloScelto) => void }) {
  const { giacenzeAttive } = useApp();
  const [q, setQ] = useState('');
  const articoli = useMemo(() => {
    const m = new Map<
      string,
      {
        a: ArticoloScelto;
        testo: string;
        pezzi: number;
        ripiani: Set<string>;
        nomi: Parameters<typeof etichettaCampione>[0];
      }
    >();
    for (const g of giacenzeAttive) {
      if (g.tipo !== 'giacenza') continue;
      const v = m.get(g.articolo_id) ?? {
        a: {
          specie_id: g.specie_id,
          scelta_id: g.scelta_id,
          finitura1_id: g.finitura1_id ?? '',
          finitura2_id: g.finitura2_id ?? '',
          finitura3_id: g.finitura3_id ?? '',
          finitura4_id: g.finitura4_id ?? '',
        },
        testo: norm(etichettaCampione(g)),
        pezzi: 0,
        ripiani: new Set<string>(),
        nomi: g,
      };
      v.pezzi += g.pezzi;
      if (g.ripiano_codice) v.ripiani.add(g.ripiano_codice);
      m.set(g.articolo_id, v);
    }
    return [...m.entries()].sort((a, b) => a[1].testo.localeCompare(b[1].testo));
  }, [giacenzeAttive]);
  const filtrati = articoli.filter(([, v]) => !q.trim() || v.testo.includes(norm(q)));

  return (
    <div className="box stack" style={{ gap: 8 }} data-testid="prendi-magazzino">
      <input
        className="input"
        aria-label="Cerca nel magazzino per specie, scelta o finitura"
        placeholder="Cerca per specie, scelta o finitura"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {filtrati.length === 0 && <p className="muted small">Nessun articolo in magazzino.</p>}
      <ul className="results">
        {filtrati.map(([id, v]) => (
          <li key={id}>
            <button type="button" onClick={() => onPrendi(v.a)}>
              <span style={{ flex: 1 }}>{etichettaCampione(v.nomi)}</span>
              <span className="muted small">
                {v.pezzi} pz · {[...v.ripiani].sort().join(', ')}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Schede di sola lettura (cap. 5.4). */
export function CampioniLettura({ contenuto }: { contenuto: readonly Contenuto[] }) {
  if (!contenuto.length) return <p className="muted small">Nessun campione nel pacchetto.</p>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {contenuto.map((c, i) => (
        <div key={c.articolo_id} className="sample" data-testid="campione-lettura">
          <div className="sample-head">
            <span>Campione {i + 1}</span>
            <span>{c.quantita} pz</span>
          </div>
          <dl>
            {righeCampione(c).map((r) => (
              <div key={r.etichetta} style={{ display: 'contents' }}>
                <dt>{r.etichetta}:</dt>
                <dd>{r.valore}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}
