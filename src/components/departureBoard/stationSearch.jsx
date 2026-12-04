import { useState } from 'react'
import useFetch from '../../hooks/useFetch'
import useDebouncedValue from '../../hooks/useDebouncedValue'
import useRailStations from '../../hooks/useRailStations'
import { TFL_API, modeLabel } from '../../js/format'
import { cleanStopName, colourVars, modeStyle } from '../../js/lines'
import { searchRailStations } from '../../js/railStations'

const TFL_MODES = 'tube,dlr,overground,elizabeth-line,tram'
const MIN_LENGTH = 2
const NATIONAL_RAIL = colourVars('#D52B1E')

const ResultGroup = ({ title, children }) => (
  <div className="search__group">
    <h3 className="search__group-title">{title}</h3>
    <ul className="search__results">{children}</ul>
  </div>
)

const StationSearch = ({ onSelect }) => {
  const [query, setQuery] = useState('')
  const term = useDebouncedValue(query.trim(), 300)
  const active = query.trim().length >= MIN_LENGTH

  const tflUrl =
    term.length >= MIN_LENGTH
      ? `${TFL_API}/StopPoint/Search/${encodeURIComponent(term)}?modes=${TFL_MODES}&includeHubs=false&maxResults=6`
      : null
  const { data, loading } = useFetch(tflUrl)
  const tflMatches = active ? data?.matches ?? [] : []

  const stations = useRailStations(active)
  const railMatches = active && stations ? searchRailStations(stations, query) : []

  const select = (params) => {
    onSelect(params)
    setQuery('')
  }

  const searching = active && (loading || !stations)
  const nothing = active && !searching && tflMatches.length === 0 && railMatches.length === 0

  return (
    <div className="search card">
      <label className="search__label" htmlFor="station-search">Find a station or stop</label>
      <input
        id="station-search"
        className="search__input"
        type="search"
        placeholder="e.g. Manchester Piccadilly, EDB, Oxford Circus"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div aria-live="polite">
        {searching && <p className="muted">Searching…</p>}
        {nothing && <p className="muted">No stations found.</p>}
      </div>

      {railMatches.length > 0 && (
        <ResultGroup title="National Rail">
          {railMatches.map((station) => (
            <li key={station.crs}>
              <button type="button" className="search__result" onClick={() => select({ crs: station.crs })}>
                <span className="search__name">{station.name}</span>
                <span className="search__modes">
                  <span className="pill" style={NATIONAL_RAIL}>National Rail</span>
                  <span className="pill pill--plain">{station.crs}</span>
                </span>
              </button>
            </li>
          ))}
        </ResultGroup>
      )}

      {tflMatches.length > 0 && (
        <ResultGroup title="London (TfL)">
          {tflMatches.map((match) => (
            <li key={match.id}>
              <button type="button" className="search__result" onClick={() => select({ stop: match.id })}>
                <span className="search__name">{cleanStopName(match.name)}</span>
                <span className="search__modes">
                  {match.modes.map((mode) => (
                    <span key={mode} className="pill" style={modeStyle(mode)}>{modeLabel(mode)}</span>
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ResultGroup>
      )}

      <p className="attribution">
        Station list from{' '}
        <a href="https://github.com/davwheat/uk-railway-stations" target="_blank" rel="noreferrer">uk-railway-stations</a>,
        available under the{' '}
        <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL</a>.
      </p>
    </div>
  )
}

export default StationSearch
