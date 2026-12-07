#!/bin/bash
# Compute Engine startup script: runs as root at every boot. Installs (or updates) the trains
# service from the release that deploy.sh uploaded to Cloud Storage, then starts it.
set -euo pipefail

meta() { curl -sf -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/$1"; }
BUCKET=$(meta instance/attributes/trains-bucket)
TOKEN=$(meta instance/service-accounts/default/token | python3 -c 'import json, sys; print(json.load(sys.stdin)["access_token"])')
fetch() {
  local name
  name=$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1")
  curl -sf -H "Authorization: Bearer $TOKEN" "https://storage.googleapis.com/storage/v1/b/$BUCKET/o/$name?alt=media" -o "$2"
}

if ! command -v node >/dev/null; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs npm
fi
id trains >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin trains

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
fetch trains/release.tgz "$work/release.tgz"
fetch trains/trains.env "$work/trains.env"

rm -rf /opt/trains.new
mkdir -p /opt/trains.new
tar -xzf "$work/release.tgz" -C /opt/trains.new
(cd /opt/trains.new && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
rm -rf /opt/trains
mv /opt/trains.new /opt/trains

install -m 600 "$work/trains.env" /etc/trains.env
install -m 644 /opt/trains/deploy/trains.service /etc/systemd/system/trains.service
systemctl daemon-reload
systemctl enable trains
systemctl restart trains
echo "trains service started: node $(node --version)"
