/* Pravidla misí: výhra, stejný průběh se stejným semínkem, rozmístění cílů, výcvik a chování botů */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DT, loadGame } = require('./helpers');
const { PLANE, fly } = require('./fly');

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
    const spots = [...g.bases.map((b) => [b.x, 65, 'base']), ...g.turrets.filter((u) => !u.follow).map((u) => [u.x, 22, 'gun']), ...g.targets.filter((t) => t.kind === 'photo' || t.kind === 'airman').map((t) => [t.x, t.kind === 'photo' ? 140 : 100, t.kind])];
    spots.forEach(([x, half, kind], i) => {
      assert.ok(!DF.riverAt(x, half * 0.9), `${at}: ${kind} in water`);
      for (const [x2, half2, kind2] of spots.slice(i + 1)) assert.ok(Math.abs(DF.dx(x, x2)) >= half + half2, `${at}: ${kind} over ${kind2}`);
    });
    for (const t of g.targets) if (g.isVehicle(t)) for (let x = 0; x <= Math.abs(DF.dx(t.x, t.to)); x += 60) assert.ok(!DF.riverAt(t.x + t.dir * x, 0), `${at}: a vehicle would drive through water`);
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

test('a full circle flown right from the start of the training counts', () => {
  for (const era of [1, 2, 3]) for (const turn of [1, -1]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'bots', training: true, era, diff: 'normal', players: [{ type: PLANE[era] }] }), me = g.humanPlane(0);
    let sum = 0, a = me.a;
    me.y = -1500;
    for (let i = 0; i < 20 / DT && !g.training.i; i++) { g.step(DT, [{ rot: true, turn }]); sum += DF.wrapAngle(me.a - a); a = me.a; }
    assert.ok(Math.abs(sum) < Math.PI * 2 + 0.2, `era ${era}: ${(Math.abs(sum) / Math.PI / 2).toFixed(2)} circles needed`);
  }
});

test('the scout of the first mission flies ahead of the player until it is hit or time passes', () => {
  for (const era of [1, 2, 3]) {
    const start = () => { const DF = loadGame(), g = new DF.Game({ mode: 'bots', era, level: 0, diff: 'normal', players: [{ type: PLANE[era] }] }), me = g.humanPlane(0), foe = g.planes.find((p) => p.side !== me.side); return { DF, g, me, foe }; };
    const { DF, g, me, foe } = start();
    assert.ok(DF.dx(me.x, foe.x) > 500 && Math.cos(foe.a) > 0.9 && Math.abs(foe.y - me.y) < 200, `era ${era}: not ahead`);
    for (let i = 0; i < 6 / DT; i++) { g.step(DT, [{}]); assert.ok(Math.cos(foe.a) > 0.8, `era ${era}: it turns too early`); }
    for (let i = 0; i < 12 / DT; i++) g.step(DT, [{}]);
    assert.ok(foe.ai, `era ${era}: it never starts to fight`);
    const hit = start(); hit.g.step(DT, [{}]); assert.ok(!hit.foe.ai); hit.foe.hp -= 1; hit.g.step(DT, [{}]); assert.ok(hit.foe.ai, `era ${era}: a hit does not wake it up`);
  }
});

test('training shows where to aim only within range and accepts only the gun', () => {
  for (const era of [1, 2, 3]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'bots', training: true, era, diff: 'normal', players: [{ type: PLANE[era] }] }), tr = g.training, me = g.humanPlane(0);
    tr.i = tr.list.indexOf('duel'); tr.wait = 0.01; g.step(DT, [{}]);
    const foe = tr.st.p, fly = (d, up, seconds) => {
      for (let i = 0; i < seconds / DT; i++) { Object.assign(me, { x: 4000, y: -1000, a: 0, ammo: 100 }); Object.assign(foe, { x: 4000 + d, y: -1000 - up, a: 0, hp: foe.maxhp }); g.step(DT, [{ fire: true }]); }
    };
    fly(1300, 0, 5);
    assert.ok(!tr.aim, `era ${era}: a ring out of range`);
    fly(330, 150, 5);
    assert.ok(tr.aim, `era ${era}: no ring after many misses`);
    const hits = g.slots[0].hits; for (let i = 0; i < 200 && g.slots[0].hits === hits; i++) fly(330, 0, DT);
    fly(330, 150, 0.1); assert.ok(tr.aim, `era ${era}: the ring disappears with the first lucky hit`);
    fly(330, 0, 1.5);
    assert.ok(!tr.aim, `era ${era}: the ring stays after several hits`);
    fly(1500, 0, 1); assert.ok(!tr.far); fly(1500, 0, 1.5); assert.ok(tr.far, `era ${era}: no advice when the plane is far away`);
    fly(330, 0, 0.1); assert.ok(!tr.far);
    fly(330, 150, 3); assert.ok(tr.aim);
    const { clouds } = g; g.clouds = [{ x: 4330, y: -1150, rx: 160, ry: 90, vx: 0, dx: 0 }]; g.stepClouds = () => {}; fly(330, 150, 0.05); if (g.hidden(foe) || g.sightBlocked(me.x, me.y, foe.x, foe.y)) assert.ok(!tr.aim, `era ${era}: the ring shows a plane in a cloud`); else assert.fail('the cloud does not hide the plane');
    g.clouds = clouds;
    for (const src of ['missile', undefined]) g.damage(foe, 999, me.id, src);
    assert.equal(foe.st, 'fly', `era ${era}: another weapon counts`);
    g.damage(foe, 999, me.id, 'gun'); g.step(DT, [{}]);
    assert.equal(tr.i, tr.list.indexOf('duel') + 1);
  }
});

test('the training aid points where the shots meet the target', () => {
  for (const era of [1, 2, 3]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'versus', era, target: 5, seed: 1, players: [{ type: DF.PLAYER_CHOICES[era][0][0] }, { type: DF.PLAYER_CHOICES[era][1][0] }] });
    const [me, foe] = [g.humanPlane(0), g.humanPlane(1)];
    let hits = 0;
    g.clouds = []; g.rand = () => 0.5; // bez rozptylu
    for (const angle of [0.6, 1.5, 2.4, -1.5]) {
      g.bullets = [];
      Object.assign(me, { x: 4000, y: -1200, a: 0, inv: 0, cd: 0, ammo: 100 }); Object.assign(foe, { x: 4330, y: -1200, a: angle, inv: 0, hp: foe.maxhp });
      g.step(DT, [{}, {}]);
      const at = DF.leadPoint(me, foe), before = g.slots[0].hits;
      me.a = Math.atan2(at.y - me.y, DF.dx(me.x, at.x));
      const { a: course, v } = foe;
      for (let i = 0; i < 1 / DT; i++) { Object.assign(foe, { a: course, v }); g.step(DT, [{ fire: i === 0 }, {}]); } // cíl letí rovně a stejně rychle
      hits += g.slots[0].hits - before;
    }
    assert.equal(hits, 4, `era ${era}`);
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
