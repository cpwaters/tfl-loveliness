import { Link, useParams } from 'react-router'
import BoardsHeader from '../departureBoard/boardsHeader'
import Loader from '../loader'
import useFetch from '../../hooks/useFetch'
import { MODES } from './places'

// Regions of Great Britain and their council areas, with how many services each has.
const NationalAreas = () => {
  const { mode } = useParams()
  const known = MODES[mode]
  const { data, loading, error } = useFetch(known ? `/api/bus/services?mode=${mode}` : null)

  if (!known) return <p className="notice">Unknown mode “{mode}”. Choose Bus or Tram.</p>

  return (
    <>
      <BoardsHeader
        eyebrow="National services"
        title={`${known.label} services by area`}
        subtitle={
          mode === 'tram'
            ? 'Tram, light rail and metro lines across Great Britain. Choose an area to see its lines and their stops.'
            : 'Every local bus and coach service in Great Britain. Choose an area to see who runs what, then a service for its route and stops.'
        }
      />
      {loading && <Loader label="Loading areas" />}
      {error && <p className="notice">Could not load services: {error.message}</p>}
      {data && (
        <>
          <p className="muted">
            {data.services.toLocaleString('en-GB')} services. A service that crosses a boundary is listed in each area it serves.
          </p>
          {data.regions.map((region) => (
            <section className="section" key={region.code} aria-labelledby={`region-${region.code}`}>
              <h2 className="section__title" id={`region-${region.code}`}>
                {region.name}
              </h2>
              <ul className="area-grid">
                {region.areas.map((area) => (
                  <li key={area.code}>
                    <Link className="area-card" to={`/national/${mode}/${area.code}`}>
                      <span className="area-card__name">{area.name}</span>
                      <span className="area-card__meta muted">
                        {area.services} service{area.services === 1 ? '' : 's'} · {area.operators} operator
                        {area.operators === 1 ? '' : 's'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  )
}

export default NationalAreas
