import { Select, type Opzione } from '../../components/Field';
import type { Voce } from '../../lib/types';
import { useApp } from '../data/contesto';

export interface ArticoloScelto {
  specie_id: string;
  scelta_id: string;
  finitura1_id: string;
  finitura2_id: string;
  finitura3_id: string;
  finitura4_id: string;
}

export const articoloVuoto = (): ArticoloScelto => ({
  specie_id: '',
  scelta_id: '',
  finitura1_id: '',
  finitura2_id: '',
  finitura3_id: '',
  finitura4_id: '',
});

/** Voci attive (ordinate) più quella già scelta, anche se disattivata. */
export function opzioniVoci(voci: readonly Voce[], scelto: string, livello?: number): Opzione[] {
  return voci
    .filter((v) => (livello === undefined || v.livello === livello) && (v.attivo || v.id === scelto))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
    .map((v) => ({ value: v.id, label: v.attivo ? v.nome : `${v.nome} (disattivata)` }));
}

export function ArticoloFields({
  valore,
  onChange,
  disabled,
}: {
  valore: ArticoloScelto;
  onChange: (v: ArticoloScelto) => void;
  disabled?: boolean;
}) {
  const { specie, scelte, finiture } = useApp();
  const set = (k: keyof ArticoloScelto) => (v: string) => onChange({ ...valore, [k]: v });
  return (
    <>
      <Select
        label="Specie legnosa*"
        vuota="Scegli…"
        required
        disabled={disabled}
        opzioni={opzioniVoci(specie, valore.specie_id)}
        value={valore.specie_id}
        onValue={set('specie_id')}
      />
      <Select
        label="Scelta*"
        vuota="Scegli…"
        required
        disabled={disabled}
        opzioni={opzioniVoci(scelte, valore.scelta_id)}
        value={valore.scelta_id}
        onValue={set('scelta_id')}
      />
      <div className="grid2">
        {([1, 2, 3, 4] as const).map((n) => {
          const k = `finitura${n}_id` as const;
          return (
            <Select
              key={n}
              label={`Finitura ${n}`}
              vuota="—"
              disabled={disabled}
              opzioni={opzioniVoci(finiture, valore[k], n)}
              value={valore[k]}
              onValue={set(k)}
            />
          );
        })}
      </div>
    </>
  );
}

/** Nomi dell'articolo scelto, per anteprime e confronti. */
export function nomiArticolo(a: ArticoloScelto, specie: Voce[], scelte: Voce[], finiture: Voce[]) {
  const nome = (l: Voce[], id: string) => l.find((v) => v.id === id)?.nome ?? null;
  return {
    specie: nome(specie, a.specie_id) ?? '',
    scelta: nome(scelte, a.scelta_id) ?? '',
    finitura1: nome(finiture, a.finitura1_id),
    finitura2: nome(finiture, a.finitura2_id),
    finitura3: nome(finiture, a.finitura3_id),
    finitura4: nome(finiture, a.finitura4_id),
  };
}

export function articoloPerRpc(a: ArticoloScelto) {
  const n = (v: string) => v || null;
  return {
    specie_id: n(a.specie_id),
    scelta_id: n(a.scelta_id),
    finitura1_id: n(a.finitura1_id),
    finitura2_id: n(a.finitura2_id),
    finitura3_id: n(a.finitura3_id),
    finitura4_id: n(a.finitura4_id),
  };
}
