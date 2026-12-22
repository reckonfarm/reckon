import { placeColor } from '@/lib/places/kinds'

// Block 75: the kind's colour, small, beside a place's name. A picture only — the
// kind's word is always written beside it, so it is hidden from a screen reader.
export default function KindSwatch({ kind, className = '' }: { kind: string; className?: string }) {
  return <span aria-hidden className={`inline-block h-4 w-4 shrink-0 rounded-sm ${className}`} style={{ background: placeColor(kind) }} data-audit="kind-swatch" data-kind={kind} />
}
