/** Only the dev server has `/crash-test`; a build leaves it out. The installed Vite does not type `import.meta.env`. */
export const CRASH_TEST_ENABLED = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV)

/** Throws while rendering, so the error boundary can be tested. */
function CrashTestPage(): never {
  throw new Error('Crash test page')
}

export default CrashTestPage
