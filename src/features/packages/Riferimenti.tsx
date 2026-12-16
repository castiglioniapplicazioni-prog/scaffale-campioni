import { useMemo, useRef } from 'react';
import { ComboBox, type ComboOption } from '../../components/ComboBox';
import { norm } from '../../lib/format';
import { useApp } from '../data/contesto';

export interface Rif {
  cliente: string;
  cantiere: string;
  cantiere_id: string;
  quotazione: string;
  quotazione_id: string;
}

/** Cliente, cantiere e quotazione con i combo box collegati (cap. 5.4). */
export function Riferimenti({
  valore,
  onChange,
  disabled,
}: {
  valore: Rif;
  onChange: (r: Rif) => void;
  disabled?: boolean;
}) {
  const { clienti, cantieri, quotazioni } = useApp();
  const cantiereRef = useRef<HTMLInputElement>(null);
  const quotRef = useRef<HTMLInputElement>(null);

  const clienteScelto = useMemo(
    () => clienti.find((c) => norm(c.nome) === norm(valore.cliente)) ?? null,
    [clienti, valore.cliente],
  );
  const cantiereScelto = useMemo(() => {
    if (valore.cantiere_id) return cantieri.find((c) => c.id === valore.cantiere_id) ?? null;
    const n = norm(valore.cantiere);
    if (!n) return null;
    return (
      cantieri.find(
        (c) => norm(c.nome) === n && (clienteScelto ? c.cliente_id === clienteScelto.id : true),
      ) ?? null
    );
  }, [cantieri, valore.cantiere, valore.cantiere_id, clienteScelto]);

  const optClienti: ComboOption[] = clienti.map((c) => ({ id: c.id, label: c.nome, n: c.n_pacchetti }));
  const optCantieri: ComboOption[] = cantieri
    .filter((c) => (clienteScelto ? c.cliente_id === clienteScelto.id : true))
    .map((c) => ({ id: c.id, label: c.nome, n: c.n_pacchetti }));
  const optQuot: ComboOption[] = quotazioni
    .filter(
      (q) =>
        (!clienteScelto || q.cliente_id === clienteScelto.id) &&
        (!cantiereScelto || q.cantiere_id === cantiereScelto.id),
    )
    .map((q) => ({ id: q.id, label: q.numero, n: q.n_pacchetti }));

  return (
    <>
      <ComboBox
        label="Cliente"
        name="cliente"
        disabled={disabled}
        value={valore.cliente}
        opzioni={optClienti}
        onChange={(t) => onChange({ ...valore, cliente: t, cantiere_id: '' })}
        onPick={() => window.setTimeout(() => cantiereRef.current?.focus(), 0)}
      />
      <ComboBox
        ref={cantiereRef}
        label="Cantiere"
        name="cantiere"
        disabled={disabled}
        value={valore.cantiere}
        opzioni={optCantieri}
        intestazione={clienteScelto ? `Di ${clienteScelto.nome}` : undefined}
        onChange={(t) => onChange({ ...valore, cantiere: t, cantiere_id: '' })}
        onPick={(o) => {
          const ca = cantieri.find((c) => c.id === o.id);
          let cliente = valore.cliente;
          if (!norm(cliente) && ca) {
            // se il cantiere appartiene a un solo cliente, il cliente si compila da solo
            const proprietari = new Set(
              cantieri.filter((c) => norm(c.nome) === norm(ca.nome)).map((c) => c.cliente_id ?? ''),
            );
            if (proprietari.size === 1 && ca.cliente_id) {
              cliente = clienti.find((c) => c.id === ca.cliente_id)?.nome ?? '';
            }
          }
          onChange({ ...valore, cliente, cantiere: o.label, cantiere_id: o.id });
          window.setTimeout(() => quotRef.current?.focus(), 0);
        }}
      />
      <ComboBox
        ref={quotRef}
        label="Quotazione"
        name="quotazione"
        disabled={disabled}
        value={valore.quotazione}
        opzioni={optQuot}
        onChange={(t) => onChange({ ...valore, quotazione: t, quotazione_id: '' })}
        onPick={(o) => onChange({ ...valore, quotazione: o.label, quotazione_id: o.id })}
      />
    </>
  );
}

export function rifPerRpc(r: Rif) {
  return {
    cliente: r.cliente.trim(),
    cantiere: r.cantiere.trim(),
    cantiere_id: r.cantiere_id || null,
    quotazione: r.quotazione.trim(),
    quotazione_id: r.quotazione_id || null,
  };
}

export const rifCompilato = (r: Rif) => !!(r.cliente.trim() || r.cantiere.trim() || r.quotazione.trim());
