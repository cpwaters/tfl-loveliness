import { useRef } from 'react'
import useBoardFullscreen from '../../hooks/useBoardFullscreen'
import useFetch from '../../hooks/useFetch'
import Loader from '../loader'
import BoardCredit from './boardCredit'
import BoardsHeader from './boardsHeader'
import PlatformBoard from './platformBoard'
import { TFL_API } from '../../js/format'
import { REFRESH_MS, formatTime, groupByPlatform } from '../../js/departures'
import { cleanStopName } from '../../js/lines'

// Live departures for a TfL stop point (tube, DLR, Overground, Elizabeth line, tram, bus).
const TflDepartures = ({ stopId, now, controls }) => {
  const { data: stop } = useFetch(`${TFL_API}/StopPoint/${stopId}`)
  const { data: arrivals, loading, error, updatedAt } = useFetch(`${TFL_API}/StopPoint/${stopId}/Arrivals`, {
    refreshMs: REFRESH_MS,
  })
  const platforms = groupByPlatform(arrivals ?? [], stopId, now)
  const boardsRef = useRef(null)
  const fullscreen = useBoardFullscreen(
    platforms.map(([platform]) => platform),
    { containerRef: boardsRef },
  )
  const stationName = stop ? cleanStopName(stop.commonName) : undefined

  return (
    <>
      <BoardsHeader
        title={stationName ?? 'Departures'}
        subtitle={updatedAt && `Updated ${formatTime(updatedAt, { seconds: true })} · refreshes every ${REFRESH_MS / 1000} seconds`}
      />
      {controls}
      {loading && <Loader label="Loading departures" />}
      {error && <p className="notice">Could not load departures{arrivals ? ' – showing the last update' : ''}.</p>}
      {arrivals && platforms.length === 0 && <p className="notice notice--info">No departures are currently predicted here.</p>}
      <div className="boards" ref={boardsRef}>
        {platforms.map(([platform, departures]) => (
          <PlatformBoard
            key={platform}
            stopId={stopId}
            station={stationName}
            platform={platform}
            departures={departures}
            now={now}
            favourite={{ kind: 'tfl', id: stopId, board: platform, name: stationName ?? stopId, label: platform }}
            fullscreen={fullscreen}
          />
        ))}
      </div>
      {platforms.length > 0 && (
        <p className="attribution">
          <BoardCredit kind="tfl" />.
        </p>
      )}
    </>
  )
}

export default TflDepartures
