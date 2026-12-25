/* Dogfights – dotykové ovládání (telefon, tablet)
 *
 * Levý palec: páčka kdekoli v levé polovině obrazu ukazuje směr letu, výchylka je plyn.
 * Vpravo tlačítka zbraní, dole uprostřed ikony es (kreslí je HUD, tady jsou jen jejich dotykové plochy).
 * Zapne se prvním dotykem, vypne stiskem klávesy.
 */
(function () {
  const DF = window.DF;
  const R = 58; // dosah páčky v px
  const BTNS = [['fire', '✹'], ['bomb', '●'], ['missile', '➤'], ['flare', '✺'], ['ab', '»'], ['pause', 'II']];
  const HOLD = ['fire', 'bomb', 'ab'];
  const held = {}, tapped = {}, edge = { missile: false, flare: false, ace: 0, pause: false };
  let on = false, root = null, base = null, knob = null;
  let stick = null; // { id prstu, x, y: střed, dx, dy }

  function build() {
    root = document.createElement('div'); root.id = 'touch';
    root.innerHTML = `<div class="tz"></div><div class="tb"><i></i></div>${BTNS.map(([k, c]) => `<b class="t-${k}" data-t="${k}">${c}</b>`).join('')}<div class="t-aces">${[1, 2, 3, 4].map((n) => `<b data-t="ace" data-n="${n}"></b>`).join('')}</div>`;
    document.body.appendChild(root);
    base = root.querySelector('.tb'); knob = base.firstChild;
    const zone = root.querySelector('.tz');
    zone.addEventListener('pointerdown', (e) => { if (stick) return; stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; move(e); });
    window.addEventListener('pointermove', move);
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, (e) => {
      if (stick && e.pointerId === stick.id) { stick = null; base.style.display = 'none'; }
      for (const k of HOLD) if (held[k] === e.pointerId) held[k] = null;
    });
    root.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (DF.Audio) DF.Audio.resume();
      const k = b.dataset.t;
      if (HOLD.includes(k)) { held[k] = e.pointerId; tapped[k] = true; } else edge[k] = k === 'ace' ? +b.dataset.n : true;
    }));
    root.addEventListener('contextmenu', (e) => e.preventDefault()); // dlouhé podržení
  }
  function move(e) {
    if (!stick || e.pointerId !== stick.id) return;
    stick.dx = e.clientX - stick.x; stick.dy = e.clientY - stick.y;
    const d = Math.hypot(stick.dx, stick.dy), k = d > R ? R / d : 1;
    base.style.display = 'block'; base.style.left = stick.x + 'px'; base.style.top = stick.y + 'px';
    knob.style.transform = `translate(${stick.dx * k}px, ${stick.dy * k}px)`;
  }
  const narrow = () => window.innerWidth < 640;
  const release = () => { stick = null; for (const k of HOLD) { held[k] = null; tapped[k] = false; } if (base) base.style.display = 'none'; };

  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') on = true; }, true);
  window.addEventListener('keydown', () => { on = false; });

  DF.Touch = {
    get on() { return on; },
    // výška ikon es nad spodním okrajem: v úzkém okně až nad tlačítky zbraní (HUD je kreslí na stejné místo)
    get aceBottom() { return narrow() && window.innerHeight > window.innerWidth ? 200 : 6; },
    get aceSize() { return narrow() ? 48 : 58; }, // strana jedné ikony v px
    // vodorovný střed řady es: uprostřed, na malé obrazovce na šířku posunutý doleva od tlačítek zbraní
    get aceX() { const w = window.innerWidth; return this.aceBottom > 100 ? w / 2 : Math.min(w / 2, w - 192 - 2 * this.aceSize); },
    // volá se každý snímek: ukázat ovládání jen během letu; jet = letoun s raketami a přídavným spalováním;
    // two = dva hráči u jedné klávesnice, dotykem jde jen pauza
    show(playing, jet, two) {
      const vis = on && playing;
      document.body.classList.toggle('touch', vis);
      if (vis && !root) build();
      if (!root) return;
      if (!vis && root.classList.contains('on')) release();
      root.classList.toggle('on', vis); root.classList.toggle('jet', !!jet); root.classList.toggle('two', !!two);
      if (vis) { root.lastChild.style.bottom = this.aceBottom + 'px'; root.lastChild.style.left = this.aceX + 'px'; root.lastChild.style.setProperty('--s', this.aceSize + 'px'); }
    },
    // { aim: směr letu | null, power: plyn 0–1, fire, bomb, ab, missile, flare, ace }; jednorázové akce se čtením spotřebují
    read() {
      if (!on || !root) return null;
      const d = stick ? Math.hypot(stick.dx, stick.dy) : 0;
      const out = { aim: d > 12 ? Math.atan2(stick.dy, stick.dx) : null, power: stick ? Math.max(0.3, Math.min(1, d / R)) : null, fire: held.fire != null || !!tapped.fire, bomb: held.bomb != null || !!tapped.bomb, ab: held.ab != null, missile: edge.missile, flare: edge.flare, ace: edge.ace };
      edge.missile = edge.flare = false; edge.ace = 0; tapped.fire = tapped.bomb = false;
      return out;
    },
    pausePressed() { const v = edge.pause; edge.pause = false; return v; },
  };
})();
