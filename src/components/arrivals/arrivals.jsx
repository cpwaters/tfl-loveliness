import useFetch from '../../hooks/useFetch'
import { TFL_API } from '../../js/format'

const Arrivals = ({ stopCode }) => {
  const { data, loading } = useFetch(`${TFL_API}/StopPoint/${stopCode}/Arrivals`)

  if (loading) return <div className="loader" />

  return data
    ?.toSorted((a, b) => a.timeToStation - b.timeToStation)
    .map((arrival) => (
      <p key={arrival.id}>
        Next arrival on {arrival.platformName} is in {Math.floor(arrival.timeToStation / 60)} min,{' '}
        {arrival.direction} towards {arrival.towards} ending at {arrival.destinationName}.
        This is a {arrival.lineName} {arrival.modeName} service.
      </p>
    ))
}

export default Arrivals
