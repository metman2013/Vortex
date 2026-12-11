// Things both the live server and the static snapshot need.
import fs from 'node:fs/promises';
import path from 'node:path';
import { getJSON } from './http.js';

export const SCENES = ['clear-day', 'clear-night', 'partly-day', 'partly-night', 'cloudy', 'rain', 'snow', 'storm', 'fog', 'wind'];
const IMG = /\.(jpe?g|png|webp|avif|gif)$/i;

/**
 * Finds custom background photos named after a scene, e.g. rain.jpg,
 * clear-night.webp. Returns { scene: 'backgrounds/file' }.
 */
export async function findBackgrounds(...dirs) {
  const found = {};
  for (const dir of dirs) {
    let files = [];
    try { files = await fs.readdir(dir); } catch { continue; }
    for (const f of files) {
      if (!IMG.test(f)) continue;
      const scene = path.basename(f, path.extname(f)).toLowerCase();
      if (SCENES.includes(scene) || scene === 'default') found[scene] = `backgrounds/${encodeURIComponent(f)}`;
    }
  }
  return found;
}

/** Looks up an IANA time zone for a location (Open-Meteo, free). */
export async function lookupTimezone(lat, lon) {
  if (!isFinite(lat) || !isFinite(lon)) return undefined;
  try {
    const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=1`, { label: 'timezone lookup', timeout: 8000 });
    return j?.timezone;
  } catch { return undefined; }
}
