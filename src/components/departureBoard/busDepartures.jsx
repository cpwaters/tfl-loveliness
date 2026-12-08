import useBoardFullscreen from '../../hooks/useBoardFullscreen'
import useFetch from '../../hooks/useFetch'
import Loader from '../loader'
import BoardCredit from './boardCredit'
import BoardFrame from './boardFrame'
import BoardsHeader from './boardsHeader'
import { REFRESH_MS, busTimeLabel, formatTime, secondsUntil, upcomingBusDepartures } from '../../js/departures'

const BOARD_ROWS = 6

const MODE_LABELS = { tram: 'Tram', coach: 'Coach', ferry: 'Ferry', metro: 'Metro', rail: 'Train', 'cable car': 'Cable car' }

const lateness = (d) => {
  if (!d.live) return 'Timetable'
  if (d.delayMinutes > 0) return `${d.delayMinutes} min late`
  if (d.delayMinutes < 0) return `${-d.delayMinutes} min early`
  return 'On time'
}

// "Piccadilly Gardens (Manchester Metrolink)" -> "Piccadilly Gardens" on the board, where space is short.
const shortName = (name) => name.replace(/\s+\([^)]*\)$/, '')

const BusRow = ({ departure, now }) => (
  <div className="board__row board__row--bus">
    <span className="board__line">{departure.line}</span>
    <span className="board__destination">{shortName(departure.destination)}</span>
    <span className="board__expected">{busTimeLabel(departure, now)}</span>
  </div>
)

export const BusBoard = ({ departures, now }) => (
  <div className="board board--bus">
    <div className="board__screen">
      {departures.slice(0, BOARD_ROWS).map((departure) => (
        <BusRow key={departure.id} departure={departure} now={now} />
      ))}
      <time className="board__clock" dateTime={now.toISOString()}>{formatTime(now, { seconds: true })}</time>
    </div>
  </div>
)

const DepartureTable = ({ departures, now }) => (
  <section className="card section">
    <h2 className="section__title">All departures</h2>
    <div className="table-wrap">
      <table className="services">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Expected</th>
            <th scope="col">Line</th>
            <th scope="col">Destination</th>
            <th scope="col">Operator</th>
          </tr>
        </thead>
        <tbody>
          {departures.map((d) => {
            const minutes = Math.max(0, Math.floor(secondsUntil(d.expected ?? d.scheduled, now) / 60))
            return (
              <tr key={d.id}>
                <td>{formatTime(new Date(d.scheduled))}</td>
                <td>
                  {d.live ? (
                    <span className={`status__badge status__badge--${d.delayMinutes > 2 ? 'minor' : 'good'}`}>
                      {formatTime(new Date(d.expected))} · Live
                    </span>
                  ) : (
                    <span className="muted">Timetable</span>
                  )}
                  <span className="services__reason">
                    {d.live ? `${lateness(d)} · ` : ''}
                    {minutes < 1 ? 'due now' : `in ${minutes} min`}
                  </span>
                </td>
                <td>
                  <strong>{d.line}</strong>
                  {MODE_LABELS[d.mode] && <span className="pill pill--plain services__type">{MODE_LABELS[d.mode]}</span>}
                </td>
                <td>{d.destination}</td>
                <td>{d.operator}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  </section>
)

// Departures for any stop in Great Britain, via our /api/bus function: BODS timetables, with
// live estimates for buses that are being tracked.
const BusDepartures = ({ stopId, now, controls }) => {
  const { data, loading, error, updatedAt } = useFetch(`/api/bus/departures/${encodeURIComponent(stopId)}`, {
    refreshMs: REFRESH_MS,
  })
  const departures = upcomingBusDepartures(data, now)
  const fullscreen = useBoardFullscreen(departures.length > 0 ? ['departures'] : [])

  const stop = data?.stop
  const title = stop ? [stop.name, stop.indicator].filter(Boolean).join(' · ') : 'Bus stop'

  return (
    <>
      <BoardsHeader
        eyebrow={stop?.locality ? `Bus stop · ${stop.locality}` : 'Bus stop'}
        title={title}
        subtitle={updatedAt && `Updated ${formatTime(updatedAt, { seconds: true })} · refreshes every ${REFRESH_MS / 1000} seconds`}
      />
      {controls}
      {loading && <Loader label="Loading departures" />}
      {error && !data && <p className="notice">Could not load this stop. Check the stop code, or try again shortly.</p>}
      {error && data && <p className="notice">Could not refresh departures – showing the last update.</p>}
      {data && departures.length === 0 && (
        <p className="notice notice--info">No departures are timetabled here in the next few hours.</p>
      )}
      {data?.live === 'unavailable' && departures.length > 0 && (
        <p className="notice notice--warn">Live bus positions are unavailable right now, so all times are from the timetable.</p>
      )}
      {departures.length > 0 && (
        <>
          <p className="notice notice--info">
            Countdowns are live, estimated from where each bus is now. Clock times are from the
            timetable: those buses aren&rsquo;t being tracked, so they may run early or late.
          </p>
          <BoardFrame
            id="departures"
            label="Departures board"
            station={title}
            heading="Departures"
            favourite={{ kind: 'bus', id: stopId, board: 'departures', name: title, label: 'Departures' }}
            credit={<BoardCredit kind="bus" />}
            fullscreen={fullscreen}
          >
            <BusBoard departures={departures} now={now} />
          </BoardFrame>
          <DepartureTable departures={departures} now={now} />
        </>
      )}
      <p className="attribution">
        Timetables and bus locations from the{' '}
        <a href="https://data.bus-data.dft.gov.uk/" target="_blank" rel="noreferrer">Bus Open Data Service</a> and
        stop details from NaPTAN, under the{' '}
        <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noreferrer">
          Open Government Licence v3.0
        </a>
        .
      </p>
    </>
  )
}

export default BusDepartures
