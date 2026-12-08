# Transport Loveliness

An unofficial explorer for transport across Great Britain, organised by place. Each region
(Greater London, the English regions, Scotland and Wales) has its railway stations and its bus
and tram services by area; Transport for London's network sits inside Greater London. Live
departure boards and a live map of trains and buses cover everywhere.

Pages: `/` (Great Britain), `/{region}` (e.g. `/north-west`), `/{region}/{area}` and
`/{region}/{area}/tram` (services by operator), `/service/{id}`, `/greater-london/tfl/…`
(TfL modes, lines and stops), `/departureBoards` and `/live`. The regions are listed in
`src/js/regions.js`. Old addresses (`/tube/…`, `/national/…`) redirect.

- **London** data (modes, lines, stops, line status and TfL departures) comes straight from
  the public [TfL Unified API](https://api.tfl.gov.uk) in the browser. No key needed.
- **National Rail** departures come from National Rail's Darwin feed through a small
  Firebase Cloud Function (`functions/`), which keeps the API key off the client.
- **Buses, trams and coaches** outside London come from the
  [Bus Open Data Service](https://data.bus-data.dft.gov.uk/) (BODS) timetables. A nightly
  function turns the national timetable into per-stop departure files in Cloud Storage, and
  the `bus` function serves them, adding live estimates for buses that are being tracked.
  London stops use TfL's live predictions instead.
- **Live trains** come from a small service on a free-tier VM (`trains/`) that follows the
  Darwin Push Port and Network Rail train movements on the Rail Data Marketplace's Kafka, and
  writes train positions to Cloud Storage for the `rail` function.
- **Bus and tram services** are listed by region, area (NPTG admin area) and operator from
  the BODS timetables, with each service's route and stops, and buses appear on the live map
  from BODS's GPS positions.

## Develop

```sh
npm install
npm --prefix functions install

npm run dev         # site on http://localhost:5000
```

Vite proxies `/api/rail/*` to the deployed function, so live rail boards work with nothing
else running. Add `-- --host` to open the site from a phone on the same network.

When working on the function itself, run it on the Firebase emulator instead:

```sh
npm run emulators      # terminal 1: rail function on http://127.0.0.1:5001
npm run dev:emulator   # terminal 2: site, with /api/rail/* proxied to the emulator
```

With `DARWIN_USE_FIXTURE=true` in `functions/.env.local`, the emulator serves
`functions/fixtures/sample-board.json` and the site says it is showing sample data; no key
is needed. To have the emulator call the live feed:

1. In `functions/.env.local`, set `DARWIN_USE_FIXTURE=false`.
2. Put your key in `functions/.secret.local` (git-ignored): `DARWIN_API_KEY=...`

### Bus timetables locally

The emulator reads bus data from `functions/.bus-data` (git-ignored; set by `BUS_DATA_DIR` in
`functions/.env.local`). Build it from a BODS GTFS zip and a NaPTAN CSV, e.g. one region:

```sh
curl -o /tmp/nw.zip https://data.bus-data.dft.gov.uk/timetable/download/gtfs-file/north_west/
curl -o /tmp/naptan.csv "https://naptan.api.dft.gov.uk/v1/access-nodes?dataFormat=csv"
npm --prefix functions run bus:build -- --gtfs /tmp/nw.zip --naptan /tmp/naptan.csv --out .bus-data
```

The North West takes about 35 seconds and 300 MB of memory.

Other scripts: `npm run lint`, `npm test` (function unit tests), `npm run build`.

## Deploy (Firebase project `transport-loveliness`)

One-off setup:

1. **Get a key.** Register on the [Rail Data Marketplace](https://raildata.org.uk) and
   subscribe to the *Live Departure Board* product. Use its Consumer key; the secret is not
   needed. A key for another product, such as *Live Fastest Departures*, is rejected.
2. **Check the endpoint.** The function calls the LDBWS JSON API
   ([docs](https://realtime.nationalrail.co.uk/LDBWS/docs/documentation.html), version
   `20220120`). Set `DARWIN_BOARD_URL` in `functions/.env` to your subscription's
   `GetDepBoardWithDetails` URL, without the trailing `/{crs}`.
   The key is sent in an `x-apikey` header; the gateway rejects HTTP Basic auth.
3. **Enable billing.** Deploying Cloud Functions and using Secret Manager requires the
   Blaze plan. Light use should stay within the free allowance; set a budget alert anyway.
4. **Store the keys.** Each Rail Data Marketplace product has its own consumer key: Live
   Departure Board, Live Arrival Board, Disruption list and Knowledgebase TOC data. For live
   buses, register on the [Bus Open Data Service](https://data.bus-data.dft.gov.uk/) and copy
   the API key from Account settings.
   ```sh
   npx firebase login
   npx firebase functions:secrets:set DARWIN_API_KEY           # Live Departure Board
   npx firebase functions:secrets:set DARWIN_ARRIVALS_API_KEY  # Live Arrival Board
   npx firebase functions:secrets:set DISRUPTIONS_API_KEY      # Disruption list
   npx firebase functions:secrets:set KB_TOC_API_KEY           # Knowledgebase TOC data
   npx firebase functions:secrets:set BODS_API_KEY
   ```
   For the emulator, put them in `functions/.secret.local` instead. The endpoint URLs are in
   `functions/.env`.

5. **Turn on Cloud Storage** for the bus data: Firebase console > Storage > Get started.
   The bucket is in `us-east1` (no-cost tier), and the nightly build runs there too so its
   writes stay in one region. The default rules (no client access) are right: only the
   functions read and write it.

Then deploy with `npm run deploy`, which builds the site and runs the function tests first.

The first deploy creates the nightly `busTimetable` job (07:30 UK time, after BODS refreshes
around 06:00). Until it has run once, bus boards say the timetables aren't built yet. To run
it straight away: Google Cloud console > Cloud Scheduler > `firebase-schedule-busTimetable-us-east1`
> Force run. It downloads the whole of Great Britain, so it takes several minutes; follow it in
the function's logs. Each run writes a new version and keeps the previous one.

Hosting serves `dist/` with an SPA fallback, and rewrites `/api/rail/**` to the `rail`
function in `europe-west2` (London). Responses are cached at the CDN for 20 seconds, so
each station is fetched from Darwin at most about three times a minute.

## Rail API

- `GET /api/rail/departures/{CRS}` and `GET /api/rail/arrivals/{CRS}`: the station's board
  (below). Arrivals use the same shape with `origin` (where the train started) and
  `callingFrom` (its stops before this one); departures have `destination`, `via` and
  `callingAt`. Both include `operatorCode`.
- `GET /api/rail/disruptions/{CRS}`: incidents at the station, worst first:
  `{ id, category, severity, message, url }`.
- `GET /api/rail/trains?bbox=minLon,minLat,maxLon,maxLat` (at most 5° by 3°; omit for all):
  running trains with `headcode`, `operatorCode`, `origin`, `destination`, `delayMinutes`,
  `lat`, `lon`, `bearing`, `at` (station it's at) or `next`. `live` is `"stale"` if the trains
  service has stopped writing.
- `GET /api/rail/operators`: every train operator by ATOC code, with `name`, `logo` (from
  National Rail) and `website`. Cached for a day.

`GET /api/rail/departures/{CRS}` (e.g. `/api/rail/departures/MAN`) returns:

```json
{
  "station": { "name": "Manchester Piccadilly", "crs": "MAN" },
  "generatedAt": "…",
  "platformsAvailable": true,
  "messages": ["Plain-text service alerts"],
  "services": [
    {
      "id": "…", "scheduled": "15:04", "expected": "On time", "platform": "1",
      "destination": "Hadfield", "via": "", "operator": "Northern",
      "type": "train", "cancelled": false, "reason": null, "alerts": [], "length": 3,
      "callingAt": [{ "name": "Ashburys", "crs": "ABY", "scheduled": "15:08", "expected": "On time" }]
    }
  ]
}
```

## Bus API

- `GET /api/bus/stops?q=piccadilly gardens`: stops matching every word, best first.
- `GET /api/bus/stops?lat=53.48&lon=-2.24`: stops with departures within 1 km, nearest first.
- `GET /api/bus/departures/{ATCO code}` (e.g. `/api/bus/departures/1800EB13651`): the next
  four hours, up to 30 departures, each with `line`, `destination`, `operator`, `mode`
  (`bus`, `tram`, `coach`...) and `scheduled`. Tracked buses also have `live: true`,
  `expected`, `delayMinutes` and `vehicle`. The response's `live` is `"unavailable"` when
  BODS positions couldn't be fetched (the timetable still shows).

- `GET /api/bus/services?mode=bus|tram`: regions and their areas, with how many services and
  operators each has. A service is listed in every area holding at least a quarter of its
  stops; tram and rail stops (national codes starting 9) count towards the area around them.
- `GET /api/bus/services?mode=bus&area=180`: an area's services grouped by operator
  (operators publishing under several codes with one name are merged).
- `GET /api/bus/services/{route id}`: one service, with its usual stops in each direction.
- `GET /api/bus/vehicles?bbox=minLon,minLat,maxLon,maxLat` (at most 0.8° by 0.5°, optional
  `mode=bus|tram`) or `?route={route id}`: vehicles reporting a position in the last three
  minutes, labelled with their service. Cached for 15 seconds.
- `GET /api/bus/trips/{trip id}?date=YYYYMMDD&lat=..&lon=..&at=ISO time`: where a tapped
  vehicle is going and how late it is.

### Which modes have live positions

Buses and trains. BODS carries GPS positions for most local buses in England and some in
Wales and Scotland. Trains are placed between stations from Darwin's running reports (see
[trains/README.md](trains/README.md)). Trams and light rail (Metrolink, West Midlands Metro,
Nottingham, Sheffield, Edinburgh, Tyne and Wear Metro), coaches and ferries publish none, and
TfL's arrivals give the Tube only a text location ("Between Euston and Warren Street"). Tram
service pages show the route without vehicles.

### How live bus times are estimated

BODS publishes each bus's GPS position and which timetabled trip it is running, but not when
it will reach each stop. For each upcoming departure with a bus reported in the last three
minutes, the `bus` function places the bus on its trip's route (the nearest stretch between
two stops, preferring the pass that fits the timetable on loops), works out how late it is
there, and carries that delay forward to this stop. Early running is capped at two minutes,
and a bus still waiting at its first stop is assumed to leave on time. Buses that have passed
the stop drop off the board; late ones stay until they arrive. Positions are fetched for a
box about 25 km around the stop, shared by nearby stops and cached for 20 seconds.

## Data and attribution

- Live rail data: Powered by National Rail Enquiries.
- Bus timetables: [Bus Open Data Service](https://data.bus-data.dft.gov.uk/); stop details:
  [NaPTAN](https://beta-naptan.dft.gov.uk/). Both under the
  [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
- Area names: [NPTG](https://www.data.gov.uk/dataset/nptg), Open Government Licence v3.0
  (`functions/bus/areas.json`).
- Maps: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, tiles from
  openstreetmap.org (fine for light use; switch to a commercial tile provider if traffic grows).
- No logos: operators' and TfL's logos (including the roundel) are their trademarks. Operators
  get an initials badge or a colour chip (`src/js/operators.js`), and TfL modes and lines our
  own pictograms (`src/components/modeBadge.jsx`). Names are used only to identify services.
- Credits: each board shows its feed's credit when full screen (`boardCredit.jsx`), pages show
  it below their boards, and every page has a footer with all of them (`footer.jsx`).
- Station list: [uk-railway-stations](https://github.com/davwheat/uk-railway-stations),
  available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).
- London data: Powered by TfL Open Data. Contains OS data © Crown copyright and database rights
  2016 and Geomni UK Map data © and database rights 2019.
- API notes: [docs/tfl-api-notes.md](docs/tfl-api-notes.md).
