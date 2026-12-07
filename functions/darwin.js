// Turn a National Rail Darwin departure or arrival board (GetDepBoardWithDetails,
// GetArrBoardWithDetails) into the small,
// stable shape the site uses. Accepts both the flat JSON from the Rail Data Marketplace
// and the nested SOAP-style JSON (e.g. trainServices.service, destination.location) so the
// site keeps working whichever form the feed returns.

const list = (value) => (value == null ? [] : Array.isArray(value) ? value : [value])

const stripHtml = (text = '') =>
  String(text)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1') // tags removed before punctuation leave a stray space
    .trim()

const locations = (value) => list(value?.location ?? value)

// A service can split; Darwin then sends one calling-point list per portion. Use the first.
const callingPoints = (value) => {
  const [first] = list(value?.callingPointList ?? value)
  return list(first?.callingPoint)
}

const callingPoint = (cp) => ({
  name: cp.locationName,
  crs: cp.crs ?? null,
  scheduled: cp.st ?? null,
  expected: cp.et ?? cp.at ?? null,
})

// Departures carry std/etd and the stops still to come; arrivals sta/eta and the stops already
// called at, plus where the train started.
const tidyService = (service, fallbackType) => {
  const destinations = locations(service.destination)
  const origins = locations(service.origin)
  const expected = service.etd ?? service.eta ?? null
  return {
    id: service.serviceID ?? service.serviceId ?? null,
    type: service.serviceType ?? fallbackType,
    scheduled: service.std ?? service.sta ?? null,
    expected,
    platform: service.platform ?? null,
    destination: destinations.map((d) => d.locationName).join(' & '),
    via: destinations.map((d) => d.via).filter(Boolean).join(' '),
    origin: origins.map((o) => o.locationName).join(' & '),
    operator: service.operator ?? null,
    operatorCode: service.operatorCode ?? null,
    cancelled: Boolean(service.isCancelled) || expected === 'Cancelled',
    reason: service.cancelReason ?? service.delayReason ?? null,
    alerts: list(service.adhocAlerts).map(stripHtml).filter(Boolean),
    length: Number(service.length) || null,
    callingAt: callingPoints(service.subsequentCallingPoints).map(callingPoint),
    callingFrom: callingPoints(service.previousCallingPoints).map(callingPoint),
  }
}

// "HH:MM" -> minutes after `start` (also "HH:MM"), wrapping past midnight.
const minutesAfter = (time, start) => {
  const toMinutes = (t) => {
    const [h, m] = String(t).split(':').map(Number)
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null
  }
  const t = toMinutes(time)
  const s = toMinutes(start)
  if (t == null) return Number.POSITIVE_INFINITY
  if (s == null) return t
  return (t - s + 1440 + 120) % 1440 // allow services up to 2 hours "behind" start
}

// Darwin returns trains, rail replacement buses and ferries in separate lists.
const allServices = (board) => {
  const services = [
    ...list(board.trainServices?.service ?? board.trainServices).map((s) => tidyService(s, 'train')),
    ...list(board.busServices?.service ?? board.busServices).map((s) => tidyService(s, 'bus')),
    ...list(board.ferryServices?.service ?? board.ferryServices).map((s) => tidyService(s, 'ferry')),
  ]
  const start = services[0]?.scheduled
  return services
    .map((service, index) => ({ service, index, at: minutesAfter(service.scheduled, start) }))
    .sort((a, b) => a.at - b.at || a.index - b.index)
    .map(({ service }) => service)
}

export const tidyBoard = (response) => {
  const board = response?.GetStationBoardResult ?? response ?? {}
  return {
    station: { name: board.locationName ?? null, crs: board.crs ?? null },
    generatedAt: board.generatedAt ?? null,
    platformsAvailable: board.platformAvailable !== false,
    messages: list(board.nrccMessages?.message ?? board.nrccMessages)
      .map((m) => stripHtml(m?.Value ?? m?.value ?? m))
      .filter(Boolean),
    services: allServices(board),
  }
}

// The Rail Data Marketplace disruption list (GetDisruptionList) for one station: incidents
// worst first, as plain text with the first link kept separately.
const SEVERITY = { Severe: 0, Major: 1, Minor: 2, Normal: 3 }

export const tidyDisruptions = (response, crs) => {
  const station = list(response).find((entry) => entry?.crs === crs) ?? list(response)[0]
  return list(station?.disruptions)
    .filter((d) => d && !d.isSuppressed)
    .map((d) => ({
      id: d.id ?? null,
      category: d.category ?? null,
      severity: d.severity ?? 'Normal',
      message: stripHtml(d.xhtmlMessage ?? d.description ?? ''),
      url: /href="([^"]+)"/.exec(d.xhtmlMessage ?? '')?.[1]?.replace(/&amp;/g, '&') ?? null,
    }))
    .filter((d) => d.message)
    .sort((a, b) => (SEVERITY[a.severity] ?? 9) - (SEVERITY[b.severity] ?? 9))
}

// The Knowledgebase train operator list (tocs.xml): ATOC code -> name, logo and website.
const xmlText = (block, tag) => {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(block)
  return match ? match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').trim() : null
}

export const tidyOperators = (xml) => {
  const operators = {}
  for (const [block] of String(xml).matchAll(/<TrainOperatingCompany\b[\s\S]*?<\/TrainOperatingCompany>/g)) {
    const code = xmlText(block, 'AtocCode')
    if (!code) continue
    operators[code] = {
      name: xmlText(block, 'Name'),
      logo: xmlText(block, 'Logo'),
      website: xmlText(block, 'CompanyWebsite'),
    }
  }
  return operators
}
