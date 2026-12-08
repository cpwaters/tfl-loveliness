import { operatorBrand } from '../../js/operators'

// A badge with the operator's initials in its colour. Operators' logos are their trademarks, so
// they aren't shown.
const OperatorBadge = ({ name, size = 'md' }) => {
  const brand = operatorBrand(name)
  return (
    <span
      className={`operator-logo operator-logo--${size}`}
      style={{ '--operator': brand.colour, '--operator-ink': brand.ink }}
      aria-hidden="true"
    >
      {brand.initials}
    </span>
  )
}

export default OperatorBadge
