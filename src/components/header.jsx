import { Link, NavLink } from 'react-router'
import roundel from '../roundel-favicon.svg'

const Header = () => (
  <header className="topbar">
    <Link to="/" className="brand">
      <img className="brand__mark" src={roundel} alt="" />
      <span className="brand__text">
        <span className="brand__name">TfL Loveliness</span>
        <span className="brand__tag">Unofficial network explorer</span>
      </span>
    </Link>
    <nav className="topbar__links" aria-label="Tools">
      <NavLink to="/departureBoards">Live departures</NavLink>
      <NavLink to="/national">National services</NavLink>
      <NavLink to="/reference">API reference</NavLink>
    </nav>
  </header>
)

export default Header
