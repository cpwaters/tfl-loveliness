import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In development, /api/rail/* goes to the Firebase Functions emulator (npm run emulators).
// In production, Firebase Hosting rewrites it to the deployed function (see firebase.json).
const railProxy = {
  '/api/rail': {
    target: 'http://127.0.0.1:5001',
    rewrite: (path) => path.replace(/^\/api\/rail/, '/transport-loveliness/europe-west2/rail'),
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: railProxy },
  preview: { proxy: railProxy },
})
