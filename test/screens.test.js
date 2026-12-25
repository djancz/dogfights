/* Nabídky: náhodná procházka všemi obrazovkami nesmí spadnout, zaseknout se ani ukázat neúplný text */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openGame } = require('./browser');
const { loadGame } = require('./helpers');

const BROKEN = /undefined|NaN|\[object|\{\w+\}/;

for (const lang of ['en', 'cs']) {
  test(`a walk through the menus and results, ${lang}`, () => {
    const game = openGame({ store: { df_lang: lang, df_prog_1: '12', df_prog_2: '7', df_aces: 'fox' }, seed: lang === 'cs' ? 5 : 11 }), { S, ui } = game, rnd = loadGame().rng(lang === 'cs' ? 3 : 8), seen = {}, used = (b) => seen[b.dataset.act] || 0;
    game.run(2);
    for (let i = 0; i < 420; i++) {
      const at = `step ${i}, state ${S.state}: ${ui.innerHTML.replace(/<[^>]*>/g, ' ').slice(0, 150)}`;
      assert.ok(!BROKEN.test(ui.innerHTML) && !BROKEN.test(game.hint.textContent), at);
      if (S.state === 'play') {
        game.run(3);
        if (rnd() < 0.4) { S.game.over = S.game.mode === 'bots' ? { win: rnd() < 0.6 && !S.game.survival, wave: 3, t: S.game.t, bonus: 0, lost: rnd() < 0.3 ? ['scout'] : [] } : { winner: rnd() < 0.5 ? 0 : 1 }; if (S.game.training) S.game.over = { win: true, training: true }; game.run(260); } else { game.key('Escape'); game.run(2); }
        assert.notEqual(S.state, 'play', at);
        continue;
      }
      const buttons = ui.querySelectorAll('[data-act]:not([disabled])').filter((b) => !['join', 'onlineHost', 'onlineJoinForm', 'setLang'].includes(b.dataset.act));
      assert.ok(buttons.length, at);
      const least = Math.min(...buttons.map(used)), pool = rnd() < 0.5 ? buttons.filter((q) => used(q) === least) : buttons; // častěji to, co se ještě nezkoušelo
      const b = pool[Math.floor(rnd() * pool.length)];
      seen[b.dataset.act] = used(b) + 1; b.click(); game.run(1);
    }
    for (const act of ['goOn', 'level', 'launch', 'orders', 'survival', 'training', 'logbook', 'controls', 'retry', 'next', 'target', 'paint']) assert.ok(seen[act], `the walk never used ${act}`);
    assert.deepEqual(game.problems, []);
  });
}
