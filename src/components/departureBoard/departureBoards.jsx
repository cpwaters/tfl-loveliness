import { Link, useSearchParams } from 'react-router'
import useNow from '../../hooks/useNow'
import BoardsHeader from './boardsHeader'
import BusDepartures from './busDepartures'
import RailDepartures from './railDepartures'
import StationSearch from './stationSearch'
import TflDepartures from './tflDepartures'

const QUICK_PICKS = [
  [{ stop: '940GZZLUKSX' }, "King's Cross St Pancras"],
  [{ stop: '940GZZLUOXC' }, 'Oxford Circus'],
  [{ stop: '910GSTFD' }, 'Stratford'],
  [{ crs: 'MAN' }, 'Manchester Piccadilly'],
  [{ crs: 'BHM' }, 'Birmingham New Street'],
  [{ crs: 'EDB' }, 'Edinburgh'],
  [{ crs: 'CDF' }, 'Cardiff Central'],
  [{ bus: '1800EB13651' }, 'Piccadilly Gardens (bus)'],
]

const DepartureBoards = () => {
  const [params, setParams] = useSearchParams()
  const crs = params.get('crs')?.toUpperCase()
  const stopId = params.get('stop')
  const busStop = params.get('bus')
  const now = useNow()

  const isCurrent = (pick) => (pick.crs ? pick.crs === crs : pick.bus ? pick.bus === busStop : pick.stop === stopId)

  const controls = (
    <>
      <StationSearch onSelect={setParams} />
      <div className="chip-list" aria-label="Popular stations">
        {QUICK_PICKS.map(([pick, name]) => (
          <Link
            key={name}
            className="chip"
            to={`?${new URLSearchParams(pick)}`}
            aria-current={isCurrent(pick) ? 'page' : undefined}
          >
            {name}
          </Link>
        ))}
      </div>
    </>
  )

  if (crs) return <RailDepartures key={crs} crs={crs} now={now} controls={controls} />
  if (stopId) return <TflDepartures key={stopId} stopId={stopId} now={now} controls={controls} />
  if (busStop) return <BusDepartures key={busStop} stopId={busStop} now={now} controls={controls} />

  return (
    <>
      <BoardsHeader
        title="Departure boards"
        subtitle="Live departures for every National Rail station in Great Britain and every London Underground, DLR, Overground, Elizabeth line, tram and bus stop, plus timetabled departures from bus, tram and coach stops across Great Britain."
      />
      {controls}
    </>
  )
}

export default DepartureBoards
