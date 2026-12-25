/* Pravidla boje: komu se počítá sestřel, kadence, úkryt v mraku, vlak, vzducholoď a dva hráči na zásobu letounů */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DT, loadGame } = require('./helpers');
const { PLANE } = require('./fly');

const mission = (DF, era, level, extra) => new DF.Game(Object.assign({ mode: 'bots', era, level, diff: 'normal', seed: 1, players: [{ type: PLANE[era] }] }, extra));
const duel = (DF, era = 1) => new DF.Game({ mode: 'versus', era, target: 5, seed: 1, players: [{ type: DF.PLAYER_CHOICES[era][0][0] }, { type: DF.PLAYER_CHOICES[era][1][0] }] });
const crash = (DF, g, p) => { p.inv = 0; p.y = DF.terrain(p.x) + 20; };

test('a crash is credited only to somebody who caused it', () => {
  const DF = loadGame();
  const kills = (after) => {
    const g = duel(DF), [a, b] = [g.humanPlane(0), g.humanPlane(1)];
    a.inv = b.inv = 0; g.damage(b, 1, a.id); after(g, b, a);
    a.y = -1500; crash(DF, g, b); g.step(DT, [{}, {}]);
    return g.slots[0].kills;
  };
  assert.equal(kills(() => {}), 1, 'crash right after a hit');
  assert.equal(kills((g) => { g.t += 60; }), 0, 'crash a minute after a scratch');
  assert.equal(kills((g, b) => { b.hp = b.maxhp * 0.2; g.t += 60; }), 1, 'crash of a badly damaged plane');
  assert.equal(kills((g, b) => g.collect(b, { kind: 'repair', x: b.x, y: b.y })), 0, 'crash after a full repair');
});

test('an ace that crashes alone does not enter the logbook', () => {
  for (const hit of [false, true]) {
    const DF = loadGame(), g = mission(DF, 1, 6), me = g.humanPlane(0), ace = g.spawnWave([['ace', 1, 0.7]], me.x + 3000, 1) || g.planes.find((p) => p.ace);
    assert.ok(ace && ace.ace, 'the ace did not arrive');
    ace.inv = 0; if (hit) g.damage(ace, 1, me.id);
    crash(DF, g, ace); g.step(DT, [{}]);
    assert.equal(g.acesDown.length, hit ? 1 : 0);
    assert.equal(g.slots[0].kills, hit ? 1 : 0);
  }
});

test('ground targets give points but do not count as kills', () => {
  const DF = loadGame(), g = mission(DF, 2, 3), me = g.humanPlane(0);
  g.damageBase(g.bases.find((b) => !b.home), 1e3, me.id);
  assert.ok(g.slots[0].score > 0);
  assert.equal(g.slots[0].kills, 0);
});

test('the rate of fire does not depend on the display', () => {
  for (const era of [1, 2, 3]) for (const type of [...loadGame().PLAYER_CHOICES[era][0], ...loadGame().PLAYER_CHOICES[era][1]]) {
    const shots = [60, 75, 144].map((hz) => {
      const DF = loadGame(), g = duel(DF, era), p = g.humanPlane(0), n = Math.ceil(120 / hz - 1e-6), dt = 1 / hz / n;
      p.type = type; g.planes = [p];
      for (let i = 0; i < 4 * hz * n; i++) { p.x = 4000; p.y = -1200; p.a = 0; p.ammo = 100; g.step(dt, [{ fire: true }, {}]); }
      return g.slots[0].shots;
    });
    assert.ok(Math.max(...shots) - Math.min(...shots) <= 1, `${type}: ${shots}`);
  }
});

test('a plane shown as hidden in a cloud cannot be locked', () => {
  const DF = loadGame(), g = duel(DF, 3), [a, b] = [g.humanPlane(0), g.humanPlane(1)], c = g.clouds[0];
  for (let k = 0; k < 400; k++) {
    const u = k / 400 * Math.PI * 2, r = 0.6 + (k % 9) * 0.05;
    b.x = DF.wrapX(c.x + Math.cos(u) * r * c.rx); b.y = c.y + Math.sin(u) * r * c.ry;
    for (const d of [100, 200, 500, 900]) {
      a.x = DF.wrapX(b.x - d); a.y = b.y;
      if (g.hidden(b)) assert.ok(g.sightBlocked(a.x, a.y, b.x, b.y), `hidden but visible from ${d}`);
    }
  }
});

test('train cars are hit where they are drawn', () => {
  for (const era of [1, 2, 3]) for (const seed of [1, 2, 3, 4]) {
    const DF = loadGame(), g = mission(DF, era, 6, { seed }), t = g.targets.find((q) => q.kind === 'train');
    for (let i = 0; i < 200; i++) {
      t.s = t.range * i / 200; t.dir = i % 2 ? 1 : -1; t.x = DF.wrapX(t.x0 + t.s); t.y = DF.terrain(t.x);
      const cars = DF.trainCars(t);
      assert.equal(cars.length, 4);
      for (const c of cars) {
        assert.ok(g.hitTarget(t, c.x, c.y - 18, 2), 'shot through a car');
        assert.ok(!g.hitTarget(t, c.x, c.y - 90, 2), 'hit in the air above a car');
      }
    }
  }
});

test('the hull of an airship shields the far side from its guns', () => {
  for (const era of [1, 2, 3]) {
    const DF = loadGame(), g = mission(DF, era, 4), t = g.targets.find((q) => q.kind === 'airship');
    g.step(DT, [{}]);
    const guns = g.turrets.filter((u) => u.follow === t.id), reach = (x, y) => guns.filter((u) => !g.hullBlocks(u, { x: DF.wrapX(t.x + x), y: t.y + y })).length;
    for (const x of [-60, 0, 60]) {
      assert.equal(reach(x, -400), era === 3 ? 0 : 1, `era ${era}: from above`);
      assert.equal(reach(x, 400), 1, `era ${era}: from below`);
    }
  }
});

test('an exhausted afterburner waits for some fuel', () => {
  const DF = loadGame(), g = duel(DF, 3), p = g.humanPlane(0);
  let switches = 0, was = false;
  for (let i = 0; i < 20 / DT; i++) {
    p.y = -1500; p.a = 0; g.step(DT, [{ ab: true }, {}]); if (g.humanPlane(1)) g.humanPlane(1).y = -900;
    if (p.ab && !was) switches++; was = p.ab;
  }
  assert.ok(switches > 1 && switches < 12, `switched on ${switches} times in 20 s`);
});

test('in co-op the game knows at once that nobody has a spare plane', () => {
  const DF = loadGame(), type = PLANE[1], g = mission(DF, 1, 10, { players: [{ type }, { type }] });
  for (const s of g.slots) s.lives = 2;
  const p = g.humanPlane(0); crash(DF, g, p); g.humanPlane(1).inv = 9;
  g.step(DT, [{}, {}]);
  assert.equal(g.slots[0].out, true);
  assert.equal(g.eyes(0), g.humanPlane(1));
});
