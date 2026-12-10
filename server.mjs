// Local server for the Friendzone page: serves the static files and one small
// endpoint, /api/stats, that reads visitor and event totals from Plausible.
// The Plausible key stays here on the server and is never sent to the browser.
//   node --env-file=.env.local server.mjs      (needs PLAUSIBLE_API_KEY and PLAUSIBLE_SITE_ID)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 3300);
const KEY = process.env.PLAUSIBLE_API_KEY;
const SITE = process.env.PLAUSIBLE_SITE_ID;
const HOST = process.env.PLAUSIBLE_HOST || 'https://plausible.io';
const EVENTS = ['Download app', 'Text Friendzone', 'Number submitted'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.json': 'application/json' };
const PRIVATE = /^\/(\.|work\/|qa-captures\/|server\.mjs|node_modules\/)/;

async function query(body) {
  const r = await fetch(`${HOST}/api/v2/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ site_id: SITE, date_range: 'all', ...body }),
  });
  if (!r.ok) throw new Error(`Plausible answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).results;
}

let cache = { at: 0, data: null };
async function stats() {
  if (!KEY || !SITE) return { configured: false };
  if (Date.now() - cache.at < 60_000 && cache.data) return cache.data; // ask Plausible at most once a minute
  const [totals, byEvent] = await Promise.all([
    query({ metrics: ['visitors', 'pageviews'] }),
    query({ metrics: ['events'], dimensions: ['event:name'] }),
  ]);
  const events = Object.fromEntries(EVENTS.map((e) => [e, 0]));
  for (const row of byEvent) if (row.dimensions[0] in events) events[row.dimensions[0]] = row.metrics[0];
  cache = { at: Date.now(), data: { configured: true, visitors: totals[0].metrics[0], pageviews: totals[0].metrics[1], events } };
  return cache.data;
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/api/stats') {
    try {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(await stats()));
    } catch (e) {
      console.error(e.message);
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ configured: true, error: 'Could not read Plausible' }));
    }
    return;
  }
  if (PRIVATE.test(path)) { res.writeHead(404).end('Not found'); return; }
  const file = join(ROOT, normalize(path === '/' ? '/index.html' : path));
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    const info = await stat(file);
    const type = TYPES[extname(file)] || 'application/octet-stream';
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (range) { // videos ask for byte ranges
      const start = Number(range[1]), end = range[2] ? Number(range[2]) : info.size - 1;
      const buf = (await readFile(file)).subarray(start, end + 1);
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${info.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': buf.length });
      res.end(buf);
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size, 'Accept-Ranges': 'bytes' });
      res.end(await readFile(file));
    }
  } catch { res.writeHead(404).end('Not found'); }
}).listen(PORT, () => console.log(`Friendzone page on http://localhost:${PORT}` + (KEY && SITE ? '' : '  (Plausible key or site not set: stats hidden)')));
