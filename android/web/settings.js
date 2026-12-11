// Vortex for Android: settings screen. Same choices as the desktop app,
// minus what a phone can't do (station uploads on the network, port, tray).
const PROVIDERS = Object.fromEntries(Object.entries(window.VORTEX_PROVIDERS).filter(([id]) => id !== 'local'));
const bridge = window.VortexAndroid;
const $ = (s) => document.querySelector(s);
const form = $('#form');
let state;

function renderSource(value) {
  const p = PROVIDERS[value] || PROVIDERS[''];
  const help = $('#source-help');
  help.textContent = p.help || '';
  if (p.link) {
    const a = document.createElement('a'); a.href = p.link; a.textContent = ' Open ' + new URL(p.link).hostname;
    help.append(a); // opens in the browser
  }
  $('#provider-fields').replaceChildren(...(p.fields || []).map(([name, label, secret]) => {
    const l = document.createElement('label');
    l.textContent = label;
    const i = document.createElement('input');
    i.name = name; i.type = secret ? 'password' : 'text'; i.autocomplete = 'off'; i.spellcheck = false;
    i.autocapitalize = 'off';
    i.value = state.env[name] || '';
    i.required = !/MAC_ADDRESS$/.test(name);
    l.append(i);
    return l;
  }));
}

const scopeOf = (name) => (name.startsWith('android.') ? ['android', name.slice(8)] : ['env', name]);

function fill() {
  for (const el of form.elements) {
    if (!el.name) continue;
    const [scope, key] = scopeOf(el.name);
    const v = state[scope][key];
    if (el.type === 'checkbox') el.checked = v === undefined || v === '' ? el.dataset.default === 'true' : v === true || v === 'true';
    else if (v !== undefined && v !== '') el.value = v;
  }
}

function collect() {
  const out = { env: { ...state.env }, android: { ...state.android } };
  for (const el of form.elements) {
    if (!el.name) continue;
    const [scope, key] = scopeOf(el.name);
    if (el.type === 'checkbox') out[scope][key] = scope === 'android' ? el.checked : String(el.checked);
    else out[scope][key] = el.value.trim();
  }
  for (const [id, p] of Object.entries(window.VORTEX_PROVIDERS)) if (id !== out.env.DATA_SOURCE) for (const [name] of p.fields || []) delete out.env[name];
  return out;
}

function validate({ env }) {
  if (!env.DATA_SOURCE) return 'Choose where your weather data comes from.';
  if (env.DATA_SOURCE === 'openmeteo' && (!env.LATITUDE || !env.LONGITUDE)) return 'Enter your latitude and longitude for model data.';
  for (const k of ['LATITUDE', 'LONGITUDE']) if (env[k] && !isFinite(Number(env[k]))) return `${k.toLowerCase()} must be a number.`;
  if (env.TIMEZONE) { try { new Intl.DateTimeFormat('en', { timeZone: env.TIMEZONE }); } catch { return 'Unknown time zone. Use a name like America/New_York, or leave it blank.'; } }
  return null;
}

function showError(msg) { const e = $('#error'); e.textContent = msg || ''; e.hidden = !msg; if (msg) e.scrollIntoView({ behavior: 'smooth' }); }

function save(data) {
  const err = validate(data);
  if (err) return showError(err);
  showError('');
  bridge.saveSettings(JSON.stringify(data)); // the app then reopens the dashboard
}

state = bridge ? JSON.parse(bridge.getSettings()) : { exists: false, env: {}, android: {}, version: 'dev' };
state.android ||= {};
$('#version').textContent = `Version ${state.version}`;
$('#first-run').hidden = state.exists;
$('#cancel').hidden = !state.exists;

const sel = $('#source');
for (const [id, p] of Object.entries(PROVIDERS)) sel.append(new Option(p.label, id));
fill();
sel.value = PROVIDERS[state.env.DATA_SOURCE] ? state.env.DATA_SOURCE : '';
renderSource(sel.value);

sel.addEventListener('change', () => renderSource(sel.value));
form.addEventListener('submit', (e) => { e.preventDefault(); save(collect()); });
$('#demo').addEventListener('click', () => { const d = collect(); d.env.DATA_SOURCE = 'demo'; save(d); });
$('#cancel').addEventListener('click', () => bridge.closeSettings());
