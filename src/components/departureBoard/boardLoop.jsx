import { MAX_SECONDS, MIN_SECONDS, STEP_SECONDS } from '../../hooks/useBoardLoop'

// Controls for looping through full-screen boards (see useBoardLoop).

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="icon-filled">
    <path d="M8 5.5v13l10.5-6.5z" />
  </svg>
)

const PauseIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="icon-filled">
    <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
  </svg>
)

const SpeedSlider = ({ seconds, onChange, className }) => (
  <input
    className={className}
    type="range"
    min={MIN_SECONDS}
    max={MAX_SECONDS}
    step={STEP_SECONDS}
    value={seconds}
    onChange={(event) => onChange(Number(event.target.value))}
    aria-label="Seconds on each board"
    aria-valuetext={`${seconds} seconds on each board`}
  />
)

// On the favourites page: start looping, and how long each board stays.
export const LoopBar = ({ seconds, onSeconds, onStart, disabled }) => (
  <div className="loop-bar">
    <button type="button" className="button" onClick={onStart} disabled={disabled}>
      <PlayIcon /> Loop boards
    </button>
    <label className="loop-bar__speed">
      <span className="muted">Change every</span>
      <SpeedSlider seconds={seconds} onChange={onSeconds} />
      <output className="loop-bar__seconds">{seconds} s</output>
    </label>
    {disabled && <span className="muted small">Star at least two boards to loop through them.</span>}
  </div>
)

// On a full-screen board: pause or play the loop, and its speed.
export const LoopTools = ({ playing, onToggle, seconds, onSeconds }) => (
  <span className="loop-tools">
    <SpeedSlider className="loop-tools__speed" seconds={seconds} onChange={onSeconds} />
    <span className="loop-tools__seconds">{seconds}s</span>
    <button
      type="button"
      className="platform__toggle"
      onClick={onToggle}
      aria-pressed={playing}
      aria-label={playing ? 'Pause looping' : 'Loop through boards'}
      title={playing ? 'Pause looping' : 'Loop through boards'}
    >
      {playing ? <PauseIcon /> : <PlayIcon />}
    </button>
  </span>
)
