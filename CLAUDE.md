# Scaffale campioni — istruzioni per Claude

- Specifiche complete: docs/SPECIFICHE.md. Seguile; se qualcosa non è chiaro, chiedi prima di inventare
  (le scelte già fatte sono in docs/DECISIONI.md).
- Interfaccia e messaggi in italiano. Misure in centimetri.
- Database: progetto Supabase cloud collegato con `supabase link` (decisione del 16/12/2026, vedi docs/DECISIONI.md).
  Lo stesso progetto diventerà quello di produzione: **mai** `supabase db reset --linked`, mai svuotare tabelle.
  Si applicano solo migrazioni nuove con `supabase db push`.
- **Dal 16/12/2026 il progetto collegato contiene i dati reali** (importati dal CSV del prototipo, utente Francesco admin).
  Non eseguire più su di esso `npm run db:seed`, `npm run test:db`, `npm run test:e2e` né `scripts/pulisci-dati-prova.sql`:
  servono un progetto Supabase di prova separato (da chiedere all'utente) e un .env.local che punti lì.
- Non usare né chiedere dati reali. Per provare usa supabase/seed.sql con dati inventati
  (caricato con `npm run db:seed`, tolto con `supabase db query --remote -f scripts/pulisci-dati-prova.sql`).
- Ogni modifica al database va in una NUOVA migrazione in supabase/migrations (mai modificare migrazioni già rilasciate).
  Dopo ogni migrazione: `npm run db:push` (= `supabase db push --remote`) e test (`npm run test:db`).
- Le regole di accesso stanno nel database (RLS). Ogni nuova tabella: RLS attiva + policy + test per ruolo.
- La logica geometrica (fits, wallSlide, suggest) sta in src/lib/geometry.ts ed è coperta da test Vitest.
- I test che scrivono sul database ripuliscono solo le righe che hanno creato (confronto degli id),
  mai in base all'orario: l'orologio del PC non coincide con quello del database.
- Prima di dire che un compito è finito: lint, typecheck, test e build devono passare.
- Commit piccoli con messaggi in italiano ("aggiunto controllo doppioni giacenze").
  Lavora su un branch, non su main. Non fare push né merge senza conferma.
- Mai committare .env, chiavi, backup reali.
