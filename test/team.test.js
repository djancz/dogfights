/* Týmový souboj čtyř oken: přehled sestřelů, záběr, asistence, spoluhráč v nouzi a zájem o další kolo */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openRoom } = require('./room');

const calm = (g) => { g.waves = []; for (const p of g.planes) { p.inv = 99; p.y = -1000 - p.id * 40; } };
const over = (room, windows = room.windows) => { for (let i = 0; i < 900 && !windows.every((w) => w.S.state === 'over'); i++) room.step(); assert.deepEqual(windows.map((w) => w.S.state), windows.map(() => 'over')); };

// co HUD vypíše jednomu z oken: text -> [x, y, barva]
function hud(w, frames = 1) {
  const { DF, S } = w, at = {}, o = {};
  const ctx = new Proxy({}, { get: (_, k) => (k === 'measureText' ? (q) => ({ width: q.length * 7 }) : k === 'fillText' ? (q, x, y) => { at[q] = [x, y, o.fillStyle]; } : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : k in o ? o[k] : () => {}), set: (_, k, v) => { o[k] = v; return true; } });
  for (let i = 0; i < frames; i++) DF.Hud.draw(ctx, S.game, { local: false, viewSlots: S.viewSlots });
  return at;
}
async function duel(names = ['Bob', 'Cat', 'Dan'], wings = 0) { // Ada a Dan proti Bobovi a Cat
  const room = await openRoom({ coop: false, wings }), guests = []; for (const n of names) guests.push(await room.join(n));
  room.host.click('[data-act="onlineStart"]'); room.step(5); const g = room.host.S.game; calm(g); room.step(3);
  return { room, g, host: room.host, guests, p: (s) => g.humanPlane(s) };
}

test('everybody in a duel reads who shot down whom, also a wingman, a crash and the match point', async () => {
  const { room, g, host, guests, p } = await duel(undefined, 1), feed = (w) => { const at = hud(w), y = Object.values(at).map((q) => q[1]); return Object.keys(at).filter((s) => at[s][1] > 115 && at[s][1] < 150 && /[A-Z→·c]/.test(s)); };
  const kill = (by, who) => { who.inv = 0; g.damage(who, 1e4, by); room.step(3); };
  kill(p(1).id, p(3)); for (const w of room.windows) { const s = feed(w); assert.ok(['Bob', '→', 'Dan'].every((q) => s.includes(q)), s.join()); }
  assert.notEqual(hud(host).Bob[2], hud(host).Ada ? hud(host).Ada[2] : ''); room.step(200);
  const wing = g.planes.find((q) => q.wing && q.lead === 0); kill(wing.id, p(2)); assert.ok(['Wingman (Ada)', '→', 'Cat'].every((q) => feed(guests[0]).includes(q)), feed(guests[0]).join()); room.step(200);
  p(1).inv = 0; g.killPlane(p(1), 0, true); room.step(3); assert.ok(feed(guests[1]).includes('crashed') && feed(guests[1]).includes('Bob')); room.step(400);
  g.slots[0].kills = 1; const foe = p(2); kill(p(0).id, foe); assert.ok(feed(guests[2]).includes('· match point'), feed(guests[2]).join()); assert.deepEqual(room.problems(), []);
});

for (const also of [false, true]) test(`the replay of a duel shows the shot that decided it, not ${also ? 'another kill' : 'a crash'} of the same moment`, async () => {
  const { room, g, host, guests, p } = await duel(); g.slots[0].kills = 2; const [me, bob, cat] = [p(0), p(1), p(2)]; room.step(60); bob.inv = cat.inv = 0;
  g.damage(bob, 1e4, me.id); if (also) g.damage(cat, 1e4, p(3).id); else g.killPlane(cat, 0, true);
  for (let i = 0; i < 300 && !room.windows.every((w) => w.S.film); i++) room.step();
  for (const w of room.windows) { assert.equal(w.S.film.cut.id, bob.id); assert.ok(w.S.film.text.includes('Ada') || w.S.film.text.includes('(you)'), w.S.film.text); assert.ok(w.S.film.head.endsWith(`${also ? 4 : 3} : 0 Central Powers`), w.S.film.head); }
  const f = guests[0].S.film; for (let i = 0; i < 200 && f.t < f.cut.t - 0.2; i++) room.step(); assert.deepEqual(f.labels().map((q) => q.s), ['Ada', 'you']); assert.deepEqual(room.problems(), []);
});

test('an opponent has either a name or an arrow, wherever they are on the screen', async () => {
  const { room, g, host, p } = await duel(); const R = host.DF.Render, bob = p(1); g.clouds = []; p(2).x = host.DF.wrapX(p(0).x + 5000); p(3).x = host.DF.wrapX(p(0).x + 5000); room.step(3);
  for (const [x, y] of [[300, -240], [640, -240], [1100, -30], [115, 135], [640, 80], [1200, 40], [300, 300], [-50, 300], [640, 715], [640, 900], [262, 160]]) {
    const at = R.worldToScreen(bob.x, bob.y); bob.x = host.DF.wrapX(bob.x + (x - at.x) / R.cam.zoom); bob.y += (y - at.y) / R.cam.zoom;
    const seen = Object.keys(hud(host)).filter((s) => /^Bob( \d+ m)?$/.test(s)); assert.equal(seen.length, 1, `at ${x}, ${y}: ${seen.join() || 'nothing'}`);
    if (y < 0 || y > 720 || x < 0) assert.notEqual(seen[0], 'Bob', `a name outside the screen at ${x}, ${y}`);
    const q = hud(host)[seen[0]]; assert.ok(!(q[0] < 246 && q[1] < 114), `under the panel at ${q}`);
  }
});

test('arrows from two edges of the screen do not cover each other in the corner', async () => {
  const { g, host, p } = await duel(); g.clouds = []; const R = host.DF.Render, put = (q, x, y) => { const at = R.worldToScreen(q.x, q.y); q.x = host.DF.wrapX(q.x + (x - at.x) / R.cam.zoom); q.y += (y - at.y) / R.cam.zoom; };
  // střed plochy se šipkami je (640, 407), její rohy leží ve směru 602 : 273; jeden letoun těsně nad ním, druhý těsně pod
  for (const [sx, sy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) for (const near of [0.02, 0.08]) {
    [1 + near, 1 - near, 1 - near * 3].forEach((k, i) => put(p(i + 1), 640 + sx * 1100, 407 + sy * 1100 * 273 / 602 * k));
    const at = hud(host), names = Object.keys(at).filter((s) => / \d+ m$/.test(s)); assert.equal(names.length, 3, names.join());
    names.forEach((a, i) => names.slice(0, i).forEach((b) => { const [x, y] = at[a], [u, v] = at[b]; assert.ok(Math.abs(x - u) >= (a.length + b.length) * 3 || Math.abs(y - v) >= 12, `${a} at ${x}, ${y} and ${b} at ${u}, ${v}`); }));
  }
});

test('who has softened a plane up for a teammate gets an assist', async () => {
  const cases = [[0.25, 1, 1], [0.15, 1, 0], [0.25, 9, 0]];
  for (const [part, wait, want] of cases) {
    const { room, g, host, guests, p } = await duel(), bob = p(1); bob.inv = 0; g.damage(bob, bob.maxhp * part, p(0).id); bob.inv = 99; room.step(wait * 60);
    bob.inv = 0; g.damage(bob, 1e4, p(3).id); room.step(3);
    assert.deepEqual(room.windows.map((w) => w.S.game.slots[0].assists || 0), room.windows.map(() => want), `${part} ${wait}`); assert.equal(g.slots[3].kills, 1); assert.equal(g.slots[3].assists || 0, 0);
    if (want) { g.slots[3].kills = 3; over(room); assert.ok(guests[1].sees('<td>Ada</td><td>0</td><td>1</td>'), guests[1].ui.innerHTML); }
  }
});

test('a teammate in trouble is marked, one at a time, and only for the own team', async () => {
  const { room, g, host, guests, p } = await duel(); const t = host.DF.t; host.run(1); hud(host);
  const dan = p(3); dan.inv = 0; g.damage(dan, dan.maxhp * 0.1, p(1).id); room.step(3); assert.ok(!hud(host)[t('hud.mateHit')], 'one hit is no emergency');
  g.damage(dan, dan.maxhp * 0.2, p(1).id); dan.inv = 99; room.step(3); assert.ok(hud(host)[t('hud.mateHit')]); assert.ok(!hud(guests[0])[t('hud.mateHit')]); room.step(260); assert.ok(!hud(host)[t('hud.mateHit')], 'the alarm does not end');
});

test('guests say that they want another round and the host sees it', async () => {
  const { room, g, host, guests } = await duel(); g.slots[0].kills = 3; over(room); const votes = () => host.ui.querySelector('.votes').innerHTML;
  assert.equal(votes(), ''); guests[0].click('[data-act="again"]'); guests[2].click('[data-act="again"]'); room.step(2); assert.equal(votes(), 'Bob, Dan want another round');
  guests[2].click('[data-act="again"]'); room.step(2); assert.equal(votes(), 'Bob wants another round');
  guests[0].DF.Net.relay({ k: 'again', m: 999, on: false }); room.step(2); assert.equal(votes(), 'Bob wants another round', 'a vote from another match');
  guests[0].DF.Net.close(); room.windows = room.windows.filter((w) => w !== guests[0]); room.step(2); assert.equal(votes(), '');
  host.click('[data-act="retry"]'); room.step(3); assert.ok(host.S.crew.guests.every((q) => !q.again)); assert.deepEqual(room.problems(), []);
});

test('mission select of the host follows how many players will fly', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room, planes = (n) => host.DF.t('diff.desc.normal', { n: host.DF.DIFF.normal.lives + host.DF.coopLives(n) }); await room.join('Bob');
  host.click('[data-act="levels"]'); assert.ok(host.sees(planes(2))); await room.join('Cat'); assert.ok(host.sees(planes(3)) && host.ui.querySelector('.lv')); assert.deepEqual(room.problems(), []);
});
