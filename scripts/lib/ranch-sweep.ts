// ─── Which ranches a suite may delete ─────────────────────────────────────────
// Every suite used to delete any ranch whose NAME started with its prefix, and
// a person can type any name. Now (PK, 2026-12-25), in this order:
//   1. a ranch THIS RUN made goes by its id — the normal path;
//   2. a leftover from a run that died goes only when its name starts with the
//      suite's prefix AND it has at least one member AND every member is one of
//      that suite's exact test accounts;
//   3. any other name match is never deleted, only printed: name, id, why.
// planRanches READS and must run before any membership or account is deleted —
// the members are the proof. A read that fails proves nothing, so nothing goes.
import type { SupabaseClient } from '@supabase/supabase-js'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>
interface Ranch { id: string; name: string }
export interface RanchPlan { go: (Ranch & { how: string })[]; kept: string[] }

const made = new Set<string>()
/** Call the moment a run makes a ranch. */
export const madeRanch = (id: string | null | undefined): void => { if (id) made.add(id) }

/** A ranch made through the app's own setup screen: found by the new account's membership, and only under the name that was typed. */
export async function madeRanchInApp(admin: Admin, userId: string, name: string): Promise<void> {
  if (!userId) return
  const { data } = await admin.from('ranch_members').select('ranch_id').eq('user_id', userId)
  const ids = ((data ?? []) as { ranch_id: string }[]).map(m => m.ranch_id)
  if (!ids.length) return
  const { data: ranches } = await admin.from('ranches').select('id').in('id', ids).eq('name', name)
  for (const r of (ranches ?? []) as { id: string }[]) madeRanch(r.id)
}

/** Conditions 2 and 3, on what was read. `total` is the database's own count: a list cut short is not every member. */
export function leftoverVerdict(name: string, prefix: string, members: readonly string[], total: number, testIds: readonly string[]): { go: boolean; why: string } {
  if (!name.startsWith(prefix)) return { go: false, why: `its name does not start with ${prefix}` }
  if (total === 0) return { go: false, why: 'it has no members, so nothing says whose it is' }
  if (members.length !== total) return { go: false, why: `only ${members.length} of its ${total} members could be read` }
  const outside = members.filter(m => !testIds.includes(m)).length
  if (outside) return { go: false, why: `${outside} of its ${total} member${total === 1 ? '' : 's'} ${outside === 1 ? 'is' : 'are'} not one of this suite's test accounts` }
  return { go: true, why: `every member (${total}) is one of this suite's test accounts` }
}

export async function planRanches(admin: Admin, prefix: string, testIds: readonly string[]): Promise<RanchPlan> {
  const plan: RanchPlan = { go: [], kept: [] }
  if (made.size) {
    const { data, error } = await admin.from('ranches').select('id, name').in('id', [...made])
    if (error) plan.kept.push(`the ${made.size} ranches this run made — they could not be read: ${error.message}`)
    for (const r of (data ?? []) as Ranch[]) plan.go.push({ ...r, how: 'this run made it' })
  }
  const { data, error } = await admin.from('ranches').select('id, name').like('name', `${prefix}%`)
  if (error) plan.kept.push(`${prefix} ranches — the list could not be read: ${error.message}`)
  for (const r of (data ?? []) as Ranch[]) {
    if (made.has(r.id)) continue
    const { data: m, count, error: mErr } = await admin.from('ranch_members').select('user_id', { count: 'exact' }).eq('ranch_id', r.id)
    const v = mErr || count == null
      ? { go: false, why: `its members could not be read: ${mErr?.message ?? 'no count came back'}` }
      : leftoverVerdict(r.name, prefix, ((m ?? []) as { user_id: string }[]).map(x => x.user_id), count, testIds)
    if (v.go) plan.go.push({ ...r, how: `left by an earlier run — ${v.why}` })
    else plan.kept.push(`ranch "${r.name}" (${r.id}) — left alone: ${v.why}`)
  }
  return plan
}

let left: string[] = []
/** Runs after the bunches, places and events are gone. One ranch at a time, so one refusal cannot hold the others back. */
export async function deleteRanches(admin: Admin, plan: RanchPlan, when: string): Promise<{ gone: number; left: string[] }> {
  left = [...plan.kept]
  let gone = 0
  for (const r of plan.go) {
    const { data, error } = await admin.from('ranches').delete().eq('id', r.id).select('id')
    if (!error && data?.length) { gone++; console.log(`ranch deleted (${when}): "${r.name}" (${r.id}) — ${r.how}`) }
    else left.push(`ranch "${r.name}" (${r.id}) — the delete was refused: ${error ? [error.message, error.details, error.code].filter(Boolean).join(' · ') : 'no error, and no row went'}`)
  }
  return { gone, left }
}
export const printLeft = (when: string): void => { if (left.length) console.log(`\nRANCHES NOT DELETED (${when}) — ${left.length}:\n${left.map(l => `  · ${l}`).join('\n')}\n`) }
/** For the summary line, from the LAST sweep. */
export const ranchTail = (): string => left.length ? `  ·  ${left.length} RANCH${left.length === 1 ? '' : 'ES'} NOT DELETED (named above)` : ''
