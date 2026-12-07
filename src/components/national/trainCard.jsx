import useNow from '../../hooks/useNow'

const ago = (iso, now) => {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  return seconds < 90 ? `${seconds} s ago` : `${Math.round(seconds / 60)} min ago`
}

const delayLabel = (minutes) => {
  if (minutes >= 2) return `${minutes} min late`
  if (minutes <= -2) return `${-minutes} min early`
  return 'On time'
}

// Details for the train tapped on the live map. `operators` is from /api/rail/operators.
const TrainCard = ({ train, operators, onClose }) => {
  const now = useNow(5000)
  const operator = operators?.[train.operatorCode]
  const route = train.origin && train.destination ? `${train.origin} to ${train.destination}` : null

  return (
    <aside className="vehicle-card card" aria-label={`Train ${train.headcode ?? ''}`}>
      <div className="vehicle-card__head">
        <span className="service-badge service-badge--lg" style={{ '--operator': train.colour, '--operator-ink': train.ink }}>
          {train.headcode ?? train.operatorCode ?? 'Train'}
        </span>
        <div className="vehicle-card__title">
          <strong>{route ?? 'Train'}</strong>
          <span className="vehicle-card__operator muted small">
            {operator?.logo && <img className="rail-operator__logo" src={operator.logo} alt="" />}
            {operator?.name ?? train.operatorCode ?? 'Operator not known yet'}
          </span>
        </div>
        <button type="button" className="button button--quiet vehicle-card__close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <dl className="vehicle-card__facts">
        <dt>Running</dt>
        <dd className={train.delayMinutes >= 5 ? 'late' : undefined}>{delayLabel(train.delayMinutes)}</dd>
        {train.at ? (
          <>
            <dt>At</dt>
            <dd>{train.at}</dd>
          </>
        ) : (
          train.next && (
            <>
              <dt>Next</dt>
              <dd>{train.next}</dd>
            </>
          )
        )}
        <dt>Last report</dt>
        <dd>{ago(train.reportedAt, now)}</dd>
      </dl>
      <p className="muted small">Position estimated between stations from the timetable and the latest report.</p>
    </aside>
  )
}

export default TrainCard
