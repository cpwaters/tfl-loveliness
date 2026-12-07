// Scrolling "Calling at" text. It scrolls at a steady reading speed, so a long list takes
// longer rather than moving faster. The text travels its own length plus the width of the
// strip, which is roughly STRIP_CHARS characters.
const CHARS_PER_SECOND = 4
const STRIP_CHARS = 30
const MIN_SECONDS = 12

const Marquee = ({ text }) => {
  const seconds = Math.max(MIN_SECONDS, Math.round((text.length + STRIP_CHARS) / CHARS_PER_SECOND))
  return (
    <span className="board__marquee">
      <span style={{ '--marquee-duration': `${seconds}s` }}>{text}</span>
    </span>
  )
}

export default Marquee
