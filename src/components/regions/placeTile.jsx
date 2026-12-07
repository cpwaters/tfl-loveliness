// A region's coloured tile, with its short name.
const PlaceTile = ({ region, size }) => (
  <span className={`place-tile${size ? ` place-tile--${size}` : ''}`} style={{ '--place': region.colour }} aria-hidden="true">
    {region.tile}
  </span>
)

export default PlaceTile
