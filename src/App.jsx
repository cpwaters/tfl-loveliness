import { BrowserRouter, Navigate, Routes, Route } from 'react-router'
import Footer from './components/footer'
import Header from './components/header'
import Navbar from './components/navbar'
import Modes from './components/modes/modes'
import Reference from './components/reference/reference'
import DepartureBoards from './components/departureBoard/departureBoards'
import FavouriteBoards from './components/departureBoard/favouriteBoards'
import NationalArea from './components/national/nationalArea'
import NationalService from './components/national/nationalService'
import LiveMap from './components/national/liveMap'
import Home from './components/regions/home'
import RegionPage from './components/regions/regionPage'
import { TflCrumbs, TflLine, TflMode, TflStop } from './components/regions/tflRoutes'
import { LegacyService, LegacyTfl } from './components/regions/legacy'
import useFetch from './hooks/useFetch'
import ScrollToTop from './hooks/useScrollToTop'
import { TFL_API, visibleModes } from './js/format'
import { LONDON, REGIONS, tflPath } from './js/regions'

// The site is organised by place: each region of Great Britain, with Transport for London's
// network inside Greater London. Departures and the live map cover everywhere.
const App = () => {
  const { data, loading, error } = useFetch(`${TFL_API}/Line/Meta/Modes`)
  const modes = visibleModes(data)

  return (
    <BrowserRouter>
      <ScrollToTop />
      <div className="app">
        <Header />
        <Navbar modes={modes} />
        <main className="content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/departureBoards" element={<DepartureBoards />} />
            <Route path="/favourites" element={<FavouriteBoards />} />
            <Route path="/live" element={<LiveMap />} />
            <Route path="/service/:routeId" element={<NationalService />} />

            {/* Before the regions: /greater-london/tfl/tram must not be read as area "tfl"'s trams. */}
            <Route path={tflPath()}>
              <Route index element={<Modes modes={modes} error={error} />} />
              <Route
                path="reference"
                element={
                  <>
                    <TflCrumbs />
                    <Reference />
                  </>
                }
              />
              <Route path=":mode" element={<TflMode />} />
              <Route path=":mode/:id" element={<TflLine />} />
              <Route path=":mode/:id/:stop" element={<TflStop />} />
            </Route>

            {REGIONS.map((region) => (
              <Route key={region.slug} path={region.slug}>
                <Route index element={<RegionPage region={region} modes={modes} />} />
                <Route path=":area" element={<NationalArea key="bus" region={region} mode="bus" />} />
                <Route path=":area/tram" element={<NationalArea key="tram" region={region} mode="tram" />} />
              </Route>
            ))}

            {/* Old addresses */}
            <Route path="/national/service/:routeId" element={<LegacyService />} />
            <Route path="/national/live" element={<Navigate to="/live" replace />} />
            <Route path="/national/*" element={<Navigate to="/" replace />} />
            <Route path="/reference" element={<Navigate to={tflPath('reference')} replace />} />
            <Route path="/tfl" element={<Navigate to={tflPath()} replace />} />
            <Route path="/london" element={<Navigate to={`/${LONDON.slug}`} replace />} />
            <Route path=":legacy/*" element={<LegacyTfl modes={modes} loading={loading} />} />
          </Routes>
          <Footer />
        </main>
      </div>
    </BrowserRouter>
  )
}

export default App
