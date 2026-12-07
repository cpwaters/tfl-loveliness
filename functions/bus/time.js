// Dates are GTFS-style 'YYYYMMDD' strings in UK local time.

const londonFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

const londonParts = (ms) =>
  Object.fromEntries(londonFormat.formatToParts(ms).filter((p) => p.type !== 'literal').map((p) => [p.type, +p.value]))

// The UK date at a moment, e.g. 20261207.
export const londonDate = (ms) => {
  const p = londonParts(ms)
  return `${p.year}${String(p.month).padStart(2, '0')}${String(p.day).padStart(2, '0')}`
}

const splitDate = (date) => [+date.slice(0, 4), +date.slice(4, 6), +date.slice(6, 8)]

export const addDays = (date, days) => {
  const [y, m, d] = splitDate(date)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10).replaceAll('-', '')
}

// 0 = Sunday ... 6 = Saturday
export const weekday = (date) => {
  const [y, m, d] = splitDate(date)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

// GTFS times count from "noon minus 12 hours" of the service day, which differs from midnight
// on clock-change days. Returns that moment in epoch milliseconds.
export const serviceDayStart = (date) => {
  const [y, m, d] = splitDate(date)
  const noonUtc = Date.UTC(y, m - 1, d, 12)
  const p = londonParts(noonUtc)
  const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - noonUtc
  return noonUtc - offset - 12 * 3600_000
}
