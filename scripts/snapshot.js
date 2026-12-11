#!/usr/bin/env node
// Builds a static snapshot of station data for GitHub Pages (or any static
// host). Writes <outDir>/api/{config,current,history}.json.
// Usage: node scripts/snapshot.js [outDir]   (default: ./web)

import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig, publicConfig } from '../server/lib/config.js';
import { normalizeRecord, slimForHistory } from '../server/lib/normalize.js';
import { AmbientClient } from '../server/lib/ambient.js';

const outDir = path.resolve(process.argv[2] || 'web');
const apiDir = path.join(outDir, 'api');
const cfg = loadConfig();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await fs.mkdir(apiDir, { recursive: true });
  const client = new AmbientClient(cfg.ambient);
  const dev = await client.device();
  await sleep(1100); // Ambient API: max 1 request per second
  const rows = await client.history(dev.macAddress, 288);

  const current = normalizeRecord(dev.lastData);
  const history = (Array.isArray(rows) ? rows : []).map(normalizeRecord).map(slimForHistory)
    .sort((a, b) => a.dateutc - b.dateutc);
  const now = Date.now();

  const write = (name, obj) => fs.writeFile(path.join(apiDir, name), JSON.stringify(obj));
  await write('config.json', { ...publicConfig(cfg, dev, current), version: process.env.VORTEX_VERSION || 'pages', mode: 'snapshot', generated: now });
  await write('current.json', { data: current, updated: now, source: 'snapshot' });
  await write('history.json', { data: history });
  console.log(`Snapshot written to ${apiDir}: ${history.length} history points, latest ${new Date(current.dateutc).toISOString()}`);
}

main().catch((e) => {
  console.error('Snapshot failed:', e.message);
  process.exit(1);
});
