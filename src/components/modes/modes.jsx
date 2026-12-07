import { Link } from 'react-router'
import LineStatus from '../status/lineStatus'
import { assetUrl } from '../../js/assets'
import { modeLabel } from '../../js/format'
import { modeStyle } from '../../js/lines'
import { LONDON, regionPath, tflPath } from '../../js/regions'

// Transport for London, within Greater London: line status and every mode.
const Modes = ({ modes, error }) => (
  <>
    <nav className="crumbs" aria-label="Breadcrumb">
      <Link to={regionPath(LONDON)}>{LONDON.name}</Link>
    </nav>

    <section className="hero hero--tfl">
      <p className="eyebrow">Greater London · Live from TfL open data</p>
      <h1 className="hero__title">Transport for London</h1>
      <p className="hero__lede">Browse every line, route and stop across the Tube, buses, rail, river and more.</p>
    </section>

    <LineStatus />

    <section className="section">
      <div className="section__head">
        <h2 className="section__title">Browse by mode</h2>
        <Link className="button button--quiet" to={tflPath('reference')}>
          API reference
        </Link>
      </div>
      {error && <p className="notice">Could not load transport modes: {error.message}</p>}
      <div className="mode-grid">
        {modes.map(({ modeName }) => (
          <Link className="mode-card" key={modeName} to={tflPath(modeName)} style={modeStyle(modeName)}>
            <img className="mode-card__icon" src={assetUrl(modeName)} alt="" />
            <span className="mode-card__name">{modeLabel(modeName)}</span>
            <span className="mode-card__cta" aria-hidden="true">
              →
            </span>
          </Link>
        ))}
      </div>
    </section>
  </>
)

export default Modes
