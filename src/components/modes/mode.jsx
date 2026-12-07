import { Link } from 'react-router'
import useFetch from '../../hooks/useFetch'
import Loader from '../loader'
import BusFilter from './busFilter'
import { assetUrl } from '../../js/assets'
import { TFL_API, modeLabel } from '../../js/format'
import { lineStyle, modeStyle } from '../../js/lines'
import { tflPath } from '../../js/regions'

const Mode = ({ name }) => {
  const { data, loading, error } = useFetch(`${TFL_API}/Line/Mode/${name}`)
  const isBus = name === 'bus'

  return (
    <>
      <header className="page-head" style={modeStyle(name)}>
        <img className="page-head__logo" src={assetUrl(name)} alt="" />
        <div>
          <p className="eyebrow">Transport mode</p>
          <h1 className="page-head__title">{modeLabel(name)}</h1>
          {data && (
            <p className="muted">
              {data.length} {isBus ? 'routes' : data.length === 1 ? 'line' : 'lines'} on the network
            </p>
          )}
        </div>
      </header>

      {loading && <Loader label="Loading routes" />}
      {error && <p className="notice">Could not load routes: {error.message}</p>}

      {data && (isBus ? (
        <BusFilter data={data} name={name} />
      ) : (
        <div className="line-grid">
          {data.map((line) => (
            <Link className="line-tile" key={line.id} to={tflPath(name, line.id)} style={lineStyle(line.id, name)}>
              <span className="line-tile__name">{line.name}</span>
              <span className="line-tile__cta" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      ))}
    </>
  )
}

export default Mode
