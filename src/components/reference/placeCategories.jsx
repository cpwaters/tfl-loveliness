import useFetch from '../../hooks/useFetch'
import Loader from '../loader'
import { TFL_API } from '../../js/format'

const PlaceCats = () => {
  const { data, loading } = useFetch(`${TFL_API}/Place/Meta/Categories`)

  return (
    <section className="card section">
      <div className="section__head">
        <h2 className="section__title">Place categories</h2>
        <code>/Place/Meta/Categories</code>
      </div>
      {loading && <Loader />}
      <div className="ref-grid">
        {data?.map(({ category, availableKeys }) => (
          <div className="ref-group" key={category}>
            <h3>{category}</h3>
            <div className="chip-list">
              {availableKeys?.map((key) => <span className="chip chip--static" key={key}>{key}</span>)}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export default PlaceCats
