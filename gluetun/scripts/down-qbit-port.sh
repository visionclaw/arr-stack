#!/bin/sh
# Gluetun calls this hook when port forwarding goes down.
set -eu
echo "qbit-port-updater: VPN port forwarding down; disabling qBittorrent listen port and binding to lo"
wget -qO- --timeout=5 \
  --post-data "json={\"listen_port\":0,\"current_network_interface\":\"lo\"}" \
  http://127.0.0.1:8087/api/v2/app/setPreferences >/tmp/gluetun/qbit-port-down.out 2>/tmp/gluetun/qbit-port-down.err || true
