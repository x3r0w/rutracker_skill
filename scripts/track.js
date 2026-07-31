const { createClient, authenticate } = require('./lib/session');
const fs = require('fs');
const path = require('path');

const id = process.argv[2];
if (!id) {
  console.log(JSON.stringify({ error: 'Torrent ID is required. Usage: node track.js <id>' }));
  process.exit(1);
}

const STATE_DIR = path.join(__dirname, '..', '.track');
const stateFile = path.join(STATE_DIR, `${id}.json`);

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  } catch {
    return null;
  }
}

function saveState(state) {
  if (!fs.existsSync(STATE_DIR)) fs.mkdirSync(STATE_DIR);
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));
}

// Extract episode progress from title, e.g. "Серии: 1-10 из 10" or "8 из 8"
function parseEpisodes(title) {
  const m = title.match(/[Сс]ерии?:?\s*\d+-?(\d+)\s+из\s+(\d+)/);
  if (m) return { current: Number(m[1]), total: Number(m[2]) };
  const m2 = title.match(/(\d+)\s+из\s+(\d+)/);
  if (m2) return { current: Number(m2[1]), total: Number(m2[2]) };
  return null;
}

function extractTitle(html) {
  const m = html.match(/class="topic-title-\d+[^"]*"[^>]*>([^<]+)/);
  if (m) return m[1].trim();
  const m2 = html.match(/<title>([^<]+)/);
  if (m2) return m2[1].replace(/\s*::\s*RuTracker.*$/i, '').trim();
  return null;
}

const rutracker = createClient();
const pp = rutracker.pageProvider;

authenticate(rutracker)
  .then(() => pp.thread(id))
  .then((html) => {
    const title = extractTitle(html);
    if (!title) throw new Error('Could not parse torrent title from page');

    const episodes = parseEpisodes(title);
    const checkedAt = new Date().toISOString();
    const previous = loadState();

    const current = { title, episodes, checkedAt };

    const changes = [];
    if (previous) {
      if (previous.title !== title) {
        changes.push({ field: 'title', from: previous.title, to: title });
      }
      if (episodes && previous.episodes) {
        if (previous.episodes.current !== episodes.current) {
          changes.push({ field: 'episodes.current', from: previous.episodes.current, to: episodes.current });
        }
        if (previous.episodes.total !== episodes.total) {
          changes.push({ field: 'episodes.total', from: previous.episodes.total, to: episodes.total });
        }
      }
    }

    saveState(current);

    console.log(JSON.stringify({
      id,
      title,
      episodes,
      complete: episodes ? episodes.current === episodes.total : null,
      changed: changes.length > 0,
      changes,
      previous: previous || null,
      checkedAt,
    }));
  })
  .catch((err) => {
    console.log(JSON.stringify({ error: err.message || String(err) }));
    process.exit(1);
  });
