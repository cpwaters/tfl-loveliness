import { clockSeconds, ukTime } from './time.js'

// Keeps the latest state of every train from Darwin Push Port messages, and works out where
// each running train is.
//
// Darwin sends a train's schedule (uR.schedule: headcode, operator, every location with its
// working times) when it is created or changed, and train status updates (uR.TS) as it runs:
// actual ("at") and forecast ("et") times at each location. A train is placed between the
// last station it has reported at and the next one, by time.

const DAY = 86_400
const HOUR = 3600
const list = (value) => (value == null ? [] : Array.isArray(value) ? value : [value])

// How long a train stays on the map without a new actual report, and after reaching the end.
const SILENT_LIMIT_S = 45 * 60
// With no stations known ahead, a train can only be shown where it last reported: not for long.
const STRANDED_LIMIT_S = 10 * 60
const FINISHED_GRACE_S = 2 * 60
// Upcoming stations sent to the API, so it can move the train between snapshots.
const POINTS_AHEAD = 4

// A location is identified by its TIPLOC and working times: a route can pass a place twice.
const locationKey = (l) => `${l.tpl}|${l.wta ?? ''}|${l.wtd ?? ''}|${l.wtp ?? ''}`

const SCHEDULE_KINDS = ['OR', 'OPOR', 'IP', 'OPIP', 'PP', 'DT', 'OPDT']

// trains: Darwin rid -> train. activations: "uid|date" -> { headcode, tocId } from Network Rail's
// train movements feed. tocVotes: its numeric operator codes -> ATOC codes seen with them.
export const createTrains = () => ({ trains: new Map(), activations: new Map(), tocVotes: {} })

const trainFor = (state, { rid, uid, ssd }) => {
  let train = state.trains.get(rid)
  if (!train) {
    train = { rid, uid: uid ?? null, ssd, trainId: null, toc: null, origin: null, destination: null, cancelled: false, start: null, locations: {} }
    state.trains.set(rid, train)
  }
  return train
}

// Seconds after midnight on the train's start date, rolling past midnight: a time more than six
// hours before the train's first working time belongs to the next day.
const trainSeconds = (train, text) => {
  const secs = clockSeconds(text)
  if (secs == null) return null
  return train.start != null && secs < train.start - 6 * HOUR ? secs + DAY : secs
}

// An actual or forecast time near a working time (it may be either side of midnight).
const nearSeconds = (text, around) => {
  let secs = clockSeconds(text)
  if (secs == null) return null
  if (around != null) {
    while (secs < around - 12 * HOUR) secs += DAY
    while (secs > around + 12 * HOUR) secs -= DAY
  }
  return secs
}

// Where a train's day starts: its first location (schedules list the origin first, and status
// updates give locations in route order).
const firstWorkingTime = (locations) => {
  for (const l of locations) {
    const secs = clockSeconds(l.wtd ?? l.wtp ?? l.wta)
    if (secs != null) return secs
  }
  return null
}

const upsertLocation = (train, l) => {
  const key = locationKey(l)
  const existing = train.locations[key]
  const wta = trainSeconds(train, l.wta)
  const wtd = trainSeconds(train, l.wtd)
  const wtp = trainSeconds(train, l.wtp)
  const location = existing ?? { tpl: l.tpl, wta, wtd, wtp, pass: wtp != null }
  location.order = wtd ?? wtp ?? wta
  if (l.can != null) location.cancelled = l.can === 'true' || l.can === true
  train.locations[key] = location
  return location
}

// Merges one arr/dep/pass block ({ at, et, atRemoved }) into a location.
const applyTimes = (location, kind, block, working) => {
  if (!block) return false
  let changed = false
  if (block.atRemoved === 'true' || block.atRemoved === true) {
    if (location[`${kind}At`] != null) changed = true
    delete location[`${kind}At`]
  }
  const at = nearSeconds(block.at, working)
  if (at != null && location[`${kind}At`] !== at) {
    location[`${kind}At`] = at
    changed = true
  }
  const et = nearSeconds(block.et ?? block.etmin, working)
  if (et != null) location[`${kind}Et`] = et
  return changed
}

const applySchedule = (state, schedule) => {
  if (!schedule?.rid || !schedule.ssd) return
  if (schedule.deleted === 'true' || schedule.deleted === true) {
    state.trains.delete(schedule.rid)
    return
  }
  const train = trainFor(state, schedule)
  train.uid = schedule.uid ?? train.uid
  train.trainId = schedule.trainId ?? train.trainId
  train.toc = schedule.toc ?? train.toc
  const locations = SCHEDULE_KINDS.flatMap((kind) => list(schedule[kind]).map((l) => ({ ...l, kind })))
  if (!locations.length) return
  train.start = firstWorkingTime(locations) ?? train.start
  // A schedule replaces the train's route; keep any times already reported.
  const previous = train.locations
  train.locations = {}
  for (const l of locations) {
    const key = locationKey(l)
    if (previous[key]) train.locations[key] = previous[key]
    upsertLocation(train, l)
  }
  train.origin = list(schedule.OR)[0]?.tpl ?? train.origin
  train.destination = list(schedule.DT).at(-1)?.tpl ?? train.destination
  const stops = locations.filter((l) => !['PP'].includes(l.kind))
  train.cancelled = stops.length > 0 && stops.every((l) => l.can === 'true' || l.can === true)
}

const applyStatus = (state, ts, nowS) => {
  if (!ts?.rid || !ts.ssd) return
  const train = trainFor(state, ts)
  const locations = list(ts.Location)
  if (!locations.length) return
  train.start ??= firstWorkingTime(locations)
  let reported = false
  for (const l of locations) {
    const location = upsertLocation(train, l)
    reported = applyTimes(location, 'arr', l.arr, location.wta) || reported
    reported = applyTimes(location, 'dep', l.dep, location.wtd) || reported
    reported = applyTimes(location, 'pass', l.pass, location.wtp) || reported
  }
  if (reported) train.reportedAt = nowS
}

// Applies one decoded Push Port message ({ uR | sR: { schedule, TS, deactivated, ... } }).
// `nowS` is the time in epoch seconds.
export const applyPushPort = (state, message, nowS) => {
  for (const part of [message?.uR, message?.sR]) {
    if (!part) continue
    for (const schedule of list(part.schedule)) applySchedule(state, schedule)
    for (const ts of list(part.TS)) applyStatus(state, ts, nowS)
    for (const { rid } of list(part.deactivated)) state.trains.delete(rid)
  }
}

// Network Rail train movements (TRUST, the TRAIN_MVT_ALL_TOC topic): each Kafka message is a
// list. Activations (0001) arrive an hour or two before a train runs, with the same UID and
// date Darwin uses, so they give a headcode to trains whose Darwin schedule we haven't seen.
export const applyMovements = (state, messages, nowS) => {
  for (const message of list(messages)) {
    if (message?.header?.msg_type !== '0001') continue
    const body = message.body ?? {}
    const uid = body.train_uid?.trim()
    const date = body.tp_origin_timestamp
    if (!uid || !date || !body.train_id) continue
    state.activations.set(`${uid}|${date}`, { headcode: body.train_id.slice(2, 6), tocId: body.toc_id ?? null, at: nowS })
  }
}

// Darwin names operators by ATOC code (NT); train movements by a number (23). Learn which is
// which from trains seen in both.
const MIN_VOTES = 3
const learnedToc = (state, tocId) => {
  const votes = Object.entries(state.tocVotes[tocId] ?? {})
  const total = votes.reduce((sum, [, n]) => sum + n, 0)
  const [best, count] = votes.sort((a, b) => b[1] - a[1])[0] ?? []
  return total >= MIN_VOTES && count / total >= 0.7 ? best : null
}

const activationFor = (state, train) => (train.uid ? state.activations.get(`${train.uid.trim()}|${train.ssd}`) : undefined)

// The Kafka JSON topic wraps each Push Port message in a JMS envelope whose "bytes" is the
// message itself, as a JSON string.
export const decodeEnvelope = (value) => {
  const envelope = JSON.parse(value)
  return typeof envelope.bytes === 'string' ? JSON.parse(envelope.bytes) : envelope
}

// --- Where trains are ---------------------------------------------------------------------------

const ordered = (train) => Object.values(train.locations).filter((l) => l.order != null).sort((a, b) => a.order - b.order)

const actualOf = (l) => l.depAt ?? l.passAt ?? l.arrAt ?? null
const lastActual = (locations) => {
  for (let i = locations.length - 1; i >= 0; i--) if (actualOf(locations[i]) != null) return i
  return -1
}

// A train's position inputs at `nowS`: the station it last passed and the next few, with their
// best known times, or null if it isn't running. `stations` maps TIPLOC -> { name, lat, lon }.
export const trainSnapshot = (state, train, stations, nowS) => {
  if (train.cancelled || !train.ssd) return null
  const locations = ordered(train)
  const last = lastActual(locations)
  if (last < 0) return null
  const dayStart = ukTime(train.ssd, 0) / 1000
  const epoch = (secs) => (secs == null ? null : Math.round(dayStart + secs))

  const reported = locations[last]
  const actual = actualOf(reported)
  // Delay from the latest report, against the matching working time.
  const working = reported.depAt != null ? reported.wtd : reported.passAt != null ? reported.wtp : reported.wta
  const delay = working == null ? 0 : actual - working
  if (nowS - epoch(actual) > SILENT_LIMIT_S) return null

  const end = locations.at(-1)
  if (end.arrAt != null && nowS - epoch(end.arrAt) > FINISHED_GRACE_S) return null

  const best = (l) => {
    const arr = l.arrAt ?? l.passAt ?? l.arrEt ?? l.passEt ?? (l.wta ?? l.wtp ?? l.wtd) + delay
    const dep = l.depAt ?? l.passAt ?? l.depEt ?? l.passEt ?? (l.wtd ?? l.wtp ?? l.wta) + delay
    return [epoch(arr), epoch(Math.max(dep, arr))]
  }

  const points = []
  let passed = 0
  for (let i = 0; i < locations.length; i++) {
    const station = stations.get(locations[i].tpl)
    if (!station || locations[i].cancelled) continue
    const point = [Math.round(station.lat * 1e5) / 1e5, Math.round(station.lon * 1e5) / 1e5, ...best(locations[i]), station.name]
    if (i <= last) {
      points.length = 0
      points.push(point)
      passed = 1
    } else if (points.length < passed + POINTS_AHEAD) points.push(point)
  }
  if (!points.length) return null
  if (points.length === 1 && nowS - epoch(actual) > STRANDED_LIMIT_S) return null

  // Without a schedule: the headcode from the train's activation, and the ends from status
  // updates (an origin has only a departure time, a terminus only an arrival time).
  const activation = activationFor(state, train)
  const terminus = (l) => l.wta != null && l.wtd == null && l.wtp == null
  const start = (l) => l.wtd != null && l.wta == null && l.wtp == null
  const originTpl = train.origin ?? locations.find(start)?.tpl
  const destinationTpl = train.destination ?? locations.findLast(terminus)?.tpl

  return {
    rid: train.rid,
    id: train.trainId ?? activation?.headcode ?? null,
    toc: train.toc ?? (activation?.tocId ? learnedToc(state, activation.tocId) : null),
    from: stations.get(originTpl)?.name ?? null,
    to: stations.get(destinationTpl)?.name ?? null,
    delay: Math.round(delay / 60),
    at: epoch(actual),
    passed,
    points,
  }
}

export const snapshot = (state, stations, nowS) => {
  const trains = []
  for (const train of state.trains.values()) {
    const item = trainSnapshot(state, train, stations, nowS)
    if (item) trains.push(item)
    // Each train seen in both feeds counts once towards the operator code mapping.
    if (train.toc && !train.voted) {
      const tocId = activationFor(state, train)?.tocId
      if (tocId) {
        state.tocVotes[tocId] ??= {}
        state.tocVotes[tocId][train.toc] = (state.tocVotes[tocId][train.toc] ?? 0) + 1
        train.voted = true
      }
    }
  }
  return { generatedAt: new Date(nowS * 1000).toISOString(), trains }
}

// Drops trains from before yesterday, and ones long finished or silent.
export const prune = (state, nowS) => {
  for (const [rid, train] of state.trains) {
    const dayStart = ukTime(train.ssd, 0) / 1000
    const locations = ordered(train)
    const lastTime = Math.max(...locations.map((l) => l.wta ?? l.wtp ?? l.wtd ?? 0))
    if (dayStart + lastTime + 6 * HOUR < nowS) state.trains.delete(rid)
  }
  for (const [key, activation] of state.activations) {
    if (activation.at < nowS - 36 * HOUR) state.activations.delete(key)
  }
}

export const serialise = (state) =>
  JSON.stringify({ trains: [...state.trains.values()], activations: [...state.activations], tocVotes: state.tocVotes })

export const restore = (text) => {
  const saved = JSON.parse(text)
  return {
    trains: new Map((Array.isArray(saved) ? saved : (saved.trains ?? [])).map((train) => [train.rid, train])),
    activations: new Map(saved.activations ?? []),
    tocVotes: saved.tocVotes ?? {},
  }
}
