import useFetch from '../../hooks/useFetch'
import BoardFrame from './boardFrame'
import { TFL_API } from '../../js/format'
import { callingPoints, dueLabel, formatTime, secondsUntil } from '../../js/departures'
import { cleanStopName, lineStyle } from '../../js/lines'

const ORDINALS = ['1st', '2nd', '3rd']
const ROWS = 3

const DepartureRow = ({ departure, index, now }) => (
  <div className="board__row">
    <span>{ORDINALS[index]}</span>
    <span>{formatTime(new Date(departure.expectedArrival))}</span>
    <span className="board__destination">{cleanStopName(departure.destinationName || departure.towards)}</span>
    <span>{dueLabel(secondsUntil(departure.expectedArrival, now))}</span>
  </div>
)

const PlatformBoard = ({ stopId, station, platform, departures, now, fullscreen }) => {
  const [next, ...rest] = departures.slice(0, ROWS)

  const sequenceUrl = next ? `${TFL_API}/Line/${next.lineId}/Route/Sequence/all` : null
  const { data: sequence } = useFetch(sequenceUrl)
  const calling = sequence ? callingPoints(sequence, stopId, next.destinationNaptanId) : []

  const lines = [...new Map(departures.map((d) => [d.lineId, d])).values()]

  return (
    <BoardFrame
      id={platform}
      label={platform}
      station={station}
      heading={platform}
      fullscreen={fullscreen}
      aside={
        <div className="platform__lines">
          {lines.map((d) => (
            <span key={d.lineId} className="pill" style={lineStyle(d.lineId, d.modeName)}>{d.lineName}</span>
          ))}
        </div>
      }
    >
      <div className="board">
        <div className="board__screen">
          <DepartureRow departure={next} index={0} now={now} />
          {calling.length > 0 && (
            <div className="board__calling">
              <span className="board__calling-label">Calling at:</span>
              <span className="board__marquee">
                <span>{calling.join(', ')}.</span>
              </span>
            </div>
          )}
          {rest.map((departure, i) => (
            <DepartureRow key={departure.id} departure={departure} index={i + 1} now={now} />
          ))}
          <time className="board__clock" dateTime={now.toISOString()}>{formatTime(now, { seconds: true })}</time>
        </div>
      </div>
    </BoardFrame>
  )
}

export default PlatformBoard
