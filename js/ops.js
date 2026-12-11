// Every change to a hub is an "op". applyOp takes the current hub state and an op,
// and returns the new state plus a one-line summary for the activity log.
// The browser runs it inside a Firestore transaction, so two phones never overwrite each other:
// if the hub changed in the meantime, Firestore retries the transaction on the fresh state.

import {
  COLOR, SUIT, OATH, VISION, VICTORY, ROLE, FOUNDATION_KEYS, REGIONS,
  MAX_ACTIVE_LEGACIES, eraStandings, roman, emptyWorld,
} from './constants.js';

export class OpError extends Error {}

const ID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function newId(len = 10) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let out = '';
  for (const b of bytes) out += ID_ALPHABET[b % ID_ALPHABET.length];
  return out;
}
const id = () => newId();
const str = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const int = (v, min = 0, max = 999) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};
const oneOf = (v, table, fallback = null) => (v != null && Object.hasOwn(table, v) ? v : fallback);

function findPlayer(state, pid) {
  const p = state.players.find((x) => x.id === pid);
  if (!p) throw new OpError('Unknown player');
  return p;
}
const nameOf = (state, pid) => state.players.find((p) => p.id === pid)?.name || 'someone';

// ---------- sanitizers ----------

function cleanLegacy(l = {}) {
  return {
    id: str(l.id, 20) || id(),
    name: str(l.name, 80),
    suit: oneOf(l.suit, SUIT),
    state: l.state === 'active' ? 'active' : 'dormant',
    alters: FOUNDATION_KEYS.includes(l.alters) ? l.alters : null,
    note: str(l.note, 300),
  };
}

function cleanCard(c = {}) {
  const kind = c.kind === 'edifice' ? 'edifice' : 'denizen';
  return {
    id: str(c.id, 20) || id(),
    name: str(c.name, 80),
    suit: oneOf(c.suit, SUIT),
    kind,
    ruined: kind === 'edifice' ? !!c.ruined : false,
  };
}

function cleanRelic(r = {}) {
  return { id: str(r.id, 20) || id(), name: str(r.name, 80) };
}

function cleanSite(s) {
  if (!s || typeof s !== 'object') return null;
  return {
    id: str(s.id, 20) || id(),
    name: str(s.name, 80),
    imperial: !!s.imperial,
    cards: (Array.isArray(s.cards) ? s.cards : []).slice(0, 8).map(cleanCard),
    relics: (Array.isArray(s.relics) ? s.relics : []).slice(0, 6).map(cleanRelic),
    notes: str(s.notes, 500),
  };
}

export function cleanWorld(w) {
  const out = emptyWorld();
  if (!w || typeof w !== 'object') return out;
  for (const r of REGIONS) {
    const src = Array.isArray(w.sites?.[r.key]) ? w.sites[r.key] : [];
    out.sites[r.key] = Array.from({ length: r.slots }, (_, i) => cleanSite(src[i]));
  }
  out.atlas = (Array.isArray(w.atlas) ? w.atlas : []).slice(0, 30).map(cleanSite).filter(Boolean);
  out.notes = str(w.notes, 2000);
  return out;
}

function cleanFoundations(f, current) {
  const out = { ...current };
  if (f && typeof f === 'object') for (const k of FOUNDATION_KEYS) if (k in f) out[k] = !!f[k];
  return out;
}

// ---------- the reducer ----------

const handlers = {
  'hub.update'(s, p) {
    if (p.name != null) s.name = str(p.name, 80) || s.name;
    if (p.eraTarget != null) s.settings.eraTarget = int(p.eraTarget, 1, 500);
    return 'Updated hub settings';
  },

  'player.add'(s, p) {
    const name = str(p.name, 40);
    if (!name) throw new OpError('A player needs a name');
    if (s.players.length >= 16) throw new OpError('That is a lot of players. 16 is the limit.');
    const player = {
      id: id(), name,
      color: oneOf(p.color, COLOR, null),
      status: 'exile', legacies: [], advisers: 0, notes: '', retired: false,
      createdAt: new Date().toISOString(),
    };
    s.players.push(player);
    return { summary: `Added ${name}`, result: { playerId: player.id } };
  },

  'player.update'(s, p) {
    const pl = findPlayer(s, p.id);
    if (p.name != null) pl.name = str(p.name, 40) || pl.name;
    if (p.color !== undefined) pl.color = oneOf(p.color, COLOR, null);
    if (p.notes != null) pl.notes = str(p.notes, 1000);
    if (p.advisers != null) pl.advisers = int(p.advisers, 0, 3);
    if (p.retired != null) pl.retired = !!p.retired;
    return `Updated ${pl.name}`;
  },

  'player.remove'(s, p) {
    const pl = findPlayer(s, p.id);
    const played = s.games.some((g) => g.participants.some((x) => x.playerId === pl.id));
    if (played) { pl.retired = true; return `Retired ${pl.name}`; }
    s.players = s.players.filter((x) => x.id !== pl.id);
    return `Removed ${pl.name}`;
  },

  'legacy.add'(s, p) {
    const pl = findPlayer(s, p.playerId);
    if (pl.legacies.length >= 12) throw new OpError('Too many legacies on one lineage');
    const l = cleanLegacy(p.legacy);
    l.id = id();
    pl.legacies.push(l);
    if (l.state === 'active' && l.alters) s.foundations[l.alters] = true;
    return `${pl.name} gained ${l.state === 'active' ? `the legacy ${l.name || 'a legacy'}` : 'a dormant legacy'}`;
  },

  'legacy.update'(s, p) {
    const pl = findPlayer(s, p.playerId);
    const idx = pl.legacies.findIndex((l) => l.id === p.legacyId);
    if (idx < 0) throw new OpError('Unknown legacy');
    const merged = cleanLegacy({ ...pl.legacies[idx], ...p.patch, id: p.legacyId });
    pl.legacies[idx] = merged;
    if (merged.state === 'active' && merged.alters) s.foundations[merged.alters] = true;
    return `Updated a legacy of ${pl.name}`;
  },

  'legacy.remove'(s, p) {
    const pl = findPlayer(s, p.playerId);
    pl.legacies = pl.legacies.filter((l) => l.id !== p.legacyId);
    return `Discarded a legacy of ${pl.name}`;
  },

  'empire.set'(s, p) {
    const chancellorId = p.chancellorId || null;
    if (chancellorId) findPlayer(s, chancellorId);
    const citizens = new Set((p.citizenIds || []).filter((x) => x !== chancellorId));
    for (const pl of s.players) {
      pl.status = pl.id === chancellorId ? 'chancellor' : citizens.has(pl.id) && chancellorId ? 'citizen' : 'exile';
    }
    return chancellorId ? `${nameOf(s, chancellorId)} rules as Chancellor` : 'The Empire is no more';
  },

  'oath.set'(s, p) {
    s.oathGoal = oneOf(p.goal, OATH, null);
    return s.oathGoal ? `Oathkeeper goal set to ${OATH[s.oathGoal].label}` : 'Cleared the Oathkeeper goal';
  },

  'foundation.set'(s, p) {
    if (!FOUNDATION_KEYS.includes(p.key)) throw new OpError('Unknown foundation');
    s.foundations[p.key] = !!p.altered;
    return `Foundation ${p.key} ${p.altered ? 'altered' : 'restored'}`;
  },

  'reliquary.set'(s, p) {
    s.reliquary = int(p.count, 0, 5);
    return `Reliquary holds ${s.reliquary} relic${s.reliquary === 1 ? '' : 's'}`;
  },

  'world.set'(s, p) {
    s.world = cleanWorld(p.world);
    return 'Updated the world map';
  },

  'game.record'(s, p) {
    const g = p.game || {};
    const participants = (Array.isArray(g.participants) ? g.participants : [])
      .filter((x) => s.players.some((pl) => pl.id === x.playerId))
      .map((x) => ({ playerId: x.playerId, color: oneOf(x.color, COLOR, null), role: oneOf(x.role, ROLE, 'exile') }));
    if (participants.length < 1) throw new OpError('Pick who played');
    const inGame = new Set(participants.map((x) => x.playerId));
    const winnerId = inGame.has(g.winnerId) ? g.winnerId : null;
    if (!winnerId) throw new OpError('Pick the winner');
    const pidOrNull = (v) => (inGame.has(v) ? v : null);

    const lineage = {};
    for (const [pid, pts] of Object.entries(g.lineage || {})) if (inGame.has(pid)) lineage[pid] = int(pts, 0, 99);

    const relicsRevealed = {};
    for (const [pid, list] of Object.entries(g.relicsRevealed || {})) {
      if (inGame.has(pid) && Array.isArray(list)) relicsRevealed[pid] = list.map((x) => str(x, 60)).filter(Boolean).slice(0, 12);
    }

    const game = {
      id: id(),
      number: Math.max(s.gameSeq || 0, s.games.reduce((m, x) => Math.max(m, x.number), 0)) + 1,
      era: s.era.number,
      date: /^\d{4}-\d{2}-\d{2}$/.test(g.date || '') ? g.date : new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
      oathGoal: oneOf(g.oathGoal, OATH, null),
      participants,
      winnerId,
      victory: oneOf(g.victory, VICTORY, 'other'),
      vision: g.victory === 'vision' ? oneOf(g.vision, VISION, null) : null,
      banners: { peoplesFavor: pidOrNull(g.banners?.peoplesFavor), darkestSecret: pidOrNull(g.banners?.darkestSecret) },
      relicsRevealed,
      lineage,
      scoring: {
        legacyPoints: int(g.scoring?.legacyPoints, 0, 99),
        gifts: Object.fromEntries(Object.entries(g.scoring?.gifts || {}).filter(([k]) => inGame.has(k)).map(([k, v]) => [k, int(v, 0, 50)])),
      },
      legacyLog: (Array.isArray(g.legacyLog) ? g.legacyLog : []).slice(0, 60).map((x) => str(x, 160)),
      edifice: str(g.edifice, 80),
      nextOathGoal: oneOf(g.nextOathGoal, OATH, null),
      constellation: str(g.constellation, 80),
      story: str(g.story, 5000),
      worldAfter: null,
    };

    // Apply the Chronicle Phase results to the hub.
    const after = p.after || {};
    for (const [pid, upd] of Object.entries(after.players || {})) {
      const pl = s.players.find((x) => x.id === pid);
      if (!pl) continue;
      if (Array.isArray(upd.legacies)) pl.legacies = upd.legacies.slice(0, 12).map(cleanLegacy);
      }
    if (after.empire) {
      handlers['empire.set'](s, after.empire);
    }
    if (after.oathGoal !== undefined) s.oathGoal = oneOf(after.oathGoal, OATH, null);
    if (after.foundations) s.foundations = cleanFoundations(after.foundations, s.foundations);
    if (after.reliquary != null) s.reliquary = int(after.reliquary, 0, 5);
    if (after.world) s.world = cleanWorld(after.world);
    game.worldAfter = structuredClone(s.world);
    game.rolesAfter = Object.fromEntries(s.players.map((pl) => [pl.id, pl.status]));
    game.legaciesAfter = Object.fromEntries(participants.map((x) => [x.playerId, structuredClone(s.players.find((pl) => pl.id === x.playerId).legacies)]));

    s.games.push(game);
    s.gameSeq = game.number;
    for (const [pid, upd] of Object.entries(after.players || {})) {
      const pl = s.players.find((x) => x.id === pid);
      if (pl && upd.advisers != null) pl.advisers = int(upd.advisers, 0, 3);
    }
    const pts = lineage[winnerId] ?? 0;
    return {
      summary: `Recorded game ${game.number}: ${nameOf(s, winnerId)} won (${VICTORY[game.victory].label}, +${pts})`,
      result: { gameId: game.id },
    };
  },

  'game.update'(s, p) {
    const g = s.games.find((x) => x.id === p.id);
    if (!g) throw new OpError('Unknown game');
    const patch = p.patch || {};
    if (patch.date && /^\d{4}-\d{2}-\d{2}$/.test(patch.date)) g.date = patch.date;
    if (patch.constellation != null) g.constellation = str(patch.constellation, 80);
    if (patch.story != null) g.story = str(patch.story, 5000);
    if (patch.edifice != null) g.edifice = str(patch.edifice, 80);
    if (patch.victory) g.victory = oneOf(patch.victory, VICTORY, g.victory);
    if (patch.lineage && typeof patch.lineage === 'object') {
      const inGame = new Set(g.participants.map((x) => x.playerId));
      g.lineage = {};
      for (const [pid, pts] of Object.entries(patch.lineage)) if (inGame.has(pid)) g.lineage[pid] = int(pts, 0, 99);
    }
    return `Edited game ${g.number}`;
  },

  'game.remove'(s, p) {
    const g = s.games.find((x) => x.id === p.id);
    if (!g) throw new OpError('Unknown game');
    s.games = s.games.filter((x) => x.id !== p.id);
    return `Deleted game ${g.number} from the chronicle`;
  },

  'era.start'(s) {
    const standings = eraStandings(s).filter((x) => s.players.some((p) => p.id === x.playerId));
    const top = standings[0]?.points ?? 0;
    const finished = {
      number: s.era.number,
      startedAt: s.era.startedAt,
      endedAt: new Date().toISOString(),
      standings,
      winnerIds: top > 0 ? standings.filter((x) => x.points === top).map((x) => x.playerId) : [],
    };
    s.pastEras.push(finished);
    s.era = { number: s.era.number + 1, startedAt: finished.endedAt };
    const who = finished.winnerIds.map((w) => nameOf(s, w)).join(' & ');
    return `Era ${roman(finished.number)} ended${who ? ` - ${who} won` : ''}. Era ${roman(s.era.number)} begins.`;
  },
};

export const OP_TYPES = Object.keys(handlers);

export function applyOp(state, op) {
  const fn = handlers[op?.type];
  if (!fn) throw new OpError(`Unknown change: ${op?.type}`);
  const next = structuredClone(state);
  const out = fn(next, op.payload || {});
  const { summary, result } = typeof out === 'string' ? { summary: out, result: null } : out;
  // Keep the active-legacy limit honest without losing data: flag it, don't delete.
  for (const pl of next.players) {
    pl.overLegacyLimit = pl.legacies.filter((l) => l.state === 'active').length > MAX_ACTIVE_LEGACIES;
  }
  return { state: next, summary, result };
}

/**
 * The hub document as it is stored in Firestore: the hub state without its games (each game is
 * its own document), plus bookkeeping fields. Every write of the hub document goes through here.
 */
export function toHubDoc(state, meta) {
  const { games: _games, ...core } = state;
  return { ...core, ...meta };
}

/** Mirror of the hub check in firestore.rules (ckValidHub), used by the demo store and the tests. */
export function hubDocProblem(d) {
  if (d.schema !== 1) return 'schema must be 1';
  if (typeof d.name !== 'string' || !d.name.length || d.name.length > 80) return 'bad name';
  if (!Array.isArray(d.players) || d.players.length > 16) return 'bad players';
  if (!Number.isInteger(d.version)) return 'version must be an integer';
  if (!Array.isArray(d.undo) || d.undo.length > 40) return 'bad undo stack';
  for (const k of ['world', 'foundations', 'era', 'settings']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) return `${k} must be a map`;
  if ('games' in d) return 'games must not be stored in the hub document';
  return null;
}
