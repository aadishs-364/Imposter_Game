-- Imposter Game — Supabase setup
-- Paste this whole file into the Supabase SQL editor and hit Run. Safe to re-run.
--
-- Fixes: POST /rest/v1/rooms → 403 (Forbidden)
-- A 403 from PostgREST is Postgres error 42501, which means one of two things:
--   1. the `anon` role has no GRANT on public.rooms  ← most likely if RLS is OFF
--   2. RLS is ON and no policy permits the statement
-- Disabling RLS only addresses (2). If the GRANTs are missing you still get 403.


-- ── 1. Rooms ─────────────────────────────────────────────────────────────────
-- One row per room. `state` holds only what the room as a whole owns: the phase,
-- the dealt words, the roles, the settings. Anything a single player writes
-- lives in room_events below, so players never contend for this row.
create table if not exists public.rooms (
  code       text primary key,
  state      jsonb       not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- ── 2. Room events ───────────────────────────────────────────────────────────
-- One row per (room, round, player, kind). Every write a player makes — joining,
-- marking ready, submitting a hint, casting a vote — touches only the row keyed
-- by their own player_id.
--
-- Why this table exists: the whole game used to live in the single rooms.state
-- jsonb cell, updated by compare-and-swap. Two players writing at the same
-- instant meant one of them lost the race and had to retry, and at the end of a
-- hint round *everyone* writes at once. The unluckiest player needed on the
-- order of N retries, so the work grew as N². That is survivable at 10 players
-- and painful at 20. Distinct rows do not contend, so a write here costs one
-- round trip no matter how many people are in the room.
create table if not exists public.room_events (
  id         bigint generated always as identity primary key,
  room_code  text        not null,
  round      int         not null default 0,
  player_id  text        not null,
  kind       text        not null,   -- join | ready | hint | vote
  value      text,
  created_at timestamptz not null default now(),
  constraint room_events_one_per_slot unique (room_code, round, player_id, kind)
);

-- The client reads every event for a room, and join order decides both the
-- seating order and who gets bumped when a room overfills — so id order matters.
create index if not exists room_events_room_idx
  on public.room_events (room_code, id);


-- ── 3. Grants (the usual cause of a 403 while RLS is disabled) ───────────────
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.rooms       to anon, authenticated;
grant select, insert, update, delete on public.room_events to anon, authenticated;

-- `id` is an identity column, so inserts also need the sequence.
grant usage, select on all sequences in schema public to anon, authenticated;

-- Deliberately NOT granted to service_role. A browser app must send the anon
-- key, so service_role should never be the role making these requests. If a 403
-- names service_role in its hint, the fix is to correct the key the app ships
-- (and rotate the leaked one) — not to widen this grant.


-- ── 4. RLS with permissive policies ──────────────────────────────────────────
-- Preferred over `disable row level security`: the Data API stays open to these
-- tables only, and Supabase stops flagging them in Advisors.
alter table public.rooms       enable row level security;
alter table public.room_events enable row level security;

drop policy if exists "anyone can read rooms"   on public.rooms;
drop policy if exists "anyone can insert rooms" on public.rooms;
drop policy if exists "anyone can update rooms" on public.rooms;
drop policy if exists "anyone can delete rooms" on public.rooms;

create policy "anyone can read rooms"
  on public.rooms for select to anon, authenticated using (true);

create policy "anyone can insert rooms"
  on public.rooms for insert to anon, authenticated with check (true);

create policy "anyone can update rooms"
  on public.rooms for update to anon, authenticated using (true) with check (true);

create policy "anyone can delete rooms"
  on public.rooms for delete to anon, authenticated using (true);

drop policy if exists "anyone can read room_events"   on public.room_events;
drop policy if exists "anyone can insert room_events" on public.room_events;
drop policy if exists "anyone can update room_events" on public.room_events;
drop policy if exists "anyone can delete room_events" on public.room_events;

create policy "anyone can read room_events"
  on public.room_events for select to anon, authenticated using (true);

create policy "anyone can insert room_events"
  on public.room_events for insert to anon, authenticated with check (true);

create policy "anyone can update room_events"
  on public.room_events for update to anon, authenticated using (true) with check (true);

create policy "anyone can delete room_events"
  on public.room_events for delete to anon, authenticated using (true);


-- ── 5. Keep updated_at accurate ──────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists rooms_touch_updated_at on public.rooms;
create trigger rooms_touch_updated_at
  before update on public.rooms
  for each row execute function public.touch_updated_at();


-- ── 6. Realtime ──────────────────────────────────────────────────────────────
-- subscribeRoom() uses postgres_changes, which only emits for tables that are
-- members of the supabase_realtime publication. Without this the game loads but
-- never syncs between players.
--
-- `replica identity full` matters for room_events specifically: the client
-- subscribes with a `room_code=eq.…` filter, and on DELETE the filter is matched
-- against the *old* row. With the default (primary key only) replica identity a
-- delete carries just the id, so it never matches the filter and a player who
-- leaves never disappears from anyone else's roster.
alter table public.rooms       replica identity full;
alter table public.room_events replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.rooms;
exception
  when duplicate_object then null;  -- already added
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.room_events;
exception
  when duplicate_object then null;  -- already added
end;
$$;


-- ── 7. Housekeeping ──────────────────────────────────────────────────────────
-- Rooms are abandoned far more often than they are closed cleanly, and their
-- events go with them. Run this by hand now and then, or from a scheduled job.
delete from public.room_events
where room_code in (
  select code from public.rooms where updated_at < now() - interval '1 day'
);
delete from public.rooms where updated_at < now() - interval '1 day';


-- ── 8. Verify ────────────────────────────────────────────────────────────────
-- Expect 4 rows per table for anon (SELECT/INSERT/UPDATE/DELETE). No anon rows
-- here is exactly the 403 you were seeing.
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('rooms', 'room_events')
  and grantee in ('anon', 'authenticated')
order by table_name, grantee, privilege_type;
