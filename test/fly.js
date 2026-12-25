/* Průlet mise s botem za řízením; při letu se kontroluje, že stav hry dává smysl */
const assert = require('node:assert/strict');
const { DT, loadGame, autopilot, name } = require('./helpers');

const SECONDS = 75;
const PLANE = { 1: 'camel', 2: 'spit', 3: 'f16' };
const MATE = { 1: 'dri', 2: 'zero', 3: 'su27' };
const LISTS = { planes: 40, bullets: 600, bombs: 120, missiles: 60, flares: 200, smokes: 400, pickups: 12, turrets: 60, targets: 40 };

function checkState(g, at) {
  for (const k in LISTS) {
    assert.ok(g[k].length <= LISTS[k], `${at}: ${g[k].length} ${k}`);
    for (const o of g[k]) assert.ok(Number.isFinite(o.x + o.y), `${at}: ${k} at ${o.x}, ${o.y}`);
  }
  for (const p of g.planes) assert.ok(Number.isFinite(p.a + p.v + p.hp + p.vx + p.vy) && p.hp <= p.maxhp + 0.01, `${at}: plane ${p.type} hp ${p.hp}/${p.maxhp}`);
  for (const s of g.slots) assert.ok(Number.isFinite(s.kills) && s.lives >= 0 && s.hits <= s.shots && (s.score == null || s.score >= 0), `${at}: ${JSON.stringify(s)}`);
}

function fly(cfg, { seconds = SECONDS, skill, DF = loadGame() } = {}) {
  const g = new DF.Game(cfg), at = name(cfg);
  for (let i = 0; i < seconds / DT && g.overT < 3; i++) {
    g.step(DT, autopilot(DF, g, skill));
    g.events.length = 0;
    if (i % 30 === 0) checkState(g, `${at} at ${g.t.toFixed(1)} s`);
  }
  return g;
}

module.exports = { PLANE, MATE, fly };
