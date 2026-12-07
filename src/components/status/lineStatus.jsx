import { Link } from 'react-router'
import useFetch from '../../hooks/useFetch'
import Loader from '../loader'
import { TFL_API } from '../../js/format'
import { lineStyle } from '../../js/lines'
import { tflPath } from '../../js/regions'

const STATUS_MODES = 'tube,elizabeth-line,dlr,overground,tram'

// TfL statusSeverity codes grouped into the four states we show.
const GOOD = [10, 18, 19]
const MINOR = [7, 8, 9, 12, 13, 14, 15, 17]
const CLOSED = [20]
const TONE_ORDER = ['severe', 'minor', 'closed', 'good']

const toneFor = (severity) => {
  if (GOOD.includes(severity)) return 'good'
  if (MINOR.includes(severity)) return 'minor'
  if (CLOSED.includes(severity)) return 'closed'
  return 'severe'
}

const summarise = (line) => {
  const [worst] = [...line.lineStatuses].sort(
    (a, b) => TONE_ORDER.indexOf(toneFor(a.statusSeverity)) - TONE_ORDER.indexOf(toneFor(b.statusSeverity)),
  )
  return {
    ...line,
    tone: toneFor(worst?.statusSeverity),
    label: worst?.statusSeverityDescription ?? 'Unknown',
    reason: line.lineStatuses.find((s) => s.reason)?.reason,
  }
}

const LineStatus = () => {
  const { data, loading, error } = useFetch(`${TFL_API}/Line/Mode/${STATUS_MODES}/Status`)

  const lines = (data ?? [])
    .map(summarise)
    .sort((a, b) => TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone))
  const disrupted = lines.filter((l) => l.tone !== 'good').length

  return (
    <section className="section card status">
      <div className="section__head">
        <h2 className="section__title">Live service status</h2>
        {data && (
          <p className="muted">
            {disrupted === 0 ? 'Good service on all lines' : `${disrupted} of ${lines.length} lines disrupted`}
          </p>
        )}
      </div>
      {loading && <Loader label="Loading line status" />}
      {error && <p className="notice">Could not load line status.</p>}
      <ul className="status__list">
        {lines.map((line) => (
          <li key={line.id}>
            <Link className="status__row" to={tflPath(line.modeName, line.id)} style={lineStyle(line.id, line.modeName)}>
              <span className="status__swatch" aria-hidden="true" />
              <span className="status__name">{line.name}</span>
              <span className={`status__badge status__badge--${line.tone}`}>{line.label}</span>
              {line.reason && line.tone !== 'good' && <span className="status__reason">{line.reason}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default LineStatus
