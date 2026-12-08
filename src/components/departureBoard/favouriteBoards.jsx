import { useRef, useState } from 'react'
import { Link } from 'react-router'
import useBoardFullscreen from '../../hooks/useBoardFullscreen'
import useBoardLoop from '../../hooks/useBoardLoop'
import useFavourites, { favouritePath } from '../../hooks/useFavourites'
import useFetch from '../../hooks/useFetch'
import useNow from '../../hooks/useNow'
import { TFL_API } from '../../js/format'
import { REFRESH_MS, groupByPlatform, upcomingBusDepartures } from '../../js/departures'
import BoardCredit from './boardCredit'
import BoardFrame from './boardFrame'
import { LoopBar, LoopTools } from './boardLoop'
import BoardsHeader from './boardsHeader'
import { BusBoard } from './busDepartures'
import PlatformBoard from './platformBoard'
import { RailBoard } from './railDepartures'

// A board with nothing to show yet, or nothing running.
const EmptyBoard = ({ message }) => (
  <div className="board">
    <div className="board__screen">
      <p className="board__message">{message}</p>
    </div>
  </div>
)

const emptyMessage = (data, error, nothing) => (data ? nothing : error ? 'Could not load this board' : 'Loading…')

// Open the board's own page, or move it earlier or later in the list (and so the swipe order).
const Tools = ({ favourite, first, last }) => {
  const { move } = useFavourites()
  return (
    <span className="favourite-tools">
      <button type="button" className="platform__toggle" onClick={() => move(favourite.key, -1)} disabled={first} aria-label={`Move ${favourite.name} ${favourite.label} earlier`} title="Move earlier">
        ←
      </button>
      <button type="button" className="platform__toggle" onClick={() => move(favourite.key, 1)} disabled={last} aria-label={`Move ${favourite.name} ${favourite.label} later`} title="Move later">
        →
      </button>
      <Link className="platform__toggle" to={favouritePath(favourite)} aria-label={`Open ${favourite.name}`} title="Open this station or stop">
        ↗
      </Link>
    </span>
  )
}

const RailFavourite = ({ favourite, now, frame }) => {
  const { data, error } = useFetch(`/api/rail/${favourite.board}/${encodeURIComponent(favourite.id)}`, { refreshMs: REFRESH_MS })
  const services = data?.services ?? []
  return (
    <BoardFrame {...frame}>
      {services.length > 0 ? (
        <RailBoard services={services} kind={favourite.board} now={now} />
      ) : (
        <EmptyBoard message={emptyMessage(data, error, `No ${favourite.board} at the moment`)} />
      )}
    </BoardFrame>
  )
}

const TflFavourite = ({ favourite, now, frame }) => {
  const { data, error } = useFetch(`${TFL_API}/StopPoint/${encodeURIComponent(favourite.id)}/Arrivals`, { refreshMs: REFRESH_MS })
  const departures = groupByPlatform(data ?? [], favourite.id, now).find(([platform]) => platform === favourite.board)?.[1] ?? []
  if (departures.length === 0) {
    return (
      <BoardFrame {...frame}>
        <EmptyBoard message={emptyMessage(data, error, 'No departures predicted at the moment')} />
      </BoardFrame>
    )
  }
  return (
    <PlatformBoard
      boardId={frame.id}
      stopId={favourite.id}
      station={favourite.name}
      showStation
      platform={favourite.board}
      departures={departures}
      now={now}
      favourite={favourite}
      fullscreen={frame.fullscreen}
      tools={frame.aside}
      fullTools={frame.fullTools}
    />
  )
}

const BusFavourite = ({ favourite, now, frame }) => {
  const { data, error } = useFetch(`/api/bus/departures/${encodeURIComponent(favourite.id)}`, { refreshMs: REFRESH_MS })
  const departures = upcomingBusDepartures(data, now)
  return (
    <BoardFrame {...frame}>
      {departures.length > 0 ? (
        <BusBoard departures={departures} now={now} />
      ) : (
        <EmptyBoard message={emptyMessage(data, error, 'No departures in the next few hours')} />
      )}
    </BoardFrame>
  )
}

const BOARDS = { rail: RailFavourite, tfl: TflFavourite, bus: BusFavourite }

// Every starred board, live. Open one full screen, then swipe or use the arrows to go through
// them, or loop through them on a timer.
const FavouriteBoards = () => {
  const { favourites } = useFavourites()
  const now = useNow()
  const boardsRef = useRef(null)
  const [looping, setLooping] = useState(false)
  const fullscreen = useBoardFullscreen(
    favourites.map((f) => f.key),
    { containerRef: boardsRef, onClose: () => setLooping(false) },
  )
  const loop = useBoardLoop(fullscreen, looping)

  // Runs in the tap's handler, so the browser allows full screen.
  const startLoop = () => {
    setLooping(true)
    if (!fullscreen.activeId) fullscreen.open(favourites[0].key)
  }

  const loopTools = (
    <LoopTools
      playing={loop.playing}
      onToggle={() => setLooping(!looping)}
      seconds={loop.seconds}
      onSeconds={loop.setSeconds}
    />
  )

  return (
    <>
      <BoardsHeader
        title="Favourite boards"
        subtitle="The boards you’ve starred, live. Open one full screen, then swipe or use the arrow keys to move between them, or loop through them."
      />
      {favourites.length > 0 && (
        <LoopBar seconds={loop.seconds} onSeconds={loop.setSeconds} onStart={startLoop} disabled={favourites.length < 2} />
      )}
      {favourites.length === 0 && (
        <p className="note">
          No favourites yet. Open a station or stop on <Link to="/departureBoards">Live departures</Link> and tap the star
          on a departures or arrivals board to keep it here. Favourites are saved in this browser.
        </p>
      )}
      <div className="boards" ref={boardsRef}>
        {favourites.map((favourite, i) => {
          const Board = BOARDS[favourite.kind]
          if (!Board) return null
          const frame = {
            id: favourite.key,
            label: `${favourite.name} ${favourite.label}`,
            station: favourite.name,
            showStation: true,
            heading: favourite.label,
            favourite,
            fullscreen,
            aside: <Tools favourite={favourite} first={i === 0} last={i === favourites.length - 1} />,
            fullTools: favourites.length > 1 && loopTools,
            credit: <BoardCredit kind={favourite.kind} />,
          }
          return <Board key={favourite.key} favourite={favourite} now={now} frame={frame} />
        })}
      </div>
      {['rail', 'tfl', 'bus']
        .filter((kind) => favourites.some((f) => f.kind === kind))
        .map((kind) => (
          <p className="attribution" key={kind}>
            <BoardCredit kind={kind} />.
          </p>
        ))}
    </>
  )
}

export default FavouriteBoards
