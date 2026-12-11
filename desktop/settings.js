// Settings window logic.
const PROVIDERS = {
  '': { label: 'Choose…', help: '' },
  ambient: {
    label: 'Ambient Weather', link: 'https://ambientweather.net/account',
    help: 'Create an API key and an application key on your Ambient Weather account page.',
    fields: [['AMBIENT_API_KEY', 'API key', true], ['AMBIENT_APPLICATION_KEY', 'Application key', true], ['AMBIENT_MAC_ADDRESS', 'Station MAC (only if you have several)']],
  },
  ecowitt: {
    label: 'Ecowitt (and Froggit, Sainlogic, Misol…)', link: 'https://www.ecowitt.net',
    help: 'On ecowitt.net open User → Private center for the keys; the MAC is in your device list.',
    fields: [['ECOWITT_APPLICATION_KEY', 'Application key', true], ['ECOWITT_API_KEY', 'API key', true], ['ECOWITT_MAC', 'Device MAC / IMEI']],
  },
  wunderground: {
    label: 'Weather Underground (any brand that uploads to WU)', link: 'https://www.wunderground.com/member/api-keys',
    help: 'Works with AcuRite, La Crosse, Davis, WeeWX, Meteobridge and more. Get a free API key from your WU account.',
    fields: [['WU_API_KEY', 'API key', true], ['WU_STATION_ID', 'Station ID (e.g. KNYNEWYO123)']],
  },
  weatherlink: {
    label: 'Davis WeatherLink', link: 'https://www.weatherlink.com/account',
    help: 'On weatherlink.com choose Account → Generate v2 Key.',
    fields: [['WEATHERLINK_API_KEY', 'API key', true], ['WEATHERLINK_API_SECRET', 'API secret', true], ['WEATHERLINK_STATION_ID', 'Station ID']],
  },
  tempest: {
    label: 'WeatherFlow Tempest', link: 'https://tempestwx.com/settings/tokens',
    help: 'Create a personal access token in the Tempest web app. The station ID is in the station’s URL.',
    fields: [['TEMPEST_TOKEN', 'Access token', true], ['TEMPEST_STATION_ID', 'Station ID']],
  },
  openmeteo: { label: 'No station: forecast-model data for my location', help: 'Free, no account. Enter your latitude and longitude below.' },
  local: { label: 'Local uploads only (no cloud)', help: 'Your station sends readings straight to this computer. Turn on the network option below.' },
  demo: { label: 'Demo data', help: 'Generated data, for trying Vortex out.' },
};

const $ = (s) => document.querySelector(s);
const form = $('#form');
let state;

function renderSource(value) {
  const p = PROVIDERS[value] || PROVIDERS[''];
  const help = $('#source-help');
  help.textContent = p.help || '';
  if (p.link) {
    const a = document.createElement('a'); a.href = '#'; a.textContent = ' Open ' + new URL(p.link).hostname;
    a.addEventListener('click', (e) => { e.preventDefault(); window.vortex.openExternal(p.link); });
    help.append(a);
  }
  const box = $('#provider-fields');
  box.replaceChildren(...(p.fields || []).map(([name, label, secret]) => {
    const l = document.createElement('label');
    l.textContent = label;
    const i = document.createElement('input');
    i.name = name; i.type = secret ? 'password' : 'text'; i.autocomplete = 'off'; i.spellcheck = false;
    i.value = state.env[name] || '';
    i.required = !/MAC_ADDRESS$/.test(name);
    l.append(i);
    return l;
  }));
  if (value === 'local') $('#lan').checked = true;
  renderLan();
}

function renderLan() {
  const on = $('#lan').checked;
  const port = form.PORT.value || state.port || 8080;
  const el = $('#lan-help');
  el.replaceChildren();
  if (!on) { el.textContent = 'Off: the dashboard is only reachable from this computer.'; return; }
  el.append('In your station’s app (awnet, WS View Plus…) choose Customized upload and enter:');
  const addrs = state.lan.length ? state.lan : ['<this computer’s IP>'];
  for (const ip of addrs) {
    const div = document.createElement('div');
    const s = document.createElement('span'); s.className = 'upload';
    s.textContent = `Server ${ip}  ·  Port ${port}  ·  Path /data/report/`;
    div.append(s); el.append(div);
  }
  if (state.platform === 'win32') el.append('Windows will ask to allow Vortex through the firewall: allow it on private networks. ');
  el.append('Other devices on your network can open the dashboard at http://' + addrs[0] + ':' + port);
}

function fill() {
  for (const el of form.elements) {
    if (!el.name) continue;
    const [scope, key] = el.name.startsWith('desktop.') ? ['desktop', el.name.slice(8)] : ['env', el.name];
    const v = state[scope][key];
    if (el.type === 'checkbox') el.checked = v === undefined || v === '' ? el.dataset.default === 'true' : v === true || v === 'true';
    else if (v !== undefined) el.value = v;
  }
}

function collect() {
  const env = { ...state.env }, desktop = { ...state.desktop };
  for (const el of form.elements) {
    if (!el.name) continue;
    const scope = el.name.startsWith('desktop.') ? desktop : env;
    const key = el.name.replace(/^desktop\./, '');
    if (el.type === 'checkbox') scope[key] = scope === desktop ? el.checked : String(el.checked);
    else scope[key] = el.value.trim();
  }
  // Drop keys for providers that aren't selected, so they don't linger.
  for (const [id, p] of Object.entries(PROVIDERS)) if (id !== env.DATA_SOURCE) for (const [name] of p.fields || []) delete env[name];
  return { env, desktop };
}

function validate({ env }) {
  if (!env.DATA_SOURCE) return 'Choose where your weather data comes from.';
  if (env.DATA_SOURCE === 'openmeteo' && (!env.LATITUDE || !env.LONGITUDE)) return 'Enter your latitude and longitude for model data.';
  for (const k of ['LATITUDE', 'LONGITUDE']) if (env[k] && !isFinite(Number(env[k]))) return `${k.toLowerCase()} must be a number.`;
  if (env.PORT && !(Number(env.PORT) > 0 && Number(env.PORT) < 65536)) return 'Port must be between 1 and 65535.';
  if (env.TIMEZONE) { try { new Intl.DateTimeFormat('en', { timeZone: env.TIMEZONE }); } catch { return 'Unknown time zone. Use a name like America/New_York, or leave it blank.'; } }
  return null;
}

function showError(msg) { const e = $('#error'); e.textContent = msg || ''; e.hidden = !msg; if (msg) e.scrollIntoView({ behavior: 'smooth' }); }

async function save(data) {
  const err = validate(data);
  if (err) return showError(err);
  showError('');
  await window.vortex.saveSettings(data);
}

(async () => {
  state = await window.vortex.getSettings();
  $('#version').textContent = `Version ${state.version} · dashboard on port ${state.port ?? '—'}`;
  $('#first-run').hidden = state.exists;
  if (state.serverError) showError(`The server could not start: ${state.serverError}`);
  if (state.platform === 'linux') $('#login-row').hidden = true;
  $('#encrypt-help').textContent = state.canEncrypt
    ? 'API keys are stored encrypted with your operating system’s key store.'
    : 'Your operating system has no key store available, so API keys are stored in plain text in the app’s settings file.';

  const sel = $('#source');
  for (const [id, p] of Object.entries(PROVIDERS)) sel.append(new Option(p.label, id));
  fill();
  sel.value = state.env.DATA_SOURCE || (state.exists ? 'local' : '');
  renderSource(sel.value);

  sel.addEventListener('change', () => renderSource(sel.value));
  $('#lan').addEventListener('change', renderLan);
  form.PORT.addEventListener('input', renderLan);
  $('#open-bg').addEventListener('click', (e) => { e.preventDefault(); window.vortex.openBackgrounds(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); save(collect()); });
  $('#demo').addEventListener('click', () => { const d = collect(); d.env.DATA_SOURCE = 'demo'; save(d); });
})();
