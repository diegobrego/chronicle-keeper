// App state, routing, API calls and live sync.
import { useEffect, useState } from 'preact/hooks';

export const store = {
  code: null,      // normalized hub code currently open
  hub: null,       // { code, displayCode, version, state }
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

// ---------- routing ----------
export const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export function parseRoute(path = location.pathname) {
  const p = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (p[0] === 'h' && p[1]) return { name: 'hub', code: normalizeCode(p[1]), tab: p[2] || 'overview', sub: p[3] || null };
  return { name: 'landing' };
}
export function navigate(path, { replace = false } = {}) {
  if (path === location.pathname) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  window.scrollTo(0, 0);
  emit();
}
window.addEventListener('popstate', emit);
export const hubPath = (tab = '', sub = '') => `/h/${store.hub?.displayCode || store.code}${tab ? `/${tab}` : ''}${sub ? `/${sub}` : ''}`;

// ---------- local memory ----------
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
export function recentHubs() { return LS.get('ck:hubs', []); }
function rememberHub(hub) {
  const list = recentHubs().filter((x) => x.code !== hub.code);
  list.unshift({ code: hub.code, displayCode: hub.displayCode, name: hub.state.name, at: new Date().toISOString() });
  LS.set('ck:hubs', list.slice(0, 12));
}
export function forgetHub(code) { LS.set('ck:hubs', recentHubs().filter((x) => x.code !== code)); emit(); }

export function me() { return store.code ? LS.get(`ck:me:${store.code}`, null) : null; }
export function setMe(value) { LS.set(`ck:me:${store.code}`, value); emit(); }
const authorName = () => {
  const m = me();
  if (!m) return null;
  if (m.playerId) return store.hub?.state.players.find((p) => p.id === m.playerId)?.name || m.name || null;
  return m.name || null;
};

// ---------- API ----------
async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export async function createHub(name, imported) {
  const hub = await request('POST', '/api/hubs', imported ? { import: imported } : { name });
  rememberHub(hub);
  return hub;
}

export async function lookupHub(code) {
  return request('GET', `/api/hubs/${normalizeCode(code)}`);
}

export async function openHub(code) {
  code = normalizeCode(code);
  if (store.code === code && (store.hub || store.loading)) return;
  stopLive();
  Object.assign(store, { code, hub: null, error: null, loading: true });
  emit();
  try {
    const hub = await request('GET', `/api/hubs/${code}`);
    store.hub = hub;
    rememberHub(hub);
    startLive(code);
  } catch (e) {
    store.error = e.message;
  } finally {
    store.loading = false;
    emit();
  }
}

export function closeHub() { stopLive(); Object.assign(store, { code: null, hub: null, error: null }); emit(); }

let refreshing = null;
export async function refresh() {
  if (!store.code) return;
  if (refreshing) return refreshing;
  refreshing = request('GET', `/api/hubs/${store.code}`)
    .then((hub) => { if (hub.code === store.code && (!store.hub || hub.version >= store.hub.version)) store.hub = hub; emit(); })
    .catch(() => {})
    .finally(() => { refreshing = null; });
  return refreshing;
}

/** Apply a change. Returns the op result (e.g. new ids) or throws. */
export async function dispatch(type, payload = {}, { quiet = false, toastText } = {}) {
  store.busy = true; emit();
  try {
    const data = await request('POST', `/api/hubs/${store.code}/ops`, { type, payload, author: authorName() });
    store.hub = { code: data.code, displayCode: data.displayCode, version: data.version, state: data.state, updatedAt: data.updatedAt };
    if (!quiet) toast(toastText || data.summary, { label: 'Undo', fn: undo });
    return data.result;
  } catch (e) {
    toast(e.message, null, true);
    throw e;
  } finally {
    store.busy = false; emit();
  }
}

export async function undo() {
  try {
    const data = await request('POST', `/api/hubs/${store.code}/undo`, { author: authorName() });
    store.hub = { code: data.code, displayCode: data.displayCode, version: data.version, state: data.state, updatedAt: data.updatedAt };
    toast(data.summary);
  } catch (e) {
    toast(e.message, null, true);
  }
  emit();
}

export async function fetchLog() {
  return (await request('GET', `/api/hubs/${store.code}/log?limit=60`)).entries;
}

// ---------- live sync (Server-Sent Events) ----------
let es = null;
let fallbackTimer = null;
function startLive(code) {
  if (!('EventSource' in window)) { fallbackTimer = setInterval(refresh, 8000); return; }
  es = new EventSource(`/api/hubs/${code}/events`);
  es.onopen = () => { store.live = true; emit(); };
  es.onmessage = (ev) => {
    store.live = true;
    let d = {};
    try { d = JSON.parse(ev.data); } catch { return; }
    if (store.hub && d.version > store.hub.version) {
      refresh();
      if (d.summary && d.author !== authorName()) toast(`${d.author ? `${d.author}: ` : ''}${d.summary}`);
    }
    emit();
  };
  es.onerror = () => { store.live = false; emit(); };
}
function stopLive() {
  es?.close(); es = null;
  clearInterval(fallbackTimer); fallbackTimer = null;
  store.live = false;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });

// ---------- toast ----------
let toastTimer = null;
export function toast(text, action = null, error = false) {
  clearTimeout(toastTimer);
  store.toast = { text, action, error, id: Math.random() };
  emit();
  toastTimer = setTimeout(() => { store.toast = null; emit(); }, action ? 6000 : 3500);
}
export function dismissToast() { clearTimeout(toastTimer); store.toast = null; emit(); }
