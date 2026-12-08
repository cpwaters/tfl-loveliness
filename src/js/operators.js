// Operator colours, matched on the operator name BODS publishes, for each operator's initials
// badge and map markers. Operators not listed get a colour from the palette. Operators' logos
// are their trademarks, so they aren't shown; names are used only to identify them.
const BRANDS = [
  // Trams and light rail
  [/metrolink/i, { colour: '#ffd500', ink: '#111' }],
  [/west midlands metro|midland metro/i, { colour: '#0075bf' }],
  [/nottingham express transit|\bnet\b|tram ?link nottingham/i, { colour: '#00843d' }],
  [/edinburgh trams/i, { colour: '#7a1a33' }],
  [/supertram/i, { colour: '#e4002b' }],
  [/tyne (and|&) wear metro|nexus/i, { colour: '#f6a800', ink: '#111' }],
  [/blackpool transport|blackpool tram/i, { colour: '#7e2d86' }],
  [/london trams|tram operations/i, { colour: '#5fb526' }],

  // City and regional networks
  [/bee network/i, { colour: '#ffd500', ink: '#111' }],
  [/lothian|east coast buses/i, { colour: '#7a1a33' }],
  [/trent ?barton|wellglade|kinchbus/i, { colour: '#d4145a' }],
  [/nottingham city transport|\bnct\b/i, { colour: '#6c2c91' }],
  [/reading buses/i, { colour: '#0a2240' }],
  [/cardiff bus/i, { colour: '#e94e1b' }],
  [/newport (bus|transport)/i, { colour: '#00843d' }],
  [/mcgill/i, { colour: '#1d2f6f' }],
  [/xplore dundee/i, { colour: '#e4002b' }],
  [/borders buses|west coast motors/i, { colour: '#004b87' }],
  [/warrington'?s own/i, { colour: '#0067b1' }],
  [/diamond bus/i, { colour: '#1d4f91' }],
  [/\buno\b|transport uk/i, { colour: '#c8102e' }],
  [/metroline/i, { colour: '#0065bd' }],
  [/ratp/i, { colour: '#00a88f' }],
  [/centrebus/i, { colour: '#0067b1' }],
  [/ensign/i, { colour: '#1d3c6e' }],
  [/high peak/i, { colour: '#6b2c91' }],
  [/ember/i, { colour: '#0d5c46' }],

  // Go-Ahead group companies (before the big groups: some names include "Go")
  [/go[- ]ahead|go north|go south|go cornwall|go east anglia/i, { colour: '#e30613' }],
  [/brighton (&|and) hove|metrobus/i, { colour: '#c8102e' }],
  [/oxford bus|thames travel|carousel|pulham/i, { colour: '#8a1538' }],
  [/morebus|bluestar|salisbury reds|southern vectis|damory|swindon'?s bus/i, { colour: '#e30613' }],
  [/plymouth citybus/i, { colour: '#d0103a' }],
  [/konectbus/i, { colour: '#00a3e0' }],
  [/east yorkshire/i, { colour: '#003b71' }],

  // National groups
  [/national express|\bnx\b/i, { colour: '#d6001c' }],
  [/stagecoach/i, { colour: '#0076bd' }],
  [/^first\b|first bus/i, { colour: '#6b1e74' }],
  [/arriva/i, { colour: '#00a5b5' }],
  [/transdev|yorkshire coastliner|harrogate bus|keighley bus|burnley bus|blackburn bus|lancashire united/i, { colour: '#e4002b' }],
  [/megabus/i, { colour: '#0d4ea6' }],
  [/flixbus/i, { colour: '#73d700', ink: '#111' }],
]

// A stable colour for operators without a brand.
const PALETTE = ['#2e5aac', '#2f7d6d', '#8a4fb5', '#b5562d', '#3c7d2e', '#a63d5c', '#4a6375', '#9a6b00']

const hash = (text) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)

const STOP_WORDS = new Set(['and', 'of', 'the', 'ltd', 'limited', 'bus', 'buses', 'coaches', 'travel', '&'])

export const initials = (name) => {
  const words = name.split(/[\s-]+/).filter((w) => w && !STOP_WORDS.has(w.toLowerCase()))
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2)).toUpperCase()
}

export const operatorBrand = (name = '') => {
  const brand = BRANDS.find(([pattern]) => pattern.test(name))?.[1]
  return {
    colour: brand?.colour ?? PALETTE[Math.abs(hash(name)) % PALETTE.length],
    ink: brand?.ink ?? '#fff',
    initials: initials(name || '?'),
  }
}

// Train operators by ATOC code: a colour close to each brand's, for map markers.
const TRAIN_COLOURS = {
  AW: '#c8102e', CC: '#b7007c', CH: '#00a0e2', CS: '#1d2e4f', EM: '#4f2d7f', ES: '#00286a',
  GC: '#1d1d1b', GN: '#5d2a87', GR: '#ce0e2d', GW: '#0a493e', GX: '#eb1e2d', HT: '#e5007d',
  HX: '#532e63', IL: '#1e90ff', LD: '#2b6ef5', LE: '#d70428', LM: '#ff8300', LN: '#00a650',
  LO: '#ee7623', ME: '#fff200', NT: '#262262', SE: '#00afe8', SN: '#8cc63e', SR: '#1e467d',
  SW: '#24398c', SX: '#6b717a', TL: '#e0218a', TP: '#09a4ec', VT: '#004354', XC: '#660f21',
  XR: '#9364cc',
}
const LIGHT_TRAIN_COLOURS = new Set(['ME', 'SN'])

export const trainColours = (toc) => ({
  colour: TRAIN_COLOURS[toc] ?? '#3d4452',
  ink: LIGHT_TRAIN_COLOURS.has(toc) ? '#111' : '#fff',
})
