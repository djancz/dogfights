/* Online pro tři a čtyři hráče: spolu proti botům i tým proti týmu, odchody a příchody za hry */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openRoom } = require('./room');
const { openGame } = require('./browser');

const calm = (g) => { g.waves = []; for (const p of g.planes) { p.inv = 99; p.y = -1000 - p.id * 40; } };
const over = (room, windows = room.windows) => { for (let i = 0; i < 900 && !windows.every((w) => w.S.state === 'over'); i++) room.step(); assert.deepEqual(windows.map((w) => w.S.state), windows.map(() => 'over')); };

test('four players fly a mission together: everyone steers their own plane and keeps the result', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room;
  const guests = [await room.join('Bob'), await room.join(''), await room.join('Dan')];
  assert.ok(host.sees('Bob') && host.sees('Dan') && host.sees('Player 3'), 'the host does not see who is in the room');
  assert.ok(guests[0].sees('Ada') && guests[0].sees('Dan') && guests[2].sees('Dan (you)'), guests[2].ui.innerHTML);
  host.click('[data-act="onlineStart"]'); room.step(6);
  const g = host.S.game; assert.equal(g.slots.length, 4); assert.equal(new Set(g.slots.map((s) => s.side)).size, 1);
  assert.equal(g.slots[0].lives, host.DF.DIFF.normal.lives + host.DF.coopLives(4));
  guests.forEach((w, i) => { assert.equal(w.S.viewSlots[0], i + 1); assert.equal(w.S.game.slots.length, 4); assert.equal(w.S.game.cfg.players[1].name, 'Bob'); });
  calm(g); room.step(30); guests[1].input = { fire: true }; room.step(20);
  assert.deepEqual(g.slots.map((s) => s.shots > 0), [false, false, true, false]);
  guests[1].input = {}; for (const p of g.planes) if (p.slot < 0) { p.inv = 0; g.damage(p, 1e4, g.humanPlane(3).id); }
  over(room); assert.ok(g.over.win && g.slots[3].kills > 0);
  for (const w of room.windows) { assert.equal(w.S.game.over.win, true); assert.equal(JSON.parse(w.store.df_log).flights, 1); assert.ok(w.sees('Bob') && w.sees('Player 3'), w.ui.innerHTML); }
  assert.deepEqual(room.problems(), []);
});

test('two teams of two: kills count for the whole team and both sides see who has won', async () => {
  const room = await openRoom({ coop: false }), { host } = room, { PLANES } = host.DF;
  const guests = [await room.join('Bob'), await room.join('Cat'), await room.join('Dan')];
  const side = (w) => PLANES[w.S.guestType || w.S.types[0]].side;
  assert.deepEqual([side(host), ...guests.map(side)], [0, 1, 1, 0]);
  host.click('[data-act="onlineStart"]'); room.step(6); const g = host.S.game; calm(g); room.step(10);
  const kill = (by, whom) => { const p = g.humanPlane(whom); p.inv = 0; g.damage(p, 1e4, g.humanPlane(by).id); };
  kill(0, 1); kill(3, 2); room.step(3); assert.ok(!g.over); assert.deepEqual([g.teamKills(0), g.teamKills(1)], [2, 0]);
  room.step(400); for (const p of g.planes) p.inv = 99; assert.equal(g.humanPlane(1).st, 'fly'); kill(3, 1); room.step(3);
  assert.ok(g.over && g.teamOf(g.over.winner) === 0); over(room);
  assert.ok(host.sees(host.DF.t('over.teamWin')) && guests[2].sees(host.DF.t('over.teamWin')), 'the winners');
  assert.ok(guests[0].sees(host.DF.t('over.teamLose')) && guests[1].sees(host.DF.t('over.teamLose')), 'the losers'); assert.ok(guests[0].sees('<td>Dan</td><td>2</td>'));
  assert.deepEqual(room.problems(), []);
});

test('the smaller team gets a wingman, the host can move players between the teams and remove them', async () => {
  const room = await openRoom({ coop: false }), { host } = room, bob = await room.join('Bob'), cat = await room.join('Cat');
  assert.ok(host.sees(host.DF.t('on.uneven')));
  host.click('[data-act="swapTeam"][data-i="1"]'); room.step(2); bob.click('[data-act="plane"]'); room.step(2); assert.equal(host.S.crew.guests[0].side, 0);
  host.click('[data-act="swapTeam"][data-i="1"]'); room.step(2); bob.click('[data-act="plane"]'); room.step(2);
  host.click('[data-act="swapTeam"][data-i="2"]'); room.step(2); host.click('[data-act="swapTeam"][data-i="2"]'); room.step(2); assert.ok(cat.ui.querySelector('[data-act="plane"]'), 'the moved player picks a plane of the other side');
  cat.click('[data-act="plane"]'); room.step(2);
  host.click('[data-act="onlineStart"]'); room.step(6); const g = host.S.game;
  assert.deepEqual(g.slots.map((s, i) => [s.side, g.duelWings(i)]), [[0, 1], [1, 0], [1, 0]]);
  assert.equal(g.planes.filter((p) => p.wing && p.side === 0).length, 1); assert.equal(g.planes.length, 4);
  calm(g); g.slots[1].kills = 3; over(room); assert.ok(bob.sees(host.DF.t('over.teamWin')));
  // Bob odejde: zbyl jediný soupeř, dál se hraje ve dvou
  bob.click('[data-act="quit"]'); room.step(3); assert.equal(host.S.state, 'over'); host.click('[data-act="retry"]'); room.step(4);
  assert.equal(host.S.game.slots.length, 2); assert.equal(cat.S.viewSlots[0], 1); assert.equal(host.S.game.duelWings(0), 0);
  calm(host.S.game); host.S.game.slots[0].kills = 3; over(room, [host, cat]);
  const dan = await room.join('Dan', false); room.step(2); assert.equal(host.S.crew.guests.length, 2);
  host.click('[data-act="quit"]'); room.step(3); assert.ok(cat.sees(cat.DF.t('on.hostLeft')) || cat.S.state === 'over'); assert.ok(dan.sees(dan.DF.t('on.hostLeft')));
  assert.deepEqual(room.problems(), []);
});

test('the result is shown even when a whole team has left during the duel', async () => {
  const room = await openRoom({ coop: false }), { host } = room, foes = [await room.join('Bob'), await room.join('Cat')], dan = await room.join('Dan');
  host.click('[data-act="onlineStart"]'); room.step(20); for (const w of foes) w.DF.Net.close(); room.windows = [host, dan]; room.step(10);
  assert.equal(host.S.state, 'play'); host.S.game.slots[0].kills = 3; over(room); assert.ok(host.sees(host.DF.t('over.teamWin')));
  host.click('[data-act="retry"]'); room.step(3); // na druhé straně nikdo není: Dan si vybere letoun za ni
  assert.equal(host.S.state, 'menu'); assert.ok(dan.ui.querySelector('[data-act="plane"]')); dan.click('[data-act="plane"]'); room.step(2); assert.equal(host.S.crew.guests[0].side, 1);
  host.click('[data-act="onlineStart"]'); room.step(4); assert.equal(dan.S.state, 'play'); assert.deepEqual(room.problems(), []);
});

test('when a player leaves during the game, the autopilot takes the plane and the others play on', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room, bob = await room.join('Bob'), cat = await room.join('Cat');
  host.click('[data-act="onlineStart"]'); room.step(30); const g = host.S.game; calm(g); room.step(5);
  bob.key('Escape'); room.step(2); bob.click('[data-act="quit"]'); room.step(3);
  assert.equal(host.S.state, 'play'); assert.equal(cat.S.state, 'play');
  const p = g.humanPlane(1); p.inv = 0; p.y = -300; p.a = Math.PI / 2 - 0.4; room.step(240);
  assert.equal(p.st, 'fly', 'nobody flies the plane'); assert.deepEqual([...room.problems()], []);
  assert.equal(host.S.stalled, '');
  cat.click = cat.click.bind(cat); cat.key('Escape'); room.step(2); cat.click('[data-act="quit"]'); room.step(3);
  assert.ok(host.sees(host.DF.t('on.peerLeft')), host.ui.innerHTML); // sám už online hrát nejde
});

test('who comes during the game waits and flies in the next one', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room, bob = await room.join('Bob');
  host.click('[data-act="onlineStart"]'); room.step(20);
  const cat = await room.join('Cat'); assert.equal(host.S.state, 'play'); room.step(5);
  assert.ok(cat.sees(cat.DF.t('on.busy')) && cat.S.state === 'menu', cat.ui.innerHTML); assert.equal(cat.S.game, null);
  const g = host.S.game; g.waves = []; for (const p of g.planes) if (p.slot < 0) { p.inv = 0; g.damage(p, 1e4, g.humanPlane(1).id); }
  over(room, [host, bob]); assert.ok(cat.sees(cat.DF.t('on.waitHost')));
  host.click('[data-act="next"]'); room.step(3); assert.ok(cat.sees(cat.DF.levelName(2)), 'the briefing of the next mission'); assert.ok(host.ui.querySelector('.brief'));
  host.click('[data-act="launch"]'); room.step(6);
  assert.deepEqual([host, bob, cat].map((w) => [w.S.state, w.S.game.slots.length, w.S.viewSlots[0]]), [['play', 3, 0], ['play', 3, 1], ['play', 3, 2]]);
  // výpadek jednoho z nich: jeho letoun zatím drží autopilot a ostatní vědí, komu vypadlo spojení
  calm(host.S.game); const relay = cat.DF.Net.relay; cat.DF.Net.relay = () => {}; room.step(90); assert.ok(host.S.stalled.includes('Cat'), host.S.stalled); cat.DF.Net.relay = relay; room.step(5); assert.equal(host.S.stalled, '');
  assert.deepEqual(room.problems(), []);
});

test('the link of a room opens the page with its code filled in', async () => {
  const w = openGame({ search: '?room=ab-cd9' }), code = () => w.ui.nodes.find((n) => n.id === 'code');
  assert.equal(code().value, 'ABCD'); const joined = [];
  w.DF.Net = { connect: async () => {}, connected: () => true, on: (k, fn) => { w['on_' + k] = fn; }, send: (m) => joined.push(m), relay() {}, close() {} };
  w.ui.querySelector('[data-act="join"]').click(); await new Promise((r) => setImmediate(r)); assert.deepEqual({ ...joined[0] }, { t: 'join', code: 'ABCD' });
  w.on_error({ code: 'full' }); assert.ok(w.ui.innerHTML.includes(w.DF.t('net.err.full')) && code().value === 'ABCD', 'the code has to be typed again');
  assert.ok(!openGame({ search: '?room=x' }).ui.nodes.some((n) => n.id === 'code'));
  // odkaz do schránky: bez zabezpečené stránky přes pomocné pole, a když nejde ani to, ukáže se
  const room = await openRoom({ coop: true }), { host } = room; assert.ok(host.sees(host.DF.t('on.localOnly')) && !host.ui.querySelector('[data-act="copyLink"]'));
  const far = await openRoom({ coop: true, address: 'games.example:8080' }); let shown = ''; far.host.window.prompt = (q, link) => { shown = link; };
  far.host.click('[data-act="copyLink"]'); assert.equal(shown, 'http://games.example:8080/?room=ABCD');
  assert.deepEqual([...w.problems, ...far.problems()], []);
});

test('an older page can still play for two, but not in a bigger game', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room, bob = await room.join('Bob', false), relay = bob.DF.Net.relay;
  bob.DF.Net.relay = (m) => relay(m.k === 'ready' ? { k: 'ready', type: m.type, paint: m.paint, gen: 2 } : m); // tak odpovídá stránka z minulé verze
  bob.click('[data-act="plane"]'); room.step(2); assert.ok(!host.ui.querySelector('[data-act="onlineStart"]').disabled);
  await room.join('Cat'); assert.ok(host.ui.querySelector('[data-act="onlineStart"]').disabled); assert.ok(host.sees(host.DF.t('on.oldPageMany', { who: 'Player 2' })), host.ui.innerHTML);
  host.click('[data-act="kick"][data-i="1"]'); room.step(3); assert.ok(bob.sees(bob.DF.t('on.kicked'))); assert.ok(!host.ui.querySelector('[data-act="onlineStart"]').disabled);
  host.click('[data-act="onlineStart"]'); room.step(5); assert.equal(host.S.game.slots.length, 2); assert.deepEqual(room.problems(), []);
});

test('a removed player does not fly in a game started right after that', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room; await room.join('Bob'); await room.join('Cat');
  host.click('[data-act="kick"][data-i="1"]'); host.click('[data-act="onlineStart"]'); room.step(5); assert.deepEqual(host.S.game.cfg.players.map((p) => p.name), ['Ada', 'Cat']); assert.equal(host.S.state, 'play');
});

test('an older page that cannot join a team is reported to the host', async () => {
  const room = await openRoom({ coop: false }), { host } = room; await room.join('Bob'); await room.join('Cat'); const old = await room.join('', false), relay = old.DF.Net.relay;
  old.DF.Net.relay = (m) => relay(m.k === 'ready' ? { k: 'ready', type: 'dri', paint: m.paint, gen: 2 } : m); // letadla druhé strany, ať hostitel říká cokoli
  old.click('[data-act="plane"]'); room.step(2); assert.ok(host.sees(host.DF.t('on.oldPageMany', { who: 'Player 4' })) && host.ui.querySelector('[data-act="onlineStart"]').disabled);
  host.click('[data-act="kick"][data-i="3"]'); room.step(2); assert.ok(!host.ui.querySelector('[data-act="onlineStart"]').disabled); assert.deepEqual(room.problems(), []);
});

test('a teammate can choose a plane before the opponents do', async () => {
  const room = await openRoom({ coop: false }), { host } = room, foes = [await room.join('Bob', false), await room.join('Cat', false)], dan = await room.join('Dan', false);
  dan.click('[data-act="plane"]'); room.step(3); assert.ok(host.sees(host.DF.t('on.waitFoe'))); foes[0].click('[data-act="plane"]'); room.step(2);
  host.click('[data-act="onlineStart"]'); room.step(3); assert.equal(host.S.game.slots.length, 3); assert.equal(foes[1].S.state, 'menu'); assert.deepEqual(room.problems(), []);
});

test('the briefing of the host follows how many players will fly', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room, text = (n) => host.DF.t('brief.coop', { n }); await room.join('Bob');
  host.click('[data-act="levels"]'); host.click('[data-level="2"]'); assert.ok(host.sees(text(2))); const cat = await room.join('Cat'); assert.ok(host.sees(text(3)) && host.sees(host.DF.levelName(2)));
  cat.DF.Net.close(); room.windows = room.windows.filter((w) => w !== cat); room.step(2); assert.ok(host.sees(text(2)) && !host.sees(text(3))); assert.deepEqual(room.problems(), []);
});

test('the list of teammates does not cover the warnings about a stall and a missile', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room; for (const n of ['Bob', 'Cat', 'Dan']) await room.join(n);
  host.click('[data-act="onlineStart"]'); room.step(5); const g = host.S.game, me = g.humanPlane(0), at = {}, { DF } = host;
  const ctx = new Proxy({}, { get: (o, k) => (k === 'measureText' ? (q) => ({ width: q.length * 7 }) : k === 'fillText' ? (q, x, y) => { at[q] = y; } : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  me.stalled = me.warn = true; for (let i = 0; i < 40 && !at[DF.t('hud.missile')]; i++) { DF.Render.updateFx(g, 0.05); DF.Hud.draw(ctx, g, { local: false, viewSlots: [0] }); }
  assert.ok(at.Dan > at.Cat && at[DF.t('hud.stall')] - at.Dan >= 20 && at[DF.t('hud.missile')] > at[DF.t('hud.stall')], JSON.stringify(at));
});

test('a duel to twenty kills is not started with a page that would refuse it', async () => {
  const room = await openRoom({ coop: false, target: 20 }), { host } = room, bob = await room.join('Bob', false), relay = bob.DF.Net.relay, start = () => host.ui.querySelector('[data-act="onlineStart"]');
  bob.DF.Net.relay = (m) => relay(m.k === 'ready' ? { k: 'ready', type: m.type, paint: m.paint, gen: 2 } : m); bob.click('[data-act="plane"]'); room.step(2); assert.ok(start().disabled);
  bob.DF.Net.relay = relay; relay({ k: 'ready', type: bob.S.guestType, paint: 'std', gen: 2, net: 2 }); room.step(2); assert.ok(!start().disabled);
  host.click('[data-act="onlineStart"]'); room.step(4); assert.equal(bob.S.game.cfg.target, 20); assert.equal(bob.S.state, 'play'); assert.deepEqual(room.problems(), []);
});

test('when the host switches to another tab, the others play on and the host comes back to the same game', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room, bob = await room.join('Bob'), cat = await room.join('Cat'), others = [bob, cat];
  host.click('[data-act="onlineStart"]'); room.step(20); const g = host.S.game, me = g.humanPlane(0); calm(g); me.y = -260; me.a = 0.5; const t = bob.S.game.t; assert.equal(host.ticks(1), 0, 'the timer runs although the tab is visible');
  host.hide(true); room.windows = others; bob.input = { fire: true };
  for (let i = 0; i < 240; i++) { for (const m of host.inbox.splice(0)) { const q = JSON.parse(m); host.on[q.t](q); } if (i % 2) host.ticks(1); room.step(); }
  assert.ok(bob.S.game.t > t + 3.5, `the game of the others moved by ${bob.S.game.t - t}`); assert.ok(g.slots[1].shots > 0); assert.equal(me.st, 'fly', 'nobody flies the plane of the host'); assert.equal(bob.S.stalled, '');
  g.over = { win: true, t: g.t, bonus: 0, lost: [] }; for (let i = 0; i < 700 && !others.every((w) => w.S.state === 'over'); i++) { if (i % 2) host.ticks(1); room.step(); }
  assert.deepEqual(others.map((w) => w.S.state), ['over', 'over']); assert.equal(host.store.df_prog_1, '3', 'progress'); assert.ok(host.S.state === 'play');
  host.hide(false); assert.equal(host.ticks(1), 0); room.windows = [host, ...others]; over(room); assert.deepEqual(room.problems(), []);
});

test('names and lists from other players cannot bring anything harmful into the page', async () => {
  const room = await openRoom({ coop: true, level: 1 }), { host } = room, bob = await room.join('Bob'), { Crew } = host.DF;
  assert.equal(Crew.cleanName('<img src=x onerror=alert(1)>'), 'img srcx one'.slice(0, 12).trim()); assert.equal(Crew.cleanName('  Žofie   Č. '), 'Žofie Č.'); assert.equal(Crew.cleanName({}), '');
  bob.DF.Net.relay({ k: 'ready', type: 'camel', paint: '"><b>', name: '"><script>x', gen: 2, net: 2 }); room.step(3);
  assert.ok(host.sees('<b>scriptx</b><canvas data-plane="camel" data-paint="std">'), host.ui.innerHTML);
  for (const seats of [null, [], {}, [1, 2], [{}, null], Array(9).fill({ type: 'camel' })]) { bob.on.relay({ d: { k: 'room', seats, you: 1 } }); assert.equal(bob.S.seats, null); }
  bob.on.relay({ d: { k: 'room', seats: [{ name: '<i>', type: '__proto__', side: 'x', paint: {} }, { name: 'Bob', type: 'camel' }], you: 77 } }); assert.ok(!bob.sees('<i>') && bob.S.you === 1 && bob.S.seats[0].type === null);
  assert.deepEqual(room.problems(), []);
});
