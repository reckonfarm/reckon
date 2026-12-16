import type { Dot } from '@/lib/markets/board'

// ─── Sales as dots (Block 65) ────────────────────────────────────────────────
// One dot per sale, oldest on the left, higher when the class brought more.
// DOTS, never a line: nothing was sold between two sales, so nothing is drawn
// between them. A sale off fewer head than the floor is an open dot. This is
// the whole chart — no axis, no range picker, no overlay.
const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export default function SaleDots({ dots, unit, size = 'row', audit = 'sale-dots' }: { dots: Dot[]; unit: 'cwt' | 'head'; size?: 'row' | 'bunch'; audit?: string }) {
  if (dots.length === 0) return null
  const big = size === 'bunch'
  const step = big ? 22 : 11, h = big ? 56 : 18, r = big ? 5 : 3, pad = r + 1.5
  const w = pad * 2 + step * (dots.length - 1)
  const lo = Math.min(...dots.map(d => d.price)), hi = Math.max(...dots.map(d => d.price))
  const y = (p: number) => (hi === lo ? h / 2 : pad + (1 - (p - lo) / (hi - lo)) * (h - pad * 2))
  const last = dots[dots.length - 1]
  const said = `Last ${dots.length} ${dots.length === 1 ? 'sale' : 'sales'}, ${fmt(dots[0].date)} to ${fmt(last.date)}: low $${lo.toFixed(2)}, high $${hi.toFixed(2)}, newest $${last.price.toFixed(2)} per ${unit === 'cwt' ? 'cwt' : 'head'}`
  return (
    <svg role="img" aria-label={said} width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 text-forest-green" data-audit={audit} data-dots={dots.length}>
      {dots.map((d, i) => (
        <circle key={d.date} cx={pad + i * step} cy={y(d.price)} r={r}
          fill={d.thin ? '#FFFFFF' : 'currentColor'} stroke="currentColor" strokeWidth={1.5}
          opacity={i === dots.length - 1 ? 1 : 0.55} data-date={d.date} data-thin={d.thin ? 'true' : 'false'} />
      ))}
    </svg>
  )
}
