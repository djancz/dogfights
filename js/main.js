/* Dogfights – hlavní řízení: menu, herní smyčka, lokální a online režim */
(function () {
  const DF = window.DF;
  const R = DF.Render, PLANES = DF.PLANES;
  const $ui = document.getElementById('ui');
  const $hint = document.getElementById('hint');
  const canvas = document.getElementById('c');
  R.init(canvas);
  window.addEventListener('resize', () => R.resize());

  const S = {
    state: 'menu', // menu | play | pause | over
    mode: null, // bots | local | online
    era: 1, level: 0, target: 5, diff: 'normal',
    types: [null, null], // zvolená letadla pro sloty
    role: null, // online: host | guest
    code: '', peer: false, guestType: null,
    game: null, viewSlots: [0], local: false,
    remoteIn: { pitch: 0, thr: 0, fire: false, bomb: false, ab: false }, remoteEdge: { flip: false, missile: false, flare: false, ace: 0 },
    overShown: false, camInit: false, lastSnap: 0, netAcc: 0,
  };
  window.__df = S;

  const t = DF.t;
  const prog = (era) => { try { return +localStorage.getItem('df_prog_' + era) || 0; } catch (e) { return 0; } };
  const setProg = (era, n) => { try { localStorage.setItem('df_prog_' + era, String(n)); } catch (e) { /* nic */ } };

  try { const v = localStorage.getItem('df_diff'); if (DF.DIFFS.includes(v)) S.diff = v; } catch (e) { /* nic */ }

  // ------------------------------------------------------------ menu pozadí (demo scéna)
  const demo = { planes: [], turrets: [], bullets: [], bombs: [], slots: [], events: [], t: 0 };
  function initDemo(era) {
    demo.planes = [];
    const types = Object.keys(PLANES).filter((k) => PLANES[k].era === era && PLANES[k].cls !== 'bomber');
    for (let i = 0; i < 5; i++) {
      const t = types[i % types.length];
      demo.planes.push({ id: i + 1, type: t, x: 1500 + i * 260, y: -380 - (i % 3) * 120, a: 0, f: 1, fs: 1, hp: 1, maxhp: 1, st: 'fly', inv: 0, hitT: 0, vx: 150, vy: 0, v: 150, thr: 0.5, ammo: 1, bombs: 0 });
    }
    demo.t = 0;
  }
  function updateDemo(dt) {
    demo.t += dt;
    for (const p of demo.planes) {
      p.x = DF.wrapX(p.x + 150 * dt);
      p.y += Math.sin(demo.t * 0.6 + p.id) * 8 * dt;
      p.a = Math.sin(demo.t * 0.6 + p.id) * 0.08;
    }
    R.setCamera(DF.wrapX(1600 + demo.t * 150 + 300), -330, R.baseZoom() * 1.05, dt);
  }
  function setBackground(era, theme, level) {
    if (level == null) DF.setTerrain(0); else DF.levelTerrain(level, 3000); // u briefingu už krajina dané mise
    R.setScene(era, theme);
    initDemo(era);
    R.snapCamera(1900, -330, R.baseZoom() * 1.05);
  }

  // ------------------------------------------------------------ UI pomocníci
  function ui(html, opts) {
    $ui.innerHTML = `<div class="panel ${(opts && opts.cls) || ''}">${html}</div>`;
    $ui.querySelectorAll('canvas[data-plane]').forEach((c) => {
      const g = c.getContext('2d');
      c.width = 300; c.height = 152;
      g.fillStyle = 'rgba(0,0,0,0)';
      DF.drawPlaneIcon(g, c.dataset.plane, 150, 78, 150);
    });
    $ui.querySelectorAll('[data-act]').forEach((el) => {
      el.addEventListener('click', () => { DF.Audio.resume(); DF.Audio.click(); acts[el.dataset.act](el.dataset); });
      // karty (éra, letadlo) nejsou <button> – ovladatelné i klávesnicí
      if (el.tagName !== 'BUTTON') {
        el.tabIndex = 0; el.setAttribute('role', 'button');
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
      }
    });
    // výchozí fokus pro klávesnici / gamepad (pole pro kód má vlastní autofocus)
    // výsledek a pauza bez automatického fokusu: držený Enter/mezerník ke střelbě by jinak hned spustil odvetu
    if (!(opts && opts.noFocus) && !$ui.querySelector('input')) { const f = $ui.querySelector('button.primary:not([disabled])') || focusables()[0]; if (f) f.focus({ preventScroll: true }); }
  }
  const focusables = () => [...$ui.querySelectorAll('[data-act]:not([disabled]), input')];
  // prostorová navigace šipkami / d-padem: nejbližší prvek v daném směru
  function moveFocus(dir) {
    const list = focusables();
    if (!list.length) return;
    const cur = document.activeElement;
    if (!cur || !list.includes(cur)) { list[0].focus({ preventScroll: true }); return; }
    const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    let best = null, bs = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), ex = r.left + r.width / 2 - cx, ey = r.top + r.height / 2 - cy;
      const along = ex * dir[0] + ey * dir[1], across = Math.abs(ex * dir[1] - ey * dir[0]);
      if (along <= 4) continue;
      const sc = along + across * 2;
      if (sc < bs) { bs = sc; best = el; }
    }
    if (best) best.focus({ preventScroll: true });
  }
  // gamepad v menu / pauze / výsledcích: d-pad a páčka posouvají fokus, A potvrdí, Start = hlavní volba, B = zpět
  // vrací true, pokud se něco aktivovalo
  function menuPad() {
    const a = DF.Input.pollMenu();
    if (!a) return false;
    if (a.nav) { moveFocus(a.nav); return false; }
    let el = null;
    if (a.k === 'b') el = $ui.querySelector('[data-act="back"], [data-act="levels"].ghost, button.ghost[data-act="mainMenu"], [data-act="leaveOnline"]');
    else if (a.k === 'a' && document.activeElement && focusables().includes(document.activeElement) && document.activeElement.tagName !== 'INPUT') el = document.activeElement;
    else el = $ui.querySelector('button.primary:not([disabled])') || $ui.querySelector('button:not([disabled])');
    if (!el) return false;
    el.click();
    return true;
  }
  window.addEventListener('keydown', (e) => {
    if (S.state === 'play' || !$ui.firstChild) return;
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (!d || (e.target && e.target.tagName === 'INPUT')) return;
    moveFocus(d);
  });
  function clearUi() { $ui.innerHTML = ''; }
  function bar(v, max) { return `<i><em style="width:${Math.round(100 * Math.min(1, v / max))}%"></em></i>`; }

  function planeCard(type, act) {
    const sp = PLANES[type];
    return `<div class="card" data-act="${act}" data-type="${type}">
      <canvas data-plane="${type}"></canvas>
      <b>${sp.name}</b>
      <div class="stat"><span>${t('stat.speed')}</span>${bar(sp.vmax - 150, 500)}</div>
      <div class="stat"><span>${t('stat.agility')}</span>${bar(sp.turn - 1.5, 1.8)}</div>
      <div class="stat"><span>${t('stat.armor')}</span>${bar(sp.hp - 10, 22)}</div>
      <div class="stat"><span>${t('stat.bombs')}</span>${bar(sp.bombs, 4)}</div>
      ${sp.missiles ? `<div class="stat"><span>${t('stat.missiles')}</span>${bar(sp.missiles, 6)}</div>` : ''}
      <div style="opacity:.7;margin-top:4px">${DF.nationName(sp.nation)}</div>
    </div>`;
  }

  // přepínač jazyka (segment English | Čeština); data-then = obrazovka, která se po přepnutí vykreslí znovu
  const langSeg = (then) => `<div class="row seg lang">${['en', 'cs'].map((l) =>
    `<button class="${DF.lang === l ? 'primary' : ''}" data-act="setLang" data-l="${l}" data-then="${then}">${t('lang.' + l)}</button>`).join('')}</div>`;

  // vypínače zvuku a hudby; data-then = obrazovka k překreslení
  const sndSeg = (then) => `<div class="row seg snd">
    <button data-act="setSnd" data-w="sound" data-then="${then}">${t('snd.sound')}: ${t(DF.Audio.isMuted() ? 'snd.off' : 'snd.on')}</button>
    <button data-act="setSnd" data-w="music" data-then="${then}">${t('snd.music')}: ${t(DF.Audio.musicOn() ? 'snd.on' : 'snd.off')}</button></div>`;

  // ------------------------------------------------------------ obrazovky
  function mainMenu() {
    S.state = 'menu'; S.game = null;
    setBackground(S.era, 'day');
    $hint.textContent = '';
    ui(`<h1>DOGFIGHTS<small>${t('menu.subtitle')}</small></h1>
      <div class="btns">
        <button class="primary" data-act="pickEra" data-mode="bots">${t('menu.bots')}</button>
        <button data-act="pickEra" data-mode="local">${t('menu.local')}</button>
        <button data-act="pickEra" data-mode="online">${t('menu.online')}</button>
        <button class="ghost" data-act="controls">${t('menu.controls')}</button>
      </div>
      ${langSeg('mainMenu')}`);
  }

  function controls() {
    const rot = DF.Input.ctrl === 'rot';
    const k = (...a) => a.map((x) => `<kbd>${x}</kbd>`).join('');
    const sp = t('key.space'), or = t('ctl.or');
    const rows = rot
      ? `<tr><td>${t('ctl.turn')}</td><td>${k('↑', '↓')} ${or} ${k('W', 'S')}</td><td>${k('W', 'S')}</td><td>${k('↑', '↓')}</td></tr>
         <tr><td>${t('ctl.throttle')}</td><td>${k('→', '←')} ${or} ${k('D', 'A')}</td><td>${k('D', 'A')}</td><td>${k('→', '←')}</td></tr>
         <tr><td>${t('ctl.fire')}</td><td>${k(sp)} / ${k('F')}</td><td>${k('F')} / ${k(sp)}</td><td>${k('Enter')}</td></tr>
         <tr><td>${t('ctl.bomb')}</td><td>${k('Shift')} / ${k('Ctrl')} / ${k('E')}</td><td>${k('E')}</td><td>${k('/')}</td></tr>`
      : `<tr><td>${t('ctl.pitch')}</td><td>${k('W', 'S')} ${or} ${k('↑', '↓')}</td><td>${k('W', 'S')}</td><td>${k('↑', '↓')}</td></tr>
         <tr><td>${t('ctl.throttle')}</td><td>${k('D', 'A')} ${or} ${k('→', '←')}</td><td>${k('D', 'A')}</td><td>${k('→', '←')}</td></tr>
         <tr><td>${t('ctl.fire')}</td><td>${k(sp)} / ${k('F')}</td><td>${k('F')} / ${k(sp)}</td><td>${k('Enter')}</td></tr>
         <tr><td>${t('ctl.bomb')}</td><td>${k('E')} / ${k('Ctrl')}</td><td>${k('E')}</td><td>${k('/')}</td></tr>
         <tr><td>${t('ctl.flip')}</td><td>${k('Q')} / ${k('Shift')}</td><td>${k('Q')}</td><td>${t('ctl.rshift', { k: k('Shift') })}</td></tr>`;
    ui(`<h2>${t('ctl.title')}</h2>
      <div class="row seg">
        <button class="${rot ? 'primary' : ''}" data-act="setCtrl" data-m="rot">${t('ctl.rot')}</button>
        <button class="${rot ? '' : 'primary'}" data-act="setCtrl" data-m="pilot">${t('ctl.pilot')}</button>
      </div>
      <p class="sub">${t(rot ? 'ctl.rotDesc' : 'ctl.pilotDesc')}</p>
      <table class="keys">
        <tr><th></th><th>${t('ctl.colSingle')}</th><th>${t('ctl.colP1')}</th><th>${t('ctl.colP2')}</th></tr>
        ${rows}
        <tr><td>${t('ctl.aces')}</td><td>${k('1', '2', '3', '4')}</td><td>${k('1', '2', '3', '4')}</td><td>Num ${k('1', '2', '3', '4')}</td></tr>
        <tr><td>${t('ctl.missile')}</td><td>${k('R')}</td><td>${k('R')}</td><td>${k("'")}</td></tr>
        <tr><td>${t('ctl.flare')}</td><td>${k('C')}</td><td>${k('C')}</td><td>${k(';')}</td></tr>
        <tr><td>${t('ctl.ab')}</td><td>${k('Z')} ${t('ctl.hold')}</td><td>${k('Z')}</td><td>${k('Num 0')} / ${k('AltGr')}</td></tr>
        <tr><td>${t('ctl.pause')}</td><td colspan="3">${k('Esc')} / ${k('M')} / ${k('N')}</td></tr>
      </table>
      <p class="sub">${t('ctl.pad', { stick: t(rot ? 'ctl.padRot' : 'ctl.padPilot') })}</p>
      <p class="sub">${t('ctl.notes')}</p>
      ${sndSeg('controls')}
      ${langSeg('controls')}
      <div class="btns"><button data-act="mainMenu">${t('btn.back')}</button></div>`);
  }

  function pickEra(d) {
    if (d && d.mode) S.mode = d.mode;
    ui(`<h2>${t('era.title')}</h2><p class="sub">${t('era.sub.' + S.mode)}</p>
      <div class="row">
        <div class="card era-card" data-act="era" data-era="1"><h3>1914 – 1918</h3><b>${t('era.1.kind')}</b>Sopwith Camel, S.E.5a,<br>Fokker Dr.I, Albatros D.V<br><br>${t('era.1.desc')}</div>
        <div class="card era-card" data-act="era" data-era="2"><h3>1939 – 1945</h3><b>${t('era.2.kind')}</b>Spitfire, P-51 Mustang,<br>Messerschmitt Bf 109, Zero<br><br>${t('era.2.desc')}</div>
        <div class="card era-card" data-act="era" data-era="3"><h3>1990 – ${DF.lang === 'cs' ? 'dnes' : 'today'}</h3><b>${t('era.3.kind')}</b>F-16, F-35,<br>MiG-29, Su-27<br><br>${t('era.3.desc')}</div>
      </div>
      <div class="btns"><button class="ghost" data-act="mainMenu">${t('btn.back')}</button></div>`);
  }

  function pickPlane(slot, sideLock) {
    S.pickSlot = slot;
    const era = S.era;
    let list;
    if (sideLock != null) list = DF.PLAYER_CHOICES[era][sideLock];
    else list = [...DF.PLAYER_CHOICES[era][0], ...DF.PLAYER_CHOICES[era][1]];
    const title = S.mode === 'local' ? t(slot === 0 ? 'plane.pickP1' : 'plane.pickP2') : t('plane.pick');
    ui(`<h2>${title}</h2><p class="sub">${DF.eraName(era)}${sideLock != null ? ' – ' + DF.sideName(era, sideLock) : ''}</p>
      <div class="row">${list.map((t) => planeCard(t, 'plane')).join('')}</div>
      <div class="btns"><button class="ghost" data-act="back">${t('btn.back')}</button></div>`);
  }

  function levelSelect() {
    const done = prog(S.era);
    const buttons = DF.LEVELS.map((l, i) => {
      const locked = i > done;
      return `<button ${locked ? 'disabled' : ''} class="${i < done ? 'done' : ''}" data-act="level" data-level="${i}"><b>${i + 1}</b>${locked ? '🔒' : DF.levelName(i)}<small>${'★'.repeat(Math.ceil((i + 1) / 2))}</small></button>`;
    }).join('');
    ui(`<h2>${t('lv.title')}</h2><p class="sub">${DF.eraName(S.era)} · ${PLANES[S.types[0]].name} · ${t('lv.done', { n: Math.min(done, 10) })}</p>
      <div class="row seg">${DF.DIFFS.map((d) => `<button class="${S.diff === d ? 'primary' : ''}" data-act="setDiff" data-d="${d}">${t('diff.' + d)}</button>`).join('')}</div>
      <p class="sub diff">${t('diff.desc.' + S.diff)}</p>
      <div class="lv">${buttons}</div>
      <div class="btns"><button class="ghost" data-act="back">${t('btn.back')}</button></div>`);
  }

  // briefing mise před startem levelu
  function briefing() {
    const lv = DF.LEVELS[S.level];
    setBackground(S.era, lv.theme, S.level);
    const rot = DF.Input.ctrl === 'rot';
    const tip = DF.levelTip(S.level, rot);
    const best = bestScore(S.era, S.level);
    // vedlejší cíle za bonus a wingman
    const goals = [lv.scout && 'scout', lv.home && 'base', lv.airship && 'front'].filter(Boolean);
    const extra = goals.map((k) => t('brief.bonus', { n: DF.GOAL_BONUS }) + t('brief.goal.' + k, { era: S.era }));
    if (lv.wing) extra.push(t('brief.wing'));
    ui(`<div class="brief">
        <div class="brief-lv">${t('brief.mission', { n: S.level + 1, total: DF.LEVELS.length, era: DF.eraName(S.era) })}</div>
        <h2 class="brief-name">${DF.levelName(S.level)}</h2>
        <p class="brief-text">${DF.levelBrief(S.level, S.era)}</p>
        <hr>
        <h3>${t('brief.tip')}</h3>
        <p class="brief-tip">${tip}</p>
        ${extra.length ? `<p class="brief-tip brief-extra">${extra.join('<br>')}</p>` : ''}
        ${best ? `<p class="sub">${t('brief.best', { n: best })} · ${t('diff.' + S.diff)}</p>` : ''}
      </div>
      <div class="btns"><button class="primary" data-act="launch">${t('brief.launch')}</button><button class="ghost" data-act="levels">${t('btn.back')}</button></div>`, { cls: 'dark' });
  }
  // rekordy se vedou zvlášť pro každou obtížnost (normální pod původním klíčem)
  const bestKey = (era, lv) => `df_best_${era}_${lv}${S.diff === 'normal' ? '' : '_' + S.diff}`;
  const bestScore = (era, lv) => { try { return +localStorage.getItem(bestKey(era, lv)) || 0; } catch (e) { return 0; } };
  const setBest = (era, lv, v) => { try { localStorage.setItem(bestKey(era, lv), String(v)); } catch (e) { /* nic */ } };

  function targetSelect() {
    ui(`<h2>${t('tgt.title')}</h2><p class="sub">${t('tgt.sub')}</p>
      <div class="row">${[3, 5, 10].map((n) => `<button data-act="target" data-n="${n}">${t('tgt.btn', { n })}</button>`).join('')}</div>
      <div class="btns"><button class="ghost" data-act="back">${t('btn.back')}</button></div>`);
  }

  function onlineHostLobby() {
    ui(`<h2>${t('on.room')}</h2>
      <p class="sub">${t('on.giveCode')}</p>
      <div class="code">${S.code || '····'}</div>
      <p class="sub">${t('on.howJoin', { host: location.host })}</p>
      <p id="peerst">${S.peer ? (S.guestType ? t('on.peerReady', { plane: PLANES[S.guestType].name }) : t('on.peerPicking')) : t('on.waitPeer')}</p>
      <div class="btns"><button class="primary" data-act="onlineStart" ${S.peer && S.guestType ? '' : 'disabled'}>${t('on.start')}</button><button class="ghost" data-act="leaveOnline">${t('on.cancel')}</button></div>`);
  }

  function onlineJoinForm(msg) {
    ui(`<h2>${t('on.joinTitle')}</h2><p class="sub">${t('on.joinSub')}</p>
      <input id="code" type="text" maxlength="4" autocomplete="off" autofocus>
      <div class="msg">${msg || ''}</div>
      <div class="btns"><button class="primary" data-act="join">${t('on.join')}</button><button class="ghost" data-act="mainMenu">${t('btn.back')}</button></div>`);
    const inp = document.getElementById('code');
    inp.focus();
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') acts.join(); });
  }

  function onlineMenu() {
    ui(`<h2>${t('on.title')}</h2><p class="sub">${t('on.sub')}</p>
      <div class="btns"><button class="primary" data-act="onlineHost">${t('on.create')}</button><button data-act="onlineJoinForm">${t('on.joinCode')}</button><button class="ghost" data-act="mainMenu">${t('btn.back')}</button></div>`);
  }

  // ------------------------------------------------------------ akce
  const hist = [];
  const acts = {
    mainMenu() { leaveOnlineQuiet(); hist.length = 0; mainMenu(); },
    controls() { controls(); },
    setCtrl(d) { DF.Input.setCtrl(d.m); controls(); },
    setSnd(d) {
      if (d.w === 'music') DF.Audio.toggleMusic(); else DF.Audio.toggleMute();
      if (d.then === 'pause') pauseMenu(); else controls();
      const b = $ui.querySelector(`[data-w="${d.w}"]`); if (b) b.focus({ preventScroll: true });
    },
    setLang(d) { DF.setLang(d.l); if (d.then === 'controls') controls(); else mainMenu(); },
    back() { const f = hist.pop(); if (f) f(); else mainMenu(); },
    pickEra(d) {
      hist.length = 0; hist.push(mainMenu);
      S.mode = d.mode;
      if (S.mode === 'online') { onlineMenu(); return; }
      pickEra();
    },
    era(d) {
      S.era = +d.era; setBackground(S.era, 'day');
      hist.push(() => pickEra());
      pickPlane(0, null);
    },
    plane(d) {
      const tp = d.type;
      S.types[S.pickSlot] = tp;
      if (S.mode === 'bots') {
        hist.push(() => pickPlane(0, null));
        levelSelect();
      } else if (S.mode === 'local') {
        if (S.pickSlot === 0) { hist.push(() => pickPlane(0, null)); pickPlane(1, 1 - PLANES[tp].side); }
        else { hist.push(() => pickPlane(1, 1 - PLANES[S.types[0]].side)); targetSelect(); }
      } else if (S.mode === 'online') {
        if (S.role === 'guest') {
          S.guestType = tp; DF.Net.relay({ k: 'ready', type: tp });
          ui(`<h2>${t('on.ready')}</h2><p class="sub">${t('on.waitHost')}</p><p>${PLANES[d.type].name}</p><div class="btns"><button class="ghost" data-act="leaveOnline">${t('on.leave')}</button></div>`);
        } else { hist.push(() => pickPlane(0, null)); targetSelect(); }
      }
    },
    setDiff(d) {
      S.diff = DF.DIFFS.includes(d.d) ? d.d : 'normal';
      try { localStorage.setItem('df_diff', S.diff); } catch (e) { /* nic */ }
      levelSelect();
      const b = $ui.querySelector(`[data-d="${S.diff}"]`); if (b) b.focus({ preventScroll: true });
    },
    level(d) { S.level = +d.level; briefing(); },
    launch() { startGame({ mode: 'bots', era: S.era, level: S.level, diff: S.diff, players: [{ type: S.types[0] }] }); },
    target(d) {
      S.target = +d.n;
      if (S.mode === 'local') startGame({ mode: 'versus', era: S.era, target: S.target, players: [{ type: S.types[0] }, { type: S.types[1] }], theme: randTheme(), seed: Math.floor(Math.random() * 1e6) });
      else createRoom();
    },
    onlineHost() { S.role = 'host'; S.mode = 'online'; hist.push(onlineMenu); pickEra(); },
    onlineJoinForm() { S.role = 'guest'; onlineJoinForm(); },
    join() { joinRoom(); },
    leaveOnline() { leaveOnlineQuiet(); hist.length = 0; mainMenu(); },
    onlineStart() { hostStart(); },
    resume() { S.state = 'play'; clearUi(); },
    quit() { leaveOnlineQuiet(); hist.length = 0; mainMenu(); },
    retry() { if (S.mode === 'online') { if (S.role === 'host') hostStart(); return; } startGame(S.game.cfg); },
    next() { S.level++; S.state = 'menu'; S.game = null; briefing(); },
    levels() { levelSelect(); S.state = 'menu'; setBackground(S.era, 'day'); },
  };

  const randTheme = () => ['day', 'dawn', 'fog', 'overcast', 'sunset', 'dusk'][Math.floor(Math.random() * 6)];

  // ------------------------------------------------------------ online
  function leaveOnlineQuiet() { DF.Net.close(); S.joining = false; S.role = null; S.peer = false; S.guestType = null; S.code = ''; }

  async function createRoom() {
    S.role = 'host'; S.peer = false; S.guestType = null;
    ui(`<h2>${t('on.connecting')}</h2>`);
    try { await DF.Net.connect(); } catch (e) { ui(`<h2>${t('on.noServer')}</h2><p class="sub">${t('on.noServerSub')}</p><div class="btns"><button data-act="mainMenu">${t('btn.back')}</button></div>`); return; }
    bindNet();
    DF.Net.send({ t: 'create' });
  }

  function bindNet() {
    DF.Net.on('created', (m) => { S.code = m.code; onlineHostLobby(); });
    DF.Net.on('peer', (m) => {
      if (S.role !== 'host') { if (m.closed) peerGone(t('on.hostLeft')); return; }
      S.peer = m.joined; if (!m.joined) S.guestType = null;
      if (m.joined) DF.Net.relay({ k: 'cfg', era: S.era, hostType: S.types[0], target: S.target, theme: null });
      if (S.state === 'menu') onlineHostLobby();
      else if (!m.joined) peerGone(t('on.peerLeft'));
    });
    DF.Net.on('joined', () => { ui(`<h2>${t('on.connected')}</h2><p class="sub">${t('on.waitCfg')}</p>`); });
    DF.Net.on('error', (m) => onlineJoinForm(m.code ? t('net.err.' + m.code) : m.msg));
    DF.Net.on('close', () => { if (S.mode === 'online' && S.role) peerGone(t('on.lost')); });
    DF.Net.on('relay', (m) => onRelay(m.d));
  }

  function peerGone(msg) {
    if (S.state === 'play' || S.state === 'pause' || S.state === 'over') S.state = 'menu';
    leaveOnlineQuiet();
    ui(`<h2>${msg}</h2><div class="btns"><button data-act="mainMenu">${t('btn.mainMenu')}</button></div>`);
  }

  async function joinRoom() {
    if (S.joining) return; // dvojklik / opakovaný Enter
    const code = (document.getElementById('code').value || '').trim();
    if (code.length < 4) return onlineJoinForm(t('on.codeShort'));
    S.mode = 'online'; S.role = 'guest';
    S.joining = true;
    const btn = $ui.querySelector('button[data-act="join"]'); if (btn) btn.disabled = true;
    try { await DF.Net.connect(); } catch (e) { S.joining = false; return onlineJoinForm(t('on.serverDown')); }
    S.joining = false;
    bindNet();
    DF.Net.send({ t: 'join', code });
  }

  // kontrola dat od protihráče: jen známé typy letadel, čísla v mezích
  const okType = (tp, era) => typeof tp === 'string' && Object.prototype.hasOwnProperty.call(PLANES, tp) && (era == null || PLANES[tp].era === era);
  const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? DF.clamp(v, lo, hi) : 0);
  function cleanInput(i) {
    if (!i || typeof i !== 'object') return null;
    return {
      rot: !!i.rot, turn: num(i.turn, -1, 1), pitch: num(i.pitch, -1, 1), thr: num(i.thr, -1, 1),
      fire: !!i.fire, bomb: !!i.bomb, ab: !!i.ab, flip: !!i.flip, missile: !!i.missile, flare: !!i.flare,
      ace: [1, 2, 3, 4].includes(i.ace) ? i.ace : 0,
    };
  }
  function cleanCfg(c) {
    if (!c || typeof c !== 'object' || ![1, 2, 3].includes(c.era) || !Array.isArray(c.players) || c.players.length !== 2) return null;
    if (!c.players.every((p) => p && okType(p.type, c.era))) return null;
    if (![3, 5, 10].includes(c.target)) return null;
    return { mode: 'versus', era: c.era, target: c.target, players: c.players.map((p) => ({ type: p.type })),
      theme: typeof c.theme === 'string' && DF.THEMES && DF.THEMES[c.theme] ? c.theme : 'day', seed: num(c.seed, 0, 1e9) };
  }

  function onRelay(d) {
    if (!d || typeof d !== 'object') return;
    if (d.k === 'cfg' && S.role === 'guest') { // host poslal nastavení
      if (![1, 2, 3].includes(d.era) || !okType(d.hostType, d.era) || ![3, 5, 10].includes(d.target)) return;
      S.era = d.era; S.target = d.target; S.mode = 'online';
      S.hostType = d.hostType;
      setBackground(S.era, 'day');
      S.pickSlot = 1;
      hist.length = 0; hist.push(() => acts.leaveOnline());
      pickPlane(1, 1 - PLANES[d.hostType].side);
    } else if (d.k === 'ready' && S.role === 'host') {
      if (!okType(d.type, S.era) || PLANES[d.type].side === PLANES[S.types[0]].side) return;
      S.guestType = d.type;
      if (S.state === 'menu') onlineHostLobby();
    } else if (d.k === 'start' && S.role === 'guest') {
      const cfg = cleanCfg(d.cfg);
      if (cfg) startGame(Object.assign(cfg, { remote: true, online: true }), 1);
    } else if (d.k === 'in' && S.role === 'host') {
      const i = cleanInput(d.i);
      if (!i) return;
      d.i = i;
      S.remoteIn = i; S.remoteInT = performance.now();
      for (const k of ['flip', 'missile', 'flare']) if (d.i[k]) S.remoteEdge[k] = true;
      if (d.i.ace) S.remoteEdge.ace = d.i.ace;
    } else if (d.k === 'snap' && S.role === 'guest') {
      if (S.game && S.game.cfg.remote && S.game.applySnapshot(d.s)) S.lastSnap = performance.now();
    }
  }

  function hostStart() {
    const cfg = { mode: 'versus', era: S.era, target: S.target, players: [{ type: S.types[0] }, { type: S.guestType }], theme: randTheme(), online: true, seed: Math.floor(Math.random() * 1e6) };
    DF.Net.relay({ k: 'start', cfg });
    startGame(cfg, 0);
  }

  // ------------------------------------------------------------ start hry
  function startGame(cfg, viewSlot) {
    S.game = new DF.Game(cfg);
    S.local = cfg.mode === 'versus' && !cfg.online;
    S.viewSlots = S.local ? [0, 1] : [viewSlot || 0];
    S.mode = cfg.online ? 'online' : S.mode;
    S.era = cfg.era;
    S.state = 'play'; S.overShown = false; S.camInit = false; S.slowT = null; S.fightT = 0;
    S.remoteIn = { pitch: 0, thr: 0, fire: false, bomb: false, ab: false }; S.remoteEdge = { flip: false, missile: false, flare: false, ace: 0 };
    S.remoteInT = S.lastSnap = performance.now(); S.stalled = false;
    R.setScene(cfg.era, S.game.themeName);
    R.clearFx(); DF.Hud.clear();
    DF.Input.clearEdges();
    clearUi();
    const jet = PLANES[cfg.players[0].type].jet;
    const rot = DF.Input.ctrl === 'rot';
    $hint.textContent = S.local
      ? t(rot ? 'hint.p1Rot' : 'hint.p1Pilot') + (jet ? t('hint.p1Jet') : '') +
        '        ' + t(rot ? 'hint.p2Rot' : 'hint.p2Pilot') + (jet ? t('hint.p2Jet') : '')
      : t(rot ? 'hint.rot' : 'hint.pilot') + (jet ? t('hint.jet') : '') + t('hint.pause');
    setTimeout(() => { if (S.state === 'play') $hint.textContent = ''; }, 9000);
  }

  // ------------------------------------------------------------ herní smyčka
  let last = performance.now(), netSendT = 0, snapT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    dt = Math.min(dt, 0.1);
    const g = S.game;
    // vítězství proti botům: okamžik posledního sestřelu na chvíli zpomalit
    const real = dt;
    if (g && g.mode === 'bots' && g.over && g.over.win && S.state === 'play') {
      if (S.slowT == null) S.slowT = 1.3;
      if (S.slowT > 0) { S.slowT -= real; dt *= 0.28; }
    }
    if (S.state === 'menu' || !g) {
      updateDemo(dt);
      R.updateFx(demo, dt);
      R.draw(demo, []);
      DF.Audio.engine(false, 0, 0, S.era);
      DF.Audio.cockpit(null);
      DF.Audio.foeEngine(null, S.era);
      DF.Audio.music('menu', S.era);
      menuPad();
      DF.Input.clearEdges(); DF.Input.pausePressed();
      return;
    }

    if (DF.Input.pausePressed()) {
      if (S.state === 'play') {
        S.state = 'pause';
        pauseMenu();
      } else if (S.state === 'pause') { S.state = 'play'; clearUi(); }
    }
    // akce mohla spustit novou hru (odveta) nebo vrátit do menu – starou hru už nezpracovávat
    if (S.state !== 'play' && menuPad() && (S.game !== g || S.state === 'menu')) return;
    const online = !!g.cfg.online;
    const paused = S.state === 'pause' && !online;
    // online pauza je jen overlay – hra běží dál, ale vlastní vstup se neuplatní (potvrzení nesmí vystřelit)
    const neutral = online && S.state === 'pause';
    const nowMs = performance.now();

    if (!paused) {
      if (g.cfg.remote) {
        // klient: odeslat vstup, extrapolovat
        const inp = neutral ? Object.assign(DF.Input.read('single')[0], NEUTRAL) : DF.Input.read('single')[0];
        netSendT -= dt;
        const pend = S.pending || (S.pending = {});
        for (const k of ['flip', 'missile', 'flare']) if (inp[k]) pend[k] = true;
        if (inp.ace) pend.ace = inp.ace;
        if (netSendT <= 0) {
          netSendT = Math.max(0, netSendT + 1 / 30); // zachovat přesah – 30 zpráv/s nezávisle na Hz displeje
          DF.Net.relay({ k: 'in', i: { rot: inp.rot, turn: inp.turn, pitch: inp.pitch, thr: inp.thr, fire: inp.fire, bomb: inp.bomb, ab: inp.ab, flip: !!pend.flip, missile: !!pend.missile, flare: !!pend.flare, ace: pend.ace || 0 } });
          S.pending = {};
        }
        // bez snapshotu déle než 1,5 s: neextrapolovat donekonečna, ukázat výpadek
        const stale = nowMs - S.lastSnap > 1500;
        setStalled(stale);
        if (!stale) { g.extrapolate(dt); g.t += dt; }
      } else {
        const inputs = S.local ? DF.Input.read('local') : DF.Input.read('single');
        if (neutral) Object.assign(inputs[0], NEUTRAL);
        if (online) {
          // vstup hosta starší než 1 s se nedrží (zaseknutá střelba / zatáčka při výpadku)
          const stale = nowMs - S.remoteInT > 1000;
          setStalled(stale);
          inputs[1] = stale ? Object.assign({ rot: S.remoteIn.rot }, NEUTRAL) : Object.assign({}, S.remoteIn, S.remoteEdge);
        }
        // krok simulace nejvýš 1/120 s (dřív 1/60) – chování méně závislé na obnovovací frekvenci displeje;
        // zásahy navíc řeší průběžné kolize, takže ani větší krok rychlou střelu nepropustí
        const n = Math.max(1, Math.ceil(dt * 120 - 1e-6));
        for (let i = 0; i < n; i++) {
          g.step(dt / n, inputs);
          for (const k of inputs) if (k) { k.flip = k.missile = k.flare = false; k.ace = 0; }
        }
        S.remoteEdge = { flip: false, missile: false, flare: false, ace: 0 };
        if (online) {
          snapT -= dt;
          if (snapT <= 0) { snapT = Math.max(0, snapT + 1 / 30); DF.Net.relay({ k: 'snap', s: g.snapshot() }); }
        }
      }
    }

    // efekty a zvuk
    R.consumeEvents(g, S.viewSlots);
    if (!paused) { R.updateFx(g, dt); R.whizz(g, S.viewSlots); }

    // kamera
    updateCamera(g, dt);
    R.draw(g, S.viewSlots);
    DF.Hud.draw(R.ctx(), g, { local: S.local, viewSlots: S.viewSlots });

    // motor
    const me = g.humanPlane(S.viewSlots[0]);
    if (me && me.st === 'fly' && !paused) DF.Audio.engine(true, me.v, me.thr, g.era, me.ab); else DF.Audio.engine(false, 0, 0, g.era);
    // motor nejbližšího nepřítele a hudba podle toho, jestli se bojuje
    const foe = me && me.st === 'fly' && !paused && !S.local ? nearestFoe(g, me, 1300) : null;
    DF.Audio.foeEngine(foe && foe.d < 900 ? { d: foe.d, p: foe.dx / 500, v: foe.p.v, closing: -((foe.p.vx - me.vx) * foe.dx + (foe.p.vy - me.vy) * foe.dy) / Math.max(1, foe.d) } : null, g.era);
    if (foe || (me && me.warn) || S.local) S.fightT = nowMs;
    DF.Audio.music(paused ? null : g.over ? 'menu' : nowMs - (S.fightT || 0) < 5000 ? 'fight' : 'calm', g.era);
    // kokpitové tóny: varování před raketou, zamykání cíle
    let ck = null;
    if (!paused && !g.over) {
      for (const s of S.viewSlots) {
        const p = g.humanPlane(s);
        if (!p || p.st !== 'fly') continue;
        if (p.warn) { ck = { warn: true, d: p.warnD }; break; }
        if (p.lock && !ck) ck = { lock: true, locked: p.lockT >= DF.LOCK_TIME };
      }
    }
    DF.Audio.cockpit(ck);

    // konec hry
    if (g.over && !S.overShown && (g.overT > 2.2 || g.cfg.remote)) { S.overShown = true; showOver(g); if (!g.cfg.remote) DF.Net.connected() && DF.Net.relay({ k: 'snap', s: g.snapshot() }); }
    if (g.cfg.remote && !g.over && S.overShown) { S.overShown = false; S.state = 'play'; clearUi(); }
  }

  const NEUTRAL = { turn: 0, pitch: 0, thr: 0, fire: false, bomb: false, ab: false, flip: false, missile: false, flare: false, ace: 0 };
  // ukazatel výpadku spojení v řádku s nápovědou
  function setStalled(v) {
    if (v === !!S.stalled) return;
    S.stalled = v;
    $hint.textContent = v ? t('on.stalled') : '';
  }

  const camState = { tx: 0, ty: -400, lx: 0, ly: 0 }; // lx/ly = vyhlazený výhled k nejbližšímu nepříteli
  function updateCamera(g, dt) {
    const { w, h } = R.size();
    const base = R.baseZoom();
    let tx = camState.tx, ty = camState.ty, zoom = base;
    if (S.local) {
      const a = g.humanPlane(0), b = g.humanPlane(1);
      if (a && b && a.st !== 'gone' && b.st !== 'gone') {
        const ddx = DF.dx(a.x, b.x), ddy = b.y - a.y;
        // souboj se vejde do plochy pod horními ukazateli
        const hudH = DF.Hud.topHeight() * 0.8;
        zoom = DF.clamp(Math.min((w * 0.72) / (Math.abs(ddx) + 360), ((h - hudH) * 0.8) / (Math.abs(ddy) + 300)), 0.32, base);
        tx = a.x + ddx / 2; ty = (a.y + b.y) / 2 - hudH / 2 / zoom;
      } else {
        const p = a && a.st !== 'gone' ? a : b;
        if (p) { tx = p.x; ty = p.y - 30; }
      }
    } else {
      const p = g.humanPlane(S.viewSlots[0]);
      if (p && p.st !== 'gone') {
        const sp = PLANES[p.type];
        zoom = base * (1.04 - 0.16 * Math.min(1, p.v / sp.vmax)) * (sp.cls === 'bomber' ? 0.85 : 1) * (sp.jet ? 0.8 : 1);
        // nejbližší nepřítel: posunout k němu výhled a mírně oddálit, aby se vešel do obrazu
        const foe = nearestFoe(g, p, 1500);
        let wx = 0, wy = 0;
        if (foe) {
          const near = DF.clamp((1500 - foe.d) / 500, 0, 1);
          wx = DF.clamp(foe.dx * 0.32, -w * 0.17 / zoom, w * 0.17 / zoom) * near;
          wy = DF.clamp(foe.dy * 0.36, -h * 0.17 / zoom, h * 0.17 / zoom) * near;
          const fit = Math.min((w * 0.62) / (Math.abs(foe.dx) + 160), (h * 0.56) / (Math.abs(foe.dy) + 160));
          zoom = DF.clamp(fit, zoom * (1 - 0.24 * near), zoom);
        }
        const ls = 1 - Math.pow(0.12, dt);
        camState.lx += (wx - camState.lx) * ls; camState.ly += (wy - camState.ly) * ls;
        tx = p.x + p.vx * 0.42 + camState.lx; ty = p.y + p.vy * 0.25 - 40 + camState.ly;
        // zem držet v záběru (orientace), dokud tím letoun nevytlačíme k ukazatelům nahoře;
        // je-li nepřítel nad námi, má přednost výhled vzhůru
        const up = DF.clamp(-camState.ly * zoom / (h * 0.12), 0, 1);
        const groundTy = DF.terrain(p.x) - (h * 0.32) / zoom;
        const maxLow = p.y + (h * (0.15 - 0.15 * up)) / zoom;
        ty = Math.max(ty, Math.min(groundTy, maxLow));
      }
    }
    // země nesmí zmizet z obrazu
    ty = Math.min(ty, 100 - h / (2 * zoom));
    camState.tx = tx; camState.ty = ty;
    if (!S.camInit) { camState.lx = camState.ly = 0; R.snapCamera(tx, ty, zoom); S.camInit = true; }
    else R.setCamera(tx, ty, zoom, dt);
    if (!S.local) { // vlastní letoun nikdy pod ukazateli
      const p = g.humanPlane(S.viewSlots[0]);
      if (p && p.st === 'fly') R.keepInView(p.y, DF.Hud.topHeight() + 30, h - 50);
    }
  }

  // nejbližší letící nepřítel do vzdálenosti max: { p, d, dx, dy } | null
  function nearestFoe(g, me, max) {
    let best = null, bd = max;
    for (const q of g.planes) {
      if (q.st !== 'fly' || q.side === me.side) continue;
      const ex = DF.dx(me.x, q.x), ey = q.y - me.y, d = Math.hypot(ex, ey);
      if (d < bd) { bd = d; best = { p: q, d, dx: ex, dy: ey }; }
    }
    return best;
  }

  function pauseMenu() {
    ui(`<h2>${t('pause.title')}</h2>${S.mode === 'online' ? `<p class="sub">${t('pause.online')}</p>` : ''}<div class="btns"><button class="primary" data-act="resume">${t('pause.resume')}</button><button data-act="quit">${t('pause.quit')}</button></div>${sndSeg('pause')}`, { noFocus: true });
  }

  function showOver(g) {
    S.state = 'over';
    const online = !!g.cfg.online;
    const me = S.viewSlots[0];
    let html;
    if (g.mode === 'bots') {
      const last = S.level >= DF.LEVELS.length - 1;
      const score = g.slots[0].score || 0;
      const prevBest = bestScore(S.era, S.level);
      if (score > prevBest) setBest(S.era, S.level, score);
      const scoreLine = `<p class="score-line">${t('over.score', { n: score })}${score > prevBest && prevBest ? t('over.newBest') : prevBest ? t('over.best', { n: prevBest }) : ''}</p>`;
      // vedlejší cíle: získaný bonus a co se nepovedlo
      const vars = { target: DF.targetName('airship', S.era) };
      const bonusLine = g.over.win ? (g.over.bonus ? `<p class="sub">${t('over.bonus', { n: g.over.bonus })}</p>` : '') + (g.over.lost || []).map((k) => `<p class="sub">${t('goal.lost.' + k, vars)}</p>`).join('') : '';
      if (g.over.win) {
        setProg(S.era, Math.max(prog(S.era), S.level + 1));
        html = `<div class="big win">${t(last ? 'over.victory' : 'over.done')}</div><p class="sub">${t(last ? 'over.allDone' : (g.over.lost || []).includes('scout') ? 'goal.lost.scout' : 'over.targets')}</p>${(g.over.lost || []).includes('scout') ? '' : bonusLine}${scoreLine}
        <div class="btns">${last ? '' : `<button class="primary" data-act="next">${t('over.next')}</button>`}<button data-act="retry">${t('over.again')}</button><button data-act="levels">${t('over.levels')}</button><button class="ghost" data-act="quit">${t('btn.mainMenu')}</button></div>`;
      } else {
        html = `<div class="big lose">${t('over.lost')}</div><p class="sub">${t('over.noPlanes')}</p>${scoreLine}
        <div class="btns"><button class="primary" data-act="retry">${t('over.retry')}</button><button data-act="levels">${t('over.levels')}</button><button class="ghost" data-act="quit">${t('btn.mainMenu')}</button></div>`;
      }
    } else {
      const w = g.over.winner;
      const a = g.slots[0].kills, b = g.slots[1].kills;
      const draw = !!g.over.draw;
      let head;
      if (draw) head = t('over.draw');
      else if (S.local) head = t('over.pWins', { n: w + 1 });
      else head = t(w === me ? 'over.youWin' : 'over.youLose');
      html = `<div class="big ${draw || S.local || w === me ? 'win' : 'lose'}">${head}</div><p class="sub">${t('over.duel', { a, b })}</p>
        <div class="btns">${online && S.role === 'guest' ? `<p>${t('over.waitRematch')}</p>` : `<button class="primary" data-act="retry">${t('over.rematch')}</button>`}<button class="ghost" data-act="quit">${t('btn.mainMenu')}</button></div>`;
    }
    ui(html, { cls: '', noFocus: true });
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || (e.target && e.target.tagName === 'INPUT')) return;
    if (e.code === 'KeyM') DF.Audio.toggleMute(); else if (e.code === 'KeyN') DF.Audio.toggleMusic(); else return;
    // otevřená obrazovka s vypínači ukáže nový stav
    const b = $ui.querySelector('[data-act="setSnd"]');
    if (b) { if (b.dataset.then === 'pause') pauseMenu(); else controls(); }
  });

  // ------------------------------------------------------------ automatický start pro testy: ?auto=bots&era=1&level=0&plane=camel
  function boot() {
    const q = new URLSearchParams(location.search);
    if (q.get('auto')) {
      const era = +(q.get('era') || 1);
      S.era = era;
      const type = q.get('plane') || DF.PLAYER_CHOICES[era][0][0];
      if (q.get('auto') === 'bots') { S.mode = 'bots'; S.types[0] = type; S.level = +(q.get('level') || 0); if (DF.DIFFS.includes(q.get('diff'))) S.diff = q.get('diff'); startGame({ mode: 'bots', era, level: S.level, diff: S.diff, players: [{ type }] }); }
      else { S.mode = 'local'; startGame({ mode: 'versus', era, target: 3, players: [{ type }, { type: q.get('plane2') || DF.PLAYER_CHOICES[era][1][0] }], theme: q.get('theme') || 'day' }); }
      return;
    }
    mainMenu();
  }
  boot();
  requestAnimationFrame(frame);
})();
