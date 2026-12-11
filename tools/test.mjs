// Run with: node tools/test.mjs   (no install needed; Node 20 or newer)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOp } from '../js/ops.js';
import { initialState, eraStandings } from '../js/constants.js';
import { buildPending, buildRecordPayload, chronicleTasks, toDraft, computeEmpire } from '../js/chronicle.js';

function hub(names = ['Anna', 'Ben', 'Cara']) {
  let s = { ...initialState('Test'), games: [] };
  const ids = {};
  for (const n of names) {
    const out = applyOp(s, { type: 'player.add', payload: { name: n, color: 'red' } });
    s = out.state; ids[n] = out.result.playerId;
  }
  return { s, ids };
}
const op = (s, type, payload) => applyOp(s, { type, payload }).state;

test('a hub starts with an empty 2/3/3 map and no Empire', () => {
  const s = initialState('X');
  assert.deepEqual(Object.values(s.world.sites).map((r) => r.length), [2, 3, 3]);
  assert.equal(s.era.number, 1);
});

test('the shared Chronicle Phase: an Exile usurps, the Empire breaks, players fill in their own legacies', () => {
  let { s, ids } = hub();
  s = op(s, 'empire.set', { chancellorId: ids.Anna, citizenIds: [ids.Ben] });
  s = op(s, 'legacy.add', { playerId: ids.Ben, legacy: { name: 'Old Ways', suit: 'hearth', state: 'active' } });
  const benLegacy = s.players.find((p) => p.id === ids.Ben).legacies[0];

  // Host: who played, how it ended.
  const pending = buildPending(s, {
    date: '2026-12-11',
    participants: { [ids.Anna]: { in: true, role: 'chancellor' }, [ids.Ben]: { in: true, role: 'citizen' }, [ids.Cara]: { in: true, role: 'exile' } },
    winnerId: ids.Cara, victory: 'usurper', oathGoal: 'supremacy', banners: { darkestSecret: ids.Cara },
  }, 'Anna');
  assert.equal(pending.gameNumber, 1);
  assert.equal(chronicleTasks(s, pending).length, 3 + 3);
  assert.equal(chronicleTasks(s, pending).find((t) => t.task === 'beacon').owner, ids.Cara);

  // Cara on her phone: activates the legacy she drew at setup, reveals a relic.
  const cara = pending.sun[ids.Cara];
  const setup = cara.entries.find((e) => e.fromSetup);
  setup.outcome = 'activate';
  Object.assign(setup.legacy, { name: 'Children of the Wild', suit: 'beast', alters: 'II' });
  cara.relics = ['Ring of Devotion'];
  cara.done = true;
  // Ben keeps his legacy (Citizens don't have to maintain theirs).
  pending.sun[ids.Ben].done = true;
  // Cara's Throne: 2 legacy points, gives 1 point to Anna, swears Protection.
  Object.assign(pending.throne, { legacyPoints: { [setup.legacy.id]: 2 }, gifts: { [ids.Anna]: 1 }, nextOathGoal: 'protection', done: true });

  const payload = buildRecordPayload(s, pending);
  s = op(s, 'game.record', payload);

  const byName = (n) => s.players.find((p) => p.id === ids[n]);
  assert.equal(byName('Cara').status, 'chancellor');
  assert.equal(byName('Anna').status, 'exile');      // the Empire broke
  assert.equal(byName('Ben').status, 'exile');
  assert.deepEqual(byName('Ben').legacies.map((l) => [l.id, l.state]), [[benLegacy.id, 'active']]);
  assert.equal(byName('Cara').legacies[0].name, 'Children of the Wild');
  assert.equal(s.foundations.II, true);             // altered by the new legacy
  assert.equal(s.oathGoal, 'protection');
  assert.equal(s.reliquary, 1);                     // emptied, then Cara's relic
  const g = s.games[0];
  assert.deepEqual([g.lineage[ids.Cara], g.lineage[ids.Anna], g.lineage[ids.Ben]], [3, 1, 0]); // 3 + 2 - 2, gift 1
  assert.equal(s.gameSeq, 1);
});

test('an Exile who becomes a Citizen gets their newly dormant legacies back', () => {
  let { s, ids } = hub();
  s = op(s, 'legacy.add', { playerId: ids.Ben, legacy: { name: 'Keeper', state: 'active' } });
  const pending = buildPending(s, {
    participants: { [ids.Anna]: { in: true, role: 'exile' }, [ids.Ben]: { in: true, role: 'exile' } },
    winnerId: ids.Anna, victory: 'oathkeeper',
  });
  pending.sun[ids.Ben].entries[0].outcome = 'dormant';
  const d = toDraft(s, pending);
  assert.equal(computeEmpire(s, d).broke, true);
  pending.throne.citizens = [ids.Ben];
  s = op(s, 'game.record', buildRecordPayload(s, pending));
  const ben = s.players.find((p) => p.id === ids.Ben);
  assert.equal(ben.status, 'citizen');
  assert.equal(ben.legacies[0].state, 'active');
  assert.equal(s.players.find((p) => p.id === ids.Cara).status, 'exile'); // didn't play, stays an Exile
});

test('a Vision win swears the matching Oath', () => {
  let { s, ids } = hub(['Anna', 'Ben']);
  const pending = buildPending(s, {
    participants: { [ids.Anna]: { in: true, role: 'exile' }, [ids.Ben]: { in: true, role: 'exile' } },
    winnerId: ids.Ben, victory: 'vision', vision: 'faith',
  });
  pending.throne.nextOathGoal = 'people'; // ignored: the Vision decides
  s = op(s, 'game.record', buildRecordPayload(s, pending));
  assert.equal(s.oathGoal, 'devotion');
});

test('unfinished parts keep safe defaults: active legacies kept, setup legacy lost, map unchanged', () => {
  let { s, ids } = hub(['Anna', 'Ben']);
  s = op(s, 'legacy.add', { playerId: ids.Anna, legacy: { name: 'Lore', state: 'active' } });
  s = op(s, 'world.set', { world: { sites: { cradle: [{ name: 'Hall', imperial: true }] } } });
  const pending = buildPending(s, {
    participants: { [ids.Anna]: { in: true, role: 'exile' }, [ids.Ben]: { in: true, role: 'exile' } },
    winnerId: ids.Anna, victory: 'usurper',
  });
  s = op(s, 'game.record', buildRecordPayload(s, pending));
  assert.deepEqual(s.players.find((p) => p.id === ids.Anna).legacies.map((l) => l.name), ['Lore']);
  assert.equal(s.players.find((p) => p.id === ids.Ben).legacies.length, 0);
  assert.equal(s.world.sites.cradle[0].name, 'Hall');
});

test('starting a new era resets points but keeps the history', () => {
  let { s, ids } = hub(['Anna']);
  s = op(s, 'game.record', { game: { participants: [{ playerId: ids.Anna }], winnerId: ids.Anna, victory: 'other', lineage: { [ids.Anna]: 21 } } });
  s = op(s, 'era.start', {});
  assert.equal(s.era.number, 2);
  assert.deepEqual(s.pastEras[0].winnerIds, [ids.Anna]);
  assert.equal(eraStandings(s)[0].points, 0);
  assert.equal(s.games.length, 1);
});

test('bad input is rejected without changing anything', () => {
  const { s } = hub();
  assert.throws(() => applyOp(s, { type: 'player.add', payload: { name: '  ' } }), /needs a name/);
  assert.throws(() => applyOp(s, { type: 'game.record', payload: { game: {} } }), /Pick who played/);
  assert.throws(() => applyOp(s, { type: 'nope' }), /Unknown change/);
});

test('the world map always has 2 / 3 / 3 slots, whatever is sent', () => {
  const { s } = hub([]);
  const w = op(s, 'world.set', { world: { sites: { cradle: [{ name: 'A', cards: [{ name: 'X', suit: 'order' }] }, null, { name: 'extra' }] } } }).world;
  assert.equal(w.sites.cradle.length, 2);
  assert.equal(w.sites.provinces.length, 3);
  assert.equal(w.sites.cradle[0].cards[0].suit, 'order');
});

test('nothing in the hub state uses nested arrays (Firestore cannot store them)', () => {
  let { s, ids } = hub();
  const pending = buildPending(s, { participants: { [ids.Anna]: { in: true, role: 'exile' } }, winnerId: ids.Anna, victory: 'usurper' });
  s = op(s, 'game.record', buildRecordPayload(s, pending));
  const check = (v, inArray = false) => {
    if (Array.isArray(v)) { assert.ok(!inArray, 'nested array found'); v.forEach((x) => check(x, true)); } else if (v && typeof v === 'object') Object.values(v).forEach((x) => check(x));
  };
  check(s);
  check(pending);
});

// GitHub Pages serves the site from a folder (https://you.github.io/<repo>/), so every path must be relative.
test('the page, manifest and service worker only use relative paths', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = (f) => readFile(new URL(`../${f}`, import.meta.url), 'utf8');
  const html = await read('index.html');
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) assert.ok(!m[1].startsWith('/'), `absolute path in index.html: ${m[1]}`);
  const manifest = JSON.parse(await read('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  for (const i of manifest.icons) assert.ok(!i.src.startsWith('/'), `absolute icon path: ${i.src}`);
  assert.ok((await read('js/main.js')).includes("register('sw.js')"));
});

test('js/config.js holds only the config object (the Firebase console snippet also has imports, which break the site)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../js/config.js', import.meta.url), 'utf8');
  assert.ok(!/^\s*import\s/m.test(src), 'js/config.js must not contain import lines: paste only the firebaseConfig object');
  assert.ok(!/initializeApp|getAnalytics/.test(src.replace(/\/\/.*$/gm, '')), 'js/config.js must not call initializeApp/getAnalytics: the app does that itself');
  const { firebaseConfig } = await import('../js/config.js');
  assert.ok(firebaseConfig === null || typeof firebaseConfig.projectId === 'string', 'firebaseConfig must be exported (export const firebaseConfig = {...})');
});

test('every hub document the app writes passes the Firestore rules check', async () => {
  const { toHubDoc, hubDocProblem } = await import('../js/ops.js');
  const meta = { version: 1, logSeq: 0, undo: [], updatedAt: 'now', lastChange: null };
  const fresh = initialState('New hub');
  assert.equal(hubDocProblem(toHubDoc(fresh, meta)), null, 'a brand-new hub');
  let { s } = hub();
  s = op(s, 'game.record', { game: { participants: [{ playerId: s.players[0].id }], winnerId: s.players[0].id, victory: 'other' } });
  assert.equal(hubDocProblem(toHubDoc(s, { ...meta, version: 2 })), null, 'a hub with games');
  assert.match(hubDocProblem({ ...fresh, ...meta }), /games/, 'storing games inside the hub document is refused, like the real rules do');
});
