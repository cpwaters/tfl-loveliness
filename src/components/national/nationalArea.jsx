import { useState } from 'react'
import { Link, useParams } from 'react-router'
import Loader from '../loader'
import useFetch from '../../hooks/useFetch'
import LineBadge from './lineBadge'
import OperatorLogo from './operatorLogo'
import { MODES, serviceEnds, tripsLabel } from './places'

const matches = (service, words) => {
  const text = `${service.line} ${service.from} ${service.to}`.toLowerCase()
  return words.every((word) => text.includes(word))
}

// One area's services, grouped by operator.
const NationalArea = () => {
  const { mode, area } = useParams()
  const [query, setQuery] = useState('')
  const known = MODES[mode]
  const { data, loading, error } = useFetch(known ? `/api/bus/services?mode=${mode}&area=${encodeURIComponent(area)}` : null)

  if (!known) return <p className="notice">Unknown mode “{mode}”. Choose Bus or Tram.</p>

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const operators = (data?.operators ?? [])
    .map((operator) => ({
      ...operator,
      shown: words.length && !operator.name.toLowerCase().includes(query.toLowerCase().trim())
        ? operator.services.filter((s) => matches(s, words))
        : operator.services,
    }))
    .filter((operator) => operator.shown.length)

  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to={`/national/${mode}`}>{known.label} services</Link>
        {data && <span>{data.area.region.name}</span>}
      </nav>
      {loading && <Loader label="Loading services" />}
      {error && <p className="notice">Could not load this area: {error.message}</p>}
      {data && (
        <>
          <header className="page-head">
            <div>
              <p className="eyebrow">{data.area.region.name}</p>
              <h1 className="page-head__title">{data.area.name}</h1>
              <p className="muted">
                {data.operators.reduce((n, o) => n + o.services.length, 0)} {known.label.toLowerCase()} services from{' '}
                {data.operators.length} operator{data.operators.length === 1 ? '' : 's'}
              </p>
            </div>
          </header>

          {data.operators.length > 0 && (
            <label className="field">
              <span className="field__label">Find a service, place or operator</span>
              <input
                className="field__input"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="e.g. 42, Stockport, Stagecoach"
              />
            </label>
          )}

          {data.operators.length === 0 && <p className="note">No {known.label.toLowerCase()} services run in this area.</p>}
          {data.operators.length > 0 && operators.length === 0 && <p className="note">Nothing matches “{query}”.</p>}

          {operators.map((operator) => (
            <section className="card operator" key={operator.name} aria-label={operator.name}>
              <header className="operator__head">
                <OperatorLogo name={operator.name} />
                <div>
                  <h2 className="operator__name">{operator.name}</h2>
                  <p className="muted small">
                    {operator.services.length} service{operator.services.length === 1 ? '' : 's'}
                    {operator.codes.length > 0 && <> · NOC {operator.codes.join(', ')}</>}
                  </p>
                </div>
              </header>
              <ul className="service-list">
                {operator.shown.map((service) => (
                  <li key={service.id}>
                    <Link className="service-row" to={`/national/service/${encodeURIComponent(service.id)}`}>
                      <LineBadge line={service.line} operator={operator.name} />
                      <span className="service-row__body">
                        <span className="service-row__ends">{serviceEnds(service)}</span>
                        <span className="muted small">
                          {tripsLabel(service.tripsToday)}
                          {service.areas.length > 0 && <> · also {service.areas.map((a) => a.name).join(', ')}</>}
                        </span>
                      </span>
                      <span className="service-row__go" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  )
}

export default NationalArea
