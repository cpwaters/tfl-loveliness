import PlaceCats from './placeCategories'
import PlaceTypes from './placeTypes'
import StopTypes from './stopTypes'
import { TFL_API } from '../../js/format'

const Reference = () => (
  <>
    <header className="page-head">
      <div>
        <p className="eyebrow">Developer</p>
        <h1 className="page-head__title">API reference</h1>
        <p className="muted">Lookup values from <code>{TFL_API}/</code></p>
      </div>
    </header>
    <StopTypes />
    <PlaceTypes />
    <PlaceCats />
  </>
)

export default Reference
