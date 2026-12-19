// The one line that sits with every LFP dollar figure, for any county (Block 61,
// ruling 2). PK's words, as written. Dryline works the figure from the U.S.
// Drought Monitor and FSA's published rate; nobody at FSA has looked at this
// county or this herd. No hooks — server and client components both use it.
export const LFP_NOT_CONFIRMED = 'Estimate. Not confirmed by FSA. Your county office decides.'

export default function LfpNotConfirmed({ tone = 'light' }: { tone?: 'light' | 'onDark' }) {
  return (
    <p
      data-audit="lfp-not-confirmed"
      className={`font-dm-sans text-[14px] font-medium leading-relaxed ${tone === 'onDark' ? 'text-white' : 'text-ink'}`}
    >
      {LFP_NOT_CONFIRMED}
    </p>
  )
}
