// County names in the counties table already end in "County" ("Petroleum County"); some
// do not ("Baltimore city"). Say "County" once, never twice.
export const countyLabel = (name: string) => /\bcounty$/i.test(name.trim()) ? name.trim() : `${name.trim()} County`
