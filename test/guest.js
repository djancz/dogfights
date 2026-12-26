/* Host dostává stav od hostitele, musí ho celý přijmout a vidět totéž. Každá éra má vlastní soubor *.test.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DT, loadGame, autopilot, name } = require('./helpers');

const PLANE = { 1: ['camel', 'dri'], 2: ['spit', 'zero'], 3: ['f16', 'su27'] };
const LIMIT = 256 * 1024; // největší zpráva, kterou server přijme (maxPayload)

const wire = (o) => JSON.parse(JSON.stringify(o)); // cesta po síti

// odehraje hru u hostitele a po cestě posílá stav hostovi
function playOnline(cfg, seconds) {
  const hostDF = loadGame(), guestDF = loadGame({ seed: 99 }); // dvě kopie hry jako dva prohlížeče
  const host = new hostDF.Game({ ...wire(cfg), online: true }), guest = new guestDF.Game({ ...wire(cfg), online: true, remote: true });
  const at = name(cfg);
  let biggest = 0;
  for (let i = 0; i < seconds / DT && host.overT < 1; i++) {
    host.step(DT, autopilot(hostDF, host));
    host.events.length = 0;
    if (i % 3) { guest.extrapolate(DT); continue; }
    const msg = JSON.stringify({ t: 'relay', d: { k: 'snap', s: host.snapshot() } });
    biggest = Math.max(biggest, msg.length);
    assert.ok(guest.applySnapshot(JSON.parse(msg).d.s), `${at}: guest refused the snapshot at ${host.t.toFixed(1)} s`);
    guest.events.length = 0;
  }
  const last = wire(host.snapshot());
  assert.ok(guest.applySnapshot(last));
  assert.ok(biggest < LIMIT / 2, `${at}: message of ${biggest} bytes`);
  return { host, guest, hostDF, guestDF, at };
}

function checkSame({ host, guest, hostDF, guestDF, at }) {
  assert.equal(guest.planes.length, host.planes.length, `${at}: planes`);
  host.planes.forEach((p, i) => assert.deepEqual([guest.planes[i].id, guest.planes[i].type, guest.planes[i].st], [p.id, p.type, p.st], at));
  for (const k of ['kills', 'lives', 'deaths', 'score', 'shots', 'hits']) assert.deepEqual(wire(guest.slots.map((s) => s[k])), wire(host.slots.map((s) => s[k] || 0)), `${at}: ${k}`);
  assert.equal(!!guest.over, !!host.over, at);
  if (host.over) assert.deepEqual([guest.over.win, guest.over.draw, guest.over.winner], [!!host.over.win, !!host.over.draw, host.over.winner || 0], at);
  for (const k of ['targets', 'bases', 'turrets', 'goals']) assert.equal(guest[k].length, host[k].length, `${at}: ${k}`);
  // krajina a mraky vznikají u každého zvlášť ze semínka
  for (let x = 0; x < hostDF.W; x += 97) assert.equal(guestDF.terrain(x), hostDF.terrain(x), `${at}: terrain at ${x}`);
  host.clouds.forEach((c, i) => assert.ok(Math.abs(c.x - guest.clouds[i].x) < 1 && c.y === guest.clouds[i].y, `${at}: cloud ${i}`));
}

const hostDX = ({ host, guest, hostDF }) => hostDF.dx(host.line.x, guest.line.x); // o kolik vidí host frontu jinde

const sync = (era) => {
  test(`the guest sees the same game, era ${era}`, () => {
    const [a, b] = PLANE[era];
    checkSame(playOnline({ mode: 'versus', era, target: 3, wings: 2, seed: 11, players: [{ type: a }, { type: b }] }, 90));
    checkSame(playOnline({ mode: 'bots', era, survival: true, diff: 'normal', seed: 12, players: [{ type: a }, { type: a }] }, 60));
    checkSame(playOnline({ mode: 'bots', era, orders: 20261224, gen: 2, diff: 'normal', seed: 20261224, players: [{ type: a }, { type: a }] }, 60));
    checkSame(playOnline({ mode: 'bots', era, orders: 12, gen: 2, diff: 'normal', seed: 12, players: [{ type: a }, { type: a }] }, 30));
    // čtyři hráči: tým proti týmu, spolu v misi a v Přežití
    checkSame(playOnline({ mode: 'versus', era, target: 5, wings: 1, seed: 15, players: [{ type: a }, { type: b }, { type: a }, { type: b }] }, 45));
    checkSame(playOnline({ mode: 'versus', era, target: 5, wings: 0, seed: 16, players: [{ type: b }, { type: a, extra: 1 }, { type: b }] }, 45));
    checkSame(playOnline({ mode: 'bots', era, level: 9, diff: 'normal', seed: 17, players: [{ type: a }, { type: a }, { type: a }, { type: a }] }, 45));
    checkSame(playOnline({ mode: 'bots', era, survival: true, diff: 'hard', seed: 18, players: [{ type: a }, { type: a }, { type: a }] }, 45));
    const line = playOnline({ mode: 'bots', era, front: true, diff: 'normal', seed: 21, theme: 'day', players: [{ type: a }, { type: a }] }, 60);
    checkSame(line);
    assert.ok(Math.abs(hostDX(line)) < 8, `${line.at}: the front is ${hostDX(line)} px elsewhere`);
    for (const level of [5, 7, 8, 10, 11, 12, 13, 14]) checkSame(playOnline({ mode: 'bots', era, level, diff: 'normal', seed: 13, players: [{ type: a }, { type: a }] }, 45));
  });
};

module.exports = { sync, playOnline };
