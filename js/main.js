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
    era: 1, level: 0, target: 5,
    types: [null, null], // zvolená letadla pro sloty
    role: null, // online: host | guest
    code: '', peer: false, guestType: null,
    game: null, viewSlots: [0], local: false,
    remoteIn: { pitch: 0, thr: 0, fire: false, bomb: false, ab: false }, remoteEdge: { flip: false, missile: false, flare: false, ace: 0 },
    overShown: false, camInit: false, lastSnap: 0, netAcc: 0,
  };
  window.__df = S;

  const ERA_NAME = DF.ERA_NAME;
  const prog = (era) => { try { return +localStorage.getItem('df_prog_' + era) || 0; } catch (e) { return 0; } };
  const setProg = (era, n) => { try { localStorage.setItem('df_prog_' + era, String(n)); } catch (e) { /* nic */ } };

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
  function setBackground(era, theme) {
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
    });
  }
  function clearUi() { $ui.innerHTML = ''; }
  function bar(v, max) { return `<i><em style="width:${Math.round(100 * Math.min(1, v / max))}%"></em></i>`; }

  const NATION = { GB: 'Británie', DE: 'Německo', US: 'USA', JP: 'Japonsko', RU: 'Rusko' };
  function planeCard(type, act) {
    const sp = PLANES[type];
    return `<div class="card" data-act="${act}" data-type="${type}">
      <canvas data-plane="${type}"></canvas>
      <b>${sp.name}</b>
      <div class="stat"><span>rychlost</span>${bar(sp.vmax - 150, 500)}</div>
      <div class="stat"><span>obratnost</span>${bar(sp.turn - 1.5, 1.8)}</div>
      <div class="stat"><span>pancíř</span>${bar(sp.hp - 10, 22)}</div>
      <div class="stat"><span>bomby</span>${bar(sp.bombs, 4)}</div>
      ${sp.missiles ? `<div class="stat"><span>rakety</span>${bar(sp.missiles, 6)}</div>` : ''}
      <div style="opacity:.7;margin-top:4px">${NATION[sp.nation] || sp.nation}</div>
    </div>`;
  }

  // ------------------------------------------------------------ obrazovky
  function mainMenu() {
    S.state = 'menu'; S.game = null;
    setBackground(S.era, 'day');
    $hint.textContent = '';
    ui(`<h1>DOGFIGHTS<small>LETECKÉ SOUBOJE 1914 – DNES</small></h1>
      <div class="btns">
        <button class="primary" data-act="pickEra" data-mode="bots">Hra proti botům</button>
        <button data-act="pickEra" data-mode="local">Dva hráči – jedna klávesnice</button>
        <button data-act="pickEra" data-mode="online">Online hra pro dva</button>
        <button class="ghost" data-act="controls">Ovládání</button>
      </div>`);
  }

  function controls() {
    const rot = DF.Input.ctrl === 'rot';
    const k = (...a) => a.map((x) => `<kbd>${x}</kbd>`).join('');
    const rows = rot
      ? `<tr><td>Otáčet proti / po směru hodinek</td><td>${k('←', '→')} nebo ${k('A', 'D')}</td><td>${k('A', 'D')}</td><td>${k('←', '→')}</td></tr>
         <tr><td>Plyn přidat / ubrat</td><td>${k('↑', '↓')} nebo ${k('W', 'S')}</td><td>${k('W', 'S')}</td><td>${k('↑', '↓')}</td></tr>
         <tr><td>Střelba</td><td>${k('Mezerník')} / ${k('F')}</td><td>${k('F')} / ${k('Mezerník')}</td><td>${k('Enter')}</td></tr>
         <tr><td>Bomba</td><td>${k('Shift')} / ${k('Ctrl')} / ${k('E')}</td><td>${k('E')}</td><td>${k('/')}</td></tr>`
      : `<tr><td>Náklon nahoru / dolů</td><td>${k('W', 'S')} nebo ${k('↑', '↓')}</td><td>${k('W', 'S')}</td><td>${k('↑', '↓')}</td></tr>
         <tr><td>Plyn přidat / ubrat</td><td>${k('D', 'A')} nebo ${k('→', '←')}</td><td>${k('D', 'A')}</td><td>${k('→', '←')}</td></tr>
         <tr><td>Střelba</td><td>${k('Mezerník')} / ${k('F')}</td><td>${k('F')} / ${k('Mezerník')}</td><td>${k('Enter')}</td></tr>
         <tr><td>Bomba</td><td>${k('E')} / ${k('Ctrl')}</td><td>${k('E')}</td><td>${k('/')}</td></tr>
         <tr><td>Převrátit letoun</td><td>${k('Q')} / ${k('Shift')}</td><td>${k('Q')}</td><td>${k('Shift')} vpravo</td></tr>`;
    ui(`<h2>Ovládání</h2>
      <div class="row seg">
        <button class="${rot ? 'primary' : ''}" data-act="setCtrl" data-m="rot">Rotační (doporučeno)</button>
        <button class="${rot ? '' : 'primary'}" data-act="setCtrl" data-m="pilot">Pilotní (klasické)</button>
      </div>
      <p class="sub">${rot ? 'Šipka doleva letoun vždy otáčí proti směru hodinek, doprava po směru – bez ohledu na to, kam letí.<br>Letoun se sám převrací kolem osy, ovládání se ale nikdy neobrátí.' : 'Náklon je z pohledu pilota: W zvedá nos. Po převratu (Q) se smysl otočí s letounem.'}</p>
      <table class="keys">
        <tr><th></th><th>Hra proti botům / online</th><th>Hráč 1 (lokálně)</th><th>Hráč 2 (lokálně)</th></tr>
        ${rows}
        <tr><td>Esa: přemet · obrat · kouř · výkrut</td><td>${k('1', '2', '3', '4')}</td><td>${k('1', '2', '3', '4')}</td><td>Num ${k('1', '2', '3', '4')}</td></tr>
        <tr><td>Raketa (moderní)</td><td>${k('R')}</td><td>${k('R')}</td><td>${k("'")}</td></tr>
        <tr><td>Světlice (moderní)</td><td>${k('C')}</td><td>${k('C')}</td><td>${k(';')}</td></tr>
        <tr><td>Přídavné spalování</td><td>${k('Z')} (držet)</td><td>${k('Z')}</td><td>${k('Num 0')} / ${k('AltGr')}</td></tr>
        <tr><td>Pauza / zvuk</td><td colspan="3">${k('Esc')} / ${k('M')}</td></tr>
      </table>
      <p class="sub"><b>Gamepad:</b> levá páčka ${rot ? 'doleva/doprava otáčí' : 'nahoru/dolů náklon · LB převrátit'} · RT/LT plyn · A střelba · X bomba · B raketa · Y světlice · RB přídavné spalování · d-pad esa (↑ přemet, → obrat, ↓ kouř, ← výkrut) · Start pauza</p>
      <p class="sub"><b>Esa:</b> přemet = smyčka · obrat = půl smyčky a let opačným směrem · kouřová clona = nepřátelé vás za ní nevidí · výkrut = chvíli uhýbáte střelám.<br>
      Poškozený letoun hůř zatáčí a táhne k zemi. Série sestřelů bez zásahu zvyšuje násobič skóre (až ×5), každých 5000 bodů život navíc.<br>
      Raketa se navede jen na zamčený cíl – držte nepřítele v zaměřovači, dokud rámeček nezčervená. Na raketu platí světlice a prudká zatáčka.<br>
      Při nízké rychlosti letoun ztratí vztlak – přidejte plyn a zamiřte nosem dolů. Za horizont se svět zacykluje.</p>
      <div class="btns"><button data-act="mainMenu">Zpět</button></div>`);
  }

  function pickEra(d) {
    if (d && d.mode) S.mode = d.mode;
    ui(`<h2>Vyberte éru</h2><p class="sub">${{ bots: 'Hra proti botům – 10 levelů', local: 'Duel dvou hráčů na jedné klávesnici', online: 'Online duel – vy jste hostitel' }[S.mode]}</p>
      <div class="row">
        <div class="card era-card" data-act="era" data-era="1"><h3>1914 – 1918</h3><b>Dvouplošníky</b>Sopwith Camel, S.E.5a,<br>Fokker Dr.I, Albatros D.V<br><br>pomalé, obratné, kulomety,<br>zákopy a ostnatý drát</div>
        <div class="card era-card" data-act="era" data-era="2"><h3>1939 – 1945</h3><b>Stíhačky</b>Spitfire, P-51 Mustang,<br>Messerschmitt Bf 109, Zero<br><br>rychlé, odolné, bomby,<br>města, továrny, letiště</div>
        <div class="card era-card" data-act="era" data-era="3"><h3>1990 – dnes</h3><b>Proudové stíhačky</b>F-16, F-35,<br>MiG-29, Su-27<br><br>kanóny, naváděné rakety, světlice,<br>přídavné spalování, raketová PVO</div>
      </div>
      <div class="btns"><button class="ghost" data-act="mainMenu">Zpět</button></div>`);
  }

  function pickPlane(slot, sideLock) {
    S.pickSlot = slot;
    const era = S.era;
    let list;
    if (sideLock != null) list = DF.PLAYER_CHOICES[era][sideLock];
    else list = [...DF.PLAYER_CHOICES[era][0], ...DF.PLAYER_CHOICES[era][1]];
    const title = S.mode === 'local' ? (slot === 0 ? 'Hráč 1 – vyberte letoun' : 'Hráč 2 – vyberte letoun (protistrana)') : S.mode === 'online' && S.role === 'guest' ? 'Vyberte svůj letoun' : 'Vyberte svůj letoun';
    ui(`<h2>${title}</h2><p class="sub">${ERA_NAME[era]}${sideLock != null ? ' – ' + DF.SIDE_NAME[era][sideLock] : ''}</p>
      <div class="row">${list.map((t) => planeCard(t, 'plane')).join('')}</div>
      <div class="btns"><button class="ghost" data-act="back">Zpět</button></div>`);
  }

  function levelSelect() {
    const done = prog(S.era);
    const buttons = DF.LEVELS.map((l, i) => {
      const locked = i > done;
      return `<button ${locked ? 'disabled' : ''} class="${i < done ? 'done' : ''}" data-act="level" data-level="${i}"><b>${i + 1}</b>${locked ? '🔒' : l.name}<small>${'★'.repeat(Math.ceil((i + 1) / 2))}</small></button>`;
    }).join('');
    ui(`<h2>Vyberte level</h2><p class="sub">${ERA_NAME[S.era]} · ${PLANES[S.types[0]].name} · splněno ${Math.min(done, 10)}/10</p>
      <div class="lv">${buttons}</div>
      <div class="btns"><button class="ghost" data-act="back">Zpět</button></div>`);
  }

  // briefing mise před startem levelu
  function briefing() {
    const lv = DF.LEVELS[S.level];
    setBackground(S.era, lv.theme);
    const rot = DF.Input.ctrl === 'rot';
    const tip = lv.tip === 'ctrl'
      ? (rot ? 'Šipkami ←/→ letoun otáčíte, ↑/↓ je plyn. Letoun se sám převrací – ovládání se nikdy neobrátí.' : 'W/S zvedá a sklání nos, A/D je plyn, Q letoun převrátí.')
      : lv.tip;
    const best = bestScore(S.era, S.level);
    ui(`<div class="brief">
        <div class="brief-lv">Mise ${S.level + 1} / ${DF.LEVELS.length} · ${ERA_NAME[S.era]}</div>
        <h2 class="brief-name">${lv.name}</h2>
        <p class="brief-text">${DF.levelBrief(lv, S.era)}</p>
        <hr>
        <h3>Tip</h3>
        <p class="brief-tip">${tip}</p>
        ${best ? `<p class="sub">Váš rekord: ${best} bodů</p>` : ''}
      </div>
      <div class="btns"><button class="primary" data-act="launch">Vzlet!</button><button class="ghost" data-act="levels">Zpět</button></div>`, { cls: 'dark' });
  }
  const bestScore = (era, lv) => { try { return +localStorage.getItem(`df_best_${era}_${lv}`) || 0; } catch (e) { return 0; } };
  const setBest = (era, lv, v) => { try { localStorage.setItem(`df_best_${era}_${lv}`, String(v)); } catch (e) { /* nic */ } };

  function targetSelect() {
    ui(`<h2>Do kolika sestřelů?</h2><p class="sub">První, kdo dosáhne cíle, vyhrává.</p>
      <div class="row">${[3, 5, 10].map((n) => `<button data-act="target" data-n="${n}">${n} sestřely</button>`).join('')}</div>
      <div class="btns"><button class="ghost" data-act="back">Zpět</button></div>`);
  }

  function onlineHostLobby() {
    ui(`<h2>Online místnost</h2>
      <p class="sub">Dejte spoluhráči tento kód (nebo adresu této stránky):</p>
      <div class="code">${S.code || '····'}</div>
      <p class="sub">Spoluhráč otevře <b>${location.host}</b> → Online hra → Připojit se.</p>
      <p id="peerst">${S.peer ? (S.guestType ? `Spoluhráč je připraven (${PLANES[S.guestType].name}).` : 'Spoluhráč se připojil – vybírá letoun…') : 'Čekám na spoluhráče…'}</p>
      <div class="btns"><button class="primary" data-act="onlineStart" ${S.peer && S.guestType ? '' : 'disabled'}>Začít hru</button><button class="ghost" data-act="leaveOnline">Zrušit</button></div>`);
  }

  function onlineJoinForm(msg) {
    ui(`<h2>Připojit se do hry</h2><p class="sub">Zadejte čtyřmístný kód od hostitele:</p>
      <input id="code" type="text" maxlength="4" autocomplete="off" autofocus>
      <div class="msg">${msg || ''}</div>
      <div class="btns"><button class="primary" data-act="join">Připojit</button><button class="ghost" data-act="mainMenu">Zpět</button></div>`);
    const inp = document.getElementById('code');
    inp.focus();
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') acts.join(); });
  }

  function onlineMenu() {
    ui(`<h2>Online hra</h2><p class="sub">Jeden hráč vytvoří místnost, druhý se připojí kódem.<br>Hra běží na hostiteli, server pouze přeposílá zprávy.</p>
      <div class="btns"><button class="primary" data-act="onlineHost">Vytvořit místnost</button><button data-act="onlineJoinForm">Připojit se kódem</button><button class="ghost" data-act="mainMenu">Zpět</button></div>`);
  }

  // ------------------------------------------------------------ akce
  const hist = [];
  const acts = {
    mainMenu() { leaveOnlineQuiet(); hist.length = 0; mainMenu(); },
    controls() { controls(); },
    setCtrl(d) { DF.Input.setCtrl(d.m); controls(); },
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
      const t = d.type;
      S.types[S.pickSlot] = t;
      if (S.mode === 'bots') {
        hist.push(() => pickPlane(0, null));
        levelSelect();
      } else if (S.mode === 'local') {
        if (S.pickSlot === 0) { hist.push(() => pickPlane(0, null)); pickPlane(1, 1 - PLANES[t].side); }
        else { hist.push(() => pickPlane(1, 1 - PLANES[S.types[0]].side)); targetSelect(); }
      } else if (S.mode === 'online') {
        if (S.role === 'guest') {
          S.guestType = t; DF.Net.relay({ k: 'ready', type: t });
          ui(`<h2>Připraveno</h2><p class="sub">Čekám, až hostitel zahájí hru…</p><p>${PLANES[t].name}</p><div class="btns"><button class="ghost" data-act="leaveOnline">Odejít</button></div>`);
        } else { hist.push(() => pickPlane(0, null)); targetSelect(); }
      }
    },
    level(d) { S.level = +d.level; briefing(); },
    launch() { startGame({ mode: 'bots', era: S.era, level: S.level, players: [{ type: S.types[0] }] }); },
    target(d) {
      S.target = +d.n;
      if (S.mode === 'local') startGame({ mode: 'versus', era: S.era, target: S.target, players: [{ type: S.types[0] }, { type: S.types[1] }], theme: randTheme() });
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
    next() { S.level++; S.state = 'menu'; S.game = null; setBackground(S.era, DF.LEVELS[S.level].theme); briefing(); },
    levels() { levelSelect(); S.state = 'menu'; setBackground(S.era, 'day'); },
  };

  const randTheme = () => ['day', 'dawn', 'fog', 'overcast', 'sunset', 'dusk'][Math.floor(Math.random() * 6)];

  // ------------------------------------------------------------ online
  function leaveOnlineQuiet() { if (DF.Net.connected()) DF.Net.close(); S.role = null; S.peer = false; S.guestType = null; S.code = ''; }

  async function createRoom() {
    S.role = 'host'; S.peer = false; S.guestType = null;
    ui('<h2>Připojuji se k serveru…</h2>');
    try { await DF.Net.connect(); } catch (e) { ui(`<h2>Server není dostupný</h2><p class="sub">Spusťte <b>node server.js</b> a otevřete hru přes adresu serveru.</p><div class="btns"><button data-act="mainMenu">Zpět</button></div>`); return; }
    bindNet();
    DF.Net.send({ t: 'create' });
  }

  function bindNet() {
    DF.Net.on('created', (m) => { S.code = m.code; onlineHostLobby(); });
    DF.Net.on('peer', (m) => {
      if (S.role !== 'host') { if (m.closed) peerGone('Hostitel hru ukončil.'); return; }
      S.peer = m.joined; if (!m.joined) S.guestType = null;
      if (m.joined) DF.Net.relay({ k: 'cfg', era: S.era, hostType: S.types[0], target: S.target, theme: null });
      if (S.state === 'menu') onlineHostLobby();
      else if (!m.joined) peerGone('Spoluhráč se odpojil.');
    });
    DF.Net.on('joined', () => { ui('<h2>Připojeno</h2><p class="sub">Čekám na nastavení od hostitele…</p>'); });
    DF.Net.on('error', (m) => onlineJoinForm(m.msg));
    DF.Net.on('close', () => { if (S.mode === 'online' && S.role) peerGone('Spojení se serverem bylo ztraceno.'); });
    DF.Net.on('relay', (m) => onRelay(m.d));
  }

  function peerGone(msg) {
    if (S.state === 'play' || S.state === 'pause' || S.state === 'over') S.state = 'menu';
    leaveOnlineQuiet();
    ui(`<h2>${msg}</h2><div class="btns"><button data-act="mainMenu">Hlavní menu</button></div>`);
  }

  async function joinRoom() {
    const code = (document.getElementById('code').value || '').trim();
    if (code.length < 4) return onlineJoinForm('Zadejte čtyřmístný kód.');
    S.mode = 'online'; S.role = 'guest';
    try { await DF.Net.connect(); } catch (e) { return onlineJoinForm('Server není dostupný.'); }
    bindNet();
    DF.Net.send({ t: 'join', code });
  }

  let hostCfg = null;
  function onRelay(d) {
    if (d.k === 'cfg' && S.role === 'guest') { // host poslal nastavení
      S.era = d.era; S.target = d.target; S.mode = 'online';
      S.hostType = d.hostType;
      setBackground(S.era, 'day');
      S.pickSlot = 1;
      pickPlane(1, 1 - PLANES[d.hostType].side);
    } else if (d.k === 'ready' && S.role === 'host') {
      S.guestType = d.type;
      if (S.state === 'menu') onlineHostLobby();
    } else if (d.k === 'start' && S.role === 'guest') {
      startGame(Object.assign({}, d.cfg, { remote: true, online: true }), 1);
    } else if (d.k === 'in' && S.role === 'host') {
      S.remoteIn = d.i;
      for (const k of ['flip', 'missile', 'flare']) if (d.i[k]) S.remoteEdge[k] = true;
      if (d.i.ace) S.remoteEdge.ace = d.i.ace;
    } else if (d.k === 'snap' && S.role === 'guest') {
      if (S.game && S.game.cfg.remote) { S.game.applySnapshot(d.s); S.lastSnap = performance.now(); }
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
    S.state = 'play'; S.overShown = false; S.camInit = false;
    S.remoteIn = { pitch: 0, thr: 0, fire: false, bomb: false, ab: false }; S.remoteEdge = { flip: false, missile: false, flare: false, ace: 0 };
    R.setScene(cfg.era, S.game.themeName);
    R.clearFx();
    DF.Input.clearEdges();
    clearUi();
    const jet = PLANES[cfg.players[0].type].jet;
    const rot = DF.Input.ctrl === 'rot';
    $hint.textContent = S.local
      ? (rot ? 'Hráč 1: A/D otáčení · W/S plyn · F · E · 1–4 esa' : 'Hráč 1: W S A D · F · E · Q · 1–4 esa') + (jet ? ' · R raketa · C světlice · Z AB' : '') +
        (rot ? '        Hráč 2: ←/→ otáčení · ↑/↓ plyn · Enter · / · Num 1–4' : '        Hráč 2: ↑ ↓ ← → · Enter · / · Shift · Num 1–4') + (jet ? " · ' raketa · ; světlice · Num0 AB" : '')
      : (rot ? '←/→ otáčení · ↑/↓ plyn · Mezerník střelba · Shift/Ctrl bomba · 1–4 esa' : 'W/S náklon · A/D plyn · Mezerník střelba · E bomba · Q převrátit · 1–4 esa') +
        (jet ? ' · R raketa · C světlice · Z přídavné spalování' : '') + ' · Esc pauza';
    setTimeout(() => { if (S.state === 'play') $hint.textContent = ''; }, 9000);
  }

  // ------------------------------------------------------------ herní smyčka
  let last = performance.now(), netSendT = 0, snapT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    dt = Math.min(dt, 0.1);
    const g = S.game;
    if (S.state === 'menu' || !g) {
      updateDemo(dt);
      R.updateFx(demo, dt);
      R.draw(demo, []);
      DF.Audio.engine(false, 0, 0, S.era);
      DF.Audio.cockpit(null);
      if (DF.Input.pollMenu()) { const b = $ui.querySelector('button.primary:not([disabled])') || $ui.querySelector('button:not([disabled])'); if (b) b.click(); }
      DF.Input.clearEdges(); DF.Input.pausePressed();
      return;
    }

    if (DF.Input.pausePressed()) {
      if (S.state === 'play') {
        S.state = 'pause';
        ui(`<h2>Pauza</h2>${S.mode === 'online' ? '<p class="sub">Hra online běží dál.</p>' : ''}<div class="btns"><button class="primary" data-act="resume">Pokračovat</button><button data-act="quit">Ukončit hru</button></div>`);
      } else if (S.state === 'pause') { S.state = 'play'; clearUi(); }
    }
    if (S.state !== 'play' && DF.Input.pollMenu()) { const b = $ui.querySelector('button.primary:not([disabled])') || $ui.querySelector('button:not([disabled])'); if (b) b.click(); }
    const online = !!g.cfg.online;
    const paused = S.state === 'pause' && !online;
    if (online && S.state === 'pause') { /* jen overlay */ }

    if (!paused) {
      if (g.cfg.remote) {
        // klient: odeslat vstup, extrapolovat
        const inp = DF.Input.read('single')[0];
        netSendT -= dt;
        const pend = S.pending || (S.pending = {});
        for (const k of ['flip', 'missile', 'flare']) if (inp[k]) pend[k] = true;
        if (inp.ace) pend.ace = inp.ace;
        if (netSendT <= 0) {
          netSendT = 1 / 30;
          DF.Net.relay({ k: 'in', i: { rot: inp.rot, turn: inp.turn, pitch: inp.pitch, thr: inp.thr, fire: inp.fire, bomb: inp.bomb, ab: inp.ab, flip: !!pend.flip, missile: !!pend.missile, flare: !!pend.flare, ace: pend.ace || 0 } });
          S.pending = {};
        }
        g.extrapolate(dt);
        g.t += dt;
      } else {
        const inputs = S.local ? DF.Input.read('local') : DF.Input.read('single');
        if (online) { inputs[1] = Object.assign({}, S.remoteIn, S.remoteEdge); }
        const n = Math.max(1, Math.ceil(dt * 60));
        for (let i = 0; i < n; i++) {
          g.step(dt / n, inputs);
          for (const k of inputs) if (k) { k.flip = k.missile = k.flare = false; k.ace = 0; }
        }
        S.remoteEdge = { flip: false, missile: false, flare: false, ace: 0 };
        if (online) {
          snapT -= dt;
          if (snapT <= 0) { snapT = 1 / 30; DF.Net.relay({ k: 'snap', s: g.snapshot() }); }
        }
      }
    }

    // efekty a zvuk
    R.consumeEvents(g, S.viewSlots);
    if (!paused) R.updateFx(g, dt);

    // kamera
    updateCamera(g, dt);
    R.draw(g, S.viewSlots);
    DF.Hud.draw(R.ctx(), g, { local: S.local, viewSlots: S.viewSlots });

    // motor
    const me = g.humanPlane(S.viewSlots[0]);
    if (me && me.st === 'fly' && !paused) DF.Audio.engine(true, me.v, me.thr, g.era, me.ab); else DF.Audio.engine(false, 0, 0, g.era);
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

  const camState = { tx: 0, ty: -400 };
  function updateCamera(g, dt) {
    const { w, h } = R.size();
    const base = R.baseZoom();
    let tx = camState.tx, ty = camState.ty, zoom = base;
    if (S.local) {
      const a = g.humanPlane(0), b = g.humanPlane(1);
      if (a && b && a.st !== 'gone' && b.st !== 'gone') {
        const ddx = DF.dx(a.x, b.x), ddy = b.y - a.y;
        tx = a.x + ddx / 2; ty = (a.y + b.y) / 2 - 30;
        zoom = DF.clamp(Math.min((w * 0.72) / (Math.abs(ddx) + 360), (h * 0.7) / (Math.abs(ddy) + 300)), 0.32, base);
      } else {
        const p = a && a.st !== 'gone' ? a : b;
        if (p) { tx = p.x; ty = p.y - 30; }
      }
    } else {
      const p = g.humanPlane(S.viewSlots[0]);
      if (p && p.st !== 'gone') {
        tx = p.x + p.vx * 0.45; ty = p.y + p.vy * 0.25 - 40;
        const sp = PLANES[p.type];
        zoom = base * (1.04 - 0.16 * Math.min(1, p.v / sp.vmax)) * (sp.cls === 'bomber' ? 0.85 : 1) * (sp.jet ? 0.8 : 1);
        // zem držet v záběru (orientace), dokud tím letoun nevytlačíme k hornímu okraji
        const groundTy = DF.terrain(p.x) - (h * 0.32) / zoom;
        const maxLow = p.y + (h * 0.3) / zoom;
        ty = Math.max(ty, Math.min(groundTy, maxLow));
      }
    }
    // země nesmí zmizet z obrazu
    ty = Math.min(ty, 100 - h / (2 * zoom));
    camState.tx = tx; camState.ty = ty;
    if (!S.camInit) { R.snapCamera(tx, ty, zoom); S.camInit = true; }
    else R.setCamera(tx, ty, zoom, dt);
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
      const scoreLine = `<p class="score-line">Skóre <b>${score}</b>${score > prevBest && prevBest ? ' – nový rekord!' : prevBest ? ` · rekord ${prevBest}` : ''}</p>`;
      if (g.over.win) {
        setProg(S.era, Math.max(prog(S.era), S.level + 1));
        html = `<div class="big win">${last ? 'Vítězství!' : 'Mise splněna'}</div><p class="sub">${last ? 'Všech 10 misí dokončeno – jste eso nad frontou!' : 'Všechny cíle mise byly zničeny.'}</p>${scoreLine}
        <div class="btns">${last ? '' : '<button class="primary" data-act="next">Další level</button>'}<button data-act="retry">Hrát znovu</button><button data-act="levels">Výběr levelu</button><button class="ghost" data-act="quit">Hlavní menu</button></div>`;
      } else {
        html = `<div class="big lose">Sestřeleni</div><p class="sub">Došly vám letouny.</p>${scoreLine}
        <div class="btns"><button class="primary" data-act="retry">Zkusit znovu</button><button data-act="levels">Výběr levelu</button><button class="ghost" data-act="quit">Hlavní menu</button></div>`;
      }
    } else {
      const w = g.over.winner;
      const a = g.slots[0].kills, b = g.slots[1].kills;
      let head;
      if (S.local) head = `Vítězí hráč ${w + 1}!`;
      else head = w === me ? 'Vyhráli jste!' : 'Prohráli jste';
      html = `<div class="big ${S.local || w === me ? 'win' : 'lose'}">${head}</div><p class="sub">Skóre ${a} : ${b}</p>
        <div class="btns">${online && S.role === 'guest' ? '<p>Čekám, zda hostitel nabídne odvetu…</p>' : '<button class="primary" data-act="retry">Odveta</button>'}<button class="ghost" data-act="quit">Hlavní menu</button></div>`;
    }
    ui(html, { cls: '' });
  }

  window.addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !(e.target && e.target.tagName === 'INPUT')) DF.Audio.toggleMute(); });

  // ------------------------------------------------------------ automatický start pro testy: ?auto=bots&era=1&level=0&plane=camel
  function boot() {
    const q = new URLSearchParams(location.search);
    if (q.get('auto')) {
      const era = +(q.get('era') || 1);
      S.era = era;
      const type = q.get('plane') || DF.PLAYER_CHOICES[era][0][0];
      if (q.get('auto') === 'bots') { S.mode = 'bots'; S.types[0] = type; S.level = +(q.get('level') || 0); startGame({ mode: 'bots', era, level: S.level, players: [{ type }] }); }
      else { S.mode = 'local'; startGame({ mode: 'versus', era, target: 3, players: [{ type }, { type: q.get('plane2') || DF.PLAYER_CHOICES[era][1][0] }], theme: q.get('theme') || 'day' }); }
      return;
    }
    mainMenu();
  }
  boot();
  requestAnimationFrame(frame);
})();
