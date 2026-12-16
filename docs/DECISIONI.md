# Decisioni prese durante lo sviluppo

Punti in cui le specifiche erano ambigue, incomplete o sono state cambiate dall'utente.
Per ognuno: la scelta fatta e il motivo.

## Ambiente

1. **Database in cloud, non in locale** (indicazione dell'utente, 16/12/2026). Docker non è installato e non serve:
   le migrazioni si applicano a un progetto Supabase cloud dedicato con `supabase db push`.
   Il progetto sarà anche quello di produzione, quindi non si usa mai `db reset` sul remoto.
2. **Dati di prova rimovibili.** Il seed (dati inventati e un utente per ruolo) si carica con `npm run db:seed`
   e si toglie con `scripts/pulisci-dati-prova.sql` prima di importare i dati reali.
   La password degli utenti di prova non è scritta in nessun file della repository: sta in `.env.local`
   (`TEST_USERS_PASSWORD`) e lo script la passa al database solo al momento del caricamento.
3. **TypeScript 6.0** invece della 7: typescript-eslint non supporta ancora la 7.
