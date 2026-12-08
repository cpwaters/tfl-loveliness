import { useParams } from 'react-router'
import useFetch from '../hooks/useFetch'
import Loader from './loader'
import LineDiagram from './line/lineDiagram'
import ModeBadge from './modeBadge'
import { TFL_API, modeLabel } from '../js/format'
import { lineStyle } from '../js/lines'

const Details = ({ mode }) => {
  const { id: lineId } = useParams()
  const { data, loading, error } = useFetch(`${TFL_API}/Line/${lineId}`)

  if (loading) return <Loader label="Loading line" />
  if (error || !data?.length) return <p className="notice">Could not load line “{lineId}”.</p>

  const [line] = data
  const isBus = mode === 'bus'

  return (
    <>
      <header className="page-head page-head--line" style={lineStyle(line.id, mode)}>
        {isBus ? (
          <span className="bus-blind bus-blind--lg" aria-hidden="true">{line.name}</span>
        ) : (
          <ModeBadge className="page-head__logo" mode={mode} />
        )}
        <div>
          <p className="eyebrow">{modeLabel(mode)}</p>
          <h1 className="page-head__title">{isBus ? `Route ${line.name}` : line.name}</h1>
        </div>
      </header>
      <LineDiagram key={lineId} mode={mode} lineId={lineId} />
    </>
  )
}

export default Details
