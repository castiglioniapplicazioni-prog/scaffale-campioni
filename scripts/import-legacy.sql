-- Funzioni temporanee usate da scripts/import-legacy.ts (cap. 10).
-- Vivono solo nella sessione dell'import (schema pg_temp): non restano nel database.

-- Trova o crea una voce degli elenchi (senza distinguere maiuscole). Testo vuoto -> null.
create or replace function pg_temp.voce(p_tab text, p_nome text, p_livello int default null)
returns uuid language plpgsql as $$
declare v uuid; n text := nullif(trim(coalesce(p_nome, '')), '');
begin
  if n is null then return null; end if;
  if p_tab = 'finiture' then
    select id into v from public.finiture where livello = p_livello and lower(trim(nome)) = lower(n);
    if v is null then
      insert into public.finiture (livello, nome) values (p_livello, n) returning id into v;
    end if;
  elsif p_tab = 'specie' then
    select id into v from public.specie where lower(trim(nome)) = lower(n);
    if v is null then insert into public.specie (nome) values (n) returning id into v; end if;
  else
    select id into v from public.scelte where lower(trim(nome)) = lower(n);
    if v is null then insert into public.scelte (nome) values (n) returning id into v; end if;
  end if;
  return v;
end $$;

-- Millisecondi epoch -> timestamptz (0 o assente -> adesso)
create or replace function pg_temp.ts(p jsonb)
returns timestamptz language sql as $$
  select case when p is null or jsonb_typeof(p) <> 'number' or (p #>> '{}')::numeric <= 0 then now()
              else to_timestamp((p #>> '{}')::numeric / 1000.0) end
$$;

-- Articolo da un oggetto con specie, scelta, f1..f4
create or replace function pg_temp.articolo(c jsonb)
returns uuid language plpgsql as $$
begin
  if nullif(trim(coalesce(c->>'specie', '')), '') is null or nullif(trim(coalesce(c->>'scelta', '')), '') is null then
    return null;
  end if;
  return public.articolo_per(
    pg_temp.voce('specie', c->>'specie'), pg_temp.voce('scelte', c->>'scelta'),
    pg_temp.voce('finiture', c->>'f1', 1), pg_temp.voce('finiture', c->>'f2', 2),
    pg_temp.voce('finiture', c->>'f3', 3), pg_temp.voce('finiture', c->>'f4', 4));
end $$;

create or replace function pg_temp.motivo(p_state text, p_msg text)
returns text language sql as $$
  select case p_state
    when '23P01' then 'si sovrappone a un altro elemento'
    when '23505' then 'esiste già (codice o nome doppio)'
    when '23503' then 'riferimento non valido'
    else p_msg end
$$;

create or replace function pg_temp.importa(j jsonb)
returns table (fase text, codice text, esito text, motivo text)
language plpgsql as $f$
#variable_conflict use_column
declare
  v jsonb; c jsonb; t text;
  rid uuid; cid uuid; caid uuid; qid uuid; aid uuid; nuovo uuid;
  archiviato boolean; num int;
  voci_prima int; voci_dopo int;
begin
  create temp table _rep (fase text, codice text, esito text, motivo text) on commit drop;
  select (select count(*) from public.specie) + (select count(*) from public.scelte) + (select count(*) from public.finiture)
    into voci_prima;

  -- 1. voci degli elenchi
  for v in select * from jsonb_array_elements(coalesce(j->'voci', '[]')) loop
    t := v->>'t';
    begin
      if t = 'specie' then perform pg_temp.voce('specie', v->>'v');
      elsif t = 'scelta' then perform pg_temp.voce('scelte', v->>'v');
      elsif t in ('f1', 'f2', 'f3', 'f4') then perform pg_temp.voce('finiture', v->>'v', substr(t, 2)::int);
      else insert into _rep values ('voci', v->>'v', 'scartato', 'tipo sconosciuto: ' || coalesce(t, ''));
      end if;
    exception when others then
      insert into _rep values ('voci', v->>'v', 'scartato', pg_temp.motivo(sqlstate, sqlerrm));
    end;
  end loop;

  -- 3. ripiani
  for v, t in
    select x, 'controcampioni' from jsonb_array_elements(coalesce(j->'shelves', '[]')) x
    union all
    select x, 'campioni' from jsonb_array_elements(coalesce(j->'mshelves', '[]')) x
  loop
    begin
      insert into public.ripiani (sezione, numero, codice, nome, larghezza_cm, profondita_cm, created_at)
      values (t::public.sezione, (v->>'num')::int, v->>'id', coalesce(v->>'nome', ''),
              coalesce((v->>'w')::numeric, 42), coalesce((v->>'d')::numeric, 122), pg_temp.ts(v->'created'));
      insert into _rep values ('ripiani', v->>'id', 'importato', null);
    exception when others then
      insert into _rep values ('ripiani', v->>'id', 'scartato', pg_temp.motivo(sqlstate, sqlerrm));
    end;
  end loop;

  -- 4-5. pacchetti con clienti, cantieri, quotazioni e campioni contenuti
  for v in select * from jsonb_array_elements(coalesce(j->'packages', '[]')) loop
    begin
      archiviato := coalesce((v->>'archived')::boolean, false);
      cid := null; caid := null; qid := null; rid := null;
      if nullif(trim(coalesce(v->>'cliente', '')), '') is not null then
        select id into cid from public.clienti where lower(trim(nome)) = lower(trim(v->>'cliente'));
        if cid is null then insert into public.clienti (nome) values (trim(v->>'cliente')) returning id into cid; end if;
      end if;
      if nullif(trim(coalesce(v->>'cantiere', '')), '') is not null then
        select id into caid from public.cantieri
         where lower(trim(nome)) = lower(trim(v->>'cantiere')) and cliente_id is not distinct from cid;
        if caid is null then
          insert into public.cantieri (cliente_id, nome) values (cid, trim(v->>'cantiere')) returning id into caid;
        end if;
      end if;
      if nullif(trim(coalesce(v->>'quotazione', '')), '') is not null then
        select id into qid from public.quotazioni where lower(trim(numero)) = lower(trim(v->>'quotazione'));
        if qid is null then
          insert into public.quotazioni (numero, cliente_id, cantiere_id) values (trim(v->>'quotazione'), cid, caid)
          returning id into qid;
        end if;
      end if;
      if not archiviato then
        select id into rid from public.ripiani where sezione = 'controcampioni' and codice = v->>'shelf';
        if rid is null then raise exception 'ripiano % non trovato', coalesce(v->>'shelf', '(vuoto)'); end if;
      end if;
      if cid is null and caid is null and qid is null then
        raise exception 'manca cliente, cantiere e quotazione';
      end if;
      insert into public.pacchetti (codice, ripiano_id, x_cm, y_cm, larghezza_cm, profondita_cm,
                                    cliente_id, cantiere_id, quotazione_id, note, stato, ritirato_at, created_at)
      values (v->>'id', rid,
              case when archiviato then null else (v->>'x')::numeric end,
              case when archiviato then null else (v->>'y')::numeric end,
              (v->>'w')::numeric, (v->>'d')::numeric, cid, caid, qid, coalesce(v->>'note', ''),
              case when archiviato then 'ritirato' else 'a_scaffale' end::public.stato_elemento,
              case when archiviato then pg_temp.ts(v->'archivedAt') end,
              pg_temp.ts(v->'created'))
      returning id into nuovo;
      for c in select * from jsonb_array_elements(coalesce(v->'campioni', '[]')) loop
        aid := pg_temp.articolo(c);
        if aid is null then
          insert into _rep values ('campioni', v->>'id', 'scartato', 'campione senza specie o scelta');
          continue;
        end if;
        insert into public.pacchetto_contenuto (pacchetto_id, articolo_id, quantita)
        values (nuovo, aid, greatest(1, coalesce((c->>'n')::int, 1)))
        on conflict (pacchetto_id, articolo_id) do update
          set quantita = public.pacchetto_contenuto.quantita + excluded.quantita;
      end loop;
      insert into _rep values ('pacchetti', v->>'id', 'importato', null);
    exception when others then
      insert into _rep values ('pacchetti', v->>'id', 'scartato', pg_temp.motivo(sqlstate, sqlerrm));
    end;
  end loop;

  -- 6. giacenze
  for v in select * from jsonb_array_elements(coalesce(j->'stock', '[]')) loop
    begin
      archiviato := coalesce((v->>'archived')::boolean, false);
      rid := null;
      aid := pg_temp.articolo(v);
      if aid is null then raise exception 'manca specie o scelta'; end if;
      if coalesce((v->>'n')::int, 0) < 1 then raise exception 'numero di pezzi non valido'; end if;
      if not archiviato then
        select id into rid from public.ripiani where sezione = 'campioni' and codice = v->>'shelf';
        if rid is null then raise exception 'ripiano % non trovato', coalesce(v->>'shelf', '(vuoto)'); end if;
      end if;
      insert into public.giacenze (codice, ripiano_id, x_cm, y_cm, larghezza_cm, profondita_cm,
                                   articolo_id, pezzi, note, stato, ritirato_at, created_at)
      values (v->>'id', rid,
              case when archiviato then null else (v->>'x')::numeric end,
              case when archiviato then null else (v->>'y')::numeric end,
              (v->>'w')::numeric, (v->>'d')::numeric, aid, (v->>'n')::int, coalesce(v->>'note', ''),
              case when archiviato then 'ritirato' else 'a_scaffale' end::public.stato_elemento,
              case when archiviato then pg_temp.ts(v->'archivedAt') end,
              pg_temp.ts(v->'created'));
      insert into _rep values ('giacenze', v->>'id', 'importato', null);
    exception when others then
      insert into _rep values ('giacenze', v->>'id', 'scartato', pg_temp.motivo(sqlstate, sqlerrm));
    end;
  end loop;

  -- 8. sequenze allineate ai codici importati
  select coalesce(max(substring(p.codice from '^P-(\d+)$')::int), 0) into num from public.pacchetti p;
  perform setval('public.pacchetti_seq', greatest(num, 1), num > 0);
  select coalesce(max(substring(g.codice from '^C-(\d+)$')::int), 0) into num from public.giacenze g;
  perform setval('public.giacenze_seq', greatest(num, 1), num > 0);

  select (select count(*) from public.specie) + (select count(*) from public.scelte) + (select count(*) from public.finiture)
    into voci_dopo;
  insert into _rep values ('voci', null, 'importato', (voci_dopo - voci_prima)::text || ' voci nuove negli elenchi');

  return query select r.fase, r.codice, r.esito, r.motivo from _rep r;
end $f$;
