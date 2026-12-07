import { useState } from 'react'
import { logoUrl, operatorBrand } from '../../js/operators'

// The operator's logo where we know their website, else a badge with their initials.
const OperatorLogo = ({ name, size = 'md' }) => {
  const brand = operatorBrand(name)
  const [failed, setFailed] = useState(false)
  const style = { '--operator': brand.colour, '--operator-ink': brand.ink }

  if (brand.domain && !failed) {
    return (
      <span className={`operator-logo operator-logo--${size} operator-logo--image`} style={style}>
        <img
          src={logoUrl(brand.domain)}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          // Sites without a proper icon come back as a tiny placeholder: use the badge instead.
          onLoad={(event) => event.currentTarget.naturalWidth < 32 && setFailed(true)}
        />
      </span>
    )
  }
  return (
    <span className={`operator-logo operator-logo--${size}`} style={style} aria-hidden="true">
      {brand.initials}
    </span>
  )
}

export default OperatorLogo
