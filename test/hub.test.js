// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, normalizeCode, formatCode } from '../server/db.js';
import { eraStandings } from '../public/js/constants.js';

function setup() {
  const db = openDb(':memory:');
  const hub = db.createHub('Test');
  const add = (name) => db.applyOp(hub.code, { type: 'player.add', payload: { name, color: 'red' } }).result.playerId;
  return { db, code: hub.code, add };
}

test('hub codes are 8 readable characters and normalize from any spelling', () => {
  const { code } = setup();
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(normalizeCode(formatCode(code).toLowerCase()), code);
});

test('recording a game crowns the winner, scores lineage points and applies legacies', () => {
  const { db, code, add } = setup();
  const anna = add('Anna');
  const ben = add('Ben');
  db.applyOp(code, { type: 'empire.set', payload: { chancellorId: anna, citizenIds: [] } });
  const { hub } = db.applyOp(code, {
    type: 'game.record',
    payload: {
      game: {
        participants: [{ playerId: anna, role: 'chancellor' }, { playerId: ben, role: 'exile' }],
        winnerId: ben, victory: 'vision', vision: 'faith', oathGoal: 'supremacy',
        lineage: { [ben]: 5, [anna]: 0 },
      },
      after: {
        empire: { chancellorId: ben, citizenIds: [] },
        players: { [ben]: { legacies: [{ name: 'Lore Keeper', suit: 'arcane', state: 'active', alters: 'IV' }] } },
        oathGoal: 'devotion',
        foundations: { IV: true },
      },
    },
  });
  const s = hub.state;
  assert.equal(s.players.find((p) => p.id === ben).status, 'chancellor');
  assert.equal(s.players.find((p) => p.id === anna).status, 'exile');
  assert.equal(s.oathGoal, 'devotion');
  assert.equal(s.foundations.IV, true);
  assert.equal(s.games[0].number, 1);
  assert.equal(s.games[0].vision, 'faith');
  assert.deepEqual(eraStandings(s).find((x) => x.playerId === ben), { playerId: ben, points: 5 });
});

test('undo restores the previous state, one change at a time', () => {
  const { db, code, add } = setup();
  add('Anna');
  add('Ben');
  assert.equal(db.getHub(code).state.players.length, 2);
  db.undo(code);
  assert.equal(db.getHub(code).state.players.length, 1);
  db.undo(code);
  assert.equal(db.getHub(code).state.players.length, 0);
  assert.throws(() => db.undo(code), /Nothing to undo/);
});

test('starting a new era resets points but keeps the history', () => {
  const { db, code, add } = setup();
  const anna = add('Anna');
  db.applyOp(code, { type: 'game.record', payload: { game: { participants: [{ playerId: anna }], winnerId: anna, victory: 'other', lineage: { [anna]: 21 } } } });
  const { hub } = db.applyOp(code, { type: 'era.start' });
  assert.equal(hub.state.era.number, 2);
  assert.deepEqual(hub.state.pastEras[0].winnerIds, [anna]);
  assert.equal(eraStandings(hub.state)[0].points, 0);
  assert.equal(hub.state.games.length, 1);
});

test('bad input is rejected and never corrupts the hub', () => {
  const { db, code } = setup();
  assert.throws(() => db.applyOp(code, { type: 'player.add', payload: { name: '   ' } }), /needs a name/);
  assert.throws(() => db.applyOp(code, { type: 'game.record', payload: { game: {} } }), /Pick who played/);
  assert.throws(() => db.applyOp(code, { type: 'nope' }), /Unknown change/);
  assert.equal(db.getHub(code).version, 1);
});

test('the world map always has 2 / 3 / 3 slots, whatever is sent', () => {
  const { db, code } = setup();
  const { hub } = db.applyOp(code, { type: 'world.set', payload: { world: { sites: { cradle: [{ name: 'A', cards: [{ name: 'X', suit: 'order' }] }, null, { name: 'extra' }] } } } });
  assert.equal(hub.state.world.sites.cradle.length, 2);
  assert.equal(hub.state.world.sites.provinces.length, 3);
  assert.equal(hub.state.world.sites.cradle[0].cards[0].suit, 'order');
});

test('exported hubs can be imported into a new hub', () => {
  const { db, code, add } = setup();
  add('Anna');
  const exported = { app: 'chronicle-keeper', code, state: db.getHub(code).state };
  const copy = db.createHub(null, exported);
  assert.notEqual(copy.code, code);
  assert.equal(copy.state.players[0].name, 'Anna');
});
