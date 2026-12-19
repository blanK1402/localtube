import type { ServerOptions as HttpsServerOptions } from 'node:https'
import { existsSync, readFileSync } from 'node:fs'

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// HTTPS for the phone: certificate made with mkcert (fe/certs, not in git). Without the
// files the dev server keeps plain HTTP.
const certDir = new URL('./certs/', import.meta.url)
const https =
  existsSync(new URL('local-cert.pem', certDir)) && existsSync(new URL('local-key.pem', certDir))
    ? {
        cert: readFileSync(new URL('local-cert.pem', certDir)),
        key: readFileSync(new URL('local-key.pem', certDir)),
      }
    : undefined

// Where the API listens: port 8100 everywhere (start.ps1, the Makefile, docker-compose). Plain
// `uvicorn` uses 8000, so the API must be started with `--port 8100`. Port 8000 is often reserved
// by Windows (WinError 10013).
const apiTarget = 'http://localhost:8100'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // player-kit ships its TypeScript source: Vite compiles it as the app's own code.
  optimizeDeps: { exclude: ['player-kit'] },
  server: {
    host: true,
    port: 5174,
    strictPort: true,
    https,
    proxy: {
      '/api': apiTarget,
    },
  },
  // The phone needs HTTPS to install the app, so PREVIEW_HTTPS=1 gives the preview HTTPS too
  // (another port, see the README). Vite types do not allow `false`,
  // but at runtime it switches HTTPS off: `undefined` would inherit the dev server's HTTPS.
  preview: {
    https: (process.env.PREVIEW_HTTPS ? https : false) as HttpsServerOptions | undefined,
  },
})
