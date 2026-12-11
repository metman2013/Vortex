#!/usr/bin/env node
// Vortex weather server: serves the dashboard, exposes a small JSON API,
// polls the Ambient Weather cloud and/or accepts uploads straight from the
// station on your LAN. No npm dependencies.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, publicConfig } from './lib/config.js';
import { normalizeRecord } from './lib/normalize.js';
import { AmbientClient } from './lib/ambient.js';
import { Store } from './lib/store.js';
import { demoDataset, demoConfig } from '../scripts/demo-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(process.env.WEB_ROOT || path.join(__dirname, '..', 'web'));
const VERSION = process.env.VORTEX_VERSION || 'dev';

const cfg = loadConfig();
const store = new Store(cfg);
await store.load();

const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------------------------------------------------------------- cloud poll
let ambient = null;
let lastError = null;
if (cfg.source === 'ambient' || cfg.source === 'both') {
  try {
    ambient = new AmbientClient(cfg.ambient);
  } catch (e) {
    console.error('[ambient]', e.message);
  }
}

async function pollAmbient() {
  if (!ambient) return;
  try {
    const dev = await ambient.device();
    store.station = { macAddress: '', info: dev.info };
    if (dev.lastData) store.add(normalizeRecord(dev.lastData), 'ambient');
    lastError = null;
    return dev;
  } catch (e) {
    lastError = e.message;
    log('[ambient] poll failed:', e.message);
  }
}

async function backfill(dev) {
  if (!ambient || !dev) return;
  try {
    const rows = await ambient.history(dev.macAddress, 288);
    if (Array.isArray(rows)) {
      store.backfill(rows.map(normalizeRecord));
      log(`[ambient] backfilled ${rows.length} records`);
    }
  } catch (e) {
    log('[ambient] backfill failed:', e.message);
  }
}

if (ambient) {
  const dev = await pollAmbient();
  // The API allows 1 request/second per key; space the backfill out.
  setTimeout(() => backfill(dev), 1500);
  setInterval(pollAmbient, cfg.ambient.pollSeconds * 1000).unref();
  log(`[ambient] polling every ${cfg.ambient.pollSeconds}s`);
}

// ---------------------------------------------------------------- demo mode
const isDemo = cfg.source === 'demo';
if (isDemo) {
  const seed = demoDataset();
  store.history = [];
  store.backfill(seed.history);
  store.add(seed.current, 'demo');
  setInterval(() => store.add(demoDataset().current, 'demo'), 60_000).unref();
  log('[demo] serving generated demo data');
}

setInterval(() => store.save().catch((e) => log('[store] save failed:', e.message)), 60_000).unref();

// ------------------------------------------------------------ local ingest
const acceptsLocal = cfg.source === 'local' || cfg.source === 'both';

function ingest(params) {
  const pass = params.PASSKEY || params.passkey || params.ID || '';
  if (cfg.ingestPasskey && pass !== cfg.ingestPasskey) return false;
  const rec = normalizeRecord(params);
  if (rec.tempf === undefined && rec.windspeedmph === undefined && rec.humidity === undefined) return false;
  store.add(rec, 'local');
  return true;
}

// ---------------------------------------------------------------- http
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function json(res, obj, status = 200) {
  send(res, status, JSON.stringify(obj), {
    'content-type': MIME['.json'],
    'cache-control': 'no-store',
    'access-control-allow-origin': cfg.corsOrigin,
  });
}

async function readBody(req, limit = 64 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error('body too large');
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(WEB_ROOT, '.' + rel);
  if (!file.startsWith(WEB_ROOT + path.sep)) return send(res, 403, 'Forbidden');
  try {
    const data = await fs.readFile(file);
    const ext = path.extname(file);
    send(res, 200, req.method === 'HEAD' ? undefined : data, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    });
  } catch {
    send(res, 404, 'Not found', { 'content-type': 'text/plain' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (req.method === 'OPTIONS') {
      return send(res, 204, undefined, {
        'access-control-allow-origin': cfg.corsOrigin,
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      });
    }

    // Station uploads: Ambient "Customized" (GET), Ecowitt (POST), Wunderground (GET).
    if (/^\/(data\/report\/?|weatherstation\/updateweatherstation\.php)$/.test(p)) {
      if (!acceptsLocal) return send(res, 403, 'local ingest disabled (set DATA_SOURCE=local or both)');
      const params = Object.fromEntries(url.searchParams);
      if (req.method === 'POST') Object.assign(params, Object.fromEntries(new URLSearchParams(await readBody(req))));
      const ok = ingest(params);
      return send(res, ok ? 200 : 400, ok ? 'success' : 'rejected', { 'content-type': 'text/plain' });
    }

    if (p === '/healthz') {
      const age = store.current ? Date.now() - store.current.dateutc : null;
      return json(res, { ok: true, version: VERSION, source: store.source, dataAgeSeconds: age && Math.round(age / 1000), lastError });
    }
    if (p === '/api/config.json') {
      const pub = publicConfig(cfg, store.station, store.current);
      if (isDemo) for (const [k, v] of Object.entries(demoConfig)) if (pub[k] === undefined || pub[k] === '' || pub[k] === 'Vortex Weather') pub[k] = v;
      return json(res, { ...pub, version: VERSION, mode: isDemo ? 'demo' : 'live' });
    }
    if (p === '/api/current.json') {
      return json(res, { data: store.current, updated: store.lastUpdate, source: store.source, error: store.current ? null : lastError });
    }
    if (p === '/api/history.json') {
      const hours = Math.min(cfg.historyHours, Math.max(1, Number(url.searchParams.get('hours')) || 24));
      return json(res, { data: store.historySince(hours) });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, p);
  } catch (e) {
    log('[http]', e.message);
    if (!res.headersSent) send(res, 500, 'Server error');
  }
});

server.listen(cfg.port, () => {
  log(`Vortex ${VERSION} listening on :${cfg.port} (source: ${cfg.source})`);
  if (acceptsLocal) log(`Station upload endpoint: http://<this-host>:${cfg.port}/data/report/`);
});

async function shutdown() {
  log('shutting down');
  await store.save().catch(() => {});
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
