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

test('after running out of planes the result says what they were lost to and gives a matching tip', () => {
  const lose = (search, how, n = 3) => {
    const { game, DF, S, g } = start(search + '&seed=3');
    g.slots[0].lives = n;
    for (let i = 0; i < 40000 && S.state !== 'over'; i++) { const me = g.humanPlane(0); if (me && me.st === 'fly' && !g.over) { me.inv = 0; how(g, me); } game.run(1); }
    assert.equal(S.state, 'over'); assert.deepEqual(game.problems, []);
    return { DF, html: game.ui.innerHTML, by: g.slots[0].lostTo, tips: (k) => DF.t('over.tips.' + k).some((s) => game.ui.innerHTML.includes(s.split('{')[0])) };
  };
  const foe = (g, bomber) => g.planes.find((p) => p.slot < 0 && p.side !== g.slots[0].side && (p.role === 'bomber') === !!bomber);
  let r = lose('?auto=bots&era=1&level=3', (g, me) => { me.a = Math.PI / 2; me.y = Math.max(me.y, -60); });
  assert.deepEqual(Object.assign({}, r.by), { ground: 3 }); assert.ok(r.tips('ground'), r.html); assert.ok(r.html.includes('3 of 3'));
  r = lose('?auto=bots&era=1&level=3', (g, me) => g.damage(me, 999, 0, 'gun')); assert.deepEqual(Object.assign({}, r.by), { guns: 3 }); assert.ok(r.tips('guns'), r.html);
  r = lose('?auto=bots&era=1&level=3', (g, me) => { const f = foe(g, true); g.damage(me, 999, f ? f.id : 0, 'gun'); }, 1); assert.deepEqual(Object.assign({}, r.by), { gunner: 1 }); assert.ok(r.tips('gunner') && !r.html.includes('1 of 1'), r.html);
  r = lose('?auto=orders&era=3', (g, me) => g.damage(me, 999, 0, 'missile')); assert.ok(r.tips('missile'), r.html);
  r = lose('?auto=bots&era=1&level=3', (g, me) => { const f = foe(g, true); if (!f) return; me.hp = 2; me.x = 4000; g.bombs.push({ x: 4000, y: -20, vx: 0, vy: 400, side: f.side, owner: f.id }); me.y = -90; }, 1); assert.deepEqual(Object.assign({}, r.by), { bomb: 1 }); assert.ok(r.tips('bomb'), r.html);
  // těžce poškozený letoun, který spadl, patří tomu, kdo ho trefil
  r = lose('?auto=bots&era=1&level=1', (g, me) => { const f = foe(g); if (f && me.hp > me.maxhp * 0.3) g.damage(me, me.hp - me.maxhp * 0.2, f.id, 'gun'); me.a = Math.PI / 2; me.y = Math.max(me.y, -60); }, 1); assert.deepEqual(Object.assign({}, r.by), { fighter: 1 });
});

test('the main menu says what comes next and offers the orders of the day until they are done', () => {
  const open = (store) => openGame({ store: Object.assign({ df_lang: 'en', df_trained: '1' }, store) });
  assert.ok(!open({ df_prog_1: '2' }).ui.querySelector('[data-act="daily"]'), 'too early for the orders of the day');
  const game = open({ df_prog_1: '5', df_last: '1|camel' }), { DF, S, ui } = game;
  assert.ok(ui.innerHTML.includes(DF.levelGoal(5, 1)) && /class="dye"/.test(ui.innerHTML), ui.innerHTML);
  ui.querySelector('[data-act="daily"]').click(); game.run(2);
  assert.equal(S.orders, DF.today()); assert.equal(S.types[0], 'camel'); assert.ok(ui.innerHTML.includes(DF.ordersName(DF.today())));
  DF.Progress.setDay(DF.today()); ui.querySelector('[data-act="levels"]').click(); ui.querySelector('[data-act="back"]').click(); ui.querySelector('[data-act="back"]').click(); ui.querySelector('[data-act="mainMenu"]').click();
  assert.ok(ui.querySelector('[data-act="goOn"]') && !ui.querySelector('[data-act="daily"]'), 'the orders stay in the menu after they are done');
  assert.deepEqual(game.problems, []);
});
