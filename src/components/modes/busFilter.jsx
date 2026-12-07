import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { naturalSort } from '../../js/format'
import { tflPath } from '../../js/regions'

// Derive the group from the route id itself (e.g. "12" -> "0-99", "n207" -> "N 200s",
// "sl6" -> "SL") so new routes are picked up automatically.
const groupFor = (id) => {
  const [, prefix, digits] = id.match(/^([a-z]*)(\d*)/i)
  const hundreds = Math.floor(Number(digits || 0) / 100)
  const band = hundreds === 0 ? '0-99' : `${hundreds}00s`
  if (!prefix) return band
  if (prefix.toLowerCase() === 'n') return `N ${band}`
  return prefix.toUpperCase()
}

const BusFilter = ({ data, name }) => {
  const groups = useMemo(() => {
    const ids = (data ?? []).map(({ id }) => id).sort(naturalSort)
    const byGroup = new Map([['All', ids]])
    for (const id of ids) {
      const key = groupFor(id)
      byGroup.set(key, [...(byGroup.get(key) ?? []), id])
    }
    return byGroup
  }, [data])

  const [selected, setSelected] = useState('0-99')
  const routes = groups.get(selected) ?? []

  return (
    <section className="section">
      <div className="chip-list" role="group" aria-label="Filter bus routes">
        {[...groups.keys()].map((key) => (
          <button
            type="button"
            className="chip"
            key={key}
            aria-pressed={selected === key}
            onClick={() => setSelected(key)}
          >
            {key}
          </button>
        ))}
      </div>
      <p className="muted">{routes.length} routes</p>
      <div className="blind-grid">
        {routes.map((id) => (
          <Link className="bus-blind" key={id} to={tflPath(name, id)}>{id.toUpperCase()}</Link>
        ))}
      </div>
    </section>
  )
}

export default BusFilter
