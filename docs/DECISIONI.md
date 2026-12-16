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
4. **Configurazione Supabase in `supabase/config.jsonc`** (formato della CLI 3.x) invece di `config.toml`.
   Iscrizioni pubbliche disattivate (`enable_signup: false`), password di almeno 10 caratteri.
5. **SQL sul progetto cloud tramite la CLI** (`supabase db query --remote`), già autenticata: seed, pulizia e import
   non richiedono né la password del database né la chiave `service_role`. Per questo lo script di import
   (cap. 10) non usa la `service_role` come previsto dalle specifiche: è più sicuro e fa le stesse cose.
   Ha anche l'opzione `--prova` che esegue tutto e poi annulla.

## Database (cap. 4)

6. **Migrazione divisa in due file**: `schema_iniziale` (tabelle, vincoli, trigger, viste) e `permessi_e_funzioni`
   (RLS e funzioni di scrittura).
7. **Correzioni alla bozza del cap. 4.2**:
   - estensioni nello schema `extensions` (raccomandazione Supabase), aggiunte `pg_trgm` e `pgcrypto`;
   - `search_path` fissato in tutte le funzioni;
   - `articolo_per` usa `on conflict on constraint` sul vincolo con nome e rifiuta specie o scelta mancanti;
   - nomi vuoti rifiutati in elenchi, clienti, cantieri, quotazioni;
   - `ritirato_at` gestito da un trigger (impostato al ritiro, azzerato al ripristino);
   - un ripiano non si può rimpicciolire se qualche elemento ne uscirebbe;
   - lo storico registra anche elenchi, clienti, cantieri, quotazioni e cambi di ruolo, e ignora gli UPDATE che
     non cambiano niente;
   - indici sulle chiavi esterne e indici trigram sui nomi.
8. **Privilegi espliciti**: tutto revocato al ruolo `anon`, concesso ad `authenticated`, poi filtrato dalle policy.
9. **Ripiani per chi non è admin**: si possono solo creare (con misure standard 42 × 122) e rinominare;
   un trigger rifiuta il cambio di misure, numero o codice.
10. **`sposta_elemento`**: magazzino sposta pacchetti e giacenze; ufficio solo pacchetti (sulle giacenze ha
    sola lettura). Funziona solo su elementi a scaffale.
11. **Funzioni di scrittura** `salva_pacchetto`, `salva_giacenza`, `aggiungi_pezzi`: salvano in una sola transazione
    riferimenti (clienti, cantieri e quotazioni creati dal nome scritto), contenuto e articoli. Sono
    `security invoker`, quindi valgono le stesse policy RLS.
12. **Ricerca**: viste `v_pacchetti` e `v_giacenze` con una colonna `testo_ricerca` (testo concatenato in
    minuscolo). L'app carica tutti gli elementi della sezione (anche ritirati, a pagine da 1000) e filtra
    in memoria: tutte le parole cercate devono comparire.
13. **Storico per ufficio**: legge le righe in cui `utente` è sé stesso.
14. **Utenti**: si creano dal pannello Supabase; nella sezione Dati l'admin cambia il ruolo degli altri (non il
    proprio, per non restare senza amministratori).

## Interfaccia

15. **Colori**: l'indice globale di una chiave usa la data di creazione in anagrafica (cliente, cantiere,
    quotazione o specie), così i colori restano stabili anche quando gli elementi vengono ritirati.
16. **Tema chiaro/scuro** automatico, secondo l'impostazione del sistema operativo (`light-dark()`).
17. **Misure dei nuovi elementi** senza valori predefiniti: larghezza e profondità sono obbligatorie e il
    suggerimento compare appena sono compilate.
18. **Elenchi**: si mostrano le voci attive; scrivendo il nome di una voce disattivata l'admin la riattiva,
    gli altri ruoli ricevono il messaggio "esiste già (disattivata)".
19. **Rotazione**: se ruotato non entra al suo posto, va nel punto libero ruotato più vicino sullo stesso ripiano
    (cap. 5.4); se non c'è, si usa `suggest` limitato al ripiano (cap. 6.4).
20. **Pulsante "Elimina ripiano"** visibile solo all'admin, attivo solo se il ripiano è vuoto.
21. **Pagina iniziale**: la sezione aperta l'ultima volta viene ricordata nel browser.
