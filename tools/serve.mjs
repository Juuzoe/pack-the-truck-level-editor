// Serves the built web version without Reddit: the client from dist/client, and the
// leaderboard API from dist/web/api.mjs on a memory store, which forgets every score when the
// server stops. Run `npm run preview`, then open http://localhost:5199/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/client/', import.meta.url));
const port = Number(process.env.PORT) || 5199;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

let api = null;
try {
  const { localHandler } = await import('../dist/web/api.mjs');
  api = localHandler();
} catch {
  console.log('No dist/web/api.mjs, so the leaderboard is off. `npm run preview` builds it.');
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  if (api && path.startsWith('/api/')) {
    api(req, res);
    return;
  }
  const file = normalize(join(root, path === '/' ? 'splash.html' : path));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, () => console.log(`Pack the Truck: http://localhost:${port}/`));
