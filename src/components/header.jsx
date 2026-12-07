import { Link, NavLink } from 'react-router'
import useFavourites from '../hooks/useFavourites'
import mark from '../brand-mark.svg'

const Header = () => {
  const { favourites } = useFavourites()
  return (
  <header className="topbar">
    <Link to="/" className="brand">
      <img className="brand__mark" src={mark} alt="" />
      <span className="brand__text">
        <span className="brand__name">Transport Loveliness</span>
        <span className="brand__tag">Unofficial transport explorer</span>
      </span>
    </Link>
    <nav className="topbar__links" aria-label="Tools">
      <NavLink to="/departureBoards">Live departures</NavLink>
      <NavLink to="/favourites">
        Favourites{favourites.length > 0 && <span className="topbar__count">{favourites.length}</span>}
      </NavLink>
      <NavLink to="/live">Live map</NavLink>
    </nav>
  </header>
  )
}

export default Header
