import useFetch from '../../hooks/useFetch'
import { TFL_API } from '../../js/format'

// Collects the stop ids served between two stations on a line (WIP for the departure board).
const ArrivalTime = ({ lineId = 'northern', fromStopCode = '940GZZLUMDN', toStopCode = '940GZZLUEGW' }) => {
  const { data, loading } = useFetch(`${TFL_API}/Line/${lineId}/Timetable/${fromStopCode}/to/${toStopCode}`)

  if (loading) return <div className="loader" />

  const destinations = data?.timetable?.routes.flatMap((route) =>
    route.stationIntervals.flatMap((interval) => interval.intervals.map(({ stopId }) => stopId)),
  ) ?? []

  return <p>Calling at: {[...new Set(destinations)].join(', ')}</p>
}

export default ArrivalTime
