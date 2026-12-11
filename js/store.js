// App state, routing, the Firestore data layer, live sync and toasts.
//
// Firestore layout (one hub per group):
//   hubs/{CODE}                 the hub: players, legacies, Empire, foundations, world, era… (+ version, undo stack)
//   hubs/{CODE}/games/{id}      one document per recorded game
//   hubs/{CODE}/log/{seq}       change log; recent entries keep a snapshot so they can be undone
//   hubs/{CODE}/pending/current the Chronicle Phase that is being filled in right now (if any)
import { useEffect, useState } from './vendor/hooks.mjs';
import { backend, isDemo } from './firebase.js';
import { applyOp, OpError } from './ops.js';
import { initialState } from './constants.js';

export const store = {
  code: null,      // normalized hub code currently open
  hub: null,       // { code, displayCode, version, state: {...hub, games: [...]}, updatedAt }
  pending: null,   // the open Chronicle Phase, or null
  loading: false,
  error: null,
  live: false,
  toast: null,
  busy: false,
};

const listeners = new Set();
export function emit() { for (const l of listeners) l(); }
export function useStore() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    listeners.add(f);
    return () => listeners.delete(f);
  }, []);
  return store;
}

// ---------- codes & routing ----------
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
export const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const formatCode = (c) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
const validCode = (c) => /^[A-HJ-NP-Z2-9]{8}$/.test(c);
function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

// Routes live in the address's #hash (#/h/ABCD-2345/world), so the site works on GitHub Pages
// from any folder, with no server rewrites.
export const currentPath = () => location.hash.replace(/^#/, '') || '/';
export function parseRoute(path = currentPath()) {
  const p = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (p[0] === 'h' && p[1]) return { name: 'hub', code: normalizeCode(p[1]), tab: p[2] || 'overview', sub: p[3] || null };
  return { name: 'landing' };
}
export function navigate(path, { replace = false } = {}) {
  if (path === currentPath()) return;
  if (replace) { history.replaceState(null, '', `#${path}`); emit(); } else location.hash = path;
}
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); emit(); });
/** Full shareable link to a hub, e.g. https://you.github.io/chronicle-keeper/#/h/ABCD-2345 */
export const hubLink = (displayCode) => `${location.origin}${location.pathname}${isDemo && location.search.includes('demo') ? '?demo' : ''}#/h/${displayCode}`;
export { isDemo };
export const hubPath = (tab = '', sub = '') => `/h/${store.hub?.displayCode || store.code}${tab ? `/${tab}` : ''}${sub ? `/${sub}` : ''}`;

// ---------- local memory (this device only) ----------
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
export function recentHubs() { return LS.get('ck:hubs', []); }
function rememberHub(code, name) {
  const list = recentHubs().filter((x) => x.code !== code);
  list.unshift({ code, displayCode: formatCode(code), name, at: new Date().toISOString() });
  LS.set('ck:hubs', list.slice(0, 12));
}
export function forgetHub(code) { LS.set('ck:hubs', recentHubs().filter((x) => x.code !== code)); emit(); }

/** Who is holding this phone, per hub: { playerId, name } or { name: null } for "just looking". */
export function me() { return store.code ? LS.get(`ck:me:${store.code}`, null) : null; }
export function setMe(value) { LS.set(`ck:me:${store.code}`, value); emit(); }
export function myPlayerId() { return me()?.playerId || null; }
export function authorName() {
  const m = me();
  if (!m) return null;
  if (m.playerId) return store.hub?.state.players.find((p) => p.id === m.playerId)?.name || m.name || null;
  return m.name || null;
}

// ---------- Firestore refs ----------
const META = ['version', 'logSeq', 'undo', 'updatedAt', 'lastChange'];
const LOG_KEEP = 100;
const UNDO_DEPTH = 40;
const pad = (n) => String(n).padStart(9, '0');
let FS = null; // the Firestore functions (real or demo), set once the backend is loaded
const refs = async (code) => {
  const { fs, db } = await backend();
  FS = fs;
  const { doc, collection } = fs;
  return {
    db,
    hub: doc(db, 'hubs', code),
    game: (id) => doc(db, 'hubs', code, 'games', id),
    games: collection(db, 'hubs', code, 'games'),
    log: (seq) => doc(db, 'hubs', code, 'log', pad(seq)),
    logs: collection(db, 'hubs', code, 'log'),
    pending: doc(db, 'hubs', code, 'pending', 'current'),
  };
};
function splitMeta(data) {
  const core = { ...data };
  const meta = {};
  for (const k of META) { meta[k] = core[k]; delete core[k]; }
  return { core, meta };
}
const clean = (x) => JSON.parse(JSON.stringify(x)); // drops undefined, makes plain objects

// ---------- creating & opening hubs ----------
export async function createHub(name, imported) {
  const r0 = await refs('AAAAAAAA'); // only for the db handle
  let state = initialState(name);
  let games = [];
  if (imported) ({ state, games } = migrateImport(imported, state));
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomCode();
    const r = await refs(code);
    try {
      await FS.runTransaction(r0.db, async (tx) => {
        if ((await tx.get(r.hub)).exists()) throw new Error('taken');
        const now = new Date().toISOString();
        tx.set(r.hub, clean({ ...state, version: 1, logSeq: 0, undo: [], updatedAt: now, lastChange: null }));
        for (const g of games.slice(0, 400)) tx.set(r.game(g.id), clean(g));
      });
      rememberHub(code, state.name);
      return { code, displayCode: formatCode(code) };
    } catch (e) {
      if (e.message !== 'taken') throw friendly(e);
    }
  }
  throw new Error('Could not create a hub, please try again.');
}

export async function lookupHub(raw) {
  const code = normalizeCode(raw);
  if (!validCode(code)) throw new Error('That code should be 8 letters/numbers, like ABCD-2345.');
  const r = await refs(code);
  const snap = await FS.getDoc(r.hub).catch((e) => { throw friendly(e); });
  if (!snap.exists()) throw new Error('No hub with that code');
  return { code, displayCode: formatCode(code), name: snap.data().name };
}

let unsubs = [];
let localGames = [];
let localCore = null;
let localMeta = null;
function publish() {
  if (!localCore) return;
  store.hub = {
    code: store.code,
    displayCode: formatCode(store.code),
    version: localMeta.version,
    updatedAt: localMeta.updatedAt,
    lastChange: localMeta.lastChange,
    state: { ...localCore, games: localGames },
  };
  emit();
}

export async function openHub(raw) {
  const code = normalizeCode(raw);
  if (store.code === code && (store.hub || store.loading)) return;
  closeHub();
  Object.assign(store, { code, hub: null, pending: null, error: null, loading: true });
  emit();
  if (!validCode(code)) { Object.assign(store, { loading: false, error: 'That is not a valid hub code' }); emit(); return; }
  try {
    const r = await refs(code);
    const first = await FS.getDoc(r.hub);
    if (!first.exists()) throw new Error('No hub with that code');
    rememberHub(code, first.data().name);
    let firstVersion = null;
    unsubs.push(FS.onSnapshot(r.hub, { includeMetadataChanges: true }, (snap) => {
      if (!snap.exists()) { store.error = 'This hub no longer exists'; emit(); return; }
      store.live = !snap.metadata.fromCache;
      const { core, meta } = splitMeta(snap.data());
      const prev = localMeta?.version;
      localCore = core; localMeta = meta;
      if (firstVersion == null) firstVersion = meta.version;
      else if (prev != null && meta.version > prev && !snap.metadata.hasPendingWrites && meta.lastChange && meta.lastChange.device !== DEVICE) {
        toast(`${meta.lastChange.author ? `${meta.lastChange.author}: ` : ''}${meta.lastChange.summary}`);
      }
      publish();
    }, (e) => { store.live = false; store.error = friendly(e).message; emit(); }));
    unsubs.push(FS.onSnapshot(FS.query(r.games, FS.orderBy('number')), (snap) => {
      localGames = snap.docs.map((d) => d.data());
      publish();
    }, () => {}));
    unsubs.push(FS.onSnapshot(r.pending, (snap) => {
      store.pending = snap.exists() ? snap.data() : null;
      emit();
    }, () => {}));
  } catch (e) {
    store.error = friendly(e).message;
  } finally {
    store.loading = false;
    emit();
  }
}

export function closeHub() {
  for (const u of unsubs) u();
  unsubs = []; localGames = []; localCore = null; localMeta = null;
  Object.assign(store, { code: null, hub: null, pending: null, error: null, live: false });
  emit();
}

// A random id per browser tab, so we don't toast our own changes back to ourselves.
const DEVICE = Math.random().toString(36).slice(2);

// ---------- changing things ----------
/**
 * Apply one change inside a transaction. `extra(tx, r, state)` may read/write more documents in the
 * same transaction and may return { op } to replace the op (used when finishing the Chronicle Phase).
 */
async function commit(type, payload, { extra } = {}) {
  const r = await refs(store.code);
  return FS.runTransaction(r.db, async (tx) => {
    const snap = await tx.get(r.hub);
    if (!snap.exists()) throw new OpError('Hub not found');
    const { core, meta } = splitMeta(snap.data());
    const games = structuredClone(localGames);
    let op = { type, payload };
    if (extra) {
      const replaced = await extra(tx, r, { ...core, games });
      if (replaced?.op) op = replaced.op;
    }
    const { state: next, summary, result } = applyOp({ ...core, games }, op);

    // Which game documents changed?
    const before = new Map(games.map((g) => [g.id, g]));
    const after = new Map(next.games.map((g) => [g.id, g]));
    const touched = {};
    for (const [id, g] of after) {
      if (!before.has(id) || JSON.stringify(before.get(id)) !== JSON.stringify(g)) { tx.set(r.game(id), clean(g)); touched[id] = before.get(id) ?? null; }
    }
    for (const [id, g] of before) if (!after.has(id)) { tx.delete(r.game(id)); touched[id] = g; }

    const seq = (meta.logSeq || 0) + 1;
    const now = new Date().toISOString();
    const author = authorName();
    const { games: _g, ...nextCore } = next;
    tx.set(r.hub, clean({
      ...nextCore,
      version: (meta.version || 0) + 1,
      logSeq: seq,
      undo: [...(meta.undo || []), seq].slice(-UNDO_DEPTH),
      updatedAt: now,
      lastChange: { summary, author, at: now, device: DEVICE },
    }));
    tx.set(r.log(seq), clean({ seq, at: now, author, type: op.type, summary, undone: false, before: JSON.stringify({ hub: core, games: touched }) }));
    if (seq > LOG_KEEP) tx.delete(r.log(seq - LOG_KEEP));
    return { summary, result };
  });
}

/** Apply a change. Returns the op result (e.g. new ids) or throws. */
export async function dispatch(type, payload = {}, { quiet = false, toastText, extra } = {}) {
  store.busy = true; emit();
  try {
    const { summary, result } = await commit(type, payload, { extra });
    if (!quiet) toast(toastText || summary, { label: 'Undo', fn: undo });
    return result;
  } catch (e) {
    const err = friendly(e);
    toast(err.message, null, true);
    throw err;
  } finally {
    store.busy = false; emit();
  }
}

export async function undo() {
  try {
    const r = await refs(store.code);
    const summary = await FS.runTransaction(r.db, async (tx) => {
      const snap = await tx.get(r.hub);
      const { meta } = splitMeta(snap.data());
      const stack = [...(meta.undo || [])];
      if (!stack.length) throw new OpError('Nothing to undo');
      const seq = stack.pop();
      const entry = await tx.get(r.log(seq));
      if (!entry.exists() || !entry.data().before) throw new OpError('That change is too old to undo');
      const { hub: prevCore, games } = JSON.parse(entry.data().before);
      for (const [id, g] of Object.entries(games)) (g ? tx.set(r.game(id), g) : tx.delete(r.game(id)));
      const newSeq = (meta.logSeq || 0) + 1;
      const now = new Date().toISOString();
      const text = `Undid: ${entry.data().summary}`;
      tx.set(r.hub, clean({ ...prevCore, version: (meta.version || 0) + 1, logSeq: newSeq, undo: stack, updatedAt: now, lastChange: { summary: text, author: authorName(), at: now, device: DEVICE } }));
      tx.update(r.log(seq), { undone: true });
      tx.set(r.log(newSeq), clean({ seq: newSeq, at: now, author: authorName(), type: 'undo', summary: text, undone: false, before: null }));
      if (newSeq > LOG_KEEP) tx.delete(r.log(newSeq - LOG_KEEP));
      return text;
    });
    toast(summary);
  } catch (e) {
    toast(friendly(e).message, null, true);
  }
}

export async function fetchLog() {
  const r = await refs(store.code);
  const snap = await FS.getDocs(FS.query(r.logs, FS.orderBy('seq', 'desc'), FS.limit(60)));
  return snap.docs.map((d) => { const { before, ...rest } = d.data(); return { id: d.id, ...rest }; });
}

export function refresh() { /* live listeners keep everything fresh */ }

// ---------- the shared Chronicle Phase ----------
export async function startChronicle(pending) {
  const r = await refs(store.code);
  await FS.runTransaction(r.db, async (tx) => {
    if ((await tx.get(r.pending)).exists()) throw new OpError('A Chronicle Phase is already open for this hub.');
    tx.set(r.pending, clean(pending));
  });
}
/** Update one part of the open Chronicle Phase, e.g. savePending(['sun', playerId], {...}). */
export async function savePending(path, value) {
  const r = await refs(store.code);
  try {
    await FS.updateDoc(r.pending, new FS.FieldPath(...path), clean(value));
  } catch (e) {
    const err = friendly(e);
    toast(err.message, null, true);
    throw err;
  }
}
export async function cancelChronicle() {
  const r = await refs(store.code);
  await FS.deleteDoc(r.pending);
}
/** Turn the open Chronicle Phase into a recorded game, in one transaction. build(state, pending) -> op payload */
export async function finishChronicle(build, opts) {
  return dispatch('game.record', null, {
    ...opts,
    extra: async (tx, r, state) => {
      const snap = await tx.get(r.pending);
      if (!snap.exists()) throw new OpError('This Chronicle Phase was already saved or cancelled.');
      tx.delete(r.pending);
      return { op: { type: 'game.record', payload: build(state, snap.data()) } };
    },
  });
}

// ---------- backup ----------
export function exportHub() {
  const data = { app: 'chronicle-keeper', exportedAt: new Date().toISOString(), code: store.code, state: store.hub.state };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `chronicle-${store.code}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function migrateImport(imported, fresh) {
  const src = imported?.state && imported?.code ? imported.state : imported;
  if (!src || typeof src !== 'object' || !Array.isArray(src.players)) throw new Error('That file does not look like a Chronicle Keeper backup');
  const { games = [], ...rest } = src;
  for (const k of META) delete rest[k];
  const state = {
    ...fresh, ...rest, schema: 1,
    settings: { ...fresh.settings, ...(src.settings || {}) },
    era: src.era?.number ? src.era : fresh.era,
    foundations: { ...fresh.foundations, ...(src.foundations || {}) },
    pastEras: Array.isArray(src.pastEras) ? src.pastEras : [],
    gameSeq: Math.max(src.gameSeq || 0, ...games.map((g) => g.number || 0), 0),
  };
  delete state.games;
  return { state, games: Array.isArray(games) ? games.filter((g) => g && g.id) : [] };
}

function friendly(e) {
  if (e instanceof OpError) return e;
  const code = e?.code || '';
  if (code === 'permission-denied') return new Error('The database refused that change.');
  if (code === 'unavailable' || code === 'failed-precondition' || /offline/i.test(e?.message || '')) return new Error("Can't reach the database. Check your internet connection.");
  if (code === 'resource-exhausted') return new Error('The database is over its free daily limit. Try again tomorrow.');
  return e instanceof Error ? e : new Error(String(e));
}

// ---------- toast ----------
let toastTimer = null;
export function toast(text, action = null, error = false) {
  clearTimeout(toastTimer);
  store.toast = { text, action, error, id: Math.random() };
  emit();
  toastTimer = setTimeout(() => { store.toast = null; emit(); }, action ? 6000 : 3500);
}
export function dismissToast() { clearTimeout(toastTimer); store.toast = null; emit(); }
