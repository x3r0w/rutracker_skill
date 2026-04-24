const RutrackerApi = require('rutracker-api');
const axios = require('axios');
const { URLSearchParams } = require('url');
const fs = require('fs');
const path = require('path');

const id = process.argv[2];
const outputPath = process.argv[3] || `${id}.torrent`;

if (!id) {
  console.log(JSON.stringify({ error: 'Torrent ID is required. Usage: node download.js <id> [output.torrent]' }));
  process.exit(1);
}

const username = process.env.RUTRACKER_USERNAME;
const password = process.env.RUTRACKER_PASSWORD;
if (!username || !password) {
  console.log(JSON.stringify({ error: 'RUTRACKER_USERNAME and RUTRACKER_PASSWORD env variables are required' }));
  process.exit(1);
}

const rutracker = new RutrackerApi();

const pp = rutracker.pageProvider;
pp.host = 'https://rutracker.org';
pp.loginUrl = 'https://rutracker.org/forum/login.php';
pp.searchUrl = 'https://rutracker.org/forum/tracker.php';
pp.threadUrl = 'https://rutracker.org/forum/viewtopic.php';
pp.downloadUrl = 'https://rutracker.org/forum/dl.php';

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
  .then(() => rutracker.download(id))
  .then((stream) => {
    const absPath = path.resolve(outputPath);
    const writer = fs.createWriteStream(absPath);
    stream.pipe(writer);
    return new Promise((resolve, reject) => {
      writer.on('finish', () => resolve(absPath));
      writer.on('error', reject);
    });
  })
  .then((absPath) => {
    console.log(JSON.stringify({ id, path: absPath }));
  })
  .catch((err) => {
    console.log(JSON.stringify({ error: err.message || String(err) }));
    process.exit(1);
  });
