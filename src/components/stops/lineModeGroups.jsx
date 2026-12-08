import LineIdentifier from './lineIdentifier'
import ModeBadge from '../modeBadge'
import { modeLabel } from '../../js/format'
import { modeStyle } from '../../js/lines'

const LineModeGroups = ({ lmg }) => (
  <div className="interchange">
    <h3 className="interchange__head">
      <ModeBadge className="interchange__icon" mode={lmg.modeName} style={modeStyle(lmg.modeName)} />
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
