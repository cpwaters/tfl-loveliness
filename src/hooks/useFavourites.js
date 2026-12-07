import { useSyncExternalStore } from 'react'

// Favourite departure and arrivals boards, kept in this browser (localStorage) and shared by
// every component that uses this hook, across tabs too.
//
// A board: { kind: 'rail' | 'tfl' | 'bus', id, board, name, label }
// - rail: id is the station's CRS code, board is 'departures' or 'arrivals'
// - tfl: id is the TfL stop point, board is the platform ("Northbound - Platform 1")
// - bus: id is the stop's ATCO code, board is 'departures'
// name is the station or stop, label the board's own title.

const STORAGE_KEY = 'transport-loveliness:favourite-boards'
const CHANGED = 'favourite-boards-changed'
const NONE = []

let cache = { raw: null, list: NONE }

const read = () => {
  let raw = null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    // Storage blocked (private browsing in some browsers): no favourites.
  }
  if (raw !== cache.raw) {
    let list = NONE
    try {
      const parsed = JSON.parse(raw ?? '[]')
      if (Array.isArray(parsed)) list = parsed.filter((f) => f?.key && f.kind && f.id && f.board)
    } catch {
      // Not ours, or corrupted: start again.
    }
    cache = { raw, list }
  }
  return cache.list
}

const write = (list) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    return
  }
  window.dispatchEvent(new Event(CHANGED))
}

const subscribe = (onChange) => {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGED, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGED, onChange)
  }
}

export const favouriteKey = ({ kind, id, board }) => `${kind}:${id}:${board}`

// Where a favourite board's full page is.
export const favouritePath = ({ kind, id }) =>
  `/departureBoards?${new URLSearchParams({ [{ rail: 'crs', tfl: 'stop', bus: 'bus' }[kind]]: id })}`

const useFavourites = () => {
  const favourites = useSyncExternalStore(subscribe, read, () => NONE)

  const isFavourite = (board) => favourites.some((f) => f.key === favouriteKey(board))

  const toggle = (board) => {
    const key = favouriteKey(board)
    const list = read()
    write(list.some((f) => f.key === key) ? list.filter((f) => f.key !== key) : [...list, { ...board, key }])
  }

  // Moves a favourite earlier (-1) or later (+1) in the list, which is the order boards are
  // shown and swiped through.
  const move = (key, delta) => {
    const list = [...read()]
    const from = list.findIndex((f) => f.key === key)
    const to = from + delta
    if (from < 0 || to < 0 || to >= list.length) return
    ;[list[from], list[to]] = [list[to], list[from]]
    write(list)
  }

  return { favourites, isFavourite, toggle, move }
}

export default useFavourites
