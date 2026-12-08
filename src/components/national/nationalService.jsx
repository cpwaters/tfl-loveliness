import { lazy, Suspense, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import Loader from '../loader'
import useFetch from '../../hooks/useFetch'
import usePlaces from '../../hooks/usePlaces'
import { areaPath, regionByCode, regionPath } from '../../js/regions'
import DataCredit from '../regions/dataCredit'
import { operatorBrand } from '../../js/operators'
import LineBadge from './lineBadge'
import OperatorBadge from './operatorBadge'
import { boardLink, MODES, placeName, serviceEnds, tripsLabel } from './places'
import VehicleCard from './vehicleCard'

const TransitMap = lazy(() => import('./transitMap'))

const REFRESH_MS = 20_000

// One service: its route on a map with any live vehicles, and its stops in each direction,
// each linking to that stop's departure board.
const NationalService = () => {
  const { routeId } = useParams()
  const navigate = useNavigate()
  const [directionIndex, setDirectionIndex] = useState(0)
  const [selected, setSelected] = useState(null)
  const { data: service, loading, error } = useFetch(`/api/bus/services/${encodeURIComponent(routeId)}`)

  // Only buses publish positions.
  const tracked = service?.group === 'bus'
  const { data: live } = useFetch(tracked ? `/api/bus/vehicles?route=${encodeURIComponent(routeId)}` : null, {
    refreshMs: REFRESH_MS,
  })
  const vehicles = live?.vehicles ?? []
  const current = selected && (vehicles.find((v) => v.id === selected.id) ?? selected)
  const { regionOfArea } = usePlaces()

  if (loading) return <Loader label="Loading service" />
  if (error) return <p className="notice">Could not load this service: {error.message}</p>
  if (!service) return null

  const direction = service.directions[Math.min(directionIndex, service.directions.length - 1)]
  const mode = MODES[service.group] ? service.group : 'bus'
  const area = service.areas[0]
  const region = area && regionByCode(regionOfArea(area.code))
  const brand = operatorBrand(service.operator.name)

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Great Britain</Link>
        {region && <Link to={regionPath(region)}>{region.name}</Link>}
        {region && <Link to={areaPath(region, area.code, mode)}>{area.name}</Link>}
      </nav>

      <header className="page-head service-head" style={{ '--line': brand.colour }}>
        <LineBadge line={service.line} operator={service.operator.name} size="xl" />
        <div>
          <p className="eyebrow service-head__operator">
            <OperatorBadge name={service.operator.name} size="sm" />
            {service.operator.name}
          </p>
          <h1 className="page-head__title service-head__title">{serviceEnds(service)}</h1>
          <p className="muted">
            {tripsLabel(service.tripsToday)}
            {service.areas.length > 0 && <> · {service.areas.map((a) => a.name).join(', ')}</>}
          </p>
        </div>
      </header>

      {service.directions.length > 1 && (
        <div className="segmented" role="group" aria-label="Direction">
          {service.directions.map((d, i) => (
            <button
              key={`${d.direction}-${i}`}
              type="button"
              aria-pressed={d === direction}
              onClick={() => setDirectionIndex(i)}
            >
              To {placeName(d.destination)}
            </button>
          ))}
        </div>
      )}

      <div className="service-layout">
        <section className="service-map card card--flush" aria-label="Route map">
          <div className="live-map__frame">
            <Suspense fallback={<Loader label="Loading map" />}>
              <TransitMap
                stops={direction.stops}
                colour={brand.colour}
                vehicles={vehicles}
                selectedId={current?.id}
                onSelectVehicle={setSelected}
                onSelectStop={(stop) => navigate(boardLink(stop.id))}
                wheelZoom={false}
              />
            </Suspense>
            {current && (
              <VehicleCard key={current.id} vehicle={current} onClose={() => setSelected(null)} showServiceLink={false} />
            )}
          </div>
          <p className="service-map__status muted small" role="status">
            {tracked
              ? vehicles.length
                ? `${vehicles.length} vehicle${vehicles.length === 1 ? '' : 's'} on this service now. Tap one for details.`
                : 'No vehicles are reporting their position on this service right now.'
              : 'Trams don’t publish live positions, so only the route is shown.'}
          </p>
        </section>

        <section className="card service-stops" aria-labelledby="stops-title">
          <h2 className="section__title" id="stops-title">
            Stops to {placeName(direction.destination)}
          </h2>
          <p className="muted small">
            {direction.stops.length} stops on the usual route. Choose a stop for its departures.
          </p>
          <ol className="stop-line" style={{ '--line': brand.colour }}>
            {direction.stops.map((stop, i) => (
              <li key={`${stop.id}-${i}`}>
                <Link to={boardLink(stop.id)} className="stop-line__stop">
                  <span className="stop-line__name">{placeName(stop.name)}</span>
                  <span className="muted small">
                    {[stop.indicator, stop.locality].filter(Boolean).join(' · ')}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <DataCredit />
    </>
  )
}

export default NationalService
