// In-memory store of the latest reading plus a rolling history, persisted to
// a JSON file so restarts don't lose the charts.

import fs from 'node:fs/promises';
import path from 'node:path';
import { slimForHistory } from './normalize.js';

const MIN_SPACING_MS = 60_000; // one history point per minute at most

export class Store {
  constructor({ dataDir, historyHours }) {
    this.file = path.join(dataDir, 'history.json');
    this.dataDir = dataDir;
    this.maxAgeMs = historyHours * 3600_000;
    this.current = null;
    this.station = null;
    this.history = [];
    this.lastUpdate = 0;
    this.source = null;
    this.dirty = false;
  }

  async load() {
    try {
      const j = JSON.parse(await fs.readFile(this.file, 'utf8'));
      this.history = Array.isArray(j.history) ? j.history : [];
      this.current = j.current || null;
      this.station = j.station || null;
      this.lastUpdate = j.lastUpdate || 0;
      this.prune();
    } catch (e) {
      if (e.code !== 'ENOENT') console.warn('[store] could not read history:', e.message);
    }
  }

  async save() {
    if (!this.dirty) return;
    await fs.mkdir(this.dataDir, { recursive: true });
    const tmp = this.file + '.tmp';
    await fs.writeFile(tmp, JSON.stringify({
      current: this.current, station: this.station, lastUpdate: this.lastUpdate, history: this.history,
    }));
    await fs.rename(tmp, this.file);
    this.dirty = false;
  }

  prune() {
    const cutoff = Date.now() - this.maxAgeMs;
    this.history = this.history.filter((r) => r.dateutc >= cutoff).sort((a, b) => a.dateutc - b.dateutc);
  }

  /** Record a new reading. */
  add(record, source) {
    if (!record?.dateutc) return;
    // Local pushes arrive in order, so the newest upload is always current.
    if (!this.current || source === 'local' || record.dateutc >= this.current.dateutc) {
      this.current = record;
      this.lastUpdate = Date.now();
      this.source = source;
    }
    const last = this.history[this.history.length - 1];
    if (!last || record.dateutc - last.dateutc >= MIN_SPACING_MS) {
      this.history.push(slimForHistory(record));
      this.prune();
    }
    this.dirty = true;
  }

  /** Merge a batch of past records (e.g. backfill from the cloud API). */
  backfill(records) {
    const have = new Set(this.history.map((r) => r.dateutc));
    for (const r of records) if (!have.has(r.dateutc)) this.history.push(slimForHistory(r));
    this.prune();
    this.dirty = true;
  }

  historySince(hours) {
    const cutoff = Date.now() - hours * 3600_000;
    return this.history.filter((r) => r.dateutc >= cutoff);
  }
}
