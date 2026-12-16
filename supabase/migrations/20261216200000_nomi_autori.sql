-- Elenco in Dati: chi ha inserito ogni campione / controcampione.
-- profili è leggibile solo dal proprietario e dall'admin (contiene anche cellulare e ruolo):
-- questa funzione espone a tutti gli utenti collegati solo id e nome.
create or replace function public.nomi_utenti()
returns table (id uuid, nome text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome from public.profili p where auth.uid() is not null;
$$;
revoke execute on function public.nomi_utenti() from public, anon;
grant execute on function public.nomi_utenti() to authenticated;
