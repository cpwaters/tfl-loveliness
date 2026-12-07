import { lazy, Suspense, useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import BoardsHeader from '../departureBoard/boardsHeader'
import DataCredit from '../regions/dataCredit'
import Loader from '../loader'
import useFetch from '../../hooks/useFetch'
import { trainColours } from '../../js/operators'
import TrainCard from './trainCard'
import VehicleCard from './vehicleCard'

const TransitMap = lazy(() => import('./transitMap'))

const REFRESH_MS = 15_000
// Matches each API's limit on how much of the map one request may cover.
const LAYERS = {
  buses: { label: 'Buses', minZoom: 12, maxBox: { lat: 0.5, lon: 0.8 } },
  trains: { label: 'Trains', minZoom: 8, maxBox: { lat: 3, lon: 5 } },
}

const DEFAULT_VIEW = { center: [53.4808, -2.2426], zoom: 14 } // Manchester city centre

const fromParams = (params) => {
  const lat = Number(params.get('lat'))
  const lon = Number(params.get('lon'))
  const zoom = Number(params.get('z'))
  if (!params.has('lat') || !Number.isFinite(lat) || !Number.isFinite(lon)) return DEFAULT_VIEW
  return { center: [lat, lon], zoom: Number.isFinite(zoom) && zoom >= 6 && zoom <= 18 ? zoom : 15 }
}

const fits = (view, { minZoom, maxBox }) => {
  if (!view || view.zoom < minZoom) return false
  const [w, s, e, n] = view.bbox.split(',').map(Number)
  return n - s <= maxBox.lat && e - w <= maxBox.lon
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// Buses moving around the map, from BODS's live positions.
const LiveMap = () => {
  const [params] = useSearchParams()
  const [initial] = useState(() => fromParams(params))
  const [view, setView] = useState(null)
  const [map, setMap] = useState(null)
  const [selected, setSelected] = useState(null)
  const [locating, setLocating] = useState(false)
  const [layers, setLayers] = useState({ buses: true, trains: true })

  const showBuses = layers.buses && fits(view, LAYERS.buses)
  const showTrains = layers.trains && fits(view, LAYERS.trains)
  const buses = useFetch(showBuses ? `/api/bus/vehicles?bbox=${view.bbox}` : null, { refreshMs: REFRESH_MS, keepPrevious: true })
  const trains = useFetch(showTrains ? `/api/rail/trains?bbox=${view.bbox}` : null, { refreshMs: REFRESH_MS, keepPrevious: true })
  const { data: operatorData } = useFetch(layers.trains ? '/api/rail/operators' : null)

  const busList = showBuses ? (buses.data?.vehicles ?? []) : []
  const trainList = (showTrains ? (trains.data?.trains ?? []) : []).map((train) => ({
    ...train,
    ...trainColours(train.operatorCode),
    id: `train:${train.id}`,
    kind: 'train',
    line: train.headcode ?? train.operatorCode ?? '🚆',
    title: [train.headcode, train.origin && train.destination && `${train.origin} to ${train.destination}`].filter(Boolean).join(' · ') || 'Train',
  }))
  const vehicles = [...busList, ...trainList]
  // The tapped vehicle, kept up to date as positions refresh.
  const current = selected && (vehicles.find((v) => v.id === selected.id) ?? selected)

  const onView = useCallback((next) => setView(next), [])

  const locate = () => {
    if (!navigator.geolocation || !map) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        map.flyTo([coords.latitude, coords.longitude], 15)
      },
      () => setLocating(false),
      { maximumAge: 60_000, timeout: 10_000 },
    )
  }

  return (
    <>
      <BoardsHeader
        eyebrow="Great Britain"
        title="Live map"
        subtitle="Where buses and trains are right now. Buses are GPS positions from the Bus Open Data Service; trains are placed between stations from National Rail's live running reports. Tap one to see where it's going and how late it is."
      />
      <div className="live-map">
        <div className="live-map__bar">
          <button type="button" className="button button--quiet" onClick={locate} disabled={locating || !navigator.geolocation}>
            {locating ? 'Finding you…' : 'Buses near me'}
          </button>
          <div className="chip-list" role="group" aria-label="Show on the map">
            {Object.entries(LAYERS).map(([key, { label }]) => (
              <button
                key={key}
                type="button"
                className="chip"
                aria-pressed={layers[key]}
                onClick={() => setLayers((current) => ({ ...current, [key]: !current[key] }))}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="muted small" role="status">
            {!view
              ? 'Loading map…'
              : [
                  layers.buses &&
                    (!showBuses
                      ? 'zoom in for buses'
                      : buses.error
                        ? 'bus positions unavailable'
                        : buses.data && `${busList.length} ${busList.length === 1 ? 'bus' : 'buses'}`),
                  layers.trains &&
                    (!showTrains
                      ? 'zoom in for trains'
                      : trains.error || trains.data?.live === 'stale'
                        ? 'train positions unavailable'
                        : trains.data && plural(trainList.length, 'train')),
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Choose buses or trains'}
          </span>
        </div>
        <div className="live-map__frame">
          <Suspense fallback={<Loader label="Loading map" />}>
            <TransitMap
              center={initial.center}
              zoom={initial.zoom}
              vehicles={vehicles}
              selectedId={current?.id}
              onSelectVehicle={setSelected}
              onView={onView}
              onMap={setMap}
              fit={false}
            />
          </Suspense>
          {current?.kind === 'train' && (
            <TrainCard key={current.id} train={current} operators={operatorData?.operators} onClose={() => setSelected(null)} />
          )}
          {current && current.kind !== 'train' && (
            <VehicleCard key={current.id} vehicle={current} onClose={() => setSelected(null)} />
          )}
        </div>
      </div>
      <p className="muted small">
        Bus positions cover buses in England, Wales and Scotland whose operators publish them (most do in England).
        Train positions are estimated between stations from National Rail’s Darwin running reports, so they follow straight
        lines rather than the track. Trams, coaches and the Tube don’t publish positions, so they aren’t shown.
      </p>
      <DataCredit />
    </>
  )
}

export default LiveMap
