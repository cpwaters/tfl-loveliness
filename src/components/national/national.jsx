import { NavLink, Outlet } from 'react-router'

// National services: every bus and tram service in Great Britain from the Bus Open Data Service,
// by area and operator, plus a live map of buses.
const National = () => (
  <>
    <nav className="national-tabs" aria-label="National services">
      <NavLink to="/national/bus">Bus</NavLink>
      <NavLink to="/national/tram">Tram</NavLink>
      <NavLink to="/national/live">Live map</NavLink>
    </nav>
    <Outlet />
    <p className="muted small national-credit">
      Timetables and live bus positions from the{' '}
      <a href="https://data.bus-data.dft.gov.uk/" target="_blank" rel="noreferrer">
        Bus Open Data Service
      </a>
      ; areas from the NPTG. Contains public sector information licensed under the Open Government Licence v3.0. Operator
      logos are their owners’ and are shown only to identify them.
    </p>
  </>
)

export default National
