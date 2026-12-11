// Sunrise / sunset (NOAA solar position approximation). Returns Date objects.

const rad = Math.PI / 180;

export function sunTimes(date, lat, lon) {
  if (!isFinite(lat) || !isFinite(lon)) return null;
  // Use the calendar day at the station's longitude (local solar time).
  const solar = new Date(date.getTime() + (lon / 360) * 86400000);
  const ms = Date.UTC(solar.getUTCFullYear(), solar.getUTCMonth(), solar.getUTCDate(), 12);
  const J = ms / 86400000 + 2440587.5;
  const n = Math.round(J - 2451545.0 + 0.0008);
  const Jstar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * Jstar) % 360;
  const C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const L = (M + C + 180 + 102.9372) % 360;
  const Jtransit = 2451545.0 + Jstar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
  const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
  const toDate = (j) => new Date((j - 2440587.5) * 86400000);
  if (cosH > 1) return { polar: 'night', noon: toDate(Jtransit) };
  if (cosH < -1) return { polar: 'day', noon: toDate(Jtransit) };
  const H = Math.acos(cosH) / rad;
  return { sunrise: toDate(Jtransit - H / 360), sunset: toDate(Jtransit + H / 360), noon: toDate(Jtransit) };
}

export function isDaytime(now, lat, lon) {
  const s = sunTimes(now, lat, lon);
  if (!s) { const h = now.getHours(); return h >= 7 && h < 19; }
  if (s.polar) return s.polar === 'day';
  return now >= s.sunrise && now < s.sunset;
}
