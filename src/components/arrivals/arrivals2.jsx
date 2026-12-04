import useFetch from '../../hooks/useFetch'
import { TFL_API } from '../../js/format'

const Arrivals = ({ mode, lineId, stopCode }) => {
  const { data, loading } = useFetch(`${TFL_API}/Line/${lineId}/Arrivals/${stopCode}`)

  if (loading) return <div className="loader" />

  return data?.map((arrival) => (
    <p key={arrival.id}>
      Next arrival {mode === 'bus' ? 'at stand' : 'on'} {arrival.platformName} is in{' '}
      {Math.floor(arrival.timeToStation / 60)} min, {arrival.direction} towards {arrival.towards}{' '}
      ending at {arrival.destinationName}. This is a {arrival.lineName} {arrival.modeName} service.
    </p>
  ))
}

export default Arrivals
