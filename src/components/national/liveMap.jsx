import { lazy, Suspense, useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import BoardsHeader from '../departureBoard/boardsHeader'
import Loader from '../loader'
import useFetch from '../../hooks/useFetch'
import VehicleCard from './vehicleCard'

const TransitMap = lazy(() => import('./transitMap'))

const MIN_ZOOM = 12
const REFRESH_MS = 15_000
// Matches the API's limit on how much of the map one request may cover.
const MAX_BOX = { lat: 0.5, lon: 0.8 }

const DEFAULT_VIEW = { center: [53.4808, -2.2426], zoom: 14 } // Manchester city centre

const fromParams = (params) => {
  const lat = Number(params.get('lat'))
  const lon = Number(params.get('lon'))
  const zoom = Number(params.get('z'))
  if (!params.has('lat') || !Number.isFinite(lat) || !Number.isFinite(lon)) return DEFAULT_VIEW
  return { center: [lat, lon], zoom: Number.isFinite(zoom) && zoom >= 6 && zoom <= 18 ? zoom : 15 }
}

const boxTooBig = (bbox) => {
  const [w, s, e, n] = bbox.split(',').map(Number)
  return n - s > MAX_BOX.lat || e - w > MAX_BOX.lon
}

// Buses moving around the map, from BODS's live positions.
const LiveMap = () => {
  const [params] = useSearchParams()
  const [initial] = useState(() => fromParams(params))
  const [view, setView] = useState(null)
  const [map, setMap] = useState(null)
  const [selected, setSelected] = useState(null)
  const [locating, setLocating] = useState(false)

  const canShow = view && view.zoom >= MIN_ZOOM && !boxTooBig(view.bbox)
  const { data, error, updatedAt } = useFetch(canShow ? `/api/bus/vehicles?bbox=${view.bbox}` : null, {
    refreshMs: REFRESH_MS,
    keepPrevious: true,
  })
  const vehicles = canShow ? (data?.vehicles ?? []) : []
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
        eyebrow="National services"
        title="Live bus map"
        subtitle="Where buses are right now, from the GPS positions operators send to the Bus Open Data Service. Positions update every few seconds; tap a bus to see where it's going and how late it is."
      />
      <div className="live-map">
        <div className="live-map__bar">
          <button type="button" className="button button--quiet" onClick={locate} disabled={locating || !navigator.geolocation}>
            {locating ? 'Finding you…' : 'Buses near me'}
          </button>
          <span className="muted small" role="status">
            {!view
              ? 'Loading map…'
              : view.zoom < MIN_ZOOM || boxTooBig(view.bbox)
                ? 'Zoom in to see buses'
                : error
                  ? 'Live positions are unavailable right now'
                  : data
                    ? `${vehicles.length} vehicle${vehicles.length === 1 ? '' : 's'} · updated ${updatedAt?.toLocaleTimeString('en-GB')}`
                    : 'Finding buses…'}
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
          {current && <VehicleCard key={current.id} vehicle={current} onClose={() => setSelected(null)} />}
        </div>
      </div>
      <p className="muted small">
        Live positions cover buses in England, Wales and Scotland whose operators publish them (most do in England). Trams,
        coaches, trains and the Tube don’t publish positions, so they aren’t shown.
      </p>
    </>
  )
}

export default LiveMap
