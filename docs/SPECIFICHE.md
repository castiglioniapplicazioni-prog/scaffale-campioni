# Scaffale campioni — specifiche per la ricostruzione con Claude Code, GitHub e Supabase

Questo documento descrive in modo completo l'applicazione **Scaffale campioni**, oggi prototipo funzionante su claude.ai, e come ricostruirla in modo solido con **Claude Code**, una **repository GitHub** e un database **Supabase** (PostgreSQL).

Va messo nella root della repository (per esempio come `docs/SPECIFICHE.md`) e richiamato dal file `CLAUDE.md`. Claude Code lo usa come riferimento per tutte le fasi.

---

## 0. Come usare questo documento

1. Crea la repository GitHub (privata) e clonala sul PC.
2. Copia questo file in `docs/SPECIFICHE.md`.
3. Apri Claude Code nella cartella della repository e chiedi:
   > Leggi `docs/SPECIFICHE.md`. Crea il file `CLAUDE.md` come indicato al capitolo 12, poi esegui la **Fase 1** del capitolo 13. Fermati alla fine della fase e mostrami cosa hai fatto.
4. Procedi una fase alla volta (capitolo 13). Alla fine di ogni fase: prova in locale, commit, push, pull request, approvazione.

**Regola d'oro:** Claude Code lavora solo sull'ambiente di sviluppo (Supabase locale con dati finti). I dati reali stanno solo nel progetto Supabase di produzione e non vengono mai copiati nella repository.

---

## 1. Cosa fa l'applicazione

L'azienda fornisce e posa parquet. In magazzino ci sono due zone, entrambe con scaffali a ripiani:

| Sezione | Cosa contiene | Elemento sul ripiano |
|---|---|---|
| **Controcampioni** | Copie dei campioni consegnati ai clienti, conservate in **pacchetti** legati a un cliente, un cantiere o una quotazione | Pacchetto (codice `P-0001`) |
| **Campioni** | Magazzino dei campioni disponibili da dare ai clienti | Giacenza di un tipo di campione (codice `C-0001`) |

Funzioni principali:

- rappresentare i ripiani **in scala, visti dall'alto**, e posizionare gli elementi con le loro misure reali;
- sapere sempre **dove si trova** un pacchetto o un campione (ricerca);
- **suggerire la posizione** migliore all'inserimento;
- impedire **sovrapposizioni** (trascinamento "a muro");
- per i controcampioni: elencare i **campioni contenuti** nel pacchetto, anche prendendoli dal magazzino campioni **senza scalarli** dal magazzino;
- per il magazzino campioni: **avvisare se un campione uguale è già presente** e mostrarne la posizione.

Lingua dell'interfaccia: **italiano**. Unità: **centimetri**.

---

## 2. Stack tecnico

| Livello | Scelta | Note |
|---|---|---|
| Frontend | **Vite + React + TypeScript** | SPA, funziona da PC, tablet e telefono |
| Stile | CSS con variabili (design tokens del cap. 9) | Niente framework UI pesanti; tema chiaro e scuro |
| Dati | **@supabase/supabase-js v2** | Auth, query, Realtime, RPC |
| Stato server | **TanStack Query** | Cache e invalidazione su eventi Realtime |
| Test | **Vitest** (logica), **Playwright** (end-to-end) | La logica geometrica va testata a fondo |
| Database | **Supabase** (PostgreSQL 15+) | Sviluppo con **Supabase CLI** in locale (Docker) |
| Versioni | **Git + GitHub** | Branch, pull request, GitHub Actions |
| Hosting frontend | Netlify, Vercel o server aziendale | Build statica (`npm run build` → `dist/`) |

Prerequisiti sul PC dello sviluppatore: Node.js LTS, Git, Docker Desktop, Supabase CLI, Claude Code.

---

## 3. Struttura della repository

```
scaffale-campioni/
├─ CLAUDE.md                     # istruzioni per Claude Code (cap. 12)
├─ docs/
│  └─ SPECIFICHE.md              # questo documento
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                # migrazioni SQL numerate (cap. 4)
│  └─ seed.sql                   # SOLO dati finti per sviluppo
├─ src/
│  ├─ lib/
│  │  ├─ supabase.ts             # client
│  │  ├─ geometry.ts             # fits, overlap, wall-slide, suggerimento (cap. 6)
│  │  ├─ colors.ts               # assegnazione colori (cap. 6.6)
│  │  └─ format.ts               # formattazione campioni, date, CSV
│  ├─ features/
│  │  ├─ auth/                   # login, logout, profilo
│  │  ├─ shelves/                # vista ripiano, schede ripiani, righello, legenda
│  │  ├─ packages/               # controcampioni
│  │  ├─ stock/                  # magazzino campioni
│  │  ├─ lookups/                # elenchi: specie, scelte, finiture
│  │  ├─ search/
│  │  └─ data/                   # export CSV, import legacy
│  ├─ components/                # Button, Field, ComboBox, Select, Toast, Tooltip, Panel
│  ├─ styles/tokens.css
│  └─ App.tsx
├─ scripts/
│  └─ import-legacy.ts           # importa il backup JSON del prototipo (cap. 10)
├─ tests/
│  ├─ unit/                      # Vitest
│  └─ e2e/                       # Playwright
├─ .env.example                  # VITE_SUPABASE_URL=, VITE_SUPABASE_ANON_KEY=
├─ .gitignore                    # .env*, node_modules, dist, backup reali
└─ package.json
```

**Mai in repository:** file `.env` con chiavi reali, chiave `service_role`, backup con dati reali.

---

## 4. Database (PostgreSQL / Supabase)

### 4.1 Modello dei dati

```
profili ──< (created_by / updated_by su tutte le tabelle)

ripiani (sezione: controcampioni | campioni)
   ├──< pacchetti        (solo ripiani "controcampioni")
   └──< giacenze         (solo ripiani "campioni")

specie ─┐
scelte ─┼──< articoli_campione (combinazione unica specie+scelta+finiture 1..4)
finiture┘          ├──< giacenze            (magazzino campioni)
                   └──< pacchetto_contenuto >── pacchetti

clienti ──< cantieri
clienti ──< quotazioni >── cantieri
pacchetti >── clienti / cantieri / quotazioni   (almeno uno dei tre)

registro_modifiche   (storico di ogni insert/update/delete)
```

Concetti chiave:

- **Articolo campione** = la combinazione unica *specie + scelta + finitura 1..4*. Il magazzino e il contenuto dei pacchetti puntano allo stesso articolo. Così il controllo dei doppioni è naturale e ogni dato è scritto una volta sola.
- **Coordinate**: `x_cm` è la distanza dal **bordo sinistro**, `y_cm` dal **fronte** del ripiano. `larghezza_cm` si misura lungo x, `profondita_cm` lungo y. Il ripiano standard misura **42 cm di larghezza × 122 cm di profondità** e si disegna in verticale, con il fronte in basso.
- Le **sovrapposizioni** sono impedite **dal database** con un vincolo di esclusione, non solo dall'app.
- I **codici** (`R01`, `M01`, `P-0001`, `C-0001`) sono generati dal database: niente collisioni se due persone inseriscono insieme.

### 4.2 Migrazione iniziale

File `supabase/migrations/<timestamp>_schema_iniziale.sql`. È un punto di partenza: Claude Code deve rivederla, completarla e testarla in locale.

```sql
-- Estensioni
create extension if not exists btree_gist;

-- Tipi
create type public.sezione as enum ('controcampioni', 'campioni');
create type public.ruolo   as enum ('admin', 'ufficio', 'magazzino', 'lettura');
create type public.stato_elemento as enum ('a_scaffale', 'ritirato');

-- Profili utente (uno per ogni utente di Supabase Auth)
create table public.profili (
  id         uuid primary key references auth.users(id) on delete cascade,
  nome       text not null default '',
  ruolo      public.ruolo not null default 'lettura',
  created_at timestamptz not null default now()
);

-- Ruolo dell'utente collegato (usato nelle policy RLS)
create or replace function public.mio_ruolo()
returns public.ruolo language sql stable security definer set search_path = public as $$
  select ruolo from public.profili where id = auth.uid()
$$;

-- Crea il profilo quando l'amministratore crea un utente
create or replace function public.nuovo_profilo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profili (id, nome) values (new.id, coalesce(new.raw_user_meta_data->>'nome', new.email));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.nuovo_profilo();

-- Colonne di servizio comuni
create or replace function public.tocca_aggiornamento()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

-- ===================== Anagrafiche =====================
create table public.specie (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  attivo boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index specie_nome_uq on public.specie (lower(trim(nome)));

create table public.scelte (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  attivo boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index scelte_nome_uq on public.scelte (lower(trim(nome)));

-- Finiture: un elenco per ciascuna posizione 1..4
create table public.finiture (
  id uuid primary key default gen_random_uuid(),
  livello smallint not null check (livello between 1 and 4),
  nome text not null,
  attivo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, livello)
);
create unique index finiture_nome_uq on public.finiture (livello, lower(trim(nome)));

-- Articolo campione = combinazione unica
create table public.articoli_campione (
  id uuid primary key default gen_random_uuid(),
  specie_id uuid not null references public.specie(id) on delete restrict,
  scelta_id uuid not null references public.scelte(id) on delete restrict,
  finitura1_id uuid, f1 smallint generated always as (1) stored,
  finitura2_id uuid, f2 smallint generated always as (2) stored,
  finitura3_id uuid, f3 smallint generated always as (3) stored,
  finitura4_id uuid, f4 smallint generated always as (4) stored,
  created_at timestamptz not null default now(),
  foreign key (finitura1_id, f1) references public.finiture(id, livello) on delete restrict,
  foreign key (finitura2_id, f2) references public.finiture(id, livello) on delete restrict,
  foreign key (finitura3_id, f3) references public.finiture(id, livello) on delete restrict,
  foreign key (finitura4_id, f4) references public.finiture(id, livello) on delete restrict,
  unique nulls not distinct (specie_id, scelta_id, finitura1_id, finitura2_id, finitura3_id, finitura4_id)
);

-- Restituisce l'articolo esistente o lo crea
create or replace function public.articolo_per(
  p_specie uuid, p_scelta uuid,
  p_f1 uuid default null, p_f2 uuid default null, p_f3 uuid default null, p_f4 uuid default null
) returns uuid language plpgsql security invoker as $$
declare v uuid;
begin
  select id into v from public.articoli_campione
   where specie_id = p_specie and scelta_id = p_scelta
     and finitura1_id is not distinct from p_f1 and finitura2_id is not distinct from p_f2
     and finitura3_id is not distinct from p_f3 and finitura4_id is not distinct from p_f4;
  if v is null then
    insert into public.articoli_campione (specie_id, scelta_id, finitura1_id, finitura2_id, finitura3_id, finitura4_id)
    values (p_specie, p_scelta, p_f1, p_f2, p_f3, p_f4)
    on conflict do nothing returning id into v;
    if v is null then -- inserito in contemporanea da un altro utente
      select id into v from public.articoli_campione
       where specie_id = p_specie and scelta_id = p_scelta
         and finitura1_id is not distinct from p_f1 and finitura2_id is not distinct from p_f2
         and finitura3_id is not distinct from p_f3 and finitura4_id is not distinct from p_f4;
    end if;
  end if;
  return v;
end $$;

-- Clienti, cantieri, quotazioni
create table public.clienti (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  created_at timestamptz not null default now()
);
create unique index clienti_nome_uq on public.clienti (lower(trim(nome)));

create table public.cantieri (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clienti(id) on delete restrict,
  nome text not null,
  created_at timestamptz not null default now()
);
create unique index cantieri_nome_uq on public.cantieri (cliente_id, lower(trim(nome))) nulls not distinct;

create table public.quotazioni (
  id uuid primary key default gen_random_uuid(),
  numero text not null,
  cliente_id uuid references public.clienti(id) on delete restrict,
  cantiere_id uuid references public.cantieri(id) on delete restrict,
  created_at timestamptz not null default now()
);
create unique index quotazioni_numero_uq on public.quotazioni (lower(trim(numero)));

-- ===================== Ripiani =====================
create table public.ripiani (
  id uuid primary key default gen_random_uuid(),
  sezione public.sezione not null,
  numero int not null check (numero > 0),
  codice text not null,
  nome text not null default '',
  larghezza_cm numeric(6,1) not null default 42  check (larghezza_cm > 0),
  profondita_cm numeric(6,1) not null default 122 check (profondita_cm > 0),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz, updated_by uuid,
  unique (sezione, numero),
  unique (codice),
  unique (id, sezione)
);
create trigger ripiani_upd before update on public.ripiani
  for each row execute function public.tocca_aggiornamento();

-- Crea il prossimo ripiano della sezione (R01.. per controcampioni, M01.. per campioni)
create or replace function public.crea_ripiano(p_sezione public.sezione, p_nome text default '')
returns public.ripiani language plpgsql security invoker as $$
declare n int; r public.ripiani;
begin
  perform pg_advisory_xact_lock(hashtext('ripiani_' || p_sezione::text));
  select coalesce(max(numero), 0) + 1 into n from public.ripiani where sezione = p_sezione;
  insert into public.ripiani (sezione, numero, codice, nome)
  values (p_sezione, n,
          (case when p_sezione = 'controcampioni' then 'R' else 'M' end) || lpad(n::text, 2, '0'),
          coalesce(p_nome, ''))
  returning * into r;
  return r;
end $$;

-- ===================== Elementi sui ripiani =====================
create sequence public.pacchetti_seq;
create sequence public.giacenze_seq;

create table public.pacchetti (
  id uuid primary key default gen_random_uuid(),
  codice text not null unique default ('P-' || lpad(nextval('public.pacchetti_seq')::text, 4, '0')),
  sezione public.sezione not null default 'controcampioni' check (sezione = 'controcampioni'),
  ripiano_id uuid,
  x_cm numeric(6,1), y_cm numeric(6,1),
  larghezza_cm numeric(6,1) not null check (larghezza_cm > 0),
  profondita_cm numeric(6,1) not null check (profondita_cm > 0),
  cliente_id uuid references public.clienti(id) on delete restrict,
  cantiere_id uuid references public.cantieri(id) on delete restrict,
  quotazione_id uuid references public.quotazioni(id) on delete restrict,
  note text not null default '',
  stato public.stato_elemento not null default 'a_scaffale',
  ritirato_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz, updated_by uuid,
  foreign key (ripiano_id, sezione) references public.ripiani(id, sezione) on delete restrict,
  check (cliente_id is not null or cantiere_id is not null or quotazione_id is not null),
  check ((stato = 'a_scaffale') = (ripiano_id is not null and x_cm is not null and y_cm is not null)),
  check (x_cm is null or x_cm >= 0), check (y_cm is null or y_cm >= 0),
  -- nessuna sovrapposizione sullo stesso ripiano (intervalli semiaperti: toccarsi è permesso)
  exclude using gist (
    ripiano_id with =,
    numrange(x_cm, x_cm + larghezza_cm, '[)') with &&,
    numrange(y_cm, y_cm + profondita_cm, '[)') with &&
  ) where (ripiano_id is not null)
);

create table public.pacchetto_contenuto (
  pacchetto_id uuid not null references public.pacchetti(id) on delete cascade,
  articolo_id  uuid not null references public.articoli_campione(id) on delete restrict,
  quantita int not null check (quantita > 0),
  primary key (pacchetto_id, articolo_id)
);

create table public.giacenze (
  id uuid primary key default gen_random_uuid(),
  codice text not null unique default ('C-' || lpad(nextval('public.giacenze_seq')::text, 4, '0')),
  sezione public.sezione not null default 'campioni' check (sezione = 'campioni'),
  ripiano_id uuid,
  x_cm numeric(6,1), y_cm numeric(6,1),
  larghezza_cm numeric(6,1) not null check (larghezza_cm > 0),
  profondita_cm numeric(6,1) not null check (profondita_cm > 0),
  articolo_id uuid not null references public.articoli_campione(id) on delete restrict,
  pezzi int not null check (pezzi > 0),
  note text not null default '',
  stato public.stato_elemento not null default 'a_scaffale',
  ritirato_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz, updated_by uuid,
  foreign key (ripiano_id, sezione) references public.ripiani(id, sezione) on delete restrict,
  check ((stato = 'a_scaffale') = (ripiano_id is not null and x_cm is not null and y_cm is not null)),
  check (x_cm is null or x_cm >= 0), check (y_cm is null or y_cm >= 0),
  exclude using gist (
    ripiano_id with =,
    numrange(x_cm, x_cm + larghezza_cm, '[)') with &&,
    numrange(y_cm, y_cm + profondita_cm, '[)') with &&
  ) where (ripiano_id is not null)
);

-- L'elemento deve stare dentro il ripiano
create or replace function public.controlla_limiti()
returns trigger language plpgsql as $$
declare r public.ripiani;
begin
  if new.ripiano_id is null then return new; end if;
  select * into r from public.ripiani where id = new.ripiano_id;
  if new.x_cm + new.larghezza_cm > r.larghezza_cm or new.y_cm + new.profondita_cm > r.profondita_cm then
    raise exception 'L''elemento esce dal ripiano %', r.codice using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger pacchetti_limiti before insert or update on public.pacchetti
  for each row execute function public.controlla_limiti();
create trigger giacenze_limiti before insert or update on public.giacenze
  for each row execute function public.controlla_limiti();
create trigger pacchetti_upd before update on public.pacchetti
  for each row execute function public.tocca_aggiornamento();
create trigger giacenze_upd before update on public.giacenze
  for each row execute function public.tocca_aggiornamento();

-- ===================== Storico modifiche =====================
create table public.registro_modifiche (
  id bigserial primary key,
  tabella text not null,
  record_id text not null,
  azione text not null,            -- INSERT | UPDATE | DELETE
  prima jsonb, dopo jsonb,
  utente uuid default auth.uid(),
  quando timestamptz not null default now()
);

create or replace function public.registra_modifica()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.registro_modifiche (tabella, record_id, azione, prima, dopo)
  values (tg_table_name,
          coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id',
                   (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'pacchetto_id'),
          tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create trigger reg_ripiani    after insert or update or delete on public.ripiani             for each row execute function public.registra_modifica();
create trigger reg_pacchetti  after insert or update or delete on public.pacchetti           for each row execute function public.registra_modifica();
create trigger reg_contenuto  after insert or update or delete on public.pacchetto_contenuto for each row execute function public.registra_modifica();
create trigger reg_giacenze   after insert or update or delete on public.giacenze            for each row execute function public.registra_modifica();

-- ===================== Viste di lettura =====================
create view public.v_articoli with (security_invoker = true) as
select a.id, s.nome as specie, sc.nome as scelta,
       f1.nome as finitura1, f2.nome as finitura2, f3.nome as finitura3, f4.nome as finitura4,
       a.specie_id, a.scelta_id, a.finitura1_id, a.finitura2_id, a.finitura3_id, a.finitura4_id
from public.articoli_campione a
join public.specie s on s.id = a.specie_id
join public.scelte sc on sc.id = a.scelta_id
left join public.finiture f1 on f1.id = a.finitura1_id
left join public.finiture f2 on f2.id = a.finitura2_id
left join public.finiture f3 on f3.id = a.finitura3_id
left join public.finiture f4 on f4.id = a.finitura4_id;

-- Realtime
alter publication supabase_realtime add table
  public.ripiani, public.pacchetti, public.pacchetto_contenuto, public.giacenze,
  public.specie, public.scelte, public.finiture, public.clienti, public.cantieri, public.quotazioni;
```

### 4.3 Permessi (Row Level Security)

RLS attiva su **tutte** le tabelle di `public`. Nessun accesso per utenti non collegati. Le iscrizioni pubbliche vanno **disattivate** su Supabase: gli utenti li crea l'amministratore.

| Ruolo | Ripiani | Pacchetti + contenuto | Giacenze | Anagrafiche (specie, scelte, finiture) | Clienti / cantieri / quotazioni | Utenti | Storico |
|---|---|---|---|---|---|---|---|
| **admin** | tutto | tutto | tutto | tutto (anche disattivare) | tutto | gestisce ruoli | legge |
| **ufficio** | legge, crea, rinomina | crea, modifica, ritira, sposta | legge | legge, aggiunge | crea, modifica | — | legge i propri |
| **magazzino** | legge, crea, rinomina | legge, **sposta** (solo posizione) | crea, modifica, sposta, toglie | legge, aggiunge | legge | — | — |
| **lettura** | legge | legge | legge | legge | legge | — | — |

Eliminazione definitiva di pacchetti, giacenze e ripiani: **solo admin**. Gli altri ruoli usano "ritira / togli dal magazzino" (`stato = 'ritirato'`).

Lo spostamento per il ruolo magazzino passa da una funzione dedicata, così non può modificare gli altri campi:

```sql
create or replace function public.sposta_elemento(
  p_tabella text, p_id uuid, p_ripiano uuid, p_x numeric, p_y numeric, p_w numeric, p_d numeric
) returns void language plpgsql security definer set search_path = public as $$
begin
  if public.mio_ruolo() not in ('admin','ufficio','magazzino') then
    raise exception 'Permesso negato' using errcode = '42501';
  end if;
  if p_tabella = 'pacchetti' then
    update public.pacchetti set ripiano_id = p_ripiano, x_cm = p_x, y_cm = p_y,
           larghezza_cm = p_w, profondita_cm = p_d where id = p_id;
  elsif p_tabella = 'giacenze' then
    update public.giacenze set ripiano_id = p_ripiano, x_cm = p_x, y_cm = p_y,
           larghezza_cm = p_w, profondita_cm = p_d where id = p_id;
  else
    raise exception 'Tabella non valida';
  end if;
end $$;
```

Esempio di policy (Claude Code deve scriverle tutte secondo la tabella):

```sql
alter table public.pacchetti enable row level security;
create policy pacchetti_lettura on public.pacchetti for select to authenticated
  using (public.mio_ruolo() is not null);
create policy pacchetti_inserimento on public.pacchetti for insert to authenticated
  with check (public.mio_ruolo() in ('admin','ufficio'));
create policy pacchetti_modifica on public.pacchetti for update to authenticated
  using (public.mio_ruolo() in ('admin','ufficio')) with check (public.mio_ruolo() in ('admin','ufficio'));
create policy pacchetti_eliminazione on public.pacchetti for delete to authenticated
  using (public.mio_ruolo() = 'admin');
```

Il campo `profili.ruolo` deve poterlo cambiare **solo un admin**: policy di update su `profili` riservata ad admin. Ogni utente legge solo il proprio profilo, l'admin li legge tutti.

**Test obbligatori sui permessi:** con Supabase locale, Claude Code deve creare un utente per ruolo e verificare con test automatici che ogni operazione vietata venga rifiutata dal database, non solo nascosta nell'interfaccia.

---

## 5. Schermate e comportamento

### 5.1 Struttura generale

- **Login** con email e password (Supabase Auth). Pulsante **Esci**. Nome e ruolo dell'utente visibili nell'intestazione.
- **Intestazione**: logo, titolo "Scaffale campioni", riga di stato (es. *"Controcampioni · 3 ripiani · 27 pacchetti"*; nel magazzino *"Campioni · 2 ripiani · 14 posizioni · 120 pezzi"*), selettore di sezione **Controcampioni | Campioni**, barra di ricerca, pulsanti **+ Pacchetto** (o **+ Campioni**), **+ Ripiano**, **Elenchi**, **Dati**.
- Ogni sezione ha un **colore guida**: noce `#7a5236` per i Controcampioni, verde salvia `#2f6b52` per i Campioni. Il colore si applica a pulsanti principali, ripiano selezionato, barra del fronte e logo.
- **Pagina iniziale = solo lo scaffale.** Il pannello laterale (a destra da 900 px in su, sotto lo scaffale su telefono) si apre solo per: nuovo elemento, dettaglio elemento, risultati di ricerca, Elenchi, Dati. Si chiude con **Chiudi** o **Esc**.
- I pulsanti e i campi interattivi sono alti almeno **44 px**. Tutto deve funzionare anche da telefono, a partire da 360 px di larghezza.

### 5.2 Vista del ripiano

- Si mostra **un ripiano alla volta**, grande, alto circa quanto lo schermo: `clamp(460px, 100vh - 250px, 1000px)`, con larghezza proporzionale `larghezza/profondità`.
- Sopra il ripiano: **schede dei ripiani** a forma di pillola (R01, R02… con il numero di elementi) e frecce ◀ ▶. Si cambia ripiano anche con le **frecce della tastiera** quando il cursore non è in un campo. Se la ricerca trova elementi su un ripiano, la sua scheda ha un bordo rosso.
- Il ripiano è disegnato **in verticale**: larghezza 42 cm in orizzontale, profondità 122 cm in verticale, **fronte in basso**, segnato da una barra colorata con la scritta "Fronte". Le misure del ripiano **non** vengono mostrate.
- Sul fondo c'è una **griglia leggera ogni 10 cm** e a sinistra un **righello** con le tacche 0, 20, 40… 120 cm.
- Gli elementi sono rettangoli in scala, **senza testo**, con angoli arrotondati e ombra leggera. Al passaggio del mouse si sollevano leggermente.
- **Tooltip** al passaggio del mouse, solo con il mouse: codice, poi i dati dell'elemento (cap. 5.4 e 5.5), misure, posizione ("R01 · 12 cm da sx · 30 cm dal fronte"), note. Su touch, il tocco apre il dettaglio nel pannello.
- **Riquadro accanto al ripiano** (sotto su telefono):
  - percentuale di occupazione grande, con barra (superficie occupata / superficie del ripiano);
  - numero di elementi, e nel magazzino anche il totale dei pezzi;
  - **legenda**: per i controcampioni i clienti presenti sul ripiano, per il magazzino le specie, ognuno con il suo colore e il conteggio. Un clic su una voce evidenzia i suoi elementi e attenua gli altri (opacità 0,3); un secondo clic annulla;
  - pulsanti **Rinomina** ed **Elimina ripiano**. Un ripiano si può eliminare solo se è vuoto, e con una conferma in due tempi.
- Tutti gli elementi sono raggiungibili da tastiera (Tab) e si aprono con Invio.

### 5.3 Trascinamento "a muro"

- Si trascina con mouse o dito, con pointer events e `touch-action: none` sugli elementi. Il resto della pagina deve restare scorrevole su touch.
- Un movimento sotto i 5 px è un **clic**: apre il dettaglio. Trascinare non apre il pannello.
- Le posizioni sono arrotondate al centimetro. L'elemento resta sempre dentro il ripiano.
- **Gli altri elementi fanno da muro**: l'elemento non può sovrapporsi a un altro, si ferma a contatto e scorre lungo i lati. Algoritmo al cap. 6.3.
- Al rilascio si chiama `sposta_elemento`. Se il database rifiuta lo spostamento (per esempio perché un collega ha appena occupato quel punto), l'elemento torna alla posizione precedente con un messaggio.
- Per spostare un elemento su **un altro ripiano** si usa il menu "Sposta su un altro ripiano" nel dettaglio: l'elemento finisce nella posizione suggerita sul ripiano scelto.

### 5.4 Sezione Controcampioni (pacchetti)

**Nuovo pacchetto** (pannello):

- **Larghezza** e **profondità** in cm, obbligatorie, a passi di 0,5.
- **Cliente**, **Cantiere**, **Quotazione**: serve **almeno uno dei tre**. Ciascuno è un **combo box** con menu a tendina personalizzato, non un `datalist`:
  - all'apertura del campo mostra tutti i valori esistenti con il numero di pacchetti; mentre si scrive filtra per sottostringa, senza distinzione tra maiuscole e minuscole, mettendo prima i nomi che iniziano con il testo digitato;
  - **Cantiere** mostra solo i cantieri del cliente scelto (intestazione "Di …"), oppure tutti se il cliente è vuoto o nuovo;
  - **Quotazione** mostra le quotazioni filtrate per cliente e cantiere;
  - scelto un cliente, il cursore passa al cantiere, poi alla quotazione;
  - se scegli un cantiere che appartiene a un solo cliente e il cliente è vuoto, il cliente si compila da solo;
  - si può sempre scrivere un nome nuovo, che viene creato in anagrafica al salvataggio;
  - tastiera: frecce su e giù, Invio per scegliere, Esc per chiudere.
- **Note**, facoltative.
- **Campioni nel pacchetto** (facoltativo): un elenco di schede. Ogni scheda ha i menu **Specie legnosa\***, **Scelta\***, **Finitura 1–4**, **Quantità** (minimo 1) e il pulsante "Rimuovi". Pulsanti **+ Aggiungi campione** e **Prendi dal magazzino campioni**:
  - quest'ultimo apre l'elenco degli articoli presenti in giacenza, con ricerca per specie, scelta o finitura e, per ciascuno, i pezzi disponibili e i ripiani;
  - un clic aggiunge l'articolo con quantità 1; se è già nel pacchetto, ne aumenta la quantità;
  - **il magazzino non viene modificato.**
- **Ripiano**: "Consigliato automaticamente" oppure un ripiano scelto, sul quale si cerca la posizione.
- **Suggerimento in tempo reale**: mentre si compila, sul ripiano compare un rettangolo tratteggiato con la scritta "qui", e il pannello mostra *"Consigliato: R02, 20 cm da sinistra, 0 cm dal fronte (ruotato)"*, con la nota "Vicino agli altri pacchetti dello stesso cliente o cantiere" quando serve. Il ripiano visualizzato passa da solo a quello consigliato. Se non c'è spazio, compare il messaggio con il pulsante **+ Nuovo ripiano**.
- **Salva nella posizione consigliata**. Dopo il salvataggio si apre il dettaglio del nuovo pacchetto, che lampeggia sul ripiano.

**Dettaglio pacchetto:**

- Mostra codice, ripiano, posizione e data di inserimento; i campi sono modificabili.
- I campioni sono mostrati come schede di sola lettura:

  ```
  Campione 1                              3 pz
  Specie legnosa: ROVERE EUROPEO (QUERCUS)
  Scelta: Natura
  Finitura: Spazzolato, Olio
  ```

  Le finiture presenti sono unite con ", " **senza lasciare buchi**; la riga "Finitura" non compare se non ce ne sono. Il pulsante **Modifica campioni** riporta i menu.
- Azioni: **Salva modifiche**, **Ruota 90°** (se ruotato non entra nella posizione attuale, lo si sposta nel punto libero più vicino sullo stesso ripiano), **Sposta in posizione consigliata**, **Sposta su un altro ripiano**, **Ritira (consegnato)** (resta in archivio e si trova con la ricerca), **Rimetti sullo scaffale** (per i ritirati), **Elimina** (solo admin, conferma in due tempi).
- Le modifiche non salvate **non si perdono** se arriva un aggiornamento in tempo reale da un collega.

### 5.5 Sezione Campioni (magazzino)

**Nuovi campioni:**

- **Specie legnosa\***, **Scelta\***, **Finitura 1–4** (menu dagli Elenchi), **N. di pezzi\***, **Larghezza** e **profondità** dell'ingombro sullo scaffale, **Note**.
- **Controllo doppioni**: se esiste già una giacenza dello **stesso articolo**, cioè stessa specie, scelta e finiture 1–4, compare un avviso arancione *"Questo campione è già in magazzino"* con l'elenco "M01 · 10 pz · C-0003". Per ciascuno:
  - **Mostra**: apre il ripiano e fa lampeggiare la giacenza, senza chiudere il modulo;
  - **Aggiungi i pezzi qui**: somma i pezzi alla giacenza esistente e chiude il modulo;
  - oppure si salva normalmente: la posizione consigliata è **accanto** alla giacenza uguale.
- Il dettaglio di una giacenza funziona come quello del pacchetto. Il pulsante "Ritira" diventa **Togli dal magazzino**. Anche nella modifica l'avviso segnala se la combinazione coincide con un'altra giacenza.
- Colore degli elementi in base alla **specie**.

### 5.6 Ricerca

- Una sola barra di ricerca per la sezione aperta. Nei Controcampioni cerca in cliente, cantiere, quotazione, codice e campioni contenuti (specie, scelta, finiture). Nel magazzino cerca in specie, scelta, finiture e codice.
- Mentre si scrive, gli elementi che non corrispondono si attenuano. Il pannello mostra i risultati (fino a 40): etichetta, ripiano, posizione, codice, e per i ritirati la data di ritiro. Un clic apre il ripiano e il dettaglio, e l'elemento **lampeggia tre volte**. Invio nella barra porta al primo risultato.
- Per la ricerca si usano indici trigram (`pg_trgm`) oppure una vista con testo concatenato.

### 5.7 Elenchi (anagrafiche)

- Una pagina o pannello con sei sezioni: Specie legnosa, Scelta, Finitura 1, 2, 3, 4. Ognuna mostra le voci come "pillole" ordinate alfabeticamente, un campo "Nuova voce" (si aggiunge con Invio) e la disattivazione con × e conferma.
- I nomi doppi, senza distinzione di maiuscole, vengono rifiutati con un messaggio.
- Una voce usata da articoli **non si cancella**: si **disattiva** e sparisce dai menu, ma resta sui dati esistenti.

### 5.8 Dati

- **Esporta Excel (CSV)** della sezione aperta: separatore `;`, BOM UTF-8, una riga per elemento. Nei Controcampioni la colonna "Campioni" è in forma testuale, per esempio `3× Rovere · Natura · Spazzolato | 1× Noce · Natura`.
- **Storico** (admin e ufficio): elenco delle ultime modifiche da `registro_modifiche`, con utente, data, elemento e cosa è cambiato.
- Il backup è affidato a Supabase (backup giornalieri del piano). L'import dal prototipo si fa una volta sola con lo script del cap. 10, non dall'interfaccia.

---

## 6. Algoritmi (in `src/lib/geometry.ts` e `colors.ts`, con test unitari)

Tipi: `Rect = { x, y, w, d }` in cm. `Shelf = { id, W, D }`. Elementi attivi = `stato = 'a_scaffale'`.

### 6.1 Sovrapposizione e contenimento

```ts
const EPS = 0.01;
overlap(a, b) = a.x < b.x + b.w - EPS && a.x + a.w > b.x + EPS
             && a.y < b.y + b.d - EPS && a.y + a.d > b.y + EPS;
fits(shelf, r, others) = r.x >= -EPS && r.y >= -EPS
                      && r.x + r.w <= shelf.W + EPS && r.y + r.d <= shelf.D + EPS
                      && !others.some(o => overlap(r, o));
```

Toccarsi **non** è sovrapporsi, come gli intervalli semiaperti del vincolo nel database.

### 6.2 Posizione consigliata — `suggest(item, shelves, items, onlyShelf?)`

1. Si provano entrambe le orientazioni, `(w, d)` e `(d, w)`, se diverse e se entrano nel ripiano.
2. **Posizioni candidate** per ogni ripiano e orientazione:
   - `xs = {0, W − w} ∪ {o.x + o.w, o.x − w per ogni elemento o del ripiano}`;
   - `ys = {0, D − d} ∪ {o.y + o.d, o.y − d}`;
   - si scartano quelle che non rispettano `fits`.
3. **Elementi correlati**:
   - Controcampioni: pacchetti attivi con lo **stesso cliente** o lo **stesso cantiere**, senza distinzione di maiuscole.
   - Campioni: giacenze dello **stesso articolo**; se non ce ne sono, giacenze della **stessa specie**.
4. **Punteggio** (vince il più basso):
   - con elementi correlati: `min su r ∈ correlati di [ distanza(centro candidato, centro r) + |indice ripiano − indice ripiano di r| × 90 ] × 1000 + x`;
   - senza: `indice ripiano × 10⁷ + y × 1000 + x`, cioè riempimento dal fronte verso il fondo, da sinistra a destra, ripiano per ripiano.
5. Il risultato è `{ shelf, x, y, w, d, ruotato, vicino }` oppure `null`. Se è `null`: "Troppo grande per il ripiano" quando l'elemento non entra in nessun ripiano vuoto, altrimenti "Non c'è spazio libero" con il pulsante + Nuovo ripiano.

### 6.3 Trascinamento a muro — `wallSlide(prev, target, others, shelf)`

Partendo dall'ultima posizione valida `(x, y)` e dalla posizione desiderata `(tx, ty)`, già arrotondata al cm e limitata ai bordi del ripiano:

1. **Asse x**, con l'elemento alla sua `y` attuale. Si considerano solo gli ostacoli che si sovrappongono in y.
   - Se `tx > x`: `tx = min(tx, o.x − w)` per gli ostacoli con `o.x ≥ x + w`.
   - Se `tx < x`: `tx = max(tx, o.x + o.w)` per gli ostacoli con `o.x + o.w ≤ x`.
   - Si fissa `x = tx`.
2. **Asse y**, con la nuova `x`, stesso procedimento con `ty`.
3. Se il risultato non rispetta `fits`, l'elemento resta all'ultima posizione valida.

### 6.4 Rotazione

Si scambiano `w` e `d` nella stessa posizione, se c'è spazio. Altrimenti si usa `suggest` limitato al ripiano attuale, accettando solo risultati ruotati.

### 6.5 Codici

Li genera il database: `R01…`, `M01…` tramite `crea_ripiano`, e `P-0001`, `C-0001` tramite sequenze. L'app **non** calcola mai codici.

### 6.6 Colori degli elementi

- Palette di **20 pastelli**, in quest'ordine:
  `#ffbcb5 #81c6a4 #d9c5ff #d3ae75 #8de0f4 #df9eb9 #bfdda2 #9cb3eb #ffc0a3 #72c6b9 #eabff4 #c3b575 #99dbff #e59ea5 #a9e1b4 #b1ace8 #f8c696 #6dc5cc #f8bce2 #afbc7d`
- **Chiave di colore**: Controcampioni = cliente, altrimenti cantiere, altrimenti quotazione. Campioni = specie.
- Ogni chiave ha un **indice globale** in ordine di primo inserimento (`created_at` minimo): colore base `palette[indice mod 20]`.
- **Sullo stesso ripiano due chiavi diverse non hanno mai lo stesso colore**: si ordinano le chiavi del ripiano per indice globale e, se il colore base è già usato sul ripiano, si prende il successivo libero.
- I calcoli si memorizzano con `useMemo` e si rifanno solo quando cambiano i dati.

---

## 7. Tempo reale e lavoro in più persone

- Ci si iscrive a Supabase Realtime (`postgres_changes`) sulle tabelle del cap. 4.2. A ogni evento si aggiorna la cache di TanStack Query.
- **Non si ridisegna mai il modulo aperto** quando arrivano dati da un collega: si aggiornano solo il ripiano e il riquadro del suggerimento. I campi in fase di modifica non vengono toccati.
- Durante un trascinamento gli aggiornamenti si accodano e si applicano al rilascio.
- I salvataggi sono ottimistici e si annullano se il database rifiuta. Gli errori si mostrano come toast in italiano: tradurre i codici Postgres, per esempio violazione di esclusione → "Lo spazio è già occupato", unicità → "Esiste già", `42501` → "Non hai i permessi per questa operazione".

---

## 8. Sicurezza

- Nel frontend si usa solo la **chiave anon/publishable**. La `service_role` serve solo allo script di import, in locale, da `.env.local` mai committato.
- Le iscrizioni pubbliche sono disattivate. Gli utenti li crea l'admin, dal pannello Supabase o da una pagina admin che chiama una Edge Function protetta.
- Tutti i testi che arrivano dai dati si mostrano come testo, mai come HTML (React lo fa già: non usare `dangerouslySetInnerHTML`).
- RLS su ogni tabella e test automatici dei permessi (cap. 4.3).
- Dati reali **mai** in repository, issue, pull request o prompt a Claude Code. Per sviluppare si usa `supabase/seed.sql` con dati inventati.

---

## 9. Grafica (design tokens)

Stile **minimal, pastello, ordinato**.

```css
:root {
  color-scheme: light dark;
  --page:  light-dark(#f5f4f1, #100f0d);
  --card:  light-dark(#ffffff, #1b1916);
  --panel: light-dark(#f3f1ed, #24211d);
  --line:  light-dark(#e6e2db, #322e29);
  --ink:   light-dark(#1d1b18, #eeeae3);
  --mute:  light-dark(#76706a, #a39b90);
  --bad:   #c1121f;
  --sec:   #7a5236;                       /* Controcampioni */
  --secs:  light-dark(#f4ebe3, #2c2119);  /* sfondo tenue della sezione */
  --sh: 0 1px 2px rgba(30,20,10,.05), 0 6px 24px rgba(30,20,10,.06);
}
.sezione-campioni {
  --sec:  #2f6b52;                        /* Campioni */
  --secs: light-dark(#e6f1eb, #16261e);
}
```

- **Font**: titoli in *Inter Tight* 600–700, testo in *Inter* 400–600 (Google Fonts), dimensione base 16 px.
- **Schede** (scaffale e pannello): sfondo `--card`, raggio 18 px, ombra `--sh`.
- **Pulsanti**: raggio 10 px; il pulsante principale è pieno nel colore `--sec`, gli altri bianchi con bordo `--line`.
- **Campi**: raggio 10 px; al focus il bordo prende il colore della sezione, con un alone di 3 px.
- **Selettore di sezione**: segmentato su sfondo `--panel`, la voce attiva bianca con ombra e un pallino del colore della sezione.
- **Ripiano**: sfondo `light-dark(#fbfaf8, #15130f)`, bordo 1,5 px `--line`, raggio 10 px, griglia ogni 10 cm con linee all'opacità 0,045, righello a sinistra, barra del fronte nel colore `--sec`.
- **Elementi**: raggio 6 px, bordo `rgba(0,0,0,.07)`, ombra leggera; selezionato con contorno di 2,5 px nel colore `--sec`; lampeggio con contorno rosso, tre volte.
- **Suggerimento**: rettangolo tratteggiato nel colore `--sec` con riempimento al 16%.
- **Avvisi**: suggerimento su sfondo `--secs` con filetto a sinistra nel colore `--sec`; errore su rosa tenue con filetto rosso; doppione su `#fff4e0` con filetto `#d08a00`.
- **Toast**: scuro, in basso al centro, raggio 12 px, scompare dopo 3,2 s.
- `prefers-reduced-motion`: nessuna animazione.
- Da evitare: testi in maiuscolo spaziato, emoji come icone, gradienti viola.

---

## 10. Import dei dati dal prototipo

Il prototipo su claude.ai esporta da **Dati → Backup completo (JSON)** un file con questa struttura:

```jsonc
{
  "shelves":  [{ "id": "R01", "num": 1, "nome": "", "w": 42, "d": 122, "created": 1797327431151 }],
  "packages": [{ "id": "P-0001", "w": 20, "d": 15, "shelf": "R01", "x": 0, "y": 0,
                 "cliente": "Rossi", "cantiere": "Via Roma", "quotazione": "Q-123", "note": "",
                 "campioni": [{ "specie": "ROVERE EUROPEO (QUERCUS)", "scelta": "Natura",
                                "f1": "Spazzolato", "f2": "", "f3": "", "f4": "", "n": 3 }],
                 "archived": false, "archivedAt": null, "created": 1797327500000 }],
  "mshelves": [{ "id": "M01", "num": 1, "nome": "", "w": 42, "d": 122, "created": 0 }],
  "stock":    [{ "id": "C-0001", "w": 30, "d": 20, "shelf": "M01", "x": 0, "y": 0,
                 "specie": "...", "scelta": "...", "f1": "...", "f2": "", "f3": "", "f4": "",
                 "n": 10, "note": "", "archived": false, "archivedAt": null, "created": 0 }],
  "voci":     [{ "id": "sp01", "t": "specie", "v": "ACERO CANADESE (ACER CANADENSIS)", "created": 0 }]
  // t: specie | scelta | f1 | f2 | f3 | f4
}
```

Note: `x` è la distanza dal bordo sinistro e `y` dal fronte, in cm; `w` e `d` sono larghezza e profondità; `created` e `archivedAt` sono millisecondi epoch.

Script `scripts/import-legacy.ts` (`npx tsx scripts/import-legacy.ts backup.json`), da eseguire **una sola volta** sulla produzione con la `service_role` letta da `.env.local`:

1. `voci` → `specie`, `scelte`, `finiture` (con il livello 1–4), saltando i doppioni senza distinguere le maiuscole.
2. Ogni valore di specie, scelta o finitura trovato nei pacchetti e nelle giacenze che non è negli elenchi → creato come voce.
3. `shelves` → `ripiani` sezione controcampioni; `mshelves` → sezione campioni. Si mantengono `numero`, `codice`, `nome` e le misure.
4. Clienti, cantieri e quotazioni ricavati dai pacchetti: cantiere collegato al cliente del pacchetto, quotazione collegata a cliente e cantiere del pacchetto.
5. `packages` → `pacchetti` **mantenendo il codice**; `campioni` → `pacchetto_contenuto` tramite `articolo_per(...)`, sommando le quantità dello stesso articolo.
6. `stock` → `giacenze` **mantenendo il codice**, con `pezzi = n`.
7. `archived = true` → `stato = 'ritirato'`, `ripiano_id`, `x_cm` e `y_cm` a null, `ritirato_at = archivedAt`.
8. Alla fine si allineano le sequenze: `setval('pacchetti_seq', max numero P-)` e `setval('giacenze_seq', max numero C-)`.
9. Report finale: quanti elementi importati e quanti scartati, con il motivo (per esempio una sovrapposizione).

Prima si prova lo script sul database **locale** con un backup di prova con dati inventati, poi in produzione dopo un backup di Supabase.

---

## 11. Test

- **Unitari (Vitest)** su `geometry.ts` e `colors.ts`, almeno questi casi:
  - due elementi che si toccano non si sovrappongono;
  - `suggest` mette un pacchetto dello stesso cliente accanto agli altri, lo ruota quando serve e restituisce `null` se non c'è spazio;
  - `wallSlide` si ferma a contatto, scorre lungo il lato e non attraversa mai un ostacolo;
  - sullo stesso ripiano non compaiono mai due colori uguali, fino a 20 chiavi;
  - la formattazione dei campioni non lascia buchi tra le finiture.
- **Database**: test SQL o script che verificano il vincolo di non sovrapposizione, i limiti del ripiano, l'unicità degli articoli e **tutte le regole RLS per ogni ruolo**.
- **End-to-end (Playwright)**, su Supabase locale con `seed.sql`:
  - login;
  - creazione di ripiano e pacchetto con suggerimento;
  - trascinamento a muro;
  - ricerca;
  - campioni presi dal magazzino, con giacenza invariata;
  - avviso doppione con "Aggiungi i pezzi qui";
  - ritiro e ripristino;
  - vista mobile a 390 px senza scorrimento orizzontale.
- **GitHub Actions** a ogni pull request: `npm ci`, lint, typecheck, Vitest, build, e se possibile Playwright con Supabase CLI in CI.

---

## 12. Contenuto suggerito per `CLAUDE.md`

```markdown
# Scaffale campioni — istruzioni per Claude

- Specifiche complete: docs/SPECIFICHE.md. Seguile; se qualcosa non è chiaro, chiedi prima di inventare.
- Interfaccia e messaggi in italiano. Misure in centimetri.
- Lavora SOLO sull'ambiente di sviluppo (Supabase locale). Non collegarti mai al progetto di produzione.
- Non usare né chiedere dati reali. Per provare usa supabase/seed.sql con dati inventati.
- Ogni modifica al database va in una NUOVA migrazione in supabase/migrations (mai modificare migrazioni già rilasciate).
  Dopo ogni migrazione: `supabase db reset` e test.
- Le regole di accesso stanno nel database (RLS). Ogni nuova tabella: RLS attiva + policy + test per ruolo.
- La logica geometrica (fits, wallSlide, suggest) sta in src/lib/geometry.ts ed è coperta da test Vitest.
- Prima di dire che un compito è finito: lint, typecheck, test e build devono passare.
- Commit piccoli con messaggi in italiano ("aggiunto controllo doppioni giacenze").
  Lavora su un branch, non su main. Non fare push né merge senza conferma.
- Mai committare .env, chiavi, backup reali.
```

---

## 13. Piano di lavoro a fasi (prompt per Claude Code)

Ogni fase si chiude con: prova in locale, commit, push sul branch, pull request, revisione, merge.

| Fase | Prompt da dare a Claude Code | Risultato da verificare |
|---|---|---|
| **1. Progetto** | "Crea il progetto Vite + React + TypeScript come da cap. 2 e 3, con ESLint, Prettier, Vitest, Playwright, TanStack Query, supabase-js. Inizializza Supabase CLI. Crea .env.example e .gitignore." | `npm run dev` funziona; `supabase start` funziona |
| **2. Database** | "Crea la migrazione iniziale dal cap. 4.2, completa tutte le policy RLS del cap. 4.3 e scrivi seed.sql con dati inventati: 3 ripiani per sezione, 10 pacchetti, 8 giacenze, elenchi di esempio, un utente per ruolo." | `supabase db reset` senza errori; test dei permessi verdi |
| **3. Logica** | "Implementa src/lib/geometry.ts e colors.ts dal cap. 6 con i test del cap. 11." | Vitest verde |
| **4. Login e layout** | "Login Supabase, intestazione, selettore di sezione, design tokens del cap. 9, tema chiaro e scuro." | Login per ruolo; grafica come da cap. 9 |
| **5. Ripiano** | "Vista del ripiano del cap. 5.2 (schede, righello, griglia, fronte, legenda, tooltip) e trascinamento a muro del cap. 5.3 con sposta_elemento." | Trascinamento senza sovrapposizioni, anche con due browser aperti |
| **6. Controcampioni** | "Modulo nuovo pacchetto e dettaglio del cap. 5.4, con combo box cliente/cantiere/quotazione, campioni contenuti, suggerimento e ritiro." | Flusso completo con dati finti |
| **7. Magazzino** | "Sezione Campioni del cap. 5.5 con controllo doppioni, Aggiungi i pezzi qui, e Prendi dal magazzino nei pacchetti." | Il magazzino non cambia quando prendi i campioni |
| **8. Ricerca, elenchi, dati** | "Ricerca del cap. 5.6, Elenchi del cap. 5.7, export CSV e storico del cap. 5.8." | Ricerca con lampeggio; CSV leggibile in Excel |
| **9. Tempo reale** | "Realtime del cap. 7 con protezione dei moduli aperti e messaggi d'errore tradotti." | Due utenti in contemporanea senza perdite di dati |
| **10. Import** | "Script di import del cap. 10, provato sul locale con un backup di prova." | Report di import corretto |
| **11. Rilascio** | "GitHub Actions del cap. 11 e istruzioni di deploy (frontend su Netlify/Vercel o server aziendale; migrazioni con `supabase db push` sul progetto di produzione)." | App in produzione con dati importati |

### Rilascio in produzione (ogni volta)

1. Backup del database di produzione dal pannello Supabase.
2. `supabase link --project-ref <produzione>` e poi `supabase db push`, che applica solo le migrazioni nuove.
3. Deploy del frontend dal branch `main`; le variabili d'ambiente di produzione si impostano sull'hosting.
4. Verifica rapida: login, apertura di un ripiano, ricerca.

---

## 14. Possibili sviluppi futuri

- Etichette con **codice a barre / QR** per ripiani e pacchetti, e scansione con la fotocamera del telefono per aprire subito un elemento.
- **Foto** dei campioni con Supabase Storage.
- Registro delle **consegne ai clienti**: quale campione è stato dato a chi e quando.
- Collegamento al gestionale per clienti e quotazioni.
- Misure diverse per gli scaffali di zone diverse: già previste nel database, basta esporle nell'interfaccia.
