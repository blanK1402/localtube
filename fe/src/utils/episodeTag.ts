/** The episode number as a download list shows it: `E01`, `E12`, `E104`. */
export function episodeTag(number: number): string {
  return `E${String(number).padStart(2, '0')}`
}
