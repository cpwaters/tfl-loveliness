# trains

Live train positions for the site's live map. A small always-on service that follows two Rail
Data Marketplace Kafka topics:

- **Darwin Push Port** (`prod-1010-Darwin-Train-Information-Push-Port-IIII2_0-JSON`): each
  train's schedule when it is created or changed, and actual and forecast times at each
  location as it runs.
- **Network Rail train movements** (`TRAIN_MVT_ALL_TOC`): activations, which arrive an hour
  or two before a train runs and give its headcode, so trains whose Darwin schedule we
  haven't seen still get one.

Every 30 seconds it writes `rail/trains.json.gz` to the Storage bucket: for each running
train, the station it last reported at and the next few, with best known times. The `rail`
function serves `/api/rail/trains`, moving each train between those stations by time.
Positions are straight lines between stations (from NaPTAN), so approximate.

Without a schedule, a train's ends come from its status updates (an origin has only a
departure time, a terminus only an arrival time) and its operator from the movements feed's
numeric code, learned from trains seen in both feeds. After the first couple of hours almost
every train is labelled; state is saved every five minutes so restarts keep it.

The Network Rail Linx feed (`prod-1033-NWR-LINX-EI1_0`) carries the same train running reports
as the movements feed in TAF/TSI XML, so it isn't used.

## Run locally

```sh
cd trains
npm install
STATE_DIR=/tmp/trains OUTPUT_FILE=../functions/.trains/trains.json.gz \
  node --env-file=../functions/.secret.local src/main.js
```

The emulator reads that file (`TRAINS_FILE` in `functions/.env.local`). Stop the VM's service
first or the two will share the Kafka consumer groups (each topic has one partition, so only
one gets messages).

## Deploy

It runs on an e2-micro VM in us-east1 (Compute Engine free tier, including its external IP),
next to the bucket. `deploy/deploy.sh` uploads the release and the Kafka settings from
`functions/.secret.local` to the bucket's private `trains/` folder, then creates the VM, or
restarts it to pick up a new release. The VM's startup script installs Node.js from Debian,
fetches the release with its service account, and runs it under systemd. No SSH is needed.

```sh
./trains/deploy/deploy.sh
gcloud compute instances get-serial-port-output trains --project transport-loveliness --zone us-east1-b | tail
```

Costs: the VM, disk and IP are free-tier; snapshot uploads are ~86,000 Storage writes a month
(about £0.35), and the VM's traffic back to Kafka may pass the free 1 GB a month by a little.
