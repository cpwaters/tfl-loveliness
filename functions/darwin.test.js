import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { tidyBoard, tidyDisruptions, tidyOperators } from './darwin.js'

const fixture = JSON.parse(await readFile(new URL('./fixtures/sample-board.json', import.meta.url), 'utf8'))

test('tidies the flat RDM JSON shape', () => {
  const board = tidyBoard(fixture)
  assert.deepEqual(board.station, { name: 'Manchester Piccadilly', crs: 'MAN' })
  assert.equal(board.services.length, 5)

  const [first, second, bus, third] = board.services
  assert.equal(first.type, 'train')
  assert.equal(first.destination, 'Hadfield')
  assert.equal(first.platform, '1')
  assert.equal(first.callingAt.length, 10)
  assert.deepEqual(first.callingAt[0], { name: 'Ashburys', crs: 'ABY', scheduled: '15:08', expected: 'On time' })

  assert.equal(second.via, 'via Stoke-on-Trent')
  assert.match(second.reason, /signalling/)
  assert.deepEqual(second.alerts, ['Coach C has no working toilets.'])

  // Replacement buses are merged into the board in time order.
  assert.equal(bus.type, 'bus')
  assert.equal(bus.scheduled, '15:10')
  assert.equal(bus.destination, 'Wilmslow')

  assert.equal(third.cancelled, true)
  assert.equal(third.platform, null)
  assert.deepEqual(third.callingAt, [])
})

test('strips HTML from NRCC messages', () => {
  const [message] = tidyBoard(fixture).messages
  assert.equal(message, 'Disruption between Stockport and Wilmslow is expected until 16:00.')
})

test('accepts the nested SOAP-style shape', () => {
  const board = tidyBoard({
    GetStationBoardResult: {
      locationName: 'Leeds',
      crs: 'LDS',
      nrccMessages: { message: [{ value: '<p>Hello</p>' }] },
      trainServices: {
        service: {
          std: '10:00',
          etd: 'On time',
          serviceID: 'x',
          destination: { location: { locationName: 'York', crs: 'YRK' } },
          subsequentCallingPoints: {
            callingPointList: [{ callingPoint: [{ locationName: 'York', crs: 'YRK', st: '10:25', et: 'On time' }] }],
          },
        },
      },
    },
  })
  assert.equal(board.station.name, 'Leeds')
  assert.deepEqual(board.messages, ['Hello'])
  assert.equal(board.services[0].destination, 'York')
  assert.equal(board.services[0].callingAt[0].name, 'York')
})

test('copes with an empty board', () => {
  const board = tidyBoard({ locationName: 'Nowhere', crs: 'NOW' })
  assert.deepEqual(board.services, [])
  assert.deepEqual(board.messages, [])
})

test('orders services across midnight', () => {
  const service = (std, id) => ({ std, etd: 'On time', serviceID: id, destination: [{ locationName: 'X' }] })
  const board = tidyBoard({
    trainServices: [service('23:50', 'a'), service('00:20', 'c')],
    busServices: [service('00:05', 'b')],
  })
  assert.deepEqual(board.services.map((s) => s.id), ['a', 'b', 'c'])
})

test('removes the space left before punctuation by stripped links', () => {
  const board = tidyBoard({
    nrccMessages: [{ Value: 'See the <a href="https://www.nationalrail.co.uk/">Disruptions area</a> of the website <a href="x">here</a>.' }],
  })
  assert.deepEqual(board.messages, ['See the Disruptions area of the website here.'])
})

const arrivals = JSON.parse(await readFile(new URL('./fixtures/sample-arrivals.json', import.meta.url), 'utf8'))

test('tidies an arrivals board: where trains come from and where they called', () => {
  const board = tidyBoard(arrivals)
  assert.equal(board.station.crs, 'MAN')
  const [first] = board.services
  assert.equal(first.scheduled, '13:29')
  assert.equal(first.expected, '13:52')
  assert.equal(first.origin, 'Bournemouth')
  assert.equal(first.operatorCode, 'XC')
  assert.equal(first.callingFrom.length, 4)
  assert.deepEqual(first.callingAt, [])
  assert.match(first.reason, /late running train/)
})

test('disruptions: one station, worst first, HTML removed, link kept', () => {
  const response = [
    { crs: 'EDB', disruptions: [{ id: 1, severity: 'Major', xhtmlMessage: 'Not this station' }] },
    {
      crs: 'KGX',
      disruptions: [
        { id: 2, category: 'Station', severity: 'Normal', isSuppressed: false, xhtmlMessage: '<p>Lifts out of order.</p>' },
        { id: 3, category: 'Train service', severity: 'Minor', xhtmlMessage: 'Trains may be revised. See the <a href="https://www.nationalrail.co.uk/disruptions/x/?a=1&amp;b=2">National Rail website.</a>' },
        { id: 4, severity: 'Severe', isSuppressed: true, xhtmlMessage: 'Hidden' },
      ],
    },
  ]
  assert.deepEqual(tidyDisruptions(response, 'KGX'), [
    { id: 3, category: 'Train service', severity: 'Minor', message: 'Trains may be revised. See the National Rail website.', url: 'https://www.nationalrail.co.uk/disruptions/x/?a=1&b=2' },
    { id: 2, category: 'Station', severity: 'Normal', message: 'Lifts out of order.', url: null },
  ])
  assert.deepEqual(tidyDisruptions([], 'KGX'), [])
})

test('operators from the Knowledgebase TOC list', () => {
  const xml = `<TrainOperatingCompanyList xmlns="http://nationalrail.co.uk/xml/toc">
    <TrainOperatingCompany><AtocCode>NT</AtocCode><Name>Northern</Name>
      <Logo>https://images.nationalrail.co.uk/nt/NT.png</Logo><CompanyWebsite>https://www.northernrailway.co.uk/</CompanyWebsite>
      <SupportAndInformation><com:Note><![CDATA[<p>Name inside</p>]]></com:Note></SupportAndInformation>
    </TrainOperatingCompany>
    <TrainOperatingCompany xsi:schemaLocation="x"><AtocCode>CC</AtocCode><Name>c2c</Name></TrainOperatingCompany>
  </TrainOperatingCompanyList>`
  assert.deepEqual(tidyOperators(xml), {
    NT: { name: 'Northern', logo: 'https://images.nationalrail.co.uk/nt/NT.png', website: 'https://www.northernrailway.co.uk/' },
    CC: { name: 'c2c', logo: null, website: null },
  })
})
