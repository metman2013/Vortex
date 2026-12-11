// Weather Underground PWS API. Works for any station brand that uploads to
// Weather Underground (Davis, AcuRite, La Crosse, Ambient, Ecowitt, WeeWX...).
// Key: https://www.wunderground.com/member/api-keys (free for PWS owners)
import { getJSON } from '../lib/http.js';
import { normalizeRecord } from '../lib/normalize.js';
import { clean } from '../lib/convert.js';

const BASE = 'https://api.weather.com/v2/pws/observations';

export function parseWuCurrent(o) {
  const i = o.imperial || {};
  return normalizeRecord(clean({
    dateutc: (o.epoch ? o.epoch * 1000 : Date.parse(o.obsTimeUtc)) || Date.now(),
    tempf: i.temp, dewPoint: i.dewpt, humidity: o.humidity,
    feelsLike: i.temp >= 80 ? i.heatIndex : i.temp <= 50 ? i.windChill : i.temp,
    windspeedmph: i.windSpeed, windgustmph: i.windGust, winddir: o.winddir,
    baromrelin: i.pressure, hourlyrainin: i.precipRate, dailyrainin: i.precipTotal,
    solarradiation: o.solarRadiation, uv: o.uv,
  }));
}

export function parseWuHistory(list = []) {
  return list.map((o) => {
    const i = o.imperial || {};
    return normalizeRecord(clean({
      dateutc: (o.epoch ? o.epoch * 1000 : Date.parse(o.obsTimeUtc)),
      tempf: i.tempAvg, dewPoint: i.dewptAvg, humidity: o.humidityAvg,
      windspeedmph: i.windspeedAvg, windgustmph: i.windgustHigh, winddir: o.winddirAvg,
      baromrelin: i.pressureMax, hourlyrainin: i.precipRate, dailyrainin: i.precipTotal,
      solarradiation: o.solarRadiationHigh, uv: o.uvHigh,
    }));
  });
}

export default {
  id: 'wunderground',
  label: 'Weather Underground PWS',
  pollSeconds: 120, // free keys allow 1,500 calls/day
  env: ['WU_API_KEY', 'WU_STATION_ID'],
  configured: (env) => Boolean(env.WU_API_KEY && env.WU_STATION_ID),
  create(env) {
    const q = (path) => `${BASE}/${path}?${new URLSearchParams({ stationId: env.WU_STATION_ID, format: 'json', units: 'e', numericPrecision: 'decimal', apiKey: env.WU_API_KEY })}`;
    return {
      async current() {
        const j = await getJSON(q('current'), { label: 'Weather Underground' });
        const o = j?.observations?.[0];
        if (!o) throw new Error('Weather Underground: station has no recent observations');
        return {
          info: { name: o.stationID, location: [o.neighborhood, o.country].filter(Boolean).join(', '), latitude: o.lat, longitude: o.lon },
          record: parseWuCurrent(o),
        };
      },
      async history() {
        const j = await getJSON(q('all/1day'), { label: 'Weather Underground' });
        return parseWuHistory(j?.observations);
      },
    };
  },
};
