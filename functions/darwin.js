// Turn a National Rail Darwin departure board (GetDepBoardWithDetails) into the small,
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

const tidyService = (service, fallbackType) => {
  const destinations = locations(service.destination)
  const expected = service.etd ?? null
  return {
    id: service.serviceID ?? service.serviceId ?? null,
    type: service.serviceType ?? fallbackType,
    scheduled: service.std ?? null,
    expected,
    platform: service.platform ?? null,
    destination: destinations.map((d) => d.locationName).join(' & '),
    via: destinations.map((d) => d.via).filter(Boolean).join(' '),
    operator: service.operator ?? null,
    cancelled: Boolean(service.isCancelled) || expected === 'Cancelled',
    reason: service.cancelReason ?? service.delayReason ?? null,
    alerts: list(service.adhocAlerts).map(stripHtml).filter(Boolean),
    length: Number(service.length) || null,
    callingAt: callingPoints(service.subsequentCallingPoints).map((cp) => ({
      name: cp.locationName,
      crs: cp.crs ?? null,
      scheduled: cp.st ?? null,
      expected: cp.et ?? cp.at ?? null,
    })),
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
