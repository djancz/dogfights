/* Nakreslí celou kampaň jedné éry ve falešném prohlížeči; soubory draw1–3 běží souběžně */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./browser');
const { DT, autopilot } = require('./helpers');
const { PLANE } = require('./fly');

module.exports = (era) => {
  test(`the battle for the front is drawn without errors, era ${era}`, () => {
    for (const [theme, small] of [['day', false], ['winter', true], ['night', false]]) {
      const game = openGame({ search: `?auto=front&era=${era}&theme=${theme}&seed=${era + 4}&plane=${PLANE[era]}`, paint: true, width: small ? 844 : 1280, height: small ? 390 : 720 }), { DF, S } = game;
      DF.Input.read = () => autopilot(DF, S.game);
      game.run(4);
      for (let i = 0; i < 24 / DT && !S.game.over; i++) {
        S.game.step(DT, autopilot(DF, S.game));
        if (i === 600) for (const b of S.game.bases) S.game.damageBase(b, 1e3, 0); // sklady obou stran padnou, velitelství ne
        if (i % 90 === 0) { const p = S.game.humanPlane(0); if (p && p.st === 'fly') { p.x = S.game.line.x - 100; p.y = -300; p.inv = 1; } game.run(1); }
      }
      assert.equal(S.game.bases.filter((b) => b.dead).length, 2);
      S.game.endFront(era === 2 ? 0.3 : 0.97); game.run(80, 45);
      assert.equal(S.state, 'over'); assert.ok(!/undefined|NaN|fr\./.test(game.ui.innerHTML), game.ui.innerHTML);
      assert.deepEqual(game.problems, [], theme);
    }
  });
  test(`every mission is drawn without errors, era ${era}`, () => {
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
};
