/* Texty: angličtina a čeština mají stejné klíče i zástupky a nikde nezůstane nedosazený text */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, read, loadGame } = require('./helpers');

const DF = loadGame();
const { en, cs } = DF.STR;
const text = (v) => (typeof v === 'function' ? String(v) : JSON.stringify(v));

test('every script is valid JavaScript and index.html loads it', () => {
  const html = read('index.html');
  for (const f of fs.readdirSync(path.join(ROOT, 'js'))) {
    new vm.Script(read('js/' + f), { filename: f });
    assert.ok(html.includes(`js/${f}`), `index.html does not load js/${f}`);
  }
  new vm.Script(read('server.js'), { filename: 'server.js' });
});

test('English and Czech have the same keys and placeholders', () => {
  assert.deepEqual(Object.keys(cs).filter((k) => !(k in en)), [], 'only in Czech');
  assert.deepEqual(Object.keys(en).filter((k) => !(k in cs)), [], 'only in English');
  const holes = (v) => [...new Set(text(v).match(/\{\w+\}/g) || [])].sort();
  for (const k of Object.keys(en)) if (typeof en[k] === 'string' && typeof cs[k] === 'string') assert.deepEqual(holes(cs[k]), holes(en[k]), `placeholders of ${k}`);
});

test('every text used in the code exists', () => {
  const src = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f !== 'i18n.js').map((f) => read('js/' + f)).join('\n');
  const used = [...src.matchAll(/\b(?:DF\.t|t|L)\('([\w.]+)'\s*[,)]/g)].map((m) => m[1]).filter((k) => !k.endsWith('.'));
  assert.ok(used.length > 100, 'the search for text keys is broken');
  assert.deepEqual([...new Set(used)].filter((k) => en[k] == null), []);
});

test('tips fit the era and the number of players', () => {
  const lang = DF.lang;
  for (const l of ['en', 'cs']) {
    DF.setLang(l);
    assert.notEqual(DF.levelTip(4, 'Rot', 3), DF.levelTip(4, 'Rot', 1)); // vzducholoď × AWACS
    assert.match(DF.levelTip(3, 'Rot', 1, true), /E \(.*\/ \(/); // každý hráč má svou klávesu na bomby
    assert.match(DF.levelTip(6, 'Rot', 1, true), /Num 2/);
    assert.match(DF.levelTip(0, 'Rot', 1, true), /W\/S.*<br>.*↑/);
  }
  DF.setLang(lang);
});

test('briefings, tips and orders are complete in both languages', () => {
  const lang = DF.lang;
  for (const l of ['en', 'cs']) {
    DF.setLang(l);
    const check = (s, k) => assert.ok(typeof s === 'string' && s && s !== k && !/undefined|\{\w+\}|NaN/.test(s), `${l} ${k}: ${s}`);
    DF.LEVELS.forEach((lv, i) => {
      check(DF.levelName(i), `name ${i + 1}`);
      for (const era of [1, 2, 3]) { check(DF.levelBrief(i, era), `brief ${i + 1}, era ${era}`); check(DF.levelGoal(i, era), `goal ${i + 1}, era ${era}`); }
      for (const mode of ['Rot', 'Pilot', 'Mouse', 'Touch']) for (const era of [1, 2, 3]) check(DF.levelTip(i, mode, era), `tip ${i + 1} ${mode}, era ${era}`);
      for (const mode of ['Rot', 'Pilot', 'Mouse']) check(DF.levelTip(i, mode, 1, true), `tip ${i + 1} ${mode} for two`);
    });
    for (let seed = 1; seed < 400; seed++) for (const era of [1, 2, 3]) {
      const o = DF.orders(seed, era);
      for (const [k, n] of o.parts) check(DF.t('ord.' + k, { n, era }), 'ord.' + k);
      check(DF.t('ord.foes', { n: o.foes }), 'ord.foes');
      check(DF.ordersName(seed), 'orders name');
    }
  }
  DF.setLang(lang);
});

test('an older page gets the orders it knows, a new one also the new tasks', () => {
  const kinds = (gen) => new Set(Array.from({ length: 300 }, (q, seed) => DF.orders(seed + 1, 1, gen).parts[0][0]));
  assert.deepEqual([...kinds(1)].sort(), ['airship', 'balloons', 'bases', 'escort', 'photos', 'ships', 'train']);
  assert.deepEqual([...kinds()].filter((k) => !kinds(1).has(k)).sort(), ['column', 'rescue']);
  assert.deepEqual(DF.orders(20261224, 2, 1).parts, [['bases', 1]]); // stejné semínko musí starší stránce dát pořád stejnou misi
});

test('the first start follows the browser, later starts the player', () => {
  assert.equal(loadGame({ language: 'cs-CZ' }).lang, 'cs');
  assert.equal(loadGame({ language: 'de' }).lang, 'en');
  assert.equal(loadGame({ language: 'cs-CZ', store: { df_lang: 'en' } }).lang, 'en');
  assert.equal(loadGame({ language: 'en-US', store: { df_lang: 'cs' } }).lang, 'cs');
  assert.equal(loadGame({ store: { df_lang: 'constructor' } }).lang, 'en');
});
