-- Eintragen ab 26.12.2026, 0 Uhr (deutsche Zeit) sperren. Lesen geht weiter, Admins können weiter Leute löschen.
-- Aufheben: die drei Regeln mit "drop policy" entfernen. Verschieben: Datum in entries_open ändern.
create or replace function public.entries_open(p_now timestamptz default now()) returns boolean
language sql stable set search_path = public
as $$ select p_now < timestamptz '2026-12-26 00:00:00+01' $$;
grant execute on function public.entries_open(timestamptz) to anon, authenticated;

drop policy if exists "Sperre anlegen" on public.entries;
drop policy if exists "Sperre aendern" on public.entries;
drop policy if exists "Sperre loeschen" on public.entries;
-- restrictive = gilt zusätzlich zu den bestehenden Regeln
create policy "Sperre anlegen" on public.entries as restrictive for insert to authenticated with check (public.entries_open());
create policy "Sperre aendern" on public.entries as restrictive for update to authenticated using (public.entries_open()) with check (public.entries_open());
create policy "Sperre loeschen" on public.entries as restrictive for delete to authenticated using (public.entries_open());
