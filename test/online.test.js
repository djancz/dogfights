/* Online: host dostává stav od hostitele, musí ho celý přijmout a vidět totéž; server předává zprávy */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const { ROOT, DT, loadGame, autopilot, name } = require('./helpers');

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

for (const era of [1, 2, 3]) {
  test(`the guest sees the same game, era ${era}`, () => {
    const [a, b] = PLANE[era];
    checkSame(playOnline({ mode: 'versus', era, target: 3, wings: 2, seed: 11, players: [{ type: a }, { type: b }] }, 90));
    checkSame(playOnline({ mode: 'bots', era, survival: true, diff: 'normal', seed: 12, players: [{ type: a }, { type: a }] }, 60));
    checkSame(playOnline({ mode: 'bots', era, orders: 20261224, diff: 'normal', seed: 20261224, players: [{ type: a }, { type: a }] }, 60));
    for (const level of [5, 7, 8, 10, 11]) checkSame(playOnline({ mode: 'bots', era, level, diff: 'normal', seed: 13, players: [{ type: a }, { type: a }] }, 45));
  });
}

test('the guest refuses damaged snapshots and keeps its state', () => {
  const { host, guest } = playOnline({ mode: 'bots', era: 3, level: 8, diff: 'normal', seed: 13, players: [{ type: 'f16' }, { type: 'f16' }] }, 10);
  const good = JSON.stringify(host.snapshot()), before = guest.planes.length;
  const broken = [null, {}, [], 'x', ...[(s) => { s.planes[0][4] = null; }, (s) => { s.planes[0][1] = '__proto__'; }, (s) => { s.planes = {}; }, (s) => { s.slots.pop(); }, (s) => { s.t = 'x'; }, (s) => { s.turrets[0].pop(); }, (s) => { s.events = [{ k: 1 }]; }]
    .map((change) => { const s = JSON.parse(good); change(s); return s; })];
  broken.forEach((s, i) => assert.equal(guest.applySnapshot(s), false, `damaged snapshot ${i}`));
  assert.equal(guest.planes.length, before);
});

// ------------------------------------------------------------ server
function hasWs() { try { require('ws'); return true; } catch { return false; } }

test('the server hands messages between two players', { skip: !hasWs() && 'run npm ci first' }, async (ctx) => {
  const WebSocket = require('ws');
  const port = 20000 + process.pid % 20000;
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  ctx.after(() => child.kill());
  await new Promise((ok, fail) => { child.stdout.once('data', ok); child.once('exit', () => fail(new Error('the server ended'))); });

  const status = (url) => new Promise((ok, fail) => http.get({ port, path: url }, (res) => { res.resume(); ok(res.statusCode); }).on('error', fail));
  assert.equal(await status('/'), 200);
  assert.equal(await status('/js/game.js'), 200);
  for (const url of ['/server.js', '/package.json', '/js/../server.js', '/js/%2e%2e/package.json', '/.git/config', '/test/helpers.js']) assert.equal(await status(url), 404, url);

  const player = () => new Promise((ok, fail) => {
    const ws = new WebSocket(`ws://localhost:${port}`), got = [], waiting = [];
    ws.on('message', (raw) => { const m = JSON.parse(raw), next = waiting.shift(); if (next) next(m); else got.push(m); });
    const api = { send: (o) => ws.send(JSON.stringify(o)), next: () => (got.length ? Promise.resolve(got.shift()) : new Promise((r) => waiting.push(r))), close: () => ws.close() };
    ws.on('open', () => ok(api)); ws.on('error', fail);
  });
  const host = await player(), guest = await player(), third = await player();
  host.send({ t: 'create' });
  const { code } = await host.next();
  assert.match(code, /^[A-Z2-9]{4}$/);
  guest.send({ t: 'join', code: code.toLowerCase() });
  assert.equal((await guest.next()).t, 'joined');
  assert.deepEqual(await host.next(), { t: 'peer', joined: true });
  third.send({ t: 'join', code });
  assert.equal((await third.next()).code, 'full');
  host.send({ t: 'relay', d: { k: 'snap', n: 1 } });
  assert.deepEqual(await guest.next(), { t: 'relay', d: { k: 'snap', n: 1 } });
  guest.send({ t: 'relay', d: { k: 'in', n: 2 } });
  assert.deepEqual(await host.next(), { t: 'relay', d: { k: 'in', n: 2 } });
  host.close();
  assert.deepEqual(await guest.next(), { t: 'peer', joined: false, closed: true });
  third.send({ t: 'join', code });
  assert.equal((await third.next()).code, 'noroom');
  guest.close(); third.close();
});
