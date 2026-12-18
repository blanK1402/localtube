/** How far `done` is of `total`, as a whole number from 0 to 100; `null` while either is unknown. */
export function percentOf(done: number | null | undefined, total: number | null | undefined): number | null {
  return done != null && total ? Math.min(100, Math.round((done / total) * 100)) : null
}
