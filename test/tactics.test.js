/* Taktika nepřátel a konec náletu: dvojice stíhaček se u hráče střídají, mise 6 končí zničením základen */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DT, loadGame } = require('./helpers');
const { PLANE } = require('./fly');

// hráč letí rovně, nic ho nezraní; two = dvojice, která na něj útočí
function chased(era, diff, seed) {
  const DF = loadGame({ seed: 40 + seed }), g = new DF.Game({ mode: 'bots', era, level: 1, diff, seed, players: [{ type: PLANE[era] }] }), me = g.humanPlane(0);
  g.waves = []; g.clouds = [];
  const seen = { both: 0, one: 0, turns: 0 }, shoot = g.shoot;
  let shooters = new Set(), lead = 0;
  g.shoot = function (p, ...rest) { if (p.slot < 0) shooters.add(p.id); return shoot.call(this, p, ...rest); };
  for (let i = 0; i < 60 / DT; i++) {
    me.inv = 9; me.a = 0; me.y = -1100; me.thr = 0.3; // pomalejší, ať ho každý typ dohoní
    g.step(DT, [{}]); g.events.length = 0;
    if (i % 60 === 59) { if (shooters.size > 1) seen.both++; else if (shooters.size) seen.one++; shooters = new Set(); } // kdo střílel během jedné sekundy
    const first = g.planes.find((p) => p.ai && p.ai.pair && p.ai.pair.lead);
    if (first && first.id !== lead) { seen.turns++; lead = first.id; }
    const pairs = g.planes.filter((p) => p.ai && p.ai.pair);
    assert.ok(pairs.length === 0 || pairs.length === 2, `${pairs.length} planes in a pair`);
    if (pairs.length) assert.equal(pairs.filter((p) => p.ai.pair.lead).length, 1, 'exactly one plane leads');
  }
  return seen;
}

test('two fighters take turns attacking the player, on easy they come one at a time', () => {
  for (const era of [1, 2, 3]) {
    const sum = { both: 0, one: 0, turns: 0 };
    for (let seed = 1; seed <= 4; seed++) { const s = chased(era, 'normal', seed); for (const k in sum) sum[k] += s[k]; }
    assert.ok(sum.turns >= 8, `era ${era}: the pair took turns only ${sum.turns} times`);
    assert.ok(sum.one > sum.both * 4, `era ${era}: both fired together in ${sum.both} seconds, one of them in ${sum.one}`);
    assert.equal(chased(era, 'easy', 1).turns, 0, `era ${era}: a pair on easy`);
  }
});

test('the plane waiting above defends itself when it is shot at', () => {
  const DF = loadGame(), g = new DF.Game({ mode: 'bots', era: 2, level: 1, diff: 'normal', seed: 2, players: [{ type: 'spit' }] }), me = g.humanPlane(0);
  const step = () => { me.inv = 9; me.a = 0; me.y = -1100; g.step(DT, [{ thr: 1 }]); return g.planes.find((p) => p.ai && p.ai.pair && !p.ai.pair.lead); };
  let cover = null;
  for (let i = 0; i < 40 / DT && !cover; i++) cover = step();
  assert.ok(cover, 'no pair was formed');
  g.damage(cover, 1, me.id, 'gun');
  for (let i = 0; i < 0.6 / DT; i++) step();
  assert.ok(!cover.ai.pair && cover.ai.engaged, 'the attacked plane still waits');
});

test('without the bomber the bases of mission 6 are weaker against the player', () => {
  const DF = loadGame(), g = new DF.Game({ mode: 'bots', era: 1, level: 5, diff: 'normal', seed: 3, players: [{ type: 'camel' }] }), b = g.bases[0];
  const hit = () => { const hp = b.hp; g.damageBase(b, 10, g.humanPlane(0).id); return hp - b.hp; }, before = hit();
  g.killPlane(g.planes.find((p) => p.escort), 0, false); g.step(DT, [{}]);
  assert.deepEqual([before, hit()], [10, 16]);
});

test('an older page of the host still ends mission 6 with the last fighter', () => {
  const DF = loadGame(), strike = (cfg) => !!new DF.Game(Object.assign({ mode: 'bots', era: 1, level: 5, diff: 'normal', seed: 3, players: [{ type: 'camel' }, { type: 'camel' }], online: true }, cfg)).levelDef.strike;
  assert.deepEqual([strike({}), strike({ remote: true, gen: 2 }), strike({ remote: true })], [true, true, false]);
});

test('for every mate one more fighter flies in the first wave, against three and four players in every wave', () => {
  const DF = loadGame(), foes = (level, n) => new DF.Game({ mode: 'bots', era: 2, level, diff: 'normal', seed: 3, players: Array.from({ length: n }, () => ({ type: 'spit' })) }).foesLeft();
  DF.LEVELS.forEach((lv, i) => [2, 3, 4].forEach((n) => assert.equal(foes(i, n) - foes(i, 1), lv.scout ? 0 : (n - 1) * (n > 2 && !lv.city ? lv.waves.length : 1), `mission ${i + 1}, ${n} players`)));
});

test('mission 6 ends with the bases, whoever destroys them, and rewards a bomber that made it', () => {
  for (const era of [1, 2, 3]) for (const alive of [true, false]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'bots', era, level: 5, diff: 'normal', seed: 3, players: [{ type: PLANE[era] }] }), at = `era ${era}, bomber ${alive ? 'alive' : 'lost'}`;
    const [first, last] = g.bases, bomber = g.planes.find((p) => p.escort);
    g.damageBase(first, 1e3, g.humanPlane(0).id); g.step(DT, [{}]);
    assert.ok(!g.over, `${at}: over with one base left`);
    if (!alive) g.killPlane(bomber, 0, false); // padne ve stejném kroku jako poslední základna
    g.damageBase(last, 1e3, bomber.id); g.step(DT, [{}]);
    assert.ok(g.over && g.over.win && g.foesLeft() > 0, `${at}: the mission goes on`);
    assert.equal(g.over.bonus, alive ? DF.GOAL_BONUS : 0, at);
    assert.deepEqual(g.over.lost, alive ? [] : ['escort'], at);
  }
});

test('the ace of mission 7 comes from the train and sooner when the player gets close to it', () => {
  for (const era of [1, 2, 3]) for (const side of [1, -1]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'bots', era, level: 6, diff: 'normal', players: [{ type: { 1: 'camel', 2: 'spit', 3: 'f16' }[era] }] }), me = g.humanPlane(0), train = g.targets.find((t) => t.kind === 'train');
    const hold = (d, seconds) => { for (let i = 0; i < seconds / DT; i++) { Object.assign(me, { x: DF.wrapX(train.x - side * d), y: -900, a: side > 0 ? 0 : Math.PI, inv: 9 }); g.step(DT, [{}]); } };
    const foes = () => g.planes.filter((p) => p.side !== me.side && p.st === 'fly'), ace = () => g.planes.find((p) => p.ace);
    hold(1000, 1); assert.ok(!ace(), `era ${era}: the ace joins two fighters`);
    foes()[0].st = 'gone'; hold(2500, 5); assert.ok(!ace(), `era ${era}: far from the train`);
    hold(1000, 0.1); assert.ok(ace(), `era ${era}: nobody guards the train`);
    assert.equal(Math.sign(DF.dx(me.x, ace().x)), side, `era ${era}: the ace comes from the other side`);
  }
});

test('reinforcements fly towards the player from either side', () => {
  for (const era of [1, 2, 3]) for (const level of [1, 6, 8]) for (const dir of [1, -1]) {
    const DF = loadGame(), g = new DF.Game({ mode: 'bots', era, level, diff: 'normal', players: [{ type: PLANE[era] }] }), old = new Set(g.planes), me = g.humanPlane(0);
    g.spawnWave([['std', 2, 0.5]], me.x, dir);
    for (const p of g.planes) if (!old.has(p)) assert.ok(Math.sign(DF.dx(me.x, p.x)) === dir && Math.cos(p.a) * dir < 0, `era ${era}, mission ${level + 1}: a plane from the ${dir > 0 ? 'right' : 'left'} flies away`);
  }
});
