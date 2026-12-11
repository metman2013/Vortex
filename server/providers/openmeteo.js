// Open-Meteo: no station needed. Model-based "virtual station" for any
// location, free and keyless (non-commercial use). https://open-meteo.com
import { getJSON } from '../lib/http.js';
import { normalizeRecord } from '../lib/normalize.js';
import { clean } from '../lib/convert.js';

const VARS = ['temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'dew_point_2m', 'precipitation', 'snowfall',
  'weather_code', 'cloud_cover', 'pressure_msl', 'surface_pressure', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m',
  'shortwave_radiation', 'uv_index', 'is_day'];

function rec(get, t) {
  return clean({
    dateutc: t,
    tempf: get('temperature_2m'), humidity: get('relative_humidity_2m'), feelsLike: get('apparent_temperature'), dewPoint: get('dew_point_2m'),
    hourlyrainin: get('precipitation'), weather_code: get('weather_code'), cloud_cover: get('cloud_cover'),
    baromrelin: get('pressure_msl') !== undefined ? get('pressure_msl') / 33.8639 : undefined,
    baromabsin: get('surface_pressure') !== undefined ? get('surface_pressure') / 33.8639 : undefined,
    windspeedmph: get('wind_speed_10m'), winddir: get('wind_direction_10m'), windgustmph: get('wind_gusts_10m'),
    solarradiation: get('shortwave_radiation'), uv: get('uv_index'),
  });
}

export function parseOpenMeteo(j, now = Date.now()) {
  const h = j.hourly || {};
  const times = (h.time || []).map((t) => t * 1000);
  const history = [];
  for (let i = 0; i < times.length; i++) {
    if (times[i] > now) break;
    history.push(normalizeRecord(rec((k) => h[k]?.[i] ?? undefined, times[i])));
  }
  // Daily rain = sum of hourly precipitation since local midnight.
  const offset = (j.utc_offset_seconds || 0) * 1000;
  const midnight = Math.floor((now + offset) / 86400e3) * 86400e3 - offset;
  const daily = history.filter((r) => r.dateutc >= midnight).reduce((s, r) => s + (r.hourlyrainin || 0), 0);
  for (const r of history) r.dailyrainin = undefined;
  const c = j.current || {};
  const current = normalizeRecord(rec((k) => c[k] ?? undefined, (c.time || now / 1000) * 1000));
  current.dailyrainin = Math.round(daily * 100) / 100;
  return { current, history: history.map((r) => clean(r)), timezone: j.timezone };
}

export default {
  id: 'openmeteo',
  label: 'Open-Meteo (no station)',
  pollSeconds: 600,
  env: ['LATITUDE', 'LONGITUDE'],
  configured: (env) => Boolean(env.LATITUDE && env.LONGITUDE),
  create(env) {
    if (!env.LATITUDE || !env.LONGITUDE) throw new Error('Open-Meteo needs LATITUDE and LONGITUDE');
    let cache = null;
    const load = async () => {
      const q = new URLSearchParams({
        latitude: env.LATITUDE, longitude: env.LONGITUDE, current: VARS.join(','), hourly: VARS.join(','),
        temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch', timeformat: 'unixtime',
        timezone: 'auto', past_days: 1, forecast_days: 1,
      });
      cache = parseOpenMeteo(await getJSON(`https://api.open-meteo.com/v1/forecast?${q}`, { label: 'Open-Meteo' }));
      return cache;
    };
    return {
      async current() {
        const d = await load();
        return { info: { name: 'Open-Meteo', location: 'Model data (no station)', latitude: Number(env.LATITUDE), longitude: Number(env.LONGITUDE), timezone: d.timezone }, record: d.current };
      },
      async history() { return (cache || (await load())).history; },
    };
  },
};
