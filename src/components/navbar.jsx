import { NavLink, useMatch } from 'react-router'
import PlaceTile from './regions/placeTile'
import { assetUrl } from '../js/assets'
import { modeLabel } from '../js/format'
import { modeStyle } from '../js/lines'
import { LONDON, REGIONS, regionPath, tflPath } from '../js/regions'

const GREAT_BRITAIN = { tile: 'GB', colour: '#0a1450' }

// Places down the side. Inside Greater London, its Transport for London modes are listed under it.
const Navbar = ({ modes }) => {
  const inLondon = useMatch(`${regionPath(LONDON)}/*`)

  return (
    <nav className="sidebar" aria-label="Places">
      <p className="sidebar__heading">Places</p>
      <ul className="sidebar__list">
        <li>
          <NavLink className="sidebar__link" to="/" end style={{ '--line': GREAT_BRITAIN.colour }}>
            <PlaceTile region={GREAT_BRITAIN} />
            <span>Great Britain</span>
          </NavLink>
        </li>
        {REGIONS.map((region) => (
          <li key={region.slug}>
            <NavLink className="sidebar__link" to={regionPath(region)} style={{ '--line': region.colour }}>
              <PlaceTile region={region} />
              <span>{region.name}</span>
            </NavLink>
            {region === LONDON && inLondon && (
              <ul className="sidebar__sub" aria-label="Transport for London">
                <li>
                  <NavLink className="sidebar__sublink" to={tflPath()} end>
                    Transport for London
                  </NavLink>
                </li>
                {modes.map(({ modeName }) => (
                  <li key={modeName}>
                    <NavLink className="sidebar__sublink" to={tflPath(modeName)} style={modeStyle(modeName)}>
                      <img className="sidebar__subicon" src={assetUrl(modeName)} alt="" />
                      <span>{modeLabel(modeName)}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default Navbar
