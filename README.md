# TfL Loveliness

An unofficial explorer for the London transport network, with live departure boards for
every National Rail station in Great Britain.

- **London** data (modes, lines, stops, line status and TfL departures) comes straight from
  the public [TfL Unified API](https://api.tfl.gov.uk) in the browser. No key needed.
- **National Rail** departures come from National Rail's Darwin feed through a small
  Firebase Cloud Function (`functions/`), which keeps the API key off the client.

## Develop

```sh
npm install
npm --prefix functions install

npm run emulators   # terminal 1: rail function on the Firebase emulator (sample data)
npm run dev         # terminal 2: site on http://localhost:5000
```

Vite proxies `/api/rail/*` to the emulator. By default the emulator serves
`functions/fixtures/sample-board.json` and the site says it is showing sample data.

To call the live feed locally:

1. In `functions/.env.local`, set `DARWIN_USE_FIXTURE=false`.
2. Put your key in `functions/.secret.local` (git-ignored): `DARWIN_API_KEY=...`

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
4. **Store the key:**
   ```sh
   npx firebase login
   npx firebase functions:secrets:set DARWIN_API_KEY
   ```

Then deploy with `npm run deploy`, which builds the site and runs the function tests first.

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

## Data and attribution

- Live rail data: Powered by National Rail Enquiries.
- Station list: [uk-railway-stations](https://github.com/davwheat/uk-railway-stations),
  available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).
- London data: Powered by TfL Open Data. Contains OS data © Crown copyright and database rights.
- API notes: [docs/tfl-api-notes.md](docs/tfl-api-notes.md).
