-- Utenti identificati dal numero di cellulare.
-- In Supabase Auth ogni utente ha un'email tecnica <cellulare>@utenti.invalid (dominio riservato, nessuna email
-- viene mai inviata): così l'accesso con cellulare e password non richiede un servizio SMS.

alter table public.profili add column telefono text;
alter table public.profili add constraint profili_telefono_ck check (telefono is null or telefono ~ '^[0-9]{6,15}$');
create unique index profili_telefono_uq on public.profili (telefono);

-- Il profilo prende nome e cellulare dai metadati dell'utente o, in mancanza, dall'email tecnica
create or replace function public.nuovo_profilo()
returns trigger language plpgsql security definer set search_path = public as $$
declare tel text;
begin
  tel := nullif(new.raw_user_meta_data->>'telefono', '');
  if tel is null and new.email like '%@utenti.invalid' then
    tel := split_part(new.email, '@', 1);
  end if;
  insert into public.profili (id, nome, telefono)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'nome', ''), tel, new.email, ''),
          tel)
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.nuovo_profilo() from authenticated, anon, public;
