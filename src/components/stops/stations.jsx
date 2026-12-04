import { useState } from 'react'
import useFetch from '../../hooks/useFetch'
import { TFL_API } from '../../js/format'

const DIRECTIONS = ['inbound', 'outbound', 'all']

const Stations = ({ lineId }) => {
  const [direction, setDirection] = useState('all')
  const { data } = useFetch(`${TFL_API}/Line/${lineId}/Route/Sequence/${direction}`)
  const stations = data?.stations ?? []

  return (
    <div>
      <div className="direction_filter">
        <p>Stations Served: {stations.length} (direction: {direction})</p>
        {DIRECTIONS.map((d) => (
          <button type="button" key={d} aria-pressed={direction === d} onClick={() => setDirection(d)}>
            {d}
          </button>
        ))}
      </div>
      {stations.map((station) => (
        <div key={station.id} className="stations-card">
          <p>{station.name.replace('Underground Station', '')}</p>
        </div>
      ))}
    </div>
  )
}

export default Stations
