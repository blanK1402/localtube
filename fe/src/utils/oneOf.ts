/**
 * Type guard for `usePersistedState`: true when the saved value is one of the choices. A stale or
 * edited value in localStorage then falls back to the default instead of breaking the screen.
 */
export function oneOf<T extends string>(choices: readonly T[]): (value: unknown) => value is T {
  return (value: unknown): value is T => typeof value === 'string' && (choices as readonly string[]).includes(value)
}
