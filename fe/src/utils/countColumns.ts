/** Returns how many tiles of `minWidth` pixels fit in `width` pixels, separated by `gap`. */
export function countColumns(width: number, minWidth: number, gap: number): number {
  return Math.max(1, Math.floor((width + gap) / (minWidth + gap)))
}
