export type Sezione = 'controcampioni' | 'campioni';
export type Ruolo = 'admin' | 'ufficio' | 'magazzino' | 'lettura';
export type Stato = 'a_scaffale' | 'ritirato' | 'da_ordinare';

export interface Profilo {
  id: string;
  nome: string;
  telefono: string | null;
  ruolo: Ruolo;
  created_at: string;
}

export interface Ripiano {
  id: string;
  sezione: Sezione;
  numero: number;
  codice: string;
  nome: string;
  larghezza_cm: number;
  profondita_cm: number;
  created_at: string;
}

interface ElementoBase {
  id: string;
  codice: string;
  ripiano_id: string | null;
  ripiano_codice: string | null;
  x_cm: number | null;
  y_cm: number | null;
  larghezza_cm: number;
  profondita_cm: number;
  note: string;
  stato: Stato;
  ritirato_at: string | null;
  created_at: string;
  created_by: string | null;
  updated_at: string | null;
  testo_ricerca: string;
}

export interface Pacchetto extends ElementoBase {
  /** Quando è stato prelevato dallo scaffale (solo per lo stato "da_ordinare"; null se mai posizionato) */
  prelevato_at: string | null;
  cliente_id: string | null;
  cantiere_id: string | null;
  quotazione_id: string | null;
  cliente: string | null;
  cantiere: string | null;
  quotazione: string | null;
  cliente_created_at: string | null;
  cantiere_created_at: string | null;
  quotazione_created_at: string | null;
}

export interface ArticoloIds {
  specie_id: string;
  scelta_id: string;
  finitura1_id: string | null;
  finitura2_id: string | null;
  finitura3_id: string | null;
  finitura4_id: string | null;
}

export interface ArticoloNomi {
  specie: string;
  scelta: string;
  finitura1: string | null;
  finitura2: string | null;
  finitura3: string | null;
  finitura4: string | null;
}

export interface Giacenza extends ElementoBase, ArticoloIds, ArticoloNomi {
  articolo_id: string;
  pezzi: number;
  specie_created_at: string;
}

export interface Contenuto extends ArticoloIds, ArticoloNomi {
  pacchetto_id: string;
  articolo_id: string;
  quantita: number;
}

export interface Voce {
  id: string;
  nome: string;
  attivo: boolean;
  created_at: string;
  livello?: number;
}

export interface Cliente {
  id: string;
  nome: string;
  n_pacchetti: number;
  created_at: string;
}
export interface Cantiere extends Cliente {
  cliente_id: string | null;
}
export interface Quotazione {
  id: string;
  numero: string;
  cliente_id: string | null;
  cantiere_id: string | null;
  n_pacchetti: number;
  created_at: string;
}

export interface Modifica {
  id: number;
  tabella: string;
  record_id: string;
  azione: 'INSERT' | 'UPDATE' | 'DELETE';
  prima: Record<string, unknown> | null;
  dopo: Record<string, unknown> | null;
  utente: string | null;
  quando: string;
}

export type Elemento = ({ tipo: 'pacchetto' } & Pacchetto) | ({ tipo: 'giacenza' } & Giacenza);
