-- Scaffale campioni — dati di prova, TUTTI INVENTATI.
-- Non contiene dati reali né password: la password degli utenti di prova viene passata da
-- scripts/seed-dev.ts (impostazione "seed.password", letta da TEST_USERS_PASSWORD in .env.local).
-- Si toglie tutto con scripts/pulisci-dati-prova.sql prima di caricare i dati reali.

do $$
declare
  pw text := current_setting('seed.password', true);
  u record;
  uid uuid;
  sp record;
  r1 uuid; r2 uuid; r3 uuid; m1 uuid; m2 uuid; m3 uuid;
begin
  if pw is null or length(pw) < 10 then
    raise exception 'Manca la password degli utenti di prova (seed.password, almeno 10 caratteri)';
  end if;
  if exists (select 1 from public.ripiani) or exists (select 1 from public.specie) then
    raise exception 'Il database contiene già dei dati: il seed si carica solo su un database vuoto';
  end if;

  -- ===================== Utenti di prova, uno per ruolo =====================
  for u in select * from (values
      ('admin@prova.test', 'Anna Amministratrice', 'admin'),
      ('ufficio@prova.test', 'Ugo Ufficio', 'ufficio'),
      ('magazzino@prova.test', 'Mara Magazzino', 'magazzino'),
      ('lettura@prova.test', 'Luca Lettura', 'lettura')) as t(email, nome, ruolo)
  loop
    select id into uid from auth.users where email = u.email;
    if uid is not null then
      -- utente di prova già presente: si aggiornano solo password e ruolo
      update auth.users set encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf')) where id = uid;
      update public.profili set nome = u.nome, ruolo = u.ruolo::public.ruolo where id = uid;
      continue;
    end if;
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', u.email,
            extensions.crypt(pw, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', jsonb_build_object('nome', u.nome), now(), now(),
            '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text,
            jsonb_build_object('sub', uid::text, 'email', u.email, 'email_verified', true),
            'email', now(), now(), now());
    update public.profili set nome = u.nome, ruolo = u.ruolo::public.ruolo where id = uid;
  end loop;

  -- ===================== Elenchi =====================
  insert into public.specie (nome) values
    ('ROVERE EUROPEO (QUERCUS)'), ('NOCE AMERICANO (JUGLANS NIGRA)'), ('ACERO CANADESE (ACER SACCHARUM)'),
    ('FRASSINO (FRAXINUS)'), ('TEAK (TECTONA GRANDIS)'), ('OLMO (ULMUS)');
  insert into public.scelte (nome) values ('Natura'), ('Rustica'), ('Select'), ('Prima'), ('Nodata');
  insert into public.finiture (livello, nome) values
    (1, 'Spazzolato'), (1, 'Piallato a mano'), (1, 'Levigato'), (1, 'Segato'),
    (2, 'Olio'), (2, 'Vernice opaca'), (2, 'Cera'), (2, 'Vernice satinata'),
    (3, 'Sbiancato'), (3, 'Affumicato'), (3, 'Naturale'),
    (4, 'Bisellato'), (4, 'Microbisellato');

  -- ===================== Ripiani: 3 per sezione =====================
  r1 := (public.crea_ripiano('controcampioni')).id;
  r2 := (public.crea_ripiano('controcampioni', 'Fondo magazzino')).id;
  r3 := (public.crea_ripiano('controcampioni')).id;
  m1 := (public.crea_ripiano('campioni')).id;
  m2 := (public.crea_ripiano('campioni')).id;
  m3 := (public.crea_ripiano('campioni', 'Campioni grandi')).id;

  -- ===================== 10 pacchetti (clienti e cantieri inventati) =====================
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r1, 'x_cm', 0, 'y_cm', 0,
    'larghezza_cm', 20, 'profondita_cm', 15, 'cliente', 'Arredi Bellavista', 'cantiere', 'Villa Glicine',
    'quotazione', 'Q-2026-101', 'note', 'Pacchetto di prova',
    'contenuto', jsonb_build_array(
      jsonb_build_object('specie_id', (select id from public.specie where nome like 'ROVERE%'),
                         'scelta_id', (select id from public.scelte where nome = 'Natura'),
                         'finitura1_id', (select id from public.finiture where livello = 1 and nome = 'Spazzolato'),
                         'finitura2_id', (select id from public.finiture where livello = 2 and nome = 'Olio'),
                         'quantita', 3),
      jsonb_build_object('specie_id', (select id from public.specie where nome like 'NOCE%'),
                         'scelta_id', (select id from public.scelte where nome = 'Natura'),
                         'quantita', 1))));
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r1, 'x_cm', 20, 'y_cm', 0,
    'larghezza_cm', 20, 'profondita_cm', 15, 'cliente', 'Arredi Bellavista', 'cantiere', 'Casa Lungolago'));
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r1, 'x_cm', 0, 'y_cm', 15,
    'larghezza_cm', 25, 'profondita_cm', 20, 'cliente', 'Studio Tarassaco',
    'contenuto', jsonb_build_array(
      jsonb_build_object('specie_id', (select id from public.specie where nome like 'FRASSINO%'),
                         'scelta_id', (select id from public.scelte where nome = 'Select'),
                         'finitura1_id', (select id from public.finiture where livello = 1 and nome = 'Levigato'),
                         'finitura3_id', (select id from public.finiture where livello = 3 and nome = 'Sbiancato'),
                         'quantita', 2))));
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r1, 'x_cm', 0, 'y_cm', 35,
    'larghezza_cm', 30, 'profondita_cm', 30, 'cliente', 'Impresa Pioppeto', 'cantiere', 'Scuola Via dei Mughetti'));
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r2, 'x_cm', 0, 'y_cm', 0,
    'larghezza_cm', 20, 'profondita_cm', 20, 'cliente', 'Studio Tarassaco', 'quotazione', 'Q-2026-115'));
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r2, 'x_cm', 0, 'y_cm', 20,
    'larghezza_cm', 40, 'profondita_cm', 25, 'cliente', 'Famiglia Girasole', 'note', 'Campioni grandi'));
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r2, 'x_cm', 20, 'y_cm', 0,
    'larghezza_cm', 15, 'profondita_cm', 15, 'cantiere', 'Uffici Corso Lavanda'));
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r3, 'x_cm', 0, 'y_cm', 0,
    'larghezza_cm', 20, 'profondita_cm', 30, 'quotazione', 'Q-2026-130'));
  perform public.salva_pacchetto(null, jsonb_build_object('ripiano_id', r3, 'x_cm', 0, 'y_cm', 30,
    'larghezza_cm', 42, 'profondita_cm', 20, 'cliente', 'Hotel Alba Chiara', 'cantiere', 'Ala nuova',
    'quotazione', 'Q-2026-142'));
  -- un pacchetto già ritirato (consegnato), resta in archivio
  insert into public.pacchetti (larghezza_cm, profondita_cm, cliente_id, stato, ritirato_at, note)
  values (20, 15, (select id from public.clienti where nome = 'Arredi Bellavista'), 'ritirato',
          now() - interval '10 days', 'Consegnato');

  -- ===================== 8 giacenze =====================
  perform public.salva_giacenza(null, jsonb_build_object('ripiano_id', m1, 'x_cm', 0, 'y_cm', 0,
    'larghezza_cm', 30, 'profondita_cm', 20, 'pezzi', 10,
    'specie_id', (select id from public.specie where nome like 'ROVERE%'),
    'scelta_id', (select id from public.scelte where nome = 'Natura'),
    'finitura1_id', (select id from public.finiture where livello = 1 and nome = 'Spazzolato'),
    'finitura2_id', (select id from public.finiture where livello = 2 and nome = 'Olio')));
  perform public.salva_giacenza(null, jsonb_build_object('ripiano_id', m1, 'x_cm', 0, 'y_cm', 20,
    'larghezza_cm', 30, 'profondita_cm', 20, 'pezzi', 6,
    'specie_id', (select id from public.specie where nome like 'ROVERE%'),
    'scelta_id', (select id from public.scelte where nome = 'Rustica')));
  perform public.salva_giacenza(null, jsonb_build_object('ripiano_id', m1, 'x_cm', 0, 'y_cm', 40,
    'larghezza_cm', 25, 'profondita_cm', 20, 'pezzi', 12,
    'specie_id', (select id from public.specie where nome like 'NOCE%'),
    'scelta_id', (select id from public.scelte where nome = 'Natura')));
  perform public.salva_giacenza(null, jsonb_build_object('ripiano_id', m1, 'x_cm', 25, 'y_cm', 40,
    'larghezza_cm', 15, 'profondita_cm', 20, 'pezzi', 4,
    'specie_id', (select id from public.specie where nome like 'TEAK%'),
    'scelta_id', (select id from public.scelte where nome = 'Prima'),
    'finitura2_id', (select id from public.finiture where livello = 2 and nome = 'Olio')));
  perform public.salva_giacenza(null, jsonb_build_object('ripiano_id', m2, 'x_cm', 0, 'y_cm', 0,
    'larghezza_cm', 30, 'profondita_cm', 20, 'pezzi', 20,
    'specie_id', (select id from public.specie where nome like 'FRASSINO%'),
    'scelta_id', (select id from public.scelte where nome = 'Select'),
    'finitura1_id', (select id from public.finiture where livello = 1 and nome = 'Levigato'),
    'finitura3_id', (select id from public.finiture where livello = 3 and nome = 'Sbiancato')));
  perform public.salva_giacenza(null, jsonb_build_object('ripiano_id', m2, 'x_cm', 0, 'y_cm', 20,
    'larghezza_cm', 30, 'profondita_cm', 25, 'pezzi', 8,
    'specie_id', (select id from public.specie where nome like 'ACERO%'),
    'scelta_id', (select id from public.scelte where nome = 'Natura'),
    'finitura4_id', (select id from public.finiture where livello = 4 and nome = 'Microbisellato')));
  perform public.salva_giacenza(null, jsonb_build_object('ripiano_id', m2, 'x_cm', 30, 'y_cm', 0,
    'larghezza_cm', 12, 'profondita_cm', 30, 'pezzi', 5,
    'specie_id', (select id from public.specie where nome like 'OLMO%'),
    'scelta_id', (select id from public.scelte where nome = 'Rustica'),
    'finitura1_id', (select id from public.finiture where livello = 1 and nome = 'Piallato a mano'),
    'finitura2_id', (select id from public.finiture where livello = 2 and nome = 'Cera')));
  perform public.salva_giacenza(null, jsonb_build_object('ripiano_id', m3, 'x_cm', 0, 'y_cm', 0,
    'larghezza_cm', 40, 'profondita_cm', 40, 'pezzi', 3, 'note', 'Tavole lunghe',
    'specie_id', (select id from public.specie where nome like 'NOCE%'),
    'scelta_id', (select id from public.scelte where nome = 'Select'),
    'finitura1_id', (select id from public.finiture where livello = 1 and nome = 'Segato')));
end $$;
