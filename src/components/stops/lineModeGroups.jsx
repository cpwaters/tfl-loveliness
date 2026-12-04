import LineIdentifier from './lineIdentifier'
import { assetUrl } from '../../js/assets'
import { modeLabel } from '../../js/format'

const LineModeGroups = ({ lmg }) => (
  <div className="interchange">
    <h3 className="interchange__head">
      <img className="interchange__icon" src={assetUrl(lmg.modeName)} alt="" />
      {modeLabel(lmg.modeName)}
    </h3>
    <div className="chip-list">
      {lmg.lineIdentifier?.map((li) => (
        <LineIdentifier key={li} mode={lmg.modeName} li={li} />
      ))}
    </div>
  </div>
)

export default LineModeGroups
