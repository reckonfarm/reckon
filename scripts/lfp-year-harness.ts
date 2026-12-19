// Block 61 — which LFP loss year a screen is about, by date. Pure: no clock, no
// network, no database. Exit 1 on any failure.
//   npx tsx scripts/lfp-year-harness.ts
import { lfpYears, applyByWords, closedWords, askFsaWords, meetsRuleWords } from '../lib/lfp-year'
import { alertGrazingWindow } from '../lib/alert-window'
import { estimateForLossYear, lfpRateNotice, rateNotPostedWords, PAYMENT_RATES_2026 } from '../lib/lfp-payment'
import { resolveDefaultGrazingWindow } from '../lib/grazing-window'
import { suiteIdentity } from './lib/suite-guard'

let failures = 0
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

// What a rancher is shown on each day: the year that leads, the due date printed,
// whether 2026 reads open or closed, and the year the dollars are labelled with.
const CASES: { day: string; lead: number; due: string | null; open2026: boolean; rateYear: number | null; other: number; otherRole: 'new' | 'closed' }[] = [
  { day: '2026-12-31', lead: 2026, due: '2027-03-01', open2026: true,  rateYear: 2026, other: 2025, otherRole: 'closed' },
  { day: '2027-01-01', lead: 2026, due: '2027-03-01', open2026: true,  rateYear: 2026, other: 2027, otherRole: 'new' },
  { day: '2027-01-02', lead: 2026, due: '2027-03-01', open2026: true,  rateYear: 2026, other: 2027, otherRole: 'new' },
  { day: '2027-03-01', lead: 2026, due: '2027-03-01', open2026: true,  rateYear: 2026, other: 2027, otherRole: 'new' },
  { day: '2027-03-02', lead: 2027, due: null,         open2026: false, rateYear: null, other: 2026, otherRole: 'closed' },
  { day: '2027-10-01', lead: 2027, due: null,         open2026: false, rateYear: null, other: 2026, otherRole: 'closed' },
]

for (const c of CASES) {
  const y = lfpYears(c.day)
  const y2026 = y.lead.lossYear === 2026 ? y.lead : y.other.lossYear === 2026 ? y.other : null
  const dollars = estimateForLossYear(y.lead.lossYear, 'beef_adult', 100, 2)
  const said = `${y.lead.lossYear} leads · due ${y.lead.deadline?.deadline ?? 'none printed'} · 2026 ${y2026 ? (y2026.open ? 'open' : 'closed') : 'not shown'} · dollars at the ${dollars?.rateYear ?? 'no'} rate · other ${y.other.lossYear} (${y.other.role})`
  check(`${c.day}: ${c.lead} losses lead, due ${c.due ?? 'no date printed'}, 2026 ${c.open2026 ? 'open' : 'closed'}, dollars ${c.rateYear ? `at the ${c.rateYear} rate` : 'not shown'}`,
    y.lead.lossYear === c.lead && (y.lead.deadline?.deadline ?? null) === c.due && y2026?.open === c.open2026 &&
    (dollars?.rateYear ?? null) === c.rateYear && y.other.lossYear === c.other && y.other.role === c.otherRole, said)
}

// The words.
{
  const jan = lfpYears('2027-01-02'), mar = lfpYears('2027-03-02')
  check('Jan 2, 2027: 2026 says "Apply by March 1, 2027"', applyByWords(jan.lead) === 'Apply by March 1, 2027', applyByWords(jan.lead) ?? 'null')
  check('Jan 2, 2027: 2027 is the new year with no due date invented for it', jan.other.role === 'new' && jan.other.deadline === null && applyByWords(jan.other) === null)
  check('Mar 2, 2027: 2026 reads closed, in those words, with the date', closedWords(mar.other) === 'Applications for 2026 losses closed March 1, 2027.', closedWords(mar.other))
  check('a closed year with no verified date says closed and prints no date', closedWords(lfpYears('2026-12-31').other) === 'Applications for 2025 losses are closed.', closedWords(lfpYears('2026-12-31').other))
}

// A rate belongs to its year.
{
  const d26 = estimateForLossYear(2026, 'beef_adult', 100, 2)
  check('2026 dollars are worked at the 2026 rate: 100 head × $35.66 × 60% × 2 payments = $4,279', d26?.rateYear === 2026 && Math.round(d26.cappedEstimate) === 4279, d26 ? `$${Math.round(d26.cappedEstimate)}` : 'null')
  check('2027 dollars do not exist until a 2027 notice is on file — never the 2026 rate under a 2027 label', estimateForLossYear(2027, 'beef_adult', 100, 2) === null && lfpRateNotice(2027) === null)
  check('the line in their place says the 2027 rate is not posted yet', rateNotPostedWords(2027) === 'The 2027 rate is not posted yet.', rateNotPostedWords(2027))
  check('a year older than any rate on file gets no dollars either', estimateForLossYear(2025, 'beef_adult', 100, 2) === null, rateNotPostedWords(2025))
  const n = lfpRateNotice(2026)
  check('the 2026 rate names FSA Notice LFP-7 on fsa.usda.gov', n?.name === 'FSA Notice LFP-7' && /^https:\/\/www\.fsa\.usda\.gov\//.test(n.url), n?.url ?? '')
  // FSA Notice LFP-7, table 2C, read Dec 19, 2026.
  const NOTICE: Record<string, number> = { beef_adult: 35.66, beef_non_adult_heavy: 26.74, beef_non_adult_light: 17.83, dairy_adult: 92.70, sheep_adult: 8.91, goat_adult: 8.91, deer: 8.91, equine: 26.38, elk: 19.26, reindeer: 7.84, alpacas: 7.84, emus: 18.25, llamas: 13.01, ostrich: 19.61 }
  const off = Object.entries(NOTICE).filter(([k, v]) => PAYMENT_RATES_2026.find(r => r.kind === k)?.monthlyRate2026 !== v)
  check('every 2026 rate checked against the notice matches it', off.length === 0, off.length ? off.map(([k, v]) => `${k} should be ${v}`).join(' · ') : `${Object.keys(NOTICE).length} rates`)
}

// The grazing window follows the year that leads, so nothing already written for 2026 is left behind.
{
  const w = (year: number) => resolveDefaultGrazingWindow('30069', undefined, year)
  check('Petroleum County, Jan 2, 2027: the window is still 2026\'s (May 1 – Dec 1, 2026), the one its snapshots are keyed on',
    w(lfpYears('2027-01-02').lead.lossYear).startDate === '2026-05-01' && w(lfpYears('2027-01-02').lead.lossYear).endDate === '2026-12-01', `${w(lfpYears('2027-01-02').lead.lossYear).startDate} – ${w(lfpYears('2027-01-02').lead.lossYear).endDate}`)
  check('Petroleum County, Mar 2, 2027: the window is 2027\'s, which has not begun', w(lfpYears('2027-03-02').lead.lossYear).startDate === '2027-05-01', w(lfpYears('2027-03-02').lead.lossYear).startDate)
  const today = lfpYears()
  check('today the default window is the leading year\'s', resolveDefaultGrazingWindow('30069').startDate === w(today.lead.lossYear).startDate, `${today.today}: ${today.lead.lossYear}`)
}

// Block 74 (ruling 5): the Thursday email asks the same year the screens do.
{
  const a = (day: string, fips = '30069') => alertGrazingWindow(fips, day)
  const said = (day: string, fips = '30069') => { const w = a(day, fips); return `${w.lossYear}: ${w.gp.startDate} – ${w.gp.endDate}${w.started ? '' : ' (not started)'}` }
  for (const day of ['2026-12-19', '2026-12-31', '2027-01-02', '2027-03-01', '2027-03-02', '2027-06-15', '2027-10-01'])
    check(`${day}: the Thursday email is about ${lfpYears(day).lead.lossYear}, the year the screens lead with`, a(day).lossYear === lfpYears(day).lead.lossYear && a(day).gp.startDate.startsWith(String(lfpYears(day).lead.lossYear)), said(day))
  check('Dec 19, 2026: the window is what the email used before this block (May 1 – Dec 1, 2026) — no county changes today', a('2026-12-19').gp.startDate === '2026-05-01' && a('2026-12-19').gp.endDate === '2026-12-01', said('2026-12-19'))
  check('Jan 2, 2027: still 2026\'s whole window, as before', a('2027-01-02').gp.startDate === '2026-05-01' && a('2027-01-02').gp.endDate === '2026-12-01' && a('2027-01-02').started, said('2027-01-02'))
  check('Mar 2, 2027: 2027\'s window, not opened — nothing is measured, so nothing is alerted (the old year sat here until October)', a('2027-03-02').lossYear === 2027 && !a('2027-03-02').started, said('2027-03-02'))
  check('Jun 15, 2027: 2027\'s window, ending today while it runs', a('2027-06-15').gp.startDate === '2027-05-01' && a('2027-06-15').gp.endDate === '2027-06-15' && a('2027-06-15').started, said('2027-06-15'))
  check('a county with no FSA period on file gets the screens\' generic season, never Oct 1 – Sep 30', a('2027-06-15', '99999').gp.startDate === '2027-05-01' && a('2027-06-15', '99999').gp.endDate === '2027-06-15', said('2027-06-15', '99999'))
  check('the words: what the data meets, and ask the office with the date lfpYears() holds', meetsRuleWords(3) === 'Drought data meets the rule for 3 monthly payments.' && meetsRuleWords(1) === 'Drought data meets the rule for 1 monthly payment.' && askFsaWords(lfpYears('2026-12-19').lead) === 'Ask your FSA county office. Applications for 2026 losses are due March 1, 2027.', askFsaWords(lfpYears('2026-12-19').lead))
  check('a year with no verified date prints none, and a closed year says closed', askFsaWords(lfpYears('2027-03-02').lead) === 'Ask your FSA county office when applications for 2027 losses are due.' && askFsaWords(lfpYears('2027-03-02').other) === 'Applications for 2026 losses closed March 1, 2027.', askFsaWords(lfpYears('2027-03-02').lead))
}

console.log(`\n${failures ? `${failures} FAILURE(S)` : 'all clear'}  —  ${suiteIdentity()}`)
process.exit(failures ? 1 : 0)
