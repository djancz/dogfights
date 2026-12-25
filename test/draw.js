/* Nakreslí celou kampaň jedné éry ve falešném prohlížeči; soubory draw1–3 běží souběžně */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./browser');
const { DT, autopilot } = require('./helpers');
const { PLANE } = require('./fly');

module.exports = (era) => test(`every mission is drawn without errors, era ${era}`, () => {
  for (let level = 0; level < 16; level++) {
    const small = level % 3 === 0, game = openGame({ search: `?auto=${level % 4 === 3 ? 'coop' : 'bots'}&era=${era}&level=${level}&plane=${PLANE[era]}`, paint: true, width: small ? 844 : 1280, height: small ? 390 : 720 });
    const { DF, S } = game;
    DF.Input.read = () => autopilot(DF, S.game);
    game.run(6);
    for (let i = 0; i < 10 / DT && !S.game.over; i++) { S.game.step(DT, autopilot(DF, S.game)); if (i % 30 === 0) game.run(1); } // boj proběhne rychle, kreslí se jen občas
    S.game.over = { win: true, t: S.game.t, bonus: 1000, lost: [] }; // i zpomalený konec a výsledek
    game.run(80, 45);
    assert.equal(S.state, 'over', `mission ${level + 1}`);
    assert.deepEqual(game.problems, [], `mission ${level + 1}`);
  }
});
