import useFetch from '../../hooks/useFetch'
import { TFL_API } from '../../js/format'

const PlaceByType = ({ types }) => {
  const { data } = useFetch(`${TFL_API}/Place/Type/${types}`)

  return (
    <ul>
      {data?.map((place) => <li key={place.id}>{place.commonName}</li>)}
    </ul>
  )
}

export default PlaceByType
