import { Link } from 'react-router'
import useFetch from '../../hooks/useFetch'
import useNow from '../../hooks/useNow'
import LineBadge from './lineBadge'
import OperatorBadge from './operatorBadge'
import { placeName } from './places'
import { servicePath } from '../../js/regions'

const ago = (iso, now) => {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  return seconds < 60 ? `${seconds} s ago` : `${Math.floor(seconds / 60)} min ago`
}

const delayLabel = (minutes) => {
  if (minutes == null) return null
  if (minutes >= 2) return `${minutes} min late`
  if (minutes <= -2) return `${-minutes} min early`
  return 'On time'
}

// Details for the vehicle tapped on a map: where it's going and how it's running.
const VehicleCard = ({ vehicle, onClose, showServiceLink = true }) => {
  const url = vehicle.tripId
    ? `/api/bus/trips/${encodeURIComponent(vehicle.tripId)}?${new URLSearchParams({
        date: vehicle.date,
        lat: vehicle.lat,
        lon: vehicle.lon,
        at: vehicle.reportedAt,
      })}`
    : null
  const { data: trip, loading } = useFetch(url)
  const now = useNow(5000)
  const delay = delayLabel(trip?.delayMinutes)

  return (
    <aside className="vehicle-card card" aria-label={`Service ${vehicle.line}`}>
      <div className="vehicle-card__head">
        <LineBadge line={vehicle.line} operator={vehicle.operator} size="lg" />
        <div className="vehicle-card__title">
          <strong>{trip?.destination ? `to ${placeName(trip.destination)}` : loading ? '…' : `Service ${vehicle.line}`}</strong>
          <span className="vehicle-card__operator muted small">
            <OperatorBadge name={vehicle.operator} size="sm" />
            {vehicle.operator}
          </span>
        </div>
        <button type="button" className="button button--quiet vehicle-card__close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <dl className="vehicle-card__facts">
        {delay && (
          <>
            <dt>Running</dt>
            <dd className={trip.delayMinutes >= 5 ? 'late' : undefined}>{delay}</dd>
          </>
        )}
        <dt>Position</dt>
        <dd>{ago(vehicle.reportedAt, now)}</dd>
        {vehicle.vehicle && (
          <>
            <dt>Vehicle</dt>
            <dd>{vehicle.vehicle}</dd>
          </>
        )}
      </dl>
      {showServiceLink && (
        <Link className="button" to={servicePath(vehicle.routeId)}>
          Route and stops
        </Link>
      )}
    </aside>
  )
}

export default VehicleCard
