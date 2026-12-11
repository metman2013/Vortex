#!/usr/bin/env node
// Builds a static snapshot of station data for GitHub Pages (or any static
// host). Writes <outDir>/api/{config,current,history}.json.
// Uses whichever provider DATA_SOURCE (or the credentials present) selects;
// with none configured it writes demo data instead.
// Usage: node scripts/snapshot.js [outDir]   (default: ./web)

import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig, publicConfig } from '../server/lib/config.js';
import { slimForHistory } from '../server/lib/normalize.js';
import { findBackgrounds, lookupTimezone } from '../server/lib/site.js';
import { PROVIDERS, resolveSource } from '../server/providers/index.js';
import { sleep } from '../server/lib/http.js';
import { demoDataset, demoConfig } from './demo-data.js';

const outDir = path.resolve(process.argv[2] || 'web');
const apiDir = path.join(outDir, 'api');
const cfg = loadConfig();
const write = (name, obj) => fs.writeFile(path.join(apiDir, name), JSON.stringify(obj));

async function main() {
  await fs.mkdir(apiDir, { recursive: true });
  const backgrounds = await findBackgrounds(path.join(outDir, 'backgrounds'));
  const src = resolveSource(process.env);
  const now = Date.now();
  const def = src.provider && PROVIDERS[src.provider];

  if (!def || !def.configured(process.env)) {
    if (def) console.warn(`::warning::${def.label} selected but ${def.env.join(', ')} not all set; publishing demo data`);
    else console.log('No weather provider configured; publishing demo data');
    const { current, history } = demoDataset(now);
    const pub = publicConfig(cfg, {}, { backgrounds });
    for (const [k, v] of Object.entries(demoConfig)) if (pub[k] === undefined || pub[k] === '' || pub[k] === 'Vortex Weather') pub[k] = v;
    await write('config.json', { ...pub, mode: 'demo', source: 'demo', generated: now });
    await write('current.json', { data: current, updated: now, source: 'demo' });
    await write('history.json', { data: history.map(slimForHistory) });
    return;
  }

  const api = def.create(process.env);
  const { info, record } = await api.current();
  if (!record) throw new Error(`${def.label} returned no current reading`);
  await sleep(1100); // be gentle with per-second rate limits
  let history = [];
  try { history = await api.history(); } catch (e) { console.warn(`History unavailable: ${e.message}`); }
  history = history.filter((r) => r?.dateutc && r.dateutc >= now - 26 * 3600e3).map(slimForHistory).sort((a, b) => a.dateutc - b.dateutc);

  const pub = publicConfig(cfg, info, { backgrounds });
  if (!pub.timezone) pub.timezone = (await lookupTimezone(pub.latitude, pub.longitude)) || '';
  await write('config.json', { ...pub, version: process.env.VORTEX_VERSION || 'pages', mode: 'snapshot', source: def.label, generated: now });
  await write('current.json', { data: record, updated: now, source: def.id });
  await write('history.json', { data: history });
  console.log(`${def.label}: snapshot written to ${apiDir} (${history.length} history points, latest ${new Date(record.dateutc).toISOString()})`);
}

main().catch((e) => {
  console.error('Snapshot failed:', e.message);
  process.exit(1);
});
