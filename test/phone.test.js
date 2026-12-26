/* Telefon: automatická střelba, tlačítko Zpět a instalace na plochu */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { openGame } = require('./browser');
const { ROOT } = require('./helpers');

// hra ovládaná dotykem; place = kde vůči hráči letí jediný nepřítel
function phone(search, { auto = true, era = 2 } = {}) {
  const game = openGame({ search: `?auto=${search}&era=${era}`, width: 844, height: 390, store: { df_autofire: auto ? '1' : '0' } }), { DF, S } = game;
  Object.defineProperty(DF.Touch, 'on', { get: () => true }); DF.Touch.show = DF.Touch.badges = () => {};
  DF.Input.read = () => [{ rot: true, aim: 0, power: 0.6, thr: 0 }];
  return { game, DF, S };
}
function fired(at, opts) {
  const { game, S } = phone('bots&level=1', opts), g = S.game, me = g.humanPlane(0), foe = g.planes.find((p) => p.side !== me.side);
  g.planes = [me, foe]; g.waves = []; g.clouds = []; g.stepClouds = () => {};
  const step = g.stepPlane; g.stepPlane = function (p, inp, dt) { step.call(this, p, inp, dt); if (p === me) Object.assign(p, { x: 4000, y: -1000, a: 0, inv: 9 }); else Object.assign(p, { x: 4000 + at[0], y: -1000 + at[1], a: 0, vx: p.vx, vy: 0, hp: p.maxhp, inv: 0 }); };
  if (opts && opts.cloud) g.clouds = [{ x: 4000 + at[0], y: -1000, rx: 200, ry: 90 }];
  game.run(40);
  return g.slots[0].shots;
}

test('guns fire by themselves only at a visible enemy in the sights and within range', () => {
  for (const era of [1, 2, 3]) {
    assert.ok(fired([280, 0], { era }) > 3, `era ${era}: does not fire`);
    assert.equal(fired([280, 160], { era }), 0, `era ${era}: fires beside the target`);
    assert.equal(fired([-280, 0], { era }), 0, `era ${era}: fires away from the target`);
    assert.equal(fired([1500, 0], { era }), 0, `era ${era}: fires out of range`);
    assert.equal(fired([280, 0], { era, auto: false }), 0, `era ${era}: fires although it is switched off`);
  }
  // pod hranicí rozptylu zbraní by střely jen ubývaly, žádná by nedoletěla
  for (const [era, at] of [[1, [300, 30]], [2, [450, 35]], [3, [300, 30]], [3, [640, 41]]]) assert.equal(fired(at, { era }), 0, `era ${era}: fires at ${at}, where no shot can hit`);
  assert.equal(fired([330, 0], { cloud: true }), 0, 'gives away an enemy hidden in a cloud');
});

test('automatic fire is switched in the controls and remembered', () => {
  const { game, DF } = phone('orders');
  game.key('Escape'); game.run(2);
  const b = () => game.ui.querySelector('[data-act="setAuto"]');
  assert.ok(b() && DF.Touch.auto); b().click();
  assert.equal(DF.Touch.auto, false); assert.equal(game.store.df_autofire, '0'); assert.ok(b(), 'the pause menu is gone');
});

test('the Back button pauses the flight and walks back through the menus', () => {
  const { game, S } = phone('bots&level=0'), w = game.window; let guards = 0;
  let left = 0; w.history = { pushState: () => { guards++; }, back: () => { left++; } };
  const back = () => { w.dispatch('popstate'); game.run(2); };
  back(); assert.equal(S.state, 'pause'); assert.equal(guards, 1);
  back(); assert.equal(S.state, 'play'); assert.equal(guards, 2, 'the next Back would leave the page');
  const click = (sel) => { const b = game.ui.querySelector(sel); assert.ok(b, sel); b.click(); game.run(1); };
  back(); click('[data-act="quit"]'); assert.equal(S.state, 'menu');
  click('[data-mode="bots"]'); click('[data-era="1"]'); click('[data-act="plane"]'); assert.ok(game.ui.querySelector('[data-level="0"]'));
  back(); assert.ok(game.ui.querySelector('[data-act="plane"]')); back(); assert.ok(game.ui.querySelector('[data-era="1"]'));
  back(); assert.ok(game.ui.querySelector('[data-mode="bots"]'));
  const before = guards; assert.equal(left, 0); back(); assert.deepEqual([guards, left], [before, 1], 'the main menu does not let the player leave');
});

test('the game can be installed on a phone', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /rel="manifest" href="manifest\.webmanifest"/);
  assert.equal(m.orientation, 'landscape');
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(ROOT, i.src)), i.src);
});

test('after a lost city the result gives the tip of that mission', () => {
  const { game, DF, S } = phone('bots&level=13'), g = S.game;
  game.run(10); for (const b of g.blocks()) g.damageBase(b, 1e3, 0);
  for (let i = 0; i < 400 && S.state !== 'over'; i++) game.run(1);
  assert.equal(S.state, 'over'); assert.ok(game.ui.innerHTML.includes(DF.levelTip(13, 'Touch', 2)), game.ui.innerHTML);
});

// nakreslí ukazatele do záznamu: { texts, rects: barvy obdélníků }
function record(game, g, opts = {}) {
  const out = { texts: [], rects: [] }, state = {};
  const ctx = new Proxy({}, { get: (o, k) => (k in state ? state[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 7 }) : k === 'fillText' ? (s) => { out.texts.push(String(s)); } : k === 'fillRect' ? () => { out.rects.push(state.fillStyle); } : () => ({ addColorStop() {} })), set: (o, k, v) => { state[k] = v; return true; } });
  game.DF.Hud.draw(ctx, g, Object.assign({ local: false, viewSlots: [0] }, opts));
  return out;
}

test('a bomber that threatens the airfield stands out, but not when it hides in a cloud', () => {
  const game = openGame({ search: '?auto=bots&era=2&level=3', store: { df_lang: 'en' } }), { S } = game; game.run(30);
  const g = S.game, bomber = g.planes.find((p) => p.role === 'bomber'), orange = '#ff9d2e';
  let seen = record(game, g); assert.ok(seen.texts.some((s) => /^BOMBER \d+ m$/.test(s)), seen.texts.join('|')); assert.ok(seen.rects.includes(orange)); assert.ok(seen.texts.some((s) => /Enemies left 3/.test(s)));
  g.hidden = (p) => p === bomber;
  seen = record(game, g); assert.ok(!seen.texts.some((s) => /^BOMBER/.test(s)) && !seen.rects.includes(orange), 'the cloud does not hide the bomber');
  assert.deepEqual(record(game, g, { over: true }), { texts: [], rects: [] });
  assert.deepEqual(game.problems, []);
});

test('the icons of the aces take no touches until the training gets to them', () => {
  const game = openGame({ width: 844, height: 390 }), { S } = game;
  game.window.dispatch('pointerdown', { pointerType: 'touch' }); game.ui.querySelector('[data-act="learn"]').click(); game.run(5);
  const aces = game.body.nodes.find((n) => n.id === 'touch').querySelector('.t-aces');
  assert.equal(aces.style.display, 'none', 'invisible icons catch the steering thumb');
  const tr = S.game.training; tr.i = tr.list.indexOf('ace'); tr.st = null; game.run(2);
  assert.equal(aces.style.display, '');
});
