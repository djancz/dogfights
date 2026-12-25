/* Bitva o frontu: kdo ji posouvá, co dělá sklad, čím bitva končí a že se nic nehromadí */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DT, loadGame } = require('./helpers');
const { PLANE } = require('./fly');

const battle = (era, extra) => { const DF = loadGame(); return { DF, g: new DF.Game(Object.assign({ mode: 'bots', front: true, era, diff: 'normal', seed: 5, players: [{ type: PLANE[era] }] }, extra)) }; };
// hráč létá stranou; each = co se děje každý krok
const run = (g, seconds, each = () => {}) => { for (let i = 0; i < seconds / DT && !g.over; i++) { const p = g.humanPlane(0); if (p) Object.assign(p, { x: 300, y: -1600, a: 0, inv: 9 }); each(); g.step(DT, [{}]); g.events.length = 0; } };

test('destroying enemy vehicles pushes the front forward, losing ours pushes it back', () => {
  for (const era of [1, 2, 3]) for (const loser of [1, 0]) {
    const { DF, g } = battle(era), x = g.line.x, kill = () => { for (const t of g.troops(loser)) if (Math.abs(DF.dx(t.x, g.line.x)) < 200) g.damageTarget(t, 1e3, 0); };
    run(g, 60, kill);
    const moved = DF.dx(x, g.line.x) * (loser ? 1 : -1);
    assert.ok(moved > 500, `era ${era}, ${loser ? 'enemy' : 'our'} losses: moved ${moved.toFixed(0)} px`);
  }
});

test('without a depot no reinforcements come, after a while it is rebuilt, headquarters cannot be destroyed', () => {
  const { DF, g } = battle(2), depot = g.bases.find((b) => b.supply && !b.home), hq = g.bases.filter((b) => b.fixed), at = (i) => g.troops(i).filter((t) => Math.abs(DF.dx(t.x, DF.FRONT.hq[i])) < 700).length;
  assert.equal(hq.length, 2); for (const b of hq) g.damageBase(b, 1e4, g.humanPlane(0).id); assert.ok(hq.every((b) => !b.dead));
  run(g, 4); g.damageBase(depot, 1e4, g.humanPlane(0).id); assert.ok(depot.dead);
  run(g, 1); assert.ok(depot.hitT > 40 && depot.hitT <= DF.FRONT.rebuild);
  let theirs = 0, ours = 0; run(g, 40, () => { theirs = Math.max(theirs, at(1)); ours = Math.max(ours, at(0)); });
  assert.equal(theirs, 0, 'the enemy got reinforcements'); assert.ok(ours > 0, 'we got none');
  run(g, 20); assert.ok(!depot.dead && depot.hp === depot.maxhp && g.troops(1).length > 0);
});

test('the battle ends at a headquarters, by the clock, or without planes', () => {
  const end = (prepare) => { const { DF, g } = battle(1); prepare(g, DF); run(g, 2); return g.over; };
  assert.deepEqual([end((g) => { g.line.x = 8650; }).win, end((g) => { g.line.x = 3050; }).win], [true, false]);
  const held = end((g, DF) => { g.t = DF.FRONT.time - 1; g.line.x += 300; }), lost = end((g, DF) => { g.t = DF.FRONT.time - 1; g.line.x -= 300; });
  assert.ok(held.win && held.front > 50 && held.front < 70, JSON.stringify(held)); assert.ok(!lost.win && lost.front < 50 && lost.front > 30, JSON.stringify(lost));
  // těsný výsledek: procenta nesmí odporovat tomu, kdo vyhrál
  const close = (d) => { const { DF, g } = battle(1); g.endFront(0.5 + d); return [g.over.win, g.over.front, DF.Progress.setFront(1, 'normal', g.over.front, 0).first]; };
  assert.deepEqual([close(0.003), close(0), close(-0.003)], [[true, 51, true], [false, 49, false], [false, 49, false]]);
  const { DF, g } = battle(1); g.slots[0].lives = 1;
  for (let i = 0; i < 10 / DT && !g.over; i++) { const p = g.humanPlane(0); if (p) { p.inv = 0; p.y = DF.terrain(p.x) + 30; } g.step(DT, [{}]); }
  assert.ok(g.over && !g.over.win && !g.over.front, JSON.stringify(g.over));
});

test('our army slowly loses without the help of the player', () => {
  const ends = [1, 2, 3].map((era) => { const { DF, g } = battle(era); run(g, DF.FRONT.time + 5); return g.over.front; });
  assert.ok(ends.reduce((a, b) => a + b) / 3 < 49 && Math.min(...ends) > 10, `the battle ends at ${ends} %`);
});

test('a whole battle without the player ends and nothing piles up', () => {
  for (const era of [1, 2, 3]) {
    const { DF, g } = battle(era, { diff: ['easy', 'normal', 'hard'][era - 1] }); let most = 0, foes = 0;
    run(g, DF.FRONT.time + 5, () => { most = Math.max(most, g.targets.length); foes = Math.max(foes, g.planes.filter((p) => p.st === 'fly').length); });
    assert.ok(g.over && g.t <= DF.FRONT.time + 1, `era ${era}: no result`);
    assert.ok(most <= 40 && foes <= 14, `era ${era}: ${most} vehicles, ${foes} planes`);
    assert.ok(g.over.front > 12 && g.over.front < 75, `era ${era}: the front ran away to ${g.over.front} %`);
  }
});
