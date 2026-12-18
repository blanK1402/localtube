/** Where a search is answered from: the stored videos (`offline`, the default), or only the videos downloaded to disk (`downloaded`). */
export type SearchMode = 'offline' | 'downloaded'

export function isSearchMode(value: unknown): value is SearchMode {
  return value === 'offline' || value === 'downloaded'
}
