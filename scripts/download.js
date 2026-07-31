const { createClient, authenticate } = require('./lib/session');
const fs = require('fs');
const path = require('path');

const id = process.argv[2];
const outputPath = process.argv[3] || `${id}.torrent`;

if (!id) {
  console.log(JSON.stringify({ error: 'Torrent ID is required. Usage: node download.js <id> [output.torrent]' }));
  process.exit(1);
}

const rutracker = createClient();

authenticate(rutracker)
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
