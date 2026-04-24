const RutrackerApi = require('rutracker-api');
const axios = require('axios');
const { URLSearchParams } = require('url');

const query = process.argv[2];
if (!query) {
  console.log(JSON.stringify({ error: 'Query argument is required. Usage: node search.js "<query>"' }));
  process.exit(1);
}

const username = process.env.RUTRACKER_USERNAME;
const password = process.env.RUTRACKER_PASSWORD;
if (!username || !password) {
  console.log(JSON.stringify({ error: 'RUTRACKER_USERNAME and RUTRACKER_PASSWORD env variables are required' }));
  process.exit(1);
}

const rutracker = new RutrackerApi();

// The library defaults to http://, but rutracker.org redirects to https://
// Patch URLs to avoid the redirect breaking login (which expects exactly a 302)
const pp = rutracker.pageProvider;
pp.host = 'https://rutracker.org';
pp.loginUrl = 'https://rutracker.org/forum/login.php';
pp.searchUrl = 'https://rutracker.org/forum/tracker.php';
pp.threadUrl = 'https://rutracker.org/forum/viewtopic.php';
pp.downloadUrl = 'https://rutracker.org/forum/dl.php';

// The library only picks the first Set-Cookie header (bb_ssl), but the session
// token is in the second (bb_session). Patch login to collect all cookies.
pp.login = function (username, password) {
  const body = new URLSearchParams();
  body.append('login_username', username);
  body.append('login_password', password);
  body.append('login', 'Вход');

  return axios({
    url: this.loginUrl,
    method: 'POST',
    data: body.toString(),
    maxRedirects: 0,
    validateStatus: (status) => status === 302,
  }).then((response) => {
    const cookies = response.headers['set-cookie'];
    if (!cookies || cookies.length === 0) throw new Error('No cookies returned');
    this.cookie = cookies.map((c) => c.split(';')[0]).join('; ');
    this.authorized = true;
    return true;
  }).catch(() => {
    throw new Error('Incorrect username or password');
  });
};

rutracker
  .login({ username, password })
  .then(() => rutracker.search({ query, sort: 'seeds' }))
  .then((torrents) => {
    const results = torrents.map((t) => ({
      id: t.id,
      title: t.title,
      category: t.category,
      seeds: t.seeds,
      leeches: t.leeches,
      formattedSize: t.formattedSize,
      state: t.state,
      registered: t.registered,
      url: t.url,
    }));
    console.log(JSON.stringify({ query, results }));
  })
  .catch((err) => {
    console.log(JSON.stringify({ error: err.message || String(err) }));
    process.exit(1);
  });
