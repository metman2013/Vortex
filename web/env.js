// Where the dashboard loads its data from. Relative "api/" works for both
// the Docker/VM server (live API) and GitHub Pages (static snapshot files).
// To point a static copy at your self-hosted server instead, set apiBase to
// its public URL, e.g. "https://weather-api.example.com/api/".
// You can also override it per visit with ?api=https://host/api/
window.VORTEX_ENV = {
  apiBase: 'api/',
};
