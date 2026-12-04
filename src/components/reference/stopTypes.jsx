import useFetch from '../../hooks/useFetch'
import Loader from '../loader'
import { TFL_API } from '../../js/format'

const StopTypes = () => {
  const { data, loading } = useFetch(`${TFL_API}/StopPoint/Meta/StopTypes`)

  return (
    <section className="card section">
      <div className="section__head">
        <h2 className="section__title">Stop point types</h2>
        <code>/StopPoint/Meta/StopTypes</code>
      </div>
      {loading && <Loader />}
      <div className="chip-list">
        {data?.map((type) => <span className="chip chip--static" key={type}>{type}</span>)}
      </div>
    </section>
  )
}

export default StopTypes
