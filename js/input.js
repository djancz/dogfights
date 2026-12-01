/* Dogfights – vstup z klávesnice a gamepadu */
(function () {
  const DF = window.DF;
  const down = new Set();
  // jednorázové (edge) akce: převrátit, raketa, světlice – pro hráče 0/1 a pro režim jednoho hráče
  const edge = { flip: [false, false], fs: false, missile: [false, false], ms: false, flare: [false, false], fls: false, pause: false, any: false };
  const FLIP = [['KeyQ', 'ShiftLeft', 'KeyX'], ['ShiftRight', 'Period']];
  const MISSILE = [['KeyR'], ['Quote']];
  const FLARE = [['KeyC'], ['Semicolon']];
  const SINGLE_FLIP = ['KeyQ', 'ShiftLeft', 'ShiftRight', 'KeyX', 'Period'];
  const SINGLE_MISSILE = ['KeyR', 'Quote'];
  const SINGLE_FLARE = ['KeyC', 'Semicolon'];

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Quote'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      down.add(e.code);
      if (SINGLE_FLIP.includes(e.code)) edge.fs = true;
      if (SINGLE_MISSILE.includes(e.code)) edge.ms = true;
      if (SINGLE_FLARE.includes(e.code)) edge.fls = true;
      for (let s = 0; s < 2; s++) {
        if (FLIP[s].includes(e.code)) edge.flip[s] = true;
        if (MISSILE[s].includes(e.code)) edge.missile[s] = true;
        if (FLARE[s].includes(e.code)) edge.flare[s] = true;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') edge.pause = true;
      edge.any = true;
    }
    if (DF.Audio) DF.Audio.resume();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());

  const any = (...codes) => codes.some((c) => down.has(c));
  const take = (obj, key, i) => { if (i == null) { const v = obj[key]; obj[key] = false; return v; } const v = obj[key][i]; obj[key][i] = false; return v; };

  // ------------------------------------------------------------ gamepad
  // A=0 střelba, B=1 raketa, X=2 bomba, Y=3 světlice, LB=4 převrátit, RB=5 přídavné spalování, LT=6 / RT=7 plyn, Start=9 pauza
  const padPrev = [[], [], [], []];
  const padEdge = [{}, {}, {}, {}];
  function pads() {
    const list = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    return list.slice(0, 2);
  }
  function pollPads() {
    const ps = pads();
    ps.forEach((gp, i) => {
      const prev = padPrev[i];
      gp.buttons.forEach((b, k) => {
        const on = b.pressed || b.value > 0.5;
        if (on && !prev[k]) {
          padEdge[i][k] = true; edge.any = true;
          if (k === 9) edge.pause = true;
          if (DF.Audio) DF.Audio.resume();
        }
        prev[k] = on;
      });
    });
    return ps;
  }
  function padInput(gp, i) {
    if (!gp) return null;
    const b = (k) => !!(gp.buttons[k] && (gp.buttons[k].pressed || gp.buttons[k].value > 0.5));
    const tv = (k) => (gp.buttons[k] ? gp.buttons[k].value : 0);
    let ay = gp.axes[1] || 0;
    if (Math.abs(ay) < 0.18) ay = 0;
    // páčka dolů = nos nahoru (jako letecký knipl), d-pad jako záloha
    let pitch = ay + (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    const thr = tv(7) - tv(6) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0);
    const e = padEdge[i];
    const out = {
      pitch: Math.max(-1, Math.min(1, pitch)), thr: Math.max(-1, Math.min(1, thr)),
      fire: b(0), bomb: b(2), ab: b(5),
      flip: !!e[4], missile: !!e[1], flare: !!e[3],
    };
    e[4] = e[1] = e[3] = false;
    return out;
  }
  function merge(k, p) {
    if (!p) return k;
    return {
      pitch: Math.max(-1, Math.min(1, k.pitch + p.pitch)), thr: Math.max(-1, Math.min(1, k.thr + p.thr)),
      fire: k.fire || p.fire, bomb: k.bomb || p.bomb, ab: k.ab || p.ab,
      flip: k.flip || p.flip, missile: k.missile || p.missile, flare: k.flare || p.flare,
    };
  }

  DF.Input = {
    // vrací pole vstupů pro sloty podle režimu: 'single' | 'local'
    read(layout) {
      const ps = pollPads();
      const out = [];
      if (layout === 'local') {
        out.push(merge({
          pitch: (any('KeyW') ? 1 : 0) - (any('KeyS') ? 1 : 0),
          thr: (any('KeyD') ? 1 : 0) - (any('KeyA') ? 1 : 0),
          fire: any('KeyF', 'Space'), bomb: any('KeyE'), ab: any('KeyZ'),
          flip: take(edge, 'flip', 0), missile: take(edge, 'missile', 0), flare: take(edge, 'flare', 0),
        }, padInput(ps[0], 0)));
        out.push(merge({
          pitch: (any('ArrowUp') ? 1 : 0) - (any('ArrowDown') ? 1 : 0),
          thr: (any('ArrowRight') ? 1 : 0) - (any('ArrowLeft') ? 1 : 0),
          fire: any('Enter', 'ControlRight', 'NumpadEnter'), bomb: any('Slash'), ab: any('Numpad0', 'AltRight'),
          flip: take(edge, 'flip', 1), missile: take(edge, 'missile', 1), flare: take(edge, 'flare', 1),
        }, padInput(ps[1], 1)));
        edge.fs = edge.ms = edge.fls = false;
      } else {
        out.push(merge({
          pitch: (any('KeyW', 'ArrowUp') ? 1 : 0) - (any('KeyS', 'ArrowDown') ? 1 : 0),
          thr: (any('KeyD', 'ArrowRight') ? 1 : 0) - (any('KeyA', 'ArrowLeft') ? 1 : 0),
          fire: any('Space', 'KeyF', 'Enter', 'ControlRight'),
          bomb: any('KeyE', 'KeyB', 'Slash'),
          ab: any('KeyZ', 'Numpad0'),
          flip: take(edge, 'fs'), missile: take(edge, 'ms'), flare: take(edge, 'fls'),
        }, padInput(ps[0], 0)));
        edge.flip[0] = edge.flip[1] = false;
        edge.missile[0] = edge.missile[1] = edge.flare[0] = edge.flare[1] = false;
      }
      return out;
    },
    // v menu: poll gamepadu kvůli Start / A
    pollMenu() {
      pollPads();
      edge.pause = false;
      for (const e of padEdge) { const a = !!(e[0] || e[9]); for (const k in e) e[k] = false; if (a) return true; }
      return false;
    },
    hasPad() { return pads().length > 0; },
    pausePressed() { const v = edge.pause; edge.pause = false; return v; },
    anyPressed() { const v = edge.any; edge.any = false; return v; },
    held(code) { return down.has(code); },
    clearEdges() {
      edge.flip[0] = edge.flip[1] = edge.fs = false;
      edge.missile[0] = edge.missile[1] = edge.ms = false;
      edge.flare[0] = edge.flare[1] = edge.fls = false;
      edge.pause = false;
      for (const e of padEdge) for (const k in e) e[k] = false;
    },
  };
})();
