import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { Kafka, logLevel } from 'kafkajs'
import { applyMovements, applyPushPort, createTrains, decodeEnvelope, prune, restore, serialise, snapshot } from './darwin.js'
import { NAPTAN_RAIL_URL, readStations } from './stations.js'

// Runs on a small always-on VM: follows the Darwin Push Port and Network Rail's train movements
// on the Rail Data Marketplace's Kafka, keeps every train's state, and every 30 seconds writes where trains are to Cloud
// Storage (rail/trains.json.gz), which the rail function serves. Settings come from the
// environment (see deploy/trains.env.example).

const env = (name, fallback) => {
  const value = process.env[name] ?? fallback
  if (value == null) throw new Error(`Set ${name}`)
  return value
}

const TOPIC = env('DARWIN_TOPIC', 'prod-1010-Darwin-Train-Information-Push-Port-IIII2_0-JSON')
const MOVEMENTS_TOPIC = env('MOVEMENTS_TOPIC', 'TRAIN_MVT_ALL_TOC')
const BUCKET = env('BUCKET', 'transport-loveliness.firebasestorage.app')
const OUTPUT = env('OUTPUT_PATH', 'rail/trains.json.gz')
// For trying it out locally: write the snapshot to this file instead of Cloud Storage.
const OUTPUT_FILE = process.env.OUTPUT_FILE
const STATE_DIR = env('STATE_DIR', '/var/lib/trains')
const SNAPSHOT_MS = 30_000
const CHECKPOINT_MS = 5 * 60_000
const STATIONS_MS = 24 * 3600_000

const log = (message, extra = {}) => console.log(JSON.stringify({ time: new Date().toISOString(), message, ...extra }))

const nowS = () => Math.floor(Date.now() / 1000)
const statePath = join(STATE_DIR, 'state.json')
const stationsPath = join(STATE_DIR, 'stations.csv')

const loadStations = async () => {
  try {
    const response = await fetch(NAPTAN_RAIL_URL, { signal: AbortSignal.timeout(60_000) })
    if (!response.ok) throw new Error(`NaPTAN responded with ${response.status}`)
    const csv = await response.text()
    await writeFile(stationsPath, csv)
    return readStations(csv)
  } catch (error) {
    log('Using the saved station list', { reason: error.message })
    return readStations(await readFile(stationsPath, 'utf8'))
  }
}

const saveAtomically = async (path, data) => {
  await writeFile(`${path}.tmp`, data)
  await rename(`${path}.tmp`, path)
}

await mkdir(STATE_DIR, { recursive: true })
let stations = await loadStations()
log('Stations loaded', { count: stations.size })

let state = createTrains()
try {
  state = restore(await readFile(statePath, 'utf8'))
  prune(state, nowS())
  log('State restored', { trains: state.trains.size })
} catch {
  log('Starting with no saved state')
}

// Uploads with the VM's own service account (from the metadata server), so no client library.
let token = null
const accessToken = async () => {
  if (!token || Date.now() > token.expires) {
    const response = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
      headers: { 'Metadata-Flavor': 'Google' },
    })
    if (!response.ok) throw new Error(`Metadata server responded with ${response.status}`)
    const { access_token: value, expires_in: seconds } = await response.json()
    token = { value, expires: Date.now() + (seconds - 60) * 1000 }
  }
  return token.value
}

const upload = async (data) => {
  const url = new URL(`https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(BUCKET)}/o`)
  url.searchParams.set('uploadType', 'media')
  url.searchParams.set('name', OUTPUT)
  const response = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/gzip' },
    body: data,
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error(`Cloud Storage responded with ${response.status}: ${(await response.text()).slice(0, 200)}`)
}

const save = OUTPUT_FILE ? (data) => saveAtomically(OUTPUT_FILE, data) : upload

let messages = 0
let failures = 0
const publish = async () => {
  const body = snapshot(state, stations, nowS())
  await save(gzipSync(JSON.stringify(body)))
  return { count: body.trains.length, labelled: body.trains.filter((t) => t.id && t.to).length }
}

setInterval(() => {
  const counts = { messages, failures }
  messages = 0
  failures = 0
  publish()
    .then(({ count, labelled }) => log('Snapshot written', { trains: count, labelled, known: state.trains.size, ...counts }))
    .catch((error) => log('Snapshot failed', { reason: error.message }))
}, SNAPSHOT_MS)

setInterval(() => {
  prune(state, nowS())
  saveAtomically(statePath, serialise(state)).catch((error) => log('Checkpoint failed', { reason: error.message }))
}, CHECKPOINT_MS)

setInterval(() => {
  loadStations()
    .then((next) => {
      stations = next
    })
    .catch((error) => log('Station refresh failed', { reason: error.message }))
}, STATIONS_MS)

const kafka = new Kafka({
  clientId: 'transport-loveliness-trains',
  brokers: [env('RDM_KAFKA_BOOTSTRAP')],
  ssl: true,
  sasl: { mechanism: 'plain', username: env('RDM_KAFKA_USERNAME'), password: env('RDM_KAFKA_PASSWORD') },
  logLevel: logLevel.WARN,
})
const follow = async (groupId, topic, apply) => {
  const consumer = kafka.consumer({ groupId })
  await consumer.connect()
  await consumer.subscribe({ topic, fromBeginning: false })
  await consumer.run({
    eachMessage: async ({ message }) => {
      messages++
      try {
        apply(message.value.toString())
      } catch {
        failures++
      }
    },
  })
  log('Following', { topic })
  return consumer
}

const consumers = await Promise.all([
  follow(env('RDM_KAFKA_GROUP_PUSH_PORT'), TOPIC, (value) => applyPushPort(state, decodeEnvelope(value), nowS())),
  follow(env('RDM_KAFKA_GROUP_TRAIN_MOVEMENTS'), MOVEMENTS_TOPIC, (value) => applyMovements(state, JSON.parse(value), nowS())),
])

const stop = async (signal) => {
  log('Stopping', { signal })
  await Promise.all(consumers.map((consumer) => consumer.disconnect().catch(() => {})))
  await saveAtomically(statePath, serialise(state)).catch(() => {})
  process.exit(0)
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
