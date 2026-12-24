/* Mise: bot proletí každou z nich ve všech érách a stav hry musí celou dobu dávat smysl */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DT, loadGame, autopilot, name } = require('./helpers');

const SECONDS = 75;
const PLANE = { 1: 'camel', 2: 'spit', 3: 'f16' };
const MATE = { 1: 'dri', 2: 'zero', 3: 'su27' };
const LISTS = { planes: 40, bullets: 600, bombs: 120, missiles: 60, flares: 200, smokes: 400, pickups: 12, turrets: 60, targets: 20 };

function checkState(g, at) {
  for (const k in LISTS) {
    assert.ok(g[k].length <= LISTS[k], `${at}: ${g[k].length} ${k}`);
    for (const o of g[k]) assert.ok(Number.isFinite(o.x + o.y), `${at}: ${k} at ${o.x}, ${o.y}`);
  }
  for (const p of g.planes) assert.ok(Number.isFinite(p.a + p.v + p.hp + p.vx + p.vy) && p.hp <= p.maxhp + 0.01, `${at}: plane ${p.type} hp ${p.hp}/${p.maxhp}`);
  for (const s of g.slots) assert.ok(Number.isFinite(s.kills) && s.lives >= 0 && s.hits <= s.shots && (s.score == null || s.score >= 0), `${at}: ${JSON.stringify(s)}`);
}

function fly(cfg, { seconds = SECONDS, skill, DF = loadGame() } = {}) {
  const g = new DF.Game(cfg), at = name(cfg);
  for (let i = 0; i < seconds / DT && g.overT < 3; i++) {
    g.step(DT, autopilot(DF, g, skill));
    g.events.length = 0;
    if (i % 30 === 0) checkState(g, `${at} at ${g.t.toFixed(1)} s`);
  }
  return g;
}

for (const era of [1, 2, 3]) {
  test(`campaign, era ${era}`, () => {
    const { LEVELS, DIFFS } = loadGame();
    LEVELS.forEach((lv, level) => fly({ mode: 'bots', era, level, diff: DIFFS[level % 3], seed: 1 + level, players: [{ type: PLANE[era] }] }));
  });
  test(`special orders, Survival, co-op and duel, era ${era}`, () => {
    for (let seed = 1; seed <= 8; seed++) fly({ mode: 'bots', era, orders: seed, seed, diff: 'normal', players: [{ type: PLANE[era] }] }, { seconds: 45 });
    fly({ mode: 'bots', era, survival: true, diff: 'normal', seed: 5, players: [{ type: PLANE[era] }] }, { seconds: 150 });
    fly({ mode: 'bots', era, level: 7, diff: 'normal', seed: 5, players: [{ type: PLANE[era] }, { type: PLANE[era] }] });
    const g = fly({ mode: 'versus', era, target: 3, wings: 1, seed: 9, players: [{ type: PLANE[era] }, { type: MATE[era] }] }, { seconds: 240 });
    assert.ok(g.slots[0].kills + g.slots[1].kills > 0, 'nobody was shot down in the duel');
  });
}

test('the first mission can be won and the same seed plays out the same', () => {
  const cfg = () => ({ mode: 'bots', era: 1, level: 0, diff: 'easy', seed: 3, players: [{ type: 'camel' }] });
  const result = () => { const g = fly(cfg(), { seconds: 200, skill: 0.9 }); return JSON.stringify([g.over, g.t, g.slots]); };
  const first = result();
  assert.equal(JSON.parse(first)[0].win, true);
  assert.equal(result(), first);
});

test('a player who never touches the controls does not get stuck', () => {
  for (const era of [1, 2, 3]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'bots', era, level: 9, diff: 'hard', seed: 2, players: [{ type: PLANE[era] }] });
    for (let i = 0; i < 900 / DT && !g.over; i++) { g.step(DT, [{}]); g.events.length = 0; }
    assert.ok(g.over, `era ${era}: no result after 15 minutes`);
  }
});

test('ground targets stand on dry land and do not overlap', () => {
  const DF = loadGame();
  const check = (g, at) => {
    const spots = [...g.bases.map((b) => [b.x, 65, 'base']), ...g.turrets.filter((u) => !u.follow).map((u) => [u.x, 22, 'gun']), ...g.targets.filter((t) => t.kind === 'photo').map((t) => [t.x, 140, 'photo'])];
    spots.forEach(([x, half, kind], i) => {
      assert.ok(!DF.riverAt(x, half * 0.9), `${at}: ${kind} in water`);
      for (const [x2, half2, kind2] of spots.slice(i + 1)) assert.ok(Math.abs(DF.dx(x, x2)) >= half + half2, `${at}: ${kind} over ${kind2}`);
    });
    for (const t of g.targets) if (t.kind === 'ship') for (const s of [0, t.range]) for (const e of [-1, 1]) assert.ok(DF.riverAt(t.x0 + s + e * t.w / 2, -20), `${at}: ship ashore`);
  };
  for (const era of [1, 2, 3]) {
    DF.LEVELS.forEach((lv, level) => check(new DF.Game({ mode: 'bots', era, level, seed: 4, diff: 'normal', players: [{ type: PLANE[era] }] }), `mission ${level + 1}, era ${era}`));
    for (let seed = 1; seed < 150; seed++) check(new DF.Game({ mode: 'bots', era, orders: seed, seed, diff: 'normal', players: [{ type: PLANE[era] }] }), `orders ${seed}, era ${era}`);
  }
});

test('training can be finished step by step', () => {
  for (const era of [1, 2, 3]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'bots', training: true, era, diff: 'normal', players: [{ type: PLANE[era] }] });
    assert.ok(g.training.list.length >= 6);
    for (let i = 0; i < 20 / DT; i++) { // první úkol: plný kruh
      const p = g.humanPlane(0);
      g.step(DT, [{ rot: true, turn: p && p.y < -900 ? 0.8 : 1 }]);
      g.events.length = 0;
    }
    assert.ok(g.training.i >= 1, `era ${era}: turning in a circle did not finish the first step`);
  }
});

test('an enemy flying head-on at the player turns away in time', () => {
  for (const era of [1, 2, 3]) {
    let rammed = 0;
    for (let k = 0; k < 20; k++) {
      const DF = loadGame({ seed: 100 + k }), g = new DF.Game({ mode: 'bots', era, level: 1, diff: 'hard', seed: 1 + k, players: [{ type: PLANE[era] }] });
      const me = g.humanPlane(0), foe = g.planes.find((p) => p.side !== me.side);
      g.planes = [me, foe]; g.waves = []; me.inv = 0;
      Object.assign(me, { x: 4000, y: -900, a: 0 }); Object.assign(foe, { x: 5000, y: -900 + (k % 5 - 2) * 12, a: Math.PI, f: -1 });
      const damage = g.damage;
      g.damage = function (p, amount, owner, src) { if (p === me && amount > 5) rammed++; return damage.call(this, p, amount, owner, src); };
      for (let i = 0; i < 3 / DT; i++) { me.a = 0; g.step(DT, [{ thr: 1 }]); }
    }
    assert.ok(rammed <= 0, `era ${era}: rammed ${rammed} times out of 20`);
  }
});
