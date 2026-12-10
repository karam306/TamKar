-- Kun update 021: adds the salesmen Sam (SAM) and Majd (MAJD).
-- Run once in Supabase: SQL Editor > New query > Run. Safe to run again.
-- Their signup links: https://www.kunstores.com/signup?ref=SAM and https://www.kunstores.com/signup?ref=MAJD
insert into public.salesmen (code, name) values
  ('SAM', 'سام Sam'),
  ('MAJD', 'مجد Majd')
on conflict (code) do update set name = excluded.name, active = true;
