-- ============================================================
-- 076_app_opens_undo.sql — puts 076 back. WRITTEN, NOT RUN.
-- Run only on PK's word. It deletes every open that was recorded and the four
-- feedback columns with whatever they hold, so take the code off first: the
-- route answers quietly without the table, and Tell PK saves without ranch_id.
-- ============================================================

begin;

-- 4. the lint fixes, back to how 075 left them
grant execute on function public.events_supersede_check() to anon, authenticated;
grant execute on function public.events_supersede_stamp() to anon, authenticated;

alter function public.herd_lots_touch_updated_at() reset search_path;
alter function public.places_touch_updated_at()    reset search_path;
alter function public.places_parent_guard()        reset search_path;

-- 3. feedback
drop index if exists public.feedback_ranch_idx;
alter table public.feedback
  drop column if exists ranch_id,
  drop column if exists shipped_at,
  drop column if exists shipped_note,
  drop column if exists shipped_seen_at;

-- 2. the door
drop function if exists public.record_app_open(uuid, uuid, date, boolean);

-- 1. the table (its index goes with it)
drop table if exists public.app_opens;

commit;
