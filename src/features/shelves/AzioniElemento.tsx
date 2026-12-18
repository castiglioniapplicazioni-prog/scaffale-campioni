import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, ConfirmButton } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { rotate, suggest, suggestFailure, failureMessage } from '../../lib/geometry';
import { supabase } from '../../lib/supabase';
import type { Elemento } from '../../lib/types';
import { chiavi } from '../data/api';
import { useApp } from '../data/contesto';
import { toPlaced, toShelf } from './model';

/** Azioni sulla posizione e sullo stato di un elemento (dettaglio pacchetto o giacenza). */
export function AzioniElemento({ el }: { el: Elemento }) {
  const { permessi, ripiani, shelves, placed, sposta, chiudiPannello, apriDettaglio, aggiorna } = useApp();
  const toast = useToast();
  const qc = useQueryClient();
  const [altro, setAltro] = useState('');
  const [attesa, setAttesa] = useState(false);
  const pacchetto = el.tipo === 'pacchetto';
  const tabella = pacchetto ? 'pacchetti' : 'giacenze';
  const puoSpostare = pacchetto ? permessi.spostaPacchetti : permessi.scriviGiacenze;
  const puoScrivere = pacchetto ? permessi.scriviPacchetti : permessi.scriviGiacenze;
  const aScaffale = el.stato === 'a_scaffale' && el.ripiano_id;
  const item = { id: el.id, w: el.larghezza_cm, d: el.profondita_cm, related: toPlaced(el).related };

  async function esegui(f: () => Promise<void>) {
    setAttesa(true);
    try {
      await f();
    } catch (e) {
      toast.errore(e);
    } finally {
      setAttesa(false);
    }
  }

  function ruota() {
    const r = ripiani.find((x) => x.id === el.ripiano_id);
    if (!r) return;
    const nuovo = rotate(toPlaced(el), toShelf(r), placed);
    if (!nuovo) return toast.mostra('Ruotato non entra in questo ripiano');
    void esegui(async () => {
      if (await sposta(el, nuovo)) toast.mostra('Ruotato');
    });
  }

  function consigliata(soloRipiano?: string) {
    const s = suggest(item, shelves, placed, soloRipiano);
    if (!s) return toast.mostra(failureMessage(suggestFailure(item, shelves)));
    void esegui(async () => {
      if (await sposta(el, s, s.shelf.id)) {
        toast.mostra(`Spostato su ${ripiani.find((r) => r.id === s.shelf.id)?.codice ?? ''}`);
        apriDettaglio(el.id, { lampeggia: true });
      }
    });
  }

  function ritira() {
    void esegui(async () => {
      const { error } = await supabase
        .from(tabella)
        .update({ stato: 'ritirato', ripiano_id: null, x_cm: null, y_cm: null })
        .eq('id', el.id);
      if (error) throw error;
      await aggiorna();
      toast.mostra(pacchetto ? 'Pacchetto ritirato' : 'Tolto dal magazzino');
    });
  }

  // "Preleva": il pacchetto lascia lo scaffale e va in "Campioni da ordinare" finché non lo si rimette a posto
  function preleva() {
    void esegui(async () => {
      const { error } = await supabase
        .from('pacchetti')
        .update({ stato: 'da_ordinare', ripiano_id: null, x_cm: null, y_cm: null })
        .eq('id', el.id);
      if (error) throw error;
      await aggiorna();
      toast.mostra('Pacchetto prelevato: ora è in Campioni da ordinare');
    });
  }

  function rimetti() {
    const s = suggest(item, shelves, placed);
    if (!s) return toast.mostra(failureMessage(suggestFailure(item, shelves)));
    void esegui(async () => {
      const { error } = await supabase
        .from(tabella)
        .update({
          stato: 'a_scaffale',
          ripiano_id: s.shelf.id,
          x_cm: s.x,
          y_cm: s.y,
          larghezza_cm: s.w,
          profondita_cm: s.d,
        })
        .eq('id', el.id);
      if (error) throw error;
      await aggiorna();
      toast.mostra('Rimesso sullo scaffale');
      apriDettaglio(el.id, { lampeggia: true });
    });
  }

  function elimina() {
    void esegui(async () => {
      const { error } = await supabase.from(tabella).delete().eq('id', el.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: pacchetto ? chiavi.pacchetti : chiavi.giacenze });
      chiudiPannello();
      toast.mostra(`${el.codice} eliminato`);
    });
  }

  const altriRipiani = ripiani.filter((r) => r.id !== el.ripiano_id);

  return (
    <div className="stack" style={{ gap: 8 }}>
      {aScaffale && puoSpostare && (
        <>
          <div className="row">
            <Button disabled={attesa} onClick={ruota}>
              Ruota 90°
            </Button>
            <Button disabled={attesa} onClick={() => consigliata()}>
              Sposta in posizione consigliata
            </Button>
          </div>
          {altriRipiani.length > 0 && (
            <div className="row">
              <select
                className="select"
                aria-label="Sposta su un altro ripiano"
                style={{ flex: 1, width: 'auto', minWidth: 0 }}
                value={altro}
                onChange={(e) => setAltro(e.target.value)}
              >
                <option value="">Sposta su un altro ripiano…</option>
                {altriRipiani.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.codice}
                    {r.nome ? ` · ${r.nome}` : ''}
                  </option>
                ))}
              </select>
              <Button disabled={!altro || attesa} onClick={() => consigliata(altro)}>
                Sposta
              </Button>
            </div>
          )}
        </>
      )}
      {puoScrivere && (
        <div className="row">
          {!aScaffale && (
            <Button
              variante={el.stato === 'da_ordinare' ? 'primary' : undefined}
              disabled={attesa}
              onClick={rimetti}
            >
              {el.stato === 'da_ordinare' ? 'Metti sullo scaffale' : 'Rimetti sullo scaffale'}
            </Button>
          )}
          {aScaffale && pacchetto && (
            <Button disabled={attesa} onClick={preleva}>
              Preleva (da ordinare)
            </Button>
          )}
          {el.stato !== 'ritirato' && (
            <Button disabled={attesa} onClick={ritira}>
              {pacchetto ? 'Ritira (consegnato)' : 'Togli dal magazzino'}
            </Button>
          )}
          {permessi.elimina && (
            <ConfirmButton disabled={attesa} conferma="Conferma eliminazione" onConfirm={elimina}>
              Elimina
            </ConfirmButton>
          )}
        </div>
      )}
    </div>
  );
}
