'use client'

import { useState } from 'react'
import CountySelector from '@/app/dashboard/components/CountySelector'
import { countyLabel } from '@/lib/county-label'

// ─── The county, small in the header, as the control (Block 51, ruling 1) ────
// "Petroleum County, MT ▾". A tap opens the search and Near me that already
// exist; picking a county remembers it on this phone for good (the picker
// writes the county cookie). When the county is only a guess from the network's
// location it reads "Near Billings, MT ▾ · change" — rural cell service is
// often a long way off, so the fix is one tap and it sticks.
//
// Nothing here asks the phone where it is. Near me does, and only when tapped.
export default function MorningCountyControl({ name, state, near, guessed, basePath }: {
  name: string
  state: string
  /** 'Billings, MT' — the city an IP guess named, if it named one. */
  near: string | null
  /** The county came from the network's location, not from the person. */
  guessed: boolean
  basePath: string
}) {
  const [open, setOpen] = useState(false)
  const place = `${countyLabel(name)}, ${state}`
  return (
    <div data-audit="morning-county" data-guessed={guessed ? 'true' : 'false'}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        aria-label={`${guessed ? `Near ${near ?? place}` : place}. Change county`}
        className="flex min-h-[48px] w-full items-center gap-1 text-left font-dm-sans text-[16px] text-ink"
        data-audit="morning-county-button">
        <span className="truncate font-semibold">{guessed ? `Near ${near ?? place}` : place}</span>
        <span aria-hidden className="shrink-0">▾</span>
        {guessed && <span className="shrink-0 font-semibold text-forest-green underline underline-offset-2"> · change</span>}
      </button>
      {open && (
        <div className="pb-3" data-audit="morning-county-chooser">
          <CountySelector selectedCounty={null} basePath={basePath} />
        </div>
      )}
    </div>
  )
}
