/* Záběr rozhodující rány: kdy se přehraje, co ukazuje a že po něm hra pokračuje, jako by nebyl */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./browser');

// spustí hru, chvíli letí a pak nechá hráče zničit poslední cíl
function open(search, opts) {
  const game = openGame(Object.assign({ search: search + '&seed=3' }, opts)), { DF, S } = game;
  game.run(200); const g = S.game;
  return Object.assign(game, { g, me: g.humanPlane(0), foe: g.planes.find((p) => p.side !== g.slots[0].side && p.st === 'fly'), until: (ok, n = 900) => { let i = 0; for (; i < n && !ok(); i++) game.run(1); assert.ok(i < n, 'it did not happen'); return i; } });
}
const near = (game) => { const { me, foe, DF } = game; me.inv = foe.inv = 0; foe.x = DF.wrapX(me.x + 220); foe.y = me.y; };

test('after a won mission the last shot is shown again, slowly and with both planes in the picture', () => {
  const game = open('?auto=bots&era=1&level=0'), { DF, S, g, me, foe, until } = game;
  near(game); game.run(60); near(game); g.damage(foe, 999, me.id, 'gun'); const fell = g.t;
  until(() => S.film); const f = S.film;
  assert.ok(g.over.win && S.state === 'play' && Math.abs(f.cut.t - fell) < 0.1, JSON.stringify([f.cut.t, fell]));
  assert.equal(f.text, `${DF.PLANES[me.type].name}  →  ${DF.PLANES[foe.type].name}`);
  let slow = 1, seen = 0, alive = false, fallen = false, frames = 0;
  while (S.film) {
    game.run(1); if (!S.film) break; frames++;
    const p = f.g.planeById(foe.id); if (p && p.st === 'fly') alive = true; if (p && p.st === 'wreck' && alive) fallen = true;
    if (Math.abs(f.t - f.cut.t) < 0.1) slow = Math.min(slow, f.speed);
    const q = DF.Render.worldToScreen(f.at.x, f.at.y); if (q.x > 40 && q.x < 1240 && q.y > 40 && q.y < 680) seen++;
  }
  assert.ok(alive && fallen, 'the film does not show the kill'); assert.ok(slow < 0.4, `speed ${slow}`);
  assert.ok(frames > 200 && frames < 400, `${frames} frames`); assert.ok(seen > frames * 0.95, `the target was in the picture in ${seen} of ${frames} frames`);
  assert.equal(S.state, 'over'); assert.ok(game.ui.innerHTML.includes(DF.t('over.done')));
  // znovu z výsledku: výsledek se na tu dobu schová a pak vrátí
  const html = game.ui.innerHTML; game.ui.querySelector('[data-act="film"]').click(); game.run(5);
  assert.ok(S.film && game.ui.style.visibility === 'hidden'); until(() => !S.film);
  assert.ok(S.state === 'over' && game.ui.innerHTML === html && !game.ui.style.visibility);
  assert.deepEqual(game.problems, []);
});

test('any key skips the replay, even Escape, and nothing else happens', () => {
  for (const code of ['Space', 'Escape', 'Enter']) {
    const game = open('?auto=bots&era=2&level=0'), { S, g, me, foe, until } = game;
    near(game); game.run(30); g.damage(foe, 999, me.id, 'gun'); until(() => S.film); game.run(4); game.key(code); game.run(2); assert.ok(S.film, 'a key held since the fight must not skip it');
    game.run(30); game.key(code); game.run(2);
    assert.ok(!S.film && S.state === 'over' && S.game === g, `${code}: ${S.state}`); assert.deepEqual(game.problems, []);
  }
});

test('the replay can be switched off and does not start by itself after a loss', () => {
  let game = open('?auto=bots&era=1&level=0', { store: { df_film: '0' } }); near(game); game.run(30); game.g.damage(game.foe, 999, game.me.id, 'gun');
  while (game.S.state !== 'over') { game.run(1); assert.ok(!game.S.film); }
  assert.ok(game.ui.querySelector('[data-act="film"]'), 'it can still be watched');
  game = open('?auto=bots&era=1&level=1'); const { S, g, until } = game; g.slots[0].lives = 1; const foe = g.planes.find((p) => p.side !== g.slots[0].side);
  near(Object.assign(game, { foe })); game.run(30); g.damage(g.humanPlane(0), 999, foe.id, 'gun');
  while (S.state !== 'over') { game.run(1); assert.ok(!S.film); }
  game.ui.querySelector('[data-act="film"]').click(); game.run(3);
  assert.equal(S.film.cut.who, 0); assert.ok(S.film.text.startsWith(game.DF.PLANES[foe.type].name), S.film.text); until(() => !S.film); assert.equal(S.state, 'over'); assert.deepEqual(game.problems, []);
});

test('a bombed base is shown too, a mission won by flying home is not', () => {
  const game = open('?auto=bots&era=2&level=5'), { DF, S, g, me, until } = game;
  g.waves = []; for (const p of g.planes) if (p.slot < 0) p.st = 'gone';
  const bases = g.bases.filter((b) => !b.home); for (const b of bases.slice(1)) b.dead = true;
  const b = bases[0]; Object.assign(me, { x: b.x, y: b.y - 420, inv: 60, a: 0 }); game.run(100); g.bombs.push({ x: b.x, y: b.y - 260, vx: 0, vy: 60, side: me.side, owner: me.id }); b.hp = 1;
  until(() => S.film); assert.equal(S.film.cut.on, 'base'); assert.ok(S.film.subjects().b, 'neither the bomb nor the plane is followed'); assert.ok(S.film.text.endsWith(DF.t('hud.foeBase')), S.film.text);
  until(() => !S.film); assert.deepEqual(game.problems, []);
  const home = open('?auto=bots&era=1&level=10'); home.g.damage(home.foe, 999, home.me.id, 'gun'); for (const q of home.g.targets) q.dead = true;
  home.me.x = home.g.home.x; while (home.S.state !== 'over') { home.run(1); assert.ok(!home.S.film); } assert.ok(home.g.over.win && !home.ui.querySelector('[data-act="film"]'));
});

test('a bomb that destroys the last base and a fighter next to it: the replay shows the base', () => {
  const game = open('?auto=bots&era=2&level=5'), { S, g, me, foe, until } = game, [b, ...rest] = g.bases.filter((q) => !q.home);
  for (const q of rest) q.dead = true; for (const p of g.planes) p.inv = 99; me.x = b.x; me.y = b.y - 500; game.run(100);
  Object.assign(foe, { inv: 0, hp: 1, x: b.x, y: b.y - 50 }); b.hp = 1; g.bombs.push({ x: b.x, y: b.y - 14, vx: 0, vy: 200, side: me.side, owner: me.id });
  until(() => S.film); assert.notEqual(foe.st, 'fly'); assert.equal(S.film.cut.on, 'base');
});

test('a drawn duel ends with a result too', () => {
  const game = open('?auto=duel&era=1'), { DF, S, g, until } = game, [a, b] = [0, 1].map((i) => g.humanPlane(i));
  for (const s of g.slots) s.kills = g.target - 1; a.inv = b.inv = 0; Object.assign(b, { x: a.x, y: a.y }); g.damage(a, 999, b.id, 'ram'); g.damage(b, 999, a.id, 'ram');
  until(() => S.state === 'over'); assert.ok(g.over.draw && game.ui.innerHTML.includes(DF.t('over.draw')) && game.ui.querySelector('[data-act="retry"]')); assert.deepEqual(game.problems, []);
});

test('the replay leaves the landscape and the flying game as they were', () => {
  const game = open('?auto=duel&era=1&theme=day&land=isles'), { DF, S, g, until } = game, at = [100, 3000, 9000].map(DF.terrain), seed = DF.terrainSeed;
  const [a, b] = [0, 1].map((i) => g.humanPlane(i)); g.slots[0].kills = g.target - 1; Object.assign(b, { x: a.x + 200, y: a.y, inv: 0 }); game.run(30); g.damage(b, 999, a.id, 'gun');
  until(() => S.film); assert.equal(S.film.text, `${DF.PLANES[a.type].name} (Player 1)  →  ${DF.PLANES[b.type].name} (Player 2)`);
  const t = g.t; game.run(60); assert.ok(g.t > t + 0.9, 'the game stands still'); until(() => !S.film);
  assert.deepEqual([...[100, 3000, 9000].map(DF.terrain), DF.terrainSeed], [...at, seed]); assert.equal(S.state, 'over'); assert.deepEqual(game.problems, []);
});
