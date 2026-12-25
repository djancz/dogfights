/* Postup hráče: rekordy se nepřepíšou horším výsledkem a poškozené úložiště hru neshodí */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./helpers');

test('a new player starts with nothing', () => {
  const { Progress } = loadGame();
  assert.equal(Progress.done(1), 0);
  assert.equal(Progress.rank().i, 0);
  assert.equal(Progress.paint(), 'std');
});

test('records only get better', () => {
  const { Progress } = loadGame();
  Progress.setDone(2, 5); Progress.setDone(2, 3);
  assert.equal(Progress.done(2), 5);
  Progress.setSurvival(1, 'normal', 7, 900); Progress.setSurvival(1, 'normal', 4, 1200);
  assert.deepEqual({ ...Progress.survival(1, 'normal') }, { wave: 7, score: 1200 });
  assert.equal(Progress.award(1, 2, 5), 5);
  assert.equal(Progress.award(1, 2, 3), 2); // jen nově získaná medaile
  assert.equal(Progress.medals(1, 2), 7);
});

test('an order of the day counts once and an older one keeps newer records', () => {
  const { Progress } = loadGame();
  assert.equal(Progress.setDay(20261224), true);
  assert.equal(Progress.setDay(20261224), false);
  Progress.setDayBest(1, 'normal', 20261225, 400);
  Progress.setDayBest(1, 'normal', 20261224, 900);
  assert.equal(Progress.dayBest(1, 'normal', 20261225), 400);
});

test('progress survives until the page is closed when the browser refuses to save it', () => {
  const store = new Proxy({}, { set() { throw new Error('full'); } });
  const { Progress } = loadGame({ store });
  assert.equal(Progress.unsaved(), false);
  Progress.setDone(1, 1);
  assert.equal(Progress.award(1, 0, 7), 7);
  assert.equal(Progress.setDay(20261225), true);
  assert.equal(Progress.done(1), 1);
  assert.equal(Progress.medals(1, 0), 7);
  assert.equal(Progress.setDay(20261225), false);
  assert.equal(Progress.unsaved(), true);
});

test('the battle for the front keeps the best result and gives one point per era', () => {
  const DF = loadGame(), Pr = DF.Progress, points = () => Pr.rank().pts;
  assert.deepEqual(Pr.front(2, 'normal'), { share: 0, score: 0 });
  assert.equal(Pr.setFront(2, 'normal', 41, 3000).first, false); assert.equal(points(), 0);
  assert.equal(Pr.setFront(2, 'normal', 96, 9000, true).first, false); // ve dvou se vede zvlášť a bod není
  assert.equal(points(), 0);
  const old = Pr.setFront(2, 'hard', 60, 2000); assert.equal(old.first, true); assert.equal(points(), 1);
  assert.equal(Pr.setFront(2, 'normal', 70, 1000).first, false); assert.equal(points(), 1);
  assert.deepEqual(Pr.front(2, 'normal'), { share: 70, score: 3000 });
  assert.deepEqual(Pr.front(2, 'normal', true), { share: 96, score: 9000 });
});

test('damaged storage reads as an empty one', () => {
  const store = { df_prog_1: 'x', df_medals_1: '9z', df_surv_1: '|', df_log: '{', df_days: 'a|b', df_aces: ',,', df_paint: 'nope', df_day_1: '||', df_diff: '?' };
  const { Progress } = loadGame({ store });
  assert.equal(Progress.done(1), 0);
  assert.equal(Progress.log().flights, 0);
  assert.ok(Number.isFinite(Progress.rank().pts));
  assert.equal(Progress.paint(), 'std');
});

test('unsaved progress survives a moment when the storage cannot even be read', () => {
  const data = { df_prog_1: '3' };
  let broken = false;
  const { Progress } = loadGame({ store: new Proxy(data, { get(o, k) { if (broken) throw new Error('blocked'); return o[k]; }, has: () => true, set() { throw new Error('full'); } }) });
  Progress.setDone(1, 4);
  for (broken of [true, false]) assert.equal(Progress.done(1), 4);
  assert.equal(Progress.unsaved(), true);
});

test('progress saved by another tab is never overwritten by unsaved older progress', () => {
  let full = true;
  const data = {}, first = new Proxy(data, { set(o, k, v) { if (full) throw new Error('full'); o[k] = v; return true; } });
  const a = loadGame({ store: first }).Progress, b = loadGame({ store: data }).Progress;
  a.award(1, 0, 1);
  assert.equal(b.award(1, 1, 7), 7); // druhá karta mezitím uloží svoje medaile
  full = false;
  a.award(1, 0, 2);
  assert.equal(b.medals(1, 1), 7);
  assert.equal(b.medals(1, 0), 2);
});

test('medals from the new missions survive a victory saved by an older version in another tab', () => {
  const store = {}, { Progress } = loadGame({ store });
  assert.equal(Progress.award(1, 12, 7), 7); assert.equal(Progress.award(1, 15, 2), 2); assert.equal(Progress.award(1, 3, 5), 5);
  const pts = Progress.rank().pts;
  store.df_medals_1 = Array.from({ length: 12 }, (q, i) => +(store.df_medals_1 || '')[i] || 0).join(''); // tak ukládá verze s dvanácti misemi
  assert.deepEqual([3, 11, 12, 13, 15].map((lv) => Progress.medals(1, lv)), [5, 0, 7, 0, 2]);
  assert.equal(Progress.eraMedals(1), 6); assert.equal(Progress.rank().pts, pts);
});

test('a strike flown with bombs only counts as an accurate one, a dogfight without a shot does not', () => {
  const DF = loadGame(), acc = (level) => DF.Progress.judge({ era: 1, slots: [{ shots: 0 }], cfg: { level }, levelDef: DF.LEVELS[level], over: { t: 1 } }).find((q) => q.k === 'acc').ok;
  assert.deepEqual([5, 12, 14, 1].map(acc), [true, true, true, false]);
});
