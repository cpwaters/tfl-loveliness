import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import { operatorBrand } from '../../js/operators'
import { placeName } from './places'

// A Leaflet map of services: optional route line and stops, and live vehicles as markers that
// show the service number and which way the vehicle is heading. Loaded on demand (Leaflet is
// big), so import it with React.lazy.

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const vehicleIcon = (vehicle, selected) => {
  const brand = vehicle.colour ? { colour: vehicle.colour, ink: vehicle.ink ?? '#fff' } : operatorBrand(vehicle.operator)
  const kind = vehicle.kind === 'train' ? ' vehicle--train' : ''
  const heading =
    vehicle.bearing == null ? '' : `<span class="vehicle__heading" style="transform: rotate(${vehicle.bearing}deg)"></span>`
  return L.divIcon({
    className: 'vehicle-icon',
    iconSize: null,
    html: `<span class="vehicle${kind}${selected ? ' vehicle--selected' : ''}" style="--operator:${brand.colour};--operator-ink:${brand.ink}">${heading}<span class="vehicle__line">${escapeHtml(vehicle.line)}</span></span>`,
  })
}

const boxOf = (map) => {
  const b = map.getBounds()
  const r = (n) => n.toFixed(3)
  return { bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(r).join(','), zoom: map.getZoom() }
}

// Reports the visible box after each pan or zoom, and once at the start.
const ViewWatcher = ({ onView }) => {
  const map = useMapEvents({ moveend: () => onView?.(boxOf(map)) })
  useEffect(() => {
    onView?.(boxOf(map))
  }, [map, onView])
  return null
}

const FitTo = ({ points }) => {
  const map = useMap()
  const key = points.map((p) => p.join(',')).join(';')
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [24, 24] })
    else if (points.length === 1) map.setView(points[0], 15)
    // Only when the points themselves change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key])
  return null
}

// Hands the Leaflet map to the page, and keeps its size right: Leaflet measures its box once,
// which can be before the lazily loaded styles apply or the layout settles.
const MapHandle = ({ onMap }) => {
  const map = useMap()
  useEffect(() => {
    onMap?.(map)
  }, [map, onMap])
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}

const TransitMap = ({
  center = [53.4808, -2.2426],
  zoom = 13,
  stops = [],
  colour = 'var(--brand)',
  vehicles = [],
  selectedId = null,
  onSelectVehicle,
  onSelectStop,
  onView,
  onMap,
  fit = true,
  // Off where the map sits in a scrolling page, so the wheel scrolls the page.
  wheelZoom = true,
  className = '',
}) => {
  const path = useMemo(() => stops.map((s) => [s.lat, s.lon]), [stops])

  return (
    <MapContainer className={`transit-map ${className}`} center={center} zoom={zoom} minZoom={6} maxZoom={18} scrollWheelZoom={wheelZoom}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      {fit && path.length > 0 && <FitTo points={path} />}
      <ViewWatcher onView={onView} />
      <MapHandle onMap={onMap} />
      {path.length > 1 && <Polyline positions={path} pathOptions={{ color: colour, weight: 5, opacity: 0.75 }} />}
      {stops.map((stop) => (
        <CircleMarker
          key={stop.id}
          center={[stop.lat, stop.lon]}
          radius={5}
          pathOptions={{ color: colour, weight: 2, fillColor: '#fff', fillOpacity: 1 }}
          eventHandlers={onSelectStop ? { click: () => onSelectStop(stop) } : undefined}
        >
          <Tooltip direction="top" offset={[0, -4]}>
            {placeName(stop.name)}
            {stop.indicator ? ` (${stop.indicator})` : ''}
          </Tooltip>
        </CircleMarker>
      ))}
      {vehicles.map((vehicle) => (
        <Marker
          key={vehicle.id}
          position={[vehicle.lat, vehicle.lon]}
          icon={vehicleIcon(vehicle, vehicle.id === selectedId)}
          zIndexOffset={vehicle.id === selectedId ? 1000 : 0}
          title={vehicle.title ?? `${vehicle.line} · ${vehicle.operator}`}
          keyboard
          eventHandlers={{ click: () => onSelectVehicle?.(vehicle) }}
        />
      ))}
    </MapContainer>
  )
}

export default TransitMap
