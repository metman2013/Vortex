// WeatherFlow Tempest (swd.weatherflow.com REST API).
// Token: https://tempestwx.com/settings/tokens   Station ID: shown in the Tempest app/web URL.
import { getJSON } from '../lib/http.js';
import { normalizeRecord } from '../lib/normalize.js';
import { cToF, msToMph, mbToInHg, mmToIn, kmToMi, seaLevelMb, clean } from '../lib/convert.js';

const BASE = 'https://swd.weatherflow.com/swd/rest';

// Station observations are returned in metric by default.
export function parseTempestStation(j) {
  const o = j?.obs?.[0];
  if (!o) return null;
  return normalizeRecord(clean({
    dateutc: o.timestamp * 1000,
    tempf: cToF(o.air_temperature), humidity: o.relative_humidity,
    feelsLike: cToF(o.feels_like), dewPoint: cToF(o.dew_point),
    windspeedmph: msToMph(o.wind_avg), windgustmph: msToMph(o.wind_gust), winddir: o.wind_direction,
    baromrelin: mbToInHg(o.sea_level_pressure), baromabsin: mbToInHg(o.station_pressure ?? o.barometric_pressure),
    hourlyrainin: mmToIn(o.precip !== undefined ? o.precip * 60 : o.precip_accum_last_1hr),
    dailyrainin: mmToIn(o.precip_accum_local_day),
    solarradiation: o.solar_radiation, uv: o.uv,
    lightning_day: o.lightning_strike_count_last_3hr, lightning_hour: o.lightning_strike_count_last_1hr,
    lightning_distance: kmToMi(o.lightning_strike_last_distance),
  }));
}

// obs_st arrays from /observations/device/{id}
export function parseTempestDevice(j, elevationM) {
  const rows = j?.obs || [];
  return rows.map((a) => {
    const slp = seaLevelMb(a[6], elevationM, a[7]);
    return normalizeRecord(clean({
      dateutc: a[0] * 1000, windspeedmph: msToMph(a[2]), windgustmph: msToMph(a[3]), winddir: a[4],
      baromrelin: mbToInHg(slp), tempf: cToF(a[7]), humidity: a[8], uv: a[10], solarradiation: a[11],
      hourlyrainin: mmToIn(a[12] !== null && a[12] !== undefined ? a[12] * (60 / (a[17] || 1)) : undefined),
      dailyrainin: mmToIn(a[18]),
    }));
  });
}

export default {
  id: 'tempest',
  label: 'WeatherFlow Tempest',
  pollSeconds: 60,
  env: ['TEMPEST_TOKEN', 'TEMPEST_STATION_ID'],
  configured: (env) => Boolean(env.TEMPEST_TOKEN && env.TEMPEST_STATION_ID),
  create(env) {
    const id = encodeURIComponent(env.TEMPEST_STATION_ID);
    const url = (path, params = {}) => `${BASE}/${path}?${new URLSearchParams({ token: env.TEMPEST_TOKEN, ...params })}`;
    let info = null, deviceId = null;
    return {
      async current() {
        const j = await getJSON(url(`observations/station/${id}`), { label: 'Tempest' });
        info = { name: j?.public_name || j?.station_name, latitude: j?.latitude, longitude: j?.longitude, elevation: j?.elevation, timezone: j?.timezone };
        return { info, record: parseTempestStation(j) };
      },
      async history() {
        if (!deviceId) {
          const s = await getJSON(url(`stations/${id}`), { label: 'Tempest' });
          const st = s?.stations?.[0];
          deviceId = st?.devices?.find((d) => d.device_type === 'ST')?.device_id;
          if (info && info.elevation === undefined) info.elevation = st?.station_meta?.elevation;
          if (!deviceId) return [];
        }
        const end = Math.floor(Date.now() / 1000);
        const j = await getJSON(url(`observations/device/${deviceId}`, { time_start: end - 86400, time_end: end }), { label: 'Tempest' });
        // 1-minute data: keep every 5th point.
        return parseTempestDevice(j, info?.elevation).filter((_, i) => i % 5 === 0);
      },
    };
  },
};
