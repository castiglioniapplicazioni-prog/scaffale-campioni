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

## Verifica sul progetto cloud (16/12/2026)

22. **Progetto creato con la CLI** (`scaffale-campioni`, eu-central-1) su richiesta
    dell'utente. La password del database è stata generata a caso e non è scritta da nessuna parte:
    si reimposta dal pannello Supabase (Database → Settings) se serve.
23. **Configurazione Auth**: `supabase/config.jsonc` è stato allineato al progetto (`supabase config pull`) e poi
    sono state cambiate solo tre impostazioni: iscrizioni disattivate, password di almeno 10 caratteri,
    `site_url` = http://localhost:5173 (da aggiornare con l'indirizzo definitivo al rilascio).
24. **Pulizia dei test per id, non per orario**: l'orologio del PC era 2,5 minuti indietro rispetto al database
    e una pulizia "per data di creazione" aveva cancellato anche i dati di prova (solo dati inventati,
    ricaricati subito). Ora i test fotografano gli id all'inizio e cancellano solo le righe nuove.
25. **Seed ricaricabile**: crea gli utenti di prova solo se mancano e carica i dati solo su un database vuoto.
26. **Canale Realtime con nome univoco**: con il doppio montaggio di React (StrictMode) un nome fisso
    riusava un canale già chiuso e gli aggiornamenti non arrivavano.
27. **Pulsanti e campi alti almeno 44 px** ovunque, anche i pulsanti piccoli, le schede dei ripiani e le pillole
    degli elenchi (cap. 5.1).
28. **GitHub Actions** (`.github/workflows/ci.yml`): lint, typecheck, Vitest e build a ogni pull request.
    I test sul database restano locali finché non c'è un progetto Supabase dedicato alla CI.
29. **Avvisi di sicurezza di Supabase** (`supabase db advisors`): restano solo due avvisi, voluti dalle specifiche.
    `sposta_elemento` è `security definer` per permettere al magazzino di cambiare solo la posizione, e controlla
    da sé il ruolo; `mio_ruolo` restituisce solo il ruolo dell'utente collegato e serve alle policy RLS.

## Utenti e pubblicazione (16/12/2026)

30. **Utenti identificati dal cellulare.** Su richiesta dell'utente il nome utente univoco è il numero di
    cellulare (solo cifre, senza +39), più il nome. Supabase Auth richiede un'email o un telefono verificato
    via SMS: per non dipendere da un servizio SMS ogni utente ha un'email tecnica `<cellulare>@utenti.invalid`
    (dominio riservato, nessuna email viene mai inviata). Nel login si scrive solo il cellulare.
    `profili.telefono` è univoco.
31. **Ruoli**: restano i quattro delle specifiche (admin, ufficio, magazzino, lettura); solo l'admin vede il menu
    **Utenti**, crea utenti, cambia ruoli e reimposta password.
32. **Creazione utenti con la Edge Function `gestione-utenti`**: serve la chiave service_role, che non può stare
    nel browser. La funzione controlla che chi chiama sia admin (`mio_ruolo()`), altrimenti risponde 403.
33. **Pubblicazione**: repository GitHub pubblico e app su GitHub Pages (scelta dell'utente), con il workflow
    `.github/workflows/pubblica.yml` a ogni push su `sviluppo` o `main`. URL e chiave anon di Supabase sono
    variabili del repository: sono pubbliche per natura (finiscono comunque nel JavaScript dell'app),
    la protezione dei dati è data dal login e dalle regole RLS. L'app è installabile sul telefono
    ("Aggiungi a schermata Home") grazie al manifest.
34. **Dati → Elenco al posto dello storico** (richiesta dell'utente): elenco di tutti i controcampioni e campioni
    con codice, campione, posizione, cliente, cantiere, quotazione, chi l'ha inserito e quando; filtro per tipo,
    testo e "anche ritirati e tolti". Il registro delle modifiche resta nel database ma non si mostra più.
    I nomi di chi ha inserito arrivano da `nomi_utenti()`, che espone solo id e nome (non cellulare né ruolo).
    Gli elementi caricati dal seed o dall'import risultano "Inserito da non registrato".

## Avvio con i dati reali (16/12/2026)

35. Su richiesta dell'utente: tolti dati e utenti di prova (`scripts/pulisci-dati-prova.sql`); resta solo
    l'utente Francesco (admin). Importato il CSV dei pacchetti esportato dal prototipo (2 ripiani R01–R02 di
    42 × 122 cm, 38 pacchetti P-0001…P-0038 con le date di inserimento originali, contenuto di P-0034 e P-0035)
    tramite le funzioni dell'app eseguite come Francesco, così "Inserito da" è Francesco. Lo script e il CSV
    non sono nel repository (dati reali). Confronto riga per riga con il CSV: nessuna differenza.
36. Da qui in avanti i test che scrivono sul database e il seed non si eseguono sul progetto di produzione:
    per riprenderli serve un secondo progetto Supabase di prova.
37. **Menu di servizio**: Elenchi, Dati e Utenti (solo admin) non sono più pulsanti nella barra principale ma voci
    di un menu che si apre cliccando l'icona dell'app in alto a sinistra (si chiude con Esc o cliccando fuori).
38. **Chiudere il pannello azzera la ricerca** (richiesta dell'utente): con Chiudi o Esc sul dettaglio aperto da una
    ricerca si torna allo scaffale senza filtro, invece che all'elenco filtrato.
39. **Campioni in millimetri** (richiesta dell'utente): nella sezione Campioni (giacenze) larghezza e profondità si
    inseriscono e si leggono in mm, interi. Il database e la geometria restano in cm (numeric(6,1), quindi 1 mm = 0,1 cm
    senza perdita): la conversione la fa solo l'interfaccia. I Controcampioni (pacchetti), le posizioni sul ripiano e
    l'esportazione CSV restano in cm.
40. **Campioni da ordinare** (richiesta dell'utente del 18/12/2026): nuovo stato `da_ordinare` per i pacchetti di
    controcampioni, senza posizione. Ci finiscono i pacchetti salvati con "Salva senza posizionare" e quelli tolti dallo
    scaffale con la nuova azione **Preleva** (la data è in `prelevato_at`, gestita da un trigger). "Ritira (consegnato)"
    resta com'era (archivio). L'elenco si apre col pulsante "Da ordinare (N)" della sezione Controcampioni; dal dettaglio
    "Metti sullo scaffale" usa la posizione consigliata. Le giacenze non possono avere questo stato (vincolo nel database).
    Il nuovo valore dell'enum sta in una migrazione separata perché si può usare solo dopo il commit.
