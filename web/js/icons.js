// Minimal line-art weather icons, chosen from a forecast phrase.

const S = 'fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const sun = `<circle cx="24" cy="24" r="8" stroke="#fbbf24" ${S}/><g stroke="#fbbf24" ${S}><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M11.3 36.7l3.5-3.5M33.2 14.8l3.5-3.5"/></g>`;
const moon = `<path d="M30 8a14 14 0 1 0 10 22A12 12 0 0 1 30 8z" stroke="#c4b5fd" ${S}/>`;
const cloud = (dy = 0, c = '#cbd5e1') => `<path transform="translate(0 ${dy})" d="M15 34h19a7 7 0 0 0 0-14 10 10 0 0 0-19-2 8 8 0 0 0 0 16z" stroke="${c}" ${S}/>`;
const rain = `<g stroke="#60a5fa" ${S}><path d="M17 38l-2 5M24 38l-2 5M31 38l-2 5"/></g>`;
const snow = `<g stroke="#e0f2fe" ${S}><path d="M17 40h.01M24 42h.01M31 40h.01M20 45h.01M28 45h.01" stroke-width="3"/></g>`;
const bolt = `<path d="M25 34l-4 7h6l-4 7" stroke="#facc15" ${S}/>`;
const fog = `<g stroke="#94a3b8" ${S}><path d="M10 38h28M14 43h20"/></g>`;
const wind = `<g stroke="#a5f3fc" ${S}><path d="M8 20h22a5 5 0 1 0-5-5M8 28h30a5 5 0 1 1-5 5M8 36h14"/></g>`;

const wrap = (inner) => `<svg viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;

export function iconFor(text = '', day = true) {
  const t = text.toLowerCase();
  const sky = day ? sun : moon;
  if (/thunder|t-storm/.test(t)) return wrap(cloud(-6) + bolt);
  if (/snow|flurr|sleet|ice|freezing/.test(t)) return wrap(cloud(-6) + snow);
  if (/rain|shower|drizzle/.test(t)) return wrap((/chance|slight|isolated|scattered/.test(t) ? `<g transform="translate(10 -8) scale(.6)">${sky}</g>` : '') + cloud(-6) + rain);
  if (/fog|haze|smoke|mist/.test(t)) return wrap(cloud(-8) + fog);
  if (/wind|breez|blustery/.test(t)) return wrap(wind);
  if (/mostly cloudy|overcast|^cloudy/.test(t)) return wrap(cloud());
  if (/partly|mostly sunny|mostly clear|few clouds/.test(t)) return wrap(`<g transform="translate(8 -6) scale(.7)">${sky}</g>` + cloud(4));
  return wrap(sky);
}
