import { weekday } from './time.js'

const DAY_COLUMNS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

// Which of `dates` each service runs on, as a bitmask (bit i = dates[i]).
// calendar: rows of {service_id, monday..sunday, start_date, end_date}
// exceptions: rows of {service_id, date, exception_type} (1 = added, 2 = removed)
export const serviceMasks = (calendar, exceptions, dates) => {
  const masks = new Map()

  for (const row of calendar) {
    let mask = 0
    dates.forEach((date, i) => {
      if (date >= row.start_date && date <= row.end_date && row[DAY_COLUMNS[weekday(date)]] === '1') mask |= 1 << i
    })
    masks.set(row.service_id, mask)
  }

  for (const row of exceptions) {
    const i = dates.indexOf(row.date)
    if (i === -1) continue
    const mask = masks.get(row.service_id) ?? 0
    masks.set(row.service_id, row.exception_type === '1' ? mask | (1 << i) : mask & ~(1 << i))
  }

  return masks
}
