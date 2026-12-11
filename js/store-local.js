// DEMO backend: a tiny in-browser stand-in for the parts of the Firestore API this app uses.
// Used when js/config.js has no firebaseConfig (or the address has ?demo): everything is saved
// only in this browser's localStorage. Changes are broadcast to other tabs, so two tabs behave
// like two phones. The browser tests use it too.
import { hubDocProblem } from './ops.js';

const KEY = 'chronicle-keeper-demo-db';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(KEY) : null;
const watchers = new Set();

const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = (all) => localStorage.setItem(KEY, JSON.stringify(all));
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const notify = () => { for (const w of watchers) w(); };
channel?.addEventListener('message', notify);

export class FieldPath { constructor(...segments) { this.segments = segments; } }

export function initializeFirestore() { return { fake: true }; }
export function connectFirestoreEmulator() {}

export function doc(db, ...segs) { const path = segs.join('/'); return { kind: 'doc', path, id: segs[segs.length - 1] }; }
export function collection(db, ...segs) { return { kind: 'col', path: segs.join('/') }; }
export function orderBy(field, dir = 'asc') { return { kind: 'orderBy', field, dir }; }
export function limit(n) { return { kind: 'limit', n }; }
export function query(col, ...constraints) { return { kind: 'query', path: col.path, constraints }; }

const docSnap = (ref, entry) => ({
  id: ref.id,
  exists: () => !!entry,
  data: () => clone(entry?.data),
  metadata: { fromCache: false, hasPendingWrites: false },
});

function runQuery(q, all = load()) {
  const prefix = `${q.path}/`;
  let rows = Object.entries(all)
    .filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
    .map(([p, e]) => ({ id: p.slice(prefix.length), data: e.data }));
  for (const c of q.constraints || []) {
    if (c.kind === 'orderBy') rows.sort((a, b) => ((a.data[c.field] > b.data[c.field]) ? 1 : -1) * (c.dir === 'desc' ? -1 : 1));
  }
  const lim = (q.constraints || []).find((c) => c.kind === 'limit');
  if (lim) rows = rows.slice(0, lim.n);
  return { docs: rows.map((r) => ({ id: r.id, data: () => clone(r.data) })), size: rows.length };
}

export async function getDoc(ref) { await tick(); return docSnap(ref, load()[ref.path]); }
export async function getDocs(q) {
  await tick();
  if (q.path === 'hubs') throw denied('hubs cannot be listed');
  return runQuery(q.kind === 'col' ? { path: q.path } : q);
}

export function onSnapshot(target, ...args) {
  const fns = args.filter((a) => typeof a === 'function');
  const [next] = fns;
  let last = null;
  const fire = () => {
    const snap = target.kind === 'doc' ? docSnap(target, load()[target.path]) : runQuery(target.kind === 'col' ? { path: target.path } : target);
    const sig = JSON.stringify(target.kind === 'doc' ? load()[target.path] ?? null : snap.docs.map((d) => [d.id, d.data()]));
    if (sig === last) return;
    last = sig;
    next(snap);
  };
  watchers.add(fire);
  setTimeout(fire, 0);
  return () => watchers.delete(fire);
}

function setPath(obj, segs, value) {
  let o = obj;
  for (const s of segs.slice(0, -1)) { if (typeof o[s] !== 'object' || o[s] === null) o[s] = {}; o = o[s]; }
  o[segs[segs.length - 1]] = clone(value);
}

function applyWrite(all, w) {
  const cur = all[w.ref.path];
  const v = (cur?.v || 0) + 1;
  if (w.op === 'set') all[w.ref.path] = { data: clone(w.data), v };
  else if (w.op === 'delete') delete all[w.ref.path];
  else if (w.op === 'update') {
    if (!cur) { const e = new Error('No document to update'); e.code = 'not-found'; throw e; }
    const data = clone(cur.data);
    for (const [segs, value] of w.fields) setPath(data, segs, value);
    all[w.ref.path] = { data, v };
  }
}

function updateFields(a, b) {
  if (a instanceof FieldPath) return [[a.segments, b]];
  return Object.entries(a).map(([k, v]) => [k.split('.'), v]);
}

// ---- The same checks as firestore.rules, so demo mode fails where the real database would. ----
const CODE = /^[A-HJ-NP-Z2-9]{8}$/;
function denied(why) { const e = new Error(`permission-denied: ${why}`); e.code = 'permission-denied'; return e; }
function checkWrites(before, after, writes) {
  for (const w of writes) {
    const p = w.ref.path.split('/');
    if (p[0] !== 'hubs') throw denied(`no rule for ${w.ref.path}`);
    const hubAfter = after[`hubs/${p[1]}`];
    if (p.length === 2) {
      if (w.op === 'delete') throw denied('hubs cannot be deleted');
      const d = after[w.ref.path].data;
      const old = before[w.ref.path];
      const problem = hubDocProblem(d);
      if (problem) throw denied(problem);
      if (old ? d.version !== old.data.version + 1 : !(CODE.test(p[1]) && d.version === 1)) throw denied('hub version must go up by exactly one');
    } else if (p[2] === 'games') {
      if (w.op === 'delete') { if (!before[`hubs/${p[1]}`]) throw denied('no hub'); continue; }
      const d = after[w.ref.path].data;
      if (!hubAfter || d.id !== p[3] || !Number.isInteger(d.number) || typeof d.story !== 'string' || d.story.length > 5000) throw denied('bad game document');
    } else if (p[2] === 'log') {
      if (w.op === 'delete') continue;
      if (!hubAfter || !Number.isInteger(after[w.ref.path].data.seq)) throw denied('bad log entry');
    } else if (p[2] === 'pending') {
      if (p[3] !== 'current' || (w.op !== 'delete' && !hubAfter)) throw denied('bad pending document');
    } else throw denied(`no rule for ${w.ref.path}`);
  }
}
function commitWrites(writes) {
  const before = load();
  const after = clone(before);
  for (const w of writes) applyWrite(after, w);
  checkWrites(before, after, writes);
  save(after);
  broadcast();
}

export async function setDoc(ref, data) { await tick(); commitWrites([{ op: 'set', ref, data }]); }
export async function deleteDoc(ref) { await tick(); commitWrites([{ op: 'delete', ref }]); }
export async function updateDoc(ref, a, b) { await tick(); commitWrites([{ op: 'update', ref, fields: updateFields(a, b) }]); }

export async function runTransaction(db, fn) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const reads = new Map();
    const writes = [];
    let wrote = false;
    const tx = {
      async get(ref) {
        if (wrote) throw new Error('Firestore transactions require all reads to be executed before all writes.');
        await tick();
        const e = load()[ref.path];
        reads.set(ref.path, e?.v || 0);
        return docSnap(ref, e);
      },
      set(ref, data) { wrote = true; writes.push({ op: 'set', ref, data }); return tx; },
      update(ref, a, b) { wrote = true; writes.push({ op: 'update', ref, fields: updateFields(a, b) }); return tx; },
      delete(ref) { wrote = true; writes.push({ op: 'delete', ref }); return tx; },
    };
    const result = await fn(tx);
    const all = load();
    const stale = [...reads].some(([p, v]) => (all[p]?.v || 0) !== v);
    if (stale) continue; // someone else changed what we read: retry, like Firestore
    commitWrites(writes);
    return result;
  }
  const e = new Error('Transaction failed after retries'); e.code = 'aborted'; throw e;
}

function broadcast() { notify(); channel?.postMessage('changed'); }
const tick = () => new Promise((r) => setTimeout(r, 5));
