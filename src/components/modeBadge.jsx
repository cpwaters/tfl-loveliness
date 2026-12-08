// Our own badge for a kind of transport: a simple pictogram on the mode or line colour (the
// `--line` and `--line-ink` custom properties, from modeStyle or lineStyle). TfL's roundels are
// its trademarks, so they aren't used.

const GLYPHS = {
  train: (
    <>
      <rect x="5" y="3" width="14" height="14" rx="3" />
      <path d="M5 10h14M8 17l-2 4M16 17l2 4" />
      <circle cx="9" cy="13.5" r="0.6" />
      <circle cx="15" cy="13.5" r="0.6" />
    </>
  ),
  bus: (
    <>
      <rect x="4" y="3" width="16" height="15" rx="2.5" />
      <path d="M4 11h16M7 18v2.5M17 18v2.5" />
      <circle cx="8" cy="14.5" r="0.6" />
      <circle cx="16" cy="14.5" r="0.6" />
    </>
  ),
  tram: (
    <>
      <path d="M9 2h6M12 2v3M6 11h12M9 18l-2 3M15 18l2 3" />
      <rect x="6" y="5" width="12" height="13" rx="3" />
    </>
  ),
  boat: <path d="M3 15h18l-2.5 4.5h-13zM7 15v-5h8l2 5M11 10V5" />,
  cableCar: (
    <>
      <path d="M2 6l20-3M12 4.5v3M6 12h12" />
      <rect x="6" y="7.5" width="12" height="11" rx="2" />
    </>
  ),
  cycle: (
    <>
      <circle cx="6" cy="16" r="3.5" />
      <circle cx="18" cy="16" r="3.5" />
      <path d="M6 16l4-7h6l2 7M10 9l3 7M14 6h3" />
    </>
  ),
  walk: (
    <>
      <circle cx="13" cy="4" r="1.8" />
      <path d="M13 7.5l-2 6.5-3 6.5M11 14l4 3v3.5M9 10l4-2.5 3 3" />
    </>
  ),
  car: <path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2.5M17 16v2.5" />,
  other: <circle cx="12" cy="12" r="6" />,
}

const GLYPH_OF_MODE = {
  tube: 'train',
  overground: 'train',
  'elizabeth-line': 'train',
  'national-rail': 'train',
  dlr: 'train',
  tflrail: 'train',
  bus: 'bus',
  'replacement-bus': 'bus',
  coach: 'bus',
  tram: 'tram',
  'river-bus': 'boat',
  'river-tour': 'boat',
  'cable-car': 'cableCar',
  cycle: 'cycle',
  'cycle-hire': 'cycle',
  walking: 'walk',
  taxi: 'car',
}

const ModeBadge = ({ mode, className = '', style }) => (
  <span className={`mode-badge ${className}`} style={style} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {GLYPHS[GLYPH_OF_MODE[mode] ?? 'other']}
    </svg>
  </span>
)

export default ModeBadge
