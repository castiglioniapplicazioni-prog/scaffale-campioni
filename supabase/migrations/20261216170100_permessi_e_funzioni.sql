-- Scaffale campioni — permessi (cap. 4.3) e funzioni di scrittura usate dall'app.
--
-- | Ruolo     | Ripiani               | Pacchetti + contenuto           | Giacenze                       | Anagrafiche        | Clienti/cantieri/quot. | Utenti | Storico      |
-- | admin     | tutto                 | tutto                           | tutto                          | tutto (disattiva)  | tutto                  | ruoli  | legge        |
-- | ufficio   | legge, crea, rinomina | crea, modifica, ritira, sposta  | legge                          | legge, aggiunge    | crea, modifica         | —      | legge i propri |
-- | magazzino | legge, crea, rinomina | legge, sposta (solo posizione)  | crea, modifica, sposta, toglie | legge, aggiunge    | legge                  | —      | —            |
-- | lettura   | legge                 | legge                           | legge                          | legge              | legge                  | —      | —            |

-- ===================== Privilegi di base =====================
-- Nessun accesso per gli utenti non collegati; i collegati passano comunque dalle policy RLS.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- ===================== RLS su tutte le tabelle =====================
alter table public.profili             enable row level security;
alter table public.specie              enable row level security;
alter table public.scelte              enable row level security;
alter table public.finiture            enable row level security;
alter table public.articoli_campione   enable row level security;
alter table public.clienti             enable row level security;
alter table public.cantieri            enable row level security;
alter table public.quotazioni          enable row level security;
alter table public.ripiani             enable row level security;
alter table public.pacchetti           enable row level security;
alter table public.pacchetto_contenuto enable row level security;
alter table public.giacenze            enable row level security;
alter table public.registro_modifiche  enable row level security;

-- ----- Profili: ognuno legge il proprio, l'admin tutti; solo l'admin modifica -----
create policy profili_lettura on public.profili for select to authenticated
  using (id = auth.uid() or public.mio_ruolo() = 'admin');
create policy profili_modifica on public.profili for update to authenticated
  using (public.mio_ruolo() = 'admin') with check (public.mio_ruolo() = 'admin');

-- ----- Anagrafiche: tutti leggono; admin, ufficio, magazzino aggiungono; solo admin modifica/disattiva/elimina -----
do $$
declare t text;
begin
  foreach t in array array['specie', 'scelte', 'finiture'] loop
    execute format('create policy %1$s_lettura on public.%1$I for select to authenticated using (public.mio_ruolo() is not null)', t);
    execute format('create policy %1$s_inserimento on public.%1$I for insert to authenticated with check (public.mio_ruolo() in (''admin'',''ufficio'',''magazzino''))', t);
    execute format('create policy %1$s_modifica on public.%1$I for update to authenticated using (public.mio_ruolo() = ''admin'') with check (public.mio_ruolo() = ''admin'')', t);
    execute format('create policy %1$s_eliminazione on public.%1$I for delete to authenticated using (public.mio_ruolo() = ''admin'')', t);
  end loop;
end $$;

-- Gli articoli si creano solo tramite articolo_per (o insert diretta) da chi può scrivere pacchetti o giacenze
create policy articoli_lettura on public.articoli_campione for select to authenticated
  using (public.mio_ruolo() is not null);
create policy articoli_inserimento on public.articoli_campione for insert to authenticated
  with check (public.mio_ruolo() in ('admin', 'ufficio', 'magazzino'));
create policy articoli_eliminazione on public.articoli_campione for delete to authenticated
  using (public.mio_ruolo() = 'admin');

-- ----- Clienti, cantieri, quotazioni: tutti leggono; admin e ufficio creano e modificano; admin elimina -----
do $$
declare t text;
begin
  foreach t in array array['clienti', 'cantieri', 'quotazioni'] loop
    execute format('create policy %1$s_lettura on public.%1$I for select to authenticated using (public.mio_ruolo() is not null)', t);
    execute format('create policy %1$s_inserimento on public.%1$I for insert to authenticated with check (public.mio_ruolo() in (''admin'',''ufficio''))', t);
    execute format('create policy %1$s_modifica on public.%1$I for update to authenticated using (public.mio_ruolo() in (''admin'',''ufficio'')) with check (public.mio_ruolo() in (''admin'',''ufficio''))', t);
    execute format('create policy %1$s_eliminazione on public.%1$I for delete to authenticated using (public.mio_ruolo() = ''admin'')', t);
  end loop;
end $$;

-- ----- Ripiani: tutti leggono; admin, ufficio, magazzino creano e rinominano; solo admin elimina -----
create policy ripiani_lettura on public.ripiani for select to authenticated
  using (public.mio_ruolo() is not null);
create policy ripiani_inserimento on public.ripiani for insert to authenticated
  with check (public.mio_ruolo() in ('admin', 'ufficio', 'magazzino'));
create policy ripiani_modifica on public.ripiani for update to authenticated
  using (public.mio_ruolo() in ('admin', 'ufficio', 'magazzino'))
  with check (public.mio_ruolo() in ('admin', 'ufficio', 'magazzino'));
create policy ripiani_eliminazione on public.ripiani for delete to authenticated
  using (public.mio_ruolo() = 'admin');

-- Chi non è admin può solo rinominare un ripiano, e crearlo solo con le misure standard
create or replace function public.ripiani_solo_nome()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'admin' and auth.uid() is not null then
    if tg_op = 'INSERT' then
      if new.larghezza_cm <> 42 or new.profondita_cm <> 122 then
        raise exception 'Solo un amministratore può cambiare le misure dei ripiani' using errcode = '42501';
      end if;
    elsif (new.sezione, new.numero, new.codice, new.larghezza_cm, new.profondita_cm)
          is distinct from (old.sezione, old.numero, old.codice, old.larghezza_cm, old.profondita_cm) then
      raise exception 'Puoi solo rinominare il ripiano' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger ripiani_permessi before insert or update on public.ripiani
  for each row execute function public.ripiani_solo_nome();

-- ----- Pacchetti e contenuto: tutti leggono; admin e ufficio scrivono; solo admin elimina -----
create policy pacchetti_lettura on public.pacchetti for select to authenticated
  using (public.mio_ruolo() is not null);
create policy pacchetti_inserimento on public.pacchetti for insert to authenticated
  with check (public.mio_ruolo() in ('admin', 'ufficio'));
create policy pacchetti_modifica on public.pacchetti for update to authenticated
  using (public.mio_ruolo() in ('admin', 'ufficio')) with check (public.mio_ruolo() in ('admin', 'ufficio'));
create policy pacchetti_eliminazione on public.pacchetti for delete to authenticated
  using (public.mio_ruolo() = 'admin');

create policy contenuto_lettura on public.pacchetto_contenuto for select to authenticated
  using (public.mio_ruolo() is not null);
create policy contenuto_inserimento on public.pacchetto_contenuto for insert to authenticated
  with check (public.mio_ruolo() in ('admin', 'ufficio'));
create policy contenuto_modifica on public.pacchetto_contenuto for update to authenticated
  using (public.mio_ruolo() in ('admin', 'ufficio')) with check (public.mio_ruolo() in ('admin', 'ufficio'));
create policy contenuto_eliminazione on public.pacchetto_contenuto for delete to authenticated
  using (public.mio_ruolo() in ('admin', 'ufficio'));

-- ----- Giacenze: tutti leggono; admin e magazzino scrivono; solo admin elimina -----
create policy giacenze_lettura on public.giacenze for select to authenticated
  using (public.mio_ruolo() is not null);
create policy giacenze_inserimento on public.giacenze for insert to authenticated
  with check (public.mio_ruolo() in ('admin', 'magazzino'));
create policy giacenze_modifica on public.giacenze for update to authenticated
  using (public.mio_ruolo() in ('admin', 'magazzino')) with check (public.mio_ruolo() in ('admin', 'magazzino'));
create policy giacenze_eliminazione on public.giacenze for delete to authenticated
  using (public.mio_ruolo() = 'admin');

-- ----- Storico: admin legge tutto, ufficio legge le proprie modifiche; nessuno scrive a mano -----
create policy registro_lettura on public.registro_modifiche for select to authenticated
  using (public.mio_ruolo() = 'admin' or (public.mio_ruolo() = 'ufficio' and utente = auth.uid()));
revoke insert, update, delete on public.registro_modifiche from authenticated;

-- ===================== Funzioni di scrittura =====================

-- Spostamento (anche su un altro ripiano) e rotazione: unica via per il ruolo magazzino sui pacchetti.
create or replace function public.sposta_elemento(
  p_tabella text, p_id uuid, p_ripiano uuid, p_x numeric, p_y numeric, p_w numeric, p_d numeric
) returns void language plpgsql security definer set search_path = public as $$
declare r public.ruolo := public.mio_ruolo();
begin
  if p_tabella = 'pacchetti' then
    if r is null or r not in ('admin', 'ufficio', 'magazzino') then
      raise exception 'Permesso negato' using errcode = '42501';
    end if;
    update public.pacchetti set ripiano_id = p_ripiano, x_cm = p_x, y_cm = p_y,
           larghezza_cm = p_w, profondita_cm = p_d
     where id = p_id and stato = 'a_scaffale';
  elsif p_tabella = 'giacenze' then
    if r is null or r not in ('admin', 'magazzino') then
      raise exception 'Permesso negato' using errcode = '42501';
    end if;
    update public.giacenze set ripiano_id = p_ripiano, x_cm = p_x, y_cm = p_y,
           larghezza_cm = p_w, profondita_cm = p_d
     where id = p_id and stato = 'a_scaffale';
  else
    raise exception 'Tabella non valida' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Elemento non trovato o non sullo scaffale' using errcode = 'P0002';
  end if;
end $$;

-- Testo vuoto -> null
create or replace function public.testo_o_null(t text)
returns text language sql immutable set search_path = public as $$
  select nullif(trim(coalesce(t, '')), '')
$$;

-- Trova o crea cliente, cantiere e quotazione a partire dai nomi scritti nei combo box.
create or replace function public.risolvi_riferimenti(p jsonb, out o_cliente uuid, out o_cantiere uuid, out o_quotazione uuid)
language plpgsql security invoker set search_path = public as $$
declare n text;
begin
  -- Cliente
  o_cliente := nullif(p->>'cliente_id', '')::uuid;
  n := public.testo_o_null(p->>'cliente');
  if o_cliente is null and n is not null then
    select id into o_cliente from public.clienti where lower(trim(nome)) = lower(n);
    if o_cliente is null then
      insert into public.clienti (nome) values (n) returning id into o_cliente;
    end if;
  end if;
  -- Cantiere (legato al cliente)
  o_cantiere := nullif(p->>'cantiere_id', '')::uuid;
  n := public.testo_o_null(p->>'cantiere');
  if o_cantiere is null and n is not null then
    select id into o_cantiere from public.cantieri
     where lower(trim(nome)) = lower(n) and cliente_id is not distinct from o_cliente;
    if o_cantiere is null then
      insert into public.cantieri (cliente_id, nome) values (o_cliente, n) returning id into o_cantiere;
    end if;
  end if;
  -- Quotazione (numero unico)
  o_quotazione := nullif(p->>'quotazione_id', '')::uuid;
  n := public.testo_o_null(p->>'quotazione');
  if o_quotazione is null and n is not null then
    select id into o_quotazione from public.quotazioni where lower(trim(numero)) = lower(n);
    if o_quotazione is null then
      insert into public.quotazioni (numero, cliente_id, cantiere_id) values (n, o_cliente, o_cantiere)
      returning id into o_quotazione;
    end if;
  end if;
  if o_cliente is null and o_cantiere is null and o_quotazione is null then
    raise exception 'Serve almeno uno tra cliente, cantiere e quotazione' using errcode = 'check_violation';
  end if;
end $$;

-- Sostituisce il contenuto di un pacchetto. p_contenuto: [{specie_id, scelta_id, finitura1_id..4, quantita}]
create or replace function public.imposta_contenuto(p_pacchetto uuid, p_contenuto jsonb)
returns void language plpgsql security invoker set search_path = public as $$
declare c jsonb; a uuid;
begin
  delete from public.pacchetto_contenuto where pacchetto_id = p_pacchetto;
  for c in select * from jsonb_array_elements(coalesce(p_contenuto, '[]'::jsonb)) loop
    a := public.articolo_per(nullif(c->>'specie_id', '')::uuid, nullif(c->>'scelta_id', '')::uuid,
                             nullif(c->>'finitura1_id', '')::uuid, nullif(c->>'finitura2_id', '')::uuid,
                             nullif(c->>'finitura3_id', '')::uuid, nullif(c->>'finitura4_id', '')::uuid);
    insert into public.pacchetto_contenuto (pacchetto_id, articolo_id, quantita)
    values (p_pacchetto, a, greatest(1, coalesce((c->>'quantita')::int, 1)))
    on conflict (pacchetto_id, articolo_id) do update
      set quantita = public.pacchetto_contenuto.quantita + excluded.quantita;
  end loop;
end $$;

-- Crea (p_id null) o modifica un pacchetto, con riferimenti e contenuto, in una sola transazione.
-- Campi di p: larghezza_cm, profondita_cm, cliente(_id), cantiere(_id), quotazione(_id), note,
-- contenuto (se presente sostituisce il contenuto), e solo in creazione ripiano_id, x_cm, y_cm.
create or replace function public.salva_pacchetto(p_id uuid, p jsonb)
returns public.pacchetti language plpgsql security invoker set search_path = public as $$
declare rif record; riga public.pacchetti;
begin
  select * into rif from public.risolvi_riferimenti(p);
  if p_id is null then
    insert into public.pacchetti (ripiano_id, x_cm, y_cm, larghezza_cm, profondita_cm,
                                  cliente_id, cantiere_id, quotazione_id, note)
    values ((p->>'ripiano_id')::uuid, (p->>'x_cm')::numeric, (p->>'y_cm')::numeric,
            (p->>'larghezza_cm')::numeric, (p->>'profondita_cm')::numeric,
            rif.o_cliente, rif.o_cantiere, rif.o_quotazione, coalesce(p->>'note', ''))
    returning * into riga;
  else
    update public.pacchetti set
      larghezza_cm = coalesce((p->>'larghezza_cm')::numeric, larghezza_cm),
      profondita_cm = coalesce((p->>'profondita_cm')::numeric, profondita_cm),
      cliente_id = rif.o_cliente, cantiere_id = rif.o_cantiere, quotazione_id = rif.o_quotazione,
      note = coalesce(p->>'note', note)
    where id = p_id
    returning * into riga;
    if riga.id is null then
      raise exception 'Pacchetto non trovato o permesso negato' using errcode = '42501';
    end if;
  end if;
  if p ? 'contenuto' then
    perform public.imposta_contenuto(riga.id, p->'contenuto');
  end if;
  return riga;
end $$;

-- Crea (p_id null) o modifica una giacenza. Campi di p: specie_id, scelta_id, finitura1_id..4,
-- pezzi, larghezza_cm, profondita_cm, note, e solo in creazione ripiano_id, x_cm, y_cm.
create or replace function public.salva_giacenza(p_id uuid, p jsonb)
returns public.giacenze language plpgsql security invoker set search_path = public as $$
declare a uuid; riga public.giacenze;
begin
  a := public.articolo_per(nullif(p->>'specie_id', '')::uuid, nullif(p->>'scelta_id', '')::uuid,
                           nullif(p->>'finitura1_id', '')::uuid, nullif(p->>'finitura2_id', '')::uuid,
                           nullif(p->>'finitura3_id', '')::uuid, nullif(p->>'finitura4_id', '')::uuid);
  if p_id is null then
    insert into public.giacenze (ripiano_id, x_cm, y_cm, larghezza_cm, profondita_cm, articolo_id, pezzi, note)
    values ((p->>'ripiano_id')::uuid, (p->>'x_cm')::numeric, (p->>'y_cm')::numeric,
            (p->>'larghezza_cm')::numeric, (p->>'profondita_cm')::numeric,
            a, (p->>'pezzi')::int, coalesce(p->>'note', ''))
    returning * into riga;
  else
    update public.giacenze set
      larghezza_cm = coalesce((p->>'larghezza_cm')::numeric, larghezza_cm),
      profondita_cm = coalesce((p->>'profondita_cm')::numeric, profondita_cm),
      articolo_id = a,
      pezzi = coalesce((p->>'pezzi')::int, pezzi),
      note = coalesce(p->>'note', note)
    where id = p_id
    returning * into riga;
    if riga.id is null then
      raise exception 'Giacenza non trovata o permesso negato' using errcode = '42501';
    end if;
  end if;
  return riga;
end $$;

-- "Aggiungi i pezzi qui": somma in modo atomico
create or replace function public.aggiungi_pezzi(p_id uuid, p_pezzi int)
returns public.giacenze language plpgsql security invoker set search_path = public as $$
declare riga public.giacenze;
begin
  if p_pezzi is null or p_pezzi < 1 then
    raise exception 'Il numero di pezzi deve essere almeno 1' using errcode = 'check_violation';
  end if;
  update public.giacenze set pezzi = pezzi + p_pezzi where id = p_id and stato = 'a_scaffale'
  returning * into riga;
  if riga.id is null then
    raise exception 'Giacenza non trovata o permesso negato' using errcode = '42501';
  end if;
  return riga;
end $$;

-- Le funzioni nuove non sono eseguibili dagli utenti non collegati
revoke execute on all functions in schema public from anon, public;
grant execute on all functions in schema public to authenticated;
-- funzioni dei trigger: non servono via API
revoke execute on function public.nuovo_profilo(), public.tocca_aggiornamento(), public.controlla_limiti(),
  public.gestisci_ritiro(), public.controlla_misure_ripiano(), public.registra_modifica(), public.ripiani_solo_nome()
  from authenticated;

-- Le funzioni create in futuro da postgres non devono essere eseguibili da anon
alter default privileges in schema public revoke execute on functions from anon, public;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
