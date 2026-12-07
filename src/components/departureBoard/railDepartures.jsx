import useBoardFullscreen from '../../hooks/useBoardFullscreen'
import useFetch from '../../hooks/useFetch'
import useRailStations from '../../hooks/useRailStations'
import Loader from '../loader'
import BoardFrame from './boardFrame'
import BoardsHeader from './boardsHeader'
import { REFRESH_MS, formatTime } from '../../js/departures'

const BOARD_ROWS = 6

const TYPE_LABELS = { bus: 'Rail replacement bus', ferry: 'Ferry' }

// Real boards show BUS / FERRY in the platform column for non-train services.
const platformText = (service) => service.platform ?? (TYPE_LABELS[service.type] ? service.type.toUpperCase() : '')

const callingText = (callingAt) =>
  callingAt.map((cp) => (cp.scheduled ? `${cp.name} (${cp.scheduled})` : cp.name)).join(', ')

const RailRow = ({ service }) => (
  <div className={`board__row board__row--rail${service.cancelled ? ' board__row--cancelled' : ''}`}>
    <span>{service.scheduled}</span>
    <span className="board__destination">{service.destination}</span>
    <span>{platformText(service)}</span>
    <span className="board__expected">{service.expected}</span>
  </div>
)

const RailBoard = ({ services, now }) => {
  const [first, ...rest] = services.slice(0, BOARD_ROWS)

  return (
    <div className="board board--rail">
      <div className="board__screen">
        <div className="board__row board__row--rail board__row--head" aria-hidden="true">
          <span>Time</span>
          <span>Destination</span>
          <span>Plat</span>
          <span className="board__expected">Expected</span>
        </div>
        <RailRow service={first} />
        {first.callingAt.length > 0 && (
          <div className="board__calling">
            <span className="board__calling-label">Calling at:</span>
            <span className="board__marquee">
              <span>{callingText(first.callingAt)}.</span>
            </span>
          </div>
        )}
        {rest.map((service, i) => (
          <RailRow key={service.id ?? i} service={service} />
        ))}
        <time className="board__clock" dateTime={now.toISOString()}>{formatTime(now, { seconds: true })}</time>
      </div>
    </div>
  )
}

const ServiceTable = ({ services }) => (
  <section className="card section">
    <h2 className="section__title">All departures</h2>
    <div className="table-wrap">
      <table className="services">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Destination</th>
            <th scope="col">Platform</th>
            <th scope="col">Expected</th>
            <th scope="col">Operator</th>
          </tr>
        </thead>
        <tbody>
          {services.map((s, i) => (
            <tr key={s.id ?? i} className={s.cancelled ? 'services__cancelled' : undefined}>
              <td>{s.scheduled}</td>
              <td>
                <strong>{s.destination}</strong>
                {s.via && <span className="muted"> {s.via}</span>}
                {TYPE_LABELS[s.type] && <span className="pill pill--plain services__type">{TYPE_LABELS[s.type]}</span>}
                {s.reason && <span className="services__reason">{s.reason}</span>}
                {s.alerts?.map((alert) => (
                  <span key={alert} className="services__reason">{alert}</span>
                ))}
              </td>
              <td>{s.platform ?? '–'}</td>
              <td>
                <span className={`status__badge status__badge--${s.cancelled ? 'severe' : s.expected === 'On time' ? 'good' : 'minor'}`}>
                  {s.expected}
                </span>
              </td>
              <td>{s.operator}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
)

// Live National Rail departures for a station, via our /api/rail function (Darwin).
const RailDepartures = ({ crs, now, controls }) => {
  const { data, loading, error, updatedAt } = useFetch(`/api/rail/departures/${encodeURIComponent(crs)}`, {
    refreshMs: REFRESH_MS,
  })
  const services = data?.services ?? []
  // Name from the bundled station list, so the heading is right even if the feed is down.
  const listedName = useRailStations(true)?.find((s) => s.crs === crs)?.name
  const stationName = data?.station.name ?? listedName ?? crs
  const fullscreen = useBoardFullscreen(services.length > 0 ? ['departures'] : [])

  return (
    <>
      <BoardsHeader
        eyebrow={`National Rail · ${crs}`}
        title={stationName}
        subtitle={updatedAt && `Updated ${formatTime(updatedAt, { seconds: true })} · refreshes every ${REFRESH_MS / 1000} seconds`}
      />
      {controls}
      {loading && <Loader label="Loading departures" />}
      {error && <p className="notice">Could not load departures{data ? ' – showing the last update' : ''}.</p>}
      {data?.sample && (
        <p className="notice notice--info">
          Showing sample data from the local emulator. Set DARWIN_USE_FIXTURE=false to use the live feed.
        </p>
      )}
      {data?.messages.map((message) => (
        <p key={message} className="notice notice--warn">{message}</p>
      ))}
      {data && services.length === 0 && <p className="notice notice--info">No departures are currently scheduled here.</p>}
      {services.length > 0 && (
        <>
          <BoardFrame
            id="departures"
            label="Departures board"
            station={stationName}
            heading="Departures"
            fullscreen={fullscreen}
            aside={!data.platformsAvailable && <span className="muted">Platforms are not shown at this station</span>}
          >
            <RailBoard services={services} now={now} />
          </BoardFrame>
          <ServiceTable services={services} />
        </>
      )}
      <p className="attribution">Powered by National Rail Enquiries.</p>
    </>
  )
}

export default RailDepartures
