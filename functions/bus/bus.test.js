import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { crc32, gunzipSync } from 'node:zlib'
import { finaliseBoard, nearbyStops, prepareIndex, scheduledDepartures, searchStops, upcomingDepartures } from './api.js'
import { buildBusData, modeOf } from './build.js'
import { serviceMasks } from './calendar.js'
import { parseCsvLine, parseGtfsTime } from './csv.js'
import { decodePositions, decodeVehicles, encodeFeed } from './gtfsrt.js'
import { cellBox, createVehicleSource, estimateDeparture, liveEstimates, locateOnTrip } from './live.js'
import { areaServices, labelVehicles, parseBox, serviceDetail, servicesOverview, vehicleTrip } from './network.js'
import { CURRENT_PATH, ROUTE_SHARDS, routesPath, servicesPath, shardOf, shardPath, stopsPath, tripsPath } from './shard.js'
import { addDays, londonDate, serviceDayStart } from './time.js'

// A minimal uncompressed zip, enough for the streaming reader.
const makeZip = (files) => {
  const parts = []
  const central = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const nameBuf = Buffer.from(name)
    const data = Buffer.from(text)
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    const header = Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50, 0)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(20, 6)
    header.writeUInt32LE(crc, 16)
    header.writeUInt32LE(data.length, 20)
    header.writeUInt32LE(data.length, 24)
    header.writeUInt16LE(nameBuf.length, 28)
    header.writeUInt32LE(offset, 42)
    parts.push(local, nameBuf, data)
    central.push(header, nameBuf)
    offset += 30 + nameBuf.length + data.length
  }
  const centralBuf = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(centralBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, centralBuf, end])
}

// Monday 7 December 2026, 08:00 UK time.
const NOW = Date.UTC(2026, 11, 7, 8)

const GTFS = {
  'agency.txt': 'agency_id,agency_name\nOP1,"Bee Network"\n',
  'stops.txt': [
    'stop_id,stop_code,stop_name,stop_lat,stop_lon,location_type',
    'S1,,"Piccadilly Gardens",53.48068,-2.23536,0',
    'S2,,"Market Street",53.48200,-2.24000,0',
    'S3,,"Shudehill Interchange",53.48500,-2.23900,0',
    'ST,,"A station",53.48,-2.23,1',
  ].join('\n'),
  'routes.txt': 'route_id,agency_id,route_short_name,route_long_name,route_type\nR1,OP1,"33","",3\nR2,OP1,"","Yellow Line",0\n',
  'calendar.txt': [
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
    'WD,1,1,1,1,1,0,0,20260101,20271231',
    'SU,0,0,0,0,0,0,1,20260101,20271231',
  ].join('\n'),
  'calendar_dates.txt': 'service_id,date,exception_type\nSU,20261208,1\nWD,20261208,2\n',
  'trips.txt': [
    'route_id,service_id,trip_id,trip_headsign',
    'R1,WD,T1,"Shudehill"',
    'R2,WD,T2,',
    'R1,SU,T3,"Sunday service"',
  ].join('\n'),
  'shapes.txt': 'shape_id,shape_pt_lat\nX,1\n',
  'stop_times.txt': [
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type',
    'T1,08:10:00,08:10:00,S1,1,0',
    'T1,08:15:00,08:15:00,S2,2,1',
    'T1,08:20:00,08:20:00,S3,3,0',
    'T2,24:30:00,24:30:00,S1,1,0',
    'T2,24:40:00,24:40:00,S3,2,0',
    'T3,09:00:00,09:00:00,S1,1,0',
    'T3,09:10:00,09:10:00,S3,2,0',
  ].join('\n'),
}

const NAPTAN = 'ATCOCode,CommonName,Indicator,LocalityName,Status\nS1,Piccadilly Gardens,Stop R,Manchester City Centre,active\n'

const build = async () => {
  const files = new Map()
  const current = await buildBusData({
    openGtfs: () => makeZip(GTFS),
    openNaptan: () => Readable.from([NAPTAN]),
    write: async (path, data) => files.set(path, data),
    now: NOW,
  })
  const json = (path) => JSON.parse(path.endsWith('.gz') ? gunzipSync(files.get(path)) : files.get(path))
  return {
    current,
    files,
    json,
    shard: (id) => json(shardPath(current.version, shardOf(id))),
    tripStops: (id) => json(tripsPath(current.version, shardOf(id))).trips[id]?.s ?? null,
  }
}

test('parses quoted CSV fields and GTFS times', () => {
  assert.deepEqual(parseCsvLine('a,"b, c","say ""hi""",'), ['a', 'b, c', 'say "hi"', ''])
  assert.deepEqual(parseCsvLine('1,2,3'), ['1', '2', '3'])
  assert.equal(parseGtfsTime('25:10:30'), 25 * 3600 + 610 + 20)
})

test('service masks follow weekdays, date ranges and exceptions', () => {
  const dates = ['20261207', '20261208', '20261213'] // Mon, Tue, Sun
  const calendar = [{ service_id: 'WD', monday: '1', tuesday: '1', sunday: '0', start_date: '20260101', end_date: '20261207' }]
  const exceptions = [
    { service_id: 'WD', date: '20261213', exception_type: '1' },
    { service_id: 'X', date: '20261208', exception_type: '1' },
  ]
  const masks = serviceMasks(calendar, exceptions, dates)
  assert.equal(masks.get('WD'), 0b101) // Tuesday is after end_date; Sunday added
  assert.equal(masks.get('X'), 0b010)
})

test('UK dates and service day starts, including clock changes', () => {
  assert.equal(londonDate(Date.UTC(2026, 6, 1, 23, 30)), '20260702') // BST: already the 2nd
  assert.equal(addDays('20261231', 1), '20270101')
  assert.equal(serviceDayStart('20261207'), Date.UTC(2026, 11, 7))
  assert.equal(serviceDayStart('20260701'), Date.UTC(2026, 5, 30, 23))
  // Clocks go back on 25 Oct 2026: GTFS day starts at noon (GMT) minus 12h, i.e. 00:00 UTC.
  assert.equal(serviceDayStart('20261025'), Date.UTC(2026, 9, 25))
})

test('route types map to modes', () => {
  assert.equal(modeOf('3'), 'bus')
  assert.equal(modeOf('0'), 'tram')
  assert.equal(modeOf('200'), 'coach')
  assert.equal(modeOf('715'), 'bus')
  assert.equal(modeOf('1000'), 'ferry')
})

test('reads zip entries in the order it needs, whatever order the zip has', async () => {
  const reversed = Object.fromEntries(Object.entries(GTFS).reverse())
  const files = new Map()
  let cleaned = false
  await buildBusData({
    openGtfs: () => makeZip(reversed),
    openNaptan: () => Readable.from([NAPTAN]),
    write: async (path, data) => files.set(path, data),
    afterGtfs: async () => {
      cleaned = true
    },
    now: NOW,
  })
  assert.ok(cleaned)
  assert.ok(files.has(CURRENT_PATH))
})

test('builds per-stop departures for the next three days', async () => {
  const { current, files, json, shard } = await build()
  assert.deepEqual(current.dates, ['20261207', '20261208', '20261209'])
  assert.ok(files.has(CURRENT_PATH))
  assert.deepEqual(json(CURRENT_PATH).version, current.version)

  const s1 = shard('S1').stops.S1
  assert.deepEqual(s1.m, ['Piccadilly Gardens', 'Stop R', 'Manchester City Centre', 53.48068, -2.23536])
  // Mon: T1 08:10 and T2 24:30. Tue: WD removed, SU added -> T3 09:00. Wed: T1 and T2.
  const times = s1.d.map((list) => list.filter((_, k) => k % 3 === 0))
  assert.deepEqual(times, [[29400, 88200], [32400], [29400, 88200]])
  // Every departure here is from the first stop of its trip.
  assert.deepEqual(s1.d[0].filter((_, k) => k % 3 === 2), [0, 0])

  // S2 is drop-off only and S3 is the last stop of every trip: served, but no departures.
  assert.deepEqual(shard('S2').stops.S2.d, [[], [], []])
  assert.deepEqual(shard('S3').stops.S3.d, [[], [], []])
  assert.equal(shard('ST').stops.ST, undefined)

  const index = json(stopsPath(current.version))
  assert.deepEqual(index.stops.map((s) => s[0]).sort(), ['S1', 'S2', 'S3'])

  // Each trip's route, destination and stops in order (position and time), for live estimates.
  assert.deepEqual(json(tripsPath(current.version, shardOf('T1'))).trips.T1, {
    r: 'R1',
    h: 'Shudehill',
    s: [53.48068, -2.23536, 29100 + 300, 53.482, -2.24, 29700, 53.485, -2.239, 30000],
  })
  assert.deepEqual(index.stops.find((s) => s[0] === 'S1')[6], ['33', 'Yellow Line'])
})

test('upcoming departures turn service-day times into real times', async () => {
  const { shard } = await build()
  const board = upcomingDepartures(shard('S1'), 'S1', NOW)
  assert.equal(board.stop.indicator, 'Stop R')
  assert.deepEqual(
    board.departures.map((d) => [d.line, d.destination, d.mode, d.scheduled]),
    [['33', 'Shudehill', 'bus', '2026-12-07T08:10:00.000Z']],
  )

  // Just after midnight: Monday's 24:30 tram (destination from its last stop) is next.
  const late = upcomingDepartures(shard('S1'), 'S1', Date.UTC(2026, 11, 8, 0, 20))
  assert.deepEqual(late.departures[0], {
    id: 'T2:20261207',
    tripId: 'T2',
    line: 'Yellow Line',
    destination: 'Shudehill Interchange',
    operator: 'Bee Network',
    mode: 'tram',
    scheduled: '2026-12-08T00:30:00.000Z',
    expected: null,
    live: false,
  })
  assert.equal(upcomingDepartures(shard('S1'), 'NOPE', NOW), null)
})

test('searches stops by words and finds nearby stops', async () => {
  const { current, json } = await build()
  const index = prepareIndex(json(stopsPath(current.version)))

  assert.deepEqual(searchStops(index, 'picc gard').map((s) => s.id), ['S1'])
  assert.deepEqual(searchStops(index, 'manchester stop r')[0].lines, ['33', 'Yellow Line'])
  assert.deepEqual(searchStops(index, 'street').map((s) => s.id), ['S2'])
  assert.deepEqual(searchStops(index, 'zzz'), [])
  // "m" matches Manchester (S1) and Market Street (S2); the stop with departures comes first.
  assert.deepEqual(searchStops(index, 'm').map((s) => s.id), ['S1', 'S2'])

  // S2 is within range but nothing departs from it.
  const near = nearbyStops(index, 53.4807, -2.2354, { radius: 400 })
  assert.deepEqual(near.map((s) => [s.id, s.distance]), [['S1', 3]])
})

// A straight trip north: stops every ~1.1 km (0.01 degrees of latitude), two minutes apart,
// starting 08:00 (28800 s).
const LINE = [53.40, -2.20, 28800, 53.41, -2.20, 28920, 53.42, -2.20, 29040, 53.43, -2.20, 29160, 53.44, -2.20, 29280]
const DAY = serviceDayStart('20261207')

test('places a bus on its route and estimates its delay', () => {
  // Halfway between stops 1 and 2, reported at 08:05 when the timetable says 08:03.
  const vehicle = { lat: 53.415, lon: -2.2002, reportedAt: DAY + 29100_000, vehicle: 'MX21AVG' }
  const located = locateOnTrip(LINE, vehicle.lat, vehicle.lon, 29100)
  assert.equal(located.segment, 1)
  assert.ok(Math.abs(located.fraction - 0.5) < 0.01)
  assert.ok(located.distance < 20)

  const estimate = estimateDeparture({ tripStops: LINE, position: 4, vehicle, dayStart: DAY })
  assert.equal(estimate.passed, false)
  assert.equal(estimate.delay, 120)
  assert.equal(estimate.expected, DAY + (29280 + 120) * 1000)
  assert.equal(estimate.vehicle, 'MX21AVG')

  // The same bus has already gone past stop 1.
  assert.deepEqual(estimateDeparture({ tripStops: LINE, position: 1, vehicle, dayStart: DAY }), { passed: true })
  // Standing at stop 1 (within GPS error) it hasn't left yet.
  const atStop = { ...vehicle, lat: 53.4101 }
  assert.equal(estimateDeparture({ tripStops: LINE, position: 1, vehicle: atStop, dayStart: DAY }).passed, false)

  // 2 km off the route: can't be placed.
  assert.equal(estimateDeparture({ tripStops: LINE, position: 4, vehicle: { ...vehicle, lon: -2.17 }, dayStart: DAY }), null)
})

test('caps early running, and a bus waiting at the start leaves on time', () => {
  // Five minutes early, mid-route: predicted at most two minutes early.
  const early = { lat: 53.425, lon: -2.2, reportedAt: DAY + (28980 - 300) * 1000 }
  assert.equal(estimateDeparture({ tripStops: LINE, position: 4, vehicle: early, dayStart: DAY }).delay, -120)

  // Sitting at the first stop ten minutes before departure.
  const waiting = { lat: 53.40, lon: -2.2, reportedAt: DAY + (28800 - 600) * 1000 }
  const estimate = estimateDeparture({ tripStops: LINE, position: 2, vehicle: waiting, dayStart: DAY })
  assert.equal(estimate.delay, 0)
  assert.equal(estimate.expected, DAY + 29040_000)
})

test('loops: the schedule picks the right pass of a stop visited twice', () => {
  // Out to 53.42 and back: the bus at 53.41 could be on stretch 0-1 (08:01) or 3-4 (08:07).
  const loop = [53.40, -2.2, 28800, 53.41, -2.2, 28860, 53.42, -2.2, 28920, 53.41, -2.2, 29220, 53.40, -2.2, 29280]
  assert.equal(locateOnTrip(loop, 53.405, -2.2, 29250).segment, 3)
  assert.equal(locateOnTrip(loop, 53.405, -2.2, 28830).segment, 0)
})

test('decodes GTFS-RT vehicle positions, keeping the newest report per trip', () => {
  const buffer = encodeFeed({
    header: { gtfsRealtimeVersion: '2.0', timestamp: 1796637626 },
    entity: [
      { id: 'a', vehicle: { trip: { tripId: 'T1', startDate: '20261207' }, position: { latitude: 53.4, longitude: -2.2 }, timestamp: 100, vehicle: { label: 'OLD' } } },
      { id: 'b', vehicle: { trip: { tripId: 'T1', startDate: '20261207' }, position: { latitude: 53.5, longitude: -2.3 }, timestamp: 200, vehicle: { id: 'NEW' } } },
      { id: 'c', vehicle: { position: { latitude: 53.4, longitude: -2.2 }, timestamp: 200 } },
    ],
  })
  const vehicles = decodeVehicles(buffer)
  assert.deepEqual([...vehicles.keys()], ['T1:20261207'])
  const v = vehicles.get('T1:20261207')
  assert.equal(v.reportedAt, 200_000)
  assert.equal(v.vehicle, 'NEW')
  assert.ok(Math.abs(v.lat - 53.5) < 1e-5)
})

test('nearby stops share one bounding box request', async () => {
  const a = cellBox(53.481, -2.236)
  const b = cellBox(53.489, -2.241)
  assert.equal(a.key, b.key)
  // Cell 53.4-53.5 N, 2.25-2.10 W, plus 0.25 degrees north-south and 0.4 east-west.
  assert.equal(a.boundingBox, '-2.650,53.150,-1.700,53.750')

  let calls = 0
  const source = createVehicleSource(async () => {
    calls++
    return encodeFeed({ entity: [] })
  })
  await Promise.all([source(53.481, -2.236), source(53.489, -2.241)])
  assert.equal(calls, 1)
})

test('live estimates reorder the board, drop passed buses and keep late ones', async () => {
  const { shard, tripStops } = await build()
  // 08:12 Monday: T1 was due at 08:10 but is tracked still at the first stop, 5 min late.
  const now = Date.UTC(2026, 11, 7, 8, 12)
  const scheduled = scheduledDepartures(shard('S1'), 'S1', now)
  assert.deepEqual(scheduled.departures.map((d) => d.id), ['T1:20261207'])

  // Without a live bus, the 08:10 has gone.
  assert.deepEqual(finaliseBoard(scheduled, new Map(), now).departures, [])

  const vehicles = new Map([['T1:20261207', { lat: 53.48068, lon: -2.23536, reportedAt: now - 10_000, vehicle: 'SK16GXM' }]])
  const estimates = await liveEstimates(scheduled.departures, now, { getVehicles: async () => vehicles, getTripStops: async (id) => tripStops(id) })
  const board = finaliseBoard(scheduled, estimates, now)
  assert.equal(board.departures.length, 1)
  assert.equal(board.departures[0].live, true)
  assert.equal(board.departures[0].vehicle, 'SK16GXM')
  assert.equal(board.departures[0].delayMinutes, 2)
  assert.equal(board.departures[0].expected, new Date(now).toISOString())

  // A stale position is ignored.
  const stale = new Map([['T1:20261207', { ...vehicles.get('T1:20261207'), reportedAt: now - 10 * 60_000 }]])
  assert.equal((await liveEstimates(scheduled.departures, now, { getVehicles: async () => stale, getTripStops: tripStops })).size, 0)
})

test('shows a journey published under several trip ids once, preferring the live copy', () => {
  const at = Date.UTC(2026, 11, 7, 11, 1)
  const base = { line: '75', destination: 'Cribbs Causeway', operator: 'First', mode: 'bus', at, date: '20261207', position: 3 }
  const scheduled = {
    stop: { id: 'S' },
    departures: [
      { ...base, id: 'A:20261207', tripId: 'A' },
      { ...base, id: 'B:20261207', tripId: 'B' },
      { ...base, id: 'C:20261207', tripId: 'C', destination: 'Bradley Stoke' },
    ],
  }
  const now = at - 5 * 60_000
  assert.deepEqual(finaliseBoard(scheduled, new Map(), now).departures.map((d) => d.tripId), ['A', 'C'])

  const estimates = new Map([['B:20261207', { passed: false, expected: at + 60_000, delay: 60, vehicle: 'X' }]])
  const board = finaliseBoard(scheduled, estimates, now)
  assert.deepEqual(board.departures.map((d) => [d.tripId, d.live]), [['C', false], ['B', true]])
})

// A town service crossing from Greater Manchester (180) into Lancashire (250), and a tram whose
// stops have national codes (940) but sit in Manchester.
const NETWORK_GTFS = {
  'agency.txt': 'agency_id,agency_name,agency_noc\nOP1,"Stagecoach Manchester",SCMN\nOP2,"Bee Network",BNSM\nOP3,"Metrolink",MET\n',
  'stops.txt': [
    'stop_id,stop_name,stop_lat,stop_lon',
    '1800BNIN0A1,"Bolton Interchange",53.5770,-2.4280',
    '1800BN00001,"Moss Bank",53.6000,-2.4300',
    '1800BN00002,"Egerton",53.6300,-2.4350',
    '2500DCL0001,"Darwen Circus",53.6980,-2.4610',
    '2500DCL0002,"Blackburn Bus Station",53.7480,-2.4820',
    '9400ZZMAPGD1,"Piccadilly Gardens",53.48068,-2.23536',
    '9400ZZMAVIC1,"Victoria",53.48770,-2.24260',
    '1800EB00001,"Piccadilly Gardens Stop D",53.48100,-2.23600',
  ].join('\n'),
  'routes.txt': 'route_id,agency_id,route_short_name,route_long_name,route_type\nR1,OP1,"1","",3\nR2,OP2,"X1","",3\nR3,OP3,"","Yellow Line",0\nR4,OP2,"501","",3\n',
  'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nD,1,1,1,1,1,1,1,20260101,20271231\n',
  'trips.txt': [
    'route_id,service_id,trip_id,trip_headsign,direction_id',
    'R1,D,N1,"Blackburn",0',
    'R1,D,N2,"Blackburn",0',
    'R1,D,N3,"Egerton",0',
    'R1,D,S1,"Bolton",1',
    'R2,D,X1,"Egerton",',
    'R3,D,M1,"Victoria",0',
    'R4,D,C1,"Bolton",0',
  ].join('\n'),
  'stop_times.txt': [
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence',
    ...['N1', 'N2'].flatMap((t, n) =>
      ['1800BNIN0A1', '1800BN00001', '1800BN00002', '2500DCL0001', '2500DCL0002'].map((stop, i) => `${t},0${7 + n}:${10 + i * 5}:00,0${7 + n}:${10 + i * 5}:00,${stop},${i + 1}`),
    ),
    'N3,09:10:00,09:10:00,1800BNIN0A1,1',
    'N3,09:20:00,09:20:00,1800BN00002,2',
    ...['2500DCL0002', '2500DCL0001', '1800BN00002', '1800BN00001', '1800BNIN0A1'].map((stop, i) => `S1,10:${10 + i * 5}:00,10:${10 + i * 5}:00,${stop},${i + 1}`),
    'X1,11:00:00,11:00:00,1800BNIN0A1,1',
    'X1,11:20:00,11:20:00,1800BN00002,2',
    'M1,12:00:00,12:00:00,9400ZZMAPGD1,1',
    'M1,12:04:00,12:04:00,9400ZZMAVIC1,2',
    'C1,13:00:00,13:00:00,1800BNIN0A1,1',
    'C1,13:10:00,13:10:00,1800BN00001,2',
    'C1,13:20:00,13:20:00,1800BN00002,3',
    'C1,13:30:00,13:30:00,1800BNIN0A1,4',
  ].join('\n'),
}

const NETWORK_NAPTAN = [
  'ATCOCode,CommonName,Indicator,LocalityName,Status',
  '1800BNIN0A1,Bolton Interchange,Stand A1,Bolton,active',
  '2500DCL0002,Blackburn Bus Station,Stand 4,Blackburn,active',
].join('\n')

const buildNetwork = async () => {
  const files = new Map()
  const current = await buildBusData({
    openGtfs: () => makeZip(NETWORK_GTFS),
    openNaptan: () => Readable.from([NETWORK_NAPTAN]),
    write: async (path, data) => files.set(path, data),
    now: NOW,
  })
  const json = (path) => JSON.parse(gunzipSync(files.get(path)))
  return {
    current,
    services: json(servicesPath(current.version)),
    route: (id) => json(routesPath(current.version, shardOf(id, ROUTE_SHARDS))).routes[id] ?? null,
  }
}

const AREA_DATA = {
  areas: { 180: { name: 'Greater Manchester', region: 'NW' }, 250: { name: 'Lancashire', region: 'NW' }, 940: { name: 'National - National Tram', region: 'GB', national: true } },
  regions: { NW: 'North West', GB: 'Great Britain' },
}

test('summarises each service: operator, areas, ends and trips today', async () => {
  const { services } = await buildNetwork()
  assert.deepEqual(services.operators.OP1, ['Stagecoach Manchester', 'SCMN'])
  // 3 of the 5 stops are in Greater Manchester, 2 in Lancashire: listed under both.
  assert.deepEqual(services.routes.R1, ['1', 'OP1', 'bus', ['180', '250'], 'Bolton', 'Blackburn', 4, 0])
  assert.deepEqual(services.routes.R2, ['X1', 'OP2', 'bus', ['180'], 'Bolton', 'Egerton', 1, 0])
  // A circular service: from Bolton round to the furthest point, Egerton.
  assert.deepEqual(services.routes.R4.slice(4), ['Bolton Interchange', 'Egerton', 1, 1])
  // Tram stops have national codes; the tram takes the area of the bus stops around them.
  assert.deepEqual(services.routes.R3, ['Yellow Line', 'OP3', 'tram', ['180'], 'Piccadilly Gardens', 'Victoria', 1, 0])
})

test("stores each direction's usual stops", async () => {
  const { route } = await buildNetwork()
  const [outbound, inbound] = route('R1')
  // The busier of the two outbound patterns (two trips against one short working).
  assert.deepEqual(outbound.slice(0, 3), ['0', 'Blackburn', 3])
  assert.deepEqual(outbound[3].map((s) => s[0]), ['1800BNIN0A1', '1800BN00001', '1800BN00002', '2500DCL0001', '2500DCL0002'])
  assert.deepEqual(outbound[3][0], ['1800BNIN0A1', 'Bolton Interchange', 'Stand A1', 'Bolton', 53.577, -2.428])
  assert.deepEqual(inbound.slice(0, 3), ['1', 'Bolton', 1])
  assert.equal(route('nope'), null)
})

test('lists areas by region, and services by operator', async () => {
  const { services, route } = await buildNetwork()
  const overview = servicesOverview(services, 'bus', AREA_DATA)
  assert.equal(overview.services, 3)
  assert.deepEqual(overview.regions, [
    {
      code: 'NW',
      name: 'North West',
      areas: [
        { code: '180', name: 'Greater Manchester', services: 3, operators: 2 },
        { code: '250', name: 'Lancashire', services: 1, operators: 1 },
      ],
    },
  ])
  assert.deepEqual(servicesOverview(services, 'tram', AREA_DATA).regions[0].areas, [
    { code: '180', name: 'Greater Manchester', services: 1, operators: 1 },
  ])

  const area = areaServices(services, 'bus', '180', AREA_DATA)
  assert.deepEqual(area.area, { code: '180', name: 'Greater Manchester', region: { code: 'NW', name: 'North West' } })
  assert.deepEqual(area.operators.map((o) => [o.name, o.codes, o.services.map((s) => s.line)]), [
    ['Bee Network', ['BNSM'], ['501', 'X1']],
    ['Stagecoach Manchester', ['SCMN'], ['1']],
  ])
  assert.deepEqual(area.operators[1].services[0].areas, [{ code: '250', name: 'Lancashire' }])
  assert.equal(areaServices(services, 'bus', '940', AREA_DATA), null)
  assert.equal(areaServices(services, 'bus', '999', AREA_DATA), null)

  const detail = serviceDetail(services, 'R1', route('R1'), AREA_DATA)
  assert.equal(detail.operator.name, 'Stagecoach Manchester')
  assert.equal(detail.group, 'bus')
  assert.deepEqual(detail.directions.map((d) => [d.destination, d.stops.length]), [['Blackburn', 5], ['Bolton', 5]])
  assert.equal(detail.directions[0].stops[0].locality, 'Bolton')
})

test('labels live vehicles with their service and leaves out stale or unknown ones', async () => {
  const { services } = await buildNetwork()
  const now = Date.UTC(2026, 11, 7, 8, 12)
  const at = Math.floor(now / 1000) - 30
  const feed = encodeFeed({
    header: { gtfsRealtimeVersion: '2.0', timestamp: at },
    entity: [
      { id: 'a', vehicle: { trip: { tripId: 'N2', startDate: '20261207', routeId: 'R1' }, position: { latitude: 53.6, longitude: -2.43, bearing: 10 }, timestamp: at, vehicle: { label: 'SK16GXM' } } },
      { id: 'b', vehicle: { trip: { routeId: 'R2' }, position: { latitude: 53.58, longitude: -2.43 }, timestamp: at } },
      { id: 'c', vehicle: { trip: { tripId: 'Q', startDate: '20261207', routeId: 'UNKNOWN' }, position: { latitude: 53.6, longitude: -2.43 }, timestamp: at } },
      { id: 'd', vehicle: { trip: { tripId: 'N1', startDate: '20261207', routeId: 'R1' }, position: { latitude: 53.6, longitude: -2.43 }, timestamp: at - 600 } },
    ],
  })
  const positions = decodePositions(feed)
  assert.equal(positions.length, 4)
  assert.equal(positions[1].tripId, null)

  const vehicles = labelVehicles(positions, services, now)
  assert.deepEqual(vehicles.map((v) => [v.id, v.line, v.operator, v.bearing, v.vehicle]), [
    ['N2:20261207', '1', 'Stagecoach Manchester', 10, 'SK16GXM'],
    ['b', 'X1', 'Bee Network', null, null],
  ])
  const box = parseBox('-2.5,53.59,-2.4,53.7')
  assert.deepEqual(labelVehicles(positions, services, now, { box }).map((v) => v.id), ['N2:20261207'])
  assert.deepEqual(labelVehicles(positions, services, now, { group: 'tram' }), [])
})

test('only accepts small map boxes in Great Britain', () => {
  assert.deepEqual(parseBox('-2.3,53.4,-2.1,53.6'), { minLon: -2.3, minLat: 53.4, maxLon: -2.1, maxLat: 53.6 })
  assert.equal(parseBox('-2.3,53.4,-1,53.6'), null) // too wide
  assert.equal(parseBox('-2.1,53.4,-2.3,53.6'), null) // back to front
  assert.equal(parseBox('10,53.4,10.1,53.6'), null) // not in GB
  assert.equal(parseBox('nope'), null)
})

test('a tapped vehicle shows where it is going and how late it is', () => {
  const trip = { r: 'R1', h: 'Blackburn', s: [53.577, -2.428, 7 * 3600, 53.6, -2.43, 7 * 3600 + 600] }
  // Halfway along at 07:08: 3 minutes late.
  const reportedAt = Date.UTC(2026, 11, 7, 7, 8)
  assert.deepEqual(vehicleTrip(trip, '20261207', { lat: 53.5885, lon: -2.429, reportedAt }), {
    destination: 'Blackburn',
    routeId: 'R1',
    delayMinutes: 3,
  })
  assert.equal(vehicleTrip(trip, '20261207', { lat: 54, lon: -2, reportedAt }).delayMinutes, null)
})
