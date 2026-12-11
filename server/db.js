// SQLite storage using Node's built-in node:sqlite (no native packages to compile).
// One row per hub holds its whole state as JSON; every change is also logged so it can be undone.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomInt } from 'node:crypto';
import { initialState } from '../public/js/constants.js';
import { applyOp, cleanWorld, OpError } from './ops.js';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const KEEP_UNDO_SNAPSHOTS = 60;

export function normalizeCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
export function formatCode(code) {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS hubs (
      code TEXT PRIMARY KEY,
      version INTEGER NOT NULL DEFAULT 1,
      state TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hub_code TEXT NOT NULL REFERENCES hubs(code) ON DELETE CASCADE,
      at TEXT NOT NULL,
      author TEXT,
      type TEXT NOT NULL,
      summary TEXT,
      before_state TEXT,
      before_version INTEGER,
      undone INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS ops_by_hub ON ops(hub_code, id);
  `);

  const q = {
    getHub: db.prepare('SELECT code, version, state, created_at, updated_at FROM hubs WHERE code = ?'),
    insertHub: db.prepare('INSERT INTO hubs (code, version, state, created_at, updated_at) VALUES (?, 1, ?, ?, ?)'),
    updateHub: db.prepare('UPDATE hubs SET state = ?, version = ?, updated_at = ? WHERE code = ?'),
    insertOp: db.prepare('INSERT INTO ops (hub_code, at, author, type, summary, before_state, before_version) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    lastOp: db.prepare('SELECT id, before_state, before_version, summary FROM ops WHERE hub_code = ? AND undone = 0 AND before_state IS NOT NULL ORDER BY id DESC LIMIT 1'),
    markUndone: db.prepare('UPDATE ops SET undone = 1 WHERE id = ?'),
    pruneSnapshots: db.prepare(`UPDATE ops SET before_state = NULL WHERE hub_code = ? AND before_state IS NOT NULL AND id NOT IN
      (SELECT id FROM ops WHERE hub_code = ? ORDER BY id DESC LIMIT ${KEEP_UNDO_SNAPSHOTS})`),
    log: db.prepare('SELECT id, at, author, type, summary, undone FROM ops WHERE hub_code = ? ORDER BY id DESC LIMIT ?'),
    countHubs: db.prepare('SELECT COUNT(*) AS n FROM hubs'),
  };

  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };

  const rowToHub = (row) => ({
    code: row.code,
    displayCode: formatCode(row.code),
    version: row.version,
    state: JSON.parse(row.state),
    updatedAt: row.updated_at,
  });

  function newCode() {
    for (let attempt = 0; attempt < 20; attempt++) {
      let c = '';
      for (let i = 0; i < 8; i++) c += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      if (!q.getHub.get(c)) return c;
    }
    throw new Error('Could not allocate a hub code');
  }

  return {
    createHub(name, importedState) {
      const code = newCode();
      const now = new Date().toISOString();
      let state = initialState(name);
      if (importedState) state = migrateImport(importedState, state);
      q.insertHub.run(code, JSON.stringify(state), now, now);
      return rowToHub(q.getHub.get(code));
    },

    getHub(code) {
      const row = q.getHub.get(normalizeCode(code));
      return row ? rowToHub(row) : null;
    },

    applyOp(code, op, author) {
      return tx(() => {
        const row = q.getHub.get(normalizeCode(code));
        if (!row) throw new OpError('Hub not found', 404);
        const before = JSON.parse(row.state);
        const { state, summary, result } = applyOp(before, op);
        const version = row.version + 1;
        const now = new Date().toISOString();
        q.updateHub.run(JSON.stringify(state), version, now, row.code);
        q.insertOp.run(row.code, now, cleanAuthor(author), op.type, summary, row.state, row.version);
        q.pruneSnapshots.run(row.code, row.code);
        return { hub: { code: row.code, displayCode: formatCode(row.code), version, state, updatedAt: now }, summary, result };
      });
    },

    undo(code, author) {
      return tx(() => {
        const row = q.getHub.get(normalizeCode(code));
        if (!row) throw new OpError('Hub not found', 404);
        const last = q.lastOp.get(row.code);
        if (!last) throw new OpError('Nothing to undo');
        const version = row.version + 1;
        const now = new Date().toISOString();
        q.updateHub.run(last.before_state, version, now, row.code);
        q.markUndone.run(last.id);
        q.insertOp.run(row.code, now, cleanAuthor(author), 'undo', `Undid: ${last.summary}`, null, row.version);
        return { hub: { code: row.code, displayCode: formatCode(row.code), version, state: JSON.parse(last.before_state), updatedAt: now }, summary: `Undid: ${last.summary}` };
      });
    },

    log(code, limit = 40) {
      return q.log.all(normalizeCode(code), Math.min(200, limit)).map((r) => ({ ...r, undone: !!r.undone }));
    },

    stats() { return { hubs: q.countHubs.get().n }; },
    close() { db.close(); },
  };
}

function cleanAuthor(a) {
  return typeof a === 'string' ? a.trim().slice(0, 40) || null : null;
}

// Accept a previously exported hub (same app) and make sure it has every field we expect.
function migrateImport(imported, fresh) {
  const src = imported?.state && imported?.code ? imported.state : imported;
  if (!src || typeof src !== 'object' || !Array.isArray(src.players)) throw new OpError('That file does not look like a Chronicle Keeper export');
  const merged = { ...fresh, ...src, schema: 1 };
  merged.settings = { ...fresh.settings, ...(src.settings || {}) };
  merged.era = src.era?.number ? src.era : fresh.era;
  merged.foundations = { ...fresh.foundations, ...(src.foundations || {}) };
  merged.world = cleanWorld(src.world);
  merged.games = Array.isArray(src.games) ? src.games : [];
  merged.pastEras = Array.isArray(src.pastEras) ? src.pastEras : [];
  return merged;
}
