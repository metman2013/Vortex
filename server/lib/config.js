// Reads configuration from environment variables. Only fields returned by
// publicConfig() are ever sent to the browser.

function num(v, d) { const n = Number(v); return v !== undefined && v !== '' && isFinite(n) ? n : d; }
function bool(v, d) { return v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v); }

export function loadConfig(env = process.env) {
  return {
    port: num(env.PORT, 8080),
    dataDir: env.DATA_DIR || './data',
    source: (env.DATA_SOURCE || (env.AMBIENT_API_KEY ? 'ambient' : 'local')).toLowerCase(), // ambient | local | both
    ambient: {
      apiKey: env.AMBIENT_API_KEY || '',
      applicationKey: env.AMBIENT_APPLICATION_KEY || '',
      macAddress: env.AMBIENT_MAC_ADDRESS || '',
      pollSeconds: Math.max(30, num(env.AMBIENT_POLL_SECONDS, 60)),
    },
    ingestPasskey: env.INGEST_PASSKEY || '',
    historyHours: Math.min(168, Math.max(6, num(env.HISTORY_HOURS, 48))),
    corsOrigin: env.CORS_ORIGIN || '*',
    public: {
      stationName: env.STATION_NAME || '',
      tagline: env.STATION_TAGLINE || '',
      latitude: num(env.LATITUDE, undefined),
      longitude: num(env.LONGITUDE, undefined),
      timezone: env.TIMEZONE || env.TZ || '',
      units: (env.UNITS || 'imperial').toLowerCase(), // imperial | metric
      radar: {
        enabled: bool(env.RADAR_ENABLED, true),
        provider: (env.RADAR_PROVIDER || 'rainviewer').toLowerCase(), // rainviewer | nexrad
        zoom: num(env.RADAR_ZOOM, 7),
      },
      nwsAlerts: bool(env.NWS_ALERTS, true),
      nwsForecast: bool(env.NWS_FORECAST, true),
      theme: (env.THEME || 'auto').toLowerCase(),
      // Decimal places of lat/lon shown publicly (2 ≈ 1 km). Radar/forecast don't need more.
      coordPrecision: Math.min(5, Math.max(0, num(env.COORD_PRECISION, 2))),
      links: (env.FOOTER_LINKS || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
        const [label, url] = s.split('|');
        return url ? { label, url } : { label: s, url: s };
      }),
    },
  };
}

/** Station info merged with config, safe for the browser. */
export function publicConfig(cfg, station, current) {
  const p = structuredClone(cfg.public);
  const loc = station?.info?.coords;
  if (p.latitude === undefined && loc?.coords?.lat !== undefined) p.latitude = loc.coords.lat;
  if (p.longitude === undefined && loc?.coords?.lon !== undefined) p.longitude = loc.coords.lon;
  if (!p.stationName) p.stationName = station?.info?.name || 'Vortex Weather';
  if (!p.tagline && loc?.location) p.tagline = loc.location;
  if (!p.timezone && current?.tz) p.timezone = current.tz;
  if (p.elevation === undefined && loc?.elevation !== undefined) p.elevation = Math.round(loc.elevation);
  const f = 10 ** p.coordPrecision;
  if (p.latitude !== undefined) p.latitude = Math.round(p.latitude * f) / f;
  if (p.longitude !== undefined) p.longitude = Math.round(p.longitude * f) / f;
  delete p.coordPrecision;
  return p;
}
