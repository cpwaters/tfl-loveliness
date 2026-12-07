import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In production, Firebase Hosting rewrites /api/rail/* and /api/bus/* to the deployed functions
// (see firebase.json). In development they are proxied to:
// - the deployed functions by default, so the site works without anything else running;
// - the Functions emulator with API_TARGET=emulator (npm run dev:emulator), for working on functions/.
const API_PREFIXES = { '/api/rail': 'rail', '/api/bus': 'bus' }

const apiProxy = Object.fromEntries(
  Object.entries(API_PREFIXES).map(([prefix, fn]) => [
    prefix,
    process.env.API_TARGET === 'emulator'
      ? {
          target: 'http://127.0.0.1:5001',
          rewrite: (path) => path.replace(prefix, `/transport-loveliness/europe-west2/${fn}`),
        }
      : { target: 'https://transport-loveliness.web.app', changeOrigin: true },
  ]),
)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
})
