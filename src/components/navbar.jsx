import { NavLink } from 'react-router'
import { assetUrl } from '../js/assets'
import { modeLabel } from '../js/format'
import { modeStyle } from '../js/lines'

const Navbar = ({ modes }) => (
  <nav className="sidebar" aria-label="Transport modes">
    <p className="sidebar__heading">Modes</p>
    <ul className="sidebar__list">
      {modes.map(({ modeName }) => (
        <li key={modeName}>
          <NavLink className="sidebar__link" to={`/${modeName}`} style={modeStyle(modeName)}>
            <img className="sidebar__icon" src={assetUrl(modeName)} alt="" />
            <span>{modeLabel(modeName)}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  </nav>
)

export default Navbar
