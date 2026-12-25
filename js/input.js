/* Dogfights – vstup z klávesnice a gamepadu
 *
 * Tři režimy ovládání (DF.Input.ctrl):
 *  'rot'   – rotační (výchozí): ↑/↓ (W/S) otáčí letoun proti / po směru hodinek na obrazovce,
 *            →/← (D/A) plyn. Převrat letounu je jen vizuální, smysl ovládání se nikdy nemění.
 *  'pilot' – pilotní: W/S náklon z pohledu pilota, A/D plyn, Q převrátit.
 *  'mouse' – myš: letoun letí za kurzorem, levé tlačítko střílí, pravé shazuje pumy, kolečko (nebo W/S) je plyn.
 *            U jedné klávesnice má myš hráč 1, hráč 2 ovládá rotačně.
 * Vstup pro hru: { rot, turn, pitch, thr, fire, bomb, ab, flip, missile, flare, ace }
 *  turn  – rotační režim, +1 = proti směru hodinek
 *  pitch – pilotní režim, +1 = nos nahoru z pohledu pilota
 *  ace   – 0 nebo číslo manévru esa 1–4 (jednorázově)
 *  aim, power – jen z dotykové páčky: směr letu (rad) a plyn; ptr – poloha kurzoru myši.
 *            Na turn a thr je převádí main.js podle letounu.
 */
(function () {
  const DF = window.DF;
  const down = new Set();
  const tapped = new Set(); // stisky od posledního čtení: i ťuknutí kratší než jeden snímek musí vystřelit
  // jednorázové (edge) akce pro hráče 0/1 (lokálně) a pro režim jednoho hráče
  const edge = { flip: [false, false], fs: false, missile: [false, false], ms: false, flare: [false, false], fls: false, ace: [0, 0], as: 0, pause: false, any: false };
  const FLIP = [['KeyQ', 'ShiftLeft', 'KeyX'], ['ShiftRight', 'Period']];
  const MISSILE = [['KeyR'], ['Quote']];
  const FLARE = [['KeyC'], ['Semicolon']];
  const ACE = [['Digit1', 'Digit2', 'Digit3', 'Digit4'], ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Digit7', 'Digit8', 'Digit9', 'Digit0']]; // hráč 2 i bez numerické klávesnice
  const SINGLE_FLIP = ['KeyQ', 'ShiftLeft', 'ShiftRight', 'KeyX', 'Period'];
  const SINGLE_MISSILE = ['KeyR', 'Quote'];
  const SINGLE_FLARE = ['KeyC', 'Semicolon'];
  const WEAPONS = ['Space', 'KeyF', 'Enter', 'NumpadEnter', 'ControlLeft', 'ControlRight', 'KeyE', 'KeyB', 'Slash', 'ShiftLeft', 'ShiftRight'];

  const GAME_KEYS = /^(Key[A-Z]|Digit\d|Numpad\d|Arrow\w+|Space|Enter|Slash|Quote|Semicolon|Period)$/;

  let ctrl = 'rot';
  const MODES = ['rot', 'pilot', 'mouse'];
  try { const v = localStorage.getItem('df_ctrl'); if (MODES.includes(v)) ctrl = v; } catch (e) { /* nic */ }

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    // mezerník / Enter na tlačítku v menu musí tlačítko aktivovat – jinak výchozí akce prohlížeče pryč (posun stránky)
    const onControl = e.target && e.target.closest && e.target.closest('#ui [data-act], #ui button');
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote', 'AltRight'].includes(e.code) || (e.code === 'Space' && !onControl)) e.preventDefault();
    // klávesy hry spolu s Ctrl nebo Alt nesmí za letu uložit stránku, načíst ji znovu ani otevřít nabídku prohlížeče
    if ((e.ctrlKey || e.altKey) && !e.metaKey && GAME_KEYS.test(e.code) && !document.getElementById('ui').firstChild) e.preventDefault();
    if (!e.repeat) {
      down.add(e.code); tapped.add(e.code);
      if (SINGLE_FLIP.includes(e.code)) edge.fs = true;
      if (SINGLE_MISSILE.includes(e.code)) edge.ms = true;
      if (SINGLE_FLARE.includes(e.code)) edge.fls = true;
      for (let s = 0; s < 2; s++) {
        if (FLIP[s].includes(e.code)) edge.flip[s] = true;
        if (MISSILE[s].includes(e.code)) edge.missile[s] = true;
        if (FLARE[s].includes(e.code)) edge.flare[s] = true;
        const ai = ACE[s].indexOf(e.code);
        if (ai >= 0) edge.ace[s] = edge.as = ai % 4 + 1;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') edge.pause = true;
      edge.any = true;
    }
    if (DF.Audio) DF.Audio.resume();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => { down.clear(); mouse.btn.fill(false); });

  // ------------------------------------------------------------ myš
  const NOTCH = 130; // ms přidávání nebo ubírání plynu na jeden krok kolečka
  const mouse = { x: 0, y: 0, btn: [false, false, false], tap: [false, false, false], missile: false, thr: 0, until: 0, used: false, moved: false };
  const flying = (e) => ctrl === 'mouse' && e.target && e.target.id === 'c'; // v menu patří myš tlačítkům
  window.addEventListener('mousemove', (e) => { if (DF.Touch.on) return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = true; });
  window.addEventListener('mousedown', (e) => {
    if (DF.Touch.on || !e.target || e.target.id !== 'c') return;
    mouse.used = true;
    if (ctrl !== 'mouse') return;
    e.preventDefault(); // stisk kolečka by jinak zapnul posouvání stránky
    mouse.btn[e.button] = mouse.tap[e.button] = true;
    if (e.button === 1) mouse.missile = true;
    if (DF.Audio) DF.Audio.resume();
  });
  window.addEventListener('mouseup', (e) => { mouse.btn[e.button] = false; });
  window.addEventListener('contextmenu', (e) => { if (flying(e)) e.preventDefault(); });
  window.addEventListener('wheel', (e) => {
    if (!flying(e) || !e.deltaY) return;
    const now = performance.now(), dir = e.deltaY < 0 ? 1 : -1, px = Math.abs(e.deltaY) * (e.deltaMode ? 33 : 1);
    mouse.until = (dir === mouse.thr ? Math.max(now, mouse.until) : now) + Math.min(NOTCH, px * NOTCH / 100); // touchpad posílá mnoho drobných kroků
    mouse.thr = dir;
  }, { passive: true });
  // doplní do vstupu hráče u myši tlačítka, kolečko a polohu kurzoru
  function addMouse(o) {
    if (ctrl !== 'mouse' || DF.Touch.on) return o;
    if (performance.now() < mouse.until) o.thr = c1(o.thr + mouse.thr);
    o.fire = o.fire || mouse.btn[0] || mouse.tap[0]; o.bomb = o.bomb || mouse.btn[2] || mouse.tap[2]; mouse.tap.fill(false); o.missile = o.missile || mouse.missile;
    mouse.missile = false;
    if (mouse.moved) o.ptr = { x: mouse.x, y: mouse.y }; // dokud se myš nepohnula, letí se rovně
    return o;
  }

  const any = (...codes) => codes.some((c) => down.has(c));
  const hit = (...codes) => codes.some((c) => down.has(c) || tapped.has(c)); // střelba a pumy
  const take = (obj, key, i) => {
    if (i == null) { const v = obj[key]; obj[key] = typeof v === 'number' ? 0 : false; return v; }
    const v = obj[key][i]; obj[key][i] = typeof v === 'number' ? 0 : false; return v;
  };
  const axis = (pos, neg) => (any(...pos) ? 1 : 0) - (any(...neg) ? 1 : 0);

  // ------------------------------------------------------------ gamepad
  // A=0 střelba, B=1 raketa, X=2 bomba, Y=3 světlice, LB=4 převrátit, RB=5 přídavné spalování,
  // LT=6 / RT=7 plyn, Start=9 pauza, d-pad 12–15 = esa (↑ přemet, → obrat, ↓ kouř, ← výkrut)
  const PAD_ACE = { 12: 1, 15: 2, 13: 3, 14: 4 };
  const padPrev = [[], [], [], []];
  const padEdge = [{}, {}, {}, {}];
  const padMute = [{}, {}]; // tlačítka držená při konci pauzy: platí až po puštění
  // Pořadí gamepadů [hráč 1, hráč 2]. Odpojený nechá své místo volné, takže druhý hráč o svůj letoun nepřijde;
  // zabere ho první nově připojený (nebo tentýž).
  const seat = [null, null];
  function pads() {
    const list = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    for (const gp of list) {
      if (seat.includes(gp.index)) continue;
      const free = seat.findIndex((i) => i == null || !list.some((q) => q.index === i));
      if (free >= 0) seat[free] = gp.index;
    }
    return seat.map((i) => list.find((q) => q.index === i) || null);
  }
  let stickPrev = [0, 0];
  function pollPads(fresh) {
    const ps = pads();
    ps.forEach((gp, i) => {
      if (!gp) { padPrev[i].length = 0; padEdge[i] = {}; return; } // odpojený: nový začíná s čistým stavem
      const prev = padPrev[i];
      gp.buttons.forEach((b, k) => {
        const on = b.pressed || b.value > 0.5;
        if (on && !prev[k]) {
          padEdge[i][k] = true; edge.any = true;
          if (fresh) fresh.push(k);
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
    const raw = (k) => !!(gp.buttons[k] && (gp.buttons[k].pressed || gp.buttons[k].value > 0.5));
    const b = (k) => { if (!raw(k)) padMute[i][k] = false; return raw(k) && !padMute[i][k]; };
    const tv = (k) => (gp.buttons[k] ? gp.buttons[k].value : 0);
    const dz = (v) => (Math.abs(v || 0) < 0.18 ? 0 : v);
    const ay = dz(gp.axes[1]);
    const e = padEdge[i];
    let ace = 0;
    for (const k in PAD_ACE) if (e[k]) ace = PAD_ACE[k];
    const out = {
      // rotační: páčka nahoru = proti směru hodinek (jako šipka ↑); pilotní: páčka dolů = nos nahoru (jako knipl)
      turn: -ay, pitch: ay,
      thr: tv(7) - tv(6),
      fire: b(0), bomb: b(2), ab: b(5),
      flip: !!e[4], missile: !!e[1], flare: !!e[3], ace,
    };
    e[4] = e[1] = e[3] = false;
    for (const k in PAD_ACE) e[k] = false;
    return out;
  }
  const c1 = (v) => Math.max(-1, Math.min(1, v));
  function merge(k, p) {
    if (!p) return k;
    return {
      rot: k.rot,
      turn: c1(k.turn + p.turn), pitch: c1(k.pitch + p.pitch), thr: c1(k.thr + p.thr),
      fire: k.fire || p.fire, bomb: k.bomb || p.bomb, ab: k.ab || p.ab,
      flip: k.flip || p.flip, missile: k.missile || p.missile, flare: k.flare || p.flare, ace: k.ace || p.ace,
    };
  }

  // klávesové sady: [otáčení +, otáčení −, plyn +, plyn −] podle režimu
  function keysFor(set) {
    const rot = ctrl !== 'pilot';
    if (ctrl === 'mouse' && set !== 'p2') { // zatáčí myš, klávesy mají jen plyn
      const more = ['KeyW', 'KeyD'], less = ['KeyS', 'KeyA'];
      return { turn: 0, pitch: 0, thr: set === 'p1' ? axis(more, less) : axis([...more, 'ArrowUp', 'ArrowRight'], [...less, 'ArrowDown', 'ArrowLeft']) };
    }
    if (set === 'p1') return rot
      ? { turn: axis(['KeyW'], ['KeyS']), pitch: 0, thr: axis(['KeyD'], ['KeyA']) }
      : { turn: 0, pitch: axis(['KeyW'], ['KeyS']), thr: axis(['KeyD'], ['KeyA']) };
    if (set === 'p2') return rot
      ? { turn: axis(['ArrowUp'], ['ArrowDown']), pitch: 0, thr: axis(['ArrowRight'], ['ArrowLeft']) }
      : { turn: 0, pitch: axis(['ArrowUp'], ['ArrowDown']), thr: axis(['ArrowRight'], ['ArrowLeft']) };
    return rot
      ? { turn: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), pitch: 0, thr: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) }
      : { turn: 0, pitch: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), thr: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) };
  }

  DF.Input = {
    get ctrl() { return ctrl; },
    setCtrl(m) { ctrl = MODES.includes(m) ? m : 'rot'; try { localStorage.setItem('df_ctrl', ctrl); } catch (e) { /* nic */ } },
    // vrací pole vstupů pro sloty podle režimu: 'single' | 'local'
    read(layout) {
      const ps = pollPads();
      const rot = ctrl !== 'pilot';
      const out = [];
      if (layout === 'local') {
        out.push(addMouse(merge(Object.assign({ rot }, keysFor('p1'), {
          fire: hit('KeyF', 'Space'), bomb: hit('KeyE'), ab: any('KeyZ'),
          flip: take(edge, 'flip', 0), missile: take(edge, 'missile', 0), flare: take(edge, 'flare', 0), ace: take(edge, 'ace', 0),
        }), padInput(ps[0], 0))));
        out.push(merge(Object.assign({ rot }, keysFor('p2'), {
          fire: hit('Enter', 'ControlRight', 'NumpadEnter'), bomb: hit('Slash'), ab: any('Numpad0', 'AltRight'),
          flip: take(edge, 'flip', 1), missile: take(edge, 'missile', 1), flare: take(edge, 'flare', 1), ace: take(edge, 'ace', 1),
        }), padInput(ps[1], 1)));
        edge.fs = edge.ms = edge.fls = false; edge.as = 0;
      } else {
        out.push(addMouse(merge(Object.assign({ rot }, keysFor('single'), {
          fire: hit('Space', 'KeyF', 'Enter'),
          // v rotačním režimu se Shift nepoužívá k převratu, slouží (jako Ctrl) k bombám
          bomb: hit('KeyE', 'KeyB', 'Slash', 'ControlLeft', 'ControlRight') || (rot && hit('ShiftLeft', 'ShiftRight')),
          ab: any('KeyZ', 'Numpad0'),
          flip: take(edge, 'fs'), missile: take(edge, 'ms'), flare: take(edge, 'fls'), ace: take(edge, 'as'),
        }), ps[0] ? padInput(ps[0], 0) : padInput(ps[1], 1))));
        const tc = DF.Touch.read();
        if (tc) { const o = out[0]; for (const k of ['fire', 'bomb', 'ab', 'missile', 'flare', 'ace']) o[k] = o[k] || tc[k]; o.aim = tc.aim; o.power = tc.power; }
        edge.flip[0] = edge.flip[1] = false;
        edge.missile[0] = edge.missile[1] = edge.flare[0] = edge.flare[1] = false;
        edge.ace[0] = edge.ace[1] = 0;
      }
      tapped.clear();
      return out;
    },
    // v menu: poll gamepadu – jen stisky z tohoto pollu, ne staré hrany ze hry
    // (A použité ke střelbě nebo Start, který právě otevřel pauzu, nesmí hned potvrdit menu)
    // vrací null | { k: 'a' | 'start' | 'b' } | { nav: [dx, dy] }
    pollMenu() {
      const fresh = [];
      const ps = pollPads(fresh);
      edge.pause = false;
      for (const e of padEdge) for (const k in e) e[k] = false;
      // levá páčka jako d-pad (hrana při překročení prahu)
      const gp = ps[0] || ps[1];
      let sx = 0, sy = 0;
      if (gp) { const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0; sx = ax > 0.6 ? 1 : ax < -0.6 ? -1 : 0; sy = ay > 0.6 ? 1 : ay < -0.6 ? -1 : 0; }
      const stick = (sx || sy) && (sx !== stickPrev[0] || sy !== stickPrev[1]) ? [sx, sy] : null;
      stickPrev = [sx, sy];
      if (fresh.includes(9)) return { k: 'start' };
      if (fresh.includes(0)) return { k: 'a' };
      if (fresh.includes(1)) return { k: 'b' };
      if (fresh.includes(12)) return { nav: [0, -1] };
      if (fresh.includes(13)) return { nav: [0, 1] };
      if (fresh.includes(14)) return { nav: [-1, 0] };
      if (fresh.includes(15)) return { nav: [1, 0] };
      if (stick) return { nav: stick };
      return null;
    },
    hasPad() { return pads().some(Boolean); },
    pausePressed() { const v = DF.Touch.pausePressed() || edge.pause; edge.pause = false; return v; },
    anyPressed() { const v = edge.any; edge.any = false; return v; },
    held(code) { return down.has(code); },
    ctrlHeld() { return any('ControlLeft', 'ControlRight'); },
    // zavibruje gamepad hráče (slot 0/1), na telefonu telefon; k = síla 0–1
    rumble(slot, k, ms) {
      const gp = pads()[slot] || (slot ? null : pads()[1]), act = gp && gp.vibrationActuator;
      if (act && act.playEffect) act.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.7 }).catch(() => { /* gamepad to neumí */ });
      else if (DF.Touch.on && navigator.vibrate) navigator.vibrate(ms * 0.4);
    },
    // klikl hráč do obrazu, i když myší nelétá? (jednou, kvůli nápovědě)
    mouseTried() { const v = mouse.used && ctrl !== 'mouse'; mouse.used = false; return v; },
    // weapons: pustit i držené klávesy zbraní, aby se po pauze samy nespustily
    clearEdges(weapons) {
      if (weapons) {
        for (const c of WEAPONS) down.delete(c);
        pads().forEach((gp, i) => { if (gp) gp.buttons.forEach((q, k) => { padMute[i][k] = padPrev[i][k] = q.pressed || q.value > 0.5; }); }); // ani jednorázová akce z právě stisknutého tlačítka
      }
      edge.flip[0] = edge.flip[1] = edge.fs = false;
      edge.missile[0] = edge.missile[1] = edge.ms = false;
      edge.flare[0] = edge.flare[1] = edge.fls = false;
      edge.ace[0] = edge.ace[1] = edge.as = 0;
      edge.pause = false;
      tapped.clear(); mouse.tap.fill(false);
      mouse.missile = mouse.used = false; mouse.btn.fill(false); mouse.until = 0;
      if (weapons) mouse.moved = false; // kurzor zůstal na tlačítku menu: letět rovně, dokud se myš nepohne
      for (const e of padEdge) for (const k in e) e[k] = false;
    },
  };
})();
