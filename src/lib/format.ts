// Formattazione di campioni, misure, date e CSV.

export interface CampioneNomi {
  specie?: string | null;
  scelta?: string | null;
  finitura1?: string | null;
  finitura2?: string | null;
  finitura3?: string | null;
  finitura4?: string | null;
}

const pieno = (s: string | null | undefined): s is string => !!s && s.trim() !== '';

/** Finiture presenti unite con ", " senza buchi; stringa vuota se non ce ne sono. */
export function finiture(c: CampioneNomi): string {
  return [c.finitura1, c.finitura2, c.finitura3, c.finitura4]
    .filter(pieno)
    .map((s) => s.trim())
    .join(', ');
}

/** Righe della scheda di un campione (cap. 5.4). La riga "Finitura" manca se non ce ne sono. */
export function righeCampione(c: CampioneNomi): { etichetta: string; valore: string }[] {
  const righe = [
    { etichetta: 'Specie legnosa', valore: c.specie ?? '' },
    { etichetta: 'Scelta', valore: c.scelta ?? '' },
  ];
  const f = finiture(c);
  if (f) righe.push({ etichetta: 'Finitura', valore: f });
  return righe;
}

/** "Rovere · Natura · Spazzolato" */
export function etichettaCampione(c: CampioneNomi): string {
  return [c.specie, c.scelta, c.finitura1, c.finitura2, c.finitura3, c.finitura4]
    .filter(pieno)
    .map((s) => s.trim())
    .join(' · ');
}

/** Colonna "Campioni" del CSV: "3× Rovere · Natura · Spazzolato | 1× Noce · Natura" */
export function campioniTesto(list: readonly (CampioneNomi & { quantita: number })[]): string {
  return list.map((c) => `${c.quantita}× ${etichettaCampione(c)}`).join(' | ');
}

/** Numero in cm all'italiana: 12 → "12", 12.5 → "12,5" */
export function cm(v: number | string | null | undefined): string {
  const n = Number(v ?? 0);
  return n.toLocaleString('it-IT', { maximumFractionDigits: 1 });
}

/** "R01 · 12 cm da sx · 30 cm dal fronte" */
export function posizione(ripiano: string, x: number, y: number): string {
  return `${ripiano} · ${cm(x)} cm da sx · ${cm(y)} cm dal fronte`;
}

/** "20 × 15 cm" (larghezza × profondità) */
export function misure(w: number, d: number): string {
  return `${cm(w)} × ${cm(d)} cm`;
}

/** Misura salvata in cm mostrata in mm: 12.5 → "125" */
export function mm(cmVal: number | string | null | undefined): string {
  return Math.round(Number(cmVal ?? 0) * 10).toLocaleString('it-IT');
}

/** "200 × 150 mm" (larghezza × profondità, valori salvati in cm) — per i campioni */
export function misureMm(w: number, d: number): string {
  return `${mm(w)} × ${mm(d)} mm`;
}

export function data(v: string | number | Date | null | undefined): string {
  if (v === null || v === undefined || v === '') return '';
  const d = v instanceof Date ? v : new Date(v);
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function dataOra(v: string | number | Date | null | undefined): string {
  if (v === null || v === undefined || v === '') return '';
  const d = v instanceof Date ? v : new Date(v);
  return d.toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Una cella CSV con separatore ";" */
export function csvCella(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Testo CSV per Excel: BOM UTF-8, separatore ";", righe CRLF. */
export function csv(intestazioni: readonly string[], righe: readonly (readonly unknown[])[]): string {
  const linee = [intestazioni, ...righe].map((r) => r.map(csvCella).join(';'));
  return '﻿' + linee.join('\r\n') + '\r\n';
}

/** Normalizza per confronti e ricerca: minuscolo, senza spazi ai lati. */
export function norm(s: string | null | undefined): string {
  return (s ?? '').trim().toLowerCase();
}

/** Numero di cellulare normalizzato: solo cifre, senza prefisso +39 / 0039. */
export function cellulare(v: string): string {
  let t = v.replace(/\D/g, '');
  if (t.startsWith('0039')) t = t.slice(4);
  else if (t.startsWith('39') && t.length === 12) t = t.slice(2);
  return t;
}

/** Email tecnica di Supabase Auth per un utente identificato dal cellulare (nessuna email viene inviata). */
export function emailDaCellulare(v: string): string {
  return v.includes('@') ? v.trim() : `${cellulare(v)}@utenti.invalid`;
}

/** "392 088 6055" */
export function cellulareLeggibile(t: string | null | undefined): string {
  if (!t) return '';
  return t.length === 10 ? `${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6)}` : t;
}
