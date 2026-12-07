// Operator brands, matched on the operator name BODS publishes. Each has the website its logo
// (the site's icon) is fetched from, and a colour for its badge and map markers. Operators not
// listed get a badge with their initials.
//
// Logos and names belong to their operators and are shown only to identify them.
const BRANDS = [
  // Trams and light rail
  [/metrolink/i, { domain: 'tfgm.com', colour: '#ffd500', ink: '#111' }],
  [/west midlands metro|midland metro/i, { domain: 'westmidlandsmetro.com', colour: '#0075bf' }],
  [/nottingham express transit|\bnet\b|tram ?link nottingham/i, { domain: 'thetram.net', colour: '#00843d' }],
  [/edinburgh trams/i, { domain: 'edinburghtrams.com', colour: '#7a1a33' }],
  [/supertram/i, { domain: 'stagecoachbus.com', colour: '#e4002b' }],
  [/tyne (and|&) wear metro|nexus/i, { domain: 'nexus.org.uk', colour: '#f6a800', ink: '#111' }],
  [/blackpool transport|blackpool tram/i, { domain: 'blackpooltransport.com', colour: '#7e2d86' }],
  [/london trams|tram operations/i, { domain: 'tfl.gov.uk', colour: '#5fb526' }],

  // City and regional networks
  [/bee network/i, { domain: 'beenetwork.com', colour: '#ffd500', ink: '#111' }],
  [/lothian|east coast buses/i, { domain: 'lothianbuses.com', colour: '#7a1a33' }],
  [/trent ?barton|wellglade|kinchbus/i, { domain: 'trentbarton.co.uk', colour: '#d4145a' }],
  [/nottingham city transport|\bnct\b/i, { domain: 'nctx.co.uk', colour: '#6c2c91' }],
  [/reading buses/i, { domain: 'reading-buses.co.uk', colour: '#0a2240' }],
  [/cardiff bus/i, { domain: 'cardiffbus.com', colour: '#e94e1b' }],
  [/newport (bus|transport)/i, { domain: 'newportbus.co.uk', colour: '#00843d' }],
  [/mcgill/i, { domain: 'mcgillsbuses.co.uk', colour: '#1d2f6f' }],
  [/xplore dundee/i, { domain: 'xploredundee.com', colour: '#e4002b' }],
  [/borders buses|west coast motors/i, { domain: 'westcoastmotors.co.uk', colour: '#004b87' }],
  [/warrington'?s own/i, { domain: 'warringtonsownbuses.co.uk', colour: '#0067b1' }],
  [/diamond bus/i, { domain: 'diamondbuses.com', colour: '#1d4f91' }],
  [/\buno\b|transport uk/i, { domain: 'transportuk.co.uk', colour: '#c8102e' }],
  [/metroline/i, { domain: 'metroline.co.uk', colour: '#0065bd' }],
  [/ratp/i, { domain: 'ratpdev.com', colour: '#00a88f' }],
  [/centrebus/i, { domain: 'centrebus.info', colour: '#0067b1' }],
  [/ensign/i, { domain: 'ensignbus.com', colour: '#1d3c6e' }],
  [/high peak/i, { domain: 'highpeakbuses.com', colour: '#6b2c91' }],
  [/ember/i, { domain: 'ember.to', colour: '#0d5c46' }],

  // Go-Ahead group companies (before the big groups: some names include "Go")
  [/go[- ]ahead|go north|go south|go cornwall|go east anglia/i, { domain: 'go-ahead.com', colour: '#e30613' }],
  [/brighton (&|and) hove|metrobus/i, { domain: 'buses.co.uk', colour: '#c8102e' }],
  [/oxford bus|thames travel|carousel|pulham/i, { domain: 'oxfordbus.co.uk', colour: '#8a1538' }],
  [/morebus|bluestar|salisbury reds|southern vectis|damory|swindon'?s bus/i, { domain: 'morebus.co.uk', colour: '#e30613' }],
  [/plymouth citybus/i, { domain: 'plymouthbus.co.uk', colour: '#d0103a' }],
  [/konectbus/i, { domain: 'konectbus.co.uk', colour: '#00a3e0' }],
  [/east yorkshire/i, { domain: 'eastyorkshirebuses.co.uk', colour: '#003b71' }],

  // National groups
  [/national express|\bnx\b/i, { domain: 'nationalexpress.com', colour: '#d6001c' }],
  [/stagecoach/i, { domain: 'stagecoachbus.com', colour: '#0076bd' }],
  [/^first\b|first bus/i, { domain: 'firstbus.co.uk', colour: '#6b1e74' }],
  [/arriva/i, { domain: 'arrivabus.co.uk', colour: '#00a5b5' }],
  [/transdev|yorkshire coastliner|harrogate bus|keighley bus|burnley bus|blackburn bus|lancashire united/i, { domain: 'transdevbus.co.uk', colour: '#e4002b' }],
  [/megabus/i, { domain: 'megabus.com', colour: '#0d4ea6' }],
  [/flixbus/i, { domain: 'flixbus.co.uk', colour: '#73d700', ink: '#111' }],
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
    domain: brand?.domain ?? null,
    colour: brand?.colour ?? PALETTE[Math.abs(hash(name)) % PALETTE.length],
    ink: brand?.ink ?? '#fff',
    initials: initials(name || '?'),
  }
}

// The operator site's icon, via Google's favicon service.
export const logoUrl = (domain) => `https://www.google.com/s2/favicons?domain=${domain}&sz=128`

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
