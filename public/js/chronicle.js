// Rules for turning a finished game into chronicle results (New Foundations Chronicle Phase).
// Pure functions, no UI and no database, so they can be unit-tested.
import { WIN_POINTS, VISION, MAX_ACTIVE_LEGACIES } from './constants.js';
import { newId } from './ops.js';

export const today = () => new Date().toISOString().slice(0, 10);

/** The legacies a player brings into the Sun task: their current ones, plus the one drawn at setup. */
export function buildLegacyEntries(state, pid) {
  const p = state.players.find((x) => x.id === pid);
  if (!p) return [];
  const entries = p.legacies.map((l) => ({ key: l.id, legacy: { ...l }, was: l.state, outcome: l.state === 'active' ? 'keep' : 'discard' }));
  // Foundation III on its normal side (Quiet Ambitions): everyone drew a legacy and kept one facedown.
  if (!state.foundations.III) {
    entries.push({ key: `setup-${pid}`, legacy: { id: newId(), name: '', suit: null, state: 'dormant', alters: null }, was: 'dormant', outcome: 'discard', fromSetup: true });
  }
  return entries;
}

export const defaultSun = (state, pid) => ({ entries: buildLegacyEntries(state, pid), relics: [], advisers: 0, done: false });

/** Create the shared Chronicle Phase document from what the host entered. */
export function buildPending(state, start, author) {
  const ids = Object.keys(start.participants).filter((id) => start.participants[id].in && state.players.some((p) => p.id === id));
  return {
    v: 1,
    createdAt: new Date().toISOString(),
    createdBy: author || null,
    gameNumber: Math.max(state.gameSeq || 0, ...state.games.map((g) => g.number || 0), 0) + 1,
    base: baseFrom(start, ids),
    sun: Object.fromEntries(ids.map((pid) => [pid, defaultSun(state, pid)])),
    throne: { citizens: [], legacyPoints: {}, gifts: {}, nextOathGoal: null, edifice: '', reliquary: null, done: false },
    beacon: { foundations: null, done: false },
    stars: { world: state.world, constellation: '', story: '', done: false },
  };
}

export function baseFrom(start, ids) {
  return {
    date: start.date || today(),
    players: ids,
    roles: Object.fromEntries(ids.map((id) => [id, start.participants[id].role || 'exile'])),
    oathGoal: start.oathGoal || null,
    winnerId: start.winnerId,
    victory: start.victory,
    vision: start.victory === 'vision' ? start.vision : null,
    banners: { peoplesFavor: start.banners?.peoplesFavor || null, darkestSecret: start.banners?.darkestSecret || null },
  };
}

/** Flatten the pending document into one "draft" object the rule helpers below understand. */
export function toDraft(state, pending) {
  const b = pending.base;
  const ids = b.players.filter((id) => state.players.some((p) => p.id === id));
  const t = pending.throne || {};
  return {
    date: b.date,
    participants: Object.fromEntries(ids.map((id) => [id, { in: true, role: b.roles[id] || 'exile' }])),
    oathGoal: b.oathGoal,
    winnerId: b.winnerId,
    victory: b.victory,
    vision: b.vision,
    banners: b.banners || {},
    legacies: Object.fromEntries(ids.map((id) => [id, pending.sun?.[id]?.entries || buildLegacyEntries(state, id)])),
    relics: Object.fromEntries(ids.map((id) => [id, pending.sun?.[id]?.relics || []])),
    advisers: Object.fromEntries(ids.map((id) => [id, pending.sun?.[id]?.done ? pending.sun[id].advisers || 0 : null])),
    citizens: t.citizens || [],
    legacyPoints: t.legacyPoints || {},
    gifts: t.gifts || {},
    nextOathGoal: t.nextOathGoal || null,
    edifice: t.edifice || '',
    reliquary: t.reliquary ?? null,
    foundations: pending.beacon?.foundations || null,
    world: pending.stars?.world || state.world,
    constellation: pending.stars?.constellation || '',
    story: pending.stars?.story || '',
    inIds: ids,
  };
}

export function computeEmpire(state, d) {
  const winnerRole = d.participants[d.winnerId]?.role || 'exile';
  const citizens = new Set();
  if (winnerRole !== 'exile') {
    for (const p of state.players) {
      const part = d.participants[p.id];
      const role = part?.in ? part.role : p.status;
      if (role === 'citizen' || role === 'chancellor') citizens.add(p.id);
    }
  }
  for (const id of d.citizens || []) citizens.add(id);
  citizens.delete(d.winnerId);
  return { chancellorId: d.winnerId, citizenIds: [...citizens], broke: winnerRole === 'exile', newDynasty: winnerRole === 'citizen', winnerRole };
}

/** Exiles that could be offered Citizenship in the Throne task. */
export function citizenshipCandidates(state, d) {
  const base = computeEmpire(state, { ...d, citizens: [] });
  const imperial = new Set([d.winnerId, ...base.citizenIds]);
  return state.players.filter((p) => !p.retired && !imperial.has(p.id));
}

export function finalLegacies(state, d, pid, empire) {
  // Newly dormant legacies flip back to active for a winning Exile and for players who join the Empire.
  const restore = (pid === d.winnerId && empire.broke) || (d.citizens || []).includes(pid);
  const out = [];
  for (const e of d.legacies?.[pid] || []) {
    if (e.outcome === 'discard') continue;
    const l = { ...e.legacy };
    l.state = e.outcome === 'dormant' && !restore ? 'dormant' : 'active';
    out.push(l);
  }
  return out;
}

export function activeCount(entries) {
  return entries.filter((e) => e.outcome === 'keep' || e.outcome === 'activate').length;
}
export const OVER_LIMIT = (entries) => activeCount(entries) > MAX_ACTIVE_LEGACIES;

export function legacyLog(state, d, empire) {
  const lines = [];
  const name = (id) => state.players.find((p) => p.id === id)?.name || 'Someone';
  for (const [pid, entries] of Object.entries(d.legacies || {})) {
    const restore = (pid === d.winnerId && empire.broke) || (d.citizens || []).includes(pid);
    for (const e of entries) {
      const ln = e.legacy.name || 'a legacy';
      if (e.outcome === 'activate') lines.push(`${name(pid)} activated ${ln}`);
      else if (e.outcome === 'dormant') lines.push(restore ? `${name(pid)} kept ${ln} active (joined the Empire)` : `${name(pid)}'s ${ln} went dormant`);
      else if (e.outcome === 'discard' && e.was === 'active') lines.push(`${name(pid)} discarded ${ln}`);
    }
  }
  return lines;
}

export function computeLineage(state, d, empire, inIds) {
  const winnerLegacies = finalLegacies(state, d, d.winnerId, empire).filter((l) => l.state === 'active');
  const legacyPoints = winnerLegacies.reduce((sum, l) => sum + (d.legacyPoints?.[l.id] || 0), 0);
  const gifts = Object.entries(d.gifts || {}).filter(([pid]) => inIds.includes(pid) && pid !== d.winnerId);
  const given = gifts.reduce((s, [, n]) => s + n, 0);
  const points = Object.fromEntries(inIds.map((pid) => [pid, 0]));
  for (const [pid, n] of gifts) points[pid] = n;
  points[d.winnerId] = WIN_POINTS + legacyPoints - 2 * given;
  return { points, legacyPoints, winnerLegacies, given };
}

export const nextOathOf = (d) => (d.victory === 'vision' && d.vision ? VISION[d.vision].oath : d.nextOathGoal);

const notScepter = (r) => !/grand scepter/i.test(r);
export function defaultReliquary(state, d, empire) {
  return Math.min(5, (empire.broke ? 0 : state.reliquary) + (d.relics?.[d.winnerId] || []).filter(notScepter).length);
}

/** Foundations after the game: current ones, plus any altered by active legacies (those stay altered). */
export function lockedFoundations(state, d, empire) {
  const locked = new Map();
  for (const pid of d.inIds || Object.keys(d.participants)) {
    for (const l of finalLegacies(state, d, pid, empire)) if (l.state === 'active' && l.alters) locked.set(l.alters, l.name || 'a legacy');
  }
  for (const p of state.players) {
    if (d.participants[p.id]) continue;
    for (const l of p.legacies) if (l.state === 'active' && l.alters) locked.set(l.alters, l.name || 'a legacy');
  }
  return locked;
}
export function resultingFoundations(state, d, empire) {
  const f = { ...(d.foundations || state.foundations) };
  for (const k of lockedFoundations(state, d, empire).keys()) f[k] = true;
  return f;
}

/** The op payload for "game.record", built from the shared Chronicle Phase. */
export function buildRecordPayload(state, pending) {
  const d = toDraft(state, pending);
  const inIds = d.inIds;
  const empire = computeEmpire(state, d);
  const lineage = computeLineage(state, d, empire, inIds);
  const nextOath = nextOathOf(d);
  const afterPlayers = {};
  for (const pid of inIds) {
    afterPlayers[pid] = { legacies: finalLegacies(state, d, pid, empire) };
    if (d.advisers[pid] != null) afterPlayers[pid].advisers = d.advisers[pid];
  }
  return {
    game: {
      date: d.date,
      oathGoal: d.oathGoal,
      participants: inIds.map((pid) => ({ playerId: pid, color: state.players.find((p) => p.id === pid)?.color || null, role: d.participants[pid].role })),
      winnerId: d.winnerId,
      victory: d.victory,
      vision: d.vision,
      banners: d.banners,
      relicsRevealed: d.relics,
      lineage: lineage.points,
      scoring: { legacyPoints: lineage.legacyPoints, gifts: d.gifts },
      legacyLog: legacyLog(state, d, empire),
      edifice: d.edifice,
      nextOathGoal: nextOath || null,
      constellation: d.constellation,
      story: d.story,
    },
    after: {
      players: afterPlayers,
      empire: { chancellorId: empire.chancellorId, citizenIds: empire.citizenIds },
      oathGoal: nextOath || null,
      foundations: resultingFoundations(state, d, empire),
      reliquary: d.reliquary ?? defaultReliquary(state, d, empire),
      world: d.world,
    },
  };
}

/** The parts of the Chronicle Phase, who they belong to, and whether they're done. */
export function chronicleTasks(state, pending) {
  const b = pending.base;
  const ids = b.players.filter((id) => state.players.some((p) => p.id === id));
  const beaconHolder = b.banners?.darkestSecret || b.winnerId;
  return [
    ...ids.map((pid) => ({ key: `sun-${pid}`, task: 'sun', title: 'Legacies & relics', owner: pid, done: !!pending.sun?.[pid]?.done, by: pending.sun?.[pid]?.by || null })),
    { key: 'throne', task: 'throne', title: 'The Throne: Citizenship, points & Oath', owner: b.winnerId, done: !!pending.throne?.done, by: pending.throne?.by || null },
    { key: 'beacon', task: 'beacon', title: 'The Beacon: foundations', owner: beaconHolder, done: !!pending.beacon?.done, by: pending.beacon?.by || null },
    { key: 'stars', task: 'stars', title: 'The Stars: map & story', owner: b.winnerId, done: !!pending.stars?.done, by: pending.stars?.by || null },
  ];
}
