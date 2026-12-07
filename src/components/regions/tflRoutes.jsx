import { Link, useParams } from 'react-router'
import Details from '../details'
import Mode from '../modes/mode'
import Stop from '../stops/stop'
import { modeLabel } from '../../js/format'
import { LONDON, regionPath, tflPath } from '../../js/regions'

// Breadcrumbs for Transport for London's pages, which sit under Greater London.
export const TflCrumbs = ({ mode, line }) => (
  <nav className="crumbs" aria-label="Breadcrumb">
    <Link to={regionPath(LONDON)}>{LONDON.name}</Link>
    <Link to={tflPath()}>TfL</Link>
    {mode && <Link to={tflPath(mode)}>{modeLabel(mode)}</Link>}
    {line && <Link to={tflPath(mode, line)}>{modeLabel(line)}</Link>}
  </nav>
)

export const TflMode = () => {
  const { mode } = useParams()
  return (
    <>
      <TflCrumbs />
      <Mode key={mode} name={mode} />
    </>
  )
}

export const TflLine = () => {
  const { mode } = useParams()
  return (
    <>
      <TflCrumbs mode={mode} />
      <Details mode={mode} />
    </>
  )
}

export const TflStop = () => {
  const { mode, id } = useParams()
  return (
    <>
      <TflCrumbs mode={mode} line={id} />
      <Stop />
    </>
  )
}
