import { Link } from 'react-router'
import Loader from '../loader'
import usePlaces from '../../hooks/usePlaces'
import useRailStations from '../../hooks/useRailStations'
import { assetUrl } from '../../js/assets'
import { modeLabel } from '../../js/format'
import { modeStyle } from '../../js/lines'
import { LONDON, areaPath, liveMapPath, stationBoardPath, tflPath } from '../../js/regions'
import DataCredit from './dataCredit'
import PlaceTile from './placeTile'

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// Greater London's Transport for London section: every TfL mode.
const TflSection = ({ modes }) => (
  <section className="section" aria-labelledby="tfl">
    <div className="section__head">
      <h2 className="section__title" id="tfl">
        Transport for London
      </h2>
      <Link className="button button--quiet" to={tflPath()}>
        Line status and all modes →
      </Link>
    </div>
    <div className="mode-grid">
      {modes.map(({ modeName }) => (
        <Link className="mode-card" key={modeName} to={tflPath(modeName)} style={modeStyle(modeName)}>
          <img className="mode-card__icon" src={assetUrl(modeName)} alt="" />
          <span className="mode-card__name">{modeLabel(modeName)}</span>
          <span className="mode-card__cta" aria-hidden="true">
            →
          </span>
        </Link>
      ))}
    </div>
  </section>
)

const AreaGrid = ({ region, areas, mode }) => (
  <ul className="area-grid">
    {areas.map((area) => (
      <li key={area.code}>
        <Link className="area-card" to={areaPath(region, area.code, mode)}>
          <span className="area-card__name">{area.name}</span>
          <span className="area-card__meta muted">
            {plural(area[mode].services, 'service')} · {plural(area[mode].operators, 'operator')}
          </span>
        </Link>
      </li>
    ))}
  </ul>
)

// One place: its railway stations, and its bus and tram services by area. Greater London also
// has Transport for London's network.
const RegionPage = ({ region, modes }) => {
  const { areasOf, loading, error } = usePlaces()
  const stations = useRailStations(true)
  const areas = areasOf(region.code)
  const busAreas = areas.filter((a) => a.bus)
  const tramAreas = areas.filter((a) => a.tram)
  const stationName = (crs) => stations?.find((s) => s.crs === crs)?.name ?? crs

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Great Britain</Link>
        <span>{region.name}</span>
      </nav>

      <header className="page-head place-head" style={{ '--place': region.colour }}>
        <PlaceTile region={region} size="xl" />
        <div>
          <p className="eyebrow">Place</p>
          <h1 className="page-head__title">{region.name}</h1>
        </div>
        <Link className="button page-head__action" to={liveMapPath(region)}>
          Live map
        </Link>
      </header>

      {region === LONDON && <TflSection modes={modes} />}

      <section className="section" aria-labelledby="stations">
        <h2 className="section__title" id="stations">
          Railway stations
        </h2>
        <p className="muted">Live departures and arrivals. Search for any other station on the departures page.</p>
        <div className="chip-list">
          {region.stations.map((crs) => (
            <Link key={crs} className="chip" to={stationBoardPath(crs)}>
              {stationName(crs)}
            </Link>
          ))}
          <Link className="chip chip--more" to="/departureBoards">
            Other stations…
          </Link>
        </div>
      </section>

      <section className="section" aria-labelledby="buses">
        <h2 className="section__title" id="buses">
          Buses by area
        </h2>
        {loading && <Loader label="Loading areas" />}
        {error && <p className="notice">Could not load bus services: {error.message}</p>}
        {busAreas.length > 0 && <AreaGrid region={region} areas={busAreas} mode="bus" />}
      </section>

      {tramAreas.length > 0 && (
        <section className="section" aria-labelledby="trams">
          <h2 className="section__title" id="trams">
            Trams and light rail
          </h2>
          <AreaGrid region={region} areas={tramAreas} mode="tram" />
        </section>
      )}

      <DataCredit />
    </>
  )
}

export default RegionPage
