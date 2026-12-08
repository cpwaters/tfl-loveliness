import { useRef, useState } from 'react'
import useBoardFullscreen from '../../hooks/useBoardFullscreen'
import useFetch from '../../hooks/useFetch'
import useRailStations from '../../hooks/useRailStations'
import Loader from '../loader'
import BoardCredit from './boardCredit'
import BoardFrame from './boardFrame'
import BoardsHeader from './boardsHeader'
import Marquee from './marquee'
import { REFRESH_MS, formatTime } from '../../js/departures'
import { trainColours } from '../../js/operators'

const BOARD_ROWS = 6

const TYPE_LABELS = { bus: 'Rail replacement bus', ferry: 'Ferry' }

// Departures and arrivals boards differ in which end of the journey they show.
const KINDS = {
  departures: {
    title: 'Departures',
    place: 'Destination',
    placeOf: (s) => s.destination,
    stops: (s) => s.callingAt,
    stopsLabel: 'Calling at:',
    empty: 'No departures are currently scheduled here.',
  },
  arrivals: {
    title: 'Arrivals',
    place: 'From',
    placeOf: (s) => s.origin,
    stops: (s) => s.callingFrom,
    stopsLabel: 'Via:',
    empty: 'No arrivals are currently expected here.',
  },
}

// Real boards show BUS / FERRY in the platform column for non-train services.
const platformText = (service) => service.platform ?? (TYPE_LABELS[service.type] ? service.type.toUpperCase() : '')

const callingText = (stops) => stops.map((cp) => (cp.scheduled ? `${cp.name} (${cp.scheduled})` : cp.name)).join(', ')

const RailRow = ({ service, kind }) => (
  <div className={`board__row board__row--rail${service.cancelled ? ' board__row--cancelled' : ''}`}>
    <span>{service.scheduled}</span>
    <span className="board__destination">{KINDS[kind].placeOf(service)}</span>
    <span>{platformText(service)}</span>
    <span className="board__expected">{service.expected}</span>
  </div>
)

export const RailBoard = ({ services, kind, now }) => {
  const [first, ...rest] = services.slice(0, BOARD_ROWS)
  const { place, stops, stopsLabel } = KINDS[kind]
  const firstStops = stops(first) ?? []

  return (
    <div className="board board--rail">
      <div className="board__screen">
        <div className="board__row board__row--rail board__row--head" aria-hidden="true">
          <span>Time</span>
          <span>{place}</span>
          <span>Plat</span>
          <span className="board__expected">Expected</span>
        </div>
        <RailRow service={first} kind={kind} />
        {firstStops.length > 0 && (
          <div className="board__calling">
            <span className="board__calling-label">{stopsLabel}</span>
            <Marquee text={`${callingText(firstStops)}.`} />
          </div>
        )}
        {rest.map((service, i) => (
          <RailRow key={service.id ?? i} service={service} kind={kind} />
        ))}
        <time className="board__clock" dateTime={now.toISOString()}>{formatTime(now, { seconds: true })}</time>
      </div>
    </div>
  )
}

// The operator's name with a chip in a colour close to its own (not its logo, a trademark).
const Operator = ({ service, operators }) => {
  const info = operators?.[service.operatorCode]
  return (
    <span className="rail-operator">
      <span className="rail-operator__chip" style={{ '--operator': trainColours(service.operatorCode).colour }} aria-hidden="true" />
      {info?.website ? (
        <a href={info.website} target="_blank" rel="noreferrer">
          {service.operator}
        </a>
      ) : (
        service.operator
      )}
    </span>
  )
}

const ServiceTable = ({ services, kind, operators }) => (
  <div className="table-wrap">
    <table className="services">
      <thead>
        <tr>
          <th scope="col">Time</th>
          <th scope="col">{KINDS[kind].place}</th>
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
              <strong>{KINDS[kind].placeOf(s)}</strong>
              {kind === 'departures' && s.via && <span className="muted"> {s.via}</span>}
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
            <td>
              <Operator service={s} operators={operators} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

const SEVERITY_CLASS = { Severe: 'severe', Major: 'severe', Minor: 'minor', Normal: 'info' }

const Disruptions = ({ disruptions }) =>
  disruptions.length > 0 && (
    <section className="disruptions" aria-label="Disruption at this station">
      {disruptions.map((d) => (
        <p key={d.id ?? d.message} className={`disruption disruption--${SEVERITY_CLASS[d.severity] ?? 'info'}`}>
          <span className="disruption__kind">{d.category ?? 'Disruption'}</span>
          <span>
            {d.message}
            {d.url && (
              <>
                {' '}
                <a href={d.url} target="_blank" rel="noreferrer">
                  More information
                </a>
              </>
            )}
          </span>
        </p>
      ))}
    </section>
  )

const useBoard = (kind, crs) => useFetch(`/api/rail/${kind}/${encodeURIComponent(crs)}`, { refreshMs: REFRESH_MS })

// Live National Rail departures and arrivals for a station, as two boards, via our /api/rail
// function (Darwin), with station disruption notices and operator names.
const RailDepartures = ({ crs, now, controls }) => {
  const boards = { departures: useBoard('departures', crs), arrivals: useBoard('arrivals', crs) }
  const { data: disruptionData } = useFetch(`/api/rail/disruptions/${encodeURIComponent(crs)}`, { refreshMs: 5 * 60_000 })
  const { data: operatorData } = useFetch('/api/rail/operators')
  const [tableKind, setTableKind] = useState('departures')

  const departures = boards.departures.data
  const arrivals = boards.arrivals.data
  // Name from the bundled station list, so the heading is right even if the feed is down.
  const listedName = useRailStations(true)?.find((s) => s.crs === crs)?.name
  const stationName = departures?.station.name ?? arrivals?.station.name ?? listedName ?? crs
  const shown = Object.keys(KINDS).filter((kind) => boards[kind].data?.services.length > 0)
  const boardsRef = useRef(null)
  const fullscreen = useBoardFullscreen(shown, { containerRef: boardsRef })

  // NRCC messages come with both boards; the disruption list often repeats them.
  const messages = [...new Set([...(departures?.messages ?? []), ...(arrivals?.messages ?? [])])]
  const disruptions = (disruptionData?.disruptions ?? []).filter((d) => !messages.includes(d.message))
  const updatedAt = boards.departures.updatedAt ?? boards.arrivals.updatedAt
  const loading = boards.departures.loading && boards.arrivals.loading
  const platformsAvailable = (departures ?? arrivals)?.platformsAvailable !== false
  const table = boards[tableKind].data?.services.length ? tableKind : shown[0]

  return (
    <>
      <BoardsHeader
        eyebrow={`National Rail · ${crs}`}
        title={stationName}
        subtitle={updatedAt && `Updated ${formatTime(updatedAt, { seconds: true })} · refreshes every ${REFRESH_MS / 1000} seconds`}
      />
      {controls}
      {loading && <Loader label="Loading departures and arrivals" />}
      {Object.entries(boards).map(
        ([kind, { error, data }]) =>
          error && (
            <p key={kind} className="notice">
              Could not load {kind}
              {data ? ' – showing the last update' : ''}.
            </p>
          ),
      )}
      {(departures ?? arrivals)?.sample && (
        <p className="notice notice--info">
          Showing sample data from the local emulator. Set DARWIN_USE_FIXTURE=false to use the live feed.
        </p>
      )}
      {messages.map((message) => (
        <p key={message} className="notice notice--warn">{message}</p>
      ))}
      <Disruptions disruptions={disruptions} />

      {(departures || arrivals) && (
        <div className="boards" ref={boardsRef}>
          {Object.entries(KINDS).map(([kind, { title, empty }]) => {
            const data = boards[kind].data
            if (!data) return null
            if (!data.services.length) {
              return (
                <p key={kind} className="note">
                  {empty}
                </p>
              )
            }
            return (
              <BoardFrame
                key={kind}
                id={kind}
                label={`${title} board`}
                station={stationName}
                heading={title}
                favourite={{ kind: 'rail', id: crs, board: kind, name: stationName, label: title }}
                credit={<BoardCredit kind="rail" />}
                fullscreen={fullscreen}
                aside={!platformsAvailable && <span className="muted">No platforms shown</span>}
              >
                <RailBoard services={data.services} kind={kind} now={now} />
              </BoardFrame>
            )
          })}
        </div>
      )}

      {table && (
        <section className="card section">
          <div className="section__head">
            <h2 className="section__title">All {table}</h2>
            {shown.length > 1 && (
              <div className="segmented" role="group" aria-label="Show in the table">
                {shown.map((kind) => (
                  <button key={kind} type="button" aria-pressed={kind === table} onClick={() => setTableKind(kind)}>
                    {KINDS[kind].title}
                  </button>
                ))}
              </div>
            )}
          </div>
          <ServiceTable services={boards[table].data.services} kind={table} operators={operatorData?.operators} />
        </section>
      )}
      <p className="attribution">
        <BoardCredit kind="rail" />.
      </p>
    </>
  )
}

export default RailDepartures
