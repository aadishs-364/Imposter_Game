-- Imposter Game — 403 diagnostic
-- Run this whole file in the Supabase SQL editor and read the output.

-- ── A. THE DEFINITIVE TEST ───────────────────────────────────────────────────
-- Performs the exact insert the app performs, as the exact role the app uses.
-- Whatever error this raises is the error the browser is getting. It rolls
-- back, so nothing is left behind.
begin;
  set local role anon;
  insert into public.rooms (code, state) values ('__DIAG', '{"diag":true}'::jsonb);
rollback;
-- Reaching here with "Success" means the DATABASE is fine and the problem is
-- the API key / gateway / frontend, not permissions. Skip to section E.


-- ── B. Is RLS on, and can anon reach the table at all? ───────────────────────
-- anon_schema_usage = false is a 403 on its own, no matter what the table
-- grants say. That one is easy to miss when only the table GRANT was run.
select
  (select relrowsecurity from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'rooms')  as rls_enabled,
  has_schema_privilege('anon', 'public', 'USAGE')        as anon_schema_usage,
  has_table_privilege('anon', 'public.rooms', 'SELECT')  as anon_select,
  has_table_privilege('anon', 'public.rooms', 'INSERT')  as anon_insert,
  has_table_privilege('anon', 'public.rooms', 'UPDATE')  as anon_update,
  has_table_privilege('anon', 'public.rooms', 'DELETE')  as anon_delete;


-- ── C. Policies (these only apply if rls_enabled = true above) ───────────────
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'rooms';


-- ── D. Columns the insert must satisfy ──────────────────────────────────────
-- The app inserts only `code` and `state`. Any other NOT NULL column without a
-- default would fail the insert (as a 400, not a 403).
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'rooms'
order by ordinal_position;


-- ── E. Realtime ─────────────────────────────────────────────────────────────
-- Expect one row ('supabase_realtime'). No row means players will never see
-- each other's moves, even once room creation works.
select pubname
from pg_publication_tables
where schemaname = 'public' and tablename = 'rooms';
