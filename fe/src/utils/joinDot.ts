/** Joins the parts that have a text with a middle dot: `a · b`. Empty, `null` and `false` parts are left out. */
export function joinDot(parts: ReadonlyArray<string | number | null | undefined | false>): string {
  return parts.filter(Boolean).join(' · ')
}
