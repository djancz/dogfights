/* Všechny mise a režimy jedné éry. Každá éra má vlastní soubor *.test.js, aby běžely souběžně. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');
const { PLANE, MATE, fly } = require('./fly');

module.exports = (era) => {
  test(`campaign, era ${era}`, () => {
    const { LEVELS, DIFFS } = loadGame();
    LEVELS.forEach((lv, level) => fly({ mode: 'bots', era, level, diff: DIFFS[level % 3], seed: 1 + level, players: [{ type: PLANE[era] }] }));
  });
  test(`special orders, Survival, co-op, duel and the front, era ${era}`, () => {
    for (const two of [false, true]) fly({ mode: 'bots', front: true, era, diff: two ? 'hard' : 'normal', seed: 4, players: [{ type: PLANE[era] }].concat(two ? [{ type: PLANE[era] }] : []) }, { seconds: 100 });
    for (let seed = 1; seed <= 8; seed++) fly({ mode: 'bots', era, orders: seed, seed, diff: 'normal', players: [{ type: PLANE[era] }] }, { seconds: 45 });
    fly({ mode: 'bots', era, survival: true, diff: 'normal', seed: 5, players: [{ type: PLANE[era] }] }, { seconds: 150 });
    fly({ mode: 'bots', era, level: 7, diff: 'normal', seed: 5, players: [{ type: PLANE[era] }, { type: PLANE[era] }] });
    const g = fly({ mode: 'versus', era, target: 3, wings: 1, seed: 9, players: [{ type: PLANE[era] }, { type: MATE[era] }] }, { seconds: 240 });
    assert.ok(g.slots[0].kills + g.slots[1].kills > 0, 'nobody was shot down in the duel');
  });
};
