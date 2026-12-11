// Works out what the sky is doing right now from the station's readings,
// helped by free model data (cloud cover, weather code) for the things a
// station can't measure: clouds, fog and snow.
//
// scenes: clear, partly, cloudy, rain, snow, storm, fog, wind
// (clear/partly get -day / -night suffixes for custom photos)

const fin = (v) => v !== undefined && v !== null && isFinite(v);

const WMO = {
  fog: [45, 48],
  drizzle: [51, 53, 55, 56, 57],
  rain: [61, 63, 65, 66, 67, 80, 81, 82],
  snow: [71, 73, 75, 77, 85, 86],
  storm: [95, 96, 99],
};
const is = (code, kind) => fin(code) && WMO[kind].includes(Number(code));

/** Rough clear-sky solar radiation (W/m²) for a sun elevation. */
export function clearSkySolar(elevDeg) {
  if (!fin(elevDeg) || elevDeg <= 0) return 0;
  const s = Math.sin(elevDeg * Math.PI / 180);
  return 1098 * s * Math.exp(-0.057 / s);
}

/**
 * d:   current station record (imperial)
 * ctx: { day: bool, sunElevation: deg, sky: { cloud_cover, weather_code } | null }
 */
export function classify(d, ctx = {}) {
  const day = ctx.day ?? true;
  const sky = ctx.sky || {};
  const code = fin(d?.weather_code) ? d.weather_code : sky.weather_code;
  const t = d?.tempf, wind = d?.windspeedmph ?? 0, gust = d?.windgustmph ?? 0;
  const rate = d?.hourlyrainin;
  const hasGauge = fin(rate);

  // Cloud fraction 0..1: model first, then the station's solar sensor in daylight.
  let cloud = fin(d?.cloud_cover) ? d.cloud_cover / 100 : fin(sky.cloud_cover) ? sky.cloud_cover / 100 : undefined;
  if (cloud === undefined && day && fin(d?.solarradiation) && ctx.sunElevation > 12) {
    const ratio = d.solarradiation / clearSkySolar(ctx.sunElevation);
    cloud = Math.min(1, Math.max(0, (0.95 - ratio) / 0.7));
  }
  if (cloud === undefined) cloud = 0.15;

  const out = (scene, label, intensity = 0) => ({ scene, label, intensity, cloud, day, wind, gust, winddir: d?.winddir });

  // Thunder: model code or lightning detected in the past hour.
  if (is(code, 'storm') || d?.lightning_hour > 0) { cloud = Math.max(cloud, 0.9); return out('storm', 'Thunderstorm', Math.max(0.5, Math.min(1, (rate || 0) / 0.5))); }

  const cold = fin(t) && t <= 34;
  if (hasGauge && rate > 0) {
    cloud = Math.max(cloud, 0.85);
    const i = Math.min(1, 0.2 + rate / 0.4);
    if (cold || is(code, 'snow')) return out('snow', rate >= 0.1 ? 'Heavy snow' : 'Snow', i);
    return out('rain', rate >= 0.3 ? 'Heavy rain' : rate >= 0.05 ? 'Rain' : 'Light rain', i);
  }
  // Tipping-bucket gauges don't register falling snow, so trust the model for it.
  if (is(code, 'snow') && (!fin(t) || t <= 38)) { cloud = Math.max(cloud, 0.9); return out('snow', 'Snow', [71, 85].includes(code) ? 0.35 : 0.7); }
  if (!hasGauge && (is(code, 'rain') || is(code, 'drizzle'))) {
    cloud = Math.max(cloud, 0.85);
    return out(cold ? 'snow' : 'rain', is(code, 'drizzle') ? 'Drizzle' : 'Rain', is(code, 'drizzle') ? 0.25 : 0.6);
  }

  const spread = fin(t) && fin(d?.dewPoint) ? t - d.dewPoint : 99;
  if (is(code, 'fog') || (d?.humidity >= 97 && spread <= 1.5 && wind < 6)) return out('fog', 'Fog', 0.7);

  if (wind >= 20 || gust >= 35) return out('wind', 'Windy', Math.min(1, wind / 40));

  if (cloud < 0.25) return out(day ? 'clear-day' : 'clear-night', day ? 'Sunny' : 'Clear');
  if (cloud < 0.7) return out(day ? 'partly-day' : 'partly-night', cloud < 0.45 ? (day ? 'Mostly sunny' : 'Mostly clear') : 'Partly cloudy');
  return out('cloudy', cloud > 0.9 ? 'Overcast' : 'Mostly cloudy');
}

/** Temperature word for the subtitle. */
export function feelWord(t) {
  if (!fin(t)) return '';
  if (t <= 20) return 'Frigid';
  if (t <= 35) return 'Cold';
  if (t <= 50) return 'Chilly';
  if (t <= 65) return 'Cool';
  if (t <= 78) return 'Mild';
  if (t <= 88) return 'Warm';
  return 'Hot';
}

/** Scene name used for a custom photo, with fallbacks. */
export function photoFor(cond, photos = {}) {
  const base = cond.scene.replace(/-(day|night)$/, '');
  const tries = [cond.scene, base];
  if (base === 'partly') tries.push(cond.day ? 'clear-day' : 'clear-night');
  tries.push('default');
  for (const k of tries) if (photos[k]) return photos[k];
  return null;
}
