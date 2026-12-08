// Line and mode colours, to label services. Used as the `--line` custom property throughout the UI.
const LINE_COLOURS = {
  bakerloo: '#B36305',
  central: '#E32017',
  circle: '#FFD300',
  district: '#00782A',
  'hammersmith-city': '#F3A9BB',
  jubilee: '#A0A5A9',
  metropolitan: '#9B0056',
  northern: '#000000',
  piccadilly: '#003688',
  victoria: '#0098D4',
  'waterloo-city': '#95CDBA',
  elizabeth: '#6950A1',
  dlr: '#00A4A7',
  tram: '#5FB526',
  'london-cable-car': '#E21836',
  liberty: '#61686B',
  lioness: '#FAA61A',
  mildmay: '#0077AD',
  suffragette: '#5BBD72',
  weaver: '#823A62',
  windrush: '#ED1B00',
}

const MODE_COLOURS = {
  tube: '#0019A8',
  bus: '#DC241F',
  'replacement-bus': '#DC241F',
  coach: '#F1AB00',
  cycle: '#DC241F',
  'cycle-hire': '#DC241F',
  dlr: '#00A4A7',
  'elizabeth-line': '#6950A1',
  overground: '#EE7C0E',
  tram: '#5FB526',
  'cable-car': '#E21836',
  'river-bus': '#00A0E2',
  'river-tour': '#00A0E2',
  'national-rail': '#D52B1E',
  taxi: '#8480D7',
  walking: '#868F98',
}

const BRAND = '#0019A8'

export const hasLineColour = (id) => id in LINE_COLOURS

export const lineColour = (id, mode) => LINE_COLOURS[id] ?? MODE_COLOURS[mode] ?? BRAND

export const modeColour = (mode) => MODE_COLOURS[mode] ?? BRAND

// Pick dark or light text for a background colour (WCAG relative luminance).
const inkFor = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111111' : '#ffffff'
}

export const colourVars = (colour) => ({ '--line': colour, '--line-ink': inkFor(colour) })

export const lineStyle = (id, mode) => colourVars(lineColour(id, mode))

export const modeStyle = (mode) => colourVars(modeColour(mode))

// "Oxford Circus Underground Station" -> "Oxford Circus"
export const cleanStopName = (name = '') =>
  name.replace(/\s+(Underground|DLR|Rail|Tram|Elizabeth line)\s+(Station|Stop)$/i, '')

// "Walthamstow Central  &harr;  Brixton" -> "Walthamstow Central ↔ Brixton"
export const cleanRouteName = (name = '') =>
  name.replace(/\s*&harr;\s*/g, ' ↔ ').replace(/\s+/g, ' ').trim()
