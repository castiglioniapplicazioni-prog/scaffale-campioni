import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Select, TextInput } from '../../components/Field';
import { useToast } from '../../components/Toast';
import { cellulare, cellulareLeggibile } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Profilo, Ruolo } from '../../lib/types';
import { chiavi, useProfili } from '../data/api';
import { useApp } from '../data/contesto';
import { NOMI_RUOLO } from './permessi';

const OPZIONI_RUOLO = (Object.keys(NOMI_RUOLO) as Ruolo[]).map((r) => ({ value: r, label: NOMI_RUOLO[r] }));

/** Chiama la Edge Function "gestione-utenti" (solo admin). Restituisce il messaggio d'errore o null. */
async function gestioneUtenti(corpo: Record<string, unknown>): Promise<string | null> {
  const { error } = await supabase.functions.invoke('gestione-utenti', { body: corpo });
  if (!error) return null;
  const ctx = (error as { context?: Response }).context;
  try {
    const j = (await ctx?.json()) as { errore?: string } | undefined;
    if (j?.errore) return j.errore;
  } catch {
    /* risposta non JSON */
  }
  return 'Operazione non riuscita: riprova';
}

export function Utenti() {
  const profili = useProfili(true);
  const { profilo } = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const [tel, setTel] = useState('');
  const [nome, setNome] = useState('');
  const [ruolo, setRuolo] = useState<Ruolo>('lettura');
  const [pw, setPw] = useState('');
  const [invio, setInvio] = useState(false);
  const [pwDi, setPwDi] = useState<string | null>(null);
  const [nuovaPw, setNuovaPw] = useState('');

  async function crea(e: FormEvent) {
    e.preventDefault();
    const t = cellulare(tel);
    if (!/^[0-9]{6,15}$/.test(t)) return toast.mostra('Numero di cellulare non valido');
    if (!nome.trim()) return toast.mostra('Il nome è obbligatorio');
    if (pw.length < 10) return toast.mostra('La password deve avere almeno 10 caratteri');
    setInvio(true);
    const err = await gestioneUtenti({ azione: 'crea', telefono: t, nome: nome.trim(), ruolo, password: pw });
    setInvio(false);
    if (err) return toast.mostra(err);
    toast.mostra(`Utente creato: ${nome.trim()}`);
    setTel('');
    setNome('');
    setPw('');
    setRuolo('lettura');
    qc.invalidateQueries({ queryKey: chiavi.profili });
  }

  async function cambiaRuolo(p: Profilo, r: Ruolo) {
    const { error } = await supabase.from('profili').update({ ruolo: r }).eq('id', p.id);
    if (error) return toast.errore(error);
    toast.mostra(`${p.nome}: ${NOMI_RUOLO[r]}`);
    qc.invalidateQueries({ queryKey: chiavi.profili });
  }

  async function cambiaPassword(p: Profilo) {
    if (nuovaPw.length < 10) return toast.mostra('La password deve avere almeno 10 caratteri');
    const err = await gestioneUtenti({ azione: 'password', id: p.id, password: nuovaPw });
    if (err) return toast.mostra(err);
    toast.mostra(`Password di ${p.nome} cambiata`);
    setPwDi(null);
    setNuovaPw('');
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <form className="stack" style={{ gap: 10 }} onSubmit={(e) => void crea(e)}>
        <h3>Nuovo utente</h3>
        <TextInput
          label="Cellulare*"
          inputMode="tel"
          autoComplete="off"
          value={tel}
          onChange={(e) => setTel(e.target.value)}
        />
        <TextInput label="Nome*" autoComplete="off" value={nome} onChange={(e) => setNome(e.target.value)} />
        <Select label="Ruolo*" opzioni={OPZIONI_RUOLO} value={ruolo} onValue={(v) => setRuolo(v as Ruolo)} />
        <TextInput
          label="Password iniziale* (almeno 10 caratteri)"
          type="text"
          autoComplete="new-password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
        <p className="muted small" style={{ margin: 0 }}>
          Comunica la password di persona: l’utente entra con il cellulare e questa password.
        </p>
        <div>
          <Button variante="primary" type="submit" disabled={invio}>
            {invio ? 'Creazione…' : 'Crea utente'}
          </Button>
        </div>
      </form>

      <section className="stack" style={{ gap: 8 }}>
        <h3>Utenti</h3>
        <ul className="results">
          {(profili.data ?? []).map((p) => (
            <li key={p.id} className="stack" style={{ gap: 8 }}>
              <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span>
                  <strong>{p.nome}</strong>
                  {p.telefono && <span className="muted small"> · {cellulareLeggibile(p.telefono)}</span>}
                </span>
                <span className="row" style={{ gap: 8 }}>
                  <select
                    className="select"
                    style={{ width: 'auto' }}
                    aria-label={`Ruolo di ${p.nome}`}
                    value={p.ruolo}
                    disabled={p.id === profilo.id}
                    onChange={(e) => void cambiaRuolo(p, e.target.value as Ruolo)}
                  >
                    {OPZIONI_RUOLO.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <Button piccolo onClick={() => (setPwDi(pwDi === p.id ? null : p.id), setNuovaPw(''))}>
                    Password
                  </Button>
                </span>
              </div>
              {pwDi === p.id && (
                <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
                  <div style={{ flex: 1 }}>
                    <TextInput
                      label={`Nuova password per ${p.nome}`}
                      type="text"
                      autoComplete="new-password"
                      value={nuovaPw}
                      onChange={(e) => setNuovaPw(e.target.value)}
                    />
                  </div>
                  <Button variante="primary" onClick={() => void cambiaPassword(p)}>
                    Salva
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
