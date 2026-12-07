// Darwin times are UK local clock times ("HH:MM" or "HH:MM:SS") on a scheduled start date.

const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

// Milliseconds the UK is ahead of UTC at a moment (0 in winter, 3600000 in summer).
const londonOffset = (ms) => {
  const p = Object.fromEntries(parts.formatToParts(ms).filter((x) => x.type !== 'literal').map((x) => [x.type, +x.value]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000
}

// "13:54:30" -> seconds after midnight, or null.
export const clockSeconds = (text) => {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text ?? '')
  return match ? +match[1] * 3600 + +match[2] * 60 + +(match[3] ?? 0) : null
}

// A UK local time `seconds` after midnight on `date` ("2026-12-07"; seconds may pass 86400)
// as epoch milliseconds.
export const ukTime = (date, seconds) => {
  const [y, m, d] = date.split('-').map(Number)
  const guess = Date.UTC(y, m - 1, d) + seconds * 1000
  const first = guess - londonOffset(guess)
  return guess - londonOffset(first)
}
