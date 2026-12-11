// National Weather Service (US only, free, no key): alerts + forecast.
// Fails quietly outside the US.

import { iconFor } from './icons.js';

const API = 'https://api.weather.gov';
const fix = (n) => Number(n).toFixed(4);

async function get(url) {
  const res = await fetch(url, { headers: { accept: 'application/geo+json' } });
  if (!res.ok) throw new Error(`NWS ${res.status}`);
  return res.json();
}

export async function loadAlerts(lat, lon, container) {
  try {
    const j = await get(`${API}/alerts/active?point=${fix(lat)},${fix(lon)}`);
    const list = (j.features || []).map((f) => f.properties);
    container.replaceChildren(...list.map((a) => {
      const div = document.createElement('div');
      div.className = `alert ${a.severity || ''}`;
      const strong = document.createElement('strong'); strong.textContent = a.event;
      const span = document.createElement('span'); span.textContent = a.headline || '';
      const pre = document.createElement('pre'); pre.textContent = [a.description, a.instruction].filter(Boolean).join('\n\n'); pre.hidden = true;
      div.append(strong, span, pre);
      div.addEventListener('click', () => { pre.hidden = !pre.hidden; });
      return div;
    }));
    container.hidden = list.length === 0;
  } catch (e) {
    console.info('NWS alerts unavailable:', e.message);
  }
}

let forecastUrl = null;
export async function loadForecast(lat, lon, card, strip, fmt) {
  try {
    if (!forecastUrl) {
      const p = await get(`${API}/points/${fix(lat)},${fix(lon)}`);
      forecastUrl = p.properties?.forecast;
      if (!forecastUrl) throw new Error('no forecast for this point');
    }
    const f = await get(forecastUrl);
    const periods = (f.properties?.periods || []).slice(0, 12);
    strip.replaceChildren(...periods.map((p) => {
      const el = document.createElement('div');
      el.className = `fc${p.isDaytime ? '' : ' night'}`;
      el.title = p.detailedForecast || '';
      const tempF = p.temperatureUnit === 'C' ? p.temperature * 9 / 5 + 32 : p.temperature;
      const pop = p.probabilityOfPrecipitation?.value;
      el.innerHTML = `<div class="name"></div>${iconFor(p.shortForecast, p.isDaytime)}<div class="t">${fmt.fTempU(tempF)}</div><div class="desc"></div>${pop ? `<div class="pop">💧 ${pop}%</div>` : ''}`;
      el.querySelector('.name').textContent = p.name;
      el.querySelector('.desc').textContent = p.shortForecast;
      return el;
    }));
    card.hidden = periods.length === 0;
  } catch (e) {
    console.info('NWS forecast unavailable:', e.message);
    card.hidden = true;
  }
}
