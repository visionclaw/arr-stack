#!/bin/sh
# Gluetun calls this hook when a forwarded port is assigned.
set -eu
PORT="${1:-}"
VPN_INTERFACE="${2:-tun0}"
if ! echo "$PORT" | grep -Eq "^[0-9]+$"; then
  echo "qbit-port-updater: invalid port: $PORT" >&2
  exit 1
fi
json="{\"listen_port\":${PORT},\"current_network_interface\":\"${VPN_INTERFACE}\",\"random_port\":false,\"upnp\":false}"
echo "qbit-port-updater: setting qBittorrent listen_port=${PORT}, interface=${VPN_INTERFACE}"
wget -qO- --retry-connrefused --tries=30 --waitretry=2 --timeout=5 \
  --post-data "json=${json}" \
  http://127.0.0.1:8087/api/v2/app/setPreferences >/tmp/gluetun/qbit-port-updater.out 2>/tmp/gluetun/qbit-port-updater.err || {
    rc=$?
    echo "qbit-port-updater: failed rc=${rc}" >&2
    cat /tmp/gluetun/qbit-port-updater.err >&2 || true
    exit "$rc"
  }
echo "$PORT" > /tmp/gluetun/qbit_listen_port
