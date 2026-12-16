// Import del backup JSON del prototipo (cap. 10):
//   npx tsx scripts/import-legacy.ts backup.json            importa
//   npx tsx scripts/import-legacy.ts backup.json --prova    simula: esegue tutto e poi annulla
// Lavora sul progetto collegato con `supabase link`, tramite la CLI. Da eseguire UNA SOLA VOLTA,
// dopo un backup del database e dopo aver tolto i dati di prova (scripts/pulisci-dati-prova.sql).
import { readFileSync } from 'node:fs';
import { eseguiSql } from './sql-remoto.ts';

interface RigaReport {
  fase: string;
  codice: string | null;
  esito: 'importato' | 'scartato';
  motivo: string | null;
}

const file = process.argv[2];
const prova = process.argv.includes('--prova');
if (!file) {
  console.error('Uso: npx tsx scripts/import-legacy.ts backup.json [--prova]');
  process.exit(1);
}

const backup = JSON.parse(readFileSync(file, 'utf8'));
for (const k of ['shelves', 'packages', 'mshelves', 'stock', 'voci']) {
  if (backup[k] !== undefined && !Array.isArray(backup[k])) {
    console.error(`Il file non sembra un backup del prototipo: "${k}" non è un elenco`);
    process.exit(1);
  }
}

const json = JSON.stringify(backup);
let tag = 'backup';
while (json.includes(`$${tag}$`)) tag += 'x';
const funzioni = readFileSync(new URL('./import-legacy.sql', import.meta.url), 'utf8');
const sql = [
  'begin;',
  funzioni,
  `select * from pg_temp.importa($${tag}$${json}$${tag}$::jsonb);`,
  prova ? 'rollback;' : 'commit;',
].join('\n');

const out = eseguiSql(sql, { json: true });
const righe = estraiRighe(out);

function estraiRighe(testo: string): RigaReport[] {
  try {
    const dati = JSON.parse(testo);
    const cerca = (x: unknown): RigaReport[] | null => {
      if (Array.isArray(x) && x.length && typeof x[0] === 'object' && x[0] && 'esito' in x[0])
        return x as RigaReport[];
      if (Array.isArray(x)) {
        for (const y of x) {
          const r = cerca(y);
          if (r) return r;
        }
      } else if (x && typeof x === 'object') {
        for (const y of Object.values(x)) {
          const r = cerca(y);
          if (r) return r;
        }
      }
      return null;
    };
    return cerca(dati) ?? [];
  } catch {
    console.log(testo);
    return [];
  }
}

const fasi = ['ripiani', 'pacchetti', 'giacenze'];
console.log(prova ? '\nSIMULAZIONE (nessun dato salvato)\n' : '\nIMPORT COMPLETATO\n');
for (const f of fasi) {
  const r = righe.filter((x) => x.fase === f);
  const ok = r.filter((x) => x.esito === 'importato').length;
  console.log(
    `${f.padEnd(10)} importati: ${String(ok).padStart(4)}   scartati: ${String(r.length - ok).padStart(4)}`,
  );
}
const voci = righe.find((x) => x.fase === 'voci' && x.esito === 'importato');
if (voci?.motivo) console.log(`elenchi    ${voci.motivo}`);
const scarti = righe.filter((x) => x.esito === 'scartato');
if (scarti.length) {
  console.log('\nScartati:');
  for (const s of scarti)
    console.log(`  ${s.fase.padEnd(10)} ${String(s.codice ?? '').padEnd(8)} ${s.motivo}`);
}
