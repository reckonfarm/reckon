'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { useOutbox } from '@/lib/outbox'
import { never } from '@/lib/phone'

const KEY = 'dryline_first_record'
const seen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

export default function FirstRecordLineClient() {
  const recorded = useOutbox().length > 0
  const before = useSyncExternalStore(never, seen, () => false)
  useEffect(() => { if (recorded) { try { localStorage.setItem(KEY, '1') } catch { /* the server's count still knows */ } } }, [recorded])
  if (recorded || before) return null
  return <p className="font-dm-sans text-[17px] text-ink" data-audit="first-record-line">Tap Record when you feed. It saves even with no signal.</p>
}
