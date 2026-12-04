import { Link } from 'react-router'
import LineStatus from '../status/lineStatus'
import { assetUrl } from '../../js/assets'
import { modeLabel } from '../../js/format'
import { modeStyle } from '../../js/lines'

const Modes = ({ modes }) => (
  <>
    <section className="hero">
      <p className="eyebrow">Live from TfL open data</p>
      <h1 className="hero__title">Explore London’s transport network</h1>
      <p className="hero__lede">
        Browse every line, route and stop across the Tube, buses, rail, river and more.
      </p>
    </section>

    <LineStatus />

    <section className="section">
      <h2 className="section__title">Browse by mode</h2>
      <div className="mode-grid">
        {modes.map(({ modeName }) => (
          <Link className="mode-card" key={modeName} to={`/${modeName}`} style={modeStyle(modeName)}>
            <img className="mode-card__icon" src={assetUrl(modeName)} alt="" />
            <span className="mode-card__name">{modeLabel(modeName)}</span>
            <span className="mode-card__cta" aria-hidden="true">→</span>
          </Link>
        ))}
      </div>
    </section>
  </>
)

export default Modes
