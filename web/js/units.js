// Unit conversion and formatting. Data arrives in imperial units.

export const UNITS = {
  imperial: { temp: '°F', speed: 'mph', pressure: 'inHg', rain: 'in', dist: 'mi' },
  metric: { temp: '°C', speed: 'km/h', pressure: 'hPa', rain: 'mm', dist: 'km' },
};

export function makeFormatter(system) {
  const m = system === 'metric';
  const ok = (v) => v !== undefined && v !== null && isFinite(v);
  const fx = (v, d) => (ok(v) ? Number(v).toFixed(d) : '--');
  return {
    system, u: UNITS[m ? 'metric' : 'imperial'],
    temp: (f) => (ok(f) ? (m ? (f - 32) * 5 / 9 : f) : undefined),
    speed: (mph) => (ok(mph) ? (m ? mph * 1.609344 : mph) : undefined),
    pressure: (inhg) => (ok(inhg) ? (m ? inhg * 33.8639 : inhg) : undefined),
    rain: (inch) => (ok(inch) ? (m ? inch * 25.4 : inch) : undefined),
    dist: (mi) => (ok(mi) ? (m ? mi * 1.609344 : mi) : undefined),
    fTemp(f, d = 0) { return fx(this.temp(f), d); },
    fTempU(f) { return ok(f) ? `${this.fTemp(f)}°` : '--'; },
    fSpeed(mph, d = 0) { return fx(this.speed(mph), d); },
    fPressure(v) { return fx(this.pressure(v), m ? 1 : 2); },
    fRain(v) { return fx(this.rain(v), m ? 1 : 2); },
    fDist(v) { return ok(v) ? `${fx(this.dist(v), 0)} ${this.u.dist}` : '--'; },
  };
}

const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compassDir = (deg) => (isFinite(deg) ? DIRS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16] : '--');

const BFT = [1, 4, 8, 13, 19, 25, 32, 39, 47, 55, 64, 73];
const BFT_NAMES = ['Calm', 'Light air', 'Light breeze', 'Gentle breeze', 'Moderate breeze', 'Fresh breeze',
  'Strong breeze', 'Near gale', 'Gale', 'Strong gale', 'Storm', 'Violent storm', 'Hurricane'];
export function beaufort(mph) {
  if (!isFinite(mph)) return { n: '--', name: '--' };
  let n = BFT.findIndex((x) => mph < x);
  if (n === -1) n = 12;
  return { n, name: BFT_NAMES[n] };
}

export function uvInfo(uv) {
  if (!isFinite(uv)) return { label: '--', color: '#64748b' };
  if (uv < 3) return { label: 'Low', color: '#22c55e' };
  if (uv < 6) return { label: 'Moderate', color: '#eab308' };
  if (uv < 8) return { label: 'High', color: '#f97316' };
  if (uv < 11) return { label: 'Very high', color: '#ef4444' };
  return { label: 'Extreme', color: '#a855f7' };
}

// US EPA AQI from PM2.5 (µg/m³), 2024 breakpoints.
export function pm25ToAqi(pm) {
  if (!isFinite(pm)) return undefined;
  const bp = [[0, 9, 0, 50], [9.1, 35.4, 51, 100], [35.5, 55.4, 101, 150], [55.5, 125.4, 151, 200],
    [125.5, 225.4, 201, 300], [225.5, 500, 301, 500]];
  const c = Math.round(pm * 10) / 10;
  const r = bp.find(([lo, hi]) => c >= lo && c <= hi) || bp[bp.length - 1];
  return Math.round(((r[3] - r[2]) / (r[1] - r[0])) * (Math.min(c, 500) - r[0]) + r[2]);
}
export function aqiInfo(aqi) {
  if (!isFinite(aqi)) return { label: '--', color: '#64748b' };
  if (aqi <= 50) return { label: 'Good', color: '#22c55e' };
  if (aqi <= 100) return { label: 'Moderate', color: '#eab308' };
  if (aqi <= 150) return { label: 'Unhealthy (sensitive)', color: '#f97316' };
  if (aqi <= 200) return { label: 'Unhealthy', color: '#ef4444' };
  if (aqi <= 300) return { label: 'Very unhealthy', color: '#a855f7' };
  return { label: 'Hazardous', color: '#7f1d1d' };
}

export function comfort(tempF, dewF) {
  if (!isFinite(dewF)) return '—';
  if (dewF < 40) return 'Dry';
  if (dewF < 55) return 'Comfortable';
  if (dewF < 60) return 'Pleasant';
  if (dewF < 65) return 'Sticky';
  if (dewF < 70) return 'Humid';
  return 'Oppressive';
}

/** A short plain-language summary of conditions. */
export function describe(d, isDay) {
  if (!d) return '—';
  const t = d.tempf, w = d.windspeedmph ?? 0, g = d.windgustmph ?? 0;
  if (d.hourlyrainin >= 0.3) return t <= 33 ? 'Heavy snow or sleet' : 'Heavy rain';
  if (d.hourlyrainin > 0) return t <= 33 ? 'Wintry precipitation' : 'Raining';
  if (d.lightning_hour > 0) return 'Thunderstorms nearby';
  const parts = [];
  if (t <= 20) parts.push('Frigid');
  else if (t <= 35) parts.push('Cold');
  else if (t <= 50) parts.push('Chilly');
  else if (t <= 65) parts.push('Cool');
  else if (t <= 78) parts.push('Mild');
  else if (t <= 88) parts.push('Warm');
  else parts.push('Hot');
  if (g >= 35 || w >= 25) parts.push('& windy');
  else if (w >= 12) parts.push('& breezy');
  else if (isDay && d.solarradiation > 500) parts.push('& sunny');
  else if (isDay && d.solarradiation !== undefined && d.solarradiation < 120) parts.push('& gray');
  else if (w < 2) parts.push('& calm');
  return parts.join(' ');
}
