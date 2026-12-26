/* Nakreslí ve falešném prohlížeči kampaň, krajiny a bitvu o frontu jedné éry; soubory draw1–3 a land1–3 běží souběžně */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./browser');
const { DT, autopilot } = require('./helpers');
const { PLANE } = require('./fly');

const landscapes = (era) => {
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
  test(`every landscape is drawn in every weather without errors, era ${era}`, () => {
    const { THEMES, LANDS } = openGame().DF;
    Object.keys(THEMES).forEach((theme, i) => {
      const land = LANDS[(i + era) % LANDS.length], at = `${theme}, ${land}`, game = openGame({ search: `?auto=duel&era=${era}&theme=${theme}&land=${land}`, paint: true }), { DF, S } = game, g = S.game;
      DF.Input.read = () => [{}, {}];
      game.run(2);
      for (let k = 0; k < 12; k++) { // nízko nad zemí kolem celého světa, s výbuchem
        for (const p of g.planes) Object.assign(p, { x: DF.wrapX(k * 1024 + p.slot * 200), a: 0, inv: 9 }); for (const p of g.planes) p.y = DF.terrain(p.x) - 160;
        S.camInit = false; g.event('boom', DF.wrapX(k * 1024 + 90), DF.terrain(k * 1024 + 90), 1.8); game.run(2);
      }
      assert.equal(DF.land, land, at); assert.deepEqual(game.problems, [], at);
    });
  });
};

const missions = (era) => {
  test(`every mission is drawn without errors, era ${era}`, () => {
    for (let level = 0; level < 16; level++) {
      const small = level % 3 === 0, game = openGame({ search: `?auto=${level % 4 === 3 ? 'coop' : 'bots'}&era=${era}&level=${level}&plane=${PLANE[era]}`, paint: true, width: small ? 844 : 1280, height: small ? 390 : 720 });
      const { DF, S } = game;
      DF.Input.read = () => autopilot(DF, S.game);
      game.run(6);
      for (let i = 0; i < 10 / DT && !S.game.over; i++) { S.game.step(DT, autopilot(DF, S.game)); if (i % 30 === 0) game.run(1); } // boj proběhne rychle, kreslí se jen občas
      S.game.over = { win: true, t: S.game.t, bonus: 1000, lost: [] }; // i zpomalený konec, záběr poslední rány a výsledek
      for (let i = 0; i < 300 && S.state !== 'over'; i++) game.run(1, 45);
      assert.equal(S.state, 'over', `mission ${level + 1}`);
      assert.deepEqual(game.problems, [], `mission ${level + 1}`);
    }
  });
};

module.exports = { missions, landscapes };
