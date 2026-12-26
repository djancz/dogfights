/* Pravidla boje: komu se počítá sestřel, kadence, úkryt v mraku, vlak, vzducholoď a dva hráči na zásobu letounů */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DT, loadGame } = require('./helpers');
const { PLANE } = require('./fly');

const mission = (DF, era, level, extra) => new DF.Game(Object.assign({ mode: 'bots', era, level, diff: 'normal', seed: 1, players: [{ type: PLANE[era] }] }, extra));
test('a replacement plane arrives low and flying to the right in every game against bots', () => {
  for (const era of [1, 2, 3]) for (const extra of [{ level: 1 }, { survival: true }, { front: true }]) for (const n of [1, 3]) {
    const DF = loadGame(), type = PLANE[era], g = new DF.Game(Object.assign({ mode: 'bots', era, diff: 'normal', seed: 1, players: Array.from({ length: n }, () => ({ type })) }, extra));
    const old = g.humanPlane(0); old.inv = 0; g.damage(old, 1e4, 0); let i = 0; while ((g.humanPlane(0) || old) === old && i++ < 2000) { for (const p of g.planes) if (p !== old) p.inv = 9; g.step(1 / 60, g.slots.map(() => ({}))); }
    const p = g.humanPlane(0); assert.ok(p !== old && Math.cos(p.a) > 0.9 && p.y > -720, `era ${era}, ${JSON.stringify(extra)}, ${n} players: ${p.a} ${p.y}`);
  }
});

test('a shared bonus is divided without losing a point', () => {
  for (const n of [1, 2, 3, 4]) for (const pts of [1000, 400, 125, 1]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'bots', era: 1, level: 1, diff: 'normal', seed: 1, players: Array.from({ length: n }, () => ({ type: 'camel' })) }); g.teamScore(pts);
    const s = g.slots.map((q) => q.score); assert.equal(s.reduce((a, b) => a + b), pts); assert.ok(Math.max(...s) - Math.min(...s) <= 1);
  }
});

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
    const right = 4 / loadGame().PLANES[type].fire;
    for (const n of shots) assert.ok(Math.abs(n - right) <= 1.5, `${type}: ${shots} instead of ${right.toFixed(1)}`);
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
  const lock = (inside) => { // skutečné zaměřování: soupeř letí 500 za cílem, který stojí v mraku nebo vysoko nad ním
    a.lock = a.lockT = 0; a.missiles = 4;
    for (let i = 0; i < 1.5 / DT; i++) {
      for (const p of [a, b]) Object.assign(p, { st: 'fly', inv: 0, a: 0, hp: p.maxhp });
      b.x = c.x; b.y = inside ? c.y + 0.7 * c.ry : c.y - c.ry - 260; a.x = DF.wrapX(b.x - 500); a.y = b.y;
      g.step(DT, [{}, {}]);
    }
    return a.lockT;
  };
  assert.equal(lock(true), 0);
  assert.ok(lock(false) > DF.LOCK_TIME);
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
    // skutečná palba: letoun kříží pod vzducholodí i nad ní a žádná střela nesmí projít trupem
    const me = g.humanPlane(0), inside = (b) => (DF.dx(t.x, b.x) / (t.w / 2)) ** 2 + ((b.y - t.y) / (t.h / 2)) ** 2 < 0.8;
    let fired = 0;
    g.planes = [me]; g.waves = []; g.turrets = guns; g.clouds = [];
    for (let i = 0; i < 40 / DT; i++) {
      const u = i * DT;
      Object.assign(me, { st: 'fly', inv: 0, hp: me.maxhp, x: DF.wrapX(t.x + 330 * Math.sin(u * 1.1)), y: t.y + 230 * Math.cos(u * 0.7), a: -Math.PI / 2, v: 250 });
      const old = new Set(g.bullets); g.step(DT, [{}]);
      fired += g.bullets.filter((b) => !old.has(b)).length;
      for (const b of g.bullets) if (b.owner === 0) assert.ok(!inside(b), `era ${era}: a bullet inside the hull`);
      g.events.length = 0;
    }
    assert.ok(fired > 20, `era ${era}: only ${fired} shots`);
  }
});

test('the Giant drops fewer bombs with every lost engine, even during the raid', () => {
  for (const era of [1, 2, 3]) {
    const DF = loadGame(), g = mission(DF, era, 11), t = g.targets.find((q) => q.kind === 'giant');
    t.x = DF.wrapX(g.home.x + 1100); g.waves = [];
    for (const u of g.turrets) if (u.follow === t.id && u.kind === 'engine') u.hp = 0;
    for (let i = 0; i < 40 / DT; i++) { g.humanPlane(0).inv = 9; g.step(DT, [{}]); g.events.length = 0; }
    assert.equal(g.home.hp, g.home.maxhp, `era ${era}`);
  }
  // dvě pumy na motor; o druhý motor přijde až po první shozené pumě
  const bombs = (era, engines, later) => {
    const DF = loadGame(), g = mission(DF, era, 11), t = g.targets.find((q) => q.kind === 'giant');
    let n = 0;
    const cut = (k) => g.turrets.filter((u) => u.follow === t.id && u.kind === 'engine' && u.hp > 0).slice(k).forEach((u) => { u.hp = 0; });
    t.x = DF.wrapX(g.home.x + 1100); g.waves = []; g.home.hp = 1e6; cut(engines);
    for (let i = 0; i < 60 / DT; i++) { g.humanPlane(0).inv = 9; g.step(DT, [{}]); for (const e of g.events) if (e.k === 'bomb' && ++n === 1 && later != null) cut(later); g.events.length = 0; }
    return n;
  };
  for (const era of [1, 2, 3]) {
    assert.deepEqual([1, 2, 3, 4].map((k) => bombs(era, k)), [2, 4, 6, 8], `era ${era}`);
    assert.equal(bombs(era, 4, 1), 2, `era ${era}`);
  }
  const DF = loadGame(), g = mission(DF, 3, 11), t = g.targets.find((q) => q.kind === 'giant'); // pod výsledkem už nebombarduje
  t.x = DF.wrapX(g.home.x + 1100); g.waves = []; g.truce = true; g.over = { win: false };
  for (let i = 0; i < 30 / DT; i++) { g.step(DT, [{}]); assert.ok(!g.events.some((e) => e.k === 'bomb'), 'a bomb behind the result'); g.events.length = 0; }
});

test('the reward for a Giant brought down by a wingman comes once', () => {
  const DF = loadGame(), g = mission(DF, 1, 11), t = g.targets.find((q) => q.kind === 'giant'), wing = g.planes.find((p) => p.wing);
  g.waves = [];
  for (const u of g.turrets) if (u.follow === t.id && u.kind === 'engine') { u.hp = 0; g.gunDown(u, wing.id, 1); }
  g.planes = g.planes.filter((p) => p.slot === 0);
  const rewards = [];
  for (let i = 0; i < 60 / DT && !t.dead; i++) { g.humanPlane(0).inv = 9; g.humanPlane(0).y = -1500; g.step(DT, [{}]); for (const e of g.events) if (e.k === 'score' && e.pts === 500) rewards.push(e); g.events.length = 0; }
  assert.equal(t.dead, true);
  assert.equal(rewards.length, 1);
});

test('a kill by a wingman counts even when the wingman is gone', () => {
  const DF = loadGame(), g = mission(DF, 1, 6), wing = g.planes.find((p) => p.wing);
  g.spawnWave([['ace', 1, 0.7]], g.humanPlane(0).x + 3000, 1);
  const ace = g.planes.find((p) => p.ace); ace.inv = wing.inv = 0;
  g.damage(ace, 1, wing.id); wing.st = 'gone'; g.step(DT, [{}]);
  assert.equal(g.planeById(wing.id), null);
  crash(DF, g, ace); g.step(DT, [{}]);
  assert.equal(g.acesDown.length, 1);
  assert.ok(g.slots[0].score > 0);
});

test('nothing gets hurt behind the result and the host does not pile up messages', () => {
  const DF = loadGame(), cfg = { mode: 'versus', era: 1, target: 3, wings: 2, online: true, seed: 1, players: [{ type: 'camel' }, { type: 'dri' }] }, g = new DF.Game(cfg);
  for (let i = 0; i < 3 / DT; i++) g.step(DT, [{}, {}]);
  g.over = { winner: 0 }; g.overT = 0; g.truce = true;
  const state = () => g.planes.filter((p) => p.st === 'fly').map((p) => p.hp).join();
  const before = state();
  for (let i = 0; i < 60 / DT; i++) { for (const s of [0, 1]) { const p = g.humanPlane(s); p.y = -1500; p.a = 0; } g.step(DT, [{}, {}]); }
  assert.equal(state(), before);
  assert.ok(g.netEvents.length < 100, `${g.netEvents.length} events waiting`);
  for (let i = 0; i < 9000; i++) g.event('hit', 0, 0);
  assert.ok(g.netEvents.length <= 3000, 'the queue grows without a limit');
  assert.ok(DF.Game.validSnapshot(JSON.parse(JSON.stringify(g.snapshot()))), 'the snapshot with a full queue is refused');
  const p = g.planes.find((q) => q.st === 'fly'); // ani náraz do země už nic nezmění
  crash(DF, g, p); g.step(DT, [{}, {}]);
  assert.equal(p.st, 'fly');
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
