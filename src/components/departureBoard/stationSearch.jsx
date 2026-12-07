import { useState } from 'react'
import useFetch from '../../hooks/useFetch'
import useDebouncedValue from '../../hooks/useDebouncedValue'
import useRailStations from '../../hooks/useRailStations'
import { TFL_API, modeLabel } from '../../js/format'
import { cleanStopName, colourVars, modeStyle } from '../../js/lines'
import { searchRailStations } from '../../js/railStations'

const TFL_MODES = 'tube,dlr,overground,elizabeth-line,tram'
const MIN_LENGTH = 2
const BUS_MIN_LENGTH = 3
const MAX_LINES = 6
const NATIONAL_RAIL = colourVars('#D52B1E')

// London stops (ATCO codes starting 490) open TfL's board, which has live predictions.
const busTarget = (stop) => (stop.id.startsWith('490') ? { stop: stop.id } : { bus: stop.id })

// About 100 m: enough to find nearby stops, and requests from the same area share a cache entry.
const roundCoord = (n) => Math.round(n * 1000) / 1000

const BusResult = ({ stop, onSelect }) => (
  <li>
    <button type="button" className="search__result" onClick={() => onSelect(busTarget(stop))}>
      <span>
        <span className="search__name">{stop.name}</span>
        {stop.indicator && <span className="muted"> · {stop.indicator}</span>}
        <span className="search__place">
          {[stop.locality, stop.distance !== undefined && `${stop.distance} m away`].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="search__modes">
        {stop.lines.slice(0, MAX_LINES).map((line) => (
          <span key={line} className="pill pill--plain">{line}</span>
        ))}
        {stop.lines.length > MAX_LINES && <span className="muted">+{stop.lines.length - MAX_LINES}</span>}
      </span>
    </button>
  </li>
)

// Asks for the device's position once, when the button is pressed.
const useNearby = () => {
  const [state, setState] = useState({ status: 'idle', coords: null })

  const locate = () => {
    if (!navigator.geolocation) {
      setState({ status: 'unsupported', coords: null })
      return
    }
    setState({ status: 'locating', coords: null })
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setState({ status: 'ready', coords: [roundCoord(coords.latitude), roundCoord(coords.longitude)] }),
      () => setState({ status: 'denied', coords: null }),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    )
  }

  return { ...state, locate, clear: () => setState({ status: 'idle', coords: null }) }
}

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

  const busUrl = term.length >= BUS_MIN_LENGTH ? `/api/bus/stops?q=${encodeURIComponent(term)}` : null
  const { data: busData, loading: busLoading } = useFetch(busUrl)
  const busMatches = active && query.trim().length >= BUS_MIN_LENGTH ? busData?.stops ?? [] : []

  const nearby = useNearby()
  const nearbyUrl = nearby.coords ? `/api/bus/stops?lat=${nearby.coords[0]}&lon=${nearby.coords[1]}` : null
  const { data: nearbyData, loading: nearbyLoading, error: nearbyError } = useFetch(nearbyUrl)

  const select = (params) => {
    onSelect(params)
    setQuery('')
    nearby.clear()
  }

  const searching = active && (loading || busLoading || !stations)
  const nothing = active && !searching && tflMatches.length === 0 && railMatches.length === 0 && busMatches.length === 0

  return (
    <div className="search card">
      <div className="search__top">
        <label className="search__label" htmlFor="station-search">Find a station or stop</label>
        <button type="button" className="button button--quiet" onClick={nearby.locate} disabled={nearby.status === 'locating'}>
          Bus stops near me
        </button>
      </div>
      <input
        id="station-search"
        className="search__input"
        type="search"
        placeholder="e.g. Manchester Piccadilly, EDB, Oxford Circus, Piccadilly Gardens"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div aria-live="polite">
        {searching && <p className="muted">Searching…</p>}
        {nothing && <p className="muted">No stations or stops found.</p>}
        {(nearby.status === 'locating' || nearbyLoading) && <p className="muted">Finding stops near you…</p>}
        {nearby.status === 'denied' && <p className="muted">Location is turned off for this site, so nearby stops can't be shown.</p>}
        {nearby.status === 'unsupported' && <p className="muted">This browser can't share your location.</p>}
        {nearbyError && <p className="muted">Nearby stops are unavailable right now.</p>}
        {nearbyData && nearbyData.stops.length === 0 && <p className="muted">No bus stops within 1 km.</p>}
      </div>

      {nearbyData?.stops.length > 0 && (
        <ResultGroup title="Bus stops near you">
          {nearbyData.stops.map((stop) => (
            <BusResult key={stop.id} stop={stop} onSelect={select} />
          ))}
        </ResultGroup>
      )}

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

      {busMatches.length > 0 && (
        <ResultGroup title="Bus, tram and coach stops">
          {busMatches.map((stop) => (
            <BusResult key={stop.id} stop={stop} onSelect={select} />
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
