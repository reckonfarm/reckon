-- ============================================================
-- 076_app_opens.sql
-- Blocks 55 + 56B — who opened the app.
--
-- On March 1 the question is whether a ranch used Dryline in each of the four
-- February weeks. Nothing recorded an open, so nobody could answer. This keeps
-- one small fact per person, per ranch, per ranch-calendar day, and nothing
-- else: no page, no place, no device.
--
-- 1. app_opens — RLS ON and NO policies, grants taken from anon and
--    authenticated as well. The service role is the only reader and the only
--    writer, like feedback (010). A crew member can never read who opened what.
--
-- 2. record_app_open(ranch, person, day, installed) — the ONE place the rules
--    live. The route relays its answer. It refuses, as data:
--      not_on_this_ranch   the person has no membership on that ranch
--      future_day          the day is after the ranch's today
--      too_old             the day is more than 40 days back
--    Otherwise one row per (ranch, person, day): a second call the same day
--    adds one to `opens` and never makes a second row; `installed` turns true
--    once and stays true. A day sent LATE (the phone had no signal and kept
--    only the day and the ranch) has no known time, so first_at and last_at
--    stay null for it rather than carrying the time it was finally sent.
--    The ranch's day is America/Denver, the same day lib/jobs/format.ts keeps.
--    Execute is revoked from every client role; the service role alone calls it.
--
-- 3. feedback — four nullable columns for Block 56C. No row is changed.
--
-- 4. The database lint, security pile only (pile a). No policy is touched.
--      · three trigger functions had no pinned search_path: pinned to public.
--        Their bodies are unchanged and already name public.* in full.
--      · events_supersede_check / events_supersede_stamp are SECURITY DEFINER
--        and could be executed by anon and authenticated. Execute is revoked.
--        A trigger does not need its caller to hold execute (067 did the same
--        to events_project_head_counts), so corrections work exactly as before.
--
-- One transaction. Additive except section 4. Changes no existing row.
-- Undo: 076_app_opens_undo.sql. Verify: 076_app_opens_verify.sql.
-- Run in the Supabase SQL editor.
-- ============================================================

begin;

-- ── 1. app_opens ─────────────────────────────────────────────
create table if not exists public.app_opens (
  ranch_id  uuid        not null references public.ranches (id) on delete cascade,
  user_id   uuid        not null references auth.users (id)     on delete cascade,
  day       date        not null,
  first_at  timestamptz,
  last_at   timestamptz,
  opens     integer     not null default 1 check (opens >= 1),
  installed boolean     not null default false,
  primary key (ranch_id, user_id, day)
);

create index if not exists app_opens_user_idx on public.app_opens (user_id);

alter table public.app_opens enable row level security;
revoke all on table public.app_opens from public, anon, authenticated;

comment on table public.app_opens is
  'Block 55: one row per person, per ranch, per ranch-calendar day the app was opened. RLS on, no policies: service role only. Written only by record_app_open().';

-- ── 2. the one door ──────────────────────────────────────────
create or replace function public.record_app_open(p_ranch uuid, p_user uuid, p_day date, p_installed boolean)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'America/Denver')::date;
  v_at    timestamptz;
  v_row   public.app_opens%rowtype;
begin
  if p_ranch is null or p_user is null or p_day is null then
    return jsonb_build_object('ok', false, 'reason', 'missing');
  end if;
  if not exists (select 1 from public.ranch_members m where m.ranch_id = p_ranch and m.user_id = p_user) then
    return jsonb_build_object('ok', false, 'reason', 'not_on_this_ranch');
  end if;
  if p_day > v_today then
    return jsonb_build_object('ok', false, 'reason', 'future_day');
  end if;
  if p_day < v_today - 40 then
    return jsonb_build_object('ok', false, 'reason', 'too_old');
  end if;

  -- A day sent late has no known time.
  v_at := case when p_day = v_today then now() else null end;

  insert into public.app_opens (ranch_id, user_id, day, first_at, last_at, opens, installed)
  values (p_ranch, p_user, p_day, v_at, v_at, 1, coalesce(p_installed, false))
  on conflict (ranch_id, user_id, day) do update set
    opens     = public.app_opens.opens + 1,
    first_at  = coalesce(public.app_opens.first_at, excluded.first_at),
    last_at   = coalesce(excluded.last_at, public.app_opens.last_at),
    installed = public.app_opens.installed or excluded.installed
  returning * into v_row;

  return jsonb_build_object('ok', true, 'day', v_row.day, 'opens', v_row.opens, 'installed', v_row.installed);
end $$;

comment on function public.record_app_open(uuid, uuid, date, boolean) is
  'Block 55: the only writer of app_opens. Refuses a ranch the person is not on, a future day, and a day more than 40 days back. Service role only.';

revoke all on function public.record_app_open(uuid, uuid, date, boolean) from public, anon, authenticated;
grant execute on function public.record_app_open(uuid, uuid, date, boolean) to service_role;

-- ── 3. feedback: columns for Block 56C ───────────────────────
alter table public.feedback
  add column if not exists ranch_id        uuid references public.ranches (id) on delete set null,
  add column if not exists shipped_at      timestamptz,
  add column if not exists shipped_note    text,
  add column if not exists shipped_seen_at timestamptz;

create index if not exists feedback_ranch_idx on public.feedback (ranch_id);

-- ── 4. the lint, security pile only ──────────────────────────
alter function public.herd_lots_touch_updated_at() set search_path = public;
alter function public.places_touch_updated_at()    set search_path = public;
alter function public.places_parent_guard()        set search_path = public;

revoke all on function public.events_supersede_check() from public, anon, authenticated;
revoke all on function public.events_supersede_stamp() from public, anon, authenticated;

commit;
