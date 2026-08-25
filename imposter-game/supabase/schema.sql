-- Imposter Game — Supabase setup
-- Paste this whole file into the Supabase SQL editor and hit Run. Safe to re-run.
--
-- Fixes: POST /rest/v1/rooms → 403 (Forbidden)
-- A 403 from PostgREST is Postgres error 42501, which means one of two things:
--   1. the `anon` role has no GRANT on public.rooms  ← most likely if RLS is OFF
--   2. RLS is ON and no policy permits the statement
-- Disabling RLS only addresses (2). If the GRANTs are missing you still get 403.


-- ── 1. Table ─────────────────────────────────────────────────────────────────
create table if not exists public.rooms (
  code       text primary key,
  state      jsonb       not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- ── 2. Grants (the usual cause of a 403 while RLS is disabled) ───────────────
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.rooms to anon, authenticated;

-- Deliberately NOT granted to service_role. A browser app must send the anon
-- key, so service_role should never be the role making these requests. If a 403
-- names service_role in its hint, the fix is to correct the key the app ships
-- (and rotate the leaked one) — not to widen this grant.


-- ── 3. RLS with permissive policies ──────────────────────────────────────────
-- Preferred over `disable row level security`: the Data API stays open to this
-- table only, and Supabase stops flagging the table in Advisors.
alter table public.rooms enable row level security;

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


-- ── 4. Keep updated_at accurate ──────────────────────────────────────────────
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


-- ── 5. Realtime ──────────────────────────────────────────────────────────────
-- subscribeRoom() uses postgres_changes, which only emits for tables that are
-- members of the supabase_realtime publication. Without this the game loads but
-- never syncs between players.
alter table public.rooms replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.rooms;
exception
  when duplicate_object then null;  -- already added
end;
$$;


-- ── 6. Verify ────────────────────────────────────────────────────────────────
-- Expect 4 rows for anon (SELECT/INSERT/UPDATE/DELETE). No anon rows here is
-- exactly the 403 you were seeing.
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name   = 'rooms'
  and grantee in ('anon', 'authenticated')
order by grantee, privilege_type;
