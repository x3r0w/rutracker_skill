const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { URLSearchParams } = require('url');
const RutrackerApi = require('rutracker-api');

// Load .env from the skill root so scripts work without `source .env`.
// Real environment variables always win over file values.
function loadEnvFile() {
  const envPath = path.join(__dirname, '..', '..', '.env');
  let content;
  try {
    content = fs.readFileSync(envPath, 'utf8');
  } catch {
    return;
  }
  for (const line of content.split('\n')) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    const key = match[1];
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnvFile();

const DEBUG = process.env.RUTRACKER_DEBUG === '1';
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function log(...args) {
  if (DEBUG) console.error('[rutracker]', ...args);
}

function isCloudflareChallenge(response) {
  const headers = response.headers || {};
  return (
    headers['cf-mitigated'] === 'challenge' ||
    (headers.server === 'cloudflare' && (response.status === 403 || response.status === 503))
  );
}

function cloudflareError(response) {
  const ray = response.headers['cf-ray'] || 'unknown';
  const hint = process.env.RUTRACKER_COOKIES
    ? 'cf_clearance is expired, or does not match this User-Agent/IP — ' +
      'copy fresh bb_session and cf_clearance from your browser and set ' +
      'RUTRACKER_USER_AGENT to the exact UA of that browser.'
    : 'Login by password cannot pass the challenge — set RUTRACKER_COOKIES ' +
      '(bb_session and cf_clearance from your browser) and RUTRACKER_USER_AGENT ' +
      'matching the browser the cookies were taken from.';
  return new Error(
    `Cloudflare challenge blocked the request to ${response.config.url} ` +
      `(status ${response.status}, cf-ray ${ray}). ${hint}`
  );
}

// Instrument the shared axios instance (rutracker-api calls it directly),
// so every request — login, search, thread, download — is logged and
// Cloudflare challenges surface as a clear error instead of garbage output.
axios.interceptors.request.use((config) => {
  log('>', (config.method || 'get').toUpperCase(), config.url);
  return config;
});
axios.interceptors.response.use(
  (response) => {
    log(
      '<',
      response.status,
      response.config.url,
      `cf-mitigated=${response.headers['cf-mitigated'] || '-'}`,
      `cf-ray=${response.headers['cf-ray'] || '-'}`
    );
    if (isCloudflareChallenge(response)) throw cloudflareError(response);
    return response;
  },
  (error) => {
    if (error.response) {
      log(
        '<',
        error.response.status,
        error.config && error.config.url,
        `cf-mitigated=${error.response.headers['cf-mitigated'] || '-'}`,
        `cf-ray=${error.response.headers['cf-ray'] || '-'}`
      );
      if (isCloudflareChallenge(error.response)) throw cloudflareError(error.response);
    }
    throw error;
  }
);

function createClient() {
  // A browser-like UA matters: Cloudflare binds cf_clearance to it, and the
  // default "axios/x.y" agent is an easy bot signal.
  axios.defaults.headers.common['User-Agent'] =
    process.env.RUTRACKER_USER_AGENT || DEFAULT_USER_AGENT;

  const rutracker = new RutrackerApi();
  const pp = rutracker.pageProvider;
  // The library defaults to http://, but rutracker.org redirects to https://,
  // which breaks login (it expects exactly a 302).
  pp.host = 'https://rutracker.org';
  pp.loginUrl = 'https://rutracker.org/forum/login.php';
  pp.searchUrl = 'https://rutracker.org/forum/tracker.php';
  pp.threadUrl = 'https://rutracker.org/forum/viewtopic.php';
  pp.downloadUrl = 'https://rutracker.org/forum/dl.php';
  return rutracker;
}

async function loginWithPassword(pp, username, password) {
  const body = new URLSearchParams();
  body.append('login_username', username);
  body.append('login_password', password);
  body.append('login', 'Вход');

  // Accept 200 as well: on bad credentials rutracker answers 302 without a
  // session cookie on some setups and 200 with the login form on others.
  const response = await axios({
    url: pp.loginUrl,
    method: 'POST',
    data: body.toString(),
    maxRedirects: 0,
    validateStatus: (status) => status === 200 || status === 302,
  });

  const cookies = response.headers['set-cookie'] || [];
  const sessionCookie = cookies.find((c) => c.startsWith('bb_session='));
  if (!sessionCookie) {
    throw new Error(
      'Rutracker returned no session cookie — username or password is incorrect ' +
        '(or login requires RUTRACKER_COOKIES from a browser session).'
    );
  }
  // The library only picks the first Set-Cookie header (bb_ssl); the session
  // token is in bb_session. Collect all of them.
  pp.cookie = cookies.map((c) => c.split(';')[0]).join('; ');
  pp.authorized = true;
  log('password login OK, cookies:', pp.cookie.replace(/bb_session=[^;]+/, 'bb_session=***'));
}

async function validateCookieSession(pp) {
  // Validate against tracker.php, not index.php: the index is NOT behind
  // Cloudflare (answers 200 without any cookies), so it can only prove the
  // bb_session is alive. tracker.php is protected — a stale cf_clearance
  // fails here first, with the interceptor's clear Cloudflare error,
  // instead of blowing up later on the actual search/download request.
  const response = await axios({
    url: `${pp.host}/forum/tracker.php?nm=test`,
    method: 'GET',
    responseType: 'arraybuffer',
    headers: { Cookie: pp.cookie },
  });
  // cp1251 page, but the logout marker `post2url('login.php', {logout: 1})`
  // (rendered only for authorized users) is pure ASCII.
  const html = Buffer.from(response.data).toString('latin1');
  if (!html.includes('logout: 1')) {
    throw new Error(
      'RUTRACKER_COOKIES rejected: bb_session is not authorized ' +
        '(expired or copied incompletely). ' +
        'Copy a fresh bb_session value from your browser.'
    );
  }
  log('cookie session validated');
}

async function authenticate(rutracker) {
  const pp = rutracker.pageProvider;

  const cookies = process.env.RUTRACKER_COOKIES;
  if (cookies) {
    pp.cookie = cookies.trim();
    pp.authorized = true;
    await validateCookieSession(pp);
    return;
  }

  const username = process.env.RUTRACKER_USERNAME;
  const password = process.env.RUTRACKER_PASSWORD;
  if (!username || !password) {
    throw new Error(
      'No credentials. Set RUTRACKER_COOKIES (browser session cookies) ' +
        'or RUTRACKER_USERNAME + RUTRACKER_PASSWORD.'
    );
  }
  await loginWithPassword(pp, username, password);
}

module.exports = { createClient, authenticate };
