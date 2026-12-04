export const TFL_API = 'https://api.tfl.gov.uk'

// Modes returned by /Line/Meta/Modes that have no browsable lines.
const HIDDEN_MODES = ['interchange-keep-sitting', 'interchange-secure']

const MODE_LABELS = {
  dlr: 'Docklands Light Railway (DLR)',
  'elizabeth-line': 'Elizabeth line',
}

export const unhyphen = (name) => name?.replaceAll('-', ' ')

export const modeLabel = (name = '') =>
  MODE_LABELS[name] ?? unhyphen(name).replace(/\b\w/g, (c) => c.toUpperCase())

export const visibleModes = (modes) =>
  (modes ?? []).filter(({ modeName }) => !HIDDEN_MODES.includes(modeName))

export const naturalSort = (a, b) => a.localeCompare(b, undefined, { numeric: true })
