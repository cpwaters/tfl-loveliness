import { readFileSync } from 'node:fs'

// Admin areas from the NPTG. The first three characters of a NaPTAN stop code (its ATCO code)
// name the area the stop is in; codes starting with 9 are national (rail, coach, air, ferry,
// tram), so those stops belong to the local area around them instead.
const data = JSON.parse(readFileSync(new URL('./areas.json', import.meta.url), 'utf8'))

export const AREAS = data.areas
export const REGIONS = data.regions
export const AREAS_SOURCE = data.source

// The local admin area code for a stop, or null for national and unknown codes.
export const localArea = (stopId) => {
  const code = stopId.slice(0, 3)
  return AREAS[code] && !AREAS[code].national ? code : null
}
