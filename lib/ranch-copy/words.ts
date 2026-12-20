// ─── A copy of your records — the words (Block 71) ────────────────────────────
// Isomorphic: the route answers with these and the Account row paints them, so
// a refusal reads the same from either side.

export const COPY_TITLE = 'Get a copy of your records'
export const COPY_UNDER = 'Everything your ranch has put in, in plain files. Made fresh each time.'
export const COPY_MAKING = 'Making your copy…'
export const COPY_OWNER_ONLY = 'Only the ranch owner can get a copy.'
export const COPY_JUST_MADE = 'Your copy was just made. Try again in a minute.'
export const COPY_NO_SIGNAL = 'Needs signal. Try again when you have it.'
export const COPY_FAILED = 'Your copy could not be made just now. Try again in a minute.'
/** "Copy made 2:05 PM." */
export const copyMade = (time: string) => `Copy made ${time}.`

/** One copy a minute per ranch. */
export const COPY_WAIT_SECONDS = 60
