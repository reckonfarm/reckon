-- ============================================================
-- 076_app_opens_verify.sql — READ-ONLY. Paste AFTER 076_app_opens.sql has run.
-- One table comes back: check_name, expected, actual, ok. Paste it back.
-- Every line should read ok = true. Nothing here writes, not even a temp table.
-- ============================================================
with checks (n, check_name, expected, actual) as (
  -- the table and its key
  select 1, 'app_opens exists', 'true', (to_regclass('public.app_opens') is not null)::text
  union all
  select 2, 'app_opens columns', 'ranch_id, user_id, day, first_at, last_at, opens, installed',
    (select string_agg(column_name, ', ' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'app_opens')
  union all
  select 3, 'app_opens primary key', 'ranch_id, user_id, day',
    (select string_agg(a.attname, ', ' order by k.ord)
       from pg_constraint c
       cross join lateral unnest(c.conkey) with ordinality as k (attnum, ord)
       join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
      where c.conrelid = to_regclass('public.app_opens') and c.contype = 'p')
  union all
  select 4, 'app_opens foreign keys that cascade (ranch, person)', '2',
    (select count(*)::text from pg_constraint c where c.conrelid = to_regclass('public.app_opens') and c.contype = 'f' and c.confdeltype = 'c')
  -- RLS on, zero policies, no client grants
  union all
  select 5, 'app_opens RLS on', 'true',
    (select relrowsecurity::text from pg_class where oid = to_regclass('public.app_opens'))
  union all
  select 6, 'app_opens policies', '0',
    (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'app_opens')
  union all
  select 7, 'anon may read app_opens', 'false', has_table_privilege('anon', 'public.app_opens', 'select')::text
  union all
  select 8, 'authenticated may read app_opens', 'false', has_table_privilege('authenticated', 'public.app_opens', 'select')::text
  union all
  select 9, 'authenticated may write app_opens', 'false', has_table_privilege('authenticated', 'public.app_opens', 'insert, update, delete')::text
  -- the one door
  union all
  select 10, 'record_app_open: anon may execute', 'false', has_function_privilege('anon', 'public.record_app_open(uuid, uuid, date, boolean)', 'execute')::text
  union all
  select 11, 'record_app_open: authenticated may execute', 'false', has_function_privilege('authenticated', 'public.record_app_open(uuid, uuid, date, boolean)', 'execute')::text
  union all
  select 12, 'record_app_open: service_role may execute', 'true', has_function_privilege('service_role', 'public.record_app_open(uuid, uuid, date, boolean)', 'execute')::text
  union all
  select 13, 'record_app_open: search_path pinned', 'search_path=public',
    (select array_to_string(proconfig, ', ') from pg_proc where oid = to_regprocedure('public.record_app_open(uuid, uuid, date, boolean)'))
  -- the new feedback columns
  union all
  select 15, 'feedback new columns, all nullable', 'ranch_id, shipped_at, shipped_note, shipped_seen_at',
    (select string_agg(column_name, ', ' order by ordinal_position) from information_schema.columns
      where table_schema = 'public' and table_name = 'feedback' and is_nullable = 'YES'
        and column_name in ('ranch_id', 'shipped_at', 'shipped_note', 'shipped_seen_at'))
  union all
  select 16, 'feedback rows with a shipped mark (none yet)', '0',
    (select count(*)::text from public.feedback where shipped_at is not null or shipped_note is not null or shipped_seen_at is not null)
  -- pile (a), each shown as fixed
  union all
  select 17, 'FIXED herd_lots_touch_updated_at: search_path pinned', 'search_path=public',
    (select array_to_string(proconfig, ', ') from pg_proc where oid = to_regprocedure('public.herd_lots_touch_updated_at()'))
  union all
  select 18, 'FIXED places_touch_updated_at: search_path pinned', 'search_path=public',
    (select array_to_string(proconfig, ', ') from pg_proc where oid = to_regprocedure('public.places_touch_updated_at()'))
  union all
  select 19, 'FIXED places_parent_guard: search_path pinned', 'search_path=public',
    (select array_to_string(proconfig, ', ') from pg_proc where oid = to_regprocedure('public.places_parent_guard()'))
  union all
  select 20, 'FIXED events_supersede_check: anon may execute', 'false', has_function_privilege('anon', 'public.events_supersede_check()', 'execute')::text
  union all
  select 21, 'FIXED events_supersede_check: authenticated may execute', 'false', has_function_privilege('authenticated', 'public.events_supersede_check()', 'execute')::text
  union all
  select 22, 'FIXED events_supersede_stamp: anon may execute', 'false', has_function_privilege('anon', 'public.events_supersede_stamp()', 'execute')::text
  union all
  select 23, 'FIXED events_supersede_stamp: authenticated may execute', 'false', has_function_privilege('authenticated', 'public.events_supersede_stamp()', 'execute')::text
  -- and the five triggers those functions serve are still there and still on
  union all
  select 24, 'triggers still attached and on', 'events_supersede_check, events_supersede_stamp, herd_lots_touch_updated_at, places_parent_guard, places_touch_updated_at',
    (select string_agg(t.tgname, ', ' order by t.tgname)
       from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and not t.tgisinternal and t.tgenabled = 'O'
        and p.proname in ('herd_lots_touch_updated_at', 'places_touch_updated_at', 'places_parent_guard', 'events_supersede_check', 'events_supersede_stamp'))
  -- no policy anywhere was added, dropped or rewritten
  union all
  select 25, 'policies on public tables (count unchanged)', '29',
    (select count(*)::text from pg_policies where schemaname = 'public')
  union all
  select 26, 'every policy letter for letter as it was before 076', '528555f52e97ee08716725ef2b56de59',
    (select md5(string_agg(tablename || policyname || cmd || coalesce(qual, '') || coalesce(with_check, '') || roles::text, '|' order by tablename, policyname))
       from pg_policies where schemaname = 'public')
)
select check_name, expected, coalesce(actual, 'NULL') as actual, (actual is not distinct from expected) as ok
from checks
order by n;
