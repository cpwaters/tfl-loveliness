import { readFile } from 'node:fs/promises'
import { onRequest } from 'firebase-functions/v2/https'
import { defineBoolean, defineSecret, defineString } from 'firebase-functions/params'
import { logger } from 'firebase-functions'
import { tidyBoard } from './darwin.js'

// Consumer key for the Rail Data Marketplace "Live Departure Board" product, sent in an
// x-apikey header (the gateway rejects Basic auth). Set with:
//   firebase functions:secrets:set DARWIN_API_KEY
const DARWIN_API_KEY = defineSecret('DARWIN_API_KEY')

// The GetDepBoardWithDetails endpoint from your RDM subscription's Specification page,
// without the trailing /{crs}. Set in functions/.env.
const DARWIN_BOARD_URL = defineString('DARWIN_BOARD_URL', {
  description: 'Rail Data Marketplace GetDepBoardWithDetails URL, without the trailing /{crs}',
})

// Serve fixtures/sample-board.json instead of calling Darwin (local development).
const DARWIN_USE_FIXTURE = defineBoolean('DARWIN_USE_FIXTURE', { default: false })

const CRS_IN_PATH = /\/departures\/([A-Za-z]{3})\/?$/
const MAX_ROWS = 10
const TIMEOUT_MS = 10_000

class UpstreamError extends Error {
  constructor(status) {
    super(`Darwin responded with ${status}`)
    this.status = status
  }
}

const fetchBoard = async (crs) => {
  const response = await fetch(`${DARWIN_BOARD_URL.value()}/${crs}?numRows=${MAX_ROWS}`, {
    headers: { 'x-apikey': DARWIN_API_KEY.value(), accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new UpstreamError(response.status)
  return response.json()
}

const loadFixture = async () =>
  JSON.parse(await readFile(new URL('./fixtures/sample-board.json', import.meta.url), 'utf8'))

// GET /api/rail/departures/{CRS} (via the Hosting rewrite) or /departures/{CRS} (direct).
export const rail = onRequest(
  { region: 'europe-west2', secrets: [DARWIN_API_KEY], memory: '256MiB', maxInstances: 5, timeoutSeconds: 20 },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.set('Allow', 'GET').status(405).json({ error: 'Method not allowed' })
      return
    }

    const crs = req.path.match(CRS_IN_PATH)?.[1]?.toUpperCase()
    if (!crs) {
      res.status(404).json({ error: 'Use /api/rail/departures/{CRS}, e.g. /api/rail/departures/MAN' })
      return
    }

    try {
      if (DARWIN_USE_FIXTURE.value()) {
        const board = tidyBoard(await loadFixture())
        res.set('Cache-Control', 'no-store')
        res.json({ ...board, station: { name: `Sample data (${crs})`, crs }, sample: true })
        return
      }
      // Let the Hosting CDN absorb repeat requests for the same station.
      res.set('Cache-Control', 'public, max-age=15, s-maxage=20, stale-while-revalidate=20')
      res.json(tidyBoard(await fetchBoard(crs)))
    } catch (error) {
      logger.error('Darwin request failed', {
        crs,
        status: error.status ?? null,
        reason: error.message,
        code: error.cause?.code ?? null,
        hint: [401, 403].includes(error.status)
          ? 'Key rejected - check DARWIN_API_KEY is for the Live Departure Board product'
          : undefined,
      })
      const notFound = error.status === 404
      res.set('Cache-Control', 'no-store')
      res.status(notFound ? 404 : 502).json({
        error: notFound ? `No station with code ${crs}` : 'Live rail data is unavailable right now',
      })
    }
  },
)
