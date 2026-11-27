-- Einmal im Supabase-Dashboard unter "SQL Editor" einfügen und auf "Run" klicken.

create table if not exists public.participants (
  id         uuid primary key default auth.uid() references auth.users on delete cascade,
  nick       text not null check (char_length(nick) between 1 and 24),
  joined_at  timestamptz not null default now()
);

create table if not exists public.entries (
  user_id    uuid not null default auth.uid() references public.participants(id) on delete cascade,
  day        date not null check (day between '2026-11-21' and '2026-12-24'),
  count      integer not null check (count between 0 and 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.participants enable row level security;
alter table public.entries      enable row level security;

-- Alle dürfen die Rangliste lesen
create policy "Rangliste lesen" on public.participants for select using (true);
create policy "Eintraege lesen" on public.entries      for select using (true);

-- Jeder darf nur sich selbst anlegen und ändern
create policy "Selbst beitreten"     on public.participants for insert to authenticated with check (auth.uid() = id);
create policy "Eigenen Namen aendern" on public.participants for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "Eigene Eintraege anlegen" on public.entries for insert to authenticated with check (auth.uid() = user_id);
create policy "Eigene Eintraege aendern" on public.entries for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Eigene Eintraege loeschen" on public.entries for delete to authenticated using (auth.uid() = user_id);

-- Zugriff für die App freigeben (die Regeln oben schränken ihn weiter ein)
grant usage on schema public to anon, authenticated;
grant select on public.participants, public.entries to anon, authenticated;
grant insert, update on public.participants to authenticated;
grant insert, update, delete on public.entries to authenticated;

-- Live-Updates der Rangliste
alter publication supabase_realtime add table public.participants, public.entries;
