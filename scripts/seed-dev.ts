// Carica supabase/seed.sql (solo dati inventati) sul progetto collegato con `supabase link`.
// La password degli utenti di prova arriva da TEST_USERS_PASSWORD in .env.local e non viene scritta su disco.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { env } from './env.ts';

const password = env('TEST_USERS_PASSWORD');
const seed = readFileSync('supabase/seed.sql', 'utf8');
const sql = `select set_config('seed.password', '${password.replace(/'/g, "''")}', false);\n${seed}`;

execFileSync('supabase', ['db', 'query', '--remote', '--yes'], {
  input: sql,
  stdio: ['pipe', 'inherit', 'inherit'],
  shell: process.platform === 'win32',
});
console.log('Dati di prova caricati.');
