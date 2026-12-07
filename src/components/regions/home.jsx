import { Link } from 'react-router'
import usePlaces from '../../hooks/usePlaces'
import { LONDON, REGIONS, liveMapPath, regionPath } from '../../js/regions'
import PlaceTile from './placeTile'

const placeSummary = (region, areas) => {
  if (region === LONDON) return 'Tube, buses, DLR, Overground, Elizabeth line, trams and river'
  if (!areas.length) return 'Buses, trams and railway stations'
  const trams = areas.some((a) => a.tram)
  return `${areas.length} area${areas.length === 1 ? '' : 's'} · buses${trams ? ', trams' : ''} and railway stations`
}

// Great Britain: every place, and the tools that cover all of them.
const Home = () => {
  const { areasOf } = usePlaces()

  return (
    <>
      <section className="hero">
        <p className="eyebrow">Live from open transport data</p>
        <h1 className="hero__title">Explore transport across Great Britain</h1>
        <p className="hero__lede">
          Choose a place for its buses, trams and railway stations, with Transport for London’s whole network in
          Greater London.
        </p>
      </section>

      <section className="section" aria-labelledby="places">
        <h2 className="section__title" id="places">
          Places
        </h2>
        <ul className="place-grid">
          {REGIONS.map((region) => (
            <li key={region.slug}>
              <Link className="place-card" to={regionPath(region)} style={{ '--place': region.colour }}>
                <PlaceTile region={region} size="lg" />
                <span className="place-card__body">
                  <span className="place-card__name">{region.name}</span>
                  <span className="muted small">{placeSummary(region, areasOf(region.code))}</span>
                </span>
                <span className="place-card__go" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="section" aria-labelledby="everywhere">
        <h2 className="section__title" id="everywhere">
          Everywhere
        </h2>
        <div className="tool-grid">
          <Link className="tool-card" to="/departureBoards">
            <span className="tool-card__name">Live departures</span>
            <span className="muted small">Boards for every railway station, Tube station and bus stop.</span>
          </Link>
          <Link className="tool-card" to={liveMapPath()}>
            <span className="tool-card__name">Live map</span>
            <span className="muted small">Trains and buses moving across the country.</span>
          </Link>
        </div>
      </section>
    </>
  )
}

export default Home
