import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

export function env(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`Manca ${nome} in .env.local (vedi .env.example)`);
  return v;
}
