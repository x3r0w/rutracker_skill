const { createClient, authenticate } = require('./lib/session');

const query = process.argv[2];
if (!query) {
  console.log(JSON.stringify({ error: 'Query argument is required. Usage: node search.js "<query>"' }));
  process.exit(1);
}

const rutracker = createClient();

authenticate(rutracker)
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
