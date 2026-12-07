import { useState } from 'react'
import { Link } from 'react-router'
import useFetch from '../../hooks/useFetch'
import Loader from '../loader'
import { TFL_API } from '../../js/format'
import { cleanRouteName, cleanStopName, hasLineColour, lineStyle } from '../../js/lines'
import { tflPath } from '../../js/regions'

const DIRECTIONS = ['outbound', 'inbound']

const Interchanges = ({ lines, current }) => {
  const others = lines.filter((l) => l.id !== current)
  const coloured = others.filter((l) => hasLineColour(l.id))
  const rest = others.length - coloured.length

  return (
    <span className="diagram__interchanges">
      {coloured.map((l) => (
        <span key={l.id} className="pill" style={lineStyle(l.id)}>{l.name}</span>
      ))}
      {rest > 0 && <span className="pill pill--plain">+{rest} {rest === 1 ? "route" : "routes"}</span>}
    </span>
  )
}

const LineDiagram = ({ mode, lineId }) => {
  const [direction, setDirection] = useState('outbound')
  const [branch, setBranch] = useState(0)
  const { data, loading, error } = useFetch(`${TFL_API}/Line/${lineId}/Route/Sequence/${direction}`)

  const routes = data?.orderedLineRoutes ?? []
  const route = routes[branch] ?? routes[0]
  const stopsById = new Map(
    (data?.stopPointSequences ?? []).flatMap((seq) => seq.stopPoint).map((sp) => [sp.id, sp]),
  )
  const stops = (route?.naptanIds ?? []).map((id) => stopsById.get(id)).filter(Boolean)
  const first = stops.at(0)
  const last = stops.at(-1)

  const changeDirection = (d) => {
    setDirection(d)
    setBranch(0)
  }

  return (
    <section className="section card" style={lineStyle(lineId, mode)}>
      <div className="section__head">
        <div className="segmented" role="group" aria-label="Direction">
          {DIRECTIONS.map((d) => (
            <button type="button" key={d} aria-pressed={direction === d} onClick={() => changeDirection(d)}>
              {d}
            </button>
          ))}
        </div>
        {first && last && (
          <p className="muted">
            {cleanStopName(first.name)} → {cleanStopName(last.name)} · {stops.length} stops
          </p>
        )}
      </div>

      {routes.length > 1 && (
        <div className="chip-list" role="group" aria-label="Branch">
          {routes.map((r, i) => (
            <button type="button" className="chip" key={r.name} aria-pressed={i === branch} onClick={() => setBranch(i)}>
              {cleanRouteName(r.name)}
            </button>
          ))}
        </div>
      )}

      {loading && <Loader label="Loading stops" />}
      {error && <p className="notice">No {direction} route found for this line.</p>}

      <ol className="diagram">
        {stops.map((sp) => (
          <li key={sp.id} className="diagram__stop">
            <Link className="diagram__link" to={tflPath(mode, lineId, sp.id)}>
              <span className="diagram__name">
                {cleanStopName(sp.name)}
                {sp.stopLetter && <span className="diagram__letter">{sp.stopLetter}</span>}
              </span>
              <Interchanges lines={sp.lines ?? []} current={lineId} />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default LineDiagram
