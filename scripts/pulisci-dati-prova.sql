-- Toglie TUTTI i dati di prova (seed e test) dal database collegato.
-- Da eseguire una volta, prima di importare i dati reali:
--   supabase db query --remote -f scripts/pulisci-dati-prova.sql
-- Si rifiuta di partire se trova elementi creati da utenti che non sono di prova.

do $$
begin
  if exists (select 1 from public.pacchetti p join auth.users u on u.id = p.created_by where u.email not like '%@prova.test')
     or exists (select 1 from public.giacenze g join auth.users u on u.id = g.created_by where u.email not like '%@prova.test') then
    raise exception 'Ci sono elementi inseriti da utenti reali: pulizia annullata';
  end if;

  delete from public.pacchetto_contenuto;
  delete from public.pacchetti;
  delete from public.giacenze;
  delete from public.ripiani;
  delete from public.articoli_campione;
  delete from public.quotazioni;
  delete from public.cantieri;
  delete from public.clienti;
  delete from public.finiture;
  delete from public.scelte;
  delete from public.specie;
  delete from public.registro_modifiche;
  delete from auth.users where email like '%@prova.test';
  perform setval('public.pacchetti_seq', 1, false);
  perform setval('public.giacenze_seq', 1, false);
end $$;
