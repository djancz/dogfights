/* Online hra dvou celých oken propojených falešnou sítí: společný výsledek, uložený postup, odveta a krátké stisky */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./browser');

// dvě okna v jedné místnosti; step posune obě o snímek, zprávy dorazí v dalším snímku
async function room({ coop, level = 0, hz = 60 }) {
  const windows = ['host', 'guest'].map((role, i) => {
    const w = openGame({ store: { df_prog_1: '3' }, seed: 5 + i }), on = {};
    Object.assign(w, { role, on, inbox: [], input: {} });
    w.DF.Net = { connect: async () => {}, connected: () => !w.gone, close: () => { w.gone = true; }, on: (k, fn) => { on[k] = fn; }, send: () => {}, relay: (m) => { if (!w.gone && !w.other.gone) w.other.inbox.push(JSON.stringify(m)); } };
    w.DF.Input.read = () => [Object.assign({ rot: true, turn: 0, pitch: 0, thr: 0, fire: false, bomb: false, ab: false, ace: 0 }, w.input)];
    w.click = (sel) => { const b = w.ui.querySelector(sel); assert.ok(b, `${role}: ${sel} is missing in ${w.ui.innerHTML.replace(/<[^>]*>/g, ' ').slice(0, 200)}`); b.click(); };
    return w;
  });
  const [host, guest] = windows; host.other = guest; guest.other = host;
  const step = (n = 1) => { for (let i = 0; i < n; i++) for (const w of windows) { for (const m of w.inbox.splice(0)) w.on.relay({ d: JSON.parse(m) }); if (!w.gone || w.role === 'guest') w.run(1, 1000 / hz); } };
  const tick = () => new Promise((r) => setImmediate(r));
  host.click('[data-mode="online"]'); host.click('[data-act="onlineHost"]'); host.click(`[data-act="setCoop"][data-c="${coop ? 1 : 0}"]`); host.click('[data-era="1"]'); host.click('[data-act="plane"]');
  if (coop) { host.click(`[data-level="${level}"]`); host.click('[data-act="launch"]'); } else host.click('[data-n="3"]');
  await tick(); host.on.created({ code: 'ABCD' });
  guest.click('[data-mode="online"]'); guest.click('[data-act="onlineJoinForm"]'); guest.ui.nodes.find((n) => n.id === 'code').value = 'ABCD'; guest.click('[data-act="join"]');
  await tick(); guest.on.joined(); host.on.peer({ joined: true }); step(2);
  guest.click('[data-act="plane"]'); step(2); host.click('[data-act="onlineStart"]'); step(6);
  assert.equal(guest.S.state, 'play');
  return { host, guest, step };
}
const calm = (g) => { g.waves = []; for (const p of g.planes) { p.inv = 99; p.y = -1300; p.a = p.slot === 1 && g.mode === 'versus' ? Math.PI : 0; } };
const win = (g) => { g.waves = []; for (const p of g.planes) if (p.slot < 0) { p.inv = 0; g.damage(p, 1e4, g.humanPlane(1).id); } };

test('both players see the result of a mission at the same time and keep it', async () => {
  const { host, guest, step } = await room({ coop: true, level: 3 });
  step(60); guest.key('Escape'); step(2); // host má otevřenou pauzu, hostitel hraje
  const g = host.S.game; for (const b of g.bases) if (!b.home) b.dead = true;
  win(g); step(3);
  assert.equal(guest.store.df_prog_1, '4', 'the guest did not save the mission at once');
  let shown = {};
  for (let i = 0; i < 600 && !(shown.host && shown.guest); i++) { step(); for (const w of [host, guest]) if (w.S.state === 'over' && !shown[w.role]) shown[w.role] = i + 1; }
  assert.ok(shown.host > 60 && Math.abs(shown.host - shown.guest) <= 3, JSON.stringify(shown));
  assert.deepEqual([...host.problems, ...guest.problems], []);
});

test('the guest keeps a won mission even when the host leaves at that moment', async () => {
  const { host, guest, step } = await room({ coop: true, level: 0 });
  step(30); win(host.S.game); host.run(1); host.gone = true;
  step(1); guest.on.peer({ closed: true }); step(3);
  assert.equal(guest.S.state, 'over');
  assert.equal(guest.store.df_best_1_0, undefined); // ve dvou se rekord nepíše
  assert.ok(JSON.parse(guest.store.df_log).flights === 1);
});

test('a late message from the last match does not fire in the rematch and the guest can play on', async () => {
  const { host, guest, step } = await room({ coop: false });
  calm(host.S.game); step(30); guest.input = { fire: true, bomb: true }; step(4);
  const late = { k: 'in', m: guest.S.game.cfg.match, i: { rot: true, fire: true, bomb: true } };
  host.S.game.slots[0].kills = 3; for (let i = 0; i < 400 && host.S.state !== 'over'; i++) step();
  host.click('[data-act="retry"]'); guest.input = {}; host.inbox.length = 0;
  calm(host.S.game); host.on.relay({ d: late }); step(6);
  const p = host.S.game.humanPlane(1);
  assert.equal(host.S.game.slots[1].shots, 0);
  assert.equal(p.bombs, host.DF.PLANES[p.type].bombs);
  assert.equal(guest.S.state, 'play');
  guest.input = { fire: true, bomb: true }; step(8);
  assert.ok(host.S.game.slots[1].shots > 0 && p.bombs < host.DF.PLANES[p.type].bombs, 'the guest has no control in the rematch');
});

test('steering reaches the host quickly even after rapid firing, within the limit of the server', async () => {
  const { host, guest, step } = await room({ coop: false, hz: 120 });
  calm(host.S.game); step(20);
  let sent = 0; const relay = guest.DF.Net.relay; guest.DF.Net.relay = (m) => { if (m.k === 'in') sent++; relay(m); };
  for (let i = 0; i < 120; i++) { guest.input = { fire: i % 2 === 0 }; step(); }
  assert.ok(sent < 100, `${sent} messages in a second`);
  guest.input = { turn: 1 }; step(7); // 58 ms
  assert.equal(host.S.crew.at(1).input.turn, 1);
});

test('a player with an older version of the page can still play', async () => {
  const { host, guest, step } = await room({ coop: false }), old = guest.DF.Net.relay;
  guest.DF.Net.relay = (m) => { const q = Object.assign({}, m); delete q.m; old(q); };
  calm(host.S.game); step(10); guest.input = { fire: true, turn: 1 }; step(20);
  assert.ok(host.S.game.slots[1].shots > 0 && host.S.crew.at(1).input.turn === 1);
});

test('the battle for the front works for two online and both see the same result', async () => {
  const { host, guest, step } = await room({ coop: true, level: 0 }), S = host.S;
  Object.assign(S, { front: true, state: 'menu', game: null }); host.on.relay({ d: { k: 'ready', type: 'camel', paint: 'std', gen: host.DF.GEN } });
  host.click('[data-act="onlineStart"]'); step(60);
  const g = host.S.game, q = guest.S.game;
  assert.ok(g.cfg.front && q.cfg.front && q.line && q.troops(0).length === g.troops(0).length && q.troops(1).length > 0);
  g.line.x = 8700; step(5); // u nepřátelského velitelství
  assert.ok(g.over && g.over.win && q.over && q.over.front === g.over.front, JSON.stringify([g.over, q.over]));
  for (let i = 0; i < 400 && guest.S.state !== 'over'; i++) step();
  assert.equal(guest.S.state, 'over'); assert.ok(guest.ui.innerHTML.includes(guest.DF.t('fr.total')));
  assert.deepEqual(guest.DF.Progress.front(1, 'normal', 2).share, g.over.front);
  assert.deepEqual([...host.problems, ...guest.problems], []);
});

test('missions and orders that an older page does not know cannot be started with it', async () => {
  const { host, guest, step } = await room({ coop: true, level: 0 }), S = host.S;
  const pick = (gen) => { S.state = 'menu'; S.game = null; host.on.relay({ d: { k: 'ready', type: 'camel', paint: 'std', gen } }); const b = host.ui.querySelector('[data-act="onlineStart"]'); return !b.disabled; };
  for (const [level, orders, surv, old] of [[3, 0, false, true], [11, 0, false, true], [12, 0, false, false], [0, 77, false, false], [15, 0, true, true]]) {
    Object.assign(S, { level, orders, surv, front: false });
    assert.equal(pick(undefined), old, `level ${level}, orders ${orders}: with an older page`);
    assert.equal(pick(host.DF.GEN), true);
  }
  Object.assign(S, { level: 0, orders: 0, surv: false, front: true }); assert.equal(pick(undefined), false, 'the front with an older page'); assert.equal(pick(host.DF.GEN), true);
  Object.assign(S, { level: 12, orders: 0, surv: false, front: false });
  assert.equal(pick(host.DF.GEN), true); host.click('[data-act="onlineStart"]'); step(20);
  assert.equal(guest.S.game.targets.filter((t) => guest.S.game.isVehicle(t)).length, 7);
  assert.deepEqual([...host.problems, ...guest.problems], []);
});

test('the briefing of mission 6 follows the rules of the host, also of one with an older page', async () => {
  const { guest } = await room({ coop: true, level: 0 }), { DF, S } = guest, brief = (gen) => { S.state = 'menu'; S.game = null; guest.on.relay({ d: { k: 'cfg', era: 1, hostType: 'camel', target: 5, wings: 0, coop: true, diff: 'normal', survival: false, front: false, orders: 0, level: 5, gen } }); guest.click('[data-act="plane"]'); return guest.ui.innerHTML; };
  assert.ok(brief(DF.GEN).includes(DF.levelBrief(5, 1)));
  const old = brief(undefined); assert.ok(old.includes(DF.levelBrief(5, 1, 1)) && !old.includes(DF.levelBrief(5, 1)));
  assert.notEqual(DF.levelBrief(5, 1, 1), DF.levelBrief(5, 1)); assert.equal(DF.levelBrief(4, 1, 1), DF.levelBrief(4, 1));
});

test('a press of the bomb button drops the same number of bombs for the host and the guest', async () => {
  for (const hz of [60, 120, 144]) for (const [ms, bombs] of [[1000 / hz, 1], [400, 1], [500, 2]]) {
    const { host, guest, step } = await room({ coop: false, hz }), g = host.S.game;
    calm(g); step(20); calm(g);
    const before = g.humanPlane(1).bombs;
    guest.input = { bomb: true }; step(Math.round(ms / 1000 * hz)); guest.input = {}; step(Math.round(hz * 0.6));
    assert.equal(before - g.humanPlane(1).bombs, bombs, `${hz} Hz, ${ms.toFixed(0)} ms`);
  }
});

// kolik hor a mraků se maluje: krajina se má připravit dřív, než hra začne
function countPaint(w) {
  const P = w.DF.Paint, n = { ranges: 0, clouds: 0 }, { makeRange, makeCloud } = P;
  P.makeRange = (...a) => { n.ranges++; return makeRange(...a); }; P.makeCloud = (...a) => { n.clouds++; return makeCloud(...a); };
  return n;
}
const finish = ({ host, guest, step }) => {
  const g = host.S.game; if (g.mode === 'versus') g.slots[0].kills = 3; else { g.over = { win: false, wave: 1, front: 30 }; g.overT = 0; }
  for (let i = 0; i < 900 && !(host.S.state === 'over' && guest.S.state === 'over'); i++) step();
  assert.equal(host.S.state + guest.S.state, 'overover');
};
const sameScene = ({ host, guest, step }, start, what) => {
  const n = [host, guest].map(countPaint); host.click(`[data-act="${start}"]`); step(3);
  assert.equal(guest.S.state, 'play', what);
  assert.deepEqual([guest.S.game.themeName, guest.DF.terrainSeed, guest.DF.land], [host.S.game.themeName, host.DF.terrainSeed, host.DF.land], what);
  assert.deepEqual(n, [{ ranges: 0, clouds: 0 }, { ranges: 0, clouds: 0 }], `${what}: painted after the start`);
};

test('the landscape of a rematch is painted under the result, the picture on the screen stays', async () => {
  const pair = await room({ coop: false }), { host, guest, step } = pair;
  finish(pair); const land = guest.DF.terrainSeed, n = countPaint(guest); step(60);
  assert.ok(n.ranges > 0, 'nothing was prepared'); assert.equal(guest.DF.terrainSeed, land, 'the landscape on the screen has changed');
  assert.ok(!guest.ui.querySelector('.nextup'), 'a duel has nothing to announce');
  sameScene(pair, 'retry', 'rematch');
  assert.deepEqual([...host.problems, ...guest.problems], []);
});

test('the guest reads the briefing of the next mission and has its landscape ready', async () => {
  const pair = await room({ coop: true, level: 0 }), { host, guest, step } = pair;
  for (const [sel, name] of [['[data-level="2"]', (DF) => DF.levelName(2)], ['[data-act="orders"]', (DF, S) => DF.ordersName(S.orders)], ['[data-act="front"]', (DF) => DF.t('fr.name')]]) {
    finish(pair); assert.ok(!/nextBrief/.test(guest.ui.querySelector('.nextup').innerHTML), 'announced too early');
    host.click('[data-act="levels"]'); step(2); host.click(sel); step(60);
    const want = name(host.DF, host.S), box = guest.ui.querySelector('.nextup'); assert.ok(box.innerHTML.includes(want), `${want}: the guest does not see it`); assert.equal(guest.S.state, 'over');
    box.querySelector('[data-act="nextBrief"]').click(); assert.ok(guest.ui.innerHTML.includes('brief-name') && guest.ui.innerHTML.includes(want)); assert.equal(guest.S.state, 'menu'); step(60);
    sameScene(pair, 'launch', want);
  }
  // Přežití nemá briefing: hostitel se vrátí do místnosti a odtud hru spustí
  finish(pair); host.click('[data-act="levels"]'); host.click('[data-act="survival"]'); step(60); assert.ok(guest.ui.querySelector('.nextup').innerHTML.includes(guest.DF.t('sv.name')));
  sameScene(pair, 'onlineStart', 'Survival');
  // hostitel si to rozmyslí, když už host briefing čte
  finish(pair); host.click('[data-act="levels"]'); host.click('[data-level="1"]'); step(2); guest.ui.querySelector('.nextup').querySelector('[data-act="nextBrief"]').click();
  host.click('[data-act="levels"]'); host.click('[data-level="3"]'); step(2); assert.ok(guest.ui.innerHTML.includes(guest.DF.levelName(3)));
  // jen jiná obtížnost a start z místnosti
  host.click('[data-act="levels"]'); host.click('[data-d="hard"]'); host.click('[data-act="back"]'); step(2); assert.ok(guest.ui.innerHTML.includes(guest.DF.t('diff.hard')), 'the guest reads another difficulty than the one they will fly');
  host.click('[data-act="onlineStart"]'); step(3); assert.deepEqual([guest.S.game.cfg.level, guest.S.game.cfg.diff], [3, 'hard']);
  assert.deepEqual([...host.problems, ...guest.problems], []);
});
