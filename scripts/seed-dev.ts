// Carica supabase/seed.sql (solo dati inventati) sul progetto collegato con `supabase link`.
// La password degli utenti di prova arriva da TEST_USERS_PASSWORD in .env.local
// e resta su disco solo per il tempo dell'esecuzione, in un file temporaneo.
import { readFileSync } from 'node:fs';
import { env } from './env.ts';
import { eseguiSql } from './sql-remoto.ts';

const password = env('TEST_USERS_PASSWORD');
const seed = readFileSync('supabase/seed.sql', 'utf8');
const sql = `select 'password impostata' as seed from (select set_config('seed.password', '${password.replace(/'/g, "''")}', false)) s;\n${seed}`;
process.stdout.write(eseguiSql(sql));
console.log('Dati di prova caricati.');
