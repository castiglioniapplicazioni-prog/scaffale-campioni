# Scaffale campioni

Gestione dei ripiani di controcampioni (pacchetti) e campioni (giacenze) del magazzino.
Specifiche: [docs/SPECIFICHE.md](docs/SPECIFICHE.md) · Scelte fatte: [docs/DECISIONI.md](docs/DECISIONI.md).

## Avvio

1. `npm install`
2. Copia `.env.example` in `.env.local` e compila URL e chiave anon del progetto Supabase
   (`supabase projects api-keys`). Per seed e test serve anche `TEST_USERS_PASSWORD`, inventata.
3. `npm run dev` e apri http://localhost:5173

## Database (progetto Supabase collegato con `supabase link`)

| Comando                                                        | Cosa fa                                                                                                                |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm run db:push`                                              | applica le migrazioni nuove (`supabase/migrations`)                                                                    |
| `npm run db:seed`                                              | carica i dati inventati e gli utenti `admin@`, `ufficio@`, `magazzino@`, `lettura@prova.test` (solo su database vuoto) |
| `supabase db query --remote -f scripts/pulisci-dati-prova.sql` | toglie tutti i dati e gli utenti di prova, prima dei dati reali                                                        |
| `npx tsx scripts/import-legacy.ts backup.json --prova`         | simula l'import del backup del prototipo                                                                               |
| `npx tsx scripts/import-legacy.ts backup.json`                 | importa davvero (una volta sola, dopo un backup)                                                                       |

Il progetto collegato diventerà quello di produzione: non usare mai `supabase db reset` sul remoto.

## Controlli

| Comando                                                             | Cosa fa                                                                                              |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` | controlli statici, test unitari, build                                                               |
| `npm run test:db`                                                   | vincoli e permessi (RLS) per ogni ruolo sul database                                                 |
| `npm run test:e2e`                                                  | end-to-end Playwright (anche a 390 px, tema chiaro e scuro, screenshot in `test-results/screenshot`) |

I test sul database ripuliscono ciò che creano: confrontano gli id presenti prima e dopo, mai l'orario.

## Utenti

Gli utenti li crea l'amministratore dal pannello Supabase (Authentication → Users); il ruolo si assegna
dall'app, in Dati → Utenti. Le iscrizioni pubbliche sono disattivate.
