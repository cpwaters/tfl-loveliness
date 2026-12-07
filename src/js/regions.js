// The places the site is organised by: the regions of Great Britain that the NPTG (and so the
// bus and tram timetables) uses. Each has a colour for its tile, a view for the live map and its
// main railway stations (CRS codes) for quick links to their departure boards.
export const REGIONS = [
  {
    slug: 'greater-london',
    code: 'L',
    name: 'Greater London',
    tile: 'GL',
    colour: '#0019a8',
    view: [51.5074, -0.1278, 12],
    stations: ['KGX', 'STP', 'EUS', 'PAD', 'WAT', 'LST', 'VIC', 'LBG', 'CHX', 'MYB'],
  },
  {
    slug: 'east-anglia',
    code: 'EA',
    name: 'East Anglia',
    tile: 'EA',
    colour: '#2f7d6d',
    view: [52.35, 0.75, 9],
    stations: ['NRW', 'CBG', 'IPS', 'PBO', 'ELY'],
  },
  {
    slug: 'east-midlands',
    code: 'EM',
    name: 'East Midlands',
    tile: 'EM',
    colour: '#8a4fb5',
    view: [52.85, -1.0, 9],
    stations: ['NOT', 'DBY', 'LEI', 'LCN', 'NMP'],
  },
  {
    slug: 'north-east',
    code: 'NE',
    name: 'North East',
    tile: 'NE',
    colour: '#b5562d',
    view: [54.85, -1.6, 9],
    stations: ['NCL', 'DHM', 'SUN', 'DAR', 'MBR'],
  },
  {
    slug: 'north-west',
    code: 'NW',
    name: 'North West',
    tile: 'NW',
    colour: '#a63d5c',
    view: [53.6, -2.6, 9],
    stations: ['MAN', 'MCV', 'LIV', 'PRE', 'CRE', 'LAN'],
  },
  {
    slug: 'south-east',
    code: 'SE',
    name: 'South East',
    tile: 'SE',
    colour: '#2e5aac',
    view: [51.3, -0.6, 9],
    stations: ['BTN', 'RDG', 'OXF', 'SOU', 'GTW', 'MKC'],
  },
  {
    slug: 'south-west',
    code: 'SW',
    name: 'South West',
    tile: 'SW',
    colour: '#00796b',
    view: [50.95, -3.3, 8],
    stations: ['BRI', 'EXD', 'PLY', 'BTH', 'BMH', 'SWI'],
  },
  {
    slug: 'west-midlands',
    code: 'WM',
    name: 'West Midlands',
    tile: 'WM',
    colour: '#9a6b00',
    view: [52.5, -2.0, 9],
    stations: ['BHM', 'BSW', 'COV', 'WVH', 'SOT', 'SHR'],
  },
  {
    slug: 'yorkshire',
    code: 'Y',
    name: 'Yorkshire',
    tile: 'YO',
    colour: '#3c7d2e',
    view: [53.8, -1.4, 9],
    stations: ['LDS', 'YRK', 'SHF', 'HUL', 'DON'],
  },
  {
    slug: 'scotland',
    code: 'S',
    name: 'Scotland',
    tile: 'SC',
    colour: '#1d4f91',
    view: [55.9, -3.8, 9],
    stations: ['EDB', 'GLC', 'GLQ', 'ABD', 'DEE', 'INV'],
  },
  {
    slug: 'wales',
    code: 'W',
    name: 'Wales',
    tile: 'WA',
    colour: '#c8102e',
    view: [51.6, -3.4, 9],
    stations: ['CDF', 'SWA', 'NWP', 'BNG', 'LLD', 'AYW'],
  },
]

export const LONDON = REGIONS[0]

const BY_CODE = Object.fromEntries(REGIONS.map((r) => [r.code, r]))

export const regionByCode = (code) => BY_CODE[code] ?? null

// Paths for the places and what is in them.
export const regionPath = (region) => `/${region.slug}`
export const areaPath = (region, areaCode, mode = 'bus') =>
  `/${region.slug}/${encodeURIComponent(areaCode)}${mode === 'bus' ? '' : `/${mode}`}`
export const servicePath = (routeId) => `/service/${encodeURIComponent(routeId)}`
export const tflPath = (...parts) => ['/greater-london/tfl', ...parts.filter(Boolean)].join('/')
export const liveMapPath = (region) => {
  if (!region) return '/live'
  const [lat, lon, z] = region.view
  return `/live?${new URLSearchParams({ lat, lon, z })}`
}
export const stationBoardPath = (crs) => `/departureBoards?crs=${crs}`
