import { Link } from 'react-router'
import { unhyphen } from '../../js/format'
import { lineStyle } from '../../js/lines'

const LineIdentifier = ({ li, mode }) => (
  <Link className="line-chip" to={`/${mode}/${li}`} style={lineStyle(li, mode)}>{unhyphen(li)}</Link>
)

export default LineIdentifier
