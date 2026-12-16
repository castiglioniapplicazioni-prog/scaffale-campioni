// Esegue SQL sul progetto Supabase collegato (`supabase link`) tramite la CLI già autenticata.
// Non servono né la password del database né la chiave service_role.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function eseguiSql(sql: string, opzioni: { json?: boolean } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'scaffale-'));
  const file = join(dir, 'query.sql');
  try {
    writeFileSync(file, sql, 'utf8');
    const args = ['db', 'query', '--remote', '--yes', '-f', file];
    if (opzioni.json) args.push('--output-format', 'json');
    return execFileSync('supabase', args, {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'inherit'],
      shell: process.platform === 'win32',
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
