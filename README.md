# Vortex

An ambient, wall-display-friendly weather dashboard for your personal
weather station (Ambient Weather, Ecowitt, Davis, Tempest, or anything that
reports to Weather Underground, or no station at all), with a live animated
sky that matches the weather, free radar, and NWS alerts and forecast.

Run it however suits you:

| Option | Best for | Data freshness |
| --- | --- | --- |
| [Docker](#docker) / [Portainer](#portainer) | home server, NAS, Raspberry Pi | live (30 s) |
| [Desktop app](#desktop-app-windows-macos-linux) | a Windows PC, Mac or Linux desktop; wall displays | live (30 s) |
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
- **Weather background**: an animated sky matching what's happening now (sun and moon at
  their real position and phase, stars, drifting clouds, rain, snow, lightning, fog, wind),
  or your own photos per condition ([how](web/backgrounds/README.md)). Visitors can switch
  to a temperature-coloured or plain background.
- °F/°C toggle, full-screen button, `?kiosk` mode for wall displays ([kiosk notes](deploy/kiosk.md))

No accounts or keys are needed for radar, maps or forecasts.

## Supported stations

Set `DATA_SOURCE` (or just fill in one provider's keys and it's picked automatically):

| `DATA_SOURCE` | Stations | What you need | History on start-up |
| --- | --- | --- | --- |
| `ambient` | Ambient Weather | API key + application key from [ambientweather.net/account](https://ambientweather.net/account) | 24 h |
| `ecowitt` | Ecowitt and Fine Offset rebrands (Froggit, Sainlogic, Misol…) | Application key, API key and MAC from [ecowitt.net](https://www.ecowitt.net) | 24 h |
| `wunderground` | **Any brand that uploads to Weather Underground** (AcuRite, La Crosse, Davis, WeeWX, Meteobridge…) | Free PWS API key from [wunderground.com/member/api-keys](https://www.wunderground.com/member/api-keys) + station ID | 24 h |
| `weatherlink` | Davis Vantage Pro2 / Vue via WeatherLink Live, Console or EnviroMonitor | v2 API key + secret and station ID from [weatherlink.com](https://www.weatherlink.com/account) | 24 h with WeatherLink Pro |
| `tempest` | WeatherFlow Tempest | Personal access token from [tempestwx.com/settings/tokens](https://tempestwx.com/settings/tokens) + station ID | 24 h |
| `openmeteo` | **No station needed**: model data for any location | `LATITUDE` and `LONGITUDE` | 24 h |
| `local` | Anything that can upload to a custom server (see below) | Nothing: no cloud, no keys | builds up as it runs |
| `demo` | Generated data | Nothing | 24 h |

### Local uploads (no cloud)

Many consoles and gateways can send readings straight to Vortex on your LAN.
Use `DATA_SOURCE=local`, or `LOCAL_INGEST=true` to combine with a cloud provider.

| Station / software | Setting | Value |
| --- | --- | --- |
| Ambient Weather (awnet app → *Customized*) | Protocol Ambient Weather, Path | `/data/report/?` |
| Ecowitt / Fine Offset (WS View Plus → *Customized*) | Protocol Ecowitt, Path | `/data/report/` |
| Anything that speaks the Weather Underground upload protocol (WeeWX, Cumulus, Meteobridge, many consoles) | Upload URL | `http://<vortex-host>:8080/weatherstation/updateweatherstation.php` |

Server/IP is the machine running Vortex, port `8080`, interval 16–60 s.
Set `INGEST_PASSKEY` to only accept uploads with that PASSKEY / station ID.

Adding another provider is one file in [`server/providers/`](server/providers/):
export `current()` and `history()` returning readings with Ambient-style field
names (`tempf`, `humidity`, `windspeedmph`, …) and register it in `index.js`.

All settings are in [`.env.example`](.env.example). Blank station name and
location fall back to what your provider has on file for the station. Published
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

## Portainer

Use [`deploy/portainer-stack.yml`](deploy/portainer-stack.yml): every setting
is an environment variable with a default, so it works from Portainer's form.

1. **Stacks → Add stack**, name it `vortex`.
2. Either paste the file into the **Web editor**, or pick **Repository** with
   `https://github.com/metman2013/Vortex` and compose path `deploy/portainer-stack.yml`
   (a private repo needs a GitHub token in Portainer's authentication fields).
3. Under **Environment variables** switch to *Advanced mode* and paste the lines you need
   from [`.env.example`](.env.example), e.g. `DATA_SOURCE=ambient`, your keys,
   `STATION_NAME=…`, `VORTEX_PORT=8080`.
4. **Deploy the stack** and open `http://<docker-host>:8080`.

The image comes from GitHub Container Registry (`ghcr.io/metman2013/vortex`),
built by the Docker workflow when `main` changes. While the repository is
private the image is private too: either make the package public (GitHub →
Packages → vortex → Package settings → Change visibility) or add `ghcr.io`
under Portainer **Registries** with your GitHub username and a token that has
`read:packages`. To update, use **Pull and redeploy** on the stack.

## Desktop app (Windows, macOS, Linux)

The same dashboard as a normal app: it runs the Vortex server inside the app,
so there is nothing else to install.

- Own window, plus a **tray icon** showing the current temperature. Closing the window
  keeps Vortex running so station uploads keep arriving.
- **Settings window** for picking your station type and keys (stored encrypted with the
  Windows/macOS key store), location, units, background and radar.
- Optional: start when you sign in, start minimised, open full screen for a wall display.
- **Accept uploads from my station on this network** turns the PC into the local
  receiver: point your station's Customized upload at the PC's address. Other
  devices on your network can open the dashboard too.
- First launch shows demo data with the setup screen open.

**Download:** run the **Desktop app** workflow from the Actions tab (or push a
tag like `v1.0.0` to publish a Release) and grab `Vortex-Weather-…-win-x64.exe`
(installer) or `…-portable.exe` (no install). The builds aren't code-signed,
so Windows SmartScreen will say "Windows protected your PC": choose
**More info → Run anyway**. macOS: right-click the app → **Open** the first time.

Run from source: `cd desktop && npm install && npm start`.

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
   - Secrets: your provider's keys, named as in [`.env.example`](.env.example)
     (e.g. `AMBIENT_API_KEY` + `AMBIENT_APPLICATION_KEY`, or `TEMPEST_TOKEN` + `TEMPEST_STATION_ID`)
   - Variables (all optional): `DATA_SOURCE`, `STATION_NAME`, `STATION_TAGLINE`, `LATITUDE`, `LONGITUDE`,
     `TIMEZONE`, `UNITS`, `RADAR_PROVIDER`, `RADAR_ZOOM`, `THEME`, `BACKGROUND`, `SKY_DATA`,
     `FOOTER_LINKS`, `PAGES_CNAME`, `REMOTE_API_URL`
3. Optional: commit background photos to `web/backgrounds/` ([naming](web/backgrounds/README.md)).
4. Run the **Pages** workflow (Actions tab). Without keys it publishes demo data.
   (`local` uploads need a running server, so they don't apply to Pages alone.)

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
| `GET/POST /data/report/`, `/weatherstation/updateweatherstation.php` | station uploads (Ambient / Ecowitt / WU protocols) |

## Credits

Sky conditions and the no-station option use [Open-Meteo](https://open-meteo.com/)
(free for non-commercial use). Radar © [RainViewer](https://www.rainviewer.com/) or NOAA NEXRAD via Iowa
Environmental Mesonet. Maps © [OpenStreetMap](https://www.openstreetmap.org/copyright)
contributors, © [CARTO](https://carto.com/attributions). Forecasts and alerts
from the [National Weather Service](https://www.weather.gov/). Map rendering by
[Leaflet](https://leafletjs.com/).

MIT licensed.
