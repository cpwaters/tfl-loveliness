import useFetch from '../../hooks/useFetch'
import Loader from '../loader'
import { TFL_API } from '../../js/format'

const PlaceTypes = () => {
  const { data, loading } = useFetch(`${TFL_API}/Place/Meta/PlaceTypes`)

  return (
    <section className="card section">
      <div className="section__head">
        <h2 className="section__title">Place types</h2>
        <code>/Place/Meta/PlaceTypes</code>
      </div>
      {loading && <Loader />}
      <div className="chip-list">
        {data?.map((type) => <span className="chip chip--static" key={type}>{type}</span>)}
      </div>
    </section>
  )
}

export default PlaceTypes
