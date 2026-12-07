#!/usr/bin/env bash
# Deploys the trains service to its VM, an e2-micro in us-east1 (Compute Engine free tier).
# Uploads the release and its Kafka settings (from functions/.secret.local) to a private folder
# of the Storage bucket, then creates the VM the first time, or restarts it so its startup
# script installs the new release. No SSH needed.
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT=${PROJECT:-transport-loveliness}
ZONE=${ZONE:-us-east1-b}
VM=${VM:-trains}
BUCKET=${BUCKET:-transport-loveliness.firebasestorage.app}

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
COPYFILE_DISABLE=1 tar -czf "$work/release.tgz" --exclude='*.test.js' package.json package-lock.json src deploy
(umask 077 && grep -E '^RDM_KAFKA_(BOOTSTRAP|USERNAME|PASSWORD|GROUP_PUSH_PORT|GROUP_TRAIN_MOVEMENTS)=' ../functions/.secret.local > "$work/trains.env")
[ "$(wc -l < "$work/trains.env")" -eq 5 ] || { echo "functions/.secret.local is missing RDM_KAFKA_* settings" >&2; exit 1; }

gcloud storage cp "$work/release.tgz" "gs://$BUCKET/trains/release.tgz" --project "$PROJECT" --quiet
gcloud storage cp "$work/trains.env" "gs://$BUCKET/trains/trains.env" --project "$PROJECT" --quiet

if gcloud compute instances describe "$VM" --project "$PROJECT" --zone "$ZONE" >/dev/null 2>&1; then
  gcloud compute instances add-metadata "$VM" --project "$PROJECT" --zone "$ZONE" --metadata-from-file startup-script=deploy/startup.sh
  # Stop (not reset) so the service saves its state before the restart.
  gcloud compute instances stop "$VM" --project "$PROJECT" --zone "$ZONE" --quiet
  gcloud compute instances start "$VM" --project "$PROJECT" --zone "$ZONE" --quiet
else
  gcloud compute instances create "$VM" --project "$PROJECT" --zone "$ZONE" \
    --machine-type e2-micro --image-family debian-13 --image-project debian-cloud \
    --boot-disk-size 30GB --boot-disk-type pd-standard \
    --scopes storage-rw \
    --metadata "trains-bucket=$BUCKET" --metadata-from-file startup-script=deploy/startup.sh
fi
echo "Deployed. Logs: gcloud compute instances get-serial-port-output $VM --project $PROJECT --zone $ZONE"
