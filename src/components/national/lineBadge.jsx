import { operatorBrand } from '../../js/operators'

// A service number in its operator's colour. Long names ("Yellow Line") get a wider badge.
const LineBadge = ({ line, operator, size = 'md' }) => {
  const brand = operatorBrand(operator)
  return (
    <span
      className={`service-badge service-badge--${size}${line.length > 4 ? ' service-badge--long' : ''}`}
      style={{ '--operator': brand.colour, '--operator-ink': brand.ink }}
    >
      {line}
    </span>
  )
}

export default LineBadge
