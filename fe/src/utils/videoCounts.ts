import type { SelectOption } from '../components/Select'

/** How many videos a channel can be given: the numbers offered by every count select. */
const VIDEO_COUNTS = [1, 2, 3, 5, 10, 20, 50]

/** Options of the selects that choose how many videos. */
export const VIDEO_COUNT_OPTIONS: SelectOption<number>[] = VIDEO_COUNTS.map((value) => ({
  value,
  label: String(value),
}))
