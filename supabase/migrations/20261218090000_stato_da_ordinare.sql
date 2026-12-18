-- Nuovo stato per i pacchetti di controcampioni "da ordinare": creati ma non ancora posizionati,
-- oppure prelevati dallo scaffale e in attesa di essere rimessi a posto.
-- In una migrazione a parte: il nuovo valore dell'enum si può usare solo dopo il commit.
alter type public.stato_elemento add value if not exists 'da_ordinare';
