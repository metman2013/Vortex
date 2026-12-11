#!/usr/bin/env node
// Generates plausible fake station data so the dashboard can be previewed
// without a station. Used by `DATA_SOURCE=demo` and by the Pages workflow
// when no Ambient keys are configured.
// CLI: node scripts/demo-data.js [outDir]  -> writes <outDir>/api/*.json

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoDataset, demoConfig } from '../server/lib/demo.js';

export { demoDataset, demoConfig };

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
