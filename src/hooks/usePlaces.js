import useFetch from './useFetch'

// The bus and tram service counts for every area of every region, from the timetable data.
// `areasOf(code)` gives one region's areas with both modes' counts merged:
// { code, name, bus: { services, operators } | null, tram: … | null }.
const usePlaces = () => {
  const bus = useFetch('/api/bus/services?mode=bus')
  const tram = useFetch('/api/bus/services?mode=tram')

  const areasOf = (regionCode) => {
    const areas = new Map()
    for (const [mode, { data }] of [['bus', bus], ['tram', tram]]) {
      const region = data?.regions.find((r) => r.code === regionCode)
      for (const { code, name, services, operators } of region?.areas ?? []) {
        if (!areas.has(code)) areas.set(code, { code, name, bus: null, tram: null })
        areas.get(code)[mode] = { services, operators }
      }
    }
    return [...areas.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  // The region an area is in.
  const regionOfArea = (areaCode) =>
    [bus.data, tram.data]
      .flatMap((data) => data?.regions ?? [])
      .find((region) => region.areas.some((area) => area.code === areaCode))?.code ?? null

  return {
    loading: bus.loading,
    error: bus.error,
    ready: Boolean(bus.data),
    areasOf,
    regionOfArea,
  }
}

export default usePlaces
