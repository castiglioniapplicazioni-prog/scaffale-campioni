-- Scaffale campioni — schema iniziale (cap. 4.2 delle specifiche, rivisto e completato).
-- Le differenze rispetto alla bozza delle specifiche sono annotate in docs/DECISIONI.md.

-- ===================== Estensioni =====================
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ===================== Tipi =====================
create type public.sezione as enum ('controcampioni', 'campioni');
create type public.ruolo as enum ('admin', 'ufficio', 'magazzino', 'lettura');
create type public.stato_elemento as enum ('a_scaffale', 'ritirato');

-- ===================== Profili =====================
create table public.profili (
  id         uuid primary key references auth.users(id) on delete cascade,
  nome       text not null default '',
  ruolo      public.ruolo not null default 'lettura',
  created_at timestamptz not null default now()
);

-- Ruolo dell'utente collegato (usato nelle policy RLS). Null se non collegato.
create or replace function public.mio_ruolo()
returns public.ruolo language sql stable security definer set search_path = public as $$
  select ruolo from public.profili where id = auth.uid()
$$;

-- Crea il profilo quando l'amministratore crea un utente
create or replace function public.nuovo_profilo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profili (id, nome)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'nome', ''), new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.nuovo_profilo();

-- Colonne di servizio comuni
create or replace function public.tocca_aggiornamento()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

-- ===================== Anagrafiche =====================
create table public.specie (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  attivo boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index specie_nome_uq on public.specie (lower(trim(nome)));

create table public.scelte (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  attivo boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index scelte_nome_uq on public.scelte (lower(trim(nome)));

-- Finiture: un elenco per ciascuna posizione 1..4
create table public.finiture (
  id uuid primary key default gen_random_uuid(),
  livello smallint not null check (livello between 1 and 4),
  nome text not null check (length(trim(nome)) > 0),
  attivo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, livello)
);
create unique index finiture_nome_uq on public.finiture (livello, lower(trim(nome)));

-- Articolo campione = combinazione unica specie + scelta + finiture 1..4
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
  constraint articoli_combinazione_uq
    unique nulls not distinct (specie_id, scelta_id, finitura1_id, finitura2_id, finitura3_id, finitura4_id)
);

-- Restituisce l'articolo esistente o lo crea (sicuro anche con due utenti in contemporanea)
create or replace function public.articolo_per(
  p_specie uuid, p_scelta uuid,
  p_f1 uuid default null, p_f2 uuid default null, p_f3 uuid default null, p_f4 uuid default null
) returns uuid language plpgsql security invoker set search_path = public as $$
declare v uuid;
begin
  if p_specie is null or p_scelta is null then
    raise exception 'Specie legnosa e scelta sono obbligatorie' using errcode = 'not_null_violation';
  end if;
  select id into v from public.articoli_campione
   where specie_id = p_specie and scelta_id = p_scelta
     and finitura1_id is not distinct from p_f1 and finitura2_id is not distinct from p_f2
     and finitura3_id is not distinct from p_f3 and finitura4_id is not distinct from p_f4;
  if v is null then
    insert into public.articoli_campione (specie_id, scelta_id, finitura1_id, finitura2_id, finitura3_id, finitura4_id)
    values (p_specie, p_scelta, p_f1, p_f2, p_f3, p_f4)
    on conflict on constraint articoli_combinazione_uq do nothing
    returning id into v;
    if v is null then -- inserito in contemporanea da un altro utente
      select id into v from public.articoli_campione
       where specie_id = p_specie and scelta_id = p_scelta
         and finitura1_id is not distinct from p_f1 and finitura2_id is not distinct from p_f2
         and finitura3_id is not distinct from p_f3 and finitura4_id is not distinct from p_f4;
    end if;
  end if;
  return v;
end $$;

-- ===================== Clienti, cantieri, quotazioni =====================
create table public.clienti (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  created_at timestamptz not null default now()
);
create unique index clienti_nome_uq on public.clienti (lower(trim(nome)));

create table public.cantieri (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clienti(id) on delete restrict,
  nome text not null check (length(trim(nome)) > 0),
  created_at timestamptz not null default now()
);
create unique index cantieri_nome_uq on public.cantieri (cliente_id, lower(trim(nome))) nulls not distinct;

create table public.quotazioni (
  id uuid primary key default gen_random_uuid(),
  numero text not null check (length(trim(numero)) > 0),
  cliente_id uuid references public.clienti(id) on delete restrict,
  cantiere_id uuid references public.cantieri(id) on delete restrict,
  created_at timestamptz not null default now()
);
create unique index quotazioni_numero_uq on public.quotazioni (lower(trim(numero)));

-- Indici trigram per la ricerca (cap. 5.6)
create index clienti_nome_trgm on public.clienti using gin (nome extensions.gin_trgm_ops);
create index cantieri_nome_trgm on public.cantieri using gin (nome extensions.gin_trgm_ops);
create index quotazioni_numero_trgm on public.quotazioni using gin (numero extensions.gin_trgm_ops);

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
  updated_at timestamptz,
  updated_by uuid,
  unique (sezione, numero),
  unique (codice),
  unique (id, sezione)
);
create trigger ripiani_upd before update on public.ripiani
  for each row execute function public.tocca_aggiornamento();

-- Crea il prossimo ripiano della sezione (R01.. per controcampioni, M01.. per campioni)
create or replace function public.crea_ripiano(p_sezione public.sezione, p_nome text default '')
returns public.ripiani language plpgsql security invoker set search_path = public as $$
declare n int; r public.ripiani;
begin
  perform pg_advisory_xact_lock(hashtext('ripiani_' || p_sezione::text));
  select coalesce(max(numero), 0) + 1 into n from public.ripiani where sezione = p_sezione;
  insert into public.ripiani (sezione, numero, codice, nome)
  values (p_sezione, n,
          (case when p_sezione = 'controcampioni' then 'R' else 'M' end) || lpad(n::text, 2, '0'),
          coalesce(trim(p_nome), ''))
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
  updated_at timestamptz,
  updated_by uuid,
  foreign key (ripiano_id, sezione) references public.ripiani(id, sezione) on delete restrict,
  constraint pacchetti_riferimento_ck
    check (cliente_id is not null or cantiere_id is not null or quotazione_id is not null),
  constraint pacchetti_stato_ck
    check ((stato = 'a_scaffale') = (ripiano_id is not null and x_cm is not null and y_cm is not null)),
  check (x_cm is null or x_cm >= 0),
  check (y_cm is null or y_cm >= 0),
  -- nessuna sovrapposizione sullo stesso ripiano (intervalli semiaperti: toccarsi è permesso)
  constraint pacchetti_no_sovrapposizioni exclude using gist (
    ripiano_id with =,
    numrange(x_cm, x_cm + larghezza_cm, '[)') with &&,
    numrange(y_cm, y_cm + profondita_cm, '[)') with &&
  ) where (ripiano_id is not null)
);
create index pacchetti_ripiano_idx on public.pacchetti (ripiano_id);
create index pacchetti_cliente_idx on public.pacchetti (cliente_id);
create index pacchetti_cantiere_idx on public.pacchetti (cantiere_id);
create index pacchetti_quotazione_idx on public.pacchetti (quotazione_id);

create table public.pacchetto_contenuto (
  pacchetto_id uuid not null references public.pacchetti(id) on delete cascade,
  articolo_id  uuid not null references public.articoli_campione(id) on delete restrict,
  quantita int not null check (quantita > 0),
  primary key (pacchetto_id, articolo_id)
);
create index pacchetto_contenuto_articolo_idx on public.pacchetto_contenuto (articolo_id);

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
  updated_at timestamptz,
  updated_by uuid,
  foreign key (ripiano_id, sezione) references public.ripiani(id, sezione) on delete restrict,
  constraint giacenze_stato_ck
    check ((stato = 'a_scaffale') = (ripiano_id is not null and x_cm is not null and y_cm is not null)),
  check (x_cm is null or x_cm >= 0),
  check (y_cm is null or y_cm >= 0),
  constraint giacenze_no_sovrapposizioni exclude using gist (
    ripiano_id with =,
    numrange(x_cm, x_cm + larghezza_cm, '[)') with &&,
    numrange(y_cm, y_cm + profondita_cm, '[)') with &&
  ) where (ripiano_id is not null)
);
create index giacenze_ripiano_idx on public.giacenze (ripiano_id);
create index giacenze_articolo_idx on public.giacenze (articolo_id);

-- L'elemento deve stare dentro il ripiano
create or replace function public.controlla_limiti()
returns trigger language plpgsql set search_path = public as $$
declare r public.ripiani;
begin
  if new.ripiano_id is null then return new; end if;
  select * into r from public.ripiani where id = new.ripiano_id;
  if not found then return new; end if; -- ci pensa la chiave esterna
  if new.x_cm + new.larghezza_cm > r.larghezza_cm or new.y_cm + new.profondita_cm > r.profondita_cm then
    raise exception 'L''elemento esce dal ripiano %', r.codice using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- Data di ritiro gestita dal database
create or replace function public.gestisci_ritiro()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.stato = 'ritirato' then
    if tg_op = 'INSERT' or old.stato is distinct from 'ritirato' then
      new.ritirato_at := coalesce(new.ritirato_at, now());
    end if;
  else
    new.ritirato_at := null;
  end if;
  return new;
end $$;

create trigger pacchetti_limiti before insert or update on public.pacchetti
  for each row execute function public.controlla_limiti();
create trigger giacenze_limiti before insert or update on public.giacenze
  for each row execute function public.controlla_limiti();
create trigger pacchetti_ritiro before insert or update on public.pacchetti
  for each row execute function public.gestisci_ritiro();
create trigger giacenze_ritiro before insert or update on public.giacenze
  for each row execute function public.gestisci_ritiro();
create trigger pacchetti_upd before update on public.pacchetti
  for each row execute function public.tocca_aggiornamento();
create trigger giacenze_upd before update on public.giacenze
  for each row execute function public.tocca_aggiornamento();

-- Un ripiano non si può rimpicciolire se qualche elemento ne uscirebbe
create or replace function public.controlla_misure_ripiano()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.larghezza_cm < old.larghezza_cm or new.profondita_cm < old.profondita_cm then
    if exists (select 1 from public.pacchetti p where p.ripiano_id = new.id
                 and (p.x_cm + p.larghezza_cm > new.larghezza_cm or p.y_cm + p.profondita_cm > new.profondita_cm))
       or exists (select 1 from public.giacenze g where g.ripiano_id = new.id
                 and (g.x_cm + g.larghezza_cm > new.larghezza_cm or g.y_cm + g.profondita_cm > new.profondita_cm)) then
      raise exception 'Alcuni elementi uscirebbero dal ripiano %', new.codice using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
create trigger ripiani_misure before update on public.ripiani
  for each row execute function public.controlla_misure_ripiano();

-- ===================== Storico modifiche =====================
create table public.registro_modifiche (
  id bigserial primary key,
  tabella text not null,
  record_id text not null,
  azione text not null check (azione in ('INSERT', 'UPDATE', 'DELETE')),
  prima jsonb,
  dopo jsonb,
  utente uuid default auth.uid(),
  quando timestamptz not null default now()
);
create index registro_quando_idx on public.registro_modifiche (quando desc);
create index registro_utente_idx on public.registro_modifiche (utente, quando desc);

create or replace function public.registra_modifica()
returns trigger language plpgsql security definer set search_path = public as $$
declare riga jsonb;
begin
  riga := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  -- un UPDATE che non cambia niente non si registra
  if tg_op = 'UPDATE' and to_jsonb(old) - 'updated_at' - 'updated_by' = to_jsonb(new) - 'updated_at' - 'updated_by' then
    return new;
  end if;
  insert into public.registro_modifiche (tabella, record_id, azione, prima, dopo)
  values (tg_table_name,
          coalesce(riga->>'id', riga->>'pacchetto_id'),
          tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create trigger reg_ripiani    after insert or update or delete on public.ripiani             for each row execute function public.registra_modifica();
create trigger reg_pacchetti  after insert or update or delete on public.pacchetti           for each row execute function public.registra_modifica();
create trigger reg_contenuto  after insert or update or delete on public.pacchetto_contenuto for each row execute function public.registra_modifica();
create trigger reg_giacenze   after insert or update or delete on public.giacenze            for each row execute function public.registra_modifica();
create trigger reg_specie     after insert or update or delete on public.specie              for each row execute function public.registra_modifica();
create trigger reg_scelte     after insert or update or delete on public.scelte              for each row execute function public.registra_modifica();
create trigger reg_finiture   after insert or update or delete on public.finiture            for each row execute function public.registra_modifica();
create trigger reg_clienti    after insert or update or delete on public.clienti             for each row execute function public.registra_modifica();
create trigger reg_cantieri   after insert or update or delete on public.cantieri            for each row execute function public.registra_modifica();
create trigger reg_quotazioni after insert or update or delete on public.quotazioni          for each row execute function public.registra_modifica();
create trigger reg_profili    after update on public.profili                                 for each row execute function public.registra_modifica();

-- ===================== Viste di lettura =====================
create view public.v_articoli with (security_invoker = true) as
select a.id, s.nome as specie, sc.nome as scelta,
       f1.nome as finitura1, f2.nome as finitura2, f3.nome as finitura3, f4.nome as finitura4,
       a.specie_id, a.scelta_id, a.finitura1_id, a.finitura2_id, a.finitura3_id, a.finitura4_id,
       s.created_at as specie_created_at
from public.articoli_campione a
join public.specie s on s.id = a.specie_id
join public.scelte sc on sc.id = a.scelta_id
left join public.finiture f1 on f1.id = a.finitura1_id
left join public.finiture f2 on f2.id = a.finitura2_id
left join public.finiture f3 on f3.id = a.finitura3_id
left join public.finiture f4 on f4.id = a.finitura4_id;

-- Testo di un articolo per la ricerca: "specie scelta finitura1 ..."
create or replace function public.testo_articolo(a public.v_articoli)
returns text language sql immutable set search_path = public as $$
  select concat_ws(' ', a.specie, a.scelta, a.finitura1, a.finitura2, a.finitura3, a.finitura4)
$$;

-- Pacchetti con nomi e testo concatenato per la ricerca
create view public.v_pacchetti with (security_invoker = true) as
select p.*, r.codice as ripiano_codice,
       c.nome as cliente, ca.nome as cantiere, q.numero as quotazione,
       c.created_at as cliente_created_at, ca.created_at as cantiere_created_at, q.created_at as quotazione_created_at,
       lower(concat_ws(' ', p.codice, c.nome, ca.nome, q.numero, p.note,
         (select string_agg(public.testo_articolo(va), ' ')
            from public.pacchetto_contenuto pc join public.v_articoli va on va.id = pc.articolo_id
           where pc.pacchetto_id = p.id))) as testo_ricerca
from public.pacchetti p
left join public.ripiani r on r.id = p.ripiano_id
left join public.clienti c on c.id = p.cliente_id
left join public.cantieri ca on ca.id = p.cantiere_id
left join public.quotazioni q on q.id = p.quotazione_id;

-- Giacenze con articolo e testo concatenato per la ricerca
create view public.v_giacenze with (security_invoker = true) as
select g.*, r.codice as ripiano_codice,
       va.specie, va.scelta, va.finitura1, va.finitura2, va.finitura3, va.finitura4,
       va.specie_id, va.scelta_id, va.finitura1_id, va.finitura2_id, va.finitura3_id, va.finitura4_id,
       va.specie_created_at,
       lower(concat_ws(' ', g.codice, public.testo_articolo(va), g.note)) as testo_ricerca
from public.giacenze g
join public.v_articoli va on va.id = g.articolo_id
left join public.ripiani r on r.id = g.ripiano_id;

-- Contenuto dei pacchetti con i nomi
create view public.v_contenuto with (security_invoker = true) as
select pc.pacchetto_id, pc.articolo_id, pc.quantita,
       va.specie, va.scelta, va.finitura1, va.finitura2, va.finitura3, va.finitura4,
       va.specie_id, va.scelta_id, va.finitura1_id, va.finitura2_id, va.finitura3_id, va.finitura4_id
from public.pacchetto_contenuto pc
join public.v_articoli va on va.id = pc.articolo_id;

-- Clienti, cantieri e quotazioni con il numero di pacchetti a scaffale (per i combo box)
create view public.v_clienti with (security_invoker = true) as
select c.*, (select count(*) from public.pacchetti p where p.cliente_id = c.id and p.stato = 'a_scaffale')::int as n_pacchetti
from public.clienti c;
create view public.v_cantieri with (security_invoker = true) as
select ca.*, (select count(*) from public.pacchetti p where p.cantiere_id = ca.id and p.stato = 'a_scaffale')::int as n_pacchetti
from public.cantieri ca;
create view public.v_quotazioni with (security_invoker = true) as
select q.*, (select count(*) from public.pacchetti p where p.quotazione_id = q.id and p.stato = 'a_scaffale')::int as n_pacchetti
from public.quotazioni q;

-- ===================== Realtime =====================
alter publication supabase_realtime add table
  public.ripiani, public.pacchetti, public.pacchetto_contenuto, public.giacenze, public.articoli_campione,
  public.specie, public.scelte, public.finiture, public.clienti, public.cantieri, public.quotazioni;
