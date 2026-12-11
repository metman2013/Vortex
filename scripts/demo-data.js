#!/usr/bin/env node
// Generates plausible fake station data so the dashboard can be previewed
// without a station. Used by `DATA_SOURCE=demo` and by the Pages workflow
// when no Ambient keys are configured.
// CLI: node scripts/demo-data.js [outDir]  -> writes <outDir>/api/*.json

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeRecord } from '../server/lib/normalize.js';

function reading(t) {
  const h = new Date(t).getUTCHours() + new Date(t).getUTCMinutes() / 60;
  const day = Math.cos(((h - 20) / 24) * 2 * Math.PI); // warmest ~3pm US Eastern
  const wobble = Math.sin(t / 1.7e6) * 0.8 + Math.sin(t / 5.3e5) * 0.3;
  const tempf = 48 + day * 9 + wobble;
  const humidity = Math.min(98, Math.max(25, 62 - day * 18 + wobble * 3));
  const windspeedmph = Math.max(0, 6 + Math.sin(t / 2.1e6) * 4 + Math.sin(t / 3.1e5) * 2);
  const solar = Math.max(0, Math.cos(((h - 17) / 12) * Math.PI) * 650); // local noon ~17 UTC
  return {
    dateutc: t,
    tempf: +tempf.toFixed(1),
    humidity: Math.round(humidity),
    windspeedmph: +windspeedmph.toFixed(1),
    windgustmph: +(windspeedmph * 1.6 + 1).toFixed(1),
    maxdailygust: 21.3,
    winddir: Math.round((250 + Math.sin(t / 4e6) * 40 + 360) % 360),
    winddir_avg10m: Math.round((250 + Math.sin(t / 4e6) * 35 + 360) % 360),
    baromrelin: +(30.02 + Math.sin(t / 2.2e7) * 0.12).toFixed(2),
    baromabsin: +(29.71 + Math.sin(t / 2.2e7) * 0.12).toFixed(2),
    hourlyrainin: 0, eventrainin: 0.12, dailyrainin: 0.04, weeklyrainin: 0.58, monthlyrainin: 1.37, yearlyrainin: 38.42,
    solarradiation: +solar.toFixed(1),
    uv: Math.round(solar / 110),
    tempinf: 69.4, humidityin: 41,
    pm25: 6, aqi_pm25: 25,
    lightning_day: 0,
    battout: 1,
  };
}

export function demoDataset(now = Date.now()) {
  const step = 5 * 60_000;
  const start = Math.floor(now / step) * step - 24 * 3600_000;
  const history = [];
  for (let t = start; t <= now; t += step) history.push(normalizeRecord(reading(t)));
  return { current: normalizeRecord(reading(now)), history };
}

export const demoConfig = {
  stationName: 'Vortex Demo Station',
  tagline: 'Demo data: connect your Ambient Weather station to go live',
  latitude: 40.71, longitude: -74.0, timezone: 'America/New_York', units: 'imperial',
  radar: { enabled: true, provider: 'rainviewer', zoom: 7 }, nwsAlerts: true, nwsForecast: true, theme: 'auto', links: [],
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const apiDir = path.join(path.resolve(process.argv[2] || 'web'), 'api');
  await fs.mkdir(apiDir, { recursive: true });
  const { current, history } = demoDataset();
  const now = Date.now();
  const cfg = { ...demoConfig };
  if (process.env.STATION_NAME) cfg.stationName = process.env.STATION_NAME;
  if (process.env.LATITUDE) cfg.latitude = Number(process.env.LATITUDE);
  if (process.env.LONGITUDE) cfg.longitude = Number(process.env.LONGITUDE);
  if (process.env.TIMEZONE) cfg.timezone = process.env.TIMEZONE;
  await fs.writeFile(path.join(apiDir, 'config.json'), JSON.stringify({ ...cfg, mode: 'demo', generated: now }));
  await fs.writeFile(path.join(apiDir, 'current.json'), JSON.stringify({ data: current, updated: now, source: 'demo' }));
  await fs.writeFile(path.join(apiDir, 'history.json'), JSON.stringify({ data: history }));
  console.log(`Demo data written to ${apiDir}`);
}
