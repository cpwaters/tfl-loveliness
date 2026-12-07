import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyMovements, applyPushPort, createTrains, decodeEnvelope, prune, restore, serialise, snapshot, trainSnapshot } from './darwin.js'
import { readStations } from './stations.js'
import { clockSeconds, ukTime } from './time.js'

const STATIONS = new Map([
  ['MNCRPIC', { name: 'Manchester Piccadilly', lat: 53.4774, lon: -2.2309 }],
  ['STKP', { name: 'Stockport', lat: 53.4053, lon: -2.1626 }],
  ['MACLSFD', { name: 'Macclesfield', lat: 53.2569, lon: -2.1264 }],
  ['STOKEOT', { name: 'Stoke-on-Trent', lat: 53.0079, lon: -2.1811 }],
])

const at = (date, clock) => ukTime(date, clockSeconds(clock)) / 1000

const SCHEDULE = {
  rid: '202612077000001',
  uid: 'C00001',
  trainId: '1H01',
  ssd: '2026-12-07',
  toc: 'XC',
  OR: { tpl: 'MNCRPIC', wtd: '14:00', ptd: '14:00' },
  PP: [{ tpl: 'SLADEGN', wtp: '14:03' }],
  IP: [
    { tpl: 'STKP', wta: '14:07', wtd: '14:08', pta: '14:07', ptd: '14:08' },
    { tpl: 'MACLSFD', wta: '14:20', wtd: '14:21', pta: '14:20', ptd: '14:21' },
  ],
  DT: { tpl: 'STOKEOT', wta: '14:40', pta: '14:40' },
}

const status = (locations) => ({ uR: { TS: { rid: SCHEDULE.rid, uid: SCHEDULE.uid, ssd: SCHEDULE.ssd, Location: locations } } })

test('UK times, including summer time', () => {
  assert.equal(ukTime('2026-12-07', 14 * 3600), Date.UTC(2026, 11, 7, 14))
  assert.equal(ukTime('2026-07-01', 14 * 3600), Date.UTC(2026, 6, 1, 13))
  assert.equal(ukTime('2026-12-07', 86400 + 600), Date.UTC(2026, 11, 8, 0, 10))
})

test('reads station positions from NaPTAN', () => {
  const csv = [
    'ATCOCode,CommonName,Longitude,Latitude,StopType,Status',
    '9100MNCRPIC,Manchester Piccadilly Rail Station,-2.2309,53.4774,RLY,active',
    '9100XXX,"Old, Closed Rail Station",-2,53,RLY,inactive',
    '910GMNCRPIC,Manchester Piccadilly,-2.23,53.47,RLY,active',
  ].join('\n')
  assert.deepEqual([...readStations(csv)], [['MNCRPIC', { name: 'Manchester Piccadilly', lat: 53.4774, lon: -2.2309 }]])
})

test('unwraps the Kafka JSON envelope', () => {
  const inner = { uR: { deactivated: { rid: 'x' } } }
  assert.deepEqual(decodeEnvelope(JSON.stringify({ messageType: 'bytes', bytes: JSON.stringify(inner) })), inner)
})

test('a running train sits between the station it left and the next one', () => {
  const state = createTrains()
  applyPushPort(state, { uR: { schedule: SCHEDULE } }, at('2026-12-07', '13:00'))
  // Not started: nothing to show.
  assert.equal(trainSnapshot(state, state.trains.get(SCHEDULE.rid), STATIONS, at('2026-12-07', '13:55')), null)

  // Left Manchester 2 minutes late, passed the junction, Stockport forecast 14:10.
  applyPushPort(state, status([
    { tpl: 'MNCRPIC', wtd: '14:00', dep: { at: '14:02' } },
    { tpl: 'SLADEGN', wtp: '14:03', pass: { at: '14:05' } },
    { tpl: 'STKP', wta: '14:07', wtd: '14:08', arr: { et: '14:10' }, dep: { et: '14:11' } },
  ]), at('2026-12-07', '14:05'))

  const item = trainSnapshot(state, state.trains.get(SCHEDULE.rid), STATIONS, at('2026-12-07', '14:06'))
  assert.equal(item.id, '1H01')
  assert.equal(item.toc, 'XC')
  assert.equal(item.from, 'Manchester Piccadilly')
  assert.equal(item.to, 'Stoke-on-Trent')
  assert.equal(item.delay, 2) // from the junction: 14:05 against 14:03
  assert.equal(item.at, at('2026-12-07', '14:05'))
  // Last station with a report (Manchester), then what's ahead with best times.
  assert.deepEqual(item.points.map((p) => p[4]), ['Manchester Piccadilly', 'Stockport', 'Macclesfield', 'Stoke-on-Trent'])
  assert.deepEqual(item.points[0].slice(2, 4), [at('2026-12-07', '14:02'), at('2026-12-07', '14:02')])
  assert.deepEqual(item.points[1].slice(2, 4), [at('2026-12-07', '14:10'), at('2026-12-07', '14:11')])
  // No forecast for Macclesfield: working time plus the current delay.
  assert.deepEqual(item.points[2].slice(2, 4), [at('2026-12-07', '14:22'), at('2026-12-07', '14:23')])
  assert.equal(item.passed, 1)
})

test('trains drop off once finished, silent, cancelled or deactivated', () => {
  const state = createTrains()
  applyPushPort(state, { uR: { schedule: SCHEDULE } }, 0)
  applyPushPort(state, status([{ tpl: 'MNCRPIC', wtd: '14:00', dep: { at: '14:00' } }]), 0)
  const train = state.trains.get(SCHEDULE.rid)
  assert.ok(trainSnapshot(state, train, STATIONS, at('2026-12-07', '14:30')))
  assert.equal(trainSnapshot(state, train, STATIONS, at('2026-12-07', '14:50')), null) // silent 50 minutes

  applyPushPort(state, status([{ tpl: 'STOKEOT', wta: '14:40', arr: { at: '14:41' } }]), 0)
  assert.ok(trainSnapshot(state, train, STATIONS, at('2026-12-07', '14:42')))
  assert.equal(trainSnapshot(state, train, STATIONS, at('2026-12-07', '14:45')), null) // arrived

  const cancelled = { ...SCHEDULE, OR: { ...SCHEDULE.OR, can: 'true' }, IP: SCHEDULE.IP.map((l) => ({ ...l, can: 'true' })), DT: { ...SCHEDULE.DT, can: 'true' } }
  applyPushPort(state, { uR: { schedule: cancelled } }, 0)
  assert.equal(train.cancelled, true)

  applyPushPort(state, { uR: { deactivated: { rid: SCHEDULE.rid } } }, 0)
  assert.equal(state.trains.size, 0)
})

test('status before schedule still places the train; times roll past midnight', () => {
  const state = createTrains()
  applyPushPort(state, { uR: { TS: {
    rid: 'R2', uid: 'C2', ssd: '2026-12-07',
    Location: [
      { tpl: 'MNCRPIC', wtd: '23:55', dep: { at: '23:58' } },
      { tpl: 'STKP', wta: '00:03', wtd: '00:04', arr: { et: '00:06' } },
    ],
  } } }, 0)
  const item = trainSnapshot(state, state.trains.get('R2'), STATIONS, at('2026-12-07', '23:59'))
  assert.equal(item.id, null)
  assert.equal(item.delay, 3)
  assert.equal(item.points[1][2], Date.UTC(2026, 11, 8, 0, 6) / 1000)
})

test('a train with nothing known ahead shows briefly where it last reported', () => {
  const state = createTrains()
  applyPushPort(state, { uR: { TS: { rid: 'R4', uid: 'C4', ssd: '2026-12-07', Location: [{ tpl: 'STKP', wta: '14:07', wtd: '14:08', dep: { at: '14:08' } }] } } }, 0)
  const train = state.trains.get('R4')
  assert.equal(trainSnapshot(state, train, STATIONS, at('2026-12-07', '14:15')).points.length, 1)
  assert.equal(trainSnapshot(state, train, STATIONS, at('2026-12-07', '14:20')), null)
})

test('state survives a restart; old trains are pruned', () => {
  const state = createTrains()
  applyPushPort(state, { uR: { schedule: SCHEDULE } }, 0)
  const copy = restore(serialise(state))
  assert.equal(copy.trains.get(SCHEDULE.rid).trainId, '1H01')
  prune(copy, at('2026-12-08', '12:00'))
  assert.equal(copy.trains.size, 0)
  assert.deepEqual(snapshot(copy, STATIONS, 0).trains, [])
})

test('trains without a schedule take a headcode from their activation and ends from status updates', () => {
  const state = createTrains()
  applyPushPort(state, { uR: { TS: {
    rid: 'R3', uid: 'C3', ssd: '2026-12-07',
    Location: [
      { tpl: 'STKP', wtd: '14:08', dep: { at: '14:09' } },
      { tpl: 'MACLSFD', wta: '14:20', wtd: '14:21', arr: { et: '14:21' } },
      { tpl: 'STOKEOT', wta: '14:40', arr: { et: '14:41' } },
    ],
  } } }, 0)
  applyMovements(state, [
    { header: { msg_type: '0003' }, body: { train_id: '991X99MP07' } },
    { header: { msg_type: '0001' }, body: { train_uid: 'C3', tp_origin_timestamp: '2026-12-07', train_id: '121H09MP07', toc_id: '27' } },
  ], 0)
  const item = trainSnapshot(state, state.trains.get('R3'), STATIONS, at('2026-12-07', '14:10'))
  assert.equal(item.id, '1H09')
  assert.equal(item.from, 'Stockport') // departure only: where it starts
  assert.equal(item.to, 'Stoke-on-Trent') // arrival only: where it ends
  assert.equal(item.toc, null) // code 27 not learned yet

  // Trains seen in both feeds teach the operator codes.
  for (const n of [1, 2, 3]) {
    applyPushPort(state, { uR: { schedule: { ...SCHEDULE, rid: `S${n}`, uid: `U${n}` } } }, 0)
    applyMovements(state, { header: { msg_type: '0001' }, body: { train_uid: `U${n}`, tp_origin_timestamp: '2026-12-07', train_id: '121H01MP07', toc_id: '27' } }, 0)
  }
  snapshot(state, STATIONS, 0)
  assert.equal(trainSnapshot(state, state.trains.get('R3'), STATIONS, at('2026-12-07', '14:10')).toc, 'XC')

  const copy = restore(serialise(state))
  assert.equal(copy.activations.get('C3|2026-12-07').headcode, '1H09')
  assert.deepEqual(copy.tocVotes, { 27: { XC: 3 } })
})
