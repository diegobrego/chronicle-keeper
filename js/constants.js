// Game vocabulary for Oath: New Foundations.
// Shared by the browser and the server (the server imports this file directly).

export const SUITS = [
  { key: 'discord', label: 'Discord', color: '#4b4650' },
  { key: 'arcane', label: 'Arcane', color: '#7a4ea3' },
  { key: 'order', label: 'Order', color: '#b13a2f' },
  { key: 'hearth', label: 'Hearth', color: '#d6822a' },
  { key: 'beast', label: 'Beast', color: '#6c8a24' },
  { key: 'nomad', label: 'Nomad', color: '#2a8a8a' },
];
export const SUIT = Object.fromEntries(SUITS.map((s) => [s.key, s]));

// The map: the Cradle has two sites, the Provinces and the Hinterland three each.
export const REGIONS = [
  { key: 'cradle', label: 'Cradle', slots: 2 },
  { key: 'provinces', label: 'Provinces', slots: 3 },
  { key: 'hinterland', label: 'Hinterland', slots: 3 },
];

// The six foundation setup cards. Each has a normal and an altered side.
export const FOUNDATIONS = [
  { key: 'I', normal: 'Imperial Maps', altered: 'Wide Horizons' },
  { key: 'II', normal: 'Powerful Tribes', altered: 'Movers and Shakers' },
  { key: 'III', normal: 'Quiet Ambitions', altered: 'Public Ambitions' },
  { key: 'IV', normal: 'Ties of Fellowship', altered: 'Teeming World' },
  { key: 'V', normal: "Mob's Favor", altered: 'Grand Council' },
  { key: 'VI', normal: 'Wandering Flame', altered: 'Festival' },
];
export const FOUNDATION_KEYS = FOUNDATIONS.map((f) => f.key);

// Oathkeeper goals (one is in force each game).
export const OATH_GOALS = [
  { key: 'supremacy', label: 'Supremacy', oath: 'Oath of Supremacy', goal: 'Rule the most sites', successor: 'Hold more relics than the Chancellor and each other Citizen' },
  { key: 'people', label: 'The People', oath: 'Oath of the People', goal: "Hold the People's Favor", successor: 'Hold the Darkest Secret' },
  { key: 'protection', label: 'Protection', oath: 'Oath of Protection', goal: 'Hold the most relics', successor: "Hold the People's Favor" },
  { key: 'devotion', label: 'Devotion', oath: 'Oath of Devotion', goal: 'Hold the Darkest Secret', successor: 'Hold the Grand Scepter' },
];
export const OATH = Object.fromEntries(OATH_GOALS.map((o) => [o.key, o]));

// Visions, and the Oathkeeper goal each one becomes when an Exile wins with it.
export const VISIONS = [
  { key: 'conquest', label: 'Conquest', goal: 'Most sites', oath: 'supremacy' },
  { key: 'rebellion', label: 'Rebellion', goal: "People's Favor", oath: 'people' },
  { key: 'sanctuary', label: 'Sanctuary', goal: 'Most relics', oath: 'protection' },
  { key: 'faith', label: 'Faith', goal: 'Darkest Secret', oath: 'devotion' },
];
export const VISION = Object.fromEntries(VISIONS.map((v) => [v.key, v]));

export const VICTORIES = [
  { key: 'oathkeeper', label: 'Oathkeeper', roles: ['exile'], hint: 'An Exile held the Oathkeeper title long enough' },
  { key: 'usurper', label: 'Usurper', roles: ['exile'], hint: 'An Exile held the title on its Usurper side' },
  { key: 'vision', label: 'Vision', roles: ['exile'], hint: 'An Exile completed a revealed Vision' },
  { key: 'stable_regime', label: 'Stable Regime', roles: ['chancellor'], hint: 'The end die rolled in favour of the Empire' },
  { key: 'successor', label: 'Successor', roles: ['citizen'], hint: "A Citizen met the Successor goal and stole the Chancellor's win" },
  { key: 'war_exhaustion', label: 'War Exhaustion', roles: ['chancellor', 'exile'], hint: 'Round eight ended' },
  { key: 'other', label: 'Other', roles: ['chancellor', 'citizen', 'exile'], hint: '' },
];
export const VICTORY = Object.fromEntries(VICTORIES.map((v) => [v.key, v]));

export const ROLES = [
  { key: 'chancellor', label: 'Chancellor' },
  { key: 'citizen', label: 'Citizen' },
  { key: 'exile', label: 'Exile' },
];
export const ROLE = Object.fromEntries(ROLES.map((r) => [r.key, r]));

// Lineage colors. Purple belongs to the Empire, so it is not offered here.
export const COLORS = [
  { key: 'red', label: 'Red', hex: '#c0392b' },
  { key: 'blue', label: 'Blue', hex: '#2f6db5' },
  { key: 'yellow', label: 'Yellow', hex: '#e2b52b' },
  { key: 'white', label: 'White', hex: '#efe9dc' },
  { key: 'brown', label: 'Brown', hex: '#7a5230' },
  { key: 'black', label: 'Black', hex: '#2a2a2e' },
  { key: 'green', label: 'Green', hex: '#3d8a4a' },
  { key: 'orange', label: 'Orange', hex: '#e07b2c' },
];
export const COLOR = Object.fromEntries(COLORS.map((c) => [c.key, c]));
export const IMPERIAL_PURPLE = '#5d3b84';

export const LEGACY_STATES = ['active', 'dormant'];
export const MAX_ACTIVE_LEGACIES = 3;
export const WIN_POINTS = 3;
export const DEFAULT_ERA_TARGET = 20;

export function roman(n) {
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out || '0';
}

export function emptyWorld() {
  const sites = {};
  for (const r of REGIONS) sites[r.key] = Array.from({ length: r.slots }, () => null);
  return { sites, atlas: [], notes: '' };
}

export function initialState(name) {
  const now = new Date().toISOString();
  return {
    schema: 1,
    name: name || 'Our Oath Chronicle',
    createdAt: now,
    settings: { eraTarget: DEFAULT_ERA_TARGET },
    era: { number: 1, startedAt: now },
    pastEras: [],
    players: [],
    oathGoal: null,
    foundations: Object.fromEntries(FOUNDATION_KEYS.map((k) => [k, false])),
    reliquary: 0,
    world: emptyWorld(),
    gameSeq: 0,
    games: [],
  };
}

// Lineage points per player for one era, computed from the recorded games.
export function eraStandings(state, eraNumber = state.era.number) {
  const totals = new Map(state.players.map((p) => [p.id, 0]));
  for (const g of state.games) {
    if (g.era !== eraNumber) continue;
    for (const [pid, pts] of Object.entries(g.lineage || {})) {
      totals.set(pid, (totals.get(pid) || 0) + (Number(pts) || 0));
    }
  }
  return [...totals.entries()]
    .map(([playerId, points]) => ({ playerId, points }))
    .sort((a, b) => b.points - a.points);
}
