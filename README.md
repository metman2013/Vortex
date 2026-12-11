# Vortex

An ambient, wall-display-friendly dashboard for **Ambient Weather** stations
(and other stations that upload with the Ecowitt or Wunderground protocol),
with free animated radar, NWS alerts and forecast.

Run it however suits you:

| Option | Best for | Data freshness |
| --- | --- | --- |
| [Docker](#docker) | home server, NAS, Raspberry Pi | live (30 s) |
| [Linux VM / bare metal](#linux-vm-or-bare-metal) | Proxmox, LXC, any Debian/Ubuntu/Fedora/Alpine box | live (30 s) |
| [GitHub Pages](#github-pages) | free public site on your own domain | ~10 min snapshots, or live from your server |

## What's on the screen

- **Big current temperature**, feels-like, today's high/low, 24 h sparkline, 1 h change
- **Wind compass** with an animated arrow, 10-minute average, gusts, max gust, Beaufort scale
- **Animated radar**: [RainViewer](https://www.rainviewer.com/) (worldwide) or NOAA NEXRAD via [IEM](https://mesonet.agron.iastate.edu/) (US)
- Humidity and dew-point comfort, pressure with 3 h trend, rain totals (rate, today, event, week, month, year)
- Sun & UV with sunrise and sunset, indoor conditions, air quality (PM2.5 → AQI), lightning (shown only if your station reports them)
- Interactive 24 h charts: temperature/dew point, wind/gust, pressure, rain, solar/UV
- **NWS alerts banner and forecast** (US locations)
- Background colour follows the temperature and dims at night; rain or snow animates while it's falling
- °F/°C toggle, full-screen button, `?kiosk` mode for wall displays ([kiosk notes](deploy/kiosk.md))

No accounts or keys are needed for radar, maps or forecasts.

## Getting your station's data in

Pick one with `DATA_SOURCE`:

- **`ambient`** — polls the Ambient Weather cloud. Create an API key and an
  application key at <https://ambientweather.net/account> and set
  `AMBIENT_API_KEY` and `AMBIENT_APPLICATION_KEY`. History is back-filled
  from the cloud on start-up.
- **`local`** — no cloud. In the **awnet** app (or WS View for Ecowitt
  consoles) open *Customized* server settings and enter:
  - Server/IP: the address of the machine running Vortex
  - Port: `8080`
  - Path: `/data/report/?` (Ambient protocol) or `/data/report/` (Ecowitt protocol)
  - Interval: 16–60 s

  Wunderground-protocol uploads to `/weatherstation/updateweatherstation.php` work too.
  Set `INGEST_PASSKEY` to only accept uploads with that PASSKEY / station ID.
- **`both`** — cloud and local together.
- **`demo`** — generated data, to try it out.

All settings are in [`.env.example`](.env.example). Blank station name and
location fall back to what's saved on your Ambient account. Published
coordinates are rounded to about 1 km (`COORD_PRECISION`).

## Docker

```bash
git clone https://github.com/metman2013/Vortex && cd Vortex
cp .env.example .env        # add your keys
docker compose up -d        # http://<host>:8080
```

Or without compose:

```bash
docker run -d --name vortex --restart unless-stopped -p 8080:8080 \
  -e AMBIENT_API_KEY=... -e AMBIENT_APPLICATION_KEY=... \
  -v vortex-data:/data ghcr.io/metman2013/vortex:latest
```

Images are built for `amd64` and `arm64` (Raspberry Pi 4/5) by
[`.github/workflows/docker.yml`](.github/workflows/docker.yml).

## Linux VM or bare metal

One-line installer (Debian, Ubuntu, Fedora, Alpine, Arch; Node.js 18+ is
installed if missing):

```bash
curl -fsSL https://raw.githubusercontent.com/metman2013/Vortex/main/deploy/install.sh | sudo bash
```

- Runs as a hardened `systemd` service (`vortex`) from `/opt/vortex`
- Config: `/etc/vortex/vortex.env`, then `sudo systemctl restart vortex`
- History: `/var/lib/vortex`
- Flags: `--docker` (use Docker instead), `--demo`, `--port 8081`, `--ref <branch>`, `--uninstall`
- Re-run the same command to update.

**New VM in one step:** boot Ubuntu/Debian with
[`deploy/cloud-init.yaml`](deploy/cloud-init.yaml) as user-data (Proxmox
cloud-init, virt-manager, LXD, Multipass, any cloud):

```bash
multipass launch --name vortex --cloud-init deploy/cloud-init.yaml
```

## GitHub Pages

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) publishes the
dashboard to Pages and refreshes your station's data every ~10 minutes
(GitHub runs scheduled jobs on a best-effort basis, so gaps happen). Your
keys stay in repository secrets; the browser only gets the JSON snapshot.

1. Fork or use this repo. **Settings → Pages → Source: GitHub Actions.**
2. **Settings → Secrets and variables → Actions**
   - Secrets: `AMBIENT_API_KEY`, `AMBIENT_APPLICATION_KEY` (optional `AMBIENT_MAC_ADDRESS`)
   - Variables (all optional): `STATION_NAME`, `STATION_TAGLINE`, `LATITUDE`, `LONGITUDE`,
     `TIMEZONE`, `UNITS`, `RADAR_PROVIDER`, `RADAR_ZOOM`, `THEME`, `FOOTER_LINKS`,
     `PAGES_CNAME`, `REMOTE_API_URL`
3. Run the **Pages** workflow (Actions tab). Without keys it publishes demo data.

### Custom domain (e.g. `weather.kd2yfy.net`)

1. At your DNS provider add a `CNAME` record: `weather` → `<your-github-user>.github.io`
2. **Settings → Pages → Custom domain**: `weather.kd2yfy.net`, then tick **Enforce HTTPS** once the certificate is issued.
3. Optionally set the `PAGES_CNAME` variable to the same name.

### Live data on Pages

Want the public site to update every 30 s instead of every 10 min? Run Vortex
at home (Docker or VM), expose it over HTTPS (e.g. a Cloudflare Tunnel or a
reverse proxy), set `CORS_ORIGIN=https://weather.kd2yfy.net` on the server,
and set the repo variable `REMOTE_API_URL` to `https://<your-server>/api/`.

## Development

```bash
npm run demo   # http://localhost:8080 with generated data
npm test
```

No npm dependencies: the server uses only Node's standard library and the
front end is plain ES modules (Leaflet is vendored in `web/vendor`).

### API

| Endpoint | |
| --- | --- |
| `GET /api/config.json` | station name, location, display options |
| `GET /api/current.json` | latest reading (Ambient field names, imperial units) |
| `GET /api/history.json?hours=24` | readings at ≥1-minute spacing |
| `GET /healthz` | health and data age |
| `GET/POST /data/report/` | station uploads (Ambient / Ecowitt) |

## Credits

Radar © [RainViewer](https://www.rainviewer.com/) or NOAA NEXRAD via Iowa
Environmental Mesonet. Maps © [OpenStreetMap](https://www.openstreetmap.org/copyright)
contributors, © [CARTO](https://carto.com/attributions). Forecasts and alerts
from the [National Weather Service](https://www.weather.gov/). Map rendering by
[Leaflet](https://leafletjs.com/).

MIT licensed.
