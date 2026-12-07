import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseTrainBox, trainPosition, trainsInBox } from './trains.js'

// Left Manchester 14:02, Stockport 14:10-14:11, Macclesfield 14:22.
const T = 1_000_000
const TRAIN = {
  rid: 'R1',
  id: '1H01',
  toc: 'XC',
  from: 'Manchester Piccadilly',
  to: 'Stoke-on-Trent',
  delay: 2,
  at: T + 120,
  passed: 1,
  points: [
    [53.4774, -2.2309, T + 120, T + 120, 'Manchester Piccadilly'],
    [53.4053, -2.1626, T + 600, T + 660, 'Stockport'],
    [53.2569, -2.1264, T + 1320, T + 1380, 'Macclesfield'],
  ],
}

test('a train moves along the line between stations by time', () => {
  const half = trainPosition(TRAIN, T + 360) // halfway from 14:02 to 14:10
  assert.equal(half.moving, true)
  assert.equal(half.next, 'Stockport')
  assert.ok(Math.abs(half.lat - (53.4774 + 53.4053) / 2) < 1e-4)
  assert.ok(half.bearing > 90 && half.bearing < 180) // south-east

  const atStockport = trainPosition(TRAIN, T + 630)
  assert.deepEqual([atStockport.lat, atStockport.at, atStockport.moving], [53.4053, 'Stockport', false])

  const end = trainPosition(TRAIN, T + 5000)
  assert.deepEqual([end.lat, end.at, end.next], [53.2569, 'Macclesfield', null])
})

test('filters trains to the map box', () => {
  const file = { trains: [TRAIN] }
  assert.equal(trainsInBox(file, T + 360, parseTrainBox('-2.5,53.3,-2,53.6')).length, 1)
  assert.equal(trainsInBox(file, T + 360, parseTrainBox('-1,51,0,52')).length, 0)
  const [train] = trainsInBox(file, T + 360)
  assert.equal(train.headcode, '1H01')
  assert.equal(train.operatorCode, 'XC')
  assert.equal(train.delayMinutes, 2)
  assert.equal(parseTrainBox('-8,50,2,60'), null) // too big
})
