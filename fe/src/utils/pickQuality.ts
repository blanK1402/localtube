/** The highest of the qualities the video has that is not above the default; the lowest if all are above it. */
export function pickQuality(available: number[], wanted: number): number {
  if (available.length === 0) return wanted
  const under = available.filter((height) => height <= wanted)
  return under.length > 0 ? Math.max(...under) : Math.min(...available)
}
