// Stop names in BODS often end with the network in brackets: "Bury (Manchester Metrolink)".
export const placeName = (name = '') => name.replace(/\s+\((?:[^)]*(?:metrolink|metro|tram|supertram|light rail)[^)]*)\)$/i, '')

export const serviceEnds = ({ from, to, circular }) =>
  circular ? `${placeName(from)} circular, via ${placeName(to)}` : `${placeName(from)} – ${placeName(to)}`

export const tripsLabel = (n) => (n ? `${n} journey${n === 1 ? '' : 's'} today` : 'No journeys today')

// Where a stop's departure board lives: TfL's own data for London bus stops, BODS elsewhere.
export const boardLink = (stopId) =>
  `/departureBoards?${new URLSearchParams(stopId.startsWith('490') ? { stop: stopId } : { bus: stopId })}`

export const MODES = {
  bus: { label: 'Bus', plural: 'Buses' },
  tram: { label: 'Tram', plural: 'Trams' },
}
