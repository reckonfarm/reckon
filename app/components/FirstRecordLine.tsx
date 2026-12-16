import type { SupabaseClient } from '@supabase/supabase-js'
import FirstRecordLineClient from './FirstRecordLineClient'

// ─── A new hand's first Today has one line (Block 62, ruling 4) ──────────────
// Shown to a person with no record of his own on the ranch — one head-only
// count, which includes anything he later deleted, so deleting his first
// record does not bring the line back. The client half takes it away the
// moment a record of his is on this phone, before it has even been sent.
export default async function FirstRecordLine({ supabase, userId }: { supabase: SupabaseClient; userId: string }) {
  const { count, error } = await supabase.from('events').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  // A read that failed says nothing: never tell a working hand how to record.
  if (error || (count ?? 0) > 0) return null
  return <FirstRecordLineClient />
}
