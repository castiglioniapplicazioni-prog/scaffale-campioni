-- Pacchetti "da ordinare" (richiesta dell'utente del 18/12/2026).
-- Un pacchetto può essere salvato senza posizione (stato 'da_ordinare') oppure prelevato dallo scaffale
-- con "Preleva": in entrambi i casi compare nell'elenco "Campioni da ordinare" finché non lo si rimette a posto.
-- Il vincolo pacchetti_stato_ck già esistente garantisce che solo 'a_scaffale' abbia una posizione.

-- Data del prelievo (null per i pacchetti nuovi mai posizionati)
alter table public.pacchetti add column prelevato_at timestamptz;

-- Le giacenze (sezione Campioni) non hanno lo stato "da ordinare"
alter table public.giacenze
  add constraint giacenze_no_da_ordinare_ck check (stato <> 'da_ordinare');

-- Data di prelievo gestita dal database: la si imposta quando un pacchetto passa dallo scaffale a "da ordinare"
create or replace function public.gestisci_prelievo()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.stato = 'da_ordinare' then
    if tg_op = 'INSERT' then
      new.prelevato_at := null;
    elsif old.stato = 'a_scaffale' then
      new.prelevato_at := now();
    else
      new.prelevato_at := old.prelevato_at;
    end if;
  else
    new.prelevato_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.gestisci_prelievo() from public, anon, authenticated;

create trigger pacchetti_prelievo before insert or update on public.pacchetti
  for each row execute function public.gestisci_prelievo();

-- salva_pacchetto: in creazione senza ripiano il pacchetto nasce "da ordinare"
create or replace function public.salva_pacchetto(p_id uuid, p jsonb)
returns public.pacchetti language plpgsql security invoker set search_path = public as $$
declare rif record; riga public.pacchetti;
begin
  select * into rif from public.risolvi_riferimenti(p);
  if p_id is null then
    insert into public.pacchetti (stato, ripiano_id, x_cm, y_cm, larghezza_cm, profondita_cm,
                                  cliente_id, cantiere_id, quotazione_id, note)
    values (case when nullif(p->>'ripiano_id', '') is null then 'da_ordinare' else 'a_scaffale' end::public.stato_elemento,
            nullif(p->>'ripiano_id', '')::uuid, (p->>'x_cm')::numeric, (p->>'y_cm')::numeric,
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

-- La vista va ricreata perché p.* includa la nuova colonna (stessa definizione di prima)
drop view public.v_pacchetti;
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
revoke all on public.v_pacchetti from anon, public;
grant select on public.v_pacchetti to authenticated;
