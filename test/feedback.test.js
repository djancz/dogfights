/* Odezva: které zvuky zazní po zásahu a po vítězství a odkud přišla rána */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./browser');

function start(search) {
  const game = openGame({ search }), { DF, S } = game, log = [];
  game.run(30);
  for (const k of ['hitMark', 'score', 'goal', 'down', 'hush']) { const f = DF.Audio[k].bind(DF.Audio); DF.Audio[k] = (...a) => { log.push(k === 'hush' ? k + a[0] : k); return f(...a); }; }
  const g = S.game, me = g.humanPlane(0), foe = g.planes.find((p) => p.side !== me.side);
  return { game, DF, S, g, me, foe, log, heard: (k) => log.filter((q) => q === k).length };
}

test('the last shot of a mission is followed by the fall and one fanfare, not by everything at once', () => {
  const { game, S, g, me, foe, log, heard } = start('?auto=bots&era=1&level=0&seed=3');
  g.hitEvent({ owner: me.id, x: foe.x, y: foe.y, vx: 600, vy: 0 }, foe.id); g.damage(foe, 999, me.id, 'gun');
  game.run(3); assert.deepEqual([heard('down'), heard('goal'), heard('score'), heard('hitMark')], [1, 0, 0, 0]);
  game.run(30); assert.equal(heard('goal'), 1); assert.equal(log.filter((k) => k.startsWith('hush')).pop(), 'hushtrue');
  for (let i = 0; i < 900 && S.state !== 'over'; i++) game.run(1);
  game.run(3); assert.equal(log.filter((k) => k.startsWith('hush')).pop(), 'hushfalse');
  assert.deepEqual(game.problems, []);
});

test('an ordinary kill still rings and confirms the hit', () => {
  const { game, g, me, foe, heard } = start('?auto=bots&era=1&level=1&seed=3');
  g.hitEvent({ owner: me.id, x: foe.x, y: foe.y, vx: 600, vy: 0 }, foe.id); g.damage(foe, 999, me.id, 'gun');
  game.run(3); assert.deepEqual([heard('down'), heard('score'), heard('hitMark'), heard('goal')], [1, 1, 1, 0]);
});
