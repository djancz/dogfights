/* Online: poškozený stav od hostitele host odmítne a server předává zprávy mezi hráči */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const { ROOT } = require('./helpers');
const { playOnline } = require('./guest');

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

test('the server hands messages between the players of a room', { skip: !hasWs() && 'run npm ci first' }, async (ctx) => {
  const WebSocket = require('ws');
  const probe = http.createServer(), port = await new Promise((ok) => probe.listen(0, () => ok(probe.address().port))); // volný port; odhadnutý mohl patřit jinému programu
  await new Promise((ok) => probe.close(ok));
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
  assert.deepEqual(await host.next(), { t: 'peer', joined: true, id: 1 });
  third.send({ t: 'join', code });
  assert.equal((await third.next()).code, 'full');
  host.send({ t: 'relay', d: { k: 'snap', n: 1 } });
  assert.deepEqual(await guest.next(), { t: 'relay', d: { k: 'snap', n: 1 } });
  guest.send({ t: 'relay', d: { k: 'in', n: 2 } });
  assert.deepEqual(await host.next(), { t: 'relay', d: { k: 'in', n: 2 }, from: 1 });
  host.close();
  assert.deepEqual(await guest.next(), { t: 'peer', joined: false, closed: true });
  third.send({ t: 'join', code });
  assert.equal((await third.next()).code, 'noroom');
  // čtyři hráči: hostitel píše všem i jednomu, hosté jen hostiteli, a místo po odchodu zase někdo zabere
  third.send({ t: 'create', size: 99 });
  const big = (await third.next()).code, crew = [guest, await player(), await player()], late = await player();
  for (const [i, g] of crew.entries()) { g.send({ t: 'join', code: big }); assert.equal((await g.next()).t, 'joined'); assert.deepEqual(await third.next(), { t: 'peer', joined: true, id: i + 1 }); }
  late.send({ t: 'join', code: big }); assert.equal((await late.next()).code, 'full');
  third.send({ t: 'relay', d: { k: 'start' }, to: 2 }); third.send({ t: 'relay', d: { k: 'snap' } });
  assert.deepEqual(await crew[0].next(), { t: 'relay', d: { k: 'snap' } }); assert.deepEqual(await crew[1].next(), { t: 'relay', d: { k: 'start' } }); assert.deepEqual(await crew[1].next(), { t: 'relay', d: { k: 'snap' } }); await crew[2].next();
  crew[2].send({ t: 'relay', d: { k: 'in' }, to: 1, from: 1 }); assert.deepEqual(await third.next(), { t: 'relay', d: { k: 'in' }, from: 3 }); // host nemůže psát jinému hostovi ani za něj
  crew[0].send({ t: 'kick', id: 2 }); crew[0].send({ t: 'relay', d: { k: 'in' } }); assert.equal((await third.next()).from, 1); // odebírat smí jen hostitel
  third.send({ t: 'kick', id: 2 }); assert.deepEqual(await crew[1].next(), { t: 'peer', joined: false, closed: true, kicked: true }); assert.deepEqual(await third.next(), { t: 'peer', joined: false, id: 2 });
  late.send({ t: 'join', code: big }); await late.next(); assert.deepEqual(await third.next(), { t: 'peer', joined: true, id: 4 });
  crew[0].close(); assert.deepEqual(await third.next(), { t: 'peer', joined: false, id: 1 });
  third.close(); for (const g of [crew[2], late]) assert.deepEqual(await g.next(), { t: 'peer', joined: false, closed: true });
  for (const g of [crew[1], crew[2], late]) g.close();
});
