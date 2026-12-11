// Vortex dashboard

import { makeFormatter, compassDir, beaufort, uvInfo, pm25ToAqi, aqiInfo, comfort, describe } from './units.js';
import { sparkline, TimeChart } from './charts.js';
import { Radar } from './radar.js';
import { sunTimes, isDaytime } from './sun.js';
import { loadAlerts, loadForecast } from './nws.js';

const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const env = window.VORTEX_ENV || {};
let apiBase = qs.get('api') || env.apiBase || 'api/';
if (!apiBase.endsWith('/')) apiBase += '/';

const state = { config: {}, current: null, updated: 0, history: [], fmt: makeFormatter('imperial'), tz: undefined, chart: 'temp', windAngle: null, avgAngle: null };

// ------------------------------------------------------------------ fetch
async function getJSON(name) {
  const res = await fetch(`${apiBase}${name}${name.includes('?') ? '&' : '?'}_=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return res.json();
}

// ------------------------------------------------------------------ helpers
const set = (id, text) => { const el = $(id); if (el) el.textContent = text; };
const fin = (v) => v !== undefined && v !== null && isFinite(v);
const dayKey = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: state.tz });
const timeStr = (d, opts = {}) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: state.tz, ...opts });

function ago(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return `${h} hr ago`;
}

function valueAt(history, msAgo, key) {
  if (!history.length) return undefined;
  const target = Date.now() - msAgo;
  let best = null;
  for (const r of history) if (fin(r[key]) && (!best || Math.abs(r.dateutc - target) < Math.abs(best.dateutc - target))) best = r;
  return best && Math.abs(best.dateutc - target) < 30 * 60e3 ? best[key] : undefined;
}

// ------------------------------------------------------------------ theme
function applyTheme() {
  const d = state.current;
  const lat = state.config.latitude, lon = state.config.longitude;
  const day = isDaytime(new Date(), lat, lon);
  // Temperature -> hue. Cold to mild stays in blues/teals (230 -> 185);
  // warm days switch to golds and corals (45 -> 5). Never lands on green.
  const t = fin(d?.tempf) ? Math.min(100, Math.max(0, d.tempf)) : 55;
  const hue = Math.round(t < 68 ? 230 - (t / 68) * 45 : 45 - ((t - 68) / 32) * 40);
  const root = document.documentElement.style;
  root.setProperty('--hue', hue);
  root.setProperty('--night', day ? 0 : 1);
  const pref = qs.get('theme') || state.config.theme || 'auto';
  const theme = pref === 'auto' ? 'dark' : pref; // ambient displays look best dark; "light" is opt-in
  document.documentElement.dataset.theme = theme;
  return day;
}

// ------------------------------------------------------------------ compass
function buildCompass() {
  const g = $('ticks');
  const ns = 'http://www.w3.org/2000/svg';
  for (let a = 0; a < 360; a += 10) {
    const major = a % 30 === 0;
    const r1 = major ? 80 : 84, r2 = 90;
    const rad = (a - 90) * Math.PI / 180;
    const l = document.createElementNS(ns, 'line');
    l.setAttribute('x1', 100 + r1 * Math.cos(rad)); l.setAttribute('y1', 100 + r1 * Math.sin(rad));
    l.setAttribute('x2', 100 + r2 * Math.cos(rad)); l.setAttribute('y2', 100 + r2 * Math.sin(rad));
    l.setAttribute('class', `tick${major ? ' major' : ''}`);
    g.appendChild(l);
  }
}

// Rotate along the shortest path so 350° -> 10° doesn't spin backwards.
function turn(prev, next) {
  if (prev === null) return next;
  const delta = ((((next - prev) % 360) + 540) % 360) - 180;
  return prev + delta;
}

// ------------------------------------------------------------------ render
function renderCurrent() {
  const d = state.current;
  const f = state.fmt;
  if (!d) return;
  const day = applyTheme();

  // Hero
  set('temp', f.fTemp(d.tempf));
  set('temp-unit', f.u.temp);
  set('feels', f.fTempU(d.feelsLike));
  set('dew', f.fTempU(d.dewPoint));
  set('hum-mini', fin(d.humidity) ? `${d.humidity}%` : '--');
  set('condition', describe(d, day));
  const t1h = valueAt(state.history, 3600e3, 'tempf');
  if (fin(t1h) && fin(d.tempf)) {
    const diff = f.temp(d.tempf) - f.temp(t1h);
    set('temp-trend', `${diff > 0 ? '+' : ''}${diff.toFixed(1)}°`);
  } else set('temp-trend', '--');

  const today = dayKey(Date.now());
  const temps = state.history.filter((r) => dayKey(r.dateutc) === today && fin(r.tempf)).map((r) => r.tempf);
  if (fin(d.tempf)) temps.push(d.tempf);
  set('hi', temps.length ? f.fTempU(Math.max(...temps)) : '--');
  set('lo', temps.length ? f.fTempU(Math.min(...temps)) : '--');

  // Wind
  set('wind-speed', f.fSpeed(d.windspeedmph));
  set('wind-unit', f.u.speed);
  set('wind-dir', fin(d.winddir) ? `${compassDir(d.winddir)} · ${Math.round(d.winddir)}°` : '--');
  set('wind-gust', fin(d.windgustmph) ? `${f.fSpeed(d.windgustmph)} ${f.u.speed}` : '--');
  set('wind-max', fin(d.maxdailygust) ? `${f.fSpeed(d.maxdailygust)} ${f.u.speed}` : '--');
  const b = beaufort(d.windspeedmph);
  set('wind-bft', `${b.n} · ${b.name}`);
  $('wind-arrow').style.display = fin(d.winddir) ? '' : 'none';
  if (fin(d.winddir)) {
    state.windAngle = turn(state.windAngle, d.winddir);
    $('wind-arrow').style.transform = `rotate(${state.windAngle + 180}deg)`; // arrow points where wind blows to
  }
  const avg = d.winddir_avg10m;
  $('wind-avg').style.display = fin(avg) ? '' : 'none';
  if (fin(avg)) { state.avgAngle = turn(state.avgAngle, avg); $('wind-avg').style.transform = `rotate(${state.avgAngle}deg)`; }

  // Humidity
  set('humidity', fin(d.humidity) ? Math.round(d.humidity) : '--');
  $('hum-arc').style.strokeDashoffset = 264 * (1 - (d.humidity || 0) / 100);
  set('comfort', `${comfort(d.tempf, d.dewPoint)} · dew ${f.fTempU(d.dewPoint)}`);

  // Pressure
  $('tile-pressure').hidden = !fin(d.baromrelin);
  $('tile-humidity').hidden = !fin(d.humidity);
  set('pressure', f.fPressure(d.baromrelin));
  set('pressure-unit', f.u.pressure);
  const p3 = valueAt(state.history, 3 * 3600e3, 'baromrelin');
  if (fin(p3) && fin(d.baromrelin)) {
    const dp = d.baromrelin - p3; // inHg over 3h
    const hpa = dp * 33.8639;
    const word = Math.abs(hpa) < 0.5 ? 'Steady' : hpa > 0 ? (hpa > 3 ? 'Rising fast' : 'Rising') : (hpa < -3 ? 'Falling fast' : 'Falling');
    set('pressure-trend-icon', Math.abs(hpa) < 0.5 ? '→' : hpa > 0 ? '↗' : '↘');
    const amt = f.system === 'metric' ? Math.abs(hpa).toFixed(1) : Math.abs(dp).toFixed(2);
    set('pressure-trend', `${word} · ${dp >= 0 ? '+' : '−'}${amt} in 3h`);
  } else { set('pressure-trend', 'Trend pending'); set('pressure-trend-icon', '·'); }

  // Rain
  document.querySelectorAll('.rain-unit').forEach((e) => { e.textContent = f.u.rain; });
  set('rain-today', f.fRain(d.dailyrainin));
  set('rain-rate', `${f.fRain(d.hourlyrainin)} ${f.u.rain}`);
  set('rain-event', f.fRain(d.eventrainin));
  set('rain-week', f.fRain(d.weeklyrainin));
  set('rain-month', f.fRain(d.monthlyrainin));
  set('rain-year', f.fRain(d.yearlyrainin));
  $('rain-fill').style.height = `${Math.min(100, ((d.dailyrainin || 0) / 2) * 100)}%`;
  $('tile-rain').hidden = !fin(d.dailyrainin) && !fin(d.hourlyrainin);
  rainFx(d.hourlyrainin || 0, d.tempf);

  // Sun & UV
  const uv = uvInfo(d.uv);
  set('uv', fin(d.uv) ? d.uv : '--');
  const uvl = $('uv-label'); uvl.textContent = uv.label; uvl.style.background = uv.color; uvl.style.color = '#0b1220';
  $('uv-marker').style.left = `${Math.min(100, ((d.uv || 0) / 11) * 100)}%`;
  set('solar', fin(d.solarradiation) ? Math.round(d.solarradiation) : '--');
  $('tile-sun').hidden = !fin(d.uv) && !fin(d.solarradiation) && !fin(state.config.latitude);

  // Indoor
  $('tile-indoor').hidden = !fin(d.tempinf);
  set('in-temp', f.fTempU(d.tempinf));
  set('in-hum', fin(d.humidityin) ? d.humidityin : '--');
  set('in-feels', f.fTempU(d.feelsLikein));

  // Air quality
  const aqi = fin(d.aqi_pm25) ? d.aqi_pm25 : pm25ToAqi(d.pm25);
  $('tile-air').hidden = !fin(aqi);
  if (fin(aqi)) {
    const ai = aqiInfo(aqi);
    set('aqi', aqi);
    const al = $('aqi-label'); al.textContent = ai.label; al.style.background = ai.color; al.style.color = '#0b1220';
    set('pm25', fin(d.pm25) ? d.pm25 : '--');
  }

  // Lightning
  $('tile-lightning').hidden = !fin(d.lightning_day);
  set('strikes', fin(d.lightning_day) ? d.lightning_day : '--');
  set('strike-dist', d.lightning_day > 0 ? `Last strike ${f.fDist(d.lightning_distance)} away` : 'No strikes nearby');

  document.title = `${f.fTemp(d.tempf)}${f.u.temp} · ${state.config.stationName || 'Vortex Weather'}`;
}

function renderSun() {
  const { latitude: lat, longitude: lon } = state.config;
  const s = sunTimes(new Date(), lat, lon);
  if (!s) return;
  set('sunrise', s.sunrise ? timeStr(s.sunrise) : '—');
  set('sunset', s.sunset ? timeStr(s.sunset) : '—');
}

function renderStatus() {
  const dot = $('live-dot');
  const mode = state.config.mode || 'live';
  if (!state.current) {
    dot.className = 'dot error';
    return;
  }
  const age = Date.now() - state.current.dateutc;
  const staleAfter = mode === 'snapshot' ? 45 * 60e3 : 10 * 60e3;
  dot.className = `dot ${age > staleAfter ? 'stale' : 'live'}`;
  const label = mode === 'demo' ? 'Demo data' : mode === 'snapshot' ? 'Station report' : 'Live';
  set('updated', `${label} · ${ago(age)}`);
}

function renderHistory() {
  const h = state.history;
  const f = state.fmt;
  sparkline($('spark-temp'), h.map((r) => f.temp(r.tempf)));
  sparkline($('spark-pressure'), h.map((r) => f.pressure(r.baromrelin)), { fill: false });
  renderChart();
}

const COLORS = { temp: '#fb923c', dew: '#38bdf8', feels: '#f472b6', wind: '#5eead4', gust: '#a78bfa', pressure: '#c4b5fd', rate: '#60a5fa', daily: '#67e8f9', solar: '#facc15', uv: '#f97316' };

function renderChart() {
  const h = state.history;
  const f = state.fmt;
  const times = h.map((r) => r.dateutc);
  const col = (k, conv = (v) => v) => h.map((r) => (fin(r[k]) ? conv(r[k]) : NaN));
  const tf = (v) => `${v.toFixed(0)}°`;
  const defs = {
    temp: [
      { label: 'Temperature', color: COLORS.temp, values: col('tempf', f.temp), fill: true, fmt: tf, tipFmt: (v) => `${v.toFixed(1)}${f.u.temp}` },
      { label: 'Dew point', color: COLORS.dew, values: col('dewPoint', f.temp), fmt: tf, tipFmt: (v) => `${v.toFixed(1)}${f.u.temp}` },
    ],
    wind: [
      { label: 'Wind', color: COLORS.wind, values: col('windspeedmph', f.speed), fill: true, zero: true, fmt: (v) => v.toFixed(0), tipFmt: (v) => `${v.toFixed(1)} ${f.u.speed}` },
      { label: 'Gust', color: COLORS.gust, values: col('windgustmph', f.speed), dash: [4, 4], zero: true, fmt: (v) => v.toFixed(0), tipFmt: (v) => `${v.toFixed(1)} ${f.u.speed}` },
    ],
    pressure: [
      { label: 'Pressure', color: COLORS.pressure, values: col('baromrelin', f.pressure), fill: true, fmt: (v) => v.toFixed(f.system === 'metric' ? 0 : 2), tipFmt: (v) => `${v.toFixed(f.system === 'metric' ? 1 : 2)} ${f.u.pressure}` },
    ],
    rain: [
      { label: 'Rate', color: COLORS.rate, values: col('hourlyrainin', f.rain), type: 'bar', zero: true, fmt: (v) => v.toFixed(2), tipFmt: (v) => `${v.toFixed(2)} ${f.u.rain}/hr` },
      { label: 'Daily total', color: COLORS.daily, values: col('dailyrainin', f.rain), axis: 'right', zero: true, fmt: (v) => v.toFixed(2), tipFmt: (v) => `${v.toFixed(2)} ${f.u.rain}` },
    ],
    solar: [
      { label: 'Solar', color: COLORS.solar, values: col('solarradiation'), fill: true, zero: true, fmt: (v) => v.toFixed(0), tipFmt: (v) => `${v.toFixed(0)} W/m²` },
      { label: 'UV index', color: COLORS.uv, values: col('uv'), axis: 'right', zero: true, fmt: (v) => v.toFixed(0), tipFmt: (v) => v.toFixed(0) },
    ],
  };
  const series = defs[state.chart];
  state.timeChart.set({ times, series });
  $('chart-legend').innerHTML = series.map((s) => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('');
}

// ------------------------------------------------------------------ rain effect
let rainAnim = null;
function rainFx(rateIn, tempF) {
  const canvas = $('rain-fx');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!rateIn || reduce) { if (rainAnim) { cancelAnimationFrame(rainAnim.raf); rainAnim = null; canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height); } return; }
  const snow = tempF <= 33;
  const count = Math.min(350, 60 + rateIn * 600);
  if (rainAnim && rainAnim.count === count && rainAnim.snow === snow) return;
  if (rainAnim) cancelAnimationFrame(rainAnim.raf);
  const ctx = canvas.getContext('2d');
  const drops = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.8 }));
  rainAnim = { count, snow };
  const frame = () => {
    canvas.width = innerWidth; canvas.height = innerHeight;
    ctx.strokeStyle = snow ? 'rgba(255,255,255,.55)' : 'rgba(170,210,255,.28)';
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.lineWidth = 1;
    for (const d of drops) {
      d.y += (snow ? 0.0015 : 0.012) * d.v; d.x += snow ? Math.sin(d.y * 20) * 0.0006 : -0.002 * d.v;
      if (d.y > 1) { d.y = -0.05; d.x = Math.random() * 1.1; }
      const x = d.x * canvas.width, y = d.y * canvas.height;
      if (snow) { ctx.beginPath(); ctx.arc(x, y, 1.6 * d.v, 0, 7); ctx.fill(); } else { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 14 * d.v); ctx.stroke(); }
    }
    rainAnim.raf = requestAnimationFrame(frame);
  };
  frame();
}

// ------------------------------------------------------------------ loops
async function refreshCurrent() {
  try {
    const j = await getJSON('current.json');
    if (j.data) { state.current = j.data; state.updated = j.updated; }
    renderCurrent();
  } catch (e) {
    console.warn(e.message);
  }
  renderStatus();
}

async function refreshHistory() {
  try {
    const j = await getJSON('history.json?hours=24');
    const cutoff = Date.now() - 24 * 3600e3;
    state.history = (j.data || []).filter((r) => r.dateutc >= cutoff);
    renderHistory();
    renderCurrent();
  } catch (e) {
    console.warn(e.message);
  }
}

function tickClock() {
  const now = new Date();
  set('clock-time', timeStr(now));
  set('clock-date', now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', timeZone: state.tz }));
  renderStatus();
}

function setUnits(system) {
  state.fmt = makeFormatter(system);
  localStorage.setItem('vortex-units', system);
  set('btn-units', system === 'metric' ? '°C' : '°F');
  renderCurrent();
  renderHistory();
  const { latitude: lat, longitude: lon, nwsForecast } = state.config;
  if (nwsForecast && fin(lat)) loadForecast(lat, lon, $('card-forecast'), $('forecast'), state.fmt);
}

// ------------------------------------------------------------------ boot
async function boot() {
  if (qs.has('kiosk')) {
    document.body.classList.add('kiosk');
    let t; const wake = () => { document.body.classList.remove('idle'); clearTimeout(t); t = setTimeout(() => document.body.classList.add('idle'), 3000); };
    addEventListener('mousemove', wake); wake();
  }
  buildCompass();

  try {
    state.config = await getJSON('config.json');
  } catch (e) {
    set('updated', `Cannot reach data source (${apiBase})`);
    $('live-dot').className = 'dot error';
    state.config = {};
  }
  const c = state.config;
  state.tz = c.timezone || undefined;
  try { if (state.tz) new Intl.DateTimeFormat([], { timeZone: state.tz }); } catch { state.tz = undefined; }
  set('station-name', c.stationName || 'Vortex Weather');
  set('station-tagline', c.tagline || '');
  if (Array.isArray(c.links) && c.links.length) {
    const fl = $('foot-links');
    for (const l of c.links) { const a = document.createElement('a'); a.href = l.url; a.textContent = l.label; a.rel = 'noopener'; fl.append(a, ' '); }
  }

  state.timeChart = new TimeChart($('chart'), $('chart-tip'), { timeZone: state.tz });
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
    state.chart = b.dataset.chart;
    renderChart();
  }));

  const units = qs.get('units') || localStorage.getItem('vortex-units') || c.units || 'imperial';
  state.fmt = makeFormatter(units);
  set('btn-units', units === 'metric' ? '°C' : '°F');
  $('btn-units').addEventListener('click', () => setUnits(state.fmt.system === 'metric' ? 'imperial' : 'metric'));
  $('btn-full').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()));

  tickClock();
  setInterval(tickClock, 1000);
  renderSun();
  setInterval(renderSun, 10 * 60e3);

  await refreshHistory();
  await refreshCurrent();
  const live = (c.mode || 'live') === 'live';
  setInterval(refreshCurrent, live ? 30e3 : 120e3);
  setInterval(refreshHistory, 5 * 60e3);

  // Radar
  const radarCfg = c.radar || { enabled: true };
  if (radarCfg.enabled === false) {
    $('card-radar').hidden = true;
  } else {
    new Radar({
      el: $('radar-map'), timeEl: $('radar-time'), barEl: $('radar-bar'), playBtn: $('radar-play'), playIcon: $('radar-play-icon'),
      expandBtn: $('radar-expand'), card: $('card-radar'), creditEl: $('radar-credit'), timeZone: state.tz,
    }).init({ lat: c.latitude, lon: c.longitude, zoom: radarCfg.zoom || 7, provider: radarCfg.provider, theme: document.documentElement.dataset.theme });
  }

  // NWS (US only)
  if (fin(c.latitude) && fin(c.longitude)) {
    if (c.nwsAlerts !== false) { loadAlerts(c.latitude, c.longitude, $('alerts')); setInterval(() => loadAlerts(c.latitude, c.longitude, $('alerts')), 5 * 60e3); }
    if (c.nwsForecast !== false) { loadForecast(c.latitude, c.longitude, $('card-forecast'), $('forecast'), state.fmt); setInterval(() => loadForecast(c.latitude, c.longitude, $('card-forecast'), $('forecast'), state.fmt), 30 * 60e3); }
  }
}

boot();
