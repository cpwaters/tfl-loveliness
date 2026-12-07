# TfL Loveliness

An unofficial explorer for the London transport network, with departure boards for every
railway station and bus stop in Great Britain.

- **London** data (modes, lines, stops, line status and TfL departures) comes straight from
  the public [TfL Unified API](https://api.tfl.gov.uk) in the browser. No key needed.
- **National Rail** departures come from National Rail's Darwin feed through a small
  Firebase Cloud Function (`functions/`), which keeps the API key off the client.
- **Buses, trams and coaches** outside London come from the
  [Bus Open Data Service](https://data.bus-data.dft.gov.uk/) (BODS) timetables. A nightly
  function turns the national timetable into per-stop departure files in Cloud Storage, and
  the `bus` function serves them, adding live estimates for buses that are being tracked.
  London stops use TfL's live predictions instead.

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
4. **Store the keys.** For live buses, register on the
   [Bus Open Data Service](https://data.bus-data.dft.gov.uk/) and copy the API key from
   Account settings.
   ```sh
   npx firebase login
   npx firebase functions:secrets:set DARWIN_API_KEY
   npx firebase functions:secrets:set BODS_API_KEY
   ```
   For the emulator, put both in `functions/.secret.local` instead.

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
- Station list: [uk-railway-stations](https://github.com/davwheat/uk-railway-stations),
  available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).
- London data: Powered by TfL Open Data. Contains OS data © Crown copyright and database rights.
- API notes: [docs/tfl-api-notes.md](docs/tfl-api-notes.md).
