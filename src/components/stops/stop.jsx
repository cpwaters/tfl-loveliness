import { Link, useParams } from 'react-router'
import LineModeGroups from './lineModeGroups'
import MapEmbed from '../map'
import Loader from '../loader'
import useFetch from '../../hooks/useFetch'
import { TFL_API, modeLabel } from '../../js/format'
import { cleanStopName } from '../../js/lines'

const Stop = () => {
  const { stop: stopCode } = useParams()
  const { data, loading, error } = useFetch(`${TFL_API}/StopPoint/${stopCode}`)

  if (loading) return <Loader label="Loading stop" />
  if (error || !data) return <p className="notice">Could not load stop “{stopCode}”.</p>

  const name = cleanStopName(data.commonName)
  const details = [
    ['Stop ID', data.id],
    ['Naptan ID', data.naptanId],
    ['Hub code', data.hubNaptanCode],
    ['ICS code', data.icsCode],
    ['Latitude', data.lat],
    ['Longitude', data.lon],
    ['Place type', data.placeType],
  ].filter(([, value]) => value != null && value !== '')

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">{data.modes?.map(modeLabel).join(' · ') || 'Stop'}</p>
          <h1 className="page-head__title">{name}</h1>
        </div>
        <Link className="button page-head__action" to={`/departureBoards?stop=${stopCode}`}>Live departures</Link>
      </header>

      <div className="stop-layout">
        <section className="card card--flush">
          <MapEmbed lat={data.lat} lon={data.lon} title={name} />
        </section>

        <section className="card">
          <h2 className="section__title">Services from here</h2>
          {data.lineModeGroups?.length ? (
            data.lineModeGroups.map((lmg) => <LineModeGroups key={lmg.modeName} lmg={lmg} />)
          ) : (
            <p className="muted">No other services listed.</p>
          )}
        </section>
      </div>

      <details className="card disclosure">
        <summary>Stop details</summary>
        <dl className="meta-grid">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  )
}

export default Stop
