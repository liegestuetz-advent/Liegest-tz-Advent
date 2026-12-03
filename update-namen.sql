-- Update: Name = Anmeldung, Doppelte zusammenführen, Admin-Zugriff.
-- Einmal im Supabase-Dashboard unter "SQL Editor" → New query einfügen und auf "Run" klicken.

-- 1. Geräte-Tabelle: Ein Teilnehmer kann jetzt mehrere Geräte/Browser haben
create table if not exists public.devices (
  auth_id        uuid primary key,
  participant_id uuid not null references public.participants(id) on delete cascade
);
insert into public.devices (auth_id, participant_id)
  select id, id from public.participants on conflict do nothing;

-- 2. Doppelte Namen zusammenführen (behalten wird der mit den meisten Einträgen)
create temp table dup_map on commit drop as
with ranked as (
  select p.id, lower(btrim(p.nick)) as k,
         row_number() over (partition by lower(btrim(p.nick))
           order by (select count(*) from public.entries e where e.user_id = p.id) desc, p.joined_at, p.id) as rn
  from public.participants p)
select r.id as old_id, k.id as keep_id
from ranked r join ranked k on k.k = r.k and k.rn = 1
where r.rn > 1;

update public.devices d set participant_id = m.keep_id from dup_map m where d.participant_id = m.old_id;
insert into public.entries (user_id, day, count)
  select m.keep_id, e.day, e.count from public.entries e join dup_map m on e.user_id = m.old_id
  on conflict (user_id, day) do update set count = greatest(public.entries.count, excluded.count);
delete from public.participants where id in (select old_id from dup_map);

-- 3. Teilnehmer-ID nicht mehr an ein Gerät koppeln, Namen eindeutig machen
alter table public.participants drop constraint if exists participants_id_fkey;
alter table public.participants alter column id set default gen_random_uuid();
alter table public.entries alter column user_id drop default;
create unique index if not exists participants_nick_unique on public.participants (lower(btrim(nick)));

-- 4. Funktionen
create or replace function public.my_participant() returns uuid
language sql stable security definer set search_path = public
as $$ select participant_id from public.devices where auth_id = auth.uid() $$;

create or replace function public.join_challenge(p_nick text) returns json
language plpgsql security definer set search_path = public
as $$
declare
  n text := btrim(coalesce(p_nick, ''));
  pid uuid; existing boolean := true; real_nick text;
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  if char_length(n) < 1 or char_length(n) > 24 then raise exception 'Name muss 1 bis 24 Zeichen haben'; end if;
  select id, nick into pid, real_nick from public.participants where lower(btrim(nick)) = lower(n);
  if pid is null then
    insert into public.participants (nick) values (n)
      on conflict ((lower(btrim(nick)))) do nothing
      returning id, nick into pid, real_nick;
    if pid is null then  -- gleichzeitig von jemand anderem angelegt
      select id, nick into pid, real_nick from public.participants where lower(btrim(nick)) = lower(n);
    else
      existing := false;
    end if;
  end if;
  insert into public.devices (auth_id, participant_id) values (auth.uid(), pid)
    on conflict (auth_id) do update set participant_id = excluded.participant_id;
  return json_build_object('id', pid, 'nick', real_nick, 'existing', existing);
end $$;

-- 5. Admin-Zugriff (an dein Gerät gebunden, nicht an den Namen)
create table if not exists public.admins (auth_id uuid primary key);
alter table public.admins enable row level security;
insert into public.admins (auth_id) values ('ccfca98b-c4bd-4414-9694-c85bca64250f') on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admins where auth_id = auth.uid()) $$;

-- 6. Regeln neu setzen
alter table public.devices enable row level security;
drop policy if exists "Selbst beitreten" on public.participants;
drop policy if exists "Eigenen Namen aendern" on public.participants;
drop policy if exists "Admins loeschen Teilnehmer" on public.participants;
drop policy if exists "Eigene Eintraege anlegen" on public.entries;
drop policy if exists "Eigene Eintraege aendern" on public.entries;
drop policy if exists "Eigene Eintraege loeschen" on public.entries;

create policy "Eigenen Namen aendern" on public.participants for update to authenticated
  using (id = public.my_participant()) with check (id = public.my_participant());
create policy "Admins loeschen Teilnehmer" on public.participants for delete to authenticated
  using (public.is_admin());
create policy "Eigene Eintraege anlegen" on public.entries for insert to authenticated
  with check (user_id = public.my_participant());
create policy "Eigene Eintraege aendern" on public.entries for update to authenticated
  using (user_id = public.my_participant()) with check (user_id = public.my_participant());
create policy "Eigene Eintraege loeschen" on public.entries for delete to authenticated
  using (user_id = public.my_participant());

revoke insert on public.participants from authenticated;
grant update, delete on public.participants to authenticated;
grant execute on function public.my_participant(), public.join_challenge(text), public.is_admin() to authenticated;
