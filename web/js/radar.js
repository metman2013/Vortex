// Animated radar using free sources:
//  - RainViewer (global): https://www.rainviewer.com/api.html
//  - NEXRAD composite via Iowa Environmental Mesonet (contiguous US, no key)
// RADAR_PROVIDER=auto (default) picks NEXRAD inside the US and RainViewer elsewhere.
// Base map: CARTO dark/light tiles with OpenStreetMap data.

/* global L */

const BASE = {
  dark: 'https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png',
  darkLabels: 'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png',
  light: 'https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png',
  lightLabels: 'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png',
};

async function rainviewerFrames() {
  const res = await fetch('https://api.rainviewer.com/public/weather-maps.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`RainViewer ${res.status}`);
  const j = await res.json();
  const frames = [...(j.radar?.past || []), ...(j.radar?.nowcast || [])];
  return frames.map((f) => ({
    time: f.time * 1000,
    // Free tier: 256px tiles, color scheme 2, smoothing on, snow on, native zoom <= 7.
    url: `${j.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`,
    maxNativeZoom: 7,
    forecast: (j.radar?.nowcast || []).includes(f),
  }));
}

// IEM's NEXRAD composite covers the contiguous United States.
export function inNexradCoverage(lat, lon) {
  return isFinite(lat) && isFinite(lon) && lat >= 24 && lat <= 50 && lon >= -125 && lon <= -66;
}

// 'auto' (the default) uses keyless NOAA NEXRAD inside its coverage and
// RainViewer everywhere else.
export function pickRadarProvider(provider, lat, lon) {
  const p = String(provider || 'auto').toLowerCase();
  if (p === 'nexrad' || p === 'rainviewer') return p;
  return inNexradCoverage(lat, lon) ? 'nexrad' : 'rainviewer';
}

function nexradFrames() {
  // IEM keeps 5-minute composites for the last 50 minutes.
  const now = Date.now();
  const base = Math.floor(now / 300e3) * 300e3;
  const frames = [];
  for (let m = 50; m >= 5; m -= 5) {
    const mm = String(m).padStart(2, '0');
    frames.push({ time: base - m * 60e3, url: `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913-m${mm}m/{z}/{x}/{y}.png`, maxNativeZoom: 12 });
  }
  frames.push({ time: base, url: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png', maxNativeZoom: 12 });
  return frames;
}

export class Radar {
  constructor({ el, timeEl, barEl, playBtn, playIcon, expandBtn, card, creditEl, timeZone }) {
    Object.assign(this, { el, timeEl, barEl, playBtn, playIcon, expandBtn, card, creditEl, timeZone });
    this.layers = [];
    this.idx = 0;
    this.playing = true;
  }

  init({ lat, lon, zoom = 7, provider = 'auto', theme = 'dark' }) {
    if (typeof L === 'undefined') { this.el.textContent = 'Map library failed to load.'; return; }
    this.provider = pickRadarProvider(provider, lat, lon);
    this.canUseNexrad = inNexradCoverage(lat, lon);
    const center = isFinite(lat) && isFinite(lon) ? [lat, lon] : [39.8, -98.6];
    this.map = L.map(this.el, {
      zoomControl: false, attributionControl: true, scrollWheelZoom: false, worldCopyJump: true,
      maxZoom: 10, minZoom: 3,
    }).setView(center, isFinite(lat) ? zoom : 4);
    L.control.zoom({ position: 'topright' }).addTo(this.map);
    const light = theme === 'light';
    this.base = L.tileLayer(light ? BASE.light : BASE.dark, { subdomains: 'abcd', maxZoom: 19 }).addTo(this.map);
    this.map.createPane('labels').style.zIndex = 450;
    this.map.getPane('labels').style.pointerEvents = 'none';
    this.labels = L.tileLayer(light ? BASE.lightLabels : BASE.darkLabels, { subdomains: 'abcd', pane: 'labels', maxZoom: 19 }).addTo(this.map);

    if (isFinite(lat)) {
      L.marker(center, { icon: L.divIcon({ className: '', html: '<div class="station-pin"></div>', iconSize: [14, 14] }), interactive: false }).addTo(this.map);
    }
    this.updateCredit();

    this.playBtn.addEventListener('click', () => this.toggle());
    this.expandBtn.addEventListener('click', () => {
      this.card.classList.toggle('expanded');
      this.map.scrollWheelZoom[this.card.classList.contains('expanded') ? 'enable' : 'disable']();
      setTimeout(() => this.map.invalidateSize(), 50);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.card.classList.contains('expanded')) this.expandBtn.click(); });
    new ResizeObserver(() => this.map.invalidateSize()).observe(this.el);

    this.refresh();
    setInterval(() => this.refresh(), 5 * 60e3);
    this.loop();
  }

  updateCredit() {
    if (!this.creditEl) return;
    const nexrad = this.provider === 'nexrad';
    this.creditEl.textContent = nexrad ? 'NOAA NEXRAD via IEM' : 'RainViewer';
    this.creditEl.href = nexrad ? 'https://mesonet.agron.iastate.edu/' : 'https://www.rainviewer.com/';
  }

  setTheme(theme) {
    if (!this.map) return;
    const light = theme === 'light';
    this.base.setUrl(light ? BASE.light : BASE.dark);
    this.labels.setUrl(light ? BASE.lightLabels : BASE.darkLabels);
  }

  async refresh() {
    let frames;
    try {
      frames = this.provider === 'nexrad' ? nexradFrames() : await rainviewerFrames();
    } catch (e) {
      console.warn('radar:', e.message);
      // RainViewer down or refusing requests: switch to NEXRAD where it covers the station.
      if (this.provider === 'rainviewer' && this.canUseNexrad) {
        this.provider = 'nexrad';
        this.updateCredit();
        frames = nexradFrames();
      } else {
        this.timeEl.textContent = '· unavailable';
        return;
      }
    }
    const old = this.layers;
    this.layers = frames.map((f) => ({
      ...f,
      layer: L.tileLayer(f.url, { opacity: 0, maxNativeZoom: f.maxNativeZoom, maxZoom: 10, zIndex: 300, tileSize: 256, crossOrigin: true }).addTo(this.map),
    }));
    // Remove old layers once the new ones have had a moment to load.
    setTimeout(() => old.forEach((o) => this.map.removeLayer(o.layer)), 3000);
    const firstForecast = this.layers.findIndex((l) => l.forecast);
    this.idx = Math.max(0, (firstForecast > 0 ? firstForecast : this.layers.length) - 1);
    this.show(this.idx);
  }

  show(i) {
    if (!this.layers.length) return;
    this.layers.forEach((l, j) => l.layer.setOpacity(j === i ? 0.75 : 0));
    const f = this.layers[i];
    const t = new Date(f.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: this.timeZone || undefined });
    this.timeEl.textContent = `· ${t}${f.forecast ? ' (forecast)' : ''}`;
    this.barEl.style.width = `${((i + 1) / this.layers.length) * 100}%`;
  }

  toggle() {
    this.playing = !this.playing;
    this.playIcon.setAttribute('d', this.playing ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z');
  }

  loop() {
    this.playIcon.setAttribute('d', 'M7 5h4v14H7zM13 5h4v14h-4z');
    const tick = () => {
      if (this.playing && this.layers.length) {
        this.idx = (this.idx + 1) % this.layers.length;
        this.show(this.idx);
      }
      const last = this.idx === this.layers.length - 1;
      setTimeout(tick, last ? 2000 : 550);
    };
    setTimeout(tick, 1500);
  }
}
