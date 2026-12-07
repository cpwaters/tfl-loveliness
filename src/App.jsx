import { BrowserRouter, Navigate, Routes, Route } from 'react-router'
import Header from './components/header'
import Navbar from './components/navbar'
import Loader from './components/loader'
import Modes from './components/modes/modes'
import Mode from './components/modes/mode'
import Details from './components/details'
import Stop from './components/stops/stop'
import Reference from './components/reference/reference'
import DepartureBoards from './components/departureBoard/departureBoards'
import National from './components/national/national'
import NationalAreas from './components/national/nationalAreas'
import NationalArea from './components/national/nationalArea'
import NationalService from './components/national/nationalService'
import LiveMap from './components/national/liveMap'
import useFetch from './hooks/useFetch'
import ScrollToTop from './hooks/useScrollToTop'
import { TFL_API, visibleModes } from './js/format'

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
          {loading ? (
            <Loader label="Loading transport modes" />
          ) : (
            <>
              {error && <p className="notice">Could not load transport modes: {error.message}</p>}
              <Routes>
                <Route path="/" element={<Modes modes={modes} />} />
                <Route path="/departureBoards" element={<DepartureBoards />} />
                <Route path="/reference" element={<Reference />} />
                <Route path="/national" element={<National />}>
                  <Route index element={<Navigate to="bus" replace />} />
                  <Route path="live" element={<LiveMap />} />
                  <Route path="service/:routeId" element={<NationalService />} />
                  <Route path=":mode" element={<NationalAreas />} />
                  <Route path=":mode/:area" element={<NationalArea />} />
                </Route>
                {modes.map(({ modeName }) => (
                  <Route key={modeName} path={modeName}>
                    <Route index element={<Mode name={modeName} />} />
                    <Route path=":id" element={<Details mode={modeName} />} />
                    <Route path=":id/:stop" element={<Stop />} />
                  </Route>
                ))}
                <Route path="*" element={<p className="notice">Page not found.</p>} />
              </Routes>
            </>
          )}
        </main>
      </div>
    </BrowserRouter>
  )
}

export default App
