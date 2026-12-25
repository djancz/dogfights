/* Mise 13–16: kolona, město, záchrana letců a čtyři esa – čím se vyhrávají, čím prohrávají a kdy je bonus */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DT, loadGame } = require('./helpers');
const { PLANE } = require('./fly');

const ERAS = [1, 2, 3];
const start = (era, level, extra) => { const DF = loadGame(), g = new DF.Game(Object.assign({ mode: 'bots', era, level, diff: 'normal', seed: 3, players: [{ type: PLANE[era] }] }, extra)); return { DF, g, me: g.humanPlane(0) }; };
// hráč krouží mimo dění, nic ho nezraní; at = kde
const wait = (DF, g, seconds, at = 9000) => { for (let i = 0; i < seconds / DT && !g.over; i++) { const p = g.humanPlane(0); if (p) Object.assign(p, { x: at, y: -1500, a: 0, inv: 9 }); g.step(DT, [{}]); g.events.length = 0; } };
const quiet = (g) => { g.waves = []; for (const p of g.planes) if (p.slot < 0) p.st = 'gone'; };

test('the column stops at the airfield, destroys it and the mission is lost', () => {
  for (const era of ERAS) {
    const { DF, g } = start(era, 12), eta = () => g.goals[0].eta; quiet(g);
    g.step(DT, [{}]); const first = eta();
    wait(DF, g, 10); assert.ok(Math.abs(first - eta() - 10) < 0.5, `era ${era}: the countdown runs from ${first} to ${eta()}`);
    wait(DF, g, first - 12); assert.equal(g.home.hp, g.home.maxhp, `era ${era}: shots before the column arrived`);
    wait(DF, g, 6); assert.ok(g.home.hp < g.home.maxhp && g.goals[0].st === 'lost', `era ${era}: the column does not fire`);
    wait(DF, g, 120);
    assert.deepEqual([g.over && g.over.win, g.over && g.over.why], [false, 'home'], `era ${era}`);
  }
});

test('the mission is won with the last vehicle, the fighters do not matter', () => {
  for (const era of ERAS) {
    const { g, me } = start(era, 12), list = g.targets.filter((t) => g.isVehicle(t));
    list.forEach((t, i) => { assert.ok(!g.over, `era ${era}: won with ${list.length - i} vehicles left`); g.damageTarget(t, 1e3, me.id); g.step(DT, [{}]); });
    assert.ok(g.over && g.over.win && g.foesLeft() > 0);
    assert.equal(g.over.bonus, 1000);
  }
});

test('guns stop a truck quickly but hardly scratch a tank', () => {
  for (const era of ERAS) {
    const shots = ['truck', 'tank'].map((kind) => {
      const { g, me } = start(era, 12), t = g.targets.find((q) => q.kind === kind && !g.turrets.some((u) => u.follow === q.id)); quiet(g); g.turrets = [];
      let n = 0;
      while (!t.dead && n < 500) { g.bullets = [{ x: t.x, y: t.y - 8, vx: 0, vy: 0, life: 1, side: me.side, owner: me.id, dmg: 1 }]; g.stepBullets(DT); n++; }
      return n;
    });
    assert.ok(shots[0] <= 12 && shots[1] >= 30 && shots[1] < 80, `era ${era}: ${shots}`);
  }
});

test('bombers fly over the city twice and leave, only a city in ruins loses the mission', () => {
  for (const era of ERAS) {
    const { DF, g } = start(era, 13); g.waves = []; g.turrets = [];
    for (const p of g.planes) if (p.wing || (p.side !== g.slots[0].side && DF.PLANES[p.type].cls !== 'bomber')) p.st = 'gone';
    wait(DF, g, 150, 8000);
    const hurt = g.blocks().reduce((n, b) => n + b.maxhp - b.hp, 0);
    assert.ok(g.over && g.over.win, `era ${era}: the bomber never left`);
    assert.ok(hurt > 40 && hurt < 160, `era ${era}: one bomber did ${hurt} damage`);
    const b = start(era, 13).g;
    b.blocks().forEach((q, i) => { assert.ok(!b.over); b.damageBase(q, 1e3, 0); b.step(DT, [{}]); if (i < 4) assert.equal(b.home.dead, false, 'the arrow points at ruins'); if (i === 1) assert.equal(b.goals[0].st, 'open'); if (i === 2) assert.equal(b.goals[0].st, 'lost'); });
    assert.deepEqual([b.over.win, b.over.why], [false, 'city']);
  }
});

test('the city is saved only after the last bombs have landed', () => {
  for (const [level, standing, result] of [[13, 1, 'lost'], [13, 3, 'bonus'], [13, 5, 'won']]) {
    const { DF, g, me } = start(2, level); quiet(g); g.turrets = [];
    g.blocks().slice(standing).forEach((b) => g.damageBase(b, 1e3, 0)); const b = g.blocks()[0]; b.hp = 5;
    g.bombs = [{ x: b.x, y: b.y - 420, vx: 0, vy: 60, side: 1 - me.side, owner: 0 }];
    g.step(DT, [{}]); assert.ok(!g.over && g.foesLeft() === 0, `${standing} districts: over with a bomb in the air`);
    wait(DF, g, 4, 8000); assert.ok(b.dead, 'the bomb missed');
    assert.equal(g.over && g.over.win, result !== 'lost', `${standing} districts`);
    if (result !== 'lost') assert.equal(g.over.bonus, result === 'won' ? 1000 : 0, `${standing} districts`);
  }
});

test('airmen are picked up from low altitude and the mission ends at home', () => {
  for (const era of ERAS) {
    const { DF, g } = start(era, 14), men = g.airmen(); quiet(g); g.turrets = [];
    assert.equal(men.length, 3);
    for (const t of men) {
      wait(DF, g, 1.5, t.x); assert.ok(!t.dead, `era ${era}: picked up from high above`);
      for (let i = 0; i < 1.2 / DT; i++) { Object.assign(g.humanPlane(0), { x: t.x, y: DF.terrain(t.x) - 150, a: 0, inv: 9 }); g.step(DT, [{}]); }
      assert.ok(t.dead && !t.gone, `era ${era}: not picked up`);
    }
    assert.ok(!g.over, 'over before the way home');
    wait(DF, g, 0.1, g.home.x);
    assert.ok(g.over.win && g.over.bonus === 1000 && g.rescued() === 3);
  }
});

test('patrols capture airmen at the announced time, a destroyed patrol nobody', () => {
  for (const era of ERAS) {
    const { DF, g } = start(era, 14), men = g.airmen(), eta = men.map((t) => g.patrolEta(t)); quiet(g);
    for (const e of eta) assert.ok(e > 35 && e < 115, `era ${era}: ${eta}`);
    const last = g.targets.filter((t) => g.isVehicle(t))[2];
    g.damageTarget(last, 1e3, 0); assert.equal(g.patrolEta(men[2]), null);
    wait(DF, g, eta[0] - 1.5); assert.ok(!men[0].dead);
    wait(DF, g, 3); assert.ok(men[0].gone && !men[1].dead && g.goals[0].st === 'lost', `era ${era}`);
    const news = [], event = g.event; g.event = function (k, x, y, n, extra) { if (k === 'captured') news.push([extra.left, extra.ok]); return event.call(this, k, x, y, n, extra); };
    wait(DF, g, 90); assert.ok(men[1].gone && !men[2].dead && !g.over, `era ${era}: the third one had no patrol`);
    assert.deepEqual(news, [[1, 0]], `era ${era}: the second capture is not announced`);
    const b = start(era, 14); quiet(b.g); wait(b.DF, b.g, 125);
    assert.deepEqual([b.g.over.win, b.g.over.why], [false, 'rescue'], `era ${era}`);
  }
});

test('all four aces of the era come in the last mission', () => {
  for (const era of ERAS) {
    const { DF, g, me } = start(era, 15), seen = new Set();
    for (let i = 0; i < 260 / DT && !g.over; i++) { me.inv = 9; for (const p of g.planes) if (p.ace) { seen.add(p.ace); if (g.t % 20 < DT) g.damage(p, 1e3, me.id); } Object.assign(me, { x: 3000, y: -900, a: 0 }); g.step(DT, [{}]); g.events.length = 0; }
    assert.deepEqual([...seen].sort(), DF.eraAces(era).sort(), `era ${era}`);
  }
});

test('the city arrow points at a standing district, for an online guest too', () => {
  const cfg = { era: 1, level: 13, players: [{ type: 'camel' }, { type: 'camel' }], online: true };
  for (const order of [[0, 1, 2, 4], [2, 1, 3, 0], [4, 3, 2, 1]]) {
    const { g } = start(1, 13, cfg), guest = start(1, 13, Object.assign({ remote: true, gen: 2 }, cfg)).g;
    for (const i of order) {
      g.damageBase(g.blocks()[i], 1e3, 0); g.step(DT, [{}, {}]);
      assert.ok(guest.applySnapshot(JSON.parse(JSON.stringify(g.snapshot()))));
      assert.ok(!g.over && !g.home.dead && !guest.home.dead, `${order}: ruins after ${i}`);
    }
    assert.equal(guest.home.id, g.home.id);
  }
});
