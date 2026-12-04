import useFetch from '../../hooks/useFetch'
import { TFL_API } from '../../js/format'

// NOTE: /StopPoint/{id}/Borough currently returns 404 for most stops.
const Places = ({ stopCode }) => {
  const { data } = useFetch(`${TFL_API}/StopPoint/${stopCode}/Borough`)

  return (
    <ul>
      {Array.isArray(data) && data.map((place) => <li key={place}>{place}</li>)}
    </ul>
  )
}

export default Places
