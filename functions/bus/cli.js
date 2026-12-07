// Build the bus data locally from downloaded files, for the emulator or for testing:
//   node bus/cli.js --gtfs itm_north_west_gtfs.zip --naptan naptan.csv --out .bus-data
// Then set BUS_DATA_DIR=.bus-data in functions/.env.local.
import { createReadStream } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { buildBusData } from './build.js'

const { values } = parseArgs({
  options: {
    gtfs: { type: 'string' },
    naptan: { type: 'string' },
    out: { type: 'string', default: '.bus-data' },
    date: { type: 'string' },
  },
})

if (!values.gtfs || !values.naptan) {
  console.error('Usage: node bus/cli.js --gtfs <gtfs.zip> --naptan <naptan.csv> [--out dir] [--date YYYY-MM-DD]')
  process.exit(1)
}

const started = Date.now()
const current = await buildBusData({
  openGtfs: () => values.gtfs,
  openNaptan: () => createReadStream(values.naptan),
  now: values.date ? Date.parse(`${values.date}T08:00:00Z`) : Date.now(),
  write: async (path, data) => {
    const file = join(values.out, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, data)
  },
  log: (message) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${message}`),
})

console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s:`, current)
console.log(`Peak memory: ${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MB`)
