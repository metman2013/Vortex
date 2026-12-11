// Normalizes weather records from the Ambient Weather cloud API and from
// local station uploads (Ambient "Customized" / Ecowitt / Wunderground
// protocols) into one shape. Canonical units are imperial, matching the
// Ambient Weather API field names; the browser converts for display.

const NUMERIC_ALIASES = {
  // Wunderground protocol
  baromin: 'baromrelin',
  rainin: 'hourlyrainin',
  dewptf: 'dewPoint',
  indoortempf: 'tempinf',
  indoorhumidity: 'humidityin',
  UV: 'uv',
  windgustmph_10m: 'windgustmph',
  // Ecowitt protocol
  rainratein: 'hourlyrainin',
  totalrainin: 'yearlyrainin',
  winddir_avg10m: 'winddir_avg10m',
  pm25_ch1: 'pm25',
  pm25_avg_24h_ch1: 'pm25_24h',
  lightning_num: 'lightning_day',
  lightning: 'lightning_distance',
  wh65batt: 'battout',
};

// Fields that are never weather values and must not be stored or exposed.
const PRIVATE_FIELDS = new Set([
  'PASSKEY', 'passkey', 'ID', 'PASSWORD', 'action', 'realtime', 'rtfreq',
  'stationtype', 'model', 'freq', 'runtime', 'interval', 'heap', 'key',
]);

export function dewPointF(tempF, rh) {
  if (!isFinite(tempF) || !isFinite(rh) || rh <= 0) return undefined;
  const t = (tempF - 32) * 5 / 9;
  const a = 17.625, b = 243.04;
  const g = Math.log(rh / 100) + (a * t) / (b + t);
  return round1(((b * g) / (a - g)) * 9 / 5 + 32);
}

export function feelsLikeF(tempF, rh, windMph) {
  if (!isFinite(tempF)) return undefined;
  if (tempF <= 50 && isFinite(windMph) && windMph > 3) {
    const v = Math.pow(windMph, 0.16);
    return round1(35.74 + 0.6215 * tempF - 35.75 * v + 0.4275 * tempF * v);
  }
  if (tempF >= 80 && isFinite(rh) && rh >= 40) {
    const T = tempF, R = rh;
    return round1(
      -42.379 + 2.04901523 * T + 10.14333127 * R - 0.22475541 * T * R -
      6.83783e-3 * T * T - 5.481717e-2 * R * R + 1.22874e-3 * T * T * R +
      8.5282e-4 * T * R * R - 1.99e-6 * T * T * R * R,
    );
  }
  return tempF;
}

function round1(n) { return Math.round(n * 10) / 10; }

function parseDate(v) {
  if (v === undefined || v === null || v === '' || v === 'now') return Date.now();
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
  const s = String(v).trim();
  if (/^\d+$/.test(s)) { const n = Number(s); return n < 1e12 ? n * 1000 : n; }
  // Station uploads send "YYYY-MM-DD HH:MM:SS" (UTC), often with '+' for space.
  const iso = s.replace('+', ' ').replace(' ', 'T');
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z');
  return isFinite(t) ? t : Date.now();
}

/**
 * Normalize one record. `raw` may be an Ambient API record or a flat map of
 * query/form params from a station upload.
 */
export function normalizeRecord(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (PRIVATE_FIELDS.has(k)) continue;
    if (k === 'dateutc' || k === 'date' || k === 'tz' || k === 'lastRain') continue;
    const key = NUMERIC_ALIASES[k] || k;
    const n = typeof v === 'number' ? v : Number(v);
    if (v !== '' && isFinite(n)) {
      if (out[key] === undefined) out[key] = n;
    }
  }
  out.dateutc = parseDate(raw?.dateutc ?? raw?.date);
  // Station clocks drift; never accept a reading from the future.
  if (out.dateutc > Date.now() + 60_000) out.dateutc = Date.now();
  if (raw?.tz) out.tz = String(raw.tz);
  if (raw?.lastRain) out.lastRain = String(raw.lastRain);

  if (out.dewPoint === undefined) out.dewPoint = dewPointF(out.tempf, out.humidity);
  if (out.feelsLike === undefined) out.feelsLike = feelsLikeF(out.tempf, out.humidity, out.windspeedmph);
  if (out.tempinf !== undefined && out.dewPointin === undefined) out.dewPointin = dewPointF(out.tempinf, out.humidityin);
  if (out.tempinf !== undefined && out.feelsLikein === undefined) out.feelsLikein = feelsLikeF(out.tempinf, out.humidityin, 0);

  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/** Keep only the fields the history charts need, to keep payloads small. */
export function slimForHistory(r) {
  const keep = ['dateutc', 'tempf', 'dewPoint', 'feelsLike', 'humidity', 'windspeedmph',
    'windgustmph', 'winddir', 'baromrelin', 'hourlyrainin', 'dailyrainin', 'solarradiation',
    'uv', 'tempinf', 'humidityin', 'pm25', 'aqi_pm25', 'cloud_cover', 'weather_code'];
  const o = {};
  for (const k of keep) if (r[k] !== undefined) o[k] = r[k];
  return o;
}
