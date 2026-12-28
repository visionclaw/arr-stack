# Arr stack

Run Sonarr, Radarr, Prowlarr, Jellyseerr, and qBittorrent with Docker Compose. Gluetun provides the VPN connection and port forwarding for qBittorrent. Application configuration stays in local directories. Media stays under one shared host directory.

```mermaid
flowchart LR
    Indexers --> Prowlarr
    Prowlarr --> Sonarr
    Prowlarr --> Radarr
    Users[Requests] --> Jellyseerr
    Jellyseerr --> Sonarr
    Jellyseerr --> Radarr
    Jellyseerr --> MediaServer[External Jellyfin / Plex / Emby]
    Sonarr --> qBittorrent
    Radarr --> qBittorrent
    subgraph Shared[Shared network namespace]
        qBittorrent --> Gluetun[VPN + port forwarding]
    end
    Gluetun --> Internet
```

## Services

**Sonarr** tracks series and sends episode downloads to qBittorrent. It imports completed episodes into the series library.

**Radarr** tracks movies and sends movie downloads to qBittorrent. It imports completed movies into the movie library.

**Prowlarr** manages indexers. It syncs indexer settings to Sonarr and Radarr.

**Jellyseerr** provides a request interface for movies and series. The pinned image is Seerr, the successor to Jellyseerr. It needs an external Jellyfin, Plex, or Emby server. Connect that server through the web UI on first run. This repository does not run a media server.

**Gluetun** connects to ProtonVPN with WireGuard. Its firewall blocks Internet traffic outside the VPN. Its port-forwarding hooks update qBittorrent when the assigned port changes or closes. This stack uses the upstream image without custom patches.

**qBittorrent** downloads files into the shared media directory. It shares Gluetun's network namespace and starts after Gluetun becomes healthy.

## Prerequisites

- Docker Engine and the Docker Compose plugin (`docker compose`).
- A Linux Docker host with `/dev/net/tun` available for Gluetun.
- A ProtonVPN plan and server that support port forwarding.
- A WireGuard private key generated with **NAT-PMP (Port Forwarding)** enabled. See the [official Gluetun ProtonVPN setup](https://github.com/qdm12/gluetun-wiki/blob/main/setup/providers/protonvpn.md).
- An external Jellyfin, Plex, or Emby server for Jellyseerr.
- A writable media directory and available host ports listed below.

## Setup

1. Copy the environment template.

   ```sh
   cp .env.example .env
   ```

2. Set `MEDIA_ROOT` in `.env` to an absolute host directory.
3. Replace `WIREGUARD_PRIVATE_KEY` in `.env` with your VPN private key.
4. Set `PUID` and `PGID` to the media owner's IDs from `id -u` and `id -g`.
5. Set `TZ` to your time zone.
6. Limit access to `.env`.

   ```sh
   chmod 600 .env
   ```

7. Create the media subdirectories. Replace the example path with your `MEDIA_ROOT` value.

   ```sh
   mkdir -p /path/to/media/{torrents,movies,series}
   ```

8. Give the configured user and group write access to the media directory.
9. Create Jellyseerr's configuration directory before Compose starts.

   ```sh
   mkdir -p jellyseerr
   ```

10. Give Seerr's image user ownership of that directory. Run this command with host administrator access. The pinned image uses UID `1000` and GID `1000`; it does not use `PUID` or `PGID`.

    ```sh
    sudo chown 1000:1000 jellyseerr
    ```
11. Check the Compose configuration. The output includes your VPN private key; keep it private.

    ```sh
    docker compose config
    ```

12. Start the stack.

    ```sh
    docker compose up -d
    ```

13. Open each UI. Replace `localhost` with your Docker host's address for another LAN computer.

    | Service | UI |
    | --- | --- |
    | Sonarr | http://localhost:8989 |
    | Radarr | http://localhost:7878 |
    | Prowlarr | http://localhost:9696 |
    | Jellyseerr | http://localhost:5055 |
    | qBittorrent | http://localhost:8087 |

14. Get qBittorrent's temporary first-run password from its logs.

    ```sh
    docker compose logs qbittorrent
    ```

15. Set a permanent qBittorrent Web UI password.
16. Enable **Options → Web UI → Bypass authentication for clients on localhost** in qBittorrent. The hooks call `127.0.0.1:8087` without credentials. Keep authentication enabled for other clients. See the [official hook instructions](https://github.com/qdm12/gluetun-wiki/blob/main/setup/advanced/vpn-port-forwarding.md#qbittorrent-example).
17. Set qBittorrent's default save path to `/data/torrents`.
18. Set Sonarr's root folder to `/data/series`.
19. Set Radarr's root folder to `/data/movies`.
20. Add qBittorrent as a download client in Sonarr and Radarr. Use host `gluetun`, port `8087`, and your qBittorrent Web UI credentials.
21. Add indexers in Prowlarr.
22. Add Sonarr and Radarr under Prowlarr's **Settings → Apps**. Use `http://sonarr:8989`, `http://radarr:7878`, each application's API key, and `http://prowlarr:9696` as the Prowlarr URL.
23. Enable indexer sync for both applications in Prowlarr.
24. Connect Jellyseerr to the external media server through its setup UI. Use an address reachable from the container; `localhost` inside the container refers to the container itself.
25. Connect Jellyseerr to Sonarr and Radarr. Use their Compose service names, ports, API keys, and configured root folders.
26. Restart Gluetun after enabling local API access so the hooks run again.

    ```sh
    docker compose restart gluetun
    ```

Do not start qBittorrent separately from its VPN dependency. If you recreate Gluetun, recreate qBittorrent with it so they share the current namespace:

```sh
docker compose up -d --force-recreate gluetun qbittorrent
```

## Media layout

All three file-handling services mount `MEDIA_ROOT` at `/data`. Use these names and paths consistently to support imports and hardlinks on the same filesystem. No remote path mapping is needed.

```text
MEDIA_ROOT/
├── torrents/   # qBittorrent save path: /data/torrents
├── movies/     # Radarr root folder: /data/movies
└── series/     # Sonarr root folder: /data/series
```

Compose creates `sonarr/`, `radarr/`, `prowlarr/`, `qbittorrent/`, and `gluetun/data/` for application state. Create `jellyseerr/` before startup as shown above. These directories and `.env` are ignored by Git. Back them up privately. The hook scripts remain tracked and mount read-only inside Gluetun.

## Trust boundaries

Prowlarr, Sonarr, Radarr, and Jellyseerr use the default Compose network. They reach each other through service names. Their Internet traffic uses the host's normal connection. Jellyseerr also reaches the external media server at the address configured in its UI.

qBittorrent has no published ports of its own. It shares Gluetun's network namespace. Its Internet traffic exits through the VPN, and Gluetun's firewall acts as a kill switch if the tunnel goes down. Local UI/API connections remain available through port `8087` on Gluetun. The firewall permits this UI port; the VPN's forwarded peer port is managed separately by Gluetun. Do not disable the firewall or add broad firewall exceptions.

The hooks run inside Gluetun and contact only qBittorrent's local API at `127.0.0.1:8087`. The up hook sets the forwarded peer port, binds qBittorrent to the VPN interface, and disables random ports and UPnP. The down hook sets the listen port to zero and binds to loopback. Gluetun's firewall provides the network protection even if an API call fails. Check `docker compose logs gluetun` for hook failures.

The services are meant for a trusted LAN. Use application authentication. A reverse proxy can provide remote access; no proxy is included. Do not expose these UI ports directly to the Internet.

## Verification

Render the configuration locally, start the stack, and check the UI responses. A `200`, `302`, or `401` response confirms an HTTP server is responding. qBittorrent requires a healthy VPN and valid credentials before it starts.

```sh
docker compose config
docker compose up -d
docker compose ps
curl -s -o /dev/null -w 'Sonarr: %{http_code}\n' http://localhost:8989
curl -s -o /dev/null -w 'Radarr: %{http_code}\n' http://localhost:7878
curl -s -o /dev/null -w 'Prowlarr: %{http_code}\n' http://localhost:9696
curl -s -o /dev/null -w 'Jellyseerr: %{http_code}\n' http://localhost:5055
curl -s -o /dev/null -w 'qBittorrent: %{http_code}\n' http://localhost:8087
```

## Safe first change

Change `TZ`, `PUID`, or `PGID` in `.env` to match your host. Apply the change with `docker compose up -d`. Existing files must remain writable by the selected user and group. To avoid a host port conflict, change only the left side of a UI port mapping, such as `7879:7878`. Keep the internal ports unchanged; the hooks require qBittorrent on port `8087`.

Music support with Lidarr was retired before this repository was created. Add it with the same config and shared `/data` mount pattern if wanted.

## Optional unified PWA (`webapp/`)

An optional, responsive PWA (iPhone, iPad, and desktop) is included under `webapp/` without modifying or replacing any of the existing service UIs.

- **Library & playback:** Browse your Jellyfin library, Continue Watching, and two-way synced Favorites, with native HLS playback (iOS/iPadOS AVPlayer + macOS Safari + `hls.js` fallback) and Cast support (AirPlay, browser Remote Playback, and Jellyfin remote sessions).
- **Discover & request:** Search TMDB and request movies/series through Jellyseerr with quality and season selection.
- **Downloads:** Live qBittorrent transfer telemetry with pause, resume, top-priority, and remove actions.
- **System:** Live health checks and direct links to all stack UIs, storage usage, and optional color themes (defaults to a neutral dark palette).

Run it alongside the stack with the optional Compose overlay:

```sh
ARR_WEBAPP_PASSWORD=your-password docker compose -f docker-compose.yml -f docker-compose.webapp.yml up -d --build
```

Then open `http://localhost:5275` (or set `PUBLIC_HOST` / `JELLYFIN_URL` in `.env` as needed).
