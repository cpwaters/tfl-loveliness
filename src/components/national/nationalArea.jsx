import { useState } from 'react'
import { Link, NavLink, useParams } from 'react-router'
import Loader from '../loader'
import useFetch from '../../hooks/useFetch'
import usePlaces from '../../hooks/usePlaces'
import { areaPath, regionPath, servicePath } from '../../js/regions'
import DataCredit from '../regions/dataCredit'
import LineBadge from './lineBadge'
import OperatorBadge from './operatorBadge'
import { MODES, serviceEnds, tripsLabel } from './places'

const matches = (service, words) => {
  const text = `${service.line} ${service.from} ${service.to}`.toLowerCase()
  return words.every((word) => text.includes(word))
}

// One area's bus or tram services, grouped by operator.
const NationalArea = ({ region, mode }) => {
  const { area } = useParams()
  const [query, setQuery] = useState('')
  const known = MODES[mode]
  const { data, loading, error } = useFetch(`/api/bus/services?mode=${mode}&area=${encodeURIComponent(area)}`)
  const { areasOf } = usePlaces()
  const hasTrams = mode === 'tram' || Boolean(areasOf(region.code).find((a) => a.code === area)?.tram)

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
        <Link to="/">Great Britain</Link>
        <Link to={regionPath(region)}>{region.name}</Link>
      </nav>
      {loading && <Loader label="Loading services" />}
      {error && <p className="notice">Could not load this area: {error.message}</p>}
      {data && (
        <>
          <header className="page-head" style={{ '--line': region.colour }}>
            <div>
              <p className="eyebrow">{region.name}</p>
              <h1 className="page-head__title">{data.area.name}</h1>
              <p className="muted">
                {data.operators.reduce((n, o) => n + o.services.length, 0)} {known.label.toLowerCase()} services from{' '}
                {data.operators.length} operator{data.operators.length === 1 ? '' : 's'}
              </p>
            </div>
          </header>

          {hasTrams && (
            <nav className="national-tabs" aria-label="Mode">
              {Object.entries(MODES).map(([key, { label }]) => (
                <NavLink key={key} to={areaPath(region, area, key)} end>
                  {label}
                </NavLink>
              ))}
            </nav>
          )}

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
                <OperatorBadge name={operator.name} />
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
                    <Link className="service-row" to={servicePath(service.id)}>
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
      <DataCredit />
    </>
  )
}

export default NationalArea
