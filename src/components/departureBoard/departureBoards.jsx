import { useEffect, useState } from 'react'

const formatTime = (date) => date.toLocaleTimeString('en-GB', { hour12: false })

// Placeholder data until live departures are wired in.
const arrivals = [
  { order: '1st', time: '15:00', destination: 'Hadfield', expected: 'On time' },
  { order: '2nd', time: '17:00', destination: 'Hadfield', expected: '17:11' },
]
const callingAt = [
  'Ashburys', 'Gorton', 'Guide Bridge', 'Flowery Field', 'Newton for Hyde', 'Godley',
  'Hattersley', 'Broadbottom', 'Dinting', 'Glossop', 'Hadfield',
]

const ArrivalRow = ({ arrival }) => (
  <div className="board__row">
    {Object.entries(arrival).map(([key, val]) => (
      <span key={key} className={`board__${key}`}>{val}</span>
    ))}
  </div>
)

const useClock = () => {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return formatTime(now)
}

const DepartureBoard = () => {
  const clock = useClock()

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Concept</p>
          <h1 className="page-head__title">Departure board</h1>
          <p className="muted">A dot-matrix station display. Live departures are coming soon.</p>
        </div>
      </header>

      <div className="board" role="img" aria-label={`Departure board: ${arrivals[0].time} to ${arrivals[0].destination}, ${arrivals[0].expected}`}>
        <div className="board__screen">
          <ArrivalRow arrival={arrivals[0]} />
          <div className="board__calling">
            <span className="board__calling-label">Calling at:</span>
            <span className="board__marquee">
              <span>{callingAt.join(', ')}.</span>
            </span>
          </div>
          <ArrivalRow arrival={arrivals[1]} />
          <time className="board__clock">{clock}</time>
        </div>
      </div>
    </>
  )
}

export default DepartureBoard
