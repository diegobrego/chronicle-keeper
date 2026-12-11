// Chronicle Keeper web server: JSON API + static files + live updates (Server-Sent Events).
// No framework, no native modules: just Node 22.13+ (node:http and node:sqlite).

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, normalizeCode } from './db.js';
import { OpError, OP_TYPES } from './ops.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DB_FILE = process.env.DATABASE_FILE || join(ROOT, 'data', 'chronicle.db');
const MAX_BODY = 2 * 1024 * 1024;

const db = openDb(DB_FILE);

// Library files are served straight out of node_modules, so there is no build step.
const VENDOR = {
  '/vendor/preact.mjs': 'node_modules/preact/dist/preact.module.js',
  '/vendor/hooks.mjs': 'node_modules/preact/hooks/dist/hooks.module.js',
  '/vendor/htm.mjs': 'node_modules/htm/dist/htm.module.js',
  '/vendor/uqr.mjs': 'node_modules/uqr/dist/index.mjs',
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

// ---------- live updates ----------
const listeners = new Map(); // code -> Set<res>
function broadcast(code, payload) {
  const set = listeners.get(code);
  if (!set) return;
  const msg = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) res.write(msg);
}
setInterval(() => {
  for (const set of listeners.values()) for (const res of set) res.write(': ping\n\n');
}, 25_000).unref();

// ---------- tiny rate limiter for hub creation ----------
const created = new Map();
function allowCreate(ip) {
  const now = Date.now();
  const recent = (created.get(ip) || []).filter((t) => now - t < 3_600_000);
  if (recent.length >= 30) return false;
  recent.push(now);
  created.set(ip, recent);
  return true;
}

// ---------- helpers ----------
function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(data);
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new OpError('Request too large', 413);
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new OpError('Invalid JSON'); }
}

const publicHub = (hub) => ({ code: hub.code, displayCode: hub.displayCode, version: hub.version, state: hub.state, updatedAt: hub.updatedAt });

async function serveFile(res, file, cache) {
  try {
    const info = await stat(file);
    if (!info.isFile()) return false;
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[extname(file)] || 'application/octet-stream',
      'Cache-Control': cache,
    });
    res.end(body);
    return true;
  } catch {
    return false;
  }
}

// ---------- API routes ----------
async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', 'hubs', code, action]
  const method = req.method;

  if (parts[1] === 'health') return send(res, 200, { ok: true, ...db.stats() });

  if (parts[1] !== 'hubs') return send(res, 404, { error: 'Not found' });

  // POST /api/hubs  {name}  or  {import: <exported json>}
  if (parts.length === 2 && method === 'POST') {
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
    if (!allowCreate(ip)) return send(res, 429, { error: 'Too many hubs created from here. Try again later.' });
    const body = await readJson(req);
    const hub = db.createHub(String(body.name || '').slice(0, 80), body.import || null);
    return send(res, 201, publicHub(hub));
  }

  const code = normalizeCode(parts[2]);
  if (!code) return send(res, 404, { error: 'Not found' });
  const action = parts[3] || '';

  if (!action && method === 'GET') {
    const hub = db.getHub(code);
    return hub ? send(res, 200, publicHub(hub)) : send(res, 404, { error: 'No hub with that code' });
  }

  if (action === 'ops' && method === 'POST') {
    const body = await readJson(req);
    if (!OP_TYPES.includes(body.type)) return send(res, 400, { error: 'Unknown change type' });
    const { hub, summary, result } = db.applyOp(code, { type: body.type, payload: body.payload }, body.author);
    broadcast(code, { version: hub.version, summary, author: body.author || null });
    return send(res, 200, { ...publicHub(hub), summary, result });
  }

  if (action === 'undo' && method === 'POST') {
    const body = await readJson(req);
    const { hub, summary } = db.undo(code, body.author);
    broadcast(code, { version: hub.version, summary, author: body.author || null });
    return send(res, 200, { ...publicHub(hub), summary });
  }

  if (action === 'log' && method === 'GET') {
    if (!db.getHub(code)) return send(res, 404, { error: 'No hub with that code' });
    return send(res, 200, { entries: db.log(code, Number(url.searchParams.get('limit')) || 40) });
  }

  if (action === 'export' && method === 'GET') {
    const hub = db.getHub(code);
    if (!hub) return send(res, 404, { error: 'No hub with that code' });
    const fileName = `chronicle-${hub.code}-${new Date().toISOString().slice(0, 10)}.json`;
    return send(res, 200, { app: 'chronicle-keeper', exportedAt: new Date().toISOString(), code: hub.code, state: hub.state }, {
      'Content-Disposition': `attachment; filename="${fileName}"`,
    });
  }

  if (action === 'events' && method === 'GET') {
    const hub = db.getHub(code);
    if (!hub) return send(res, 404, { error: 'No hub with that code' });
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`retry: 3000\ndata: ${JSON.stringify({ version: hub.version })}\n\n`);
    if (!listeners.has(code)) listeners.set(code, new Set());
    listeners.get(code).add(res);
    req.on('close', () => {
      const set = listeners.get(code);
      set?.delete(res);
      if (set && !set.size) listeners.delete(code);
    });
    return;
  }

  return send(res, 404, { error: 'Not found' });
}

// ---------- server ----------
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');

    if (VENDOR[url.pathname]) {
      if (await serveFile(res, join(ROOT, VENDOR[url.pathname]), 'public, max-age=86400')) return;
      return send(res, 404, 'Missing library - did you run npm install?');
    }

    const safe = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = join(PUBLIC, safe);
    if (file.startsWith(PUBLIC) && safe !== '/' && (await serveFile(res, file, 'no-cache'))) return;

    // Everything else is the single-page app (e.g. /h/ABCD-2345/world).
    if (await serveFile(res, join(PUBLIC, 'index.html'), 'no-cache')) return;
    return send(res, 404, 'Not found');
  } catch (err) {
    const status = err instanceof OpError ? err.status : 500;
    if (status === 500) console.error(err);
    if (!res.headersSent) send(res, status, { error: status === 500 ? 'Something went wrong on the server' : err.message });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Chronicle Keeper is running on http://localhost:${PORT}`);
  console.log(`Database: ${DB_FILE}`);
});

const shutdown = () => { server.close(); db.close(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
