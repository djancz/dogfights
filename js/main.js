/* Dogfights – hlavní řízení: menu, herní smyčka, lokální a online režim */
(function () {
  const DF = window.DF;
  const R = DF.Render, PLANES = DF.PLANES;
  const $ui = document.getElementById('ui');
  const $hint = document.getElementById('hint');
  const canvas = document.getElementById('c');
  R.init(canvas);
  // menu a řádek s nápovědou rostou na velkých oknech stejně jako HUD
  const fitUi = () => document.documentElement.style.setProperty('--ui', Math.max(1, DF.Hud.scale()).toFixed(3));
  window.addEventListener('resize', () => { R.resize(); fitUi(); });
  fitUi();

  const S = {
    state: 'menu', // menu | play | pause | over
    mode: null, // bots | local | online
    era: 1, level: 0, target: 5, diff: 'normal',
    wings: 0, // souboj: wingmani každého hráče
    surv: false, front: false, orders: 0, // místo mise kampaně Přežití, Bitva o frontu, nebo semínko zvláštních rozkazů
    coop: false, // víc hráčů: spolu proti botům místo souboje
    types: [null, null], // zvolená letadla pro sloty
    paints: [DF.Progress.paint(), 'std'], // jejich zbarvení; druhé jen pro hráče 2 u jedné klávesnice
    role: null, // online: host | guest
    code: '', nick: '', // kód místnosti a jméno, pod kterým hráče vidí ostatní
    crew: new DF.Crew(), // hostitel: připojení hosté
    guestType: null, seats: null, you: 0, busy: false, // host: jeho letoun, kdo je v místnosti a kde v seznamu je on; busy = hostitel zrovna hraje
    game: null, viewSlots: [0], local: false,
    overShown: false, camInit: false, lastSnap: 0, netAcc: 0,
    scene: null, // hostitel: krajina příští hry { theme, land, seed }
    next: null, // host: hostitel už ohlásil další hru { chosen }
    tape: null, film: null, filmed: false, filmOn: true, // nahrávka posledních vteřin, právě běžící záběr, už byl, má se přehrávat sám?
    tally: [0, 0], // vyhrané souboje hráčů od poslední volby cíle
  };
  window.__df = S;

  const t = DF.t;
  const Pr = DF.Progress;
  const ERAS = [1, 2, 3];
  const any = (a) => a[Math.floor(Math.random() * a.length)]; // náhodný prvek

  try { const v = localStorage.getItem('df_diff'); if (DF.DIFFS.includes(v)) S.diff = v; } catch (e) { /* nic */ }

  try { S.nick = DF.Crew.cleanName(localStorage.getItem('df_name')); } catch (e) { /* nic */ }
  try { S.filmOn = localStorage.getItem('df_film') !== '0'; } catch (e) { /* nic */ }

  // ------------------------------------------------------------ pozadí menu: souboj botů bez zvuku
  let demo = { planes: [], turrets: [], bullets: [], bombs: [], slots: [], events: [] }; // než se připraví krajina
  const DEMO_LOW = -430; // tak nízko kamera začíná, aby byla vidět krajina; za bojem vystoupá jen kousek, dokud je aspoň někdo v obraze
  function initDemo(era, theme) {
    const ch = DF.PLAYER_CHOICES[era];
    demo = new DF.Game({ mode: 'versus', era, theme, target: 1e9, wings: 2, seed: randSeed(), players: [{ type: any(ch[0]) }, { type: any(ch[1]) }] });
  }
  function updateDemo(dt) {
    if (!demo.step) return;
    demo.step(Math.min(dt, 1 / 30), demo.slots.map((sl, i) => { const p = demo.humanPlane(i); if (!p || p.st !== 'fly') return {}; p.skill = 0.6; return DF.botControl(demo, p, dt); }));
    R.consumeEvents(demo, null, true);
    // kamera pomalu sleduje střed boje a pouští ho střídavě vlevo a vpravo vedle panelu
    let x = 0, y = 0, n = 0, seen = false; const z = R.baseZoom() * 0.86, high = -640, top = high - R.size().h / 2 / z + 40, side = Math.sin(demo.t * 0.13) * 0.32 * R.size().w / z, c = DF.wrapX(R.cam.x + side);
    for (const p of demo.planes) if (p.st === 'fly') { const d = DF.dx(c, p.x); if (Math.abs(d) < 2600) { x += d; y += p.y; n++; if (p.y > top) seen = true; } }
    R.setCamera(DF.wrapX(R.cam.x + (n ? x / n : 0) * Math.min(1, dt * 14)), n ? R.cam.y + (DF.clamp(y / n + 140, seen ? high : -2400, DEMO_LOW) - R.cam.y) * Math.min(1, dt * 9) : DEMO_LOW, z, dt);
  }
  // hlavní nabídka má při každém načtení stránky jinou krajinu a denní dobu
  const MENU = any([{ theme: 'day', land: 'fields' }, { theme: 'day', land: 'desert' }, { theme: 'day', land: 'isles' }, { theme: 'sunset', land: 'autumn' }, { theme: 'day', land: 'autumn' }]);
  // Příprava krajiny trvá asi půl sekundy: nejdřív ukázat obrazovku menu, krajinu dopočítat hned po ní.
  let bgJob = 0;
  function setBackgroundLater(...a) {
    const id = ++bgJob;
    requestAnimationFrame(() => setTimeout(() => { if (id === bgJob && S.state === 'menu') setBackground(...a); }));
  }
  // cfg = nastavení hry, která se chystá: ukáže její krajinu a denní dobu
  function setBackground(era, cfg) {
    const theme = cfg ? DF.gameTheme(cfg) : MENU.theme;
    bgJob++;
    R.setViews(1);
    initDemo(era, theme); // nastaví i krajinu podle semínka souboje, proto první
    if (cfg) DF.gameTerrain(cfg); else DF.setTerrain(0, null, null, MENU.land);
    R.setScene(era, theme);
    R.snapCamera(4100, DEMO_LOW, R.baseZoom() * 0.86);
  }
  // Připravit krajinu další hry: v nabídce ji rovnou ukázat, pod výsledkem jen nakreslit do zásoby.
  // Online tak po startu nikdo nečeká, zatímco druhý už letí.
  let nextJob = 0;
  function prepareNext(cfg) {
    const id = ++nextJob;
    if (!cfg) return;
    if (S.state === 'menu') setBackgroundLater(cfg.era, cfg);
    else setTimeout(() => { if (id === nextJob && S.state === 'over') R.prepare(cfg); }, 400);
  }

  // ------------------------------------------------------------ UI pomocníci
  const bindActs = (root) => root.querySelectorAll('[data-act]').forEach((el) => {
    el.addEventListener('click', () => { DF.Audio.resume(); DF.Audio.click(); acts[el.dataset.act](el.dataset); });
    // karty (éra, letadlo) nejsou <button> – ovladatelné i klávesnicí
    if (el.tagName !== 'BUTTON') {
      el.tabIndex = 0; el.setAttribute('role', 'button');
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
    }
  });
  function ui(html, opts) {
    $ui.innerHTML = `<div class="panel ${(opts && opts.cls) || ''}">${html}</div>`;
    $ui.querySelectorAll('canvas[data-plane]').forEach((c) => {
      const g = c.getContext('2d');
      c.width = 300; c.height = 152;
      g.fillStyle = 'rgba(0,0,0,0)';
      DF.drawPlaneIcon(g, c.dataset.plane, 150, 78, 150, c.dataset.paint);
    });
    bindActs($ui);
    // výchozí fokus pro klávesnici / gamepad (pole pro kód má vlastní autofocus)
    // výsledek a pauza bez automatického fokusu: držený Enter/mezerník ke střelbě by jinak hned spustil odvetu
    if ($ui.querySelector('[data-act="back"], [data-act="levels"], [data-act="leaveOnline"], [data-act="mainMenu"], [data-act="quit"]')) guardBack(); // je kam se vrátit
    if (!(opts && opts.noFocus) && !$ui.querySelector('input')) { const f = mainChoice() || focusables()[0]; if (f) f.focus({ preventScroll: true }); }
  }
  // hlavní volba obrazovky: výslovně označená, jinak první zvýrazněné tlačítko
  const mainChoice = () => $ui.querySelector('[data-main]') || $ui.querySelector('button.primary:not([disabled])');
  const focusables = () => [...$ui.querySelectorAll('[data-act]:not([disabled]), input')];
  // prostorová navigace šipkami / d-padem: nejbližší prvek v daném směru
  function moveFocus(dir) {
    const list = focusables();
    if (!list.length) return;
    const cur = document.activeElement;
    if (!cur || !list.includes(cur)) { list[0].focus({ preventScroll: true }); return; }
    const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    const gap = (a0, a1, b0, b1) => Math.max(0, a0 - b1, b0 - a1); // mezera mezi úseky, 0 = překrývají se
    let best = null, bs = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), ex = r.left + r.width / 2 - cx, ey = r.top + r.height / 2 - cy;
      const along = ex * dir[0] + ey * dir[1];
      if (along <= 4) continue;
      const side = dir[0] ? gap(c.top, c.bottom, r.top, r.bottom) : gap(c.left, c.right, r.left, r.right), off = Math.abs(ex * dir[1] - ey * dir[0]);
      const sc = along + side * (dir[0] ? 3 : 0.5) + off * 0.02; // nahoru a dolů má přednost nejbližší řada
      if (sc < bs) { bs = sc; best = el; }
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); } // v nízkém okně panel doscroluje
    else if (dir[1]) $ui.firstChild.scrollBy({ top: dir[1] * 110, behavior: 'smooth' }); // dál už nic není: aspoň posunout dlouhý panel (deník)
  }
  // gamepad v menu / pauze / výsledcích: d-pad a páčka posouvají fokus, A potvrdí, Start = hlavní volba, B = zpět
  // vrací true, pokud se něco aktivovalo
  function menuPad() {
    const a = DF.Input.pollMenu();
    if (!a) return false;
    if (a.nav) { moveFocus(a.nav); return false; }
    let el = null;
    if (a.k === 'b') el = $ui.querySelector('[data-act="back"], [data-act="levels"].ghost, [data-act="mainMenu"], [data-act="leaveOnline"]');
    else if (a.k === 'a' && document.activeElement && focusables().includes(document.activeElement) && document.activeElement.tagName !== 'INPUT') el = document.activeElement;
    else el = mainChoice() || (focusables().includes(document.activeElement) ? document.activeElement : $ui.querySelector('button:not([disabled])'));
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

  // Karta letounu: vlastnosti se srovnávají v rámci éry (nejslabší = krátký proužek); co mají všechny stejné, se neukazuje.
  const STATS = [['speed', 'vmax'], ['agility', 'turn'], ['armor', 'hp'], ['bombs', 'bombs'], ['missiles', 'missiles']];
  function planeCard(type, act, paint) {
    const sp = PLANES[type], all = [0, 1].flatMap((s) => DF.PLAYER_CHOICES[sp.era][s]).map((id) => PLANES[id]);
    const stats = STATS.map(([k, f]) => {
      const v = all.map((q) => q[f] || 0), lo = Math.min(...v), hi = Math.max(...v);
      return lo === hi ? '' : `<div class="stat${k === 'bombs' || k === 'missiles' ? ' load' : ''}"><span>${t('stat.' + k)}</span>${bar(0.18 + 0.82 * ((sp[f] || 0) - lo) / (hi - lo), 1)}</div>`;
    }).join('');
    return `<div class="card plane-card" data-act="${act}" data-type="${type}">
      <canvas data-plane="${type}" data-paint="${paint}"></canvas>
      <div class="info"><b>${sp.name}</b>${stats}</div>
      <p>${t('about.' + type)}</p>
    </div>`;
  }

  // přepínač jazyka (segment English | Čeština); data-then = obrazovka, která se po přepnutí vykreslí znovu
  const langSeg = (then) => `<div class="row seg lang">${['en', 'cs'].map((l) =>
    `<button class="${DF.lang === l ? 'primary' : ''}" data-act="setLang" data-l="${l}" data-then="${then}">${t('lang.' + l)}</button>`).join('')}</div>`;

  // hlasitost zvuku a hudby, otřesy obrazu, záběr po konci hry; data-then = obrazovka k překreslení
  const volText = (k) => { const v = DF.Audio.volume(k); return v ? v + ' %' : t('snd.off'); };
  const sndSeg = (then) => `<div class="row seg snd">
    <button data-act="setSnd" data-w="sound" data-then="${then}">${t('snd.sound')}: ${volText('sound')}</button>
    <button data-act="setSnd" data-w="music" data-then="${then}">${t('snd.music')}: ${volText('music')}</button>
    <button data-act="setSnd" data-w="shake" data-then="${then}">${t('snd.shake')}: ${t(R.calm() ? 'snd.off' : 'snd.on')}</button>
    <button data-act="setSnd" data-w="film" data-then="${then}">${t('snd.film')}: ${t(S.filmOn ? 'snd.on' : 'snd.off')}</button></div>`;

  // automatická střelba při dotykovém ovládání
  const autoSeg = (then) => `<div class="row seg snd"><button data-act="setAuto" data-then="${then}">${t('ctl.auto')}: ${t(DF.Touch.auto ? 'snd.on' : 'snd.off')}</button></div>`;

  // volba ovládání; data-then = obrazovka k překreslení
  const CTRL = { rot: 'Rot', pilot: 'Pilot', mouse: 'Mouse' }; // přípona textů pro daný režim
  const ctrlSeg = (then) => `<div class="row seg ctrl">${Object.keys(CTRL).map((m) =>
    `<button class="${DF.Input.ctrl === m ? 'primary' : ''}" data-act="setCtrl" data-m="${m}" data-then="${then}">${t('ctl.' + m)}</button>`).join('')}</div>`;

  // ------------------------------------------------------------ obrazovky
  // úplný nováček: nic neodlétal ani neprošel výcvikem
  const isFresh = () => !Pr.trained() && !ERAS.some((e) => Pr.done(e));
  // kde hráč naposledy létal kampaň: { era, type }
  const lastFlight = () => {
    let q = ''; try { q = localStorage.getItem('df_last') || ''; } catch (e) { /* nic */ }
    const [era, type] = q.split('|'), left = (n) => Pr.done(n) < DF.LEVELS.length;
    if (ERAS.includes(+era) && left(+era) && [0, 1].some((s) => DF.PLAYER_CHOICES[era][s].includes(type))) return { era: +era, type };
    const e = ERAS.find((n) => Pr.done(n) && left(n)) || ERAS.find(left) || 1; // dokončená éra: nabídnout rozehranou, pak první nedohranou
    return { era: e, type: DF.PLAYER_CHOICES[e][0][0] };
  };
  // hlavní tlačítko nabídky: rovnou výcvik, nebo další mise
  function goButton() {
    const { era, type } = lastFlight(), done = Pr.done(era);
    if (isFresh()) return `<button class="primary" data-act="learn">${t('menu.learn')}<small>${t('tr.name')} · ${PLANES.camel.name}</small></button>`;
    if (done >= DF.LEVELS.length) return '';
    return `<button class="primary" data-act="goOn">${t(done ? 'menu.goOn' : 'menu.first')}<small>${done + 1}. ${DF.levelName(done)} · ${PLANES[type].name}</small><small class="goal">${DF.levelGoal(done, era)}</small></button>`;
  }
  // rozkaz dne, dokud není splněný; nabízí se hráči, který už má za sebou pár misí
  function dailyButton() {
    if (Pr.dayDone() || ERAS.reduce((n, e) => n + Pr.done(e), 0) < 3) return '';
    const { era } = lastFlight(), lv = DF.orders(DF.today(), era), [k, n] = lv.parts[0] || ['foes', lv.foes];
    return `<button data-act="daily">${t('menu.daily')}<small>${DF.ordersName(DF.today())}</small><small class="goal">${t('ord.' + k, { n, era })}</small></button>`;
  }

  // zbarvení, které přijde s hodností i
  const nextPaint = (i) => Object.entries(DF.PAINTS).filter(([, q]) => q.rank === i && q.col).map(([id, q]) => `<u class="dye" title="${t('rank.paint', { paint: t('paint.' + id) })}" style="background:linear-gradient(160deg, ${q.col.body} 48%, ${q.col.under} 52%)"></u>`).join('');
  function mainMenu() {
    stopFilm(); S.state = 'menu'; S.game = null; S.tally = [0, 0];
    setBackground(S.era);
    $hint.textContent = '';
    const rk = Pr.rank(), go = goButton();
    ui(`<h1>DOGFIGHTS<small>${t('menu.subtitle')}</small></h1>
      <div class="rank" title="${t('rank.how')}"><b>${t('rank.' + rk.i)}</b><i><em style="width:${Math.round(100 * rk.k)}%"></em></i><span>${rk.next ? t('rank.next', { rank: t('rank.' + (rk.i + 1)), n: rk.next }) : t('rank.top')}</span>${nextPaint(rk.i + 1)}</div>
      <div class="btns">
        ${go}${dailyButton()}<button ${go ? '' : 'class="primary" '}data-act="pickEra" data-mode="bots">${t('menu.bots')}</button>
        <button data-act="pickEra" data-mode="local">${t('menu.local')}</button>
        <button data-act="pickEra" data-mode="online">${t('menu.online')}</button>
        <div class="pair"><button class="ghost" data-act="logbook">${t('menu.logbook')}</button><button class="ghost" data-act="controls">${t('menu.controls')}</button></div>
      </div>
      ${langSeg('mainMenu')}`);
  }

  function controls() {
    const ctrl = DF.Input.ctrl, rot = ctrl !== 'pilot', mouse = ctrl === 'mouse';
    const k = (...a) => a.map((x) => `<kbd>${x}</kbd>`).join('');
    const sp = t('key.space'), or = t('ctl.or');
    const twice = (s) => `<td>${s}</td><td>${s}</td>`; // myší hraje i hráč 1 u jedné klávesnice
    const rows = mouse
      ? `<tr><td>${t('ctl.aim')}</td>${twice(k(t('key.mouse')))}<td>${k('↑', '↓')}</td></tr>
         <tr><td>${t('ctl.throttle')}</td>${twice(`${k(t('key.wheel'))} / ${k('W', 'S')}`)}<td>${k('→', '←')}</td></tr>
         <tr><td>${t('ctl.fire')}</td>${twice(`${k(t('key.lmb'))} / ${k(sp)}`)}<td>${k('Enter')}</td></tr>
         <tr><td>${t('ctl.bomb')}</td>${twice(`${k(t('key.rmb'))} / ${k('E')}`)}<td>${k('/')}</td></tr>`
      : rot
      ? `<tr><td>${t('ctl.turn')}</td><td>${k('↑', '↓')} ${or} ${k('W', 'S')}</td><td>${k('W', 'S')}</td><td>${k('↑', '↓')}</td></tr>
         <tr><td>${t('ctl.throttle')}</td><td>${k('→', '←')} ${or} ${k('D', 'A')}</td><td>${k('D', 'A')}</td><td>${k('→', '←')}</td></tr>
         <tr><td>${t('ctl.fire')}</td><td>${k(sp)} / ${k('F')}</td><td>${k('F')} / ${k(sp)}</td><td>${k('Enter')}</td></tr>
         <tr><td>${t('ctl.bomb')}</td><td>${k('E')} / ${k('Shift')}</td><td>${k('E')}</td><td>${k('/')}</td></tr>`
      : `<tr><td>${t('ctl.pitch')}</td><td>${k('W', 'S')} ${or} ${k('↑', '↓')}</td><td>${k('W', 'S')}</td><td>${k('↑', '↓')}</td></tr>
         <tr><td>${t('ctl.throttle')}</td><td>${k('D', 'A')} ${or} ${k('→', '←')}</td><td>${k('D', 'A')}</td><td>${k('→', '←')}</td></tr>
         <tr><td>${t('ctl.fire')}</td><td>${k(sp)} / ${k('F')}</td><td>${k('F')} / ${k(sp)}</td><td>${k('Enter')}</td></tr>
         <tr><td>${t('ctl.bomb')}</td><td>${k('E')} / ${k('B')}</td><td>${k('E')}</td><td>${k('/')}</td></tr>
         <tr><td>${t('ctl.flip')}</td><td>${k('Q')} / ${k('Shift')}</td><td>${k('Q')}</td><td>${t('ctl.rshift', { k: k('Shift') })}</td></tr>`;
    const notes = t('ctl.notes').split('|'), opts = `<div class="opts">${sndSeg('controls')}${langSeg('controls')}</div>
      <div class="btns"><button data-act="mainMenu">${t('btn.back')}</button></div>`;
    const list = (a) => `<div class="notes">${a.map((s) => `<p>${s}</p>`).join('')}</div>`;
    if (DF.Touch.on) { // na telefonu tlačítka na obrazovce místo kláves
      const b = t('ctl.touch').split('|');
      ui(`<h2>${t('ctl.title')}</h2><p class="sub">${t('ctl.touchDesc')}</p>
        <div class="touch-keys">${b.map((s, i) => (i % 2 ? '' : `<span><kbd>${s}</kbd> ${b[i + 1]}</span>`)).join('')}</div>
        <p class="sub">${t('ctl.touchAces')}<br>${t('ctl.autoDesc')}</p>${list(notes.slice(1))}${opts.replace('<div class="opts">', '<div class="opts">' + autoSeg('controls'))}`, { cls: 'controls' });
      return;
    }
    ui(`<h2>${t('ctl.title')}</h2>
      ${ctrlSeg('controls')}
      <p class="sub">${t(`ctl.${ctrl}Desc`)}</p>
      <table class="keys">
        <tr><th></th><th>${t('ctl.colSingle')}</th><th>${t('ctl.colP1')}</th><th>${t('ctl.colP2')}</th></tr>
        ${rows}
        <tr><td>${t('ctl.aces')}</td><td>${k('1', '2', '3', '4')}</td><td>${k('1', '2', '3', '4')}</td><td>${k('Num 1–4')} / ${k('7–0')}</td></tr>
        <tr><td>${t('ctl.missile')}</td>${twice(`${mouse ? k(t('key.mmb')) + ' / ' : ''}${k('R')}`)}<td>${k("'")}</td></tr>
        <tr><td>${t('ctl.flare')}</td><td>${k('C')}</td><td>${k('C')}</td><td>${k(';')}</td></tr>
        <tr><td>${t('ctl.ab')}</td><td>${k('Z')} ${t('ctl.hold')}</td><td>${k('Z')}</td><td>${k('Num 0')} / ${k('AltGr')}</td></tr>
        <tr><td>${t('ctl.pause')}</td><td colspan="3">${k('Esc')} / ${k('M')} / ${k('N')}</td></tr>
      </table>
      ${list([t('ctl.pad', { stick: t(rot ? 'ctl.padRot' : 'ctl.padPilot') }), ...notes])}${opts}`, { cls: 'controls' });
  }

  // deník pilota: součty, rekordy a galerie nepřátelských es
  function logbook() {
    const o = Pr.log(), rk = Pr.rank(), hrs = Math.floor(o.time / 3600), min = Math.floor(o.time / 60) % 60;
    const rows = [['flights', o.flights], ['time', t('log.hm', { h: hrs, m: min })], ['kills', o.kills], ['lost', o.lost], ['acc', o.shots ? Math.round(100 * o.hits / o.shots) + ' %' : '–'], ['combo', o.combo > 1 ? '×' + o.combo : '–'], ['score', o.score]];
    const era = (e) => {
      const got = Pr.aces(e), sv = Math.max(...DF.DIFFS.map((d) => Pr.survival(e, d).wave)), fr = Math.max(...DF.DIFFS.map((d) => Pr.front(e, d).share));
      return `<div class="log-era"><h3>${DF.eraName(e)}</h3><p class="sub">${t('lv.done', { n: Pr.done(e), total: DF.LEVELS.length })} · ${t('lv.medals', { n: Pr.eraMedals(e), total: 3 * DF.LEVELS.length })}${sv ? ' · ' + t('log.wave', { n: sv }) : ''}${fr ? ' · ' + t('log.front', { n: fr }) : ''}</p>
        <div class="aces">${DF.eraAces(e).map((id) => { const on = got.includes(id); return `<div class="ace${on ? ' on' : ''}"><canvas data-plane="${DF.rosterType(e, 1, 'ace')}" data-paint="${id}"></canvas><b>${on ? t('foe.' + id) : '?'}</b>${on ? `<span>${t('trait.' + DF.ACES[id].trait)}</span>` : ''}</div>`; }).join('')}</div></div>`;
    };
    const paint = Object.keys(DF.PAINTS).filter((id) => DF.PAINTS[id].rank > rk.i).sort((a, b) => DF.PAINTS[a].rank - DF.PAINTS[b].rank)[0]; // nejbližší zamčené zbarvení
    ui(`<h2>${t('menu.logbook')}</h2><p class="sub">${t('rank.' + rk.i)} · ${t('log.points', { n: rk.pts })}${paint ? ' · ' + t('log.paint', { paint: t('paint.' + paint), rank: t('rank.' + DF.PAINTS[paint].rank) }) : ''}<br>${t('log.unknown')}</p>
      <div class="log-sum">${rows.map(([k, v]) => `<div><b>${v}</b><span>${t('log.' + k, { n: o[k] })}</span></div>`).join('')}</div>
      ${[1, 2, 3].map(era).join('')}
      <div class="btns"><button class="ghost" data-act="mainMenu">${t('btn.back')}</button></div>`, { cls: 'logbook' });
  }

  function pickEra(d) {
    if (d && d.mode) S.mode = d.mode;
    const two = S.mode !== 'bots', coop = coopOn();
    ui(`<h2>${t('era.title')}</h2>
      ${two ? `<div class="row seg">${[0, 1].map((c) => `<button class="${coop === !!c ? 'primary' : ''}" data-act="setCoop" data-c="${c}">${t(c ? 'era.coop' : 'era.duel')}</button>`).join('')}</div>` : ''}
      <p class="sub">${t('era.sub.' + S.mode + (coop ? '.coop' : ''), { n: DF.LEVELS.length })}</p>
      <div class="row">
        ${[['1914 – 1918', 'camel'], ['1939 – 1945', 'spit'], ['1990 – ' + (DF.lang === 'cs' ? 'dnes' : 'today'), 'f16']].map(([years, type], i) => `<div class="card era-card" data-act="era" data-era="${i + 1}"${i + 1 === S.era ? ' data-main' : ''}><h3>${years}</h3><canvas data-plane="${type}" data-paint="std"></canvas><b>${t(`era.${i + 1}.kind`)}</b>${t(`era.${i + 1}.desc`)}${S.mode === 'bots' ? `<p>${t('lv.done', { n: Pr.done(i + 1), total: DF.LEVELS.length })}</p>` : ''}</div>`).join('')}
      </div>
      <div class="btns"><button class="ghost" data-act="mainMenu">${t('btn.back')}</button></div>`);
  }

  function pickPlane(slot, sideLock) {
    S.pickSlot = slot; S.pickLock = sideLock;
    const era = S.era, paint = S.paints[paintSlot()];
    let list;
    if (sideLock != null) list = DF.PLAYER_CHOICES[era][sideLock];
    else list = [...DF.PLAYER_CHOICES[era][0], ...DF.PLAYER_CHOICES[era][1]];
    const title = S.mode === 'local' ? t(slot === 0 ? 'plane.pickP1' : S.coop ? 'plane.pickMate' : 'plane.pickP2') : t('plane.pick');
    ui(`<h2>${title}</h2><p class="sub">${DF.eraName(era)}${sideLock != null ? ' – ' + DF.sideName(era, sideLock) : ''}</p>
      <div class="row${list.length > 4 ? ' many' : ''}">${list.map((t) => planeCard(t, 'plane', paint)).join('')}</div>
      <div class="paints"><span>${t('paint.title')}</span>${Object.entries(DF.PAINTS).map(([id, q]) => {
        const open = Pr.paintOpen(id), c = q.col, name = t('paint.' + id);
        const tip = open ? name : t('paint.locked', { paint: name, rank: t('rank.' + q.rank) });
        return `<button data-act="paint" data-p="${id}" class="sw${paint === id ? ' on' : ''}" title="${tip}" aria-label="${tip}" ${open ? '' : 'disabled'} style="background:${c ? `linear-gradient(160deg, ${c.body} 48%, ${c.under} 52%)` : 'linear-gradient(160deg, #6e7a52 48%, #c9cdb8 52%)'}">${open ? '' : '🔒'}</button>`;
      }).join('')}<em>${t('paint.' + paint)}</em></div>
      <div class="btns"><button class="ghost" data-act="back">${t('btn.back')}</button></div>`);
  }

  // tři kolečka: získané medaile mise
  const medalDots = (mask) => `<span class="mds">${Pr.MEDALS.map((k, i) => `<i class="md${mask >> i & 1 ? ' on' : ''}" title="${t('medal.' + k)}"></i>`).join('')}</span>`;

  function levelSelect() {
    const coop = coopOn(), n = crewSize(), done = Pr.done(S.era), sv = Pr.survival(S.era, S.diff, n), fr = Pr.front(S.era, S.diff, n);
    const fresh = !coop && isFresh(); // nabídnout nejdřív výcvik
    const buttons = DF.LEVELS.map((l, i) => {
      const locked = i > done;
      return `<button ${locked ? 'disabled' : ''} class="${i < done ? 'done' : ''}" ${i === Math.min(done, DF.LEVELS.length - 1) && !fresh ? 'data-main' : ''} data-act="level" data-level="${i}"${locked ? '' : ` title="${DF.levelGoal(i, S.era)}"`}><b>${i + 1}</b>${locked ? '🔒' : DF.levelName(i)}<small>${i < done && !coop ? medalDots(Pr.medals(S.era, i)) : ''}</small></button>`;
    }).join('');
    ui(`<h2>${t('lv.title')}</h2><p class="sub">${DF.eraName(S.era)} · ${PLANES[S.types[0]].name}${coop && S.mode === 'local' ? ' + ' + PLANES[S.types[1]].name : ''} · ${t('lv.done', { n: done, total: DF.LEVELS.length })} · ${coop ? t('lv.coop') : t('lv.medals', { n: Pr.eraMedals(S.era), total: 3 * DF.LEVELS.length })}</p>
      <div class="row seg">${DF.DIFFS.map((d) => `<button class="${S.diff === d ? 'primary' : ''}" data-act="setDiff" data-d="${d}">${t('diff.' + d)}</button>`).join('')}</div>
      <p class="sub diff">${t('diff.desc.' + S.diff, { n: DF.DIFF[S.diff].lives + DF.coopLives(n) })}</p>
      <div class="lv">${buttons}</div>
      <div class="lv-extra">
        ${coop ? '' : `<button data-act="training" ${fresh ? 'class="primary" data-main' : ''}><b>${t('tr.name')}</b><small>${t(fresh ? 'tr.start' : 'tr.desc')}</small></button>`}
        <button data-act="orders"><b>${t('ord.name')}</b><small>${t(Pr.dayDone() ? 'ord.done' : 'ord.desc')}</small></button>
        <button data-act="front"><b>${t('fr.name')}</b><small>${fr.share ? t('fr.best', { n: fr.share }) : t('fr.desc')}</small></button>
        <button data-act="survival"><b>${t('sv.name')}</b><small>${sv.wave ? t('sv.best', { n: sv.wave, s: sv.score }) : t('sv.desc')}</small></button>
      </div>
      <div class="btns"><button class="ghost" data-act="back">${t('btn.back')}</button></div>`, { cls: 'levels' });
  }

  // briefing mise před startem levelu
  let redraw = null; // jak znovu vypsat otevřený briefing, když se změní, kolik hráčů poletí
  function briefing(again) {
    redraw = briefing;
    S.orders = 0;
    const lv = DF.LEVELS[S.level];
    if (!again) setBackgroundLater(S.era, missionCfg());
    announce(true);
    const tip = levelTip();
    const coop = coopOn(), best = coop ? 0 : Pr.best(S.era, S.level, S.diff), need = Pr.needs(S.era, S.level);
    const extra = briefExtra(lv, coop);
    ui(`<div class="brief">
        <div class="brief-lv">${t('brief.mission', { n: S.level + 1, total: DF.LEVELS.length, era: DF.eraName(S.era) })}</div>
        <h2 class="brief-name">${DF.levelName(S.level)}</h2>
        <p class="brief-text">${DF.levelBrief(S.level, S.era)}</p>
        <hr>
        <h3>${t('brief.tip')}</h3>
        <p class="brief-tip">${tip}</p>
        ${extra.length ? `<p class="brief-tip brief-extra">${extra.join('<br>')}</p>` : ''}
        ${coop ? '' : `<p class="brief-medals">${medalDots(Pr.medals(S.era, S.level))} ${t('brief.medals', { time: mmss(need.time), acc: Math.round(need.acc * 100) })}</p>`}
        ${best ? `<p class="sub">${t('brief.best', { n: best })} · ${t('diff.' + S.diff)}</p>` : ''}
      </div>
      <div class="btns">${launchBtn()}<button class="ghost" data-act="levels">${t('btn.back')}</button></div>`, { cls: 'dark' });
  }
  const launchBtn = () => `<button class="primary" data-act="launch">${t(S.mode === 'online' ? (S.code ? 'on.start' : 'on.create') : 'brief.launch')}</button>`;

  // briefing zvláštního rozkazu: úkoly vypsané podle toho, z čeho se mise složila
  function ordersBriefing(again) {
    redraw = ordersBriefing;
    const lv = DF.orders(S.orders, S.era), coop = coopOn(), today = S.orders === DF.today(), best = today && !coop ? Pr.dayBest(S.era, S.diff, S.orders) : 0;
    if (!again) setBackgroundLater(S.era, missionCfg());
    announce(true);
    const extra = briefExtra(lv, coop);
    ui(`<div class="brief">
        <div class="brief-lv">${t(today ? 'ord.today' : 'ord.name')} · ${DF.eraName(S.era)}</div>
        <h2 class="brief-name">${DF.ordersName(S.orders)}</h2>
        ${orderTasks(lv, coop)}
        <hr>
        <p class="brief-tip">${t('ord.tier')}: ${'★'.repeat(lv.tier)}${'☆'.repeat(3 - lv.tier)} · ${t('diff.' + S.diff)}</p>
        ${extra.length ? `<p class="brief-tip brief-extra">${extra.join('<br>')}</p>` : ''}
        ${best ? `<p class="sub">${t('ord.best', { n: best })}</p>` : ''}
      </div>
      <div class="btns">${launchBtn()}${today ? '' : `<button data-act="orders">${t('ord.today')}</button>`}<button data-act="orders" data-other>${t('ord.other')}</button><button class="ghost" data-act="levels">${t('btn.back')}</button></div>`, { cls: 'dark' });
  }

  // Bitva o frontu: o co jde a co dělat
  const frontText = () => `<p class="brief-text">${t('fr.brief')}</p><ul class="brief-tasks">${t('fr.tasks').split('|').map((s) => `<li>${s}</li>`).join('')}</ul>`;
  function frontBriefing(again) {
    redraw = frontBriefing;
    const coop = coopOn(), best = Pr.front(S.era, S.diff, crewSize()), won = DF.DIFFS.some((d) => Pr.front(S.era, d).share > 50);
    if (!again) setBackgroundLater(S.era, missionCfg());
    announce(true);
    ui(`<div class="brief">
        <div class="brief-lv">${DF.eraName(S.era)} · ${t('diff.' + S.diff)}</div>
        <h2 class="brief-name">${t('fr.name')}</h2>
        ${frontText()}
        <p class="brief-tip brief-extra">${[t('fr.time', { n: DF.FRONT.time / 60 }), t('brief.planes', { n: DF.DIFF[S.diff].lives + DF.FRONT.spare + DF.coopLives(crewSize()) }), won || coop ? '' : t('fr.point'), best.share ? t('fr.best', { n: best.share }) : ''].filter(Boolean).join('<br>')}</p>
      </div>
      <div class="btns">${launchBtn()}<button class="ghost" data-act="levels">${t('btn.back')}</button></div>`, { cls: 'dark' });
  }

  function orderTasks(lv, coop) {
    const tasks = lv.parts.map(([k, n]) => t('ord.' + k, { n, era: S.era }));
    if (!lv.recon && !lv.strike) tasks.push(t('ord.foes', { n: lv.foes + (coop ? lv.waves.reduce((n, w, i) => n + DF.coopMore(lv, i, crewSize()), 0) : 0) })); // proti víc hráčům jich letí víc
    return `<ul class="brief-tasks">${tasks.map((s) => `<li>${s}</li>`).join('')}</ul>`;
  }

  // doplňky briefingu: vedlejší cíle za bonus, esa, wingman a zásoba letounů
  function briefExtra(lv, coop, diff) {
    const goals = [lv.scout && 'scout', lv.home && 'base', lv.airship && 'front', lv.escort && 'escort', lv.column && 'column', lv.city && 'city', lv.rescue && 'rescue'].filter(Boolean), lose = lv.column ? 'home' : lv.city ? 'city' : lv.rescue ? 'rescue' : '';
    const extra = goals.map((k) => t('brief.bonus', { n: DF.GOAL_BONUS }) + t('brief.goal.' + k, { era: S.era, keep: DF.CITY_KEEP }));
    if (lose) extra.unshift(t('brief.lose.' + lose));
    // která esa v misi přiletí
    const aces = lv.waves.flat().filter(([role]) => role === 'ace').map((q, i) => DF.eraAces(S.era)[lv.ace + i]);
    for (const id of aces) extra.push(t('brief.ace', { name: t('foe.' + id), trait: t('trait.' + DF.ACES[id].trait) }));
    const n = crewSize();
    if (coop) extra.push(t('brief.coop', { n }) + (lv.scout ? '' : ' ' + t('brief.coopMore', { n, all: DF.coopMore(lv, 1, n) }))); else if (lv.wing) extra.push(t('brief.wing'));
    if (coop && lv.recon) extra.push(t(lv.rescue ? 'brief.coopAirmen' : 'brief.coopPhotos'));
    if (lv.spare) extra.push(t('brief.planes', { n: DF.DIFF[diff || S.diff].lives + lv.spare + DF.coopLives(n) }));
    return extra;
  }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // co hostitel připravil: host to vidí, zatímco čeká na start
  function roomBrief(m) {
    if (!m) return '';
    if (!S.coop) return `<p class="sub"><b>${t('tgt.btn', { n: m.target })}${m.wings ? ' · ' + t('tgt.w' + m.wings) : ''}</b></p>`;
    const lv = m.survival || m.front ? null : m.orders ? DF.orders(m.orders, S.era, m.gen) : DF.levelFor(m.level, m.gen), extra = lv ? briefExtra(lv, true, m.diff) : [];
    return `<div class="brief">
        <div class="brief-lv">${lv && !m.orders ? t('brief.mission', { n: m.level + 1, total: DF.LEVELS.length, era: DF.eraName(S.era) }) : DF.eraName(S.era)} · ${t('diff.' + m.diff)}</div>
        <h2 class="brief-name">${lv && !m.orders ? DF.levelName(m.level) : roomName(m)}</h2>
        ${m.survival ? `<p class="brief-text">${t('sv.desc')}</p>` : m.front ? frontText() : m.orders ? orderTasks(lv, true) : `<p class="brief-text">${DF.levelBrief(m.level, S.era, m.gen)}</p>`}
        ${extra.length ? `<p class="brief-tip brief-extra">${extra.join('<br>')}</p>` : ''}
      </div>`;
  }

  const TARGETS = [3, 5, 10, 20]; // na kolik sestřelů se souboj hraje; dvacet je hlavně pro týmy
  function targetSelect() {
    ui(`<h2>${t('tgt.title')}</h2>
      <div class="row seg">${[0, 1, 2].map((n) => `<button class="${S.wings === n ? 'primary' : ''}" data-act="setWings" data-w="${n}">${t('tgt.w' + n)}</button>`).join('')}</div>
      <p class="sub">${t(S.wings ? 'tgt.subWings' : 'tgt.sub')}</p>
      <div class="row">${TARGETS.map((n) => `<button data-act="target" data-n="${n}"${n === 5 ? ' data-main' : ''}>${t('tgt.btn', { n })}</button>`).join('')}</div>
      <div class="btns"><button class="ghost" data-act="back">${t('btn.back')}</button></div>`);
  }

  function onlineHostLobby() {
    S.state = 'menu'; S.game = null;
    const moved = S.crew.balance(S.coop, mySide()); if (moved) invite(moved); // v souboji nezbyl soupeř
    announce(true); syncRoom(); // obtížnost nebo misi mohl hostitel mezitím změnit
    ui(`<h2>${t('on.room')}</h2>
      <p class="sub"><b>${DF.eraName(S.era)} · ${roomGame()}</b></p>
      <p class="sub">${t('on.giveCode')}</p>
      <div class="code">${S.code || '····'}</div>
      <p class="sub how">${atHome() ? t('on.localOnly') : `${t('on.howJoin', { host: location.host })} <button data-act="copyLink">${t('on.copyLink')}</button>`}</p>
      ${seatsHtml(roomSeats(), 0, true)}
      <p id="peerst">${roomState()}</p>
      <div class="btns"><button class="primary" data-act="onlineStart" ${canStart() ? '' : 'disabled'}>${t('on.start')}</button>${S.coop && S.code ? `<button data-act="levels">${t('over.levels')}</button>` : ''}<button class="ghost" data-act="leaveOnline">${t('on.cancel')}</button></div>`);
  }

  // stránka otevřená přes localhost: její adresa ostatním nefunguje
  const atHome = () => /^(localhost|127\.|\[::1\])/.test(location.host);
  const roomLink = () => `${location.protocol}//${location.host}${location.pathname || '/'}?room=${S.code}`;
  // pole pro jméno; vypsané jméno se hned uloží
  const nickField = () => `<label class="nick">${t('on.nick')} <input id="nick" type="text" maxlength="12" autocomplete="off" value="${S.nick}" placeholder="${t('on.nickHint')}"></label>`;
  function bindNick() {
    const inp = document.getElementById('nick');
    inp.addEventListener('input', () => { S.nick = DF.Crew.cleanName(inp.value); try { localStorage.setItem('df_name', S.nick); } catch (e) { /* nic */ } });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && S.role === 'guest') acts.join(); });
  }
  const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  function onlineJoinForm(msg) {
    ui(`<h2>${t('on.joinTitle')}</h2><p class="sub">${t('on.joinSub')}</p>
      <input id="code" type="text" maxlength="4" autocomplete="off" autofocus>
      ${nickField()}
      <div class="msg">${msg || ''}</div>
      <div class="btns"><button class="primary" data-act="join">${t('on.join')}</button><button class="ghost" data-act="mainMenu">${t('btn.back')}</button></div>`);
    const inp = document.getElementById('code');
    if (S.tried) inp.value = S.tried; // kód z odkazu, nebo ten, se kterým to nevyšlo
    bindNick(); (S.tried && !msg && !S.nick ? document.getElementById('nick') : inp).focus();
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') acts.join(); });
  }

  // Místa v místnosti: kdo sedí, s čím letí a v souboji i za koho. own = hostitel, může hráče přesunout nebo odebrat.
  function seatsHtml(seats, you, own) {
    const mine = seats[you] && seats[you].side;
    return `<div class="seats">${Array.from({ length: DF.MAX_PLAYERS }, (_, i) => {
      const q = seats[i];
      if (!q) return `<div class="seat free"><span>${t('on.free')}</span></div>`;
      const btns = !own || !i ? '' : `<i>${!S.coop && seats.length > 2 ? `<button data-act="swapTeam" data-i="${i}" title="${t('on.swap')}" aria-label="${t('on.swap')}">⇄</button>` : ''}<button data-act="kick" data-i="${i}" title="${t('on.kick')}" aria-label="${t('on.kick')}">✕</button></i>`;
      return `<div class="seat${S.coop ? '' : q.side === mine ? ' us' : ' them'}">${btns}<b>${q.name || t('who', { n: i + 1 })}${i === you ? ` (${t('film.you')})` : ''}</b>${q.type ? `<canvas data-plane="${q.type}" data-paint="${q.paint}"></canvas>` : ''}<span>${q.type ? PLANES[q.type].name : t('on.picking')}</span>${S.coop ? '' : `<small>${DF.sideName(S.era, q.side)}</small>`}</div>`;
    }).join('')}</div>`;
  }
  // co hostiteli brání začít, nebo jak velká hra bude
  function roomState() {
    const ready = S.crew.ready, wait = S.crew.guests.length - ready.length, old = oldGuest();
    if (!S.crew.guests.length) return t('on.waitPeer');
    if (old) return t(old.old || (ready.length > 1 && old.net < DF.Crew.NET) ? 'on.oldPageMany' : 'on.oldPage', { who: old.name || t('who', { n: S.crew.guests.indexOf(old) + 2 }) });
    if (!ready.length) return t('on.peerPicking', { n: wait });
    if (!S.coop && !S.crew.both(mySide())) return t('on.waitFoe');
    const uneven = !S.coop && S.crew.players(player(0), false).some((p) => p.extra);
    return t('on.peerReady', { n: ready.length + 1 }) + (uneven ? ' ' + t('on.uneven') : '') + (wait ? '<br>' + t('on.pickingMore') : '');
  }

  function onlineMenu() {
    ui(`<h2>${t('on.title')}</h2><p class="sub">${t('on.sub')}</p>
      ${nickField()}
      <div class="btns"><button class="primary" data-act="onlineHost">${t('on.create')}</button><button data-act="onlineJoinForm">${t('on.joinCode')}</button><button class="ghost" data-act="mainMenu">${t('btn.back')}</button></div>`);
    bindNick();
    const f = mainChoice(); if (f) f.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ akce
  const hist = [];
  const acts = {
    mainMenu() { leaveOnlineQuiet(); hist.length = 0; mainMenu(); },
    controls() { controls(); },
    logbook() { logbook(); },
    setCtrl(d) {
      DF.Input.setCtrl(d.m);
      if (d.then === 'pause') { pauseMenu(); setHint(S.game.cfg); } else controls();
      const b = $ui.querySelector(`[data-m="${d.m}"]`); if (b) b.focus({ preventScroll: true });
    },
    setAuto(d) { DF.Touch.setAuto(!DF.Touch.auto); if (d.then === 'pause') pauseMenu(); else controls(); },
    setSnd(d) {
      if (d.w === 'shake') R.setCalm(!R.calm());
      else if (d.w === 'film') { S.filmOn = !S.filmOn; try { localStorage.setItem('df_film', S.filmOn ? '1' : '0'); } catch (e) { /* nic */ } }
      else DF.Audio.cycleVolume(d.w);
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
      S.era = +d.era; setBackgroundLater(S.era);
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
        if (S.pickSlot === 0) { hist.push(() => pickPlane(0, null)); pickPlane(1, mateSide()); }
        else { hist.push(() => pickPlane(1, mateSide())); if (S.coop) levelSelect(); else targetSelect(); }
      } else if (S.mode === 'online') {
        if (S.role === 'guest') {
          S.guestType = tp; DF.Net.relay({ k: 'ready', type: tp, paint: S.paints[0], name: S.nick, gen: DF.GEN, net: DF.Crew.NET });
          guestWait();
        } else { hist.push(() => pickPlane(0, null)); if (S.coop) levelSelect(); else targetSelect(); }
      }
    },
    paint(d) {
      if (!Pr.paintOpen(d.p)) return;
      const slot = paintSlot();
      S.paints[slot] = d.p;
      if (slot === 0) Pr.setPaint(d.p);
      pickPlane(S.pickSlot, S.pickLock);
      const b = $ui.querySelector(`[data-p="${d.p}"]`); if (b) b.focus({ preventScroll: true });
    },
    setCoop(d) {
      S.coop = d.c === '1'; pickEra();
      const b = $ui.querySelector(`[data-c="${d.c}"]`); if (b) b.focus({ preventScroll: true });
    },
    setDiff(d) {
      S.diff = DF.DIFFS.includes(d.d) ? d.d : 'normal';
      try { localStorage.setItem('df_diff', S.diff); } catch (e) { /* nic */ }
      levelSelect();
      const b = $ui.querySelector(`[data-d="${S.diff}"]`); if (b) b.focus({ preventScroll: true });
    },
    level(d) { S.level = +d.level; S.surv = S.front = false; S.orders = 0; briefing(); },
    front() { S.surv = false; S.front = true; S.orders = 0; S.scene = null; frontBriefing(); },
    // rozkaz dne, nebo (data-other) jiný náhodný
    orders(d) { S.surv = S.front = false; S.orders = d.other == null ? DF.today() : 1 + randSeed(); S.state = 'menu'; S.game = null; ordersBriefing(); },
    launch() { S.surv = false; begin(); },
    // rovnou do letu z hlavní nabídky; Zpět projde obvyklé obrazovky
    daily() { const { era, type } = lastFlight(); S.mode = 'bots'; S.era = era; S.types[0] = type; hist.length = 0; hist.push(mainMenu, () => pickEra(), () => pickPlane(0, null)); acts.orders({}); },
    learn() { S.mode = 'bots'; S.era = 1; S.types[0] = 'camel'; hist.length = 0; hist.push(mainMenu, () => pickEra(), () => pickPlane(0, null)); acts.training(); },
    goOn() {
      const { era, type } = lastFlight();
      S.mode = 'bots'; S.era = era; S.types[0] = type; S.level = Math.min(Pr.done(era), DF.LEVELS.length - 1); S.surv = S.front = false;
      hist.length = 0; hist.push(mainMenu, () => pickEra(), () => pickPlane(0, null)); briefing();
    },
    training() { startGame({ mode: 'bots', training: true, era: S.era, diff: S.diff, players: [player(0)] }); },
    survival() {
      S.surv = true; S.front = false; S.orders = 0; S.scene = null;
      if (S.mode === 'online' && S.code) { onlineHostLobby(); if (S.crew.ready.length) prepareNext(hostCfg()); } else begin(); // host se dozví, co se poletí, a obě strany si připraví krajinu
    },
    setWings(d) {
      S.wings = +d.w; targetSelect();
      const b = $ui.querySelector(`[data-w="${d.w}"]`); if (b) b.focus({ preventScroll: true });
    },
    target(d) {
      S.target = +d.n; S.tally = [0, 0]; S.scene = null;
      if (S.mode === 'local') startGame({ mode: 'versus', era: S.era, target: S.target, wings: S.wings, players: [player(0), player(1)], ...nextScene() });
      else createRoom();
    },
    onlineHost() { S.role = 'host'; S.mode = 'online'; hist.push(onlineMenu); pickEra(); },
    onlineJoinForm() { S.role = 'guest'; S.tried = ''; onlineJoinForm(); },
    join() { joinRoom(); },
    leaveOnline() { leaveOnlineQuiet(); hist.length = 0; mainMenu(); },
    onlineStart() { hostStart(); },
    swapTeam(d) { const q = S.crew.guests[d.i - 1]; if (q) { invite(S.crew.swap(q)); S.tally = [0, 0]; onlineHostLobby(); } },
    copyLink() {
      const b = $ui.querySelector('[data-act="copyLink"]'), done = () => { if (b) b.textContent = t('on.copied'); }, link = roomLink();
      const byHand = () => { // schránka jde přímo jen na zabezpečené stránce, jinak přes pomocné pole
        const q = document.createElement('textarea'); q.value = link; q.style.position = 'fixed'; q.style.opacity = '0'; document.body.appendChild(q); q.select();
        let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* nic */ }
        q.remove(); if (ok) done(); else window.prompt(t('on.copyLink'), link);
      };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(link).then(done, byHand); else byHand();
    },
    kick(d) { const q = S.crew.guests[d.i - 1]; if (q) { DF.Net.send({ t: 'kick', id: q.id }); guestLeft(q.id); } }, // hned, ať se s ním nezačne dřív, než odpoví server
    resume() { unpause(); },
    quit() {
      // odchod z Přežití nebo těsně po vítězství: výsledek se nejdřív zapíše a ukáže
      const g = S.game;
      if (S.state === 'pause' && g && g.cfg.remote) { if (g.survival && g.slots.length) Pr.setSurvival(S.era, g.cfg.diff, g.survival.wave, teamScore(g), g.slots.length); }
      else if (S.state === 'pause' && g && (g.survival || (g.mode === 'bots' && !g.training && g.over && g.over.win))) {
        if (!g.over) { g.over = { win: false, wave: g.survival.wave }; g.overT = 0; }
        S.overShown = true; showOver(g); return;
      }
      if (g) logFlight(g);
      leaveOnlineQuiet(); hist.length = 0; mainMenu();
    },
    easier() { S.diff = DF.DIFFS[DF.DIFFS.indexOf(S.game.cfg.diff) - 1] || 'easy'; try { localStorage.setItem('df_diff', S.diff); } catch (e) { /* nic */ } startGame(Object.assign({}, S.game.cfg, { diff: S.diff })); },
    retry() { if (S.mode === 'online') { if (S.role === 'host') hostStart(); return; } startGame(S.game.cfg); },
    next() { S.level++; S.front = false; S.state = 'menu'; S.game = null; briefing(); },
    first() { S.orders = 0; S.front = false; S.level = 0; S.state = 'menu'; S.game = null; briefing(); },
    levels() {
      if (S.mode === 'online' && S.code) { hist.length = 0; hist.push(onlineHostLobby); } // letoun už se měnit nedá, spoluhráč má vybráno
      S.state = 'menu'; S.game = null; levelSelect(); setBackground(S.era);
    },
    film() { startFilm(S.game); }, // znovu přehrát záběr rozhodující rány
    // host si mezi misemi přečte, co hostitel vybral
    again() { // host dá najevo, že chce hrát dál; začíná vždy hostitel
      S.again = !S.again; DF.Net.relay({ k: 'again', m: S.game && S.game.cfg.match, on: S.again });
      const b = $ui.querySelector('[data-act="again"]'); if (b) { b.textContent = againText(); b.classList.toggle('primary', S.again); }
    },
    nextBrief() { S.state = 'menu'; S.game = null; guestWait(); prepareNext(roomCfg()); },
  };

  // spustit zvolenou misi; online hostitel k ní nejdřív vytvoří místnost
  const begin = () => { if (S.mode !== 'online') startGame(missionCfg(S.surv)); else if (S.code) hostStart(); else createRoom(); };
  const randSeed = () => Math.floor(Math.random() * 1e6);
  // čí zbarvení se vybírá: hráč 2 u společné klávesnice má vlastní, jinak vždy to moje
  const paintSlot = () => (S.mode === 'local' && S.pickSlot === 1 ? 1 : 0);
  const coopOn = () => S.mode !== 'bots' && S.coop;
  const mySide = () => PLANES[S.types[0]].side;
  // strana druhého hráče: spoluhráč letí za tu mou, soupeř za opačnou
  const mateSide = () => (S.coop ? mySide() : 1 - mySide());
  // kolik lidí spolu poletí; v prázdné místnosti se čeká aspoň na jednoho
  const crewSize = () => (!coopOn() ? 1 : S.mode === 'online' ? Math.max(2, S.role === 'guest' ? (S.seats || []).filter((q) => q.type).length : 1 + S.crew.ready.length) : 2);
  const missionCfg = (survival) => Object.assign({ mode: 'bots', era: S.era, diff: S.diff, players: S.mode === 'online' ? S.crew.players(player(0), true) : coopOn() ? [player(0), player(1)] : [player(0)] },
    survival ? { survival: true, ...nextScene() } : S.front ? { front: true, ...nextScene() } : S.orders ? { orders: S.orders, seed: S.orders, gen: DF.GEN } : { level: S.level, gen: DF.GEN });
  const player = (slot) => Object.assign({ type: S.types[slot], paint: S.paints[slot] }, S.mode === 'online' && S.nick ? { name: S.nick } : {});
  // krajina příští hry; vybere se jednou a platí až do startu
  const nextScene = () => S.scene || (S.scene = Object.assign(randScene(), { seed: randSeed() }));
  // náhodné počasí a krajina; stránka protihráče ve starší verzi zná jen původní
  function randScene() {
    if (S.mode === 'online' && S.crew.ready.some((q) => q.gen < DF.GEN)) return { theme: any(['day', 'dawn', 'fog', 'overcast', 'sunset', 'dusk']) };
    const theme = any(['day', 'day', 'dawn', 'fog', 'overcast', 'sunset', 'dusk', 'winter', 'sand', 'aurora']);
    return { theme, land: theme === 'sand' ? 'desert' : DF.THEMES[theme].snow ? 'fields' : any(['fields', 'autumn', 'desert'].concat(S.front ? [] : 'isles')) };
  }

  // ------------------------------------------------------------ online
  function leaveOnlineQuiet() { DF.Net.close(); S.joining = false; S.role = null; S.crew = new DF.Crew(); S.guestType = S.seats = null; S.code = ''; }

  // čekání na druhou stranu jde vždy opustit
  const leaveBtn = (key) => `<div class="btns"><button class="ghost" data-act="leaveOnline">${t(key)}</button></div>`;

  async function createRoom() {
    S.role = 'host'; S.crew = new DF.Crew();
    ui(`<h2>${t('on.connecting')}</h2>${leaveBtn('on.cancel')}`);
    try { await DF.Net.connect(); } catch (e) { ui(`<h2>${t('on.noServer')}</h2><p class="sub">${t('on.noServerSub')}</p><div class="btns"><button data-act="mainMenu">${t('btn.back')}</button></div>`); return; }
    bindNet();
    DF.Net.send({ t: 'create', size: DF.MAX_PLAYERS });
  }

  function bindNet() {
    DF.Net.on('created', (m) => { S.code = m.code; onlineHostLobby(); });
    DF.Net.on('peer', (m) => {
      if (S.role !== 'host') { if (m.closed) peerGone(t(m.kicked ? 'on.kicked' : 'on.hostLeft')); return; }
      if (m.joined) { invite(S.crew.join(m.id, S.coop, mySide())); S.tally = [0, 0]; showRoom(); } else guestLeft(m.id);
    });
    DF.Net.on('joined', () => { ui(`<h2>${t('on.connected')}</h2><p class="sub">${t('on.waitCfg')}</p>${leaveBtn('on.leave')}`); });
    DF.Net.on('error', (m) => onlineJoinForm(m.code ? t('net.err.' + m.code) : m.msg));
    DF.Net.on('close', () => { if (S.mode === 'online' && S.role) peerGone(t('on.lost')); });
    DF.Net.on('relay', (m) => onRelay(m.d, m.from));
  }
  // hostovi se pošle, co se hraje a za kterou stranu si má vybrat letoun
  const invite = (q) => DF.Net.relay(Object.assign(roomInfo(), { side: q.side }), q.id);
  // Změnilo se, kdo je v místnosti. Hostitele, který zrovna vybírá misi nebo čte briefing, to nesmí vyhodit.
  function showRoom() {
    if (S.state === 'menu' && !$ui.querySelector('.brief, .lv')) { onlineHostLobby(); return; }
    syncRoom(); showVotes();
    if (S.state !== 'menu') return;
    // počty nepřátel, letounů i rekordy záleží na tom, kolik hráčů poletí
    const el = document.activeElement, d = (el && el.dataset) || {}, at = d.act ? `[data-act="${d.act}"]${d.level != null ? `[data-level="${d.level}"]` : ''}${d.d ? `[data-d="${d.d}"]` : ''}` : '';
    if ($ui.querySelector('.brief')) redraw(true); else levelSelect();
    const same = at && $ui.querySelector(at); if (same) same.focus({ preventScroll: true });
  }
  function guestLeft(id) {
    const q = S.crew.leave(id), g = S.game;
    if (!q) return;
    S.tally = [0, 0];
    if (S.state === 'menu') { if (S.crew.guests.length) showRoom(); else onlineHostLobby(); return; }
    if (!S.crew.guests.length) { peerGone(t('on.peerLeft')); return; }
    if (q.slot && g && !g.over) g.event('left', 0, 0, 1, { who: q.slot }); // ostatní hrají dál, letoun převezme autopilot
    syncRoom(); showVotes();
  }
  const roomSeats = () => [Object.assign(player(0), { side: mySide() })].concat(S.crew.guests).map((q) => ({ name: q.name || '', type: q.type, paint: q.paint, side: q.side }));
  // všichni hosté vidí, kdo je v místnosti
  function syncRoom() {
    if (S.role !== 'host' || !DF.Net.connected() || !S.crew.guests.length) return;
    const seats = roomSeats(), busy = S.state === 'play' || S.state === 'pause';
    S.crew.guests.forEach((q, i) => DF.Net.relay({ k: 'room', seats, you: i + 1, busy }, q.id));
  }

  function peerGone(msg) {
    const g = S.game;
    if (S.state !== 'over') stopFilm();
    // vyhraná mise nebo Přežití ve dvou: výsledek se zapíše a ukáže, i když druhý hráč odešel dřív
    if ((S.state === 'play' || S.state === 'pause') && g && g.coop && g.slots.length && (g.survival || g.over)) {
      if (!g.over) { g.over = { win: false, wave: g.survival.wave }; g.overT = 0; }
      leaveOnlineQuiet(); S.overShown = true; showOver(g, msg); return;
    }
    if (S.state === 'over' && g && $ui.firstChild) { // výsledek už je na obrazovce: zůstane, jen bez další hry
      leaveOnlineQuiet();
      $ui.querySelectorAll('.btns > :not([data-act="quit"]):not([data-act="film"]):not(.pair)').forEach((el) => el.remove());
      $ui.firstChild.insertAdjacentHTML('afterbegin', `<p class="sub">${msg}</p>`);
      return;
    }
    if ((S.state === 'play' || S.state === 'pause') && g && g.mode === 'versus' && g.over) { leaveOnlineQuiet(); S.overShown = true; showOver(g, msg); return; } // rozhodnutý souboj: výsledek má přednost
    if (g) logFlight(g);
    if (S.state === 'play' || S.state === 'pause' || S.state === 'over') S.state = 'menu';
    leaveOnlineQuiet();
    ui(`<h2>${msg}</h2><div class="btns"><button data-act="mainMenu">${t('btn.mainMenu')}</button></div>`);
  }

  async function joinRoom() {
    if (S.joining) return; // dvojklik / opakovaný Enter
    const code = S.tried = cleanCode(document.getElementById('code').value);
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
  const okPaint = (id) => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(DF.PAINTS, id) ? id : 'std');
  function cleanInput(i) {
    if (!i || typeof i !== 'object') return null;
    return {
      rot: !!i.rot, turn: num(i.turn, -1, 1), pitch: num(i.pitch, -1, 1), thr: num(i.thr, -1, 1),
      fire: !!i.fire, bomb: !!i.bomb, ab: !!i.ab, flip: !!i.flip, missile: !!i.missile, flare: !!i.flare,
      ace: [1, 2, 3, 4].includes(i.ace) ? i.ace : 0,
    };
  }
  const cleanScene = (c) => ({ theme: typeof c.theme === 'string' && Object.prototype.hasOwnProperty.call(DF.THEMES, c.theme) ? c.theme : 'day', land: DF.LANDS.includes(c.land) ? c.land : 'fields', seed: num(c.seed, 0, 1e9) });
  function cleanCfg(c) {
    if (!c || typeof c !== 'object' || ![1, 2, 3].includes(c.era) || !Array.isArray(c.players) || c.players.length < 2 || c.players.length > DF.MAX_PLAYERS) return null;
    if (!c.players.every((p) => p && okType(p.type, c.era))) return null;
    const same = c.players.every((p) => PLANES[p.type].side === PLANES[c.players[0].type].side);
    const base = Object.assign({ era: c.era, players: c.players.map((p) => ({ type: p.type, paint: okPaint(p.paint), name: DF.Crew.cleanName(p.name) })), match: num(c.match, 0, 1e9) }, cleanScene(c));
    if (c.mode === 'bots') {
      if (!same || !DF.DIFFS.includes(c.diff)) return null;
      if (c.survival) return Object.assign(base, { mode: 'bots', survival: true, diff: c.diff });
      if (c.front) return Object.assign(base, { mode: 'bots', front: true, diff: c.diff });
      if (okOrders(c.orders)) return Object.assign(base, { mode: 'bots', orders: c.orders, gen: okGen(c.gen), diff: c.diff });
      return okLevel(c.level) ? Object.assign(base, { mode: 'bots', level: c.level, gen: okGen(c.gen), diff: c.diff }) : null;
    }
    return !same && TARGETS.includes(c.target) ? Object.assign(base, { mode: 'versus', target: c.target, wings: [1, 2].includes(c.wings) ? c.wings : 0 }) : null;
  }
  // verze obsahu na stránce druhého hráče; starší ji neposílá
  const okGen = (v) => (Number.isInteger(v) && v > 0 && v < 100 ? v : 1);
  const OLD_LEVELS = 12, OLD_TARGET = 10; // tolik misí zná první verze; víc sestřelů než deset starší stránka odmítne
  // host se starší stránkou, se kterou zvolená hra nejde: nezná tu misi, nebo si neporadí s víc než dvěma hráči
  const oldGuest = () => S.crew.guests.find((q) => q.old) || S.crew.ready.find((q) => (S.crew.ready.length > 1 && q.net < DF.Crew.NET) || (!S.coop && S.target > OLD_TARGET && q.net < DF.Crew.NET) || (S.coop && q.gen < DF.GEN && !S.surv && (S.front || S.orders > 0 || S.level >= OLD_LEVELS)));
  const canStart = () => S.crew.ready.length > 0 && !oldGuest() && (S.coop || S.crew.both(mySide()));
  const okOrders = (v) => Number.isInteger(v) && v > 0 && v < 1e9;
  const okLevel = (v) => Number.isInteger(v) && v >= 0 && v < DF.LEVELS.length;
  // co hostitel nabízí: souboj, nebo mise ve dvou
  const roomInfo = () => ({ k: 'cfg', era: S.era, hostType: S.types[0], target: S.target, wings: S.wings, coop: S.coop, diff: S.diff, survival: S.surv, front: S.front, orders: S.orders, gen: DF.GEN, level: S.level });
  // totéž u hosta; ze starší verze nebo poškozené = bez popisu
  function cleanRoom(d) {
    if (!d.coop) return TARGETS.includes(d.target) ? { target: d.target, wings: [1, 2].includes(d.wings) ? d.wings : 0 } : null;
    if (!DF.DIFFS.includes(d.diff)) return null;
    if (d.survival) return { diff: d.diff, survival: true };
    if (d.front) return { diff: d.diff, front: true };
    if (okOrders(d.orders)) return { diff: d.diff, orders: d.orders, gen: okGen(d.gen) };
    return okLevel(d.level) ? { diff: d.diff, level: d.level, gen: okGen(d.gen) } : null;
  }
  // nastavení hry podle toho, co hostitel ohlásil; bez domluvené krajiny není u náhodných her co připravit
  const roomCfg = () => (S.room && (S.room.scene || S.room.orders || S.room.level != null) ? Object.assign({ mode: S.coop ? 'bots' : 'versus', era: S.era, remote: true }, S.room, S.room.scene) : null);
  // Hostitel ohlásí další hru: krajinu si obě strany nakreslí předem a host si zatím přečte briefing.
  // chosen = hostitel ji opravdu vybral; bez toho jde jen o krajinu pro případnou odvetu
  function announce(chosen) {
    if (S.mode !== 'online' || S.role !== 'host' || !S.crew.ready.length || oldGuest() || !DF.Net.connected()) return;
    DF.Net.relay(Object.assign(roomInfo(), { k: 'next', chosen: !!chosen }, !S.coop || S.surv || S.front ? { scene: nextScene() } : {}));
  }
  // host čeká na start a vidí, co se poletí
  const guestWait = () => ui(`<p class="sub">${t(S.busy ? 'on.busy' : 'on.waitHost')}${S.seats ? '' : ' · ' + PLANES[S.guestType].name}</p>${S.seats ? seatsHtml(S.seats, S.you) : ''}${roomBrief(S.room)}${leaveBtn('on.leave')}`, { cls: S.coop ? 'dark' : '' });
  // totéž pod výsledkem: jen název a tlačítko, ať si výsledek v klidu dočte
  const nextUp = () => (S.next && S.next.chosen && S.coop && S.room ? `<p><b>${t('over.nextUp', { name: roomName(S.room), diff: t('diff.' + S.room.diff) })}</b></p><button class="primary" data-act="nextBrief">${t('over.nextBrief')}</button>` : `<p>${t('over.waitNext')}</p>${againBtn()}`);
  // Další kolo: hosté řeknou, že chtějí, a hostitel to u výsledku vidí. Na nikoho se nečeká.
  const againText = () => t(S.again ? 'over.wantOn' : 'over.want');
  const againBtn = () => (S.seats ? `<button data-act="again"${S.again ? ' class="primary"' : ''}>${againText()}</button>` : ''); // starší hostitel by to nepochopil
  const votes = () => { const list = S.crew.guests.filter((q) => q.slot && q.again).map((q) => q.name || t('who', { n: q.slot + 1 })); return list.length ? t('over.wanted', { who: list.join(', '), n: list.length }) : ''; };
  function showVotes() { const el = $ui.querySelector('.votes'); if (el) el.innerHTML = votes(); }
  const roomName = (m) => (m.survival ? t('sv.name') : m.front ? t('fr.name') : m.orders ? DF.ordersName(m.orders) : `${m.level + 1}. ${DF.levelName(m.level)}`);
  const roomGame = () => (!S.coop ? t('tgt.btn', { n: S.target }) + (S.wings ? ' · ' + t('tgt.w' + S.wings) : '') : `${roomName({ survival: S.surv, front: S.front, orders: S.orders, level: S.level })} · ${t('diff.' + S.diff)}`);

  // seznam hráčů od hostitele: jen známá letadla, zbarvení a neškodná jména
  function cleanSeats(list) {
    if (!Array.isArray(list) || list.length < 2 || list.length > DF.MAX_PLAYERS || !list.every((q) => q && typeof q === 'object')) return null;
    return list.map((q) => ({ name: DF.Crew.cleanName(q.name), type: okType(q.type, S.era) ? q.type : null, paint: okPaint(q.paint), side: q.side === 1 ? 1 : 0 }));
  }

  function onRelay(d, from) {
    if (!d || typeof d !== 'object') return;
    if (d.k === 'cfg' && S.role === 'guest') { // host poslal nastavení
      if (![1, 2, 3].includes(d.era) || !okType(d.hostType, d.era)) return;
      S.era = d.era; S.mode = 'online'; S.coop = !!d.coop; S.room = cleanRoom(d);
      S.types[0] = d.hostType; S.guestType = null; // přišel, nebo ho hostitel poslal k druhému týmu
      stopFilm(); S.state = 'menu'; S.game = null;
      setBackground(S.era);
      S.pickSlot = 1;
      hist.length = 0; hist.push(() => acts.leaveOnline());
      pickPlane(1, [0, 1].includes(d.side) ? d.side : mateSide());
    } else if (d.k === 'room' && S.role === 'guest') { // kdo je v místnosti
      const was = S.seats, sides = (list) => list && list.map((q) => q.side).join();
      S.seats = cleanSeats(d.seats); if (was && sides(was) !== sides(S.seats)) S.tally = [0, 0]; // v jiné sestavě se odvety počítají znovu
      S.you = S.seats && Number.isInteger(d.you) && S.seats[d.you] ? d.you : 1; S.busy = !!d.busy;
      if (S.state === 'menu' && S.guestType) guestWait();
    } else if (d.k === 'ready' && S.role === 'host') {
      const q = S.crew.find(from);
      if (!q || !okType(d.type, S.era)) return;
      if (PLANES[d.type].side !== q.side) { if (okGen(d.net) < DF.Crew.NET) { q.old = true; showRoom(); } return; } // starší stránka stranu od hostitele neposlouchá
      Object.assign(q, { type: d.type, paint: okPaint(d.paint), name: DF.Crew.cleanName(d.name), gen: okGen(d.gen), net: okGen(d.net), old: false });
      if (q.gen < DF.GEN) S.scene = null; // starší stránka nezná nové krajiny
      showRoom();
      if (S.state === 'over' ? !S.coop || S.surv || S.front : S.state === 'menu') announce(S.state === 'menu'); // i ten, kdo si vybral až teď, se dozví, co se poletí
      if (S.crew.ready.length && !oldGuest()) prepareNext(hostCfg());
    } else if (d.k === 'next' && S.role === 'guest') { // hostitel ohlásil další hru
      if (d.era !== S.era || !!d.coop !== S.coop || !S.guestType) return;
      S.room = cleanRoom(d); if (S.room && d.scene) S.room.scene = cleanScene(d.scene);
      S.next = { chosen: !!d.chosen };
      if (S.state === 'menu') guestWait();
      else if (S.state === 'over') { const el = $ui.querySelector('.nextup'); if (el) { el.innerHTML = nextUp(); bindActs(el); } }
      if (S.state !== 'play') prepareNext(roomCfg()); // jinak až s výsledkem, viz showOver
    } else if (d.k === 'start' && S.role === 'guest') {
      const cfg = cleanCfg(d.cfg);
      const g = S.game;
      if (cfg && g && g.cfg.remote && g.over && !S.overShown) showOver(g); // výsledek, který se nestihl ukázat, se aspoň zapíše
      if (cfg) startGame(Object.assign(cfg, { remote: true, online: true }), Number.isInteger(d.slot) && d.slot > 0 && d.slot < cfg.players.length ? d.slot : 1);
    } else if (d.k === 'again' && S.role === 'host') { // jen od toho, kdo tu hru hrál, a jen k ní
      const q = S.crew.find(from);
      if (q && q.slot && S.game && S.game.over && d.m === S.game.cfg.match) { q.again = !!d.on; showVotes(); }
    } else if (d.k === 'in' && S.role === 'host') {
      if (S.game && d.m !== undefined && d.m !== S.game.cfg.match) return; // opožděná zpráva z minulé hry by v nové vystřelila (starší verze hry číslo neposílá)
      const i = cleanInput(d.i), q = S.crew.find(from);
      if (i && q && q.slot) q.hear(i, performance.now());
    } else if ((d.k === 'snap' || d.k === 'end') && S.role === 'guest') {
      if (S.game && S.game.cfg.remote && S.game.applySnapshot(d.s)) {
        S.lastSnap = performance.now(); if (S.tape) S.tape.push(d.s);
        if (d.film) S.hostFilm = true; // hostitel si před výsledkem přehraje záběr
        if (d.k === 'end' && (d.shown || !S.game.cfg.match)) S.hostDone = true; // hostitel už ukázal výsledek (starší verze posílá zprávu až s ním)
        if (S.game.over) settle(S.game); // skrytá karta nekreslí, ale výsledek zapsat musí
        if (document.hidden || S.game.events.length > 400) S.game.events = []; // skrytá karta nekreslí: po návratu nepřehrávat staré efekty
      }
    }
  }

  function hostCfg() {
    const players = S.crew.players(player(0), S.coop);
    return S.coop ? Object.assign(missionCfg(S.surv), { players, online: true })
      : { mode: 'versus', era: S.era, target: S.target, wings: S.wings, players, ...nextScene(), online: true };
  }
  function hostStart() {
    if (!canStart()) { onlineHostLobby(); return; }
    const cfg = hostCfg();
    cfg.match = S.match = (S.match || 0) + 1;
    for (const q of S.crew.guests) q.seat(0, 0);
    S.crew.ready.forEach((q, i) => { q.seat(i + 1, 0); DF.Net.relay({ k: 'start', cfg, slot: i + 1 }, q.id); });
    startGame(cfg, 0);
    for (const q of S.crew.guests) q.heard = performance.now(); // až po přípravě scény, jinak by hra začala hláškou o výpadku
    syncRoom();
  }

  // ------------------------------------------------------------ start hry
  function startGame(cfg, viewSlot) {
    if (DF.Touch.on) { // telefon: celá obrazovka na šířku, pokud to prohlížeč dovolí
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => { /* nejde to, hraje se v okně */ });
    }
    stopFilm();
    S.game = new DF.Game(cfg); S.scene = S.next = null; S.coach = newCoach(cfg);
    S.tape = cfg.training ? null : new DF.Tape(); S.game.taped = !!S.tape && !cfg.remote; S.filmed = S.hostFilm = S.again = false;
    if (cfg.players.length === 1 && cfg.level != null) try { localStorage.setItem('df_last', cfg.era + '|' + cfg.players[0].type); } catch (e) { /* nic */ }
    S.local = cfg.players.length > 1 && !cfg.online;
    S.viewSlots = S.local ? [0, 1] : [viewSlot || 0];
    S.mode = cfg.online ? 'online' : S.mode;
    S.era = cfg.era;
    if (cfg.level != null) S.level = cfg.level;
    S.state = 'play'; S.overShown = false; S.overT = 0; S.hostDone = false; S.logged = null; S.pending = {}; S.sentIn = {}; S.party = 0; S.camInit = false; S.slowT = null; S.fightT = 0;
    S.stalled = '';
    R.setViews(1);
    R.setScene(cfg.era, S.game.themeName);
    S.lastSnap = performance.now(); // až po přípravě scény, jinak by hra začala hláškou o výpadku
    R.clearFx(); DF.Hud.clear();
    DF.Input.clearEdges(true); // tlačítko držené při volbě v menu nesmí hned vystřelit
    clearUi(); guardBack();
    setHint(cfg);
  }

  // řádek s ovládáním u spodního okraje; po chvíli zmizí
  let hintJob = 0;
  function showHint(s) {
    const id = ++hintJob;
    $hint.textContent = s;
    setTimeout(() => { if (id === hintJob && !S.stalled) $hint.textContent = ''; }, 9000);
  }
  function hintText(cfg) {
    const jet = PLANES[cfg.players[0].type].jet, m = CTRL[DF.Input.ctrl];
    return S.local
      ? t('hint.p1' + m) + (jet ? t('hint.p1Jet') : '') + '\n' + t(m === 'Pilot' ? 'hint.p2Pilot' : 'hint.p2Rot') + (jet ? t('hint.p2Jet') : '')
      : DF.Touch.on ? (upright() ? t('hint.rotate') + '\n' : '') + t(DF.Touch.auto && !cfg.training ? 'hint.touchAuto' : 'hint.touch') : t('hint.' + DF.Input.ctrl) + (jet ? t('hint.jet') : '') + t('hint.pause');
  }
  // Při letu se ukáže jen v prvních letech s daným ovládáním, pak už jen zabírá místo; pauza ji má vždycky.
  const HINT_FLIGHTS = 3;
  const upright = () => innerWidth < 640 && innerHeight > innerWidth; // telefon na výšku: ukazatele jsou drobné
  let seen = {}; // kolikrát se nápověda ukázala; drží se i tady, kdyby nešlo ukládat
  function setHint(cfg) {
    const key = (S.local ? 'two' : DF.Touch.on ? 'touch' : DF.Input.ctrl) + (S.local ? DF.Input.ctrl : '') + (PLANES[cfg.players[0].type].jet ? 'Jet' : '');
    try { seen = Object.assign({}, seen, JSON.parse(localStorage.getItem('df_hints') || '{}')); } catch (e) { /* poškozené: počítat od začátku */ }
    const n = +seen[key] || 0;
    S.touchLabels = DF.Touch.on && (n < HINT_FLIGHTS || !!cfg.training); // názvy pod tlačítky v prvních letech
    if (n >= HINT_FLIGHTS || cfg.training) { showHint(DF.Touch.on && upright() ? t('hint.rotate') : ''); return; }
    seen[key] = n + 1; try { localStorage.setItem('df_hints', JSON.stringify(seen)); } catch (e) { /* nic */ }
    showHint(hintText(cfg));
  }

  // První mise éry, dokud ji hráč nesplní: po několika ranách mimo se ukáže, kam mířit,
  // a kdo má nepřítele delší dobu za zády, dostane jednou radu, ať se otočí.
  const newCoach = (cfg) => (cfg.mode === 'bots' && cfg.level === 0 && !S.local && !Pr.done(cfg.era) ? { aid: new DF.AimAid(10), aim: null, behind: 0, told: {} } : null);
  function coach(g, c, dt) {
    const slot = S.viewSlots[0], me = g.humanPlane(slot), foe = me && me.st === 'fly' && !g.over && g.planes.find((p) => p.side !== me.side && p.st === 'fly' && !g.hidden(p));
    c.aim = null;
    if (!foe) { c.behind = 0; return; }
    const tell = (k) => { if (!c.told[k]) { c.told[k] = true; DF.Hud.banner(t('coach.' + k, DF.Hud.keys()), '#ffd36a', 'coach', 5); } };
    const at = c.aid.update(g.slots[slot], me, foe), nose = Math.abs(DF.wrapAngle(Math.atan2(foe.y - me.y, DF.dx(me.x, foe.x)) - me.a));
    if (at && !g.sightBlocked(me.x, me.y, foe.x, foe.y)) { c.aim = { at, foe }; if (DF.Hud.ringSeen()) tell('aim'); }
    c.behind = nose > 2 ? c.behind + dt : 0;
    if (c.behind > 3) tell('behind');
  }

  // Hráč přepnul do jiného okna nebo karty: hra počká, jinak by letoun bez řízení spadl. Online běží dál.
  function away() {
    const g = S.game;
    if (S.state === 'play' && g && !g.cfg.online && !g.over) { S.state = 'pause'; pauseMenu(); }
  }
  window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  // Tlačítko Zpět (hlavně na telefonu): za letu hru pozastaví, v nabídce vrátí o obrazovku zpátky. Stránku opustí až z hlavní nabídky.
  let guarded = false;
  function guardBack() { if (!guarded && window.history && window.history.pushState) { guarded = true; window.history.pushState({ df: 1 }, ''); } }
  window.addEventListener('popstate', () => {
    guarded = false;
    if (S.film) { S.film.skip = true; guardBack(); return; }
    if (S.state === 'play') { if (S.game && !S.game.over) { S.state = 'pause'; S.pending = {}; pauseMenu(); } guardBack(); return; }
    const b = ['resume', 'back', 'leaveOnline', 'levels', 'mainMenu', 'quit'].map((a) => $ui.querySelector(`[data-act="${a}"]`)).find(Boolean);
    if (!b) { window.history.back(); return; } // hlavní nabídka: není kam se vrátit, tohle Zpět má opustit stránku
    b.click(); if (S.state === 'play') guardBack();
  });
  // Ctrl (puma) spolu s W (otáčení) zavírá kartu a stránka to nesmí zakázat: aspoň se zeptat
  window.addEventListener('beforeunload', (e) => { if (S.state === 'play' && DF.Input.ctrlHeld()) { e.preventDefault(); e.returnValue = ''; } });

  function unpause() { S.state = 'play'; clearUi(); DF.Input.clearEdges(true); } // co se zmáčklo v pauze, se nesmí provést

  // ------------------------------------------------------------ herní smyčka
  let last = performance.now(), netSendT = 0, edgeT = 0, snapT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    dt = Math.min(dt, 0.1);
    const g = S.game;
    if (g && S.state === 'play' && !document.hidden && g.t > 1.5) R.watchSpeed(dt);
    // vítězství proti botům: okamžik posledního sestřelu na chvíli zpomalit
    const real = dt;
    if (g && g.mode === 'bots' && g.over && g.over.win && !g.training && S.state === 'play' && !S.film) {
      if (S.slowT == null) S.slowT = willFilm(g) ? 0.7 : 1.3; // záběr ji ukáže zpomaleně celou
      if (S.slowT > 0) { S.slowT -= real; dt *= 0.28; }
    }
    // myší se míří kurzorem, u klávesnice při letu jen překáží
    const cur = !g || S.state !== 'play' || g.over || DF.Touch.on ? '' : DF.Input.ctrl === 'mouse' ? 'aim' : 'fly';
    if (cur !== canvas.className) canvas.className = cur;
    if (cur === 'fly' && DF.Input.mouseTried() && !S.mouseTip) { S.mouseTip = true; showHint(t('hint.mouseOff')); }
    DF.Touch.show(!!g && S.state === 'play' && !g.over, g && PLANES[g.cfg.players[0].type].missiles, S.local, !!g && !!g.training && !g.training.reached('ace'));
    if (DF.Touch.on && g) DF.Touch.badges(g.humanPlane(S.viewSlots[0]), S.touchLabels);
    if (S.state === 'menu' || !g) {
      R.setViews(1);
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

    if (S.film && DF.Input.pollMenu()) S.film.skip = S.film.real > 0.3;
    if (DF.Input.pausePressed() && !S.film) {
      if (S.state === 'play') {
        S.state = 'pause'; S.pending = {}; // host online: co ještě neodešlo, už se neprovede
        pauseMenu();
      } else if (S.state === 'pause') unpause();
    }
    // akce mohla spustit novou hru (odveta) nebo vrátit do menu – starou hru už nezpracovávat
    if (S.state !== 'play' && !S.film && menuPad() && (S.game !== g || S.state === 'menu')) return;
    const online = !!g.cfg.online;
    const paused = S.state === 'pause' && !online;
    // online pauza je jen overlay – hra běží dál, ale vlastní vstup se neuplatní (potvrzení nesmí vystřelit)
    const neutral = online && S.state === 'pause';
    // pod výsledkem letouny samy letí dál jako pozadí: nikdo je neřídí a nic je nezraní
    const ended = S.state === 'over' || !!S.film;
    g.truce = ended;
    const nowMs = performance.now();

    if (!paused) {
      if (g.cfg.remote) {
        // klient: odeslat vstup, extrapolovat
        const inp = DF.Input.read('single')[0];
        if (neutral) Object.assign(inp, NEUTRAL); else steer(inp, g.humanPlane(S.viewSlots[0]));
        netSendT -= dt; edgeT -= dt;
        const pend = S.pending || (S.pending = {});
        for (const k of ['flip', 'missile', 'flare']) if (inp[k]) pend[k] = true;
        if (inp.ace) pend.ace = inp.ace;
        // stisk i puštění zbraně odejde hned, ne až s další pravidelnou zprávou: krátký stisk se neztratí a dlouhý se neprotáhne
        const fire = !!inp.fire, bomb = !!inp.bomb, last = S.sentIn || {}, turn = edgeT <= 0 && (fire !== !!last.fire || bomb !== !!last.bomb);
        if ((netSendT <= 0 || turn) && !ended) {
          if (turn) { edgeT = 1 / 50; netSendT = 0; } // nejvýš 50 stisků za sekundu, server má limit; řízení se tím nesmí zdržet
          netSendT = Math.max(0, netSendT + 1 / 30); // zachovat přesah – 30 zpráv/s nezávisle na Hz displeje
          S.sentIn = { fire, bomb };
          DF.Net.relay({ k: 'in', m: g.cfg.match, i: { rot: inp.rot, turn: inp.turn, pitch: inp.pitch, thr: inp.thr, fire, bomb, ab: inp.ab, flip: !!pend.flip, missile: !!pend.missile, flare: !!pend.flare, ace: pend.ace || 0 } });
          S.pending = {};
        }
        // bez snapshotu déle než 1,5 s: neextrapolovat donekonečna, ukázat výpadek
        const stale = nowMs - S.lastSnap > 1500;
        setStalled(stale && !g.over ? t('on.stalled') : ''); // po konci mise hostitel vybírá další a nic neposílá
        if (!stale) { g.extrapolate(dt); g.t += dt; }
      } else {
        const inputs = S.local ? DF.Input.read('local') : DF.Input.read('single');
        if (neutral) Object.assign(inputs[0], NEUTRAL); else steer(inputs[0], g.humanPlane(0));
        hostStep(g, dt, nowMs, ended, inputs);
      }
    }

    if (S.film) { runFilm(g, real); return; }
    if (S.coach && !paused) coach(g, S.coach, dt);
    // efekty a zvuk
    R.consumeEvents(g, S.viewSlots);
    if (!paused) { R.updateFx(g, dt); R.whizz(g, S.viewSlots); }

    if (S.party > 0 && S.state === 'over') { S.party -= dt; R.fireworks(dt); }

    // kamera
    updateCamera(g, dt);
    if (R.views() > 1) for (const i of S.viewSlots) { R.useView(i); R.draw(g, [i]); } else R.draw(g, S.viewSlots);
    DF.Hud.draw(R.ctx(), g, { local: S.local, viewSlots: S.viewSlots, aim: S.coach && S.coach.aim, over: ended });

    // motor
    const me = ended ? null : g.eyes(S.viewSlots[0]);
    if (me && me.st === 'fly' && !paused) DF.Audio.engine(true, me.v, me.thr, g.era, me.ab, DF.clamp((DF.STALL_NEAR - me.v / PLANES[me.type].stall) / (DF.STALL_NEAR - 1), 0, 1)); else DF.Audio.engine(false, 0, 0, g.era);
    // motor nejbližšího nepřítele a hudba podle toho, jestli se bojuje
    const foe = me && me.st === 'fly' && !paused && !S.local ? nearestFoe(g, me, 1300) : null;
    DF.Audio.foeEngine(foe && foe.d < 900 ? { d: foe.d, p: foe.dx / 500, v: foe.p.v, closing: -((foe.p.vx - me.vx) * foe.dx + (foe.p.vy - me.vy) * foe.dy) / Math.max(1, foe.d) } : null, g.era);
    if (!ended && S.viewSlots.some((s) => { const p = g.eyes(s); return p && p.st === 'fly' && (p.warn || nearestFoe(g, p, 1300)); })) S.fightT = nowMs;
    const boss = me && g.targets.some((q) => q.kind === 'giant' && !q.gone && Math.abs(DF.dx(me.x, q.x)) < 2200);
    DF.Audio.hush(!!g.over && !S.overShown);
    DF.Audio.music(paused ? null : g.over && S.overShown ? 'menu' : boss ? 'boss' : nowMs - (S.fightT || 0) < 5000 ? 'fight' : 'calm', g.era);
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
    if (g.over) settle(g);
    if (g.over && g.cfg.remote) S.overT += real; // host ukáže výsledek zároveň s hostitelem; kdyby se ten odmlčel, nejpozději za 7 s
    if (g.over && !S.overShown && !S.filmed && willFilm(g)) { // záběr, jakmile je nahráno i to, co se stalo po ráně
      if (S.tape.ready(S.tape.decisive(g)) && (g.cfg.remote ? S.overT : g.overT) > 0.8) startFilm(g);
      if (S.film || (g.cfg.remote ? S.overT : g.overT) < 3) return;
    }
    if (g.over && !S.overShown && (g.cfg.remote ? S.hostDone || S.overT > (S.hostFilm ? 2.5 : 7) : g.overT > 2.2)) { S.overShown = true; showOver(g); }
    if (g.cfg.remote && !g.over && S.overShown) { S.overShown = false; S.state = 'play'; clearUi(); }
  }

  // Krok hry u toho, kdo ji počítá (sólo, u jedné klávesnice i hostitel): vstupy hostů, simulace, nahrávka a stav pro ostatní.
  function hostStep(g, dt, nowMs, ended, inputs) {
    const online = !!g.cfg.online;
    if (online) {
      // Vstup hosta starší než 1 s se nedrží (zaseknutá střelba / zatáčka při výpadku). Jsou-li ve hře i další hráči,
      // převezme letoun na tu dobu autopilot, stejně jako za toho, kdo odešel.
      let lost = null; const many = g.slots.length > 2;
      for (let i = 1; i < g.slots.length; i++) {
        const q = S.crew.at(i), stale = q && nowMs - q.heard > 1000, inp = q && q.read();
        if (stale) lost = lost || q;
        inputs[i] = !q || (stale && many) ? autopilot(g, i, dt) : stale ? Object.assign({ rot: inp.rot }, NEUTRAL) : inp;
      }
      setStalled(!lost || g.over ? '' : many ? t('on.stalledOne', { who: DF.Hud.who(g, lost.slot) }) : t('on.stalled'));
    }
    if (ended) for (const i of g.slots.keys()) { inputs[i] = Object.assign({}, NEUTRAL); cruise(inputs[i], g.humanPlane(i)); }
    // krok simulace nejvýš 1/120 s (dřív 1/60) – chování méně závislé na obnovovací frekvenci displeje;
    // zásahy navíc řeší průběžné kolize, takže ani větší krok rychlou střelu nepropustí
    const n = Math.max(1, Math.ceil(dt * 120 - 1e-6));
    for (let i = 0; i < n; i++) {
      g.step(dt / n, inputs);
      for (const k of inputs) if (k) { k.flip = k.missile = k.flare = false; k.ace = 0; }
    }
    const taped = !!S.tape && S.tape.open;
    if (online || taped) {
      snapT -= dt;
      if (snapT <= 0 && !(ended && g.overT > 12)) { snapT = Math.max(0, snapT + 1 / 30); const s = shot(g); if (online) DF.Net.relay({ k: 'snap', s }); }
    }
    g.taped = taped;
  }
  // Hostitel má hru na skryté kartě: prohlížeč tam nic nekreslí, ostatním ale hra musí běžet dál. Krokuje ji časovač
  // ve workeru, který se na skryté kartě nezpomaluje, a letoun hostitele zatím řídí autopilot.
  let ticker = null;
  const backstage = () => document.hidden && S.role === 'host' && S.state !== 'menu' && !!S.game && !!S.game.cfg.online;
  function keepRunning() {
    if (!backstage()) { if (ticker) ticker.terminate(); ticker = null; return; }
    if (ticker || typeof Worker === 'undefined') return;
    try { ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33);'], { type: 'text/javascript' }))); } catch (e) { return; }
    ticker.onmessage = () => {
      if (!backstage()) { keepRunning(); return; }
      const g = S.game, now = performance.now(), dt = Math.min((now - last) / 1000, 0.1), ended = S.state === 'over' || !!S.film;
      last = now; g.truce = ended;
      hostStep(g, dt, now, ended, [autopilot(g, 0, dt)]);
      g.events = []; if (g.over) settle(g);
    };
  }
  document.addEventListener('visibilitychange', keepRunning);

  // ------------------------------------------------------------ záběr rozhodující rány (replay.js)
  // snapshot hry; patří i na nahrávku
  function shot(g) { const s = g.snapshot(); if (S.tape) S.tape.push(s); return s; }
  // Sám se přehraje po výhře a po souboji. Po prohře jen na přání: kdo to chce hned zkusit znovu, nebude čekat.
  const willFilm = (g) => S.filmOn && !document.hidden && !!S.tape && (g.mode === 'versus' || !!g.over.win) && !!S.tape.decisive(g);
  let filmBack = null; // vrátí kouř a krátery hry
  function startFilm(g) {
    S.filmed = true;
    const film = S.film || (S.tape && S.tape.film(g));
    if (!film || S.film) return;
    S.film = film; filmBack = R.filmFx(g.t - film.t); $ui.style.visibility = 'hidden'; $hint.textContent = '';
    film.text = film.caption((s) => (g.cfg.online || S.local ? (S.viewSlots.length === 1 && s === S.viewSlots[0] ? t('film.you') : DF.Hud.who(g, s)) : ''));
    const side = (team) => DF.sideName(g.era, team ? 1 - g.slots[0].side : g.slots[0].side);
    film.head = g.mode !== 'versus' ? t('film.what') : g.over.draw ? `${t('over.draw')} · ${g.teamKills(0)} : ${g.teamKills(1)}` : `${t('film.what')} · ${side(0)} ${g.teamKills(0)} : ${g.teamKills(1)} ${side(1)}`;
    R.setViews(1);
    const c = film.camera(R.size().w, R.size().h, R.baseZoom(R.size().h)); R.snapCamera(c.x, c.y, c.zoom);
  }
  function stopFilm() {
    if (!S.film) return;
    S.film = null; $ui.style.visibility = ''; filmBack(); filmBack = null;
    DF.Audio.film(null); DF.Input.clearEdges(true); S.camInit = false;
  }
  function runFilm(g, dt) {
    const f = S.film, { w, h } = R.size(), on = f.step(dt), c = f.camera(w, h, R.baseZoom(h));
    g.events = []; // hra letí dál bez obrazu a zvuku
    DF.Audio.engine(false, 0, 0, g.era); DF.Audio.foeEngine(null, g.era); DF.Audio.cockpit(null);
    DF.Audio.film(f.speed); DF.Audio.hush(true); DF.Audio.music(S.state === 'over' ? 'menu' : 'calm', g.era);
    R.setCamera(c.x, c.y, c.zoom, dt);
    R.consumeEvents(f.g, null); R.updateFx(f.g, f.d);
    R.draw(f.g, S.viewSlots); DF.Hud.film(R.ctx(), f);
    if (on) return;
    stopFilm();
    if (S.state === 'play') { S.overShown = true; showOver(g); }
  }
  // přeskočit záběr: kterákoli klávesa, kliknutí nebo klepnutí
  window.addEventListener('keydown', (e) => { if (S.film && !e.repeat && S.film.real > 0.3 && e.code !== 'KeyM' && e.code !== 'KeyN') { S.film.skip = true; e.preventDefault(); } });
  window.addEventListener('pointerdown', () => { if (S.film && S.film.real > 0.3) S.film.skip = true; });
  // spodní řádek výsledku: záběr (jestli ho je z čeho přehrát) a odchod do nabídky
  const quitBtn = (g) => { const quit = `<button class="ghost" data-act="quit">${t('btn.mainMenu')}</button>`; return S.tape && S.tape.part(g) ? `<div class="pair"><button data-act="film">${t('over.film')}</button>${quit}</div>` : quit; };

  // Automatická střelba na telefonu: pálí, když střely dolétnou k letícímu nepříteli nebo cíli, na který příď právě míří.
  function autoFire(g, p) {
    if (p.st !== 'fly' || p.ammo < 2) return false;
    const aimed = (x, y, r) => { const ex = DF.dx(p.x, x), ey = y - p.y, d = Math.hypot(ex, ey); return d > 30 && Math.abs(DF.wrapAngle(Math.atan2(ey, ex) - p.a)) < Math.atan2(r, d) + 0.008; }; // rozptyl zbraní je 0.02, musí tedy mít šanci aspoň třetina střel
    for (const q of g.planes) {
      if (q.st !== 'fly' || q.side === p.side || q.inv > 0 || g.sightBlocked(p.x, p.y, q.x, q.y)) continue;
      const at = DF.leadPoint(p, q);
      if (at && aimed(at.x, at.y, PLANES[q.type].r)) return true;
    }
    return g.targets.some((q) => airTarget(q) && !q.dead && q.side !== p.side && Math.hypot(DF.dx(p.x, q.x), q.y - p.y) < 560 && aimed(q.x, q.y, (q.h || 70) * 0.4));
  }

  // dotyková páčka nebo kurzor myši ukazuje směr letu: převést na otáčení a plyn podle toho, jak letoun právě letí
  function steer(inp, p) {
    if (!p) return;
    if (DF.Touch.on && DF.Touch.auto && !S.local && S.state === 'play' && S.game && !S.game.over && !S.game.training && autoFire(S.game, p)) inp.fire = true;
    if (inp.ptr && inp.aim == null && !inp.turn) { // vychýlená páčka gamepadu má přednost
      R.useView(0); // rozdělená obrazovka: myš má hráč 1 v horní polovině
      const q = R.worldToScreen(p.x, p.y), ex = inp.ptr.x - q.x, ey = inp.ptr.y - q.y;
      if (Math.hypot(ex, ey) > 24) inp.aim = Math.atan2(ey, ex); // kurzor přímo na letounu: letět rovně
    }
    if (inp.power != null) inp.thr = DF.clamp((inp.power - p.thr) * 6, -1, 1); // i páčka uprostřed ubírá plyn
    if (inp.aim == null) return;
    inp.rot = true;
    inp.turn = DF.clamp(DF.wrapAngle(p.a - inp.aim) * 3.2, -1, 1);
  }
  // klidný let na pozadí výsledku: vodorovně, a když je nízko, mírně vzhůru
  function cruise(inp, p) {
    if (!p) return;
    const right = Math.cos(p.a) >= 0, climb = DF.clamp((p.y - DF.terrain(p.x) + 480) / 400, 0, 0.5);
    inp.aim = right ? -climb : Math.PI + climb; inp.power = 0.7;
    steer(inp, p);
  }
  const NEUTRAL = { turn: 0, pitch: 0, thr: 0, fire: false, bomb: false, ab: false, flip: false, missile: false, flare: false, ace: 0 };
  // hráč, který odešel nebo má výpadek: jeho letoun zatím řídí bot
  function autopilot(g, slot, dt) {
    const p = g.humanPlane(slot);
    if (!p || p.st !== 'fly') return {};
    const own = p.skill; p.skill = 0.6;
    const inp = DF.botControl(g, p, dt); p.skill = own;
    return inp;
  }
  // hláška o výpadku spojení v řádku s nápovědou
  function setStalled(s) {
    if (s === (S.stalled || '')) return;
    S.stalled = s;
    $hint.textContent = s;
  }

  // stav kamery každého pohledu: poslední cíl a vyhlazený výhled k nejbližšímu nepříteli (lx/ly)
  const camStates = [0, 1].map(() => ({ tx: 0, ty: -400, lx: 0, ly: 0 }));
  function placeCam(g, st, tx, ty, zoom, dt) {
    ty = Math.min(ty, 100 - R.viewRect().h / (2 * zoom)); // země nesmí zmizet z obrazu
    st.tx = tx; st.ty = ty;
    if (!S.camInit) {
      st.lx = st.ly = 0; R.snapCamera(tx, ty, zoom * 0.62); // na začátku letu se obraz přiblíží k letounu
      S.camInit = g.slots.length > 0 && !!g.humanPlane(S.viewSlots[0]); // online klient čeká na první snapshot
    } else R.setCamera(tx, ty, zoom, dt);
  }

  // je poblízku něco, na co se míří na zemi: nepřátelská stavba, vozidlo, vlak, loď, tábor, letec nebo fronta?
  function groundWork(g, p) {
    const by = (x) => Math.abs(DF.dx(p.x, x)) < 950;
    return g.bases.some((b) => !b.dead && !b.fixed && b.side !== p.side && by(b.x)) || g.targets.some((q) => !q.dead && q.side !== p.side && (q.dir || q.kind === 'photo' || q.kind === 'airman') && by(q.x)) || !!(g.line && by(g.line.x));
  }

  // kamera za letounem jednoho hráče; top = výška ukazatelů nad ním v px
  function followCam(g, slot, st, top, dt) {
    const { w, h } = R.viewRect(), base = R.baseZoom();
    let tx = st.tx, ty = st.ty, zoom = base;
    const p = g.humanPlane(slot);
    if (p && p.st !== 'gone') {
      const sp = PLANES[p.type];
      zoom = base * (1.04 - 0.16 * Math.min(1, p.v / sp.vmax)) * (sp.cls === 'bomber' ? 0.85 : 1) * (sp.jet ? 0.8 : 1);
      // nejbližší nepřítel: posunout k němu výhled a mírně oddálit, aby se vešel do obrazu
      const foe = camFoe(g, p, 1500);
      let wx = 0, wy = 0, near = 0;
      if (foe) {
        near = DF.clamp((1500 - foe.d) / 500, 0, 1);
        wx = DF.clamp(foe.dx * 0.32, -w * 0.17 / zoom, w * 0.17 / zoom) * near;
        wy = DF.clamp(foe.dy * 0.36, -h * 0.17 / zoom, h * 0.17 / zoom) * near;
        const fit = Math.min((w * 0.62) / (Math.abs(foe.dx) + 160), (h * 0.56) / (Math.abs(foe.dy) + 160));
        zoom = DF.clamp(fit, zoom * (1 - 0.24 * near), zoom);
      }
      const ls = 1 - Math.pow(0.12, dt);
      st.lx += (wx - st.lx) * ls; st.ly += (wy - st.ly) * ls;
      tx = p.x + DF.clamp(p.vx * 0.42, -w * 0.24 / zoom, w * 0.24 / zoom) + st.lx; ty = p.y + p.vy * 0.25 - 40 + st.ly;
      // zem držet v záběru (orientace), dokud tím letoun nevytlačíme k ukazatelům nahoře;
      // je-li nepřítel nad námi, má přednost výhled vzhůru
      const up = DF.clamp(-st.ly * zoom / (h * 0.12), 0, 1);
      const groundTy = DF.terrain(p.x) - (h * 0.32) / zoom;
      const maxLow = p.y + (h * (0.15 - 0.15 * up)) / zoom;
      ty = Math.max(ty, Math.min(groundTy, maxLow));
      if (foe) { // nepřítel nad námi nesmí zůstat schovaný za horními ukazateli, pokud se vejdou oba
        const under = p.y + foe.dy - foe.r - (top + 14 - h / 2) / zoom, keep = p.y - (h / 2 - 120) / zoom;
        ty += Math.min(0, Math.max(under, keep) - ty) * near;
      }
      // nízký nálet na pozemní cíl: země nesmí zmizet pod obrazem, ani když je nad námi nepřítel
      const low = DF.clamp((470 - (DF.terrain(p.x) - p.y)) / 110, 0, 1);
      if (low && groundWork(g, p)) ty += Math.max(0, DF.terrain(p.x) + 46 - h / (2 * zoom) - ty) * low;
    }
    placeCam(g, st, tx, ty, zoom, dt);
    if (p && p.st === 'fly') R.keepInView(p.x, p.y, Math.min(w * 0.2, PLANES[p.type].len * R.cam.zoom * 0.5 + 16), top + 30, h - 50); // vlastní letoun nikdy pod ukazateli
  }

  // společný obraz dvou hráčů: { pair: přiblížení, při kterém se vejdou oba, x, y, zoom }
  function pairView(g, a, b) {
    const { w, h } = R.size(), hud = DF.Hud.fullTop() * 0.8, ex = DF.dx(a.x, b.x);
    let l = Math.min(0, ex), r = Math.max(0, ex), t = Math.min(a.y, b.y), d = Math.max(a.y, b.y);
    // boj se vejde do plochy pod horními ukazateli
    const fit = (l, r, t, d) => Math.min((w * 0.72) / (r - l + 360), ((h - hud) * 0.8) / (d - t + 300));
    const pair = fit(l, r, t, d);
    if (g.coop) { // přibrat i nejbližší nepřátele, dokud kvůli nim obraz není menší než po rozdělení
      const mx = DF.wrapX(a.x + ex / 2), my = (a.y + b.y) / 2, min = Math.min(pair, R.baseZoom(h / 2));
      const foes = g.planes.filter((q) => q.st === 'fly' && q.side !== a.side && !g.hidden(q)).concat(g.targets.filter(airTarget)).map((q) => ({ x: DF.dx(mx, q.x), y: q.y - my }));
      foes.sort((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y));
      for (const q of foes) {
        const near = DF.clamp((1500 - Math.hypot(q.x, q.y)) / 500, 0, 1), x = ex / 2 + q.x * near, y = my + q.y * near;
        const nl = Math.min(l, x), nr = Math.max(r, x), nt = Math.min(t, y), nd = Math.max(d, y);
        if (!near || fit(nl, nr, nt, nd) < min) break;
        l = nl; r = nr; t = nt; d = nd;
      }
    }
    const zoom = DF.clamp(fit(l, r, t, d), 0.32, R.baseZoom(h));
    return { pair, zoom, x: a.x + (l + r) / 2, y: (t + d) / 2 - hud / 2 / zoom };
  }

  // Dva hráči u jedné obrazovky mají společný obraz, dokud letí blízko sebe; když se vzdálí, dostane každý svou polovinu.
  function updateCamera(g, dt) {
    const top = DF.Hud.topHeight;
    if (!S.local) { R.setViews(1); followCam(g, g.watched(S.viewSlots[0]), camStates[0], top(), dt); return; }
    const out = g.slots.findIndex((q) => q.out); // kdo už nemá letoun, sleduje spoluhráče
    const a = g.humanPlane(0), b = g.humanPlane(1), on = (p) => p && p.st !== 'gone';
    const v = on(a) && on(b) ? pairView(g, a, b) : null;
    let split = R.views() > 1;
    if (out >= 0) split = false;
    else if (v) split = v.pair < R.baseZoom(R.size().h / 2) * (split ? 1 : 0.86); // během čekání na nový letoun se obraz nemění
    if (split && R.views() === 1) Object.assign(camStates[1], camStates[0]);
    R.setViews(split ? 2 : 1);
    if (split) {
      const init = S.camInit;
      for (const i of [0, 1]) { S.camInit = init; R.useView(i); followCam(g, i, camStates[i], top(i), dt); }
    } else if (v) { camStates[0].lx = camStates[0].ly = 0; placeCam(g, camStates[0], v.x, v.y, v.zoom, dt); }
    else followCam(g, out >= 0 ? 1 - out : on(a) || !on(b) ? 0 : 1, camStates[0], top(), dt);
  }

  // létající cíl mise, na který má kamera přihlížet; i pád obra stojí za to vidět
  const airTarget = (q) => (q.kind === 'giant' ? !q.gone : !q.dead && (q.kind === 'balloon' || q.kind === 'airship'));

  // kam má kamera přihlížet: nejbližší nepřítel nebo létající cíl mise (balón, vzducholoď, obr), od obra jeho nejbližší část
  function camFoe(g, me, max) {
    let best = nearestFoe(g, me, max);
    for (const q of g.targets) {
      if (!airTarget(q)) continue;
      const half = (q.w || 0) * 0.35, ex = DF.dx(me.x, q.x), x = ex - DF.clamp(ex, -half, half), y = q.y - me.y, d = Math.hypot(x, y);
      if (d < max && (!best || d * 1.2 < best.d)) best = { d, dx: x, dy: y, r: q.kind === 'giant' ? 92 : (q.h || 90) / 2 + 12 };
    }
    return best;
  }

  // nejbližší letící nepřítel do vzdálenosti max: { p, d, dx, dy, r: poloměr } | null
  function nearestFoe(g, me, max) {
    let best = null, bd = max;
    for (const q of g.planes) {
      if (q.st !== 'fly' || q.side === me.side) continue;
      if (g.inCloud(q) && g.cloudBlocks(me.x, me.y, q.x, q.y)) continue; // schovaného v mraku nesmí prozradit kamera ani zvuk
      const ex = DF.dx(me.x, q.x), ey = q.y - me.y, d = Math.hypot(ex, ey);
      if (d < bd) { bd = d; best = { p: q, d, dx: ex, dy: ey, r: PLANES[q.type].r + 16 }; }
    }
    return best;
  }

  function pauseMenu() {
    ui(`<h2>${t('pause.title')}</h2>${S.mode === 'online' ? `<p class="sub">${t('pause.online')}</p>` : ''}<div class="btns"><button class="primary" data-act="resume">${t('pause.resume')}</button><button data-act="quit">${t('pause.quit')}</button></div>${DF.Touch.on ? autoSeg('pause') : ctrlSeg('pause')}<p class="sub keys-line">${hintText(S.game.cfg)}</p>${sndSeg('pause')}`, { noFocus: true });
  }

  // medaile za misi: list = Progress.judge, had = maska dřív získaných, fresh = nově získané
  function medalRow(list, had, fresh) {
    if (!list.length) return '';
    const val = { time: (q) => `${mmss(Math.ceil(q.v))} / ${mmss(q.need)}`, acc: (q) => `${Math.floor(q.v * 100 + 1e-6)} % / ${Math.round(q.need * 100)} %`, safe: (q) => t('medal.safe.v', { n: q.v }) };
    return `<div class="medals">${list.map((q, i) => `<div class="medal${(had | fresh) >> i & 1 ? ' on' : ''}${fresh >> i & 1 ? ' fresh' : ''}"><i class="md"></i><b>${t('medal.' + q.k)}</b><span class="${q.ok ? 'ok' : ''}">${val[q.k](q)}</span></div>`).join('')}</div>`;
  }
  // Nejbližší medaile, která po vyhrané misi těsně chyběla: důvod zkusit to znovu.
  function nearMedal(list, had) {
    const miss = list.map((q, i) => ({ q, i, k: q.ok || had >> i & 1 ? 9 : q.k === 'time' ? (q.v - q.need) / q.need / 0.3 : q.k === 'acc' ? (q.need - q.v) / 0.1 : q.v / 1.5 }));
    const best = miss.filter((m) => m.k <= 1).sort((a, b) => a.k - b.k)[0];
    if (!best) return '';
    const { q } = best, n = q.k === 'time' ? (Math.max(1, Math.ceil((q.v - q.need) * 10 - 1e-6)) / 10).toLocaleString(DF.lang) : Math.max(1, Math.round(q.need * 100) - Math.floor(q.v * 100 + 1e-6)); // stejná čísla jako na kartě medaile
    return `<p class="near">${t('near.' + q.k, { medal: t('medal.' + q.k), n })}</p>`;
  }
  // povýšení a zbarvení, které s ním přišlo
  function rankUp(before) {
    const now = Pr.rank().i;
    if (now <= before) return '';
    DF.Audio.goal(true);
    const paints = Object.keys(DF.PAINTS).filter((id) => DF.PAINTS[id].rank > before && DF.PAINTS[id].rank <= now);
    return `<p class="promo">${t('rank.up', { rank: t('rank.' + now) })}${paints.map((id) => `<br>${t('rank.paint', { paint: t('paint.' + id) })}`).join('')}</p>`;
  }

  // zápis do deníku pilota, jednou za let; vrací poprvé sestřelená esa
  function logFlight(g) {
    if (g.mode !== 'bots' || g.training || !g.slots.length) return [];
    if (S.logged) return S.logged;
    return (S.logged = Pr.logFlight(g, S.viewSlots[0]));
  }
  // po prohře: náhodná rada a nabídka lehčí obtížnosti
  function levelTip(i = S.level) { const two = S.mode === 'local' && S.coop; return DF.levelTip(i, DF.Touch.on && !two ? 'Touch' : CTRL[DF.Input.ctrl], S.era, two); }
  // Ztratil-li se hlavní úkol, pomůže rada k němu; došly-li letouny, rada proti tomu, co jich zničilo nejvíc. Host online hry příčinu nezná.
  const TASK_TIP = { home: 12, city: 13, rescue: 14 }; // kolikátá mise učí to, na čem ztroskotal zvláštní rozkaz
  function lossTip(g) {
    if (g.over.why) return `<p class="sub">${t('over.tip')}${levelTip(g.cfg.orders ? TASK_TIP[g.over.why] : S.level)}</p>`;
    const lost = {}; let all = 0;
    for (const sl of g.slots) for (const k in sl.lostTo || {}) { lost[k] = (lost[k] || 0) + sl.lostTo[k]; all += sl.lostTo[k]; }
    const worst = Object.keys(lost).sort((a, b) => lost[b] - lost[a])[0], sure = worst && lost[worst] * 2 >= all;
    const list = t(sure ? 'over.tips.' + worst : 'over.tips'), key = (n) => t(DF.Touch.on ? 'tip.aceTouch' : 'tip.aceKey', { n });
    return `<p class="sub">${sure && all > 1 ? t('over.lostTo', { n: lost[worst], all, by: t('over.lostTo.' + worst) }) + '<br>' : ''}${t('over.tip')}${any(list).replace(/\{a(\d)\}/g, (m, n) => key(n)).replace('{flare}', DF.Hud.keys().flare)}</p>`;
  }
  // kdo co dokázal: v souboji po týmech, ve spolupráci i s body
  function crewTable(g) {
    const me = S.local ? -1 : S.viewSlots[0], order = g.slots.map((sl, i) => i).sort((a, b) => (g.coop ? 0 : g.teamOf(a) - g.teamOf(b)) || a - b);
    const row = (i) => { const sl = g.slots[i]; return `<tr class="${i === me ? 'me ' : ''}${g.coop ? '' : g.teamOf(i) === g.teamOf(Math.max(0, me)) ? 'us' : 'them'}"><td>${DF.Hud.who(g, i)}</td>${g.coop ? `<td>${sl.score || 0}</td>` : ''}<td>${sl.kills || 0}</td><td>${sl.assists || 0}</td></tr>`; };
    return `<table class="crew"><tr><th>${t('tab.pilot')}</th>${g.coop ? `<th>${t('tab.points')}</th>` : ''}<th>${t('tab.kills')}</th><th>${t('tab.assists')}</th></tr>${order.map(row).join('')}</table>`;
  }
  const votesLine = (g) => (g.cfg.online && S.role === 'host' ? `<p class="votes">${votes()}</p>` : '');
  // čím mise skončila
  const winText = (g) => { const lv = g.levelDef; return lv.rescue ? 'over.rescue' : lv.recon ? 'over.recon' : lv.column ? 'over.column' : lv.city ? 'over.city' : 'over.targets'; };
  // nesplněný vedlejší cíl ve výsledku; hláška za letu u některých ještě radí, co dál, proto mají vlastní text
  const lostLine = (k) => `<p class="sub">${t((['escort', 'column', 'city'].includes(k) ? 'over.goal.' : 'goal.lost.') + k, { target: DF.targetName('airship', S.era) })}</p>`;
  const lossText = (g) => (g.over.why ? 'over.why.' + g.over.why : 'over.noPlanes');
  const easierBtn = (diff) => (S.mode === 'online' || diff === 'easy' ? '' : `<button data-act="easier">${t('over.easier', { diff: t('diff.' + DF.DIFFS[DF.DIFFS.indexOf(diff) - 1]) })}</button>`);
  const teamScore = (g) => g.slots.reduce((n, sl) => n + (sl.score || 0), 0);
  // Výsledek se zapíše hned, jak padne rozhodnutí, ne až s výsledkovou obrazovkou: kdo mezitím zavře kartu, o nic nepřijde.
  // Vrací i předchozí rekordy, ať obrazovka pozná, co je nové.
  function settle(g) {
    if (S.result && S.result.g === g) return S.result;
    const r = S.result = { g, rank0: Pr.rank().i, score: teamScore(g), fresh: [], prev: 0, had: 0, medals: [], won: 0 }, diff = g.cfg.diff, win = !!g.over.win;
    if (g.cfg.online && S.role === 'host' && DF.Net.connected()) DF.Net.relay({ k: 'end', s: shot(g), film: willFilm(g) }); // host se o výsledku dozví hned, i kdyby hostitel vzápětí odešel
    if (g.training) Pr.setTrained();
    if (g.mode === 'versus' && !g.over.draw) S.tally[g.teamOf(g.over.winner)]++; // stav odvet, dokud se nezmění sestava
    if (g.training || g.mode !== 'bots') return r;
    r.fresh = logFlight(g);
    if (g.survival) r.old = Pr.setSurvival(S.era, diff, g.over.wave, r.score, g.slots.length);
    else if (g.cfg.front) { r.old = Pr.setFront(S.era, diff, g.over.front || 0, r.score, g.slots.length); r.prev = r.old.score; }
    else if (g.cfg.orders) { // zvláštní rozkaz: mimo kampaň, rekord a bod má jen splněný rozkaz dne
      const day = DF.isDaily(g.cfg.orders) ? g.cfg.orders : 0;
      if (!win || !day) return r;
      if (!g.coop) { r.prev = Pr.dayBest(S.era, diff, day); Pr.setDayBest(S.era, diff, day, r.score); }
      r.point = Pr.setDay(day);
    } else { // rekordy a medaile patří sólovým letům, postup v kampani se počítá i ve dvou
      if (!g.coop) { r.prev = Pr.best(S.era, S.level, diff); if (r.score > r.prev) Pr.setBest(S.era, S.level, diff, r.score); }
      if (!win) return r;
      if (S.level <= Pr.done(S.era)) Pr.setDone(S.era, S.level + 1); // host online hry mohl letět misi, kterou ještě nemá odemčenou
      r.had = Pr.medals(S.era, S.level);
      if (!g.coop && !(g.over.lost || []).includes('scout')) r.medals = Pr.judge(g); // jediný cíl unikl: bez medailí
      r.won = Pr.award(S.era, S.level, r.medals.reduce((m, q, i) => m | (q.ok ? 1 << i : 0), 0));
    }
    return r;
  }
  // note: proč hra skončila (odešel druhý hráč)
  function showOver(g, note) {
    stopFilm();
    S.state = 'over';
    if (g.cfg.online && S.role === 'host' && DF.Net.connected()) DF.Net.relay({ k: 'end', s: shot(g), shown: true }); // výsledek server nezahodí ani pomalému spojení
    const online = !!g.cfg.online, alone = online && !S.role, diff = g.cfg.diff; // obtížnost hry: host má vlastní nastavení
    const me = S.viewSlots[0];
    let html;
    const res = settle(g);
    if (g.training) {
      html = `<div class="big win">${t('tr.done')}</div><p class="sub">${t('tr.doneSub')}</p>
        <div class="btns">${Pr.done(S.era) ? '' : `<button class="primary" data-act="first">${t('tr.first')}</button>`}<button data-act="levels">${t('over.levels')}</button><button data-act="retry">${t('tr.again')}</button><button class="ghost" data-act="quit">${t('btn.mainMenu')}</button></div>`;
    } else if (g.mode === 'bots') {
      const { rank0, fresh, score } = res;
      const scoreLine = (prev) => `<p class="score-line">${t('over.score', { n: score })}${score > prev && prev ? t('over.newBest') : prev ? t('over.best', { n: prev }) : ''}</p>`;
      let head, sub, btns, body;
      if (g.survival) {
        const wave = g.over.wave, old = res.old, reach = g.coop ? 0 : Pr.WAVES.find((w) => w > wave);
        head = `<div class="big lose">${t('sv.name')}</div>`;
        sub = `<p class="sub">${t('sv.over', { n: wave })}${old.wave && wave > old.wave ? t('over.newBest') : ''}${reach ? `<br>${t('sv.reach', { n: reach })}` : ''}</p>`;
        body = scoreLine(old.score);
        btns = `<button class="primary" data-act="retry">${t('over.retry')}</button>`;
      } else if (g.cfg.front) {
        const win = !!g.over.win, p = g.over.front || 0;
        head = `<div class="big ${win ? 'win' : 'lose'}">${t(win ? 'fr.won' : 'fr.lost')}</div>`;
        sub = `<p class="sub">${t(win ? (p > 95 ? 'fr.total' : 'fr.held') : !p ? 'over.noPlanes' : p < 5 ? 'fr.lostHq' : 'fr.lostTime', { p })}${res.old.share && p > res.old.share ? t('over.newBest') : ''}</p>`;
        body = scoreLine(res.prev) + (win ? '' : p ? `<p class="sub">${t('over.tip')}${t('fr.tip')}</p>` : lossTip(g));
        if (res.old.first && !g.coop) body += `<p class="promo">${t('fr.first')}</p>`;
        btns = `<button class="primary" data-act="retry">${t(win ? 'over.again' : 'over.retry')}</button>${win ? '' : easierBtn(diff)}`;
      } else if (g.cfg.orders) {
        const win = !!g.over.win;
        head = `<div class="big ${win ? 'win' : 'lose'}">${t(win ? 'over.done' : 'over.lost')}</div>`;
        sub = `<p class="sub">${win ? DF.ordersName(g.cfg.orders) : t(lossText(g))}</p>`;
        if (win) sub += (g.over.bonus ? `<p class="sub">${t('over.bonus', { n: g.over.bonus })}</p>` : '') + (g.over.lost || []).map(lostLine).join('');
        body = scoreLine(res.prev);
        if (!win) body += lossTip(g);
        if (res.point) body += `<p class="promo">${t('ord.point')}</p>`;
        btns = win ? `<button class="primary" data-act="orders" data-other>${t('ord.other')}</button><button data-act="retry">${t('over.again')}</button>` : `<button class="primary" data-act="retry">${t('over.retry')}</button>${easierBtn(diff)}<button data-act="orders" data-other>${t('ord.other')}</button>`;
      } else {
        const last = S.level >= DF.LEVELS.length - 1;
        body = scoreLine(res.prev);
        if (g.over.win) {
          const lost = g.over.lost || [];
          // vedlejší cíle: získaný bonus a co se nepovedlo
          const bonusLine = (g.over.bonus ? `<p class="sub">${t('over.bonus', { n: g.over.bonus })}</p>` : '') + lost.map(lostLine).join('');
          const all = last && Pr.done(S.era) >= DF.LEVELS.length; // host online hry mohl letět rovnou poslední misi
          if (all) S.party = 14; // ohňostroj
          head = `<div class="big win">${t(last ? 'over.victory' : 'over.done')}</div>`;
          sub = `<p class="sub">${t(all ? 'over.allDone' : lost.includes('scout') ? 'goal.lost.scout' : winText(g), all ? { n: DF.LEVELS.length } : { n: g.rescued(), of: g.airmen().length })}</p>${lost.includes('scout') ? (g.coop ? '' : `<p class="sub">${t('over.noMedals')}</p>`) : bonusLine}`;
          body += medalRow(res.medals, res.had, res.won) + nearMedal(res.medals, res.had);
          btns = `${last ? '' : `<button class="primary" data-act="next">${t('over.next')}<small>${S.level + 2}. ${DF.levelName(S.level + 1)}</small><small class="goal">${DF.levelGoal(S.level + 1, S.era)}</small></button>`}<button data-act="retry">${t('over.again')}</button>`;
        } else {
          head = `<div class="big lose">${t('over.lost')}</div>`;
          sub = `<p class="sub">${t(lossText(g))}</p>`;
          body += lossTip(g);
          btns = `<button class="primary" data-act="retry">${t('over.retry')}</button>${easierBtn(diff)}`;
        }
      }
      if (g.coop) body += crewTable(g);
      if (Pr.unsaved()) body += `<p class="near">${t('over.unsaved')}</p>`;
      if (fresh.length) body += `<p class="promo">${fresh.map((id) => t('over.ace', { name: t('foe.' + id) })).join('<br>')}</p>`;
      html = `${note ? `<p class="sub">${note}</p>` : ''}${head}${sub}${body}${rankUp(rank0)}
        <div class="btns">${alone ? '' : online && S.role === 'guest' ? `<div class="nextup">${nextUp()}</div>` : `${votesLine(g)}${btns}<button data-act="levels">${t('over.levels')}</button>`}${quitBtn(g)}</div>`;
    } else {
      const teams = g.slots.length > 2, draw = !!g.over.draw, w = g.over.winner, won = !draw && g.teamOf(w) === g.teamOf(me);
      const a = g.teamKills(0), b = g.teamKills(1);
      let head;
      if (draw) head = t('over.draw');
      else if (S.local) head = t('over.pWins', { n: w + 1 });
      else head = t(won ? (teams ? 'over.teamWin' : 'over.youWin') : teams ? 'over.teamLose' : 'over.youLose');
      html = `${note ? `<p class="sub">${note}</p>` : ''}<div class="big ${draw || S.local || won ? 'win' : 'lose'}">${head}</div><p class="sub">${t('over.duel', { a, b })}${S.tally[0] + S.tally[1] > 1 ? `<br><b>${t('over.tally', { a: S.tally[0], b: S.tally[1] })}</b>` : ''}</p>${teams ? crewTable(g) : ''}
        <div class="btns">${alone ? '' : online && S.role === 'guest' ? `<p>${t('over.waitRematch')}</p>${againBtn()}` : `${votesLine(g)}<button class="primary" data-act="retry">${t('over.rematch')}</button>`}${quitBtn(g)}</div>`;
    }
    ui(html, { cls: '', noFocus: true });
    if (alone || !online) return;
    syncRoom();
    if (S.role === 'host') { if (!S.coop || S.surv || S.front) { announce(); prepareNext(hostCfg()); } } // odveta má pokaždé jinou krajinu
    else if (S.next) prepareNext(roomCfg()); // hostitel ji ohlásil, když se tu ještě dolétávalo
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
      if (q.get('auto') === 'coop') { S.mode = 'local'; S.coop = true; S.types = [type, q.get('plane2') || type]; S.level = +(q.get('level') || 0); if (DF.DIFFS.includes(q.get('diff'))) S.diff = q.get('diff'); startGame(missionCfg(q.get('level') == null)); }
      else if (q.get('auto') === 'front') { S.mode = 'bots'; S.types[0] = type; S.front = true; if (DF.DIFFS.includes(q.get('diff'))) S.diff = q.get('diff'); startGame(Object.assign(missionCfg(), q.get('theme') ? { theme: q.get('theme'), land: q.get('land') || 'fields' } : {}, q.get('seed') ? { seed: +q.get('seed') } : {})); }
      else if (q.get('auto') === 'orders') { S.mode = 'bots'; S.types[0] = type; S.orders = +(q.get('seed') || DF.today()); startGame(missionCfg()); }
      else if (q.get('auto') === 'bots') { S.mode = 'bots'; S.types[0] = type; S.level = +(q.get('level') || 0); if (DF.DIFFS.includes(q.get('diff'))) S.diff = q.get('diff'); startGame({ mode: 'bots', era, level: S.level, diff: S.diff, players: [{ type }] }); }
      else { S.mode = 'local'; startGame({ mode: 'versus', era, target: 3, wings: +(q.get('wings') || 0), players: [{ type }, { type: q.get('plane2') || DF.PLAYER_CHOICES[era][1][0] }], theme: q.get('theme') || 'day', land: q.get('land') || 'fields' }); }
      return;
    }
    mainMenu();
    // odkaz od hostitele: kód je vyplněný, stačí potvrdit
    if (cleanCode(q.get('room')).length === 4) { S.mode = 'online'; S.role = 'guest'; S.tried = cleanCode(q.get('room')); onlineJoinForm(); }
  }
  boot();
  requestAnimationFrame(frame);
})();
