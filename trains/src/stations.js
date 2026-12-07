// Station positions by TIPLOC, from NaPTAN: every rail station's ATCO code is "9100" + TIPLOC.
export const NAPTAN_RAIL_URL = 'https://naptan.api.dft.gov.uk/v1/access-nodes?dataFormat=csv&atcoAreaCodes=910'

// Splits one CSV line, allowing quoted fields with commas and doubled quotes.
export const parseCsvLine = (line) => {
  const fields = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      fields.push(field)
      field = ''
    } else field += c
  }
  fields.push(field)
  return fields
}

const shortName = (name) => name.replace(/\s+(Rail(way)? Station|Station)$/i, '')

// TIPLOC -> { name, lat, lon }
export const readStations = (csv) => {
  const lines = csv.replace(/^﻿/, '').split(/\r?\n/)
  const head = parseCsvLine(lines[0])
  const col = Object.fromEntries(head.map((name, i) => [name, i]))
  const stations = new Map()
  for (const line of lines.slice(1)) {
    if (!line.startsWith('9100')) continue
    const row = parseCsvLine(line)
    if (row[col.StopType] !== 'RLY' || (row[col.Status] && row[col.Status] !== 'active')) continue
    const lat = +row[col.Latitude]
    const lon = +row[col.Longitude]
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !lat) continue
    stations.set(row[col.ATCOCode].slice(4), { name: shortName(row[col.CommonName]), lat, lon })
  }
  return stations
}
