/* Dogfights – vykreslování světa: nebe, krajina, efekty */
(function () {
  const DF = window.DF;
  const { W, PLANES, terrain, dx, wrapX, wrapAngle, clamp } = DF;
  const TAU = Math.PI * 2;

  const R = (DF.Render = {});
  let canvas, ctx, FW = 1280, FH = 720; // celá obrazovka
  let VW = 1280, VH = 720, VT = 0; // právě kreslený pohled: rozměry a horní okraj
  // ux = nezacyklená poloha pro paralaxu (jinak by hory na okraji světa poskočily), vx/vy = rychlost kamery
  const cam = { x: 0, y: -400, zoom: 1, ux: 0, vx: 0, vy: 0, sx: 0, sy: 0 };
  let shake = 0; // otřes obrazu, společný všem pohledům
  // Rozdělená obrazovka: dva pohledy nad sebou, každý s vlastní kamerou. Všechno kreslení používá cam a VW × VH;
  // při přepnutí pohledu se jejich obsah vymění za hodnoty druhého pohledu.
  const cams = [cam, null];
  let view = 0, views = 1;
  let theme = DF.THEMES.day, era = 1, time = 0, themeName = 'day';
  let objects = [], clouds = [], grain = null, balloons = [];
  let sky = null; // bitmapy oblohy pro dané téma: { deco, cover, cirrus, rays }
  let parts = [], trailAcc = 0; // trailAcc: zlomek další částice kouře za raketou
  const MUZZLE_T = 0.05, muzzle = new Map(); // id letounu -> { t: zbývající čas, len: délka } plamene u hlavně
  const engines = new Map(); // id motoru obra -> { hp, t: kdy naposledy utrpěl zásah }
  let popups = []; // body u zničených cílů
  const trails = new Map(); // stopy z křídel: id letadla -> { pts, a }
  let stings = []; // odkud přišly zásahy do vlastních letounů: { id, a: směr ke střelci, t: stáří }
  const hurt = [0, 0]; // červený okraj obrazu po zásahu vlastního letounu, podle hráče
  let ranges = [], groundPat = null, groundTile = null, groundKind = '';
  const pbuf = document.createElement('canvas'); const pg = pbuf.getContext('2d'); // buffer pro stínování letadel
  let flash = 0, nextFlash = 5, bolt = null;
  // klidnější obraz: bez otřesů a prudkých záblesků (výchozí podle nastavení systému)
  let calm = false;
  try { const v = localStorage.getItem('df_calm'); calm = v ? v === '1' : !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* nic */ }
  R.calm = () => calm;
  R.setCalm = (v) => { calm = v; try { localStorage.setItem('df_calm', v ? '1' : '0'); } catch (e) { /* nic */ } };
  const rnd = DF.rng(99);

  R.cam = cam;
  const groundTiles = {};
  R.init = function (cv) {
    canvas = cv; ctx = cv.getContext('2d');
    makeGrain();
    glowWarm = DF.Paint.makeGlow('255,214,140', '255,120,40'); glowCold = DF.Paint.makeGlow('225,236,255', '150,180,255');
    groundTiles.grass = DF.Paint.makeGroundTile(17, 'grass');
    groundTiles.snow = DF.Paint.makeGroundTile(23, 'snow');
    makePuff();
    makePlaneGrain();
    R.resize();
  };
  const MAX_PIXELS = 5.2e6; // ~1600×1000 při DPR 2 nebo 1920×1080 při DPR 1,6
  // Kvalita obrazu: když počítač nestíhá, sníží se rozlišení plátna (stránka ho roztáhne zpět na celé okno).
  const FRAME_SLOW = 1 / 42; // s – pomalejší snímky než tohle už jsou při letu znát
  const MIN_SCALE = 0.66; // pod tímhle rozlišením už nejsou čitelné ukazatele
  let quality = 1, slowT = 0, frameAvg = 1 / 60, trial = null, giveUp = false;
  R.watchSpeed = function (dt) { // volá se každý snímek letu se skutečnou délkou snímku
    if (giveUp) return;
    frameAvg += (Math.min(dt, 0.1) - frameAvg) * 0.05;
    if (trial) { // pomohlo poslední snížení? Když brzdí procesor, rozlišení nepomůže – vrátit a dál nezkoušet
      if ((trial.t += dt) < 2.5) return;
      if (frameAvg > trial.avg * 0.93) { quality = trial.quality; giveUp = true; R.resize(); }
      trial = null; slowT = 0;
      return;
    }
    slowT = frameAvg > FRAME_SLOW ? slowT + dt : 0;
    if (slowT < 2 || R.dpr <= MIN_SCALE) return;
    trial = { t: 0, avg: frameAvg, quality };
    quality *= Math.max(0.8, MIN_SCALE / R.dpr);
    R.resize();
  };
  R.resize = function () {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (w * h)))) * quality;
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    FW = w; FH = h; R.dpr = dpr;
    layout();
  };
  function layout() { VW = FW; VH = views > 1 ? Math.floor(FH / 2) : FH; VT = view * (FH - VH); }
  // počet pohledů; při rozdělení i spojení začínají kamery tam, kde byla ta předchozí
  R.setViews = function (n) {
    if (n === views) return;
    if (n > 1) cams[1] = Object.assign({}, cam);
    else { R.useView(0); cams[1] = null; }
    views = n; layout();
  };
  R.views = () => views;
  R.useView = function (i) {
    if (i === view || i >= views) return;
    const o = Object.assign({}, cam);
    Object.assign(cam, cams[i]); cams[i] = null; cams[view] = o;
    view = i; layout();
  };
  // kamery všech pohledů (právě používaná je vždy cam)
  const eachCam = (fn) => { fn(cam); if (views > 1) fn(cams[1 - view]); };
  const nearCam = (x) => { let d = dx(cam.x, x); if (views > 1) { const e = dx(cams[1 - view].x, x); if (Math.abs(e) < Math.abs(d)) d = e; } return d; };
  // je světová souřadnice x (s rezervou pad) v některém z pohledů?
  const inSight = (x, pad) => { let on = false; eachCam((c) => { if (Math.abs(dx(c.x, x)) < VW / c.zoom + pad) on = true; }); return on; };
  R.size = () => ({ w: FW, h: FH });
  R.viewRect = () => ({ y: VT, w: VW, h: VH });
  R.ctx = () => ctx;

  // ------------------------------------------------------------ příprava
  const skyCache = new Map();
  function buildSky() {
    sky = skyCache.get(themeName);
    if (sky) { skyCache.delete(themeName); skyCache.set(themeName, sky); return; }
    const P = DF.Paint, cl = theme.cl, four = [0, 1, 2, 3];
    sky = {
      deco: four.map((v) => P.makeCloud(500 + v * 13, cl)),
      cover: four.map((v) => P.makeCloud(900 + v * 17, cl, true)),
      cirrus: theme.dark || theme.night || themeName === 'fog' ? [] : [0, 1, 2].map((v) => P.makeCirrus(70 + v * 9, cl[2])),
      aurora: theme.aurora ? P.makeAurora() : null,
      rays: theme.sun ? P.makeRays(11, theme.sunLow ? '255,205,140' : '255,246,214') : null,
    };
    skyCache.set(themeName, sky);
    while (skyCache.size > 4) skyCache.delete(skyCache.keys().next().value);
  }

  let puffSpr = null;
  function makePuff() {
    puffSpr = document.createElement('canvas');
    puffSpr.width = puffSpr.height = 64;
    const g = puffSpr.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }
  const puffCache = {};
  function tintedPuff(c, col) { // c: 0..255 šedá, nebo col = 'r,g,b'
    const k = col || c >> 3;
    if (puffCache[k]) return puffCache[k];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    g.drawImage(puffSpr, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = col ? `rgb(${col})` : `rgb(${k * 8},${k * 8},${k * 8 + 2})`; g.fillRect(0, 0, 64, 64);
    puffCache[k] = cv;
    return cv;
  }

  function makeGrain() {
    grain = document.createElement('canvas');
    grain.width = grain.height = 160;
    const g = grain.getContext('2d');
    const im = g.createImageData(160, 160);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = Math.random() * 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 18;
    }
    g.putImageData(im, 0, 0);
  }

  // stavby a zeleň mimo běžná pole: [druh, váha, vlastnosti podle náhodného čísla]
  const LAND_OBJECTS = {
    desert: {
      1: [['palms', 4], ['adobe', 3], ['fort', 1.4], ['tents', 1.6], ['camels', 1.6], ['crater', 0.8], ['wire', 0.6], ['ruinedArch', 1]],
      2: [['palms', 4], ['adobe', 3], ['fort', 1.2], ['tents', 1], ['camels', 1], ['tanks', 1], ['airfield', 0.8], ['oil', 0.8], ['ruinedArch', 0.8]],
      3: [['palms', 3], ['adobe', 2.4], ['pump', 2.2], ['oil', 1], ['pylon', 1], ['dome', 0.8], ['tanks', 0.8], ['airfield', 0.7], ['city', 0.8], ['camels', 0.7]],
    },
    isles: {
      1: [['palms', 4], ['huts', 3], ['lighthouse', 1.2], ['church', 1], ['forest', 1.4], ['herd', 0.8]],
      2: [['palms', 4], ['huts', 2.6], ['lighthouse', 1.2], ['airfield', 1], ['bunker', 0.8], ['forest', 1.4], ['radar', 0.6], ['herd', 0.6]],
      3: [['palms', 4], ['huts', 2], ['lighthouse', 1.2], ['city', 1], ['turbine', 1], ['dome', 0.6], ['forest', 1.2], ['airfield', 0.6]],
    },
  };
  const OBJECT_SIZE = { adobe: 190, fort: 190, camels: 200, ruinedArch: 120, pump: 90, lighthouse: 60, church: 100, tents: 0, oil: 90, bunker: 70, radar: 40, dome: 60, airfield: 420, wire: 200, herd: 170 }; // šířka, u ostatních podle počtu
  function landObject(list, r) {
    let k = r() * list.reduce((s, q) => s + q[1], 0);
    const t = list.find((q) => (k -= q[1]) <= 0) || list[0], o = { t: t[0] };
    if (OBJECT_SIZE[o.t]) o.w = OBJECT_SIZE[o.t]; else o.n = 2 + Math.floor(r() * 4);
    if (o.t === 'forest') { o.n = 7 + Math.floor(r() * 9); o.step = 23; }
    return o;
  }
  function genObjects(e) {
    const r = DF.rng((e === 1 ? 4141 : e === 2 ? 8282 : 9393) + DF.terrainSeed * 613);
    const out = [];
    let x = 80;
    while (x < W - 100) {
      const roll = r();
      const own = !theme.snow && LAND_OBJECTS[DF.land];
      let o;
      if (own) o = landObject(own[e], r);
      else if (r() < 0.07) o = { t: 'herd', w: 170 };
      else if (r() < 0.17) o = { t: 'forest', n: 9 + Math.floor(r() * 13), step: 23 };
      else if (e === 1) {
        if (roll < 0.20) o = { t: 'trench', w: 380 + r() * 420 };
        else if (roll < 0.30) o = { t: 'wire', w: 160 + r() * 240 };
        else if (roll < 0.42) o = { t: 'poplar', n: 3 + Math.floor(r() * 5) };
        else if (roll < 0.52) o = { t: 'deadtree', n: 1 + Math.floor(r() * 3) };
        else if (roll < 0.62) o = { t: 'farm', w: 90 };
        else if (roll < 0.70) o = { t: 'church', w: 100 };
        else if (roll < 0.77) o = { t: 'windmill', w: 80 };
        else if (roll < 0.86) o = { t: 'tents', n: 2 + Math.floor(r() * 3) };
        else if (roll < 0.93) o = { t: 'crater', n: 2 + Math.floor(r() * 3) };
        else o = { t: 'wagon', w: 60 };
      } else if (e === 3) {
        if (roll < 0.16) o = { t: 'city', n: 3 + Math.floor(r() * 4) };
        else if (roll < 0.26) o = { t: 'turbine', n: 2 + Math.floor(r() * 3) };
        else if (roll < 0.36) o = { t: 'tree', n: 3 + Math.floor(r() * 5) };
        else if (roll < 0.44) o = { t: 'airfield', w: 420 };
        else if (roll < 0.52) o = { t: 'dome', w: 60 };
        else if (roll < 0.62) o = { t: 'pylon', n: 3 };
        else if (roll < 0.70) o = { t: 'tanks', n: 2 + Math.floor(r() * 3) };
        else if (roll < 0.78) o = { t: 'farm2', w: 100 };
        else if (roll < 0.86) o = { t: 'oil', w: 90 };
        else if (roll < 0.93) o = { t: 'factory', w: 160 };
        else o = { t: 'ruins', n: 2 };
      } else {
        if (roll < 0.17) o = { t: 'town', n: 3 + Math.floor(r() * 4) };
        else if (roll < 0.25) o = { t: 'factory', w: 160 };
        else if (roll < 0.35) o = { t: 'airfield', w: 420 };
        else if (roll < 0.47) o = { t: 'tree', n: 3 + Math.floor(r() * 5) };
        else if (roll < 0.55) o = { t: 'bunker', w: 70 };
        else if (roll < 0.63) o = { t: 'tanks', n: 2 + Math.floor(r() * 3) };
        else if (roll < 0.72) o = { t: 'radar', w: 40 };
        else if (roll < 0.80) o = { t: 'ruins', n: 2 + Math.floor(r() * 3) };
        else if (roll < 0.88) o = { t: 'farm2', w: 100 };
        else if (roll < 0.94) o = { t: 'trench', w: 260 + r() * 200 };
        else o = { t: 'oil', w: 90 };
      }
      o.x = x; o.s = r(); o.s2 = r();
      if (o.t === 'forest') o.w = o.n * o.step;
      const w = o.w || 160 + (o.n || 1) * 60;
      const q = DF.riverAt(x + w / 2, w / 2 + 50);
      if (q) { x += Math.max(60, dx(x, q.x) + q.w / 2 + 70); continue; } // až za řekou
      const spot = DF.clearSpots.find(([c, half]) => Math.abs(dx(c, x + w / 2)) < half + w / 2);
      if (spot) { x += Math.max(60, dx(x, spot[0]) + spot[1] + 20); continue; }
      out.push(o);
      x += w + 120 + r() * 380;
    }
    return out;
  }

  function genClouds(n) {
    const r = DF.rng(321);
    const out = [];
    for (let i = 0; i < n * 2; i++) {
      out.push({ u: r() * 5000, y: -250 - r() * 1700, sc: 0.7 + r() * 1.3, v: Math.floor(r() * 4), k: 0.12 + r() * 0.5, d: (r() - 0.5) * 6 });
    }
    return out;
  }

  R.setScene = function (eraNum, themeKey) {
    era = eraNum; themeName = themeKey; theme = DF.THEMES[themeKey] || DF.THEMES.day;
    groundKind = theme.snow ? 'snow' : 'grass';
    objects = genObjects(eraNum);
    craters = []; columns = []; lights = []; beams = []; herds.clear();
    buildSky(); buildTrees();
    clouds = genClouds(theme.clouds);
    clouds.length = theme.clouds * 2;
    parts = []; popups = []; chutes = []; trails.clear(); hurt.fill(0); stings = [];
    balloons = [];
    buildRanges();
    groundPat = ctx.createPattern(groundTiles[groundKind], 'repeat');
    flash = 0; nextFlash = 4; bolt = null;
  };
  // Nakreslit do zásoby oblohu a hory hry, která teprve začne; na obrazovce se nic nezmění.
  // Trvá to stejně dlouho jako výměna scény, ta je pak ale hned.
  R.prepare = (cfg) => DF.borrowTerrain(() => {
    const now = [era, themeName, theme, sky, ranges];
    DF.gameTerrain(cfg);
    era = cfg.era; themeName = DF.gameTheme(cfg); theme = DF.THEMES[themeName];
    try { buildSky(); buildRanges(); } finally { [era, themeName, theme, sky, ranges] = now; }
  });

  // ------------------------------------------------------------ pomocné
  const sx = (wx) => (wx - cam.x) * cam.zoom + VW / 2;
  const sy = (wy) => (wy - cam.y) * cam.zoom + VH / 2;
  // světová x -> obrazovková s ohledem na zacyklení (nejkratší)
  const wsx = (wx) => dx(cam.x, wx) * cam.zoom + VW / 2;

  function hash(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  // souřadnice pro hash: krajina se kreslí i za okrajem světa (x ± W) a musí tam vypadat stejně
  const wk = (x) => Math.round(wrapX(x) * 8) / 8;

  function skyGradient() {
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    const alt = clamp((-cam.y - 200) / 2400, 0, 1);
    const s = theme.sky;
    g.addColorStop(0, s[0]);
    g.addColorStop(0.55, s[1]);
    g.addColorStop(1, s[2]);
    // přesah přes okraj: při otřesu kamery by jinak prosvítal černý proužek
    ctx.fillStyle = g; ctx.fillRect(-20, -20, VW + 40, VH + 40);
    if (alt > 0 && !theme.night) { ctx.fillStyle = `rgba(10,20,45,${alt * 0.28})`; ctx.fillRect(-20, -20, VW + 40, VH + 40); }
  }

  // Závěsy polární záře se pomalu vlní. Kreslí se do malého plátna jen párkrát za sekundu a pak se roztáhnou přes oblohu.
  const AW = 160, AH = 90, auroraBuf = [null, null];
  function drawAurora(hy) {
    let b = auroraBuf[view];
    if (!b) { const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH; b = auroraBuf[view] = { cv, g: cv.getContext('2d'), t: -1 }; }
    if (b.t < 0 || time - b.t > 0.09 || time < b.t) {
      const g = b.g; b.t = time; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, AW, AH); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) for (let x = 0; x < AW; x++) {
        const u = (x * 9 + cam.ux * 0.015 * (k + 1)) / 190 + k * 4.1, wave = Math.sin(u * 0.9 + time * 0.09 * (k + 1)) + 0.5 * Math.sin(u * 2.3 - time * 0.13), q = 0.5 + 0.5 * Math.sin(u * 0.55 - time * 0.06 + k * 1.7);
        const a = 0.58 * q * q * (0.72 + 0.28 * Math.sin(u * 14 + time * 0.7 + Math.sin(u * 3.1) * 2)) * (1 - k * 0.22);
        if (a < 0.02) continue;
        const h = AH * (0.36 + 0.28 * q + 0.09 * wave), y1 = AH * (0.88 - k * 0.17 + wave * 0.07);
        g.globalAlpha = a; g.drawImage(sky.aurora, 4, 0, 8, 256, x, y1 - h, 1, h);
      }
      g.globalAlpha = 1;
    }
    const H = Math.max(60, VH * 0.58);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true; ctx.drawImage(b.cv, 0, hy * 0.55 - H * 0.8, VW, H); ctx.restore();
  }
  function drawCelestial() {
    const hy = sy(0) - 10 * cam.zoom; // horizont
    if (theme.stars) {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 140; i++) {
        const u = hash(i) * 3000, v = hash(i + 500);
        const x = ((u - cam.ux * 0.02) % 3000 + 3000) % 3000 / 3000 * VW;
        const y = v * hy * 0.95 - cam.y * 0.01;
        ctx.globalAlpha = 0.35 + 0.65 * hash(i + 900) * (0.7 + 0.3 * Math.sin(time * (1 + hash(i)) + i));
        ctx.fillRect(x, y, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }
    if (sky.aurora) drawAurora(hy);
    if (theme.moon) {
      const mx = VW * 0.78 - 60 * Math.sin(TAU * cam.x / W), my = Math.max(60, hy * 0.25);
      const g = ctx.createRadialGradient(mx, my, 10, mx, my, 120);
      g.addColorStop(0, 'rgba(220,230,255,0.4)'); g.addColorStop(1, 'rgba(220,230,255,0)');
      ctx.fillStyle = g; ctx.fillRect(mx - 120, my - 120, 240, 240);
      ctx.fillStyle = '#e8edf6'; ctx.beginPath(); ctx.arc(mx, my, 30, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(150,160,185,0.35)';
      for (const [ax, ay, ar] of [[-9, -6, 7], [8, 5, 9], [-4, 12, 4], [10, -12, 4]]) { ctx.beginPath(); ctx.arc(mx + ax, my + ay, ar, 0, TAU); ctx.fill(); }
    }
    if (theme.sun) {
      const sxp = sunX();
      const syp = theme.sunLow ? hy - 70 - clamp(-cam.y * 0.02, 0, 50) : Math.max(70, hy * 0.2);
      const rr = theme.sunLow ? 190 : 150;
      const g = ctx.createRadialGradient(sxp, syp, 8, sxp, syp, rr);
      g.addColorStop(0, 'rgba(255,245,200,0.95)'); g.addColorStop(0.12, 'rgba(255,235,170,0.55)'); g.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = g; ctx.fillRect(sxp - rr, syp - rr, rr * 2, rr * 2);
      if (sky.rays) { // dvě vrstvy paprsků se pomalu otáčejí proti sobě
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(sxp, syp);
        const size = Math.max(VW, VH) * (theme.sunLow ? 1.15 : 0.95);
        for (const k of [1, -1]) { ctx.save(); ctx.rotate(time * 0.012 * k + (k > 0 ? 0 : 1.1)); ctx.globalAlpha = (theme.sunLow ? 0.26 : 0.17) * (0.85 + 0.15 * Math.sin(time * 0.5 + k)); ctx.drawImage(sky.rays, -size / 2, -size / 2, size, size); ctx.restore(); }
        ctx.restore();
      }
      ctx.fillStyle = theme.sunLow ? '#ffd9a0' : '#fff7d6';
      ctx.beginPath(); ctx.arc(sxp, syp, theme.sunLow ? 34 : 26, 0, TAU); ctx.fill();
    }
  }

  // tiled parallax: items v [0,LP), jedna kopie dostatečně vlevo/vpravo
  function tiled(k, LP, fn) {
    const off = cam.ux * k;
    const half = VW / 2 / cam.zoom;
    const base = Math.floor((off - half) / LP) - 0;
    for (let n = base; n * LP < off + half + LP; n++) fn(n * LP - off);
  }

  function layerY(kk, off) { return VH / 2 - cam.y * kk * cam.zoom + off * cam.zoom; }
  // Hory a kopce ve výšce klesají pomaleji než zem (c = jak rychle), ať je při běžném letu na obzoru pořád něco vidět.
  // U země drží při sobě, úplně nahoře zbude jen nebe.
  function farY(kk, off, c) {
    const alt = -cam.y, d = alt - 260, rest = d <= 0 ? 0 : d < 240 ? d * d / 480 : d - 120;
    return VH / 2 + ((alt - rest * (1 - c)) * kk + off) * cam.zoom;
  }

  function hills(k, kk, LP, off, amp, color, ms, treeLine) {
    const step = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    const yb = layerY(kk, off);
    ctx.moveTo(-10, VH + 10);
    for (let px = -10; px <= VW + step; px += step) {
      const u = cam.x * k + (px - VW / 2) / cam.zoom;
      let h = 0;
      for (let i = 0; i < ms.length; i++) h += ms[i][1] * Math.sin(TAU * ms[i][0] * u / LP + ms[i][2]);
      ctx.lineTo(px, yb - (h + amp) * cam.zoom);
    }
    ctx.lineTo(VW + 20, VH + 10);
    ctx.closePath(); ctx.fill();
    if (treeLine) { // koruny stromů na hřebeni
      ctx.fillStyle = color;
      for (let px = -10; px <= VW + 10; px += 9) {
        const u = cam.x * k + (px - VW / 2) / cam.zoom;
        let h = 0;
        for (let i = 0; i < ms.length; i++) h += ms[i][1] * Math.sin(TAU * ms[i][0] * u / LP + ms[i][2]);
        const hh = 6 + hash(Math.floor(u / 9)) * 10;
        ctx.beginPath(); ctx.arc(px, yb - (h + amp) * cam.zoom, hh * cam.zoom * 0.7, Math.PI, 0); ctx.fill();
      }
    }
  }

  function mix(c1, c2, t) {
    const a = parseInt(c1.slice(1), 16), b = parseInt(c2.slice(1), 16);
    const r = Math.round((a >> 16) * (1 - t) + (b >> 16) * t), g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t), bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
    return `rgb(${r},${g},${bl})`;
  }

  // malované pásy hor a kopců (předrenderované při změně scény)
  const rangeCache = new Map();
  function buildRanges() {
    const key = era + '|' + themeName + '|' + DF.terrainSeed + '|' + DF.land;
    if (rangeCache.has(key)) { ranges = rangeCache.get(key); rangeCache.delete(key); rangeCache.set(key, ranges); return; }
    const P = DF.Paint;
    const hz = theme.haze;
    const night = !!theme.night;
    const snowy = !!theme.snow;
    const haze = night ? '#1a2846' : theme.sky[2];
    const grass = night ? '#24323a' : era === 1 ? '#7d8752' : era === 2 ? '#6f8a4a' : '#6c8f4f';
    const forest = night ? '#141e26' : '#3a4f2e';
    const rock = night ? '#2c3440' : era === 1 ? '#857b6c' : '#7a7468';
    const snow = night ? '#8a9ab8' : '#f3f6f9';
    const snowShade = night ? '#3e4c6c' : '#93a6c0';
    const seed = era * 1000 + (snowy ? 50 : 0) + DF.terrainSeed * 37;
    const defs = [
      { k: 0.06, kk: 0.82, c: 0.1, off: 60, o: { w: 4800, amp: 340, cells: 4, layers: 3, ridged: true, seed: seed + 1, hazeK: 0.18 + 0.4 * hz, layerHaze: 0.16, snowLine: snowy ? 0 : 0.55, treeLine: 0.18, depth: 320 } },
      { k: 0.14, kk: 0.88, c: 0.26, off: 40, o: { w: 4000, amp: 180, cells: 4, layers: 3, seed: seed + 2, hazeK: 0.1 + 0.32 * hz, layerHaze: 0.14, snowLine: snowy ? 0 : 0.92, treeLine: 0.5, trees: 0.55, conifer: era !== 1 || snowy, depth: 300 } },
      { k: 0.32, kk: 0.93, c: 0.5, off: 18, o: { w: 3400, amp: 74, cells: 4, layers: 2, seed: seed + 3, hazeK: 0.04 + 0.2 * hz, treeLine: 1.2, trees: 0.12, treeSize: 1.6, conifer: snowy, valley: 0.4, depth: 260 } },
    ];
    // krajina mimo sníh: poušť má stolové hory bez lesa, souostroví nízké zelené kopce, podzim zrezlé lesy
    const look = snowy || DF.land === 'fields' ? null : {
      autumn: [{ grass: night ? '#2e2c30' : '#a8894a', forest: night ? '#1c1a1e' : '#8a5a2c' }, {}, {}, {}],
      desert: [{ grass: night ? '#39343c' : '#cfa468', forest: night ? '#2c2830' : '#c0935a', rock: night ? '#3a3238' : '#b0744a', snowLine: 2, trees: 0 }, { mesa: true, ridged: false, amp: 300 }, { mesa: true, amp: 190 }, { amp: 58 }],
      isles: [{ grass: night ? '#22363a' : '#7fa556', forest: night ? '#13262a' : '#3f7038', rock: night ? '#2c3a42' : '#7d8a70', snowLine: 2, conifer: false }, { amp: 190, ridged: false }, { amp: 120 }, { amp: 50 }],
    }[DF.land];
    ranges = defs.map((d, i) => {
      const r = P.makeRange(Object.assign({ rock, grass, forest, snow, snowShade, haze, snowy, sun: -1 }, d.o, look && look[0], look && look[i + 1]));
      const c = r.canvas.getContext('2d').getImageData(Math.floor(r.canvas.width / 2), r.canvas.height - 1, 1, 1).data;
      return { k: d.k, kk: d.kk, c: d.c, off: d.off, r, fill: `rgb(${c[0]},${c[1]},${c[2]})` };
    });
    rangeCache.set(key, ranges);
    // omezená cache (každá scéna ~6 MiB bitmap) – nejstarší pryč
    while (rangeCache.size > 4) rangeCache.delete(rangeCache.keys().next().value);
  }

  function drawRange(L) {
    const z = cam.zoom, r = L.r;
    const yTop = farY(L.kk, L.off, L.c) - r.base * z;
    const yBot = yTop + r.h * z;
    if (yTop > VH) return;
    tiled(L.k, r.w, (ox) => {
      const x = VW / 2 + ox * z;
      if (x > VW || x + r.w * z < 0) return;
      ctx.drawImage(r.canvas, x, yTop, r.w * z + 1, r.h * z);
    });
    if (yBot < VH) { ctx.fillStyle = L.fill; ctx.fillRect(0, yBot - 1, VW, VH - yBot + 1); }
  }

  function drawFarLayers() {
    const haze = theme.sky[2];
    const hz = theme.haze;
    drawRange(ranges[0]);
    drawRange(ranges[1]);
    // vzdálená města / siluety
    if (era >= 2) {
      const tall = era === 3 ? 2.6 : 1;
      const col = mix(hex(theme.night ? '#0a1224' : era === 2 ? '#667a62' : '#647b6a'), hex(haze), hz * 0.45);
      tiled(0.2, 4100, (ox) => {
        ctx.fillStyle = col;
        for (let i = 0; i < 9; i++) {
          const u = ox + i * 450 + hash(i + 5) * 120, y = farY(0.88, 40, 0.26) - 44 * cam.zoom;
          if (VW / 2 + u * cam.zoom > VW + 20 || VW / 2 + (u + 130) * cam.zoom < 0) continue;
          for (let k = 0, o = 0; k < 7; k++) { // shluk domů, v moderní éře mrakodrapy
            const h1 = hash(i * 9 + k), bw = (7 + h1 * 9) * (era === 3 ? 1.2 : 1), bh = (9 + h1 * 15) * (era === 3 && k % 3 === 1 ? tall : 1);
            const x = VW / 2 + (u + o) * cam.zoom;
            ctx.fillRect(x, y - bh * cam.zoom, bw * cam.zoom, (bh + 26) * cam.zoom);
            if (era === 2) { ctx.beginPath(); ctx.moveTo(x - 1, y - bh * cam.zoom); ctx.lineTo(x + bw * cam.zoom / 2, y - (bh + 5) * cam.zoom); ctx.lineTo(x + bw * cam.zoom + 1, y - bh * cam.zoom); ctx.fill(); }
            o += bw + (h1 < 0.3 ? 5 : 0.5);
          }
        }
      });
    }
    drawRange(ranges[2]);
    // záblesky děl na horizontu
    if ((theme.night || themeName === 'dusk' || themeName === 'storm' || themeName === 'sunset' || era === 1) && era !== 3) {
      const ph = Math.floor(time * 1.4);
      for (let i = 0; i < 3; i++) {
        const t = (time * 1.4) % 1;
        const h = hash(ph * 3 + i);
        if (h > 0.55 && t < 0.18) {
          const x = h * VW * 1.8 - VW * 0.4;
          const y = farY(0.9, 10, 0.26) - 40 * cam.zoom;
          const gg = ctx.createRadialGradient(x, y, 1, x, y, 60 * cam.zoom);
          gg.addColorStop(0, `rgba(255,220,140,${0.8 * (1 - t / 0.18)})`); gg.addColorStop(1, 'rgba(255,160,60,0)');
          ctx.fillStyle = gg; ctx.fillRect(x - 70 * cam.zoom, y - 70 * cam.zoom, 140 * cam.zoom, 140 * cam.zoom);
        }
      }
    }
  }

  function hex(c) { if (c.startsWith('#')) return c; return '#000000'; }

  function drawClouds(front) {
    for (const c of clouds) {
      const behind = c.k < 0.3;
      if (behind === front) continue;
      const LP = 5000;
      const off = (cam.ux * c.k + time * c.d);
      const spr = sky.deco[c.v];
      const wpx = 480 * c.sc * cam.zoom, hpx = 200 * c.sc * cam.zoom;
      for (let n = -1; n <= 2; n++) {
        const px = VW / 2 + ((c.u + n * LP - off) % (LP * 4)) * cam.zoom - (LP * cam.zoom);
        const xx = ((px % (LP * cam.zoom)) + LP * cam.zoom) % (LP * cam.zoom);
        for (let m = -1; m < Math.ceil(VW / (LP * cam.zoom)) + 1; m++) {
          const X = xx + m * LP * cam.zoom - wpx / 2;
          if (X > VW || X + wpx < 0) continue;
          const Y = layerY(0.7 + c.k * 0.5, c.y * 0.9) - hpx / 2;
          ctx.globalAlpha = (theme.night ? 0.28 : 0.68) * (behind ? 0.7 : 0.95); // slabší než mraky, ve kterých se dá schovat
          ctx.drawImage(spr, X, Y, wpx, hpx);
        }
        break;
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ země
  const PAL = {
    1: { top: ['#7d8a4a', '#9a9255', '#6e7a42', '#a39a5c', '#8a7a48'], soil: '#5a4630', deep: '#2b2118', grass: '#9fae5c', hedge: '#3f5226', wood: ['#45562c'] },
    2: { top: ['#6f8a3f', '#8a9a48', '#a08f50', '#5f7c3a', '#9a8450'], soil: '#4f4030', deep: '#231b14', grass: '#9ab85a', hedge: '#355224', wood: ['#3d5a28'] },
    3: { top: ['#6c9147', '#86a352', '#a7a35e', '#5d8743', '#93a15a'], soil: '#4d4335', deep: '#201b16', grass: '#93c25e', hedge: '#2f5126', wood: ['#365a2c'] },
    autumn: { top: ['#a88a45', '#8f8a48', '#b57f3f', '#7d7f42', '#a06f3a'], soil: '#5a4030', deep: '#2b1d14', grass: '#b59a55', hedge: '#6a4a24', wood: ['#7a5228'] },
    desert: { top: ['#d9b377', '#cfa768', '#e0bd84', '#c99f62', '#d4ad70'], soil: '#a9804c', deep: '#7a5632', grass: '#e6c78e', hedge: '#8a7a48', wood: ['#c79c5e'], bare: true },
    isles: { top: ['#6fa04c', '#8fb05a', '#c9b27a', '#5f9447', '#a3ad60'], soil: '#7a6440', deep: '#23301c', grass: '#a5c968', hedge: '#3b6b2c', wood: ['#3f6e30'] },
    snow: { top: ['#e6edf3', '#dbe4ec', '#f1f5f8', '#d2dce6', '#e9eef1'], soil: '#a9b6c3', deep: '#5d6875', grass: '#ffffff', hedge: '#33452f', wood: ['#93a5b0'], snow: true },
  };

  // obrys terénu v obrazovkových souřadnicích – navzorkuje se jednou za snímek a použije třikrát
  let edgeX = new Float32Array(512), edgeY = new Float32Array(512), edgeN = 0;
  function sampleEdge(x0, x1, step) {
    const n = Math.ceil((x1 + step - x0) / step) + 1;
    if (n > edgeX.length) { edgeX = new Float32Array(n * 2); edgeY = new Float32Array(n * 2); }
    let top = Infinity, i = 0;
    for (let x = x0; x <= x1 + step; x += step, i++) {
      const py = sy(terrain(x));
      edgeX[i] = sx(x); edgeY[i] = py;
      if (py < top) top = py;
    }
    edgeN = i;
    return top;
  }
  function edgePath(yb) {
    ctx.beginPath();
    ctx.moveTo(edgeX[0], yb);
    for (let i = 0; i < edgeN; i++) ctx.lineTo(edgeX[i], edgeY[i]);
    ctx.lineTo(edgeX[edgeN - 1], yb);
  }

  // Země v perspektivě: d = hloubka pod horizontem ve světových px. Bližší pásy ubíhají rychleji,
  // takže pole navazují bez mezer a při letu je vidět prostor.
  const ROWS = [0, 24, 58, 106, 172, 262, 380, 540, 760]; // hranice pásů polí
  const PATCH = [150, 190, 240, 310, 400, 520, 680, 900]; // šířka pole v pásu
  const ROAD0 = 38, ROAD1 = 49; // silnice leží v druhém pásu
  const persp = (d) => 1 + d * 0.0013;
  const px = (x, d) => (x - cam.x) * cam.zoom * persp(d) + VW / 2;
  const py = (x, d) => sy(terrain(x) * (1 - Math.min(1, d / 900)) + d);
  const mod = (a, n) => ((a % n) + n) % n;

  // paleta země: sníh má přednost před krajinou, pole mají barvy podle éry
  const landPal = () => (theme.snow ? PAL.snow : PAL[DF.land] || PAL[era]);
  let rowCols = null, rowKey = '';
  function rowPalette(pal) { // barvy polí po pásech (bližší o něco tmavší), počítají se jednou za scénu
    const key = era + '|' + groundKind + '|' + DF.land;
    if (rowKey !== key) { rowKey = key; rowCols = ROWS.map((d, r) => pal.top.concat(pal.wood).map((c) => mix(c, pal.deep, 0.02 + r * 0.055))); }
    return rowCols;
  }

  // pás mezi hloubkami d0 a d1 od xa do xb jako cesta (po terénu)
  function stripPath(xa, xb, d0, d1, step) {
    const n = Math.max(1, Math.ceil((xb - xa) / step));
    for (let i = 0; i <= n; i++) { const x = xa + (xb - xa) * i / n; if (i) ctx.lineTo(px(x, d0), py(x, d0)); else ctx.moveTo(px(x, d0), py(x, d0)); }
    for (let i = n; i >= 0; i--) { const x = xa + (xb - xa) * i / n; ctx.lineTo(px(x, d1), py(x, d1)); }
    ctx.closePath();
  }

  const groundMat = typeof DOMMatrix !== 'undefined' ? new DOMMatrix() : null;
  function drawGround() {
    const pal = landPal();
    const zoom = cam.zoom;
    // při malém přiblížení stačí řidší vzorkování (na obrazovce ~12–16 px)
    const step = zoom < 0.5 ? 24 : 12;
    const half = VW / 2 / zoom + 40;
    const x0 = cam.x - half, x1 = cam.x + half;
    const top = sampleEdge(x0, x1, step);
    if (top > VH + 10) return; // země celá pod obrazem
    const yb = VH + 40;
    const top0 = Math.max(0, Math.floor(top) - 8);
    const cols = rowPalette(pal), nTop = pal.top.length;
    ctx.fillStyle = cols[2][0];
    edgePath(yb);
    ctx.fill();
    const rows = [];
    for (let r = 0; r < PATCH.length; r++) {
      const d0 = ROWS[r], d1 = ROWS[r + 1];
      if (sy(d0 - 200) > VH) break;
      const N = Math.round(W / PATCH[r]), pw = W / N, h2 = VW / 2 / (zoom * persp(d0)) + pw * 1.5;
      const edge = (i) => (i + (hash(mod(i, N) * 1.7 + r * 31) - 0.5) * 0.4) * pw; // hranice polí nejsou pravidelné
      const list = [];
      for (let i = Math.floor((cam.x - h2) / pw); i <= Math.ceil((cam.x + h2) / pw); i++) {
        const im = mod(i, N), h = hash(im * 2.3 + r * 57 + (DF.terrainSeed + 1) * 3.1);
        list.push({ xa: edge(i), xb: edge(i + 1), h, wood: r > 0 && h > 0.86, im });
      }
      rows.push({ r, d0, d1, list });
      for (const q of list) {
        ctx.fillStyle = cols[r][q.wood ? nTop : Math.floor(q.h * 6.7) % nTop];
        ctx.beginPath(); stripPath(q.xa, q.xb + 1.5, d0, d1 + 1, 48); ctx.fill();
      }
      if (pal.bare && zoom > 0.4 && r < 7) { // vlnky v písku místo brázd a mezí
        ctx.strokeStyle = 'rgba(120,80,40,0.16)'; ctx.lineWidth = Math.max(1, zoom * (0.8 + r * 0.3)); ctx.beginPath();
        for (const q of list) for (let j = 0; j < 3; j++) { const v = hash(q.im * 3.3 + r * 17 + j), xa = q.xa + (q.xb - q.xa) * v * 0.6, len = (q.xb - q.xa) * (0.3 + v * 0.3), d = d0 + (d1 - d0) * (0.2 + 0.28 * j); ctx.moveTo(px(xa, d), py(xa, d)); ctx.quadraticCurveTo(px(xa + len / 2, d), py(xa + len / 2, d) - (3 + r) * zoom, px(xa + len, d), py(xa + len, d)); }
        ctx.stroke(); continue;
      }
      if (zoom > 0.45 && r < 6) { // brázdy sbíhající se k horizontu
        ctx.strokeStyle = pal.snow ? 'rgba(70,95,125,0.10)' : 'rgba(0,0,0,0.11)'; ctx.lineWidth = Math.max(1, zoom * (0.8 + r * 0.25));
        ctx.beginPath();
        for (const q of list) {
          if (q.wood || q.h % 0.1 > 0.066) continue; // louky brázdy nemají
          const gap = 11 + r * 3.4;
          for (let x = q.xa + gap; x < q.xb - 3; x += gap) { ctx.moveTo(px(x, d0), py(x, d0) + 1); ctx.lineTo(px(x, d1), py(x, d1)); }
        }
        ctx.stroke();
      }
      ctx.strokeStyle = pal.snow ? 'rgba(75,95,115,0.32)' : 'rgba(38,52,22,0.42)'; ctx.lineWidth = Math.max(1, zoom * (1 + r * 0.45)); // meze
      ctx.beginPath();
      for (const q of list) { ctx.moveTo(px(q.xa, d0), py(q.xa, d0)); ctx.lineTo(px(q.xa, d1), py(q.xa, d1)); }
      if (r) for (const q of list) { ctx.moveTo(px(q.xa, d0), py(q.xa, d0)); const xm = (q.xa + q.xb) / 2; ctx.lineTo(px(xm, d0), py(xm, d0)); ctx.lineTo(px(q.xb, d0), py(q.xb, d0)); }
      ctx.stroke();
    }
    // textura (šum trávy / sněhu) navázaná na svět
    if (groundPat) {
      // textura a světlo jen přes pruh obrazovky, kde je země (ne přes celý obraz)
      ctx.save();
      edgePath(yb);
      ctx.clip();
      const k = cam.zoom * 0.75;
      if (groundPat.setTransform) { groundMat.a = groundMat.d = k; groundMat.e = sx(0); groundMat.f = sy(0); groundPat.setTransform(groundMat); }
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = pal.snow ? 0.6 : 0.7;
      ctx.fillStyle = groundPat; ctx.fillRect(0, top0, VW, VH - top0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      // k horizontu světlejší opar, dopředu stín
      const lg = ctx.createLinearGradient(0, sy(-140), 0, sy(260));
      lg.addColorStop(0, pal.snow ? 'rgba(255,255,255,0.25)' : 'rgba(255,250,215,0.20)'); lg.addColorStop(0.45, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.26)');
      ctx.fillStyle = lg; ctx.fillRect(0, top0, VW, VH - top0);
      ctx.restore();
    }
    // horní hrana trávy + živé ploty
    ctx.strokeStyle = pal.grass; ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
    ctx.beginPath();
    for (let i = 0; i < edgeN; i++) { if (i) ctx.lineTo(edgeX[i], edgeY[i]); else ctx.moveTo(edgeX[i], edgeY[i]); }
    ctx.stroke();
    drawCraters(pal);
    drawRoad(pal, x0, x1);
    drawRivers(pal);
    // keře a stromy na mezích: čím blíž, tím větší
    for (const { r, d0, list } of rows) {
      for (const q of list) {
        const n = pal.bare ? (q.wood && r < 5 ? 2 : q.h * 7 % 1 < 0.3 ? 1 : 0) : q.wood ? 6 + r : q.h * 7 % 1 < 0.5 ? 1 : 0;
        for (let i = 0; i < n; i++) {
          const x = q.xa + (q.xb - q.xa) * (q.wood ? (i + 0.5) / n : 0), v = hash(q.im * 7 + r * 3 + i);
          const water = DF.riverAt(x, 110 + d0 * 0.2);
          if (water && (water.sea || DF.riverAt(x, 30 + d0 * 0.2))) continue;
          const spr = r === 0 || !q.wood ? treeSpr.bush[Math.floor(v * 3)] : (v < 0.4 ? treeSpr.alt : treeSpr.main)[Math.floor(v * 97) % 3];
          const h = r === 0 ? 20 + v * 8 : Math.min(d0 * 0.95, 30 + v * 20) * persp(d0);
          stamp(spr, px(x, d0), py(x, d0) + 2 * zoom, h);
        }
      }
    }
  }

  // stromy jako bitmapy (kreslí se jich hodně); vyrobí se při změně ročního období
  let treeSpr = null, treeKey = '';
  function buildTrees() {
    const land = theme.snow ? 'snow' : DF.land, key = land === 'fields' ? 'era' + era : land;
    if (treeKey === key) return;
    treeKey = key;
    const P = DF.Paint, sn = !!theme.snow, leaf = ['#4f7030', '#46682c', '#5c7a34'], con = ['#38563a', '#2f4d36', '#416040'];
    const mk = (kind, cols, s) => cols.map((c, i) => P.makeTree(s + i * 7, kind, sn && kind === 'bush' ? '#4a5a4c' : c, sn));
    treeSpr = { leaf: mk('leaf', leaf, 3), conifer: mk('conifer', con, 40), bush: mk('bush', leaf, 80) };
    treeSpr.poplar = mk('poplar', sn ? ['#5a6a58', '#536250', '#62705c', '#4e5d4c'] : land === 'autumn' ? ['#b08a38', '#9a7430', '#bd9a48', '#86682e'] : ['#4c6830', '#577436', '#435e2c', '#627c3a'], 121);
    treeSpr.bare = mk('bare', ['#524638', '#4c4034', '#584c40'], 60);
    treeSpr.main = sn ? treeSpr.conifer : treeSpr.leaf; treeSpr.alt = sn ? treeSpr.leaf : treeSpr.conifer;
    if (land === 'autumn') { treeSpr.main = mk('leaf', ['#b5702a', '#c79a35', '#96502a'], 3); treeSpr.bush = mk('bush', ['#a8762f', '#8a7a34', '#9c5a2c'], 80); }
    if (land === 'desert' || land === 'isles') { treeSpr.palm = mk('palm', ['#5f8a3a', '#6f9440', '#527d38'], 11); treeSpr.main = treeSpr.palm; treeSpr.alt = land === 'desert' ? mk('cactus', ['#5e8248', '#6b8a4a', '#567a44'], 21) : treeSpr.leaf; if (land === 'desert') treeSpr.bush = mk('bush', ['#8f8450', '#a08d55', '#7f7a48'], 80); }
  }
  const stamp = (spr, X, Y, h) => { const H = h * cam.zoom, w = H * spr.width / spr.height; ctx.drawImage(spr, X - w / 2, Y - H, w, H); };

  // silnice podél fronty s občasným autem
  function drawRoad(pal, x0, x1) {
    if (py(cam.x, ROAD0) > VH + 60) return;
    const z = cam.zoom;
    ctx.fillStyle = pal.snow ? '#aeb8c2' : era === 1 ? '#94805a' : era === 2 ? '#858076' : '#66696c';
    ctx.beginPath(); stripPath(x0, x1, ROAD0, ROAD1, 40); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = Math.max(1, z);
    ctx.beginPath();
    for (let x = x0; x <= x1 + 40; x += 40) { if (x > x0) ctx.lineTo(px(x, ROAD1), py(x, ROAD1)); else ctx.moveTo(px(x, ROAD1), py(x, ROAD1)); }
    ctx.stroke();
    const mid = (ROAD0 + ROAD1) / 2;
    if (era > 1 && z > 0.45) { // středová čára
      ctx.strokeStyle = 'rgba(240,236,215,0.6)'; ctx.lineWidth = Math.max(1, 1.2 * z);
      ctx.beginPath();
      for (let x = Math.floor(x0 / 48) * 48; x < x1; x += 48) { ctx.moveTo(px(x, mid), py(x, mid)); ctx.lineTo(px(x + 17, mid), py(x + 17, mid)); }
      ctx.stroke();
    }
    for (let i = 0; i < 11; i++) { // provoz: povozy, náklaďáky, auta
      const dir = i % 2 ? 1 : -1, wx = wrapX(i * 1117 + hash(i) * 500 + dir * time * (era === 1 ? 9 : era === 2 ? 26 : 52));
      const x = cam.x + dx(cam.x, wx), X = px(x, mid), Y = py(x, mid) + 2 * z;
      if (X < -40 || X > VW + 40) continue;
      ctx.save(); ctx.translate(X, Y); ctx.scale(z * dir, z);
      const col = ['#5a6040', '#6d5a3c', '#7b2f26', '#3d5570', '#c9c4b2'][Math.floor(hash(i + 3) * (era === 3 ? 5 : 2))];
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-13, -1, 27, 2.5);
      ctx.fillStyle = col;
      if (era === 3 && i % 3) { ctx.fillRect(-9, -6, 19, 4.5); ctx.fillRect(-5, -9, 10, 4); ctx.fillStyle = '#25303a'; ctx.fillRect(-4, -8.4, 8, 2.6); }
      else { ctx.fillRect(-13, -11, 17, 9); ctx.fillStyle = '#4a4a3c'; ctx.fillRect(5, -8.5, 8, 6.5); ctx.fillStyle = '#232a30'; ctx.fillRect(9, -8, 3, 3); }
      ctx.fillStyle = '#17171a'; ctx.beginPath(); ctx.arc(-7, -1, 2.3, 0, TAU); ctx.arc(7, -1, 2.3, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  // vodorovná poloha slunce na obrazovce (kvůli odleskům na hladině)
  const sunX = () => VW * 0.25 - 60 * Math.sin(TAU * cam.x / W);

  // ------------------------------------------------------------ moře
  const hex2 = (n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');
  const mixHex = (a, b, k) => '#' + [1, 3, 5].map((i) => hex2(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k)).join('');
  const SEA_ROWS = [0, 8, 18, 31, 48, 70, 98, 136, 186, 252, 340, 460, 620, 800]; // hloubky vlnových pásů
  let seaCols = null, seaKey = '';
  function seaPalette() { // barvy pásů od obzoru k divákovi
    if (seaKey === themeName) return seaCols;
    seaKey = themeName;
    const s = theme.sky;
    const c = themeName === 'storm' ? ['#77898d', '#405861', '#122029'] : theme.snow ? ['#a9c0ce', '#4f7088', '#1b3245']
      : theme.sunLow ? [mixHex(s[2], s[1], 0.25), mixHex(s[1], '#1c2c46', 0.5), mixHex(s[0], '#0b1626', 0.62)]
      : [mixHex(s[2], '#4f93ae', 0.6), mixHex(s[1], '#1f6284', 0.72), mixHex(s[0], '#0c314c', 0.82)];
    seaCols = SEA_ROWS.map((d) => { const k = Math.pow(Math.min(1, d / 460), 0.6) * 2; return k < 1 ? mixHex(c[0], c[1], k) : mixHex(c[1], c[2], k - 1); });
    return seaCols;
  }
  function drawSea(q, pal) {
    const z = cam.zoom, c = cam.x + dx(cam.x, q.x), rough = themeName === 'storm' ? 3 : theme.dark || theme.snowfall ? 1.8 : 1;
    const Y = (d) => sy(-6 * (1 - Math.min(1, d / 900)) + d);
    if (Y(0) > VH + 20) return;
    const X = (x, d) => (x - cam.x) * z * persp(d) + VW / 2;
    const L = (d, pad) => X(c - q.w / 2 - pad + Math.sin(d / 80 + q.ph) * 30 * Math.min(1, d / 60), d);
    const R0 = (d, pad) => X(c + q.w / 2 + pad + Math.sin(d / 95 + q.ph * 3) * 34 * Math.min(1, d / 60), d);
    if (Math.min(L(0, 90), L(760, 90)) > VW || Math.max(R0(0, 90), R0(760, 90)) < 0) return;
    const cl = (v) => clamp(v, -60, VW + 60), D = 800, top = 2.4 * z;
    const shape = (pad, up) => { // up = o kolik smí nad obzor (hřebeny vln)
      ctx.beginPath(); ctx.moveTo(cl(L(0, pad)), Y(0) - up); ctx.lineTo(cl(R0(0, pad)), Y(0) - up);
      for (let d = 0; d <= D; d += 20) ctx.lineTo(cl(R0(d, pad)), Y(d));
      for (let d = D; d >= 0; d -= 20) ctx.lineTo(cl(L(d, pad)), Y(d));
      ctx.closePath();
    };
    const tide = Math.sin(time * 0.7) * 5;
    ctx.fillStyle = pal.snow ? '#dfe6ea' : '#cdb98a'; shape(78, 0); ctx.fill(); // pláž
    ctx.fillStyle = pal.snow ? '#b9c6ce' : '#a48f64'; shape(26 + tide, 0); ctx.fill(); // mokrý písek
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; shape(7 + tide, 0); ctx.fill(); // pěna na břehu
    ctx.save(); shape(tide * 0.6, top * 3 + rough * 3 * z); ctx.clip();
    const cols = seaPalette();
    // celý počet vln na obvod světa, aby na jeho okraji navazovaly
    const wave = (x, i, d) => { const k = W / Math.PI / (1 + d * 0.004), a = Math.round(0.012 * k) * Math.PI / W, b = Math.round(0.0205 * k) * TAU / W; return 1 - 1.5 * Math.abs(Math.sin(x * a + time * 0.45 * (i % 2 ? 1 : 0.8) + i * 2.1)) + 0.35 * Math.sin(x * b - time * 1.3 + i * 5.3); };
    for (let i = 0; i < SEA_ROWS.length - 1; i++) {
      const d = SEA_ROWS[i], y = Y(d), pz = z * persp(d), amp = rough * (0.9 + d * 0.021) * z, next = Y(SEA_ROWS[i + 1]) + amp * 2 + 2;
      if (y - amp * 2 > VH) break;
      const step = 9 + d * 0.05, wx = (sxp) => cam.x + (sxp - VW / 2) / pz;
      const path = new Path2D();
      for (let s = -20; s <= VW + 20 + step; s += step) { const yy = y - wave(wx(s), i, d) * amp - (i ? 0 : top); if (s > -20) path.lineTo(s, yy); else path.moveTo(s, yy); }
      const fill = new Path2D(path); fill.lineTo(VW + 60, next); fill.lineTo(-60, next); fill.closePath();
      ctx.fillStyle = cols[i]; ctx.fill(fill);
      ctx.strokeStyle = `rgba(255,255,255,${(0.1 + 0.05 * rough) * (i ? 1 : 1.6)})`; ctx.lineWidth = Math.max(1, (0.7 + d * 0.004) * z); ctx.stroke(path);
      if (!i) continue;
      const cw = W / Math.round(W / (120 + d * 0.5)); // zpěněné hřebeny
      ctx.fillStyle = '#ffffff';
      for (let n = Math.floor(wx(-40) / cw); n <= wx(VW + 40) / cw; n++) {
        const m = mod(n, Math.round(W / cw)), h = hash(m * 3.1 + i * 17.3);
        if (h > 0.12 + 0.15 * rough) continue;
        const a = Math.sin(time * 0.8 + h * 97); if (a <= 0.1) continue;
        const x = (n + hash(m + i * 7)) * cw, len = (10 + hash(m * 5 + i) * 20) * pz, X0 = X(x, d), Y0 = y - wave(x, i, d) * amp;
        ctx.globalAlpha = a * (0.42 + 0.12 * rough);
        ctx.beginPath(); ctx.moveTo(X0 - len, Y0 + 1.5 * z); ctx.quadraticCurveTo(X0, Y0 - (1.6 + rough) * z, X0 + len, Y0 + 2 * z); ctx.quadraticCurveTo(X0, Y0 + 1.2 * z, X0 - len, Y0 + 1.5 * z); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (theme.sun) { // třpyt pod sluncem
      const s = sunX();
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = theme.sunLow ? 'rgb(255,190,120)' : 'rgb(255,244,205)';
      for (let i = 0; i < 90; i++) {
        const d = Math.pow(hash(i * 2.7), 1.5) * 440, y = Y(d); if (y > VH) continue;
        const a = Math.sin(time * (1.4 + hash(i + 40)) + i * 1.7); if (a < 0) continue;
        const w = (7 + hash(i + 11) * 15) * z * persp(d), x = s + (hash(i * 1.3 + 2) - 0.5) * (50 + d * 0.75) * z;
        ctx.globalAlpha = a * (theme.sunLow ? 0.55 : 0.4); ctx.fillRect(x - w / 2, y, w, Math.max(1, (0.9 + d * 0.006) * z));
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  // rybářské a výletní lodě u pobřeží; jen na pohled
  function drawBoats(q) {
    if (themeName === 'storm' || theme.snow) return;
    const z = cam.zoom, n = Math.max(1, Math.round(q.w / 1300));
    for (let i = 0; i < n; i++) {
      const h = hash(q.x * 0.01 + i * 7.7), go = time * 0.012 * (0.7 + h) + h * 6, x = cam.x + dx(cam.x, q.x + ((i + 0.5) / n - 0.5) * q.w * 0.8 + Math.sin(go) * 120), d = 26 + h * 46, dir = Math.cos(go) > 0 ? 1 : -1;
      const X = px(x, d), Y = py(x, d), k = z * persp(d) * 0.95;
      if (X < -60 * k || X > VW + 60 * k || Y > VH + 60) continue;
      ctx.save(); ctx.translate(X, Y + Math.sin(time * 1.3 + h * 9) * 1.2 * k); ctx.rotate(Math.sin(time * 0.9 + h * 5) * 0.05); ctx.scale(k * dir, k);
      const night = theme.light < 0.6, hull = (c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-19, -6); ctx.lineTo(23, -7.5); ctx.lineTo(15, 2); ctx.lineTo(-15, 2); ctx.fill(); };
      if (era === 3 && h > 0.45) { // motorová jachta
        hull(night ? '#8a939c' : '#f1f3f2'); ctx.fillStyle = night ? '#7a838c' : '#dfe4e6'; ctx.beginPath(); ctx.moveTo(-11, -6); ctx.lineTo(-8, -13); ctx.lineTo(5, -13); ctx.lineTo(11, -7); ctx.fill(); ctx.fillStyle = night ? '#ffe2a0' : '#3d5a6a'; ctx.fillRect(-7, -11.4, 12, 3);
      } else if (h > 0.62 || era === 1) { // plachetnice
        ctx.fillStyle = '#4a3726'; ctx.fillRect(-1, -46, 1.6, 40); const wind = 5 + Math.sin(time * 0.6 + h * 7) * 1.5;
        ctx.fillStyle = night ? '#8f8a7c' : '#f2ecda'; ctx.beginPath(); ctx.moveTo(-2, -45); ctx.quadraticCurveTo(-12 - wind, -22, -18, -10); ctx.lineTo(-2, -10); ctx.fill(); ctx.fillStyle = night ? '#7f7a6c' : '#e2d9bf'; ctx.beginPath(); ctx.moveTo(1.4, -42); ctx.quadraticCurveTo(12 + wind, -22, 19, -9); ctx.lineTo(1.4, -9); ctx.fill(); hull('#6b4a30');
      } else { // rybářský kutr
        ctx.fillStyle = '#d9d2bd'; ctx.fillRect(-12, -17, 11, 12); ctx.fillStyle = night ? '#ffe2a0' : '#33424c'; ctx.fillRect(-10, -15, 7, 4); ctx.strokeStyle = '#3a3a38'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(6, -28); ctx.lineTo(17, -12); ctx.moveTo(6, -28); ctx.lineTo(-6, -17); ctx.stroke(); hull(['#2f5a78', '#7a3a2c', '#3d6a4c'][Math.floor(h * 9) % 3]);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(-2, 2.6, 21, 1.5, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
  }

  function drawRivers(pal) {
    for (const q of DF.rivers) {
      if (q.sea) { drawSea(q, pal); drawBoats(q); continue; }
      const c = cam.x + dx(cam.x, q.x), D = 760, z = cam.zoom;
      const off = (d) => Math.sin(d / 95 + q.ph) * 34 * Math.min(1, d / 90), wd = (d) => q.w / 2 * (1 + d * 0.0005);
      const L = (d, pad) => (c + off(d) - wd(d) - pad - cam.x) * z * persp(d) + VW / 2, R0 = (d, pad) => (c + off(d) + wd(d) + pad - cam.x) * z * persp(d) + VW / 2;
      const Y = (d) => sy(-6 * (1 - Math.min(1, d / 900)) + d);
      if (Math.min(L(0, 80), L(D, 80)) > VW || Math.max(R0(0, 80), R0(D, 80)) < 0 || Y(0) > VH) continue;
      const shape = (pad) => {
        ctx.beginPath(); ctx.moveTo(L(0, pad), Y(0) - 1);
        ctx.lineTo(R0(0, pad), Y(0) - 1);
        for (let d = 20; d <= D; d += 20) ctx.lineTo(R0(d, pad), Y(d));
        for (let d = D; d >= 20; d -= 20) ctx.lineTo(L(d, pad), Y(d));
        ctx.closePath();
      };
      ctx.fillStyle = pal.snow ? '#e3ebf2' : '#9a8b62'; shape(9); ctx.fill(); // břeh
      // hladina odráží oblohu, k divákovi tmavne; v zimě led
      const gr = ctx.createLinearGradient(0, Y(0), 0, Y(420));
      if (pal.snow) { gr.addColorStop(0, '#cfdfea'); gr.addColorStop(1, '#8ea7bb'); }
      else if (theme.sunLow) { gr.addColorStop(0, mix(theme.sky[2], theme.sky[1], 0.25)); gr.addColorStop(0.35, mix(theme.sky[1], theme.sky[0], 0.4)); gr.addColorStop(1, mix(theme.sky[0], '#14202f', 0.55)); }
      else { gr.addColorStop(0, mix(theme.sky[2], '#3a7391', 0.6)); gr.addColorStop(0.35, mix(theme.sky[1], '#235a78', 0.68)); gr.addColorStop(1, mix(theme.sky[0], '#123446', 0.75)); }
      ctx.fillStyle = gr; shape(0); ctx.fill();
      ctx.strokeStyle = pal.snow ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.34)';
      for (let i = 0; i < 34; i++) { // odlesky vlnek (na ledu nehybné praskliny)
        const d = 6 + Math.pow(hash(i * 3.7 + q.ph), 1.5) * 430, y = Y(d);
        if (y > VH) continue;
        const a = pal.snow ? 0.55 : 0.5 + 0.5 * Math.sin(time * (1.1 + hash(i)) + i * 2.1);
        if (a < 0.12) continue;
        const l = L(d, 0), w = R0(d, 0) - l, len = (12 + hash(i + 9) * 30) * z * persp(d);
        const x = l + len * 0.5 + (w - len * 1.6) * hash(i * 1.9 + 4) + (pal.snow ? 0 : Math.sin(time * 0.6 + i) * 5 * z);
        ctx.globalAlpha = a; ctx.lineWidth = Math.max(1, (0.8 + d * 0.004) * z);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + (pal.snow ? (hash(i) - 0.5) * 14 * z : 0)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // most
      const m0 = L(ROAD0, 26), m1 = R0(ROAD1, 26), y0 = Y(ROAD0) - 3 * z, y1 = Y(ROAD1);
      ctx.fillStyle = era === 3 ? '#7e8488' : '#8b7d66';
      const n = Math.max(2, Math.round(q.w / 90));
      for (let i = 0; i <= n; i++) ctx.fillRect(m0 + (m1 - m0) * i / n - 5 * z, y1, 10 * z, 15 * z); // pilíře
      ctx.fillRect(m0, y0, m1 - m0, y1 - y0 + 5 * z);
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(m0, y1 + 2 * z, m1 - m0, 3 * z);
      ctx.fillStyle = pal.snow ? '#c3ccd5' : era === 1 ? '#a08c64' : era === 2 ? '#8f8a80' : '#6d7073'; ctx.fillRect(m0, y0 + 2 * z, m1 - m0, y1 - y0 - 2 * z);
      ctx.strokeStyle = 'rgba(40,34,28,0.6)'; ctx.lineWidth = Math.max(1, z); ctx.beginPath();
      ctx.moveTo(m0, y0 - 5 * z); ctx.lineTo(m1, y0 - 5 * z);
      for (let x = m0; x <= m1; x += 14 * z) { ctx.moveTo(x, y0 - 5 * z); ctx.lineTo(x, y0 + 2 * z); }
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------ stopy boje na zemi
  let craters = []; // { x, r }
  let columns = []; // sloupy kouře: { x, t (stáří), life, k (síla) }
  function groundScar(x, y, s) {
    if (terrain(x) - y > 26) return;
    if (DF.riverAt(x)) { // do vody: gejzír místo kráteru
      for (let i = 0; i < 16 * Math.min(2, s); i++) fx.smoke(x + (Math.random() - 0.5) * 26, terrain(x), (Math.random() - 0.5) * 80, -90 - Math.random() * 190, 5 + Math.random() * 6, 0.7 + Math.random() * 0.6, theme.snow ? -1 : -0.9);
      return;
    }
    if (craters.some((c) => Math.abs(dx(c.x, x)) < 12)) return;
    craters.push({ x, r: 8 + 6 * Math.min(2.4, s) });
    if (craters.length > 60) craters.shift();
  }
  function addColumn(x, k, life) {
    if (DF.riverAt(x) || columns.some((c) => Math.abs(dx(c.x, x)) < 60)) return;
    columns.push({ x, t: 0, k, life });
    if (columns.length > 9) columns.shift();
  }
  function drawCraters(pal) {
    const z = cam.zoom;
    for (const c of craters) {
      const x = cam.x + dx(cam.x, c.x), X = px(x, 13), Y = py(x, 13);
      if (X < -60 || X > VW + 60 || Y > VH + 20) continue;
      ctx.fillStyle = pal.snow ? 'rgba(74,66,60,0.55)' : 'rgba(30,22,14,0.5)'; ctx.beginPath(); ctx.ellipse(X, Y, c.r * 1.7 * z, c.r * 0.5 * z, 0, 0, TAU); ctx.fill(); // ožehnutí
      ctx.fillStyle = pal.snow ? '#8d8781' : '#7a664a'; ctx.beginPath(); ctx.ellipse(X, Y - z, c.r * 1.1 * z, c.r * 0.34 * z, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#231a12'; ctx.beginPath(); ctx.ellipse(X, Y, c.r * 0.82 * z, c.r * 0.23 * z, 0, 0, TAU); ctx.fill();
    }
  }
  function drawColumns() {
    const z = cam.zoom;
    for (const c of columns) {
      const x = cam.x + dx(cam.x, c.x), X = sx(x), Y = sy(terrain(c.x));
      if (X < -340 * z || X > VW + 200 * z) continue;
      const fade = clamp(c.t / 1.5, 0, 1) * clamp((c.life - c.t) / 8, 0, 1);
      for (let i = 0; i < 26; i++) {
        const u = (c.t * 0.075 + i / 26) % 1, t = Math.pow(u, 1.7); // u země hustší
        if (u > c.t * 0.075 && c.t < 13) continue; // sloup teprve roste
        const r = (9 + t * 58 * c.k) * z, wob = Math.sin(t * 7 + i * 2.4 + c.t * 0.3) * 9 * (0.3 + t);
        ctx.globalAlpha = 0.5 * (1 - t) * fade;
        ctx.drawImage(tintedPuff(theme.night ? 24 : 34 + t * 60), X + (t * t * 170 + wob) * z - r, Y - t * 520 * c.k * z - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ světla
  let lights = []; // krátké záblesky výbuchů: { x, y, r, life, max }
  let glowWarm = null, glowCold = null;
  function addLight(x, y, r, life) { if (lights.length > 14) lights.shift(); lights.push({ x, y, r, life, max: life }); }
  function drawLights() {
    const z = cam.zoom, night = theme.light < 0.7;
    for (const l of lights) {
      const X = wsx(l.x), Y = sy(l.y), k = Math.pow(l.life / l.max, 1.4), r = l.r * z;
      if (X < -r || X > VW + r || Y < -r || Y > VH + r) continue;
      ctx.globalAlpha = k * (night ? 0.62 : 0.34);
      ctx.drawImage(glowWarm, X - r, Y - r, r * 2, r * 2);
      const h = terrain(l.x) - l.y; // osvícená zem pod výbuchem
      if (h < l.r) { ctx.globalAlpha = k * (1 - Math.max(0, h) / l.r) * (night ? 0.7 : 0.4); const g0 = sy(terrain(l.x)); ctx.drawImage(glowWarm, X - r * 1.5, g0 - r * 0.12, r * 3, r * 0.55); }
    }
    ctx.globalAlpha = 1;
  }
  // nejsilnější záblesk působící na bod: { k, a: směr ke světlu } | null
  function lightAt(x, y) {
    let best = null, bk = 0.06;
    for (const l of lights) {
      const ex = dx(x, l.x), ey = l.y - y, d = Math.hypot(ex, ey), k = Math.pow(l.life / l.max, 1.2) * (1 - d / (l.r * 1.3));
      if (k > bk) { bk = k; best = { k, a: Math.atan2(ey, ex) }; }
    }
    return best;
  }

  // noční světlomety u děl a základen: hledají a drží nejbližší letoun protivníka
  let beams = [];
  function updateBeams(g, dt) {
    beams = [];
    if (!theme.night || !g.sightBlocked) return;
    for (const t of g.turrets) {
      if (t.follow || t.kind === 'sam' || beams.length >= 5 * views || !inSight(t.x, 400)) continue;
      let want = -Math.PI / 2 + Math.sin(time * 0.33 + t.id * 1.9) * 0.75, bd = 1500, hit = null;
      for (const p of g.planes) {
        if (p.st !== 'fly' || p.side === t.side) continue;
        const ex = dx(t.x, p.x), ey = p.y - (t.y - 12), d = Math.hypot(ex, ey);
        if (d < bd && ey < -60 && !g.sightBlocked(t.x, t.y - 12, p.x, p.y)) { bd = d; want = Math.atan2(ey, ex); hit = p; }
      }
      if (t.beam == null) t.beam = want;
      t.beam += clamp(wrapAngle(want - t.beam), -0.9 * dt, 0.9 * dt);
      const on = hit && Math.abs(wrapAngle(want - t.beam)) < 0.06 ? hit.id : 0;
      beams.push({ x: t.x, y: t.y - 12, a: t.beam, on });
    }
  }
  function drawBeams() {
    const z = cam.zoom;
    for (const b of beams) {
      const X = wsx(b.x), Y = sy(b.y), len = 1500 * z, c = Math.cos(b.a), s = Math.sin(b.a), w0 = 7 * z, w1 = 88 * z;
      const gr = ctx.createLinearGradient(X, Y, X + c * len, Y + s * len);
      gr.addColorStop(0, 'rgba(205,222,255,0.30)'); gr.addColorStop(0.5, 'rgba(190,210,255,0.11)'); gr.addColorStop(1, 'rgba(180,200,255,0)');
      ctx.fillStyle = gr; ctx.beginPath();
      ctx.moveTo(X - s * w0, Y + c * w0); ctx.lineTo(X + c * len - s * w1, Y + s * len + c * w1); ctx.lineTo(X + c * len + s * w1, Y + s * len - c * w1); ctx.lineTo(X + s * w0, Y - c * w0); ctx.fill();
      ctx.globalAlpha = 0.8; ctx.drawImage(glowCold, X - 24 * z, Y - 24 * z, 48 * z, 48 * z); ctx.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------ objekty na zemi
  function house(x, w, h, col, roof, ruined, wnd) {
    const gy = terrain(x + w / 2);
    const X = sx(x), Y = sy(gy), z = cam.zoom;
    ctx.fillStyle = col; ctx.fillRect(X, Y - h * z, w * z, h * z + 2);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(X + w * z * 0.72, Y - h * z, w * z * 0.28, h * z);
    if (ruined) {
      ctx.fillStyle = '#6a5442';
      ctx.beginPath(); ctx.moveTo(X - 2 * z, Y - h * z); ctx.lineTo(X + w * 0.3 * z, Y - (h + 12) * z); ctx.lineTo(X + w * 0.5 * z, Y - (h - 6) * z); ctx.lineTo(X + w * 0.75 * z, Y - (h + 8) * z); ctx.lineTo(X + w * z + 2 * z, Y - (h - 2) * z); ctx.lineTo(X + w * z, Y - h * z); ctx.fill();
    } else {
      ctx.fillStyle = roof;
      ctx.beginPath(); ctx.moveTo(X - 5 * z, Y - h * z); ctx.lineTo(X + w * z / 2, Y - (h + w * 0.34) * z); ctx.lineTo(X + w * z + 5 * z, Y - h * z); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.moveTo(X + w * z / 2, Y - (h + w * 0.34) * z); ctx.lineTo(X + w * z + 5 * z, Y - h * z); ctx.lineTo(X + w * z / 2, Y - h * z); ctx.fill();
      ctx.fillStyle = '#4a3a30'; ctx.fillRect(X + w * 0.72 * z, Y - (h + w * 0.34) * z, 5 * z, 12 * z);
    }
    // okna
    const night = theme.night;
    for (let wx = 8; wx < w - 8; wx += 14) {
      for (let wy = 10; wy < h - 8; wy += 17) {
        ctx.fillStyle = night && hash(wk(x) + wx + wy) > 0.65 ? '#f2c76a' : 'rgba(44,44,52,0.55)'; // tlumeně, ať domy nepřebijí cíle mise
        ctx.fillRect(X + wx * z, Y - (wy + 9) * z, 6 * z, 9 * z);
      }
    }
    ctx.fillStyle = '#3b2a22'; ctx.fillRect(X + w * 0.4 * z, Y - 16 * z, 9 * z, 16 * z);
  }

  function tree(x, h, bare) {
    const v = hash(wk(x)), list = bare ? treeSpr.bare : hash(wk(x) * 1.3) < 0.3 ? treeSpr.alt : treeSpr.main;
    stamp(list[Math.floor(v * 97) % 3], sx(x), sy(terrain(x)) + 2 * cam.zoom, h * 1.12);
  }

  function poplar(x, h) { stamp(treeSpr.poplar[Math.floor(hash(wk(x) * 1.7) * 97) % 4], sx(x), sy(terrain(x)) + 2 * cam.zoom, h * 1.1); }

  function smokeStack(x, y, strength) {
    // animovaný kouř z komína (x,y obrazovkově)
    for (let i = 0; i < 9; i++) {
      const t = ((time * 0.35 + i / 9) % 1);
      const px = x + (t * 40 + Math.sin(t * 5 + i) * 5) * cam.zoom;
      const py = y - t * 110 * cam.zoom;
      const r = (8 + t * 30) * cam.zoom;
      ctx.globalAlpha = (1 - t) * 0.75 * strength;
      ctx.drawImage(tintedPuff(theme.night ? 30 : 60 + t * 60), px - r, py - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawObject(o) {
    const z = cam.zoom, x = o.x;
    switch (o.t) {
      case 'trench': {
        const w = o.w;
        // zákop: tmavý zářez s klikatým okrajem
        ctx.fillStyle = '#2e241a';
        ctx.beginPath();
        for (let xx = 0; xx <= w; xx += 10) { const wx = x + xx; const py = sy(terrain(wx) + 2 + (xx % 20 === 0 ? 0 : 1.5)); if (xx === 0) ctx.moveTo(sx(wx), py); else ctx.lineTo(sx(wx), py); }
        for (let xx = w; xx >= 0; xx -= 10) { const wx = x + xx; ctx.lineTo(sx(wx), sy(terrain(wx) + 22 - (xx % 30 === 0 ? 3 : 0))); }
        ctx.fill();
        ctx.fillStyle = '#4a3b2b'; // bedny
        for (let xx = 0; xx < w; xx += 14) { const wx = x + xx; ctx.beginPath(); ctx.ellipse(sx(wx), sy(terrain(wx) - 1), 7 * z, 4.5 * z, 0, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#7b6a4a';
        for (let xx = 7; xx < w; xx += 28) { const wx = x + xx; ctx.beginPath(); ctx.ellipse(sx(wx), sy(terrain(wx) - 4), 6 * z, 3.6 * z, 0, 0, TAU); ctx.fill(); }
        ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 2 * z;
        for (let xx = 30; xx < w; xx += 70) { const wx = x + xx; ctx.beginPath(); ctx.moveTo(sx(wx), sy(terrain(wx) + 18)); ctx.lineTo(sx(wx), sy(terrain(wx) - 10)); ctx.stroke(); }
        break;
      }
      case 'wire': {
        ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1.4 * z;
        for (let xx = 0; xx <= o.w; xx += 22) { const wx = x + xx; ctx.beginPath(); ctx.moveTo(sx(wx), sy(terrain(wx))); ctx.lineTo(sx(wx) + 2 * z, sy(terrain(wx) - 18)); ctx.stroke(); }
        ctx.lineWidth = 0.9 * z; ctx.beginPath();
        for (let xx = 0; xx <= o.w; xx += 4) { const wx = x + xx; const py = sy(terrain(wx) - 10 - (xx % 8 ? 6 : 0) - 2 * Math.sin(xx)); if (xx === 0) ctx.moveTo(sx(wx), py); else ctx.lineTo(sx(wx), py); }
        ctx.stroke(); break;
      }
      case 'forest': // dvě řady stromů: zadní menší a tmavší kmeny schová přední
        for (let row = 0; row < 2; row++) for (let i = 0; i < o.n; i++) {
          const v = hash(wk(x) + i * 3.7 + row * 50), wx = x + (i + v * 0.7 + row * 0.5) * o.step;
          if (Math.abs(wx - cam.x) > VW / 2 / z + 60) continue;
          stamp((v < 0.3 ? treeSpr.alt : treeSpr.main)[Math.floor(v * 97) % 3], sx(wx), sy(terrain(wx) + 2 + row * 5), (row ? 46 : 60) + v * 34);
        }
        break;
      case 'poplar': for (let i = 0; i < o.n; i++) poplar(x + i * 34 + (hash(wk(x) + i * 5.1) - 0.5) * 14, 78 + hash(wk(x) + i) * 36); break;
      case 'deadtree': for (let i = 0; i < o.n; i++) tree(x + i * 60, 64 + hash(wk(x) + i) * 30, true); break;
      case 'tree': for (let i = 0; i < o.n; i++) tree(x + i * 46, 48 + hash(wk(x) + i) * 40); break;
      case 'farm': house(x, 82, 34, '#cbbd9a', '#7b3b2a', false); house(x + 95, 56, 24, '#b9aa86', '#6a4a35', o.s > 0.6); break;
      case 'farm2': house(x, 70, 32, '#d6cdb0', '#8a4332', false); house(x + 80, 46, 22, '#c3b99a', '#5c4636', false); break;
      case 'church': {
        const gy = terrain(x + 40);
        house(x, 50, 40, '#c2b79c', '#5c4a3c', o.s > 0.4);
        const X = sx(x + 50), Y = sy(gy);
        ctx.fillStyle = '#b6ab90'; ctx.fillRect(X, Y - 82 * z, 24 * z, 82 * z);
        ctx.fillStyle = o.s > 0.4 ? '#6a5848' : '#4a3a30';
        ctx.beginPath(); if (o.s > 0.4) { ctx.moveTo(X, Y - 82 * z); ctx.lineTo(X + 8 * z, Y - 92 * z); ctx.lineTo(X + 14 * z, Y - 80 * z); ctx.lineTo(X + 24 * z, Y - 88 * z); ctx.lineTo(X + 24 * z, Y - 82 * z); } else { ctx.moveTo(X - 2 * z, Y - 82 * z); ctx.lineTo(X + 12 * z, Y - 120 * z); ctx.lineTo(X + 26 * z, Y - 82 * z); } ctx.fill();
        ctx.fillStyle = '#2d2b2a'; ctx.fillRect(X + 8 * z, Y - 70 * z, 8 * z, 16 * z);
        break;
      }
      case 'windmill': {
        const gy = terrain(x), X = sx(x), Y = sy(gy);
        ctx.fillStyle = '#b5a584'; ctx.beginPath(); ctx.moveTo(X - 16 * z, Y); ctx.lineTo(X - 10 * z, Y - 58 * z); ctx.lineTo(X + 10 * z, Y - 58 * z); ctx.lineTo(X + 16 * z, Y); ctx.fill();
        ctx.fillStyle = '#5b4636'; ctx.beginPath(); ctx.moveTo(X - 13 * z, Y - 58 * z); ctx.lineTo(X, Y - 74 * z); ctx.lineTo(X + 13 * z, Y - 58 * z); ctx.fill();
        ctx.save(); ctx.translate(X, Y - 56 * z); ctx.rotate(time * 0.4 + o.s * 6);
        ctx.strokeStyle = '#3d2f25'; ctx.lineWidth = 2.2 * z;
        for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -48 * z); ctx.stroke(); ctx.fillStyle = 'rgba(220,210,180,0.85)'; ctx.fillRect(1.5 * z, -46 * z, 10 * z, 30 * z); }
        ctx.restore(); break;
      }
      case 'tents': for (let i = 0; i < o.n; i++) { const wx = x + i * 52; const X = sx(wx), Y = sy(terrain(wx)); ctx.fillStyle = i % 2 ? '#a99b72' : '#8d8d63'; ctx.beginPath(); ctx.moveTo(X - 22 * z, Y); ctx.lineTo(X, Y - 26 * z); ctx.lineTo(X + 22 * z, Y); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.moveTo(X, Y - 26 * z); ctx.lineTo(X + 22 * z, Y); ctx.lineTo(X + 2 * z, Y); ctx.fill(); } break;
      case 'crater': for (let i = 0; i < o.n; i++) { const wx = x + i * 55; ctx.fillStyle = '#35291d'; ctx.beginPath(); ctx.ellipse(sx(wx), sy(terrain(wx) + 3), (18 + hash(wx) * 14) * z, 6 * z, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#6a5a42'; ctx.beginPath(); ctx.ellipse(sx(wx), sy(terrain(wx)), (24 + hash(wx) * 14) * z, 3.6 * z, 0, Math.PI, TAU); ctx.fill(); } break;
      case 'wagon': { const X = sx(x), Y = sy(terrain(x)); ctx.fillStyle = '#6d5a3c'; ctx.fillRect(X, Y - 20 * z, 38 * z, 11 * z); ctx.fillStyle = '#d8cfae'; ctx.beginPath(); ctx.ellipse(X + 19 * z, Y - 22 * z, 19 * z, 9 * z, 0, Math.PI, TAU); ctx.fill(); ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.arc(X + 8 * z, Y - 6 * z, 7 * z, 0, TAU); ctx.arc(X + 30 * z, Y - 6 * z, 7 * z, 0, TAU); ctx.fill(); break; }
      case 'town': {
        for (let i = 0; i < o.n; i++) {
          const w = 44 + hash(wk(x) + i) * 40, h = 40 + hash(wk(x) + i * 2) * 70;
          const cols = ['#cdbfa3', '#b8a98c', '#a59a86', '#d7ccb2'];
          house(x + i * 74, w, h, cols[(i + Math.floor(o.s * 4)) % 4], ['#7a3b2c', '#5b4636', '#4a4a4f'][i % 3], hash(wk(x) + i * 5) > 0.72);
        }
        if (o.s > 0.5) smokeStack(sx(x + 100), sy(terrain(x + 100) - 60), 0.8);
        break;
      }
      case 'ruins': for (let i = 0; i < o.n; i++) { house(x + i * 62, 40 + hash(wk(x) + i) * 20, 28 + hash(wk(x) + i * 3) * 40, '#9c917c', '#333', true); } smokeStack(sx(x + 30), sy(terrain(x + 30) - 40), 1); smokeStack(sx(x + 90), sy(terrain(x + 90) - 30), 0.7); break;
      case 'factory': {
        const gy = terrain(x + 80), X = sx(x), Y = sy(gy);
        ctx.fillStyle = '#7c7771'; ctx.fillRect(X, Y - 60 * z, 120 * z, 60 * z);
        ctx.fillStyle = '#5d5953'; ctx.beginPath(); for (let i = 0; i < 4; i++) { ctx.moveTo(X + i * 30 * z, Y - 60 * z); ctx.lineTo(X + (i + 0.5) * 30 * z, Y - 78 * z); ctx.lineTo(X + (i + 1) * 30 * z, Y - 60 * z); } ctx.fill();
        ctx.fillStyle = '#3d3b38'; for (let i = 0; i < 8; i++) ctx.fillRect(X + (8 + i * 14) * z, Y - 46 * z, 8 * z, 14 * z);
        ctx.fillStyle = '#6a463a'; ctx.fillRect(X + 130 * z, Y - 125 * z, 14 * z, 125 * z); ctx.fillRect(X + 152 * z, Y - 105 * z, 12 * z, 105 * z);
        ctx.fillStyle = '#2a2523'; ctx.fillRect(X + 128 * z, Y - 128 * z, 18 * z, 5 * z); ctx.fillRect(X + 150 * z, Y - 108 * z, 16 * z, 4 * z);
        smokeStack(X + 137 * z, Y - 128 * z, 1); smokeStack(X + 158 * z, Y - 108 * z, 0.9);
        break;
      }
      case 'airfield': {
        const w = o.w;
        ctx.fillStyle = '#6b665c'; ctx.beginPath(); for (let xx = 0; xx <= w; xx += 12) { const wx = x + xx; const py = sy(terrain(wx) + 1); if (xx === 0) ctx.moveTo(sx(wx), py); else ctx.lineTo(sx(wx), py); } for (let xx = w; xx >= 0; xx -= 12) { const wx = x + xx; ctx.lineTo(sx(wx), sy(terrain(wx) + 8)); } ctx.fill();
        ctx.fillStyle = '#e8e4cc'; for (let xx = 10; xx < w - 10; xx += 36) { const wx = x + xx; ctx.fillRect(sx(wx), sy(terrain(wx) + 4), 16 * z, 1.5 * z); }
        const hx = x + 40, X = sx(hx), Y = sy(terrain(hx));
        ctx.fillStyle = '#6f7a5e'; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 26 * z); ctx.quadraticCurveTo(X + 40 * z, Y - 46 * z, X + 80 * z, Y - 26 * z); ctx.lineTo(X + 80 * z, Y); ctx.fill();
        ctx.fillStyle = '#2f342b'; ctx.fillRect(X + 14 * z, Y - 22 * z, 52 * z, 22 * z);
        const wx = x + w - 70; ctx.fillStyle = '#555'; ctx.fillRect(sx(wx), sy(terrain(wx)) - 40 * z, 4 * z, 40 * z); ctx.fillRect(sx(wx) - 12 * z, sy(terrain(wx)) - 52 * z, 28 * z, 12 * z);
        ctx.fillStyle = '#d8d0b0'; ctx.fillRect(sx(wx) + 28 * z, sy(terrain(wx)) - 34 * z, 22 * z, 7 * z);
        ctx.fillStyle = o.s > 0.5 ? '#c43' : '#e6e6e6'; ctx.fillRect(sx(wx) + 28 * z, sy(terrain(wx)) - 34 * z, 11 * z, 7 * z);
        break;
      }
      case 'palms': for (let i = 0; i < o.n; i++) { const v = hash(wk(x) + i * 2.7), wx = x + i * 40 + v * 18; stamp((v < 0.26 && DF.land === 'desert' ? treeSpr.alt : treeSpr.palm || treeSpr.main)[Math.floor(v * 97) % 3], sx(wx), sy(terrain(wx) + 2), (v < 0.26 && DF.land === 'desert' ? 34 : 66) + v * 34); } break;
      case 'adobe': { // hliněné domy s plochou střechou, někdy s kupolí a minaretem
        const cols = theme.night ? ['#6d5a48', '#5d4d3e'] : ['#d8b486', '#c9a070', '#e2c196'];
        for (let i = 0; i < 4; i++) {
          const v = hash(wk(x) + i * 3.1), wx = x + i * 44, w = 34 + v * 16, h = 20 + hash(wk(x) + i) * 24, X = sx(wx), Y = sy(terrain(wx + w / 2));
          ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(X, Y - h * z, w * z, h * z + 2); ctx.fillStyle = 'rgba(70,40,20,0.2)'; ctx.fillRect(X + w * 0.7 * z, Y - h * z, w * 0.3 * z, h * z);
          ctx.fillStyle = 'rgba(80,50,28,0.8)'; for (let k = 4; k < w - 3; k += 8) ctx.fillRect(X + k * z, Y - (h - 3) * z, 2 * z, 2 * z); // konce trámů
          ctx.fillStyle = theme.night && v > 0.4 ? '#f2c76a' : '#4a3222'; ctx.fillRect(X + w * 0.2 * z, Y - h * 0.62 * z, 5 * z, 6 * z); ctx.fillRect(X + w * 0.52 * z, Y - 13 * z, 7 * z, 13 * z);
          if (i === 1 && o.s > 0.45) { ctx.fillStyle = theme.night ? '#7d7468' : '#e9ddc4'; ctx.beginPath(); ctx.arc(X + w * 0.5 * z, Y - h * z, 12 * z, Math.PI, 0); ctx.fill(); const mx = X + (w + 6) * z; ctx.fillRect(mx, Y - 84 * z, 8 * z, 84 * z); ctx.fillRect(mx - 3 * z, Y - 72 * z, 14 * z, 3 * z); ctx.beginPath(); ctx.moveTo(mx - 1 * z, Y - 84 * z); ctx.quadraticCurveTo(mx + 4 * z, Y - 102 * z, mx + 9 * z, Y - 84 * z); ctx.fill(); }
        }
        break;
      }
      case 'fort': { // pouštní pevnost
        const X = sx(x), Y = sy(terrain(x + 90)), c = theme.night ? '#5d4d3e' : '#c89e6c';
        ctx.fillStyle = c; ctx.fillRect(X, Y - 34 * z, 180 * z, 36 * z); for (let i = 0; i < 12; i++) ctx.fillRect(X + (2 + i * 15) * z, Y - 40 * z, 8 * z, 7 * z);
        for (const tx of [-8, 78, 162]) { ctx.fillStyle = c; ctx.fillRect(X + tx * z, Y - 54 * z, 28 * z, 56 * z); for (let i = 0; i < 3; i++) ctx.fillRect(X + (tx + i * 10.5) * z, Y - 60 * z, 7 * z, 7 * z); ctx.fillStyle = 'rgba(70,40,20,0.22)'; ctx.fillRect(X + (tx + 19) * z, Y - 54 * z, 9 * z, 56 * z); }
        ctx.fillStyle = '#4a3222'; ctx.beginPath(); ctx.moveTo(X + 84 * z, Y + 2); ctx.lineTo(X + 84 * z, Y - 15 * z); ctx.arc(X + 92 * z, Y - 15 * z, 8 * z, Math.PI, 0); ctx.lineTo(X + 100 * z, Y + 2); ctx.fill(); break;
      }
      case 'ruinedArch': { // antické sloupy
        const X = sx(x), Y = sy(terrain(x + 50)); ctx.fillStyle = theme.night ? '#7a7468' : '#ddd0b4';
        for (let i = 0; i < 6; i++) { const h = (i === 2 || i === 3 ? 58 : 20 + hash(wk(x) + i) * 40); ctx.fillRect(X + i * 19 * z, Y - h * z, 7 * z, h * z + 2); ctx.fillRect(X + (i * 19 - 2) * z, Y - h * z, 11 * z, 3 * z); }
        ctx.fillRect(X + 36 * z, Y - 64 * z, 31 * z, 7 * z); break;
      }
      case 'camels': for (let i = 0; i < 5; i++) { // karavana jde pomalu tam a zpět
        const go = Math.sin(time * 0.02 + o.s * 6), dir = Math.cos(time * 0.02 + o.s * 6) > 0 ? 1 : -1, wx = x + 90 + go * 60 - dir * i * 26, st = Math.sin(time * 3 + i * 1.4) * 2.4;
        ctx.save(); ctx.translate(sx(wx), sy(terrain(wx)) + 1); ctx.scale(z * dir, z); ctx.strokeStyle = ctx.fillStyle = theme.night ? '#5d4a38' : '#a87a48'; ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(-5 - st, 0); ctx.moveTo(-3.6, -9); ctx.lineTo(-3.6 + st, 0); ctx.moveTo(4, -9); ctx.lineTo(4 + st, 0); ctx.moveTo(5.4, -9); ctx.lineTo(5.4 - st, 0); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, -10.5, 7.6, 3.6, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(-0.5, -13.4, 3.1, Math.PI, 0); ctx.fill(); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(7, -11); ctx.quadraticCurveTo(10.5, -11, 10.5, -17); ctx.lineTo(13.6, -17.4); ctx.stroke();
        if (i % 2 === 0) { ctx.fillStyle = ['#8a3a2c', '#3d5570', '#c9b27a'][i % 3]; ctx.fillRect(-3, -15.6, 6, 4.4); } ctx.restore();
      } break;
      case 'pump': { // kývací čerpadlo na ropu
        const X = sx(x + 40), Y = sy(terrain(x + 40)), a = Math.sin(time * 1.2 + o.s * 6) * 0.24;
        ctx.save(); ctx.translate(X, Y); ctx.scale(z, z); ctx.strokeStyle = '#4a4c4a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(0, -32); ctx.lineTo(9, 0); ctx.stroke();
        ctx.fillStyle = '#6a6c66'; ctx.fillRect(-38, -8, 22, 9); ctx.save(); ctx.translate(0, -33); ctx.rotate(a); ctx.fillStyle = '#b5532e'; ctx.fillRect(-28, -3, 54, 5); ctx.beginPath(); ctx.arc(25, 1, 9, -1.3, 1.3); ctx.fill(); ctx.fillStyle = '#4a4c4a'; ctx.fillRect(-34, -6, 9, 12); ctx.restore();
        ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(32, -30 + Math.sin(a) * 28); ctx.lineTo(32, 0); ctx.moveTo(-28, -32 - Math.sin(a) * 28); ctx.lineTo(-27, -8); ctx.stroke(); ctx.restore(); break;
      }
      case 'huts': for (let i = 0; i < o.n; i++) { // pestré domky na kůlech
        const wx = x + i * 52, v = hash(wk(x) + i * 1.9), X = sx(wx), Y = sy(terrain(wx + 16)); ctx.save(); ctx.translate(X, Y); ctx.scale(z, z);
        ctx.fillStyle = '#5a4632'; for (const k of [1, 15, 29]) ctx.fillRect(k, -7, 2.4, 8); ctx.fillStyle = era === 1 ? '#c9b38a' : ['#d8c9a0', '#8fb0b8', '#d6a08a', '#e4dcc4'][Math.floor(v * 4)]; ctx.fillRect(0, -26, 33, 19);
        ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.fillRect(24, -26, 9, 19); ctx.fillStyle = theme.night && v > 0.4 ? '#f2c76a' : '#4a5a62'; ctx.fillRect(6, -21, 6, 6); ctx.fillStyle = '#5a4030'; ctx.fillRect(17, -19, 6, 12);
        ctx.fillStyle = era === 1 ? '#a08a52' : ['#8a4a36', '#5a6a5c', '#a08a52'][i % 3]; ctx.beginPath(); ctx.moveTo(-5, -25); ctx.lineTo(7, -38); ctx.lineTo(27, -38); ctx.lineTo(38, -25); ctx.fill(); ctx.restore();
      } break;
      case 'lighthouse': { // maják s otáčivým světlem
        const X = sx(x + 20), Y = sy(terrain(x + 20)); ctx.save(); ctx.translate(X, Y); ctx.scale(z, z);
        const shape = (y0, y1, c) => { const w = (y) => 11 - y * 0.055; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-w(y0), -y0); ctx.lineTo(-w(y1), -y1); ctx.lineTo(w(y1), -y1); ctx.lineTo(w(y0), -y0); ctx.fill(); };
        for (let i = 0; i < 5; i++) shape(i * 19 - (i ? 0 : 2), (i + 1) * 19, i % 2 ? '#b8392c' : '#efeadc'); ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(2.5, -95, 4, 95);
        ctx.fillStyle = '#3a3d40'; ctx.fillRect(-8, -98, 16, 3); ctx.fillRect(-5.5, -112, 11, 2); ctx.beginPath(); ctx.moveTo(-7, -111); ctx.lineTo(0, -119); ctx.lineTo(7, -111); ctx.fill();
        ctx.fillStyle = theme.light < 0.9 ? '#ffe9a0' : '#cfe0e6'; ctx.fillRect(-4.5, -110, 9, 12); ctx.restore(); break;
      }
      case 'herd': for (let i = 0; i < 8; i++) { // stádo; před nízko letícím strojem uteče
        const v = hash(wk(x) + i * 2.3), run = herdRun(x), wx = x + 20 + v * 130 + Math.sin(time * 0.07 + i * 2) * 6 + run * (v < 0.5 ? -1 : 1) * (26 + v * 30), sheep = o.s > 0.4, bob = run > 0.05 ? Math.abs(Math.sin(time * 12 + i)) * 2 : 0, dir = run > 0.05 ? (v < 0.5 ? -1 : 1) : hash(i + wk(x)) < 0.5 ? -1 : 1;
        ctx.save(); ctx.translate(sx(wx), sy(terrain(wx) + 3 + v * 9) - bob * z); ctx.scale(z * dir, z); ctx.fillStyle = '#2c2620'; for (const k of [-3.4, -1.6, 2, 3.6]) ctx.fillRect(k, -3, 1.1, 3.4);
        ctx.fillStyle = sheep ? '#e9e4d6' : v < 0.5 ? '#6a4630' : '#efeae0'; ctx.beginPath(); ctx.ellipse(0, -5.4, sheep ? 4.6 : 5.6, sheep ? 3.2 : 3, 0, 0, TAU); ctx.fill(); if (!sheep && v > 0.5) { ctx.fillStyle = '#2b2624'; ctx.beginPath(); ctx.ellipse(-1.4, -5.8, 2, 1.7, 0, 0, TAU); ctx.fill(); }
        ctx.fillStyle = sheep ? '#2f2a26' : '#4a3426'; const low = run > 0.05 ? -6.6 : -4 + Math.sin(time * 0.5 + i) * 1.4; ctx.beginPath(); ctx.ellipse(5.6, low, 1.9, 1.4, 0.4, 0, TAU); ctx.fill(); ctx.restore();
      } break;
      case 'bunker': { const X = sx(x), Y = sy(terrain(x + 30)); ctx.fillStyle = '#7d8077'; ctx.beginPath(); ctx.moveTo(X, Y + 2); ctx.lineTo(X + 8 * z, Y - 22 * z); ctx.lineTo(X + 62 * z, Y - 22 * z); ctx.lineTo(X + 72 * z, Y + 2); ctx.fill(); ctx.fillStyle = '#25262a'; ctx.fillRect(X + 22 * z, Y - 17 * z, 28 * z, 5 * z); break; }
      case 'tanks': for (let i = 0; i < o.n; i++) { const wx = x + i * 56; const X = sx(wx), Y = sy(terrain(wx)); ctx.fillStyle = '#5c6048'; ctx.fillRect(X, Y - 9 * z, 40 * z, 9 * z); ctx.fillRect(X + 9 * z, Y - 16 * z, 20 * z, 8 * z); ctx.fillRect(X + 28 * z, Y - 14 * z, 22 * z, 2.5 * z); ctx.fillStyle = '#2a2a2a'; ctx.fillRect(X - 2 * z, Y - 6 * z, 44 * z, 6 * z); ctx.fillStyle = '#444'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(X + (4 + k * 8) * z, Y - 3 * z, 2.6 * z, 0, TAU); ctx.fill(); } } break;
      case 'radar': { const X = sx(x), Y = sy(terrain(x)); ctx.strokeStyle = '#444'; ctx.lineWidth = 2.5 * z; ctx.beginPath(); ctx.moveTo(X - 10 * z, Y); ctx.lineTo(X, Y - 70 * z); ctx.lineTo(X + 10 * z, Y); ctx.moveTo(X - 6 * z, Y - 30 * z); ctx.lineTo(X + 6 * z, Y - 30 * z); ctx.stroke(); ctx.save(); ctx.translate(X, Y - 74 * z); ctx.rotate(Math.sin(time) * 0.4); ctx.strokeStyle = '#666'; ctx.strokeRect(-14 * z, -6 * z, 28 * z, 12 * z); ctx.restore(); break; }
      case 'city': {
        for (let i = 0; i < o.n; i++) {
          const wx = x + i * 70, w = 50 + hash(wk(x) + i) * 22, h = 70 + hash(wk(x) + i * 2) * 140;
          const X = sx(wx), Y = sy(terrain(wx + w / 2));
          const cols = ['#9aa3a8', '#b3b8b4', '#7f8b93', '#c2c0b6'];
          ctx.fillStyle = cols[(i + Math.floor(o.s * 4)) % 4]; ctx.fillRect(X, Y - h * z, w * z, h * z + 2);
          ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.fillRect(X + w * 0.7 * z, Y - h * z, w * 0.3 * z, h * z);
          const night = theme.night;
          for (let wy = 8; wy < h - 6; wy += 11) {
            ctx.fillStyle = night ? (hash(wx + wy) > 0.55 ? '#f4d27a' : '#1d2330') : (i % 2 ? 'rgba(60,90,120,0.55)' : 'rgba(40,50,60,0.45)');
            ctx.fillRect(X + 4 * z, Y - (wy + 6) * z, (w - 8) * z, 5 * z);
          }
          if (h > 160) { ctx.fillStyle = '#555'; ctx.fillRect(X + w * 0.5 * z, Y - (h + 22) * z, 1.6 * z, 22 * z); ctx.fillStyle = Math.floor(time * 1.5 + i) % 2 ? '#f33' : '#600'; ctx.fillRect(X + w * 0.5 * z - 1.5 * z, Y - (h + 24) * z, 4 * z, 3 * z); }
        }
        break;
      }
      case 'turbine': {
        for (let i = 0; i < o.n; i++) {
          const wx = x + i * 120, X = sx(wx), Y = sy(terrain(wx)), H = 130 * z;
          ctx.fillStyle = '#e3e6e6'; ctx.beginPath(); ctx.moveTo(X - 3 * z, Y); ctx.lineTo(X - 1.4 * z, Y - H); ctx.lineTo(X + 1.4 * z, Y - H); ctx.lineTo(X + 3 * z, Y); ctx.fill();
          ctx.fillRect(X - 3 * z, Y - H - 3 * z, 9 * z, 5 * z);
          ctx.save(); ctx.translate(X - 3 * z, Y - H - 0.5 * z); ctx.rotate(time * 1.3 + i * 2 + o.s * 6);
          ctx.fillStyle = '#f1f3f3';
          for (let k = 0; k < 3; k++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.moveTo(0, -1.6 * z); ctx.lineTo(56 * z, -0.6 * z); ctx.lineTo(56 * z, 0.4 * z); ctx.lineTo(0, 2 * z); ctx.fill(); }
          ctx.restore();
        }
        break;
      }
      case 'dome': {
        const X = sx(x), Y = sy(terrain(x));
        ctx.fillStyle = '#8b8f8c'; ctx.fillRect(X - 14 * z, Y - 36 * z, 28 * z, 36 * z);
        ctx.fillStyle = '#eef0ee'; ctx.beginPath(); ctx.arc(X, Y - 50 * z, 22 * z, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.arc(X + 6 * z, Y - 48 * z, 18 * z, -1.2, 1.9); ctx.fill();
        break;
      }
      case 'pylon': {
        let px = null, py = null;
        ctx.lineWidth = Math.max(1, 1.4 * z);
        for (let i = 0; i < o.n; i++) {
          const wx = x + i * 150, X = sx(wx), Y = sy(terrain(wx));
          ctx.strokeStyle = '#5d6266';
          ctx.beginPath(); ctx.moveTo(X - 10 * z, Y); ctx.lineTo(X, Y - 80 * z); ctx.lineTo(X + 10 * z, Y); ctx.moveTo(X - 14 * z, Y - 62 * z); ctx.lineTo(X + 14 * z, Y - 62 * z); ctx.moveTo(X - 6 * z, Y - 30 * z); ctx.lineTo(X + 6 * z, Y - 30 * z); ctx.stroke();
          if (px != null) { ctx.strokeStyle = 'rgba(40,40,40,0.5)'; ctx.beginPath(); ctx.moveTo(px - 13 * z, py - 62 * z); ctx.quadraticCurveTo((px + X) / 2, (py + Y) / 2 - 40 * z, X - 13 * z, Y - 62 * z); ctx.moveTo(px + 13 * z, py - 62 * z); ctx.quadraticCurveTo((px + X) / 2, (py + Y) / 2 - 40 * z, X + 13 * z, Y - 62 * z); ctx.stroke(); }
          px = X; py = Y;
        }
        break;
      }
      case 'oil': { const X = sx(x), Y = sy(terrain(x + 30)); for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#8a8d85' : '#9b9e96'; ctx.fillRect(X + i * 30 * z, Y - 34 * z, 26 * z, 34 * z); ctx.beginPath(); ctx.ellipse(X + (13 + i * 30) * z, Y - 34 * z, 13 * z, 4 * z, 0, 0, TAU); ctx.fill(); } break; }
    }
  }

  function drawObjects() {
    const half = VW / 2 / cam.zoom + 260;
    for (const o of objects) {
      for (const sh of [0, W]) {
        const d = o.x + sh - cam.x;
        const dd = dx(cam.x, o.x);
        // pozice relativně ke kameře (zacyklené)
        void d;
        const savedX = o.x;
        o.x = cam.x + dd;
        if (Math.abs(dd) < half + (o.w || (o.n || 3) * 80)) drawObject(o);
        o.x = savedX;
        break;
      }
    }
    // připoutané balóny (WWI)
    for (const b of balloons) {
      const dd = dx(cam.x, b.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + 100) continue;
      const X = sx(cam.x + dd), Y = sy(b.y + Math.sin(time * 0.5 + b.x) * 6);
      const z = cam.zoom, gy = sy(terrain(b.x));
      ctx.strokeStyle = 'rgba(40,40,40,0.35)'; ctx.lineWidth = Math.max(1, z); ctx.beginPath(); ctx.moveTo(X, Y + 20 * z); ctx.lineTo(X, gy); ctx.stroke();
      ctx.fillStyle = '#b9b08a'; ctx.beginPath(); ctx.ellipse(X, Y, 44 * z, 17 * z, 0.14, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.ellipse(X - 8 * z, Y - 5 * z, 26 * z, 6 * z, 0.14, 0, TAU); ctx.fill();
      ctx.fillStyle = '#8a8060'; ctx.beginPath(); ctx.moveTo(X + 40 * z, Y); ctx.lineTo(X + 58 * z, Y - 12 * z); ctx.lineTo(X + 52 * z, Y + 10 * z); ctx.fill();
      ctx.fillStyle = '#4a3a2a'; ctx.fillRect(X - 6 * z, Y + 20 * z, 12 * z, 8 * z);
    }
  }

  function drawTurrets(g) {
    for (const t of g.turrets) {
      if (t.follow) continue; // děla na vlaku / vzducholodi kreslí jejich grafika
      const dd = dx(cam.x, t.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + 60) continue;
      const X = sx(cam.x + dd), Y = sy(t.y), z = cam.zoom;
      const ang = t.ang < -3 || t.ang > 0 ? -1 : t.ang;
      if (t.kind === 'sam') { // odpalovací vozidlo se dvěma kontejnery
        ctx.fillStyle = '#4f5a3c'; ctx.fillRect(X - 26 * z, Y - 12 * z, 52 * z, 8 * z);
        ctx.fillStyle = '#3d4530'; ctx.fillRect(X + 14 * z, Y - 20 * z, 12 * z, 9 * z);
        ctx.fillStyle = '#1e1e1e'; for (const wx of [-18, -6, 8, 20]) { ctx.beginPath(); ctx.arc(X + wx * z, Y - 3 * z, 4 * z, 0, TAU); ctx.fill(); }
        ctx.save(); ctx.translate(X - 8 * z, Y - 13 * z); ctx.rotate(Math.max(-1.3, Math.min(-0.5, ang)));
        ctx.fillStyle = '#5e6a48'; ctx.fillRect(0, -7 * z, 34 * z, 6 * z); ctx.fillRect(0, -0.5 * z, 34 * z, 6 * z);
        ctx.fillStyle = '#2d3324'; ctx.fillRect(32 * z, -7 * z, 2 * z, 12.5 * z);
        ctx.restore();
      } else if (t.kind === 'mg') { // kulometné hnízdo z pytlů
        ctx.fillStyle = '#8a7a58'; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(X + i * 7 * z, Y - 3 * z, 5 * z, 3.4 * z, 0, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#7a6b4c'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.ellipse(X + i * 7 * z, Y - 8 * z, 5 * z, 3.2 * z, 0, 0, TAU); ctx.fill(); }
        ctx.save(); ctx.translate(X, Y - 11 * z); ctx.rotate(ang); ctx.fillStyle = '#222'; ctx.fillRect(0, -1 * z, 18 * z, 2 * z); ctx.restore();
      } else {
        const aaa = t.kind === 'aaa';
        ctx.fillStyle = aaa ? '#525a46' : '#4a4638'; ctx.beginPath(); ctx.ellipse(X, Y, 22 * z, 9 * z, 0, Math.PI, TAU); ctx.fill();
        ctx.fillStyle = aaa ? '#6b7656' : '#6a6552'; ctx.fillRect(X - 9 * z, Y - 12 * z, 18 * z, 10 * z);
        if (aaa) { ctx.fillStyle = '#3b4232'; ctx.fillRect(X - 4 * z, Y - 22 * z, 8 * z, 10 * z); ctx.strokeStyle = '#888'; ctx.lineWidth = z; ctx.beginPath(); ctx.arc(X, Y - 26 * z, 5 * z, Math.PI, 0); ctx.stroke(); }
        ctx.save(); ctx.translate(X, Y - 12 * z); ctx.rotate(ang);
        ctx.fillStyle = '#2a2a2a';
        if (aaa) { ctx.fillRect(0, -3 * z, 30 * z, 2 * z); ctx.fillRect(0, 1 * z, 30 * z, 2 * z); } else ctx.fillRect(0, -1.6 * z, 30 * z, 3.2 * z);
        ctx.restore();
      }
      const mh = t.maxhp || 7;
      if (t.hp < mh) { ctx.fillStyle = '#c43'; ctx.fillRect(X - 10 * z, Y - 30 * z, 20 * z * (t.hp / mh), 2.4 * z); }
    }
  }

  function flag(X, Y, z, side) {
    ctx.fillStyle = '#444'; ctx.fillRect(X, Y - 44 * z, 1.6 * z, 44 * z);
    const wv = Math.sin(time * 4 + X * 0.01) * 2 * z;
    ctx.fillStyle = side === 0 ? '#3b6bb5' : '#b5372c';
    ctx.beginPath(); ctx.moveTo(X + 1.6 * z, Y - 44 * z); ctx.lineTo(X + 18 * z, Y - 40 * z + wv); ctx.lineTo(X + 1.6 * z, Y - 34 * z); ctx.fill();
  }

  function drawBases(g) {
    for (const b of g.bases || []) {
      const dd = dx(cam.x, b.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + 160) continue;
      const z = cam.zoom, X = sx(cam.x + dd), Y = sy(b.y), w = b.w * z, h = b.h * z, L = X - w / 2;
      if (b.dead) { // trosky
        ctx.fillStyle = '#3b342c';
        ctx.beginPath(); ctx.moveTo(L, Y + 2); for (let i = 0; i <= 10; i++) ctx.lineTo(L + w * i / 10, Y - (6 + hash(b.id * 7 + i) * 16) * z); ctx.lineTo(L + w, Y + 2); ctx.fill();
        ctx.fillStyle = '#1e1a16'; ctx.beginPath(); ctx.ellipse(X, Y + 2, w * 0.55, 6 * z, 0, 0, TAU); ctx.fill();
        continue;
      }
      const hit = b.hitT > 0;
      if (b.kind === 'block') { ctx.save(); ctx.translate(X, Y); ctx.scale(z, z); DF.drawBlock(ctx, { era, seed: b.id, hp: b.hp / b.maxhp, night: !!theme.night, time }); ctx.restore(); if (b.hp >= b.maxhp) continue; }
      else if (b.kind === 'hangar') {
        const col = era === 1 ? '#a99b72' : era === 2 ? '#6f7a5e' : '#8d8f88';
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(L, Y + 2); ctx.lineTo(L, Y - h * 0.5); ctx.quadraticCurveTo(X, Y - h * 1.5, L + w, Y - h * 0.5); ctx.lineTo(L + w, Y + 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(X + w * 0.2, Y - h * 0.9, w * 0.3, h * 0.9);
        ctx.fillStyle = '#25231f'; ctx.fillRect(L + w * 0.18, Y - h * 0.62, w * 0.64, h * 0.62 + 2);
        if (era === 3) { ctx.fillStyle = '#7a7d76'; ctx.fillRect(L + w * 0.16, Y - h * 0.66, w * 0.68, 3 * z); }
      } else if (b.kind === 'depot') { // sklad: nádrže + bedny
        for (let i = 0; i < 3; i++) {
          const tx = L + (10 + i * 28) * z;
          ctx.fillStyle = era === 1 ? '#7d6a48' : '#8f948c';
          if (era === 1) { ctx.fillRect(tx, Y - 20 * z, 22 * z, 20 * z); ctx.strokeStyle = '#4a3b26'; ctx.lineWidth = z; ctx.strokeRect(tx, Y - 20 * z, 22 * z, 20 * z); ctx.beginPath(); ctx.moveTo(tx, Y - 20 * z); ctx.lineTo(tx + 22 * z, Y); ctx.stroke(); }
          else { ctx.fillRect(tx, Y - 30 * z, 24 * z, 30 * z); ctx.beginPath(); ctx.ellipse(tx + 12 * z, Y - 30 * z, 12 * z, 3.6 * z, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#b13b2c'; ctx.fillRect(tx + 4 * z, Y - 18 * z, 16 * z, 3 * z); }
        }
        ctx.fillStyle = '#5a5a3e'; ctx.fillRect(L + 96 * z, Y - 16 * z, 30 * z, 16 * z); ctx.fillRect(L + 102 * z, Y - 28 * z, 18 * z, 12 * z);
      } else if (b.kind === 'radar') {
        ctx.fillStyle = '#7d817c'; ctx.fillRect(L + 10 * z, Y - 30 * z, w - 20 * z, 30 * z);
        ctx.fillStyle = '#4a4e4a'; for (let i = 0; i < 5; i++) ctx.fillRect(L + (18 + i * 20) * z, Y - 22 * z, 10 * z, 6 * z);
        ctx.fillStyle = '#edefed'; ctx.beginPath(); ctx.arc(X - 20 * z, Y - 48 * z, 20 * z, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(X + 30 * z, Y - 30 * z); ctx.scale(Math.cos(time * 2), 1);
        ctx.strokeStyle = '#ccc'; ctx.lineWidth = 2 * z; ctx.beginPath(); ctx.arc(0, -16 * z, 16 * z, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.restore();
        ctx.fillStyle = '#555'; ctx.fillRect(X + 29 * z, Y - 46 * z, 2 * z, 16 * z);
      } else { // bunker / velitelství
        ctx.fillStyle = era === 1 ? '#8a7f6a' : '#7d8077';
        ctx.beginPath(); ctx.moveTo(L, Y + 2); ctx.lineTo(L + 12 * z, Y - h); ctx.lineTo(L + w - 12 * z, Y - h); ctx.lineTo(L + w, Y + 2); ctx.fill();
        ctx.fillStyle = '#25262a'; for (let i = 0; i < 3; i++) ctx.fillRect(L + (24 + i * 30) * z, Y - h * 0.65, 18 * z, 6 * z);
        if (era === 1) { ctx.fillStyle = '#6a5442'; ctx.fillRect(L + 6 * z, Y - h - 4 * z, w - 12 * z, 5 * z); }
      }
      if (hit) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(L, Y - h * 1.1, w, h * 1.1); }
      if (b.kind !== 'block') flag(L + w + 6 * z, Y, z, b.side);
      // ukazatel poškození
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 30 * z, Y - h - 30 * z, 60 * z, 4 * z);
      ctx.fillStyle = b.hp / b.maxhp > 0.5 ? '#d9a63a' : '#c9422f'; ctx.fillRect(X - 30 * z, Y - h - 30 * z, 60 * z * (b.hp / b.maxhp), 4 * z);
    }
  }

  // znak dočasného vylepšení (bedna i HUD): plamen = zápalná munice, štít = pancíř
  DF.boostIcon = function (ctx, kind) {
    ctx.beginPath();
    if (kind === 'power') {
      ctx.fillStyle = '#ff8a2a'; ctx.moveTo(0, -11); ctx.bezierCurveTo(9, -4, 9, 3, 6, 7); ctx.bezierCurveTo(3, 11, -3, 11, -6, 7); ctx.bezierCurveTo(-9, 2, -5, -1, -4, -5); ctx.bezierCurveTo(-1, -4, 0, -7, 0, -11); ctx.fill();
      ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.moveTo(1, -2); ctx.bezierCurveTo(5, 3, 3, 8, 0, 8); ctx.bezierCurveTo(-4, 8, -4, 3, 1, -2); ctx.fill();
    } else {
      ctx.fillStyle = '#8fc4ea'; ctx.moveTo(0, -10); ctx.lineTo(9, -7); ctx.quadraticCurveTo(9, 6, 0, 11); ctx.quadraticCurveTo(-9, 6, -9, -7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(20,50,80,0.45)'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, -7); ctx.quadraticCurveTo(9, 6, 0, 11); ctx.closePath(); ctx.fill();
    }
  };

  function drawPickups(g) {
    for (const k of g.pickups || []) {
      const dd = dx(cam.x, k.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + 80) continue;
      const z = cam.zoom, X = sx(cam.x + dd), Y = sy(k.y);
      const landed = k.land > 0;
      if (!landed) { // padák
        const sw = Math.sin(time * 1.6 + k.id) * 0.12;
        ctx.save(); ctx.translate(X, Y); ctx.rotate(sw);
        ctx.strokeStyle = 'rgba(40,40,40,0.6)'; ctx.lineWidth = Math.max(0.8, z * 0.8);
        ctx.beginPath(); ctx.moveTo(-7 * z, -6 * z); ctx.lineTo(-22 * z, -40 * z); ctx.moveTo(7 * z, -6 * z); ctx.lineTo(22 * z, -40 * z); ctx.moveTo(0, -6 * z); ctx.lineTo(0, -46 * z); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i % 2 ? '#f2eee2' : '#d9692f';
          ctx.beginPath(); ctx.moveTo(0, -44 * z); ctx.arc(0, -40 * z, 24 * z, Math.PI + i * Math.PI / 4, Math.PI + (i + 1) * Math.PI / 4); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
      ctx.fillStyle = '#7a5a34'; ctx.fillRect(X - 9 * z, Y - 7 * z, 18 * z, 14 * z);
      ctx.strokeStyle = '#4a3520'; ctx.lineWidth = z; ctx.strokeRect(X - 9 * z, Y - 7 * z, 18 * z, 14 * z);
      ctx.fillStyle = k.kind === 'repair' ? '#d33' : k.kind === 'missile' ? '#e8e8e2' : '#f0c040';
      if (k.kind === 'repair') { ctx.fillRect(X - 1.6 * z, Y - 5 * z, 3.2 * z, 10 * z); ctx.fillRect(X - 5 * z, Y - 1.6 * z, 10 * z, 3.2 * z); }
      else if (k.kind === 'missile') { ctx.fillRect(X - 6 * z, Y - 1 * z, 11 * z, 2 * z); ctx.beginPath(); ctx.moveTo(X + 5 * z, Y - 1 * z); ctx.lineTo(X + 7.5 * z, Y); ctx.lineTo(X + 5 * z, Y + 1 * z); ctx.fill(); }
      else if (k.kind === 'power' || k.kind === 'armor') { ctx.save(); ctx.translate(X, Y); ctx.scale(z * 0.62, z * 0.62); DF.boostIcon(ctx, k.kind); ctx.restore(); }
      else { for (let i = -1; i <= 1; i++) ctx.fillRect(X + (i * 4 - 1) * z, Y - 4 * z, 2.2 * z, 8 * z); }
      if (landed && Math.floor(time * 3) % 2) { ctx.strokeStyle = 'rgba(255,240,180,0.8)'; ctx.strokeRect(X - 11 * z, Y - 9 * z, 22 * z, 18 * z); }
    }
  }

  // zaměřovací rámeček kolem cíle, na který lokální hráč zamyká raketu
  function drawLocks(g, viewSlots) {
    if (!g.humanPlane || !viewSlots) return;
    for (const s of viewSlots) {
      const p = g.humanPlane(s);
      if (!p || p.st !== 'fly' || !p.lock) continue;
      const q = g.planeById(p.lock);
      if (!q || q.st !== 'fly') continue;
      const X = wsx(q.x), Y = sy(q.y);
      const locked = p.lockT >= DF.LOCK_TIME;
      const k = locked ? 1 : clamp(p.lockT / DF.LOCK_TIME, 0, 1);
      const r = (PLANES[q.type].r * 1.6 + (1 - k) * 30) * cam.zoom;
      ctx.save(); ctx.translate(X, Y);
      if (!locked) ctx.rotate(k * Math.PI / 2);
      ctx.strokeStyle = locked ? 'rgba(255,70,50,0.95)' : 'rgba(255,220,90,0.85)'; ctx.lineWidth = 2;
      const c = r * 0.45;
      for (const [sx1, sy1] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath(); ctx.moveTo(sx1 * r, sy1 * (r - c)); ctx.lineTo(sx1 * r, sy1 * r); ctx.lineTo(sx1 * (r - c), sy1 * r); ctx.stroke();
      }
      ctx.restore();
      if (locked) { ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,90,70,0.95)'; ctx.fillText('LOCK', X, Y - r - 6); }
    }
  }

  // ------------------------------------------------------------ částice
  function addPart(p) { if (parts.length < 900) parts.push(p); }
  const fx = {
    smoke(x, y, vx, vy, size, life, dark) { addPart({ k: 'smoke', x, y, vx, vy, life, max: life, size, dark: dark || 0 }); },
    fire(x, y, vx, vy, size, life) { addPart({ k: 'fire', x, y, vx, vy, life, max: life, size }); },
    spark(x, y, vx, vy, life) { addPart({ k: 'spark', x, y, vx, vy, life, max: life, size: 1.5 }); },
    debris(x, y, vx, vy, life) { addPart({ k: 'debris', x, y, vx, vy, life, max: life, size: 2 + Math.random() * 2.5, rot: Math.random() * 6 }); },
    ring(x, y, size) { addPart({ k: 'ring', x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, size }); },
    flash(x, y, size) { addPart({ k: 'flash', x, y, vx: 0, vy: 0, life: 0.14, max: 0.14, size }); },
    dust(x, y) { for (let i = 0; i < 4; i++) addPart({ k: 'dust', x, y, vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 40, life: 0.6, max: 0.6, size: 4 + Math.random() * 4 }); },
  };

  function explosion(x, y, s) {
    fx.flash(x, y, 60 * s); fx.ring(x, y, 70 * s);
    for (let i = 0; i < 15 * s; i++) { // valící se oheň: každý chomáč jinam, jinak rychle a jinak dlouho
      const a = Math.random() * TAU, v = (40 + Math.random() * 170) * s, o = Math.random() * 13 * s;
      fx.fire(x + Math.cos(a) * o, y + Math.sin(a) * o, Math.cos(a) * v, Math.sin(a) * v - 24, (8 + Math.random() * 15) * s, 0.35 + Math.random() * 0.55);
    }
    for (let i = 0; i < 9 * s; i++) { const a = Math.random() * TAU, v = 160 + Math.random() * 320; fx.spark(x, y, Math.cos(a) * v, Math.sin(a) * v - 60, 0.3 + Math.random() * 0.45); }
    for (let i = 0; i < 12 * s; i++) { const a = Math.random() * TAU, v = 20 + Math.random() * 70; fx.smoke(x, y, Math.cos(a) * v, Math.sin(a) * v - 30, (14 + Math.random() * 16) * s, 1.6 + Math.random() * 1.6, 1); }
    for (let i = 0; i < 10 * s; i++) { const a = Math.random() * TAU, v = 90 + Math.random() * 220; fx.debris(x, y, Math.cos(a) * v, Math.sin(a) * v - 90, 0.9 + Math.random() * 0.9); }
    if (s >= 1.1 && terrain(x) - y < 60 && !DF.riverAt(x)) { // u země se rozběhne prachová vlna na obě strany a vyletí hlína
      const gy = terrain(x), sand = DF.land === 'desert' && !theme.snow ? '206,170,118' : theme.snow ? '226,232,238' : '122,104,78';
      for (let i = 0; i < 12 * s; i++) { const side = i % 2 ? 1 : -1, v = (90 + Math.random() * 190) * s; addPart({ k: 'smoke', x: x + side * 8, y: gy - 4 - Math.random() * 8, vx: side * v, vy: -8 - Math.random() * 26, life: 0.9 + Math.random() * 0.7, max: 1.6, size: (7 + Math.random() * 8) * s, dark: 0, col: sand }); }
      for (let i = 0; i < 9 * s; i++) addPart({ k: 'debris', x, y: gy - 6, vx: (Math.random() - 0.5) * 190, vy: -170 - Math.random() * 230 * s, life: 1 + Math.random() * 0.7, max: 1.7, size: 1.6 + Math.random() * 2.6, rot: Math.random() * 6, col: theme.snow ? '#6b625a' : '#4a3a28' });
    }
    if (s >= 1.4) for (let i = 0; i < 3 + 2 * s; i++) { // hořící kusy táhnou za sebou kouř
      const a = -Math.PI * (0.12 + Math.random() * 0.76), v = 190 + Math.random() * 210; addPart({ k: 'debris', x, y: y - 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.3 + Math.random() * 0.8, max: 2.1, size: 2.4 + Math.random() * 2, rot: 0, col: '#ff9a3c', smoke: true, burn: true });
    }
    let near = 0; eachCam((c) => { near = Math.max(near, 1 - Math.hypot(dx(c.x, x), y - c.y) / 2600); });
    shake = Math.max(shake, Math.min(14, 5 * s) * near); // vzdálený výbuch otřese obrazem méně
    addLight(x, y, 170 + 130 * s, 0.35 + 0.15 * s);
  }

  // ohňostroj po dokončení kampaně po stranách výsledku: volá se každý snímek, dt = délka snímku
  let fireT = 0;
  R.fireworks = function (dt) {
    fireT -= dt;
    if (fireT > 0) return;
    fireT = 0.18 + Math.random() * 0.4;
    const x = wrapX(cam.x + (Math.random() < 0.5 ? -1 : 1) * (0.29 + Math.random() * 0.2) * VW / cam.zoom), y = cam.y + (Math.random() * 0.42 - 0.44) * VH / cam.zoom, hue = Math.floor(Math.random() * 360), n = 46;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + Math.random() * 0.1, v = 130 + 90 * hash(i * 3.1 + x), life = 0.9 + Math.random() * 0.7;
      addPart({ k: 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size: 3.6, col: `${(hue + (i % 3 ? 0 : 40)) % 360},95%,68%` });
    }
    addLight(x, y, 320, 0.3);
    DF.Audio.setPan(dx(cam.x, x) / 900); DF.Audio.flak(0.55); DF.Audio.setPan(0);
  };

  function vol(x, y) { let d = Infinity; eachCam((c) => { d = Math.min(d, Math.hypot(dx(c.x, x), y - c.y)); }); return clamp(1 - d / 2400, 0, 1); }

  // vibrace ovladače: online hráč má vždy první gamepad; klidný režim je vypíná spolu s otřesy obrazu
  const rumble = (viewSlots, slot, k, ms) => { if (!calm) DF.Input.rumble(viewSlots.length > 1 ? slot : 0, k, ms); };

  // má letoun kulomety pevně v přídi? (střelci bombardéru míří do všech stran)
  const fixedGuns = (g, id) => { const p = g.planeById && g.planeById(id); return !!p && PLANES[p.type].cls !== 'bomber'; };

  // silent = jen obraz (souboj botů na pozadí menu)
  const MUTE = new Proxy({}, { get: () => () => { /* ticho */ } });
  R.consumeEvents = function (g, viewSlots, silent) {
    const A = silent ? MUTE : DF.Audio;
    const evs = g.events; g.events = [];
    const mine = (e) => e.slot != null && e.slot >= 0 && viewSlots && viewSlots.includes(e.slot);
    // Poslední rána často splní i cíl mise: místo čtyř zvuků naráz zní jen pád a po chvilce znělka úspěchu.
    const fell = evs.some((e) => e.k === 'down'), won = evs.some((e) => e.k === 'goal' && e.ok);
    let cheered = false;
    const cheer = () => { if (cheered) return; cheered = true; if (fell) setTimeout(() => A.goal(true), 180); else A.goal(true); };
    for (const e of evs) {
      if (silent && ['score', 'life', 'wave', 'respawn'].includes(e.k)) continue;
      const v = vol(e.x, e.y);
      A.setPan(mine(e) && e.k !== 'score' ? 0 : nearCam(e.x) / 900);
      switch (e.k) {
        case 'missile': fx.flash(e.x, e.y, 14); if (v > 0.02) A.missile(mine(e) ? 1 : v); break;
        case 'flare': if (v > 0.02) A.flare(mine(e) ? 1 : v); break;
        case 'flip': if (mine(e)) A.flip(); break;
        case 'pickup': fx.ring(e.x, e.y, 50); if (mine(e)) { A.pickup(); popups.push({ x: e.x, y: e.y - 10, text: DF.t('pick.' + e.kind), t: 0, wing: true, slot: e.slot }); } break;
        case 'baseDown': if (terrain(e.x) - e.y < 60) addColumn(e.x, 1.35, 120); explosion(e.x, e.y - 20, 1.6); A.baseDown(Math.max(0.3, v)); break;
        case 'shot':
          if (e.id && fixedGuns(g, e.id)) muzzle.set(e.id, { t: MUZZLE_T, len: 20 + Math.random() * 12, fresh: true }); else { fx.flash(e.x, e.y, 9); if (Math.random() < 0.5) fx.spark(e.x, e.y, 0, 0, 0.1); }
          if (v > 0.55 && e.id && Math.random() < 0.6) casing(e, g); if (v > 0.02) A.shot(v, era, !!viewSlots && viewSlots.some((s) => g.slots[s] && g.slots[s].pid === e.id)); break;
        case 'flak': fx.smoke(e.x, e.y, 0, -20, 5, 0.6, 0.6); if (v > 0.02) A.flak(v); break;
        case 'burst': // černý obláček protiletadlového granátu
          fx.flash(e.x, e.y, 16); addLight(e.x, e.y, 90, 0.16);
          for (let i = 0; i < 6; i++) fx.smoke(e.x + (Math.random() - 0.5) * 14, e.y + (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 34, (Math.random() - 0.5) * 34, 6 + Math.random() * 6, 1.5 + Math.random(), 0.95);
          if (v > 0.35) A.flak(v * 0.45); break;
        case 'hit':
          hitFx(e, g); if (v > 0.05) A.hit(v); if (mine(e) && !(fell && won)) A.hitMark();
          if (viewSlots && e.on && viewSlots.some((s) => g.slots[s] && g.slots[s].pid === e.on)) sting(e.on, e.a + Math.PI);
          break;
        case 'ouch': if (mine(e)) { const q = clamp(e.pow || 0.3, 0, 1); A.hurt(); hurt[e.slot] = 1; shake = Math.max(shake, 3 + 4 * q); rumble(viewSlots, e.slot, q, 70 + 130 * q); } break;
        case 'score': // body se ukážou přímo u zničeného cíle
          if (!mine(e)) break;
          popups.push({ x: e.x, y: e.y - 26, text: e.pts ? '+' + e.pts + (e.mult > 1 ? ' ×' + e.mult : '') : '+1', t: 0, big: e.pts >= 250 || e.mult >= 3, wing: !!e.wing, slot: e.slot });
          if (!e.wing && !won) A.score(e.mult || 0); break;
        case 'dust': if (DF.riverAt(e.x)) fx.smoke(e.x, e.y, 0, -90, 3, 0.4, -1); else fx.dust(e.x, e.y); break;
        case 'boom': {
          const s = e.s || 1;
          explosion(e.x, e.y, s); A.boom(s, v);
          if (s >= 1.1) groundScar(e.x, e.y, s);
          if ((s === 1.4 || s === 1.5 || s >= 2) && terrain(e.x) - e.y < 40) addColumn(e.x, s >= 2 ? 1.2 : 0.75, s >= 2 ? 70 : 32); // dopad letounu, zničený cíl
          break;
        }
        case 'bomb': A.bomb(mine(e) ? 1 : v); break;
        case 'wave': if (DF.Hud) DF.Hud.banner(e.wave ? DF.t('sv.next', { wave: e.wave, n: e.n }) : DF.t('msg.wave', { n: e.n }), '#ffb27a'); A.wave(); break;
        case 'aceIn': if (DF.Hud) DF.Hud.banner(DF.t('msg.aceIn', { name: DF.t('foe.' + e.ace) }), '#ff9a7a'); A.aceIn(); break;
        case 'aceDown': if (DF.Hud) DF.Hud.banner(DF.t(e.ours ? 'msg.aceDown' : 'msg.aceGone', { name: DF.t('foe.' + e.ace) }), e.ours ? '#ffd98a' : '#d8cfb4'); if (e.ours) cheer(); break;
        case 'combo': if (mine(e) && DF.Hud) DF.Hud.banner(DF.t('msg.combo', { n: e.n, pts: e.pts }), '#ffc65a', 'combo'); break;
        case 'waveClear': if (DF.Hud) DF.Hud.banner(DF.t('sv.clear', { wave: e.wave, pts: e.pts }), '#b8e08a'); A.goal(true); break;
        case 'train': A.goal(true); break;
        case 'wingDown': if (DF.Hud) DF.Hud.banner(DF.t('msg.wingDown'), '#f0a08a'); break;
        case 'wingIn': if (DF.Hud) DF.Hud.banner(DF.t('msg.wingIn'), '#9fd6a4'); break;
        case 'photo': fx.flash(e.x, e.y - 30, calm ? 60 : 150); addLight(e.x, e.y - 40, 260, 0.25); A.shutter(Math.max(0.3, v)); if (DF.Hud) DF.Hud.banner(e.left ? DF.t('msg.photo', { n: e.left }) : DF.t('msg.photoLast'), '#f5e6a8', 'photo'); break;
        case 'rescue': fx.ring(e.x, e.y - 60, 90); A.pickup(); if (DF.Hud) DF.Hud.banner(e.left ? DF.t('msg.rescue', { n: e.left }) : DF.t('msg.rescueLast'), '#b8e08a', 'photo'); break;
        case 'captured': if (!e.ok && DF.Hud) DF.Hud.banner(DF.t(e.left ? 'msg.captured' : 'msg.capturedLast', { n: e.left }), '#ff8a6a', 'photo'); break;
        case 'engine': if (DF.Hud) DF.Hud.banner(e.left ? DF.t('msg.engine', { n: e.left }) : DF.t('msg.engineLast'), e.left ? '#ffc65a' : '#b8e08a', 'engine'); if (!e.left) A.goal(true); break;
        case 'raid': if (DF.Hud) DF.Hud.banner(DF.t(e.ok ? 'fr.raidUs' : 'fr.raidFoe'), e.ok ? '#9fd6a4' : '#ffb27a', 'raid'); if (!e.ok) A.wave(); break;
        case 'depot': if (DF.Hud) DF.Hud.banner(DF.t((e.up ? !e.ok : e.ok) ? 'fr.depotFoe' + (e.up ? 'Up' : '') : 'fr.depotUs' + (e.up ? 'Up' : '')), e.ok ? '#b8e08a' : '#ff8a6a', 'depot'); if (!e.up) A.goal(!!e.ok); break;
        case 'line': if (DF.Hud) DF.Hud.banner(DF.t(e.ok ? 'fr.push' : 'fr.back', { p: e.p }), e.ok ? '#b8e08a' : '#ff8a6a', 'line'); break;
        case 'goal': if (DF.Hud) DF.Hud.banner(DF.t(`goal.${e.ok ? 'won' : 'lost'}.${e.goal}`, { target: DF.targetName('airship', era), era }), e.ok ? '#b8e08a' : '#ff8a6a'); if (e.ok) cheer(); else A.goal(false); break;
        case 'down': {
          A.down(v);
          for (const s of viewSlots || []) if (g.humanPlane && (g.humanPlane(s) || {}).id === e.id) rumble(viewSlots, s, 1, 420);
          // odlétající kusy potahu a křídel v barvách letounu
          const p = g.planes && g.planes.find((q) => q.id === e.id);
          const sp = p && DF.paintSpec(p.type, p.paint);
          if (sp) for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, sv = 60 + Math.random() * 140; addPart({ k: 'debris', x: e.x, y: e.y, vx: Math.cos(a) * sv + (p.vx || 0) * 0.4, vy: Math.sin(a) * sv - 60, life: 1.8 + Math.random(), max: 2.6, size: 4 + Math.random() * 5, rot: Math.random() * 6, col: i % 2 ? sp.wing : sp.body, smoke: i < 2 }); }
          fx.flash(e.x, e.y, 40);
          if (p) bailOut(p);
          break;
        }
        case 'respawn': fx.ring(e.x, e.y, 60); break;
        case 'ace': fx.ring(e.x, e.y, 46); if (mine(e) && A.ace) A.ace(e.ace); break;
        case 'life': fx.ring(e.x, e.y, 80); if (mine(e)) A.pickup(); break;
      }
    }
    A.setPan(0);
  };

  // Zásah do vlastního letounu: červený oblouk na straně, odkud střela přiletěla. Střelce neprozrazuje, jen směr rány.
  const STING_T = 0.45;
  function sting(id, a) {
    const q = stings.find((o) => o.id === id && Math.abs(DF.wrapAngle(o.a - a)) < 0.6);
    if (q) { q.a = a; q.t = 0; } else stings.push({ id, a, t: 0 });
  }
  function drawStings(g, viewSlots) {
    for (const q of stings) {
      const p = (viewSlots || []).some((s) => g.slots[s] && g.slots[s].pid === q.id) && g.planes.find((o) => o.id === q.id);
      if (!p || p.st !== 'fly') continue;
      const X = wsx(p.x), Y = sy(p.y), r = Math.max(30, PLANES[p.type].len * 0.62 * cam.zoom + 10) + 6 * q.t / STING_T, k = 1 - q.t / STING_T;
      ctx.lineCap = 'round';
      for (const [col, w] of [[`rgba(40,8,4,${(0.55 * k).toFixed(2)})`, 8], [`rgba(255,84,58,${(0.95 * k).toFixed(2)})`, 4.5]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(X, Y, r, q.a - 0.42, q.a + 0.42); ctx.stroke(); }
      ctx.lineCap = 'butt';
    }
  }

  // vyhozená nábojnice
  function casing(e, g) {
    const p = g.planes.find((q) => q.id === e.id);
    if (p) addPart({ k: 'debris', x: e.x, y: e.y + 4, vx: (p.vx || 0) * 0.55 + (Math.random() - 0.5) * 50, vy: (p.vy || 0) * 0.55 + 20 + Math.random() * 40, life: 0.9, max: 0.9, size: 1.3, rot: Math.random() * 6, col: '#d9b45a' });
  }

  // ------------------------------------------------------------ piloti na padácích (jen na pohled)
  let chutes = []; // { x, y, vx, vy, t, open: kdy se padák otevře, land: čas od dopadu, side, s: fáze houpání }
  function bailOut(p) {
    const bomber = PLANES[p.type].cls === 'bomber', room = terrain(p.x) - p.y;
    for (let i = 0, n = bomber ? 3 : 1; i < n; i++) {
      if (room < 200 || Math.random() < 0.2 || chutes.length > 11) continue;
      chutes.push({ x: p.x, y: p.y - 10, vx: (p.vx || 0) * 0.45 + (Math.random() - 0.5) * 60, vy: -90 - Math.random() * 60, t: -i * 0.35, open: 0.7 + Math.random() * 0.5, land: 0, side: p.side, s: Math.random() * 6 });
    }
  }
  function updateChutes(dt) {
    for (const c of chutes) {
      c.t += dt;
      if (c.t < 0) continue;
      if (c.land) { c.land += dt; continue; }
      const k = c.t > c.open ? 1 - Math.pow(0.04, dt) : 0;
      c.vx += (8 - c.vx) * (k || dt * 0.3); c.vy = k ? c.vy + (42 - c.vy) * k : c.vy + 300 * dt;
      c.x = wrapX(c.x + c.vx * dt); c.y += c.vy * dt;
      if (c.y > terrain(c.x) - 7) { c.y = terrain(c.x) - 7; c.land = 0.01; if (DF.riverAt(c.x)) groundScar(c.x, c.y, 0.3); }
    }
    if (chutes.length) chutes = chutes.filter((c) => c.land < 5);
  }
  function drawChutes() {
    const z = cam.zoom;
    for (const c of chutes) {
      if (c.t < 0) continue;
      const X = wsx(c.x), Y = sy(c.y);
      if (X < -60 || X > VW + 60 || Y < -60 || Y > VH + 60) continue;
      const o = c.land ? Math.max(0, 1 - c.land * 1.6) : clamp((c.t - c.open) / 0.35, 0, 1), sw = c.land ? 0 : Math.sin(time * 1.5 + c.s) * 0.22 * o;
      ctx.save(); ctx.globalAlpha = c.land ? clamp((5 - c.land) / 1.5, 0, 1) : 1; ctx.translate(X, Y); ctx.scale(z, z); ctx.rotate(sw);
      if (o > 0) { // vrchlík se smotky a šňůrami
        const w = 21 * (0.35 + 0.65 * o), top = -44 * (0.5 + 0.5 * o);
        ctx.strokeStyle = 'rgba(60,55,45,0.6)'; ctx.lineWidth = 0.6; ctx.beginPath(); for (const q of [-1, -0.4, 0.4, 1]) { ctx.moveTo(0, -5); ctx.lineTo(q * w, top + 13 * o); } ctx.stroke();
        ctx.fillStyle = c.side === 0 ? '#ece6d2' : '#d8d3c2'; ctx.beginPath(); ctx.moveTo(-w, top + 13 * o); ctx.bezierCurveTo(-w, top - 9 * o, w, top - 9 * o, w, top + 13 * o); for (let i = 2; i >= -1; i--) ctx.quadraticCurveTo((i - 0.5) * w * 0.5, top + 8 * o, (i - 1) * w * 0.5, top + 13 * o); ctx.fill();
        ctx.strokeStyle = 'rgba(110,100,80,0.45)'; ctx.beginPath(); for (const q of [-0.5, 0, 0.5]) { ctx.moveTo(q * w, top + 13 * o); ctx.quadraticCurveTo(q * w * 0.7, top, 0, top - 3.6 * o); } ctx.stroke();
      }
      ctx.fillStyle = '#3a3226'; ctx.fillRect(-1.8, -5, 3.6, 6); ctx.fillRect(-1.8, 1, 1.4, 5); ctx.fillRect(0.5, 1, 1.4, 5); // pilot
      ctx.fillStyle = '#6b4a30'; ctx.beginPath(); ctx.arc(0, -7, 2.1, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // jak moc je stádo na místě x vyplašené nízko letícím strojem (0–1)
  const herds = new Map();
  const herdRun = (x) => herds.get(wk(x)) || 0;
  function updateHerds(g, dt) {
    for (const o of objects) {
      if (o.t !== 'herd') continue;
      const k = wk(o.x), cx = o.x + 85, near = g.planes.some((p) => p.st === 'fly' && Math.abs(dx(p.x, cx)) < 230 && terrain(cx) - p.y < 260), v = clamp((herds.get(k) || 0) + dt * (near ? 2 : -0.22), 0, 1);
      if (v || herds.has(k)) herds.set(k, v);
    }
  }

  // hejna ptáků nízko nad krajinou; před letounem se rozletí vzhůru
  const FLOCKS = 7, scare = new Array(FLOCKS).fill(0); // jak moc je které hejno vyplašené (0–1)
  const flockX = (f) => wrapX(f * W / FLOCKS + hash(f + DF.terrainSeed) * 900 + (f % 2 ? 1 : -1) * time * (22 + f * 3));
  const flockY = (f, x) => terrain(x) - 170 - hash(f * 3 + 1) * 190 + Math.sin(time * 0.3 + f) * 24;
  function updateBirds(g, dt) {
    for (let f = 0; f < FLOCKS; f++) {
      const x = flockX(f), y = flockY(f, x), near = g.planes.some((p) => p.st === 'fly' && Math.abs(dx(p.x, x)) < 260 && Math.abs(p.y - y) < 220);
      scare[f] = clamp(scare[f] + dt * (near ? 2.5 : -0.45), 0, 1);
    }
  }
  function drawBirds() {
    if (theme.night || theme.dark || theme.snowfall) return;
    const z = cam.zoom;
    ctx.strokeStyle = 'rgba(28,28,34,0.7)'; ctx.lineWidth = Math.max(1, 1.3 * z); ctx.lineCap = 'round';
    ctx.beginPath();
    for (let f = 0; f < FLOCKS; f++) {
      const dir = f % 2 ? 1 : -1, x = flockX(f), X0 = wsx(x), base = flockY(f, x), sc = scare[f] * scare[f] * (3 - 2 * scare[f]);
      if (X0 < -160 * z || X0 > VW + 160 * z) continue;
      for (let i = 0; i < 9; i++) {
        const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1;
        const bx = X0 + (-dir * row * 15 + sc * (hash(i + f) - 0.5) * 150) * z, by = sy(base + sd * row * 7 - sc * (30 + hash(i * 3) * 80)), fl = Math.sin(time * 9 + i * 1.3) * (3.2 + sc) * z, w = 4.6 * z;
        ctx.moveTo(bx - w, by - fl); ctx.quadraticCurveTo(bx - w * 0.4, by - fl * 0.2 - 1.2 * z, bx, by); ctx.quadraticCurveTo(bx + w * 0.4, by - fl * 0.2 - 1.2 * z, bx + w, by - fl);
      }
    }
    ctx.stroke(); ctx.lineCap = 'butt';
  }

  // zásah: jiskry odlétají proti směru střely, k tomu obláček kouře a u letadla odštěpek v jeho barvě
  function hitFx(e, g) {
    const back = (e.a || 0) + Math.PI;
    for (let i = 0; i < 6; i++) { const a = back + (Math.random() - 0.5) * 1.6, v = 90 + Math.random() * 260; fx.spark(e.x, e.y, Math.cos(a) * v, Math.sin(a) * v, 0.18 + Math.random() * 0.2); }
    fx.flash(e.x, e.y, 13);
    fx.smoke(e.x, e.y, Math.cos(back) * 30, Math.sin(back) * 30 - 12, 4 + Math.random() * 2, 0.55, 0.3);
    const p = e.on && g.planes && g.planes.find((q) => q.id === e.on);
    if (p && PLANES[p.type] && Math.random() < 0.5) {
      const a = back + (Math.random() - 0.5) * 2;
      addPart({ k: 'debris', x: e.x, y: e.y, vx: Math.cos(a) * 80 + (p.vx || 0) * 0.5, vy: Math.sin(a) * 80 + (p.vy || 0) * 0.5 - 40, life: 0.8, max: 0.8, size: 1.6 + Math.random() * 1.8, rot: Math.random() * 6, col: DF.paintSpec(p.type, p.paint).body });
    }
  }

  // stopy z křídel: v ostré rychlé zatáčce, u druhé a třetí éry i kondenzace ve výšce
  const TRAIL_LIFE = 0.8, CONTRAIL_LIFE = 3.2;
  function updateTrails(g, dt) {
    for (const p of g.planes) {
      if (p.st !== 'fly') continue;
      let tr = trails.get(p.id);
      if (!tr) { tr = { pts: [], a: p.a }; trails.set(p.id, tr); }
      const turn = dt > 0 ? Math.abs(wrapAngle(p.a - tr.a)) / dt : 0;
      tr.a = p.a;
      const pull = clamp((p.v * turn - 420) / 480, 0, 1) * (era === 1 ? 0.45 : 1);
      const high = era >= 2 ? clamp((-p.y - 1650) / 300, 0, 1) * 0.5 : 0;
      const s = Math.max(pull, high);
      const last = tr.pts[tr.pts.length - 1];
      if ((s > 0.03 || (last && last.s > 0)) && (!last || Math.hypot(dx(last.x, p.x), p.y - last.y) > 9)) {
        const max = high > pull ? CONTRAIL_LIFE : TRAIL_LIFE;
        tr.pts.push({ x: p.x - Math.cos(p.a) * 6, y: p.y - Math.sin(p.a) * 6, s: s > 0.03 ? s : 0, life: max, max });
      }
    }
    for (const [id, tr] of trails) {
      for (const q of tr.pts) q.life -= dt;
      while (tr.pts.length && tr.pts[0].life <= 0) tr.pts.shift();
      if (!tr.pts.length && !g.planes.some((p) => p.id === id && p.st === 'fly')) trails.delete(id);
    }
  }
  function drawTrails() {
    const c = theme.night ? '170,190,225' : '255,255,255';
    ctx.lineCap = 'butt'; // kulaté konce by se v průhledné stopě sčítaly do teček
    for (const tr of trails.values()) {
      for (let i = 1; i < tr.pts.length; i++) {
        const a = tr.pts[i - 1], b = tr.pts[i];
        if (!a.s || !b.s) continue;
        const X1 = wsx(a.x), X2 = wsx(b.x);
        if ((X1 < -20 && X2 < -20) || (X1 > VW + 20 && X2 > VW + 20) || Math.abs(X1 - X2) > 300) continue;
        const k = clamp(b.life / b.max, 0, 1);
        ctx.strokeStyle = `rgba(${c},${(b.s * k * 0.62).toFixed(3)})`;
        ctx.lineWidth = (1.4 + (1 - k) * (b.max > 2 ? 9 : 4)) * cam.zoom;
        ctx.beginPath(); ctx.moveTo(X1, sy(a.y)); ctx.lineTo(X2, sy(b.y)); ctx.stroke();
      }
    }
  }

  // částečky ve vzduchu: pevně ve světě, při letu se protáhnou proti pohybu – i v prázdném nebi je vidět rychlost
  function drawAirStreaks() {
    // přesun kamery k novému letounu přes půl světa nesmí proudnice roztáhnout přes celý obraz
    const vx = clamp(cam.vx, -900, 900), vy = clamp(cam.vy, -900, 900), sp = Math.hypot(vx, vy);
    if (sp < 40) return;
    const C = 170, z = cam.zoom, k = clamp(sp / 520, 0, 1);
    for (let l = 0; l < 2; l++) {
      const q = l ? 1.5 : 1.05; // bližší vrstva ubíhá rychleji
      const U = cam.ux * q, V = cam.y * q, hw = VW / 2 / z + 40, hh = VH / 2 / z + 40;
      const len = (0.024 + 0.022 * k) * q * z, lx = vx * len, ly = vy * len;
      ctx.strokeStyle = `rgba(${theme.night ? '165,185,220' : '255,255,255'},${((l ? 0.28 : 0.19) * k * (theme.night ? 0.8 : 1)).toFixed(3)})`;
      ctx.lineWidth = l ? 1.6 : 1.1;
      ctx.beginPath();
      for (let i = Math.floor((U - hw) / C); i <= (U + hw) / C; i++) {
        for (let j = Math.floor((V - hh) / C); j <= (V + hh) / C; j++) {
          const h = hash(i * 13.7 + j * 71.3 + l * 9);
          if (h > 0.42) continue;
          const X = ((i + hash(i * 3.1 + j * 17.9)) * C - U) * z + VW / 2, Y = ((j + h * 2.3) * C - V) * z + VH / 2;
          if (Y > sy(terrain(cam.x + (X - VW / 2) / z)) - 12) continue;
          ctx.moveTo(X, Y); ctx.lineTo(X + lx, Y + ly);
        }
      }
      ctx.stroke();
    }
  }

  // mraky, ve kterých se dá schovat: pevně ve světě a před letadly; nad vlastním letounem zprůhlední
  function drawCoverClouds(g, viewSlots) {
    const fade = 1 - Math.pow(0.88, fxDt * 60);
    for (const c of g.clouds || []) {
      const X = wsx(c.x), Y = sy(c.y), z = cam.zoom, w = c.rx * 2.8 * z, h = c.ry * 3.3 * z;
      let inside = false;
      if (viewSlots && g.humanPlane) for (const s of viewSlots) {
        const p = g.humanPlane(s);
        if (p && p.st === 'fly') { const ex = dx(c.x, p.x) / c.rx, ey = (p.y - c.y) / c.ry; if (ex * ex + ey * ey < 1.25) inside = true; }
      }
      const al = c.a || (c.a = [1, 1]); // průhlednost v každém pohledu zvlášť
      al[view] += ((inside ? 0.5 : 1) - al[view]) * fade;
      if (X + w < 0 || X - w > VW || Y + h < 0 || Y - h > VH) continue;
      ctx.globalAlpha = al[view] * 0.97;
      ctx.drawImage(sky.cover[c.spr], X - w / 2, Y - h * 0.55, w, h);
    }
    ctx.globalAlpha = 1;
  }

  // řídké cáry mraků těsně před kamerou; průsvitné, aby nezakryly boj
  // Velké jsou řídké, drobné a slabší častější: hlavně díky nim je ve vodorovném letu vidět rychlost.
  function drawWisps() { wispLayer(1.7, 2100, 760, 760, 700, 1); wispLayer(1.4, 1150, 430, 260, 260, 0.6); }
  function wispLayer(q, LX, LY, w0, w1, alpha) {
    const z = cam.zoom;
    const U = cam.ux * q, V = cam.y * q, hw = VW / 2 / z + 700, hh = VH / 2 / z + 260;
    for (let i = Math.floor((U - hw) / LX); i <= (U + hw) / LX; i++) {
      for (let j = Math.floor((V - hh) / LY); j <= (V + hh) / LY; j++) {
        if ((j + 1) * LY > -650) continue; // u země by jen překážely
        const h = hash(i * 5.3 + j * 23.1);
        if (h > 0.6) continue;
        const w = (w0 + h * w1) * z, hgt = w * 0.3;
        const X = ((i + hash(i + j * 7.7)) * LX - U) * z + VW / 2, Y = ((j + h) * LY - V) * z + VH / 2;
        if (X > VW + w / 2 || X < -w / 2 || Y > VH + hgt || Y < -hgt) continue;
        ctx.globalAlpha = alpha * (theme.night ? 0.07 : theme.dark ? 0.2 : 0.17);
        ctx.drawImage(sky.deco[Math.floor(h * 6) % 4], X - w / 2, Y - hgt / 2, w, hgt);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawPopups(viewSlots) {
    ctx.textAlign = 'center';
    for (const p of popups) {
      if (viewSlots && !viewSlots.includes(p.slot)) continue; // body druhého hráče patří do jeho poloviny
      const X = wsx(p.x), Y = sy(p.y) - 46 * (1 - Math.pow(1 - Math.min(1, p.t / 1.1), 3));
      const pop = p.t < 0.14 ? 0.6 + p.t / 0.14 * 0.55 : Math.max(1, 1.15 - (p.t - 0.14) * 1.2);
      ctx.globalAlpha = clamp((1.7 - p.t) / 0.5, 0, 1);
      ctx.font = `${Math.round((p.big ? 27 : 21) * pop)}px Rye,"Special Elite",Georgia,serif`;
      const x = clamp(X, 60, VW - 60), y = clamp(Y, views > 1 ? 60 : 190, VH - 40);
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(25,15,5,0.8)'; ctx.strokeText(p.text, x, y);
      ctx.fillStyle = p.wing ? '#a9dcae' : p.big ? '#ffc65a' : '#f8e6ae'; ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  // svist střel těsně kolem vlastního letounu (počítá se z obrazu, funguje i pro online hosta)
  let whizzT = 0; // online klient: střely ze snapshotu jsou pokaždé nové objekty, proto aspoň časový odstup
  function whizz(g, viewSlots) {
    if (!g.humanPlane || !viewSlots || time < whizzT) return;
    for (const s of viewSlots) {
      const p = g.humanPlane(s);
      if (!p || p.st !== 'fly') continue;
      for (const b of g.bullets) {
        if (b.side === p.side || b.wz) continue;
        const ex = dx(p.x, b.x), ey = b.y - p.y;
        if (Math.abs(ex) < 85 && Math.abs(ey) < 85) { b.wz = true; if (g.cfg.remote) whizzT = time + 0.3; DF.Audio.whizz(clamp(ex / 60, -0.8, 0.8)); }
      }
    }
  }
  R.whizz = whizz;

  let fxDt = 1 / 60; // délka posledního snímku
  R.updateFx = function (g, dt) {
    time += dt; fxDt = dt;
    updateTrails(g, dt);
    updateChutes(dt); updateBirds(g, dt); updateHerds(g, dt);
    updateBeams(g, dt);
    for (const l of lights) l.life -= dt;
    if (lights.length) lights = lights.filter((l) => l.life > 0);
    for (const c of columns) c.t += dt;
    if (columns.length) columns = columns.filter((c) => c.t < c.life);
    for (const p of popups) p.t += dt;
    if (popups.length) popups = popups.filter((p) => p.t < 1.7);
    for (let i = 0; i < 2; i++) hurt[i] = Math.max(0, hurt[i] - dt * 2.4);
    for (const q of stings) q.t += dt; stings = stings.filter((q) => q.t < STING_T);
    for (const p of g.planes) {
      if (p.st === 'gone') continue;
      const sp = PLANES[p.type];
      const frac = p.hp / p.maxhp;
      const tail = { x: p.x - Math.cos(p.a) * sp.len * 0.35, y: p.y - Math.sin(p.a) * sp.len * 0.35 };
      if (p.st === 'wreck') {
        if (Math.random() < dt * 60) fx.fire(tail.x, tail.y, -p.vx * 0.1, -20, 9 + Math.random() * 8, 0.45);
        if (Math.random() < dt * 80) fx.smoke(tail.x, tail.y, -p.vx * 0.1, -30, 9 + Math.random() * 8, 1.7, 1);
      } else {
        if (frac < 0.55 && Math.random() < dt * (frac < 0.3 ? 55 : 30)) fx.smoke(tail.x, tail.y, -p.vx * 0.1, -10, 5 + Math.random() * 4, 1.1, frac < 0.3 ? 1 : 0.5);
        if (frac < 0.3 && Math.random() < dt * 40) fx.fire(tail.x, tail.y, -p.vx * 0.12, -15, 5 + Math.random() * 3, 0.3);
      }
    }
    for (const t of g.turrets) { if (t.hp < 3 && Math.random() < dt * 10) fx.smoke(t.x, t.y - 10, 0, -30, 6, 1.2, 1); }
    for (const t of g.targets || []) {
      if (t.kind === 'photo' || t.gone || !inSight(t.x, 200)) continue;
      if (t.kind === 'airman') { // dýmovnice, podle které ho je zdálky vidět
        if (!t.dead && Math.random() < dt * 16) addPart({ k: 'smoke', x: t.x + 14, y: t.y - 4, vx: 10, vy: -46 - Math.random() * 20, life: 3.4, max: 3.4, size: 4, dark: 0, col: '92,190,96' });
        continue;
      }
      if (g.isVehicle(t) && !t.dead && t.speed && Math.random() < dt * 12) addPart({ k: 'dust', x: t.x - t.dir * 20, y: t.y - 2, vx: -t.dir * 14, vy: -12 - Math.random() * 16, life: 0.9, max: 0.9, size: 5 + Math.random() * 4 }); // prach za koly
      if (t.kind === 'giant') for (const [x, y] of deadEngines(g, t)) { // hořící motory táhnou kouř za sebou
        if (Math.random() < dt * 34) fx.fire(x, y, -t.vx * 0.4, -14, 8 + Math.random() * 6, 0.4);
        if (Math.random() < dt * 26) fx.smoke(x, y - 4, -t.vx * 0.5, -22, 8 + Math.random() * 6, 1.8, 1);
      }
      const frac = t.hp / t.maxhp;
      const spread = (t.w || 60) * 0.4;
      if (t.dead && !t.dir) { // hořící padající vrak
        if (Math.random() < dt * 50) fx.fire(t.x + (Math.random() - 0.5) * spread, t.y + (Math.random() - 0.5) * 20, 0, -40, 12 + Math.random() * 14, 0.6);
        if (Math.random() < dt * 40) fx.smoke(t.x + (Math.random() - 0.5) * spread, t.y, 0, -40, 14 + Math.random() * 10, 2.2, 1);
      } else if (t.dead) {
        const fy = Math.min(t.y, terrain(t.x)), few = g.isVehicle(t) ? 0.4 : 1; // loď se potápí, oheň zůstává nad hladinou
        if (Math.random() < dt * 12 * few) fx.smoke(t.x + (Math.random() - 0.5) * spread * 2, fy - 20, 6, -30, 12, 2.6, 1);
        if (Math.random() < dt * 6 * few) fx.fire(t.x + (Math.random() - 0.5) * spread * 2, fy - 12, 0, -25, 9, 0.5);
      } else if (frac < 0.6 && Math.random() < dt * (frac < 0.3 ? 16 : 6)) fx.smoke(t.x + (Math.random() - 0.5) * spread, t.y - (t.dir ? 25 : 0), 4, -26, 9, 2, 0.8);
      if (t.kind === 'ship' && !t.dead && era !== 3 && Math.random() < dt * 12) fx.smoke(t.x + t.dir * (era === 1 ? -8 : 2), t.y - t.h, -t.dir * 26, -22, 6, 2.2, 0.55); // kouř z komínů
      if (t.kind === 'train' && !t.dead && era !== 3 && Math.random() < dt * 9) { // pára z lokomotivy
        const lx = t.x + t.dir * (t.w / 2 - 30);
        fx.smoke(lx, terrain(lx) - 44, -t.dir * 20, -40, 7, 1.6, -0.6);
      }
    }
    for (const [id, m] of muzzle) if (m.fresh) m.fresh = false; else if ((m.t -= dt) <= 0) muzzle.delete(id); // aspoň jeden snímek musí být vidět i při pomalém kreslení
    // stopa: vlákno světlého kouře za raketou, stejně husté při každé obnovovací frekvenci
    trailAcc += dt * 70;
    const n = Math.floor(trailAcc); trailAcc -= n;
    if (g.cfg && g.cfg.front && g.line && !g.over && inSight(g.line.x, 300) && Math.random() < dt * 0.9) { // dopady granátů v zemi nikoho
      const x = wrapX(g.line.x + (Math.random() - 0.5) * 230), y = terrain(x); explosion(x, y, 0.5); groundScar(x, y, 0.4); DF.Audio.setPan(nearCam(x) / 900); DF.Audio.flak(0.5 * vol(x, y)); DF.Audio.setPan(0);
    }
    for (const m of g.missiles || []) {
      if (!inSight(m.x, 200)) continue;
      for (let i = 0; i < n; i++) {
        const back = (i / n) * m.v * dt;
        fx.smoke(m.x - Math.cos(m.a) * (8 + back), m.y - Math.sin(m.a) * (8 + back), (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 3 + Math.random() * 2, 1.6 + Math.random() * 0.6, -1);
      }
    }
    for (const f of g.flares || []) {
      if (Math.random() < dt * 40) fx.smoke(f.x, f.y, 0, -8, 3.5, 1.0, -0.8);
    }
    for (const b of g.bases || []) {
      if (!inSight(b.x, 0)) continue;
      const frac = b.hp / b.maxhp;
      if (b.dead) { if (Math.random() < dt * 14) fx.smoke(b.x + (Math.random() - 0.5) * b.w * 0.6, b.y - 10, 6, -30, 10 + Math.random() * 8, 2.6, 1); if (Math.random() < dt * 8) fx.fire(b.x + (Math.random() - 0.5) * b.w * 0.5, b.y - 6, 0, -25, 8, 0.5); }
      else if (frac < 0.6 && Math.random() < dt * (frac < 0.3 ? 14 : 6)) fx.smoke(b.x + (Math.random() - 0.5) * b.w * 0.6, b.y - b.h * 0.6, 4, -26, 8, 2, 0.8);
    }
    const sub = dt;
    for (const p of parts) {
      p.life -= sub;
      p.x = wrapX(p.x + p.vx * sub); p.y += p.vy * sub;
      if (p.k === 'debris') { p.vy += 380 * sub; p.rot += sub * 8; if (p.burn && Math.random() < sub * 30) fx.fire(p.x, p.y, p.vx * 0.2, p.vy * 0.2, 5, 0.28); if (p.smoke && Math.random() < sub * 75) fx.smoke(p.x - p.vx * sub * Math.random(), p.y - p.vy * sub * Math.random(), p.vx * 0.12, p.vy * 0.12, 4 + Math.random() * 3, 0.8, 0.9); }
      else if (p.k === 'smoke') { p.vx *= 1 - 0.7 * sub; p.vy -= 18 * sub; p.size += 11 * sub; }
      else if (p.k === 'fire') { p.vx *= 1 - 1.5 * sub; p.vy *= 1 - 1.5 * sub; p.size *= 1 - 0.7 * sub; }
      else if (p.k === 'dust') { p.vy += 60 * sub; }
      else if (p.k === 'star') { p.vx *= 1 - 1.6 * sub; p.vy += (70 - p.vy * 1.6) * sub; }
    }
    parts = parts.filter((p) => p.life > 0);
    shake *= Math.pow(0.02, dt);
    // blesky
    if (themeName === 'storm') {
      nextFlash -= dt;
      if (nextFlash <= 0) { flash = 1; nextFlash = 3.5 + Math.random() * 7; bolt = makeBolt(); DF.Audio.thunder(bolt.near); }
      flash = Math.max(0, flash - dt * 2.5);
      if (bolt && (bolt.t += dt) > 0.55) bolt = null;
    }
  };

  // blesk: lomená čára s odbočkami; near = jak je blízko (0–1), x = podíl šířky obrazu
  function makeBolt() {
    const near = Math.random(), paths = [];
    const grow = (x, y, end, w, bend) => {
      const pts = [[x, y]];
      while (y < end) {
        x += (Math.random() - 0.5) * 0.05 + bend; y += 0.03 + Math.random() * 0.04; pts.push([x, y]);
        if (w > 0.9 && Math.random() < 0.22) grow(x, y, Math.min(0.97, y + 0.12 + Math.random() * 0.2), w * 0.4, (Math.random() - 0.5) * 0.045);
      }
      paths.push({ pts, w });
    };
    grow(0, -0.05, 0.97, 1, (Math.random() - 0.5) * 0.012);
    return { t: 0, near, x: 0.08 + Math.random() * 0.84, paths };
  }
  function drawBolt() { // za kopci: od mraků k obzoru
    if (!bolt) return;
    // klidný režim: blesk se jen měkce rozsvítí a zhasne, bez zablikání
    const k = calm ? 0.6 * Math.sin(Math.PI * Math.min(1, bolt.t / 0.55)) : Math.max(0, 1 - bolt.t / 0.55) * (bolt.t > 0.09 && bolt.t < 0.15 ? 0.25 : 1), size = 0.6 + 0.4 * bolt.near;
    const Y1 = Math.min(VH * 1.05, layerY(0.86, 30)), Y0 = Y1 - VH * 1.05 * size, H = Y1 - Y0, X0 = bolt.x * VW;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [w, c] of [[26, 'rgba(120,150,255,0.10)'], [10, 'rgba(170,195,255,0.28)'], [3.2, 'rgba(245,248,255,0.95)']]) {
      ctx.strokeStyle = c; ctx.globalAlpha = k;
      for (const p of bolt.paths) { ctx.lineWidth = Math.max(0.7, w * p.w * size); ctx.beginPath(); p.pts.forEach(([x, y], i) => { if (i) ctx.lineTo(X0 + x * H, Y0 + y * H); else ctx.moveTo(X0 + x * H, Y0 + y * H); }); ctx.stroke(); }
    }
    ctx.restore();
  }

  function drawSmokeParts() {
    for (const p of parts) {
      if (p.k !== 'smoke' && p.k !== 'dust') continue;
      const dd = dx(cam.x, p.x);
      const X = sx(cam.x + dd), Y = sy(p.y), t = p.life / p.max;
      const r = p.size * cam.zoom;
      if (X < -r || X > VW + r || Y < -r || Y > VH + r) continue;
      const c = p.k === 'dust' ? 130 : Math.round(120 - p.dark * 95);
      ctx.globalAlpha = t * (p.k === 'dust' ? 0.55 : 0.5 + p.dark * 0.15);
      ctx.drawImage(p.col ? tintedPuff(0, p.col) : tintedPuff(c), X - r, Y - r, r * 2, r * 2);
      continue;
    }
    ctx.globalAlpha = 1;
  }

  function drawEmissive(g, viewPlanes) {
    // v místním souboji mají barvy hráčů stejný význam v obou polovinách obrazu, jako značky v HUD
    const own = (viewPlanes && g.slots[g.mode === 'versus' && !g.cfg.online ? 0 : viewPlanes[0]] || {}).side;
    if (lights.length || beams.length) { ctx.globalCompositeOperation = 'lighter'; drawBeams(); drawLights(); ctx.globalCompositeOperation = 'source-over'; }
    if (theme.light < 0.75) for (const o of objects) { // otáčivé světlo majáku
      if (o.t !== 'lighthouse' || !inSight(o.x, 560)) continue;
      const c = Math.cos(time * 0.9 + o.s * 6), X = wsx(o.x + 20), Y = sy(terrain(o.x + 20) - 104), L = 520 * c * cam.zoom, w = (10 + 34 * Math.abs(c)) * cam.zoom, gr = ctx.createLinearGradient(X, 0, X + L, 0);
      gr.addColorStop(0, 'rgba(255,238,180,0.5)'); gr.addColorStop(1, 'rgba(255,238,180,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(X, Y - 2); ctx.lineTo(X + L, Y - w); ctx.lineTo(X + L, Y + w * 0.7); ctx.lineTo(X, Y + 2); ctx.fill();
      const r = (20 + 26 * Math.max(0, 1 - Math.abs(c) * 3)) * cam.zoom; ctx.drawImage(glowWarm, X - r, Y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
    }
    if (theme.night) for (const b of g.bases || []) { // rozsvícená okna města
      if (b.kind !== 'block' || b.dead || !inSight(b.x, 120)) continue;
      ctx.save(); ctx.translate(wsx(b.x), sy(b.y)); ctx.scale(cam.zoom, cam.zoom); ctx.globalAlpha = 0.6; DF.drawBlock(ctx, { era, seed: b.id, hp: b.hp / b.maxhp, night: true, time, glow: true }); ctx.restore();
    }
    // střely (stopovky)
    ctx.lineCap = 'round';
    for (const b of g.bullets) {
      const dd = dx(cam.x, b.x);
      const X = sx(cam.x + dd), Y = sy(b.y);
      if (X < -60 || X > VW + 60 || Y < -60 || Y > VH + 60) continue;
      const len = 0.045 * Math.min(1, 750 / (Math.abs(b.vx) + Math.abs(b.vy) + 1));
      const x1 = X - b.vx * len * cam.zoom, y1 = Y - b.vy * len * cam.zoom;
      const grd = ctx.createLinearGradient(x1, y1, X, Y);
      if (b.flak) { grd.addColorStop(0, 'rgba(255,120,40,0)'); grd.addColorStop(1, 'rgba(255,170,70,1)'); ctx.lineWidth = Math.max(2.4, 3.2 * cam.zoom); }
      else if (b.hot) { grd.addColorStop(0, 'rgba(255,80,20,0)'); grd.addColorStop(1, 'rgba(255,190,90,1)'); ctx.lineWidth = Math.max(2.2, 3 * cam.zoom); }
      else if (own == null || b.side === own) { grd.addColorStop(0, 'rgba(255,230,120,0)'); grd.addColorStop(1, 'rgba(255,255,190,1)'); ctx.lineWidth = Math.max(1.6, 2.2 * cam.zoom); }
      else { grd.addColorStop(0, 'rgba(255,60,40,0)'); grd.addColorStop(0.65, 'rgba(255,84,56,0.95)'); grd.addColorStop(1, 'rgba(255,226,205,1)'); ctx.lineWidth = Math.max(1.8, 2.5 * cam.zoom); } // nepřátelské stopovky jsou červené
      ctx.strokeStyle = grd; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(X, Y); ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.globalCompositeOperation = 'lighter';
    for (const p of g.planes) { // plamen u ústí hlavně, míří po směru palby a letí s letounem
      const m = muzzle.get(p.id);
      if (!m || p.st !== 'fly') continue;
      const nose = PLANES[p.type].len * 0.46, X = wsx(p.x) + Math.cos(p.a) * nose * cam.zoom, Y = sy(p.y) + Math.sin(p.a) * nose * cam.zoom;
      if (X < -60 || X > VW + 60 || Y < -60 || Y > VH + 60) continue;
      const q = m.t / MUZZLE_T, L = m.len * (0.6 + 0.4 * q);
      ctx.save(); ctx.translate(X, Y); ctx.rotate(p.a); ctx.scale(cam.zoom, cam.zoom); ctx.globalAlpha = 0.35 + 0.65 * q;
      const fl = ctx.createLinearGradient(-2, 0, L, 0);
      fl.addColorStop(0, 'rgba(255,250,225,1)'); fl.addColorStop(0.35, 'rgba(255,205,110,0.9)'); fl.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = fl; ctx.beginPath(); ctx.moveTo(-2, 0); ctx.quadraticCurveTo(L * 0.3, -5.5, L, 0); ctx.quadraticCurveTo(L * 0.3, 5.5, -2, 0); ctx.fill();
      ctx.beginPath(); for (const s of [-1, 1]) { ctx.moveTo(0, 0); ctx.lineTo(L * 0.34, s * 8); ctx.lineTo(L * 0.2, s * 1.5); } ctx.fill(); // jazyky do stran
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const p of parts) {
      if (p.k !== 'fire' && p.k !== 'flash' && p.k !== 'spark' && p.k !== 'ring' && p.k !== 'star') continue;
      const dd = dx(cam.x, p.x);
      const X = sx(cam.x + dd), Y = sy(p.y), t = p.life / p.max, r = p.size * cam.zoom;
      if (X < -r - 80 || X > VW + r + 80 || Y < -r - 80 || Y > VH + r + 80) continue;
      if (p.k === 'ring') { ctx.strokeStyle = `rgba(255,200,120,${t * 0.5})`; ctx.lineWidth = 3 * cam.zoom; ctx.beginPath(); ctx.arc(X, Y, r * (1 - t), 0, TAU); ctx.stroke(); continue; }
      if (p.k === 'star') { ctx.strokeStyle = `hsla(${p.col},${Math.min(1, t * 1.6)})`; ctx.lineWidth = p.size * cam.zoom * (0.5 + t * 0.5); ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - p.vx * 0.12 * cam.zoom, Y - p.vy * 0.12 * cam.zoom); ctx.stroke(); continue; }
      if (p.k === 'spark') { ctx.fillStyle = `rgba(255,220,140,${t})`; ctx.fillRect(X, Y, 2, 2); continue; }
      const g2 = ctx.createRadialGradient(X, Y, 0, X, Y, Math.max(1, r));
      if (p.k === 'flash') { g2.addColorStop(0, `rgba(255,255,230,${t})`); g2.addColorStop(1, 'rgba(255,200,100,0)'); }
      else { g2.addColorStop(0, `rgba(255,${Math.round(110 + 105 * t)},${Math.round(20 + 70 * t * t)},${(0.12 + t * 0.5).toFixed(3)})`); g2.addColorStop(0.5, `rgba(240,${Math.round(70 + 60 * t)},10,${(t * 0.32).toFixed(3)})`); g2.addColorStop(1, 'rgba(200,40,0,0)'); }
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(X, Y, Math.max(1, r), 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const p of parts) {
      if (p.k !== 'debris') continue;
      const dd = dx(cam.x, p.x);
      const X = sx(cam.x + dd), Y = sy(p.y);
      const z = cam.zoom;
      ctx.save(); ctx.translate(X, Y); ctx.rotate(p.rot); ctx.scale(z, Math.cos(p.rot * 1.7) * z); ctx.fillStyle = p.col || '#2b2622'; ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size); ctx.restore();
    }
    // světlice
    ctx.globalCompositeOperation = 'lighter';
    for (const f of g.flares || []) {
      const X = wsx(f.x), Y = sy(f.y);
      if (X < -40 || X > VW + 40 || Y < -40 || Y > VH + 40) continue;
      const r = (10 + Math.random() * 4) * cam.zoom * Math.min(1, f.life);
      const g2 = ctx.createRadialGradient(X, Y, 0, X, Y, Math.max(1, r));
      g2.addColorStop(0, 'rgba(255,255,240,1)'); g2.addColorStop(0.3, 'rgba(255,220,140,0.8)'); g2.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(X, Y, Math.max(1, r), 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // rakety
    for (const m of g.missiles || []) {
      const X = wsx(m.x), Y = sy(m.y);
      if (X < -60 || X > VW + 60 || Y < -60 || Y > VH + 60) continue;
      ctx.save(); ctx.translate(X, Y); ctx.rotate(m.a); ctx.scale(cam.zoom, cam.zoom);
      ctx.globalCompositeOperation = 'lighter';
      const fl = 10 + Math.random() * 5;
      const g2 = ctx.createLinearGradient(-7, 0, -7 - fl, 0);
      g2.addColorStop(0, 'rgba(255,250,220,1)'); g2.addColorStop(0.4, 'rgba(255,170,60,0.8)'); g2.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(-7, -2); ctx.lineTo(-7 - fl, 0); ctx.lineTo(-7, 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#e9e9e3'; ctx.fillRect(-7, -1.3, 13, 2.6);
      ctx.fillStyle = '#555'; ctx.beginPath(); ctx.moveTo(6, -1.3); ctx.lineTo(9, 0); ctx.lineTo(6, 1.3); ctx.fill();
      ctx.fillStyle = '#8a8a84'; ctx.fillRect(-7, -3, 3, 6); ctx.fillRect(2, -2.2, 1.6, 4.4);
      ctx.restore();
    }
    // bomby
    for (const b of g.bombs) {
      const dd = dx(cam.x, b.x), X = sx(cam.x + dd), Y = sy(b.y);
      ctx.save(); ctx.translate(X, Y); ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.scale(cam.zoom, cam.zoom);
      ctx.fillStyle = '#2f3330'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#6a6e68'; ctx.fillRect(-9, -3, 3, 6); ctx.restore();
    }
  }

  // ------------------------------------------------------------ letadla se stínováním (světlo shora)
  function drawLitPlane(p, X, Y, scale) {
    const sp = PLANES[p.type];
    const dpr = R.dpr || 1;
    const k = scale * dpr;
    const S = Math.ceil(sp.len * 1.9 * k) + 12;
    if (pbuf.width < S || pbuf.height < S) { pbuf.width = pbuf.height = Math.max(S, 64); }
    pg.setTransform(1, 0, 0, 1, 0, 0);
    pg.globalCompositeOperation = 'source-over';
    pg.clearRect(0, 0, S, S);
    pg.setTransform(k, 0, 0, k, S / 2, S / 2);
    DF.drawPlane(pg, p, time);
    if (p.frac < 0.92) { pg.save(); pg.rotate(p.a); pg.scale(1, p.fs || 1); drawDamage(p, sp); pg.restore(); }
    pg.setTransform(1, 0, 0, 1, 0, 0);
    pg.globalCompositeOperation = 'source-atop';
    const r = sp.len * 0.42 * k;
    const gr = pg.createLinearGradient(0, S / 2 - r, 0, S / 2 + r);
    gr.addColorStop(0, 'rgba(255,248,225,0.42)');
    gr.addColorStop(0.42, 'rgba(255,255,255,0.04)');
    gr.addColorStop(0.58, 'rgba(0,0,0,0.04)');
    gr.addColorStop(1, 'rgba(8,14,32,0.5)');
    pg.fillStyle = gr; pg.fillRect(0, 0, S, S);
    // během převracení je vidět spodní (stinná) strana
    const roll = 1 - Math.min(1, Math.abs(p.fs || 1));
    if (roll > 0.05) { pg.fillStyle = `rgba(10,16,30,${roll * 0.35})`; pg.fillRect(0, 0, S, S); }
    // jemná textura potahu / plechu
    if (planeGrain) { pg.globalAlpha = 0.5; pg.globalCompositeOperation = 'source-atop'; pg.fillStyle = planeGrain; pg.fillRect(0, 0, S, S); pg.globalAlpha = 1; }
    if (p.beam) { pg.fillStyle = 'rgba(225,235,255,0.38)'; pg.fillRect(0, 0, S, S); } // v kuželu světlometu
    if (p.glow) { // záře blízkého výbuchu z jeho strany
      const c = Math.cos(p.glow.a) * r * 1.3, s = Math.sin(p.glow.a) * r * 1.3;
      const gl = pg.createLinearGradient(S / 2 + c, S / 2 + s, S / 2 - c, S / 2 - s);
      gl.addColorStop(0, `rgba(255,176,88,${Math.min(0.85, p.glow.k)})`); gl.addColorStop(0.7, 'rgba(255,140,60,0)');
      pg.fillStyle = gl; pg.fillRect(0, 0, S, S);
    }
    if (p.hitT > 0) { pg.fillStyle = `rgba(255,236,200,${Math.min(0.55, p.hitT * 2.4)})`; pg.fillRect(0, 0, S, S); } // zásah: letoun krátce zesvětlá
    pg.globalCompositeOperation = 'source-over';
    ctx.save();
    if (p.rim) { ctx.shadowColor = p.rim; ctx.shadowBlur = 4 * scale * dpr; } // za špatné viditelnosti světlý obrys místo stínu
    else { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 3 * scale; ctx.shadowOffsetY = 2 * scale; }
    ctx.drawImage(pbuf, 0, 0, S, S, X - S / 2 / dpr, Y - S / 2 / dpr, S / dpr, S / dpr);
    ctx.restore();
  }
  // Poškození podle zbývající výdrže: průstřely v trupu, od poloviny utržené kusy ocasu a křídel, nakonec ožehnutý motor.
  // Místa jsou dána id letounu, takže se mezi snímky nemění. Souřadnice: nos +x, jednotka = délka letounu.
  const TORN = {
    biplane: [[-0.53, -0.2, 0.11], [0.24, -0.24, 0.07], [-0.09, 0.1, 0.07]], triplane: [[-0.53, -0.2, 0.11], [0.24, -0.27, 0.07], [-0.09, 0.1, 0.07]],
    mono: [[-0.51, -0.21, 0.13], [-0.13, 0.08, 0.06], [-0.33, 0.05, 0.05]], jet: [[-0.45, -0.25, 0.1], [-0.36, 0.07, 0.06], [-0.1, 0.09, 0.05]],
    bomber1: [[-0.47, -0.15, 0.06], [0.1, -0.17, 0.05], [-0.2, 0.09, 0.05]], bomber2: [[-0.47, -0.14, 0.06], [-0.1, 0.08, 0.05], [-0.3, -0.05, 0.03]], jetbomber: [[-0.45, -0.17, 0.06], [-0.2, 0.08, 0.05], [0.05, 0.07, 0.04]],
  };
  function drawDamage(p, sp) {
    const len = sp.len, lost = 1 - p.frac, h = (i) => hash(p.id * 3.7 + i * 11.3);
    pg.globalCompositeOperation = 'destination-out'; pg.fillStyle = '#000';
    (TORN[sp.art] || TORN.mono).forEach(([x, y, rad], i) => {
      if (lost < 0.45 + i * 0.18) return;
      pg.beginPath(); // zubatý obrys
      for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, q = rad * len * (k % 2 ? 0.6 : 1.1) * (0.8 + 0.4 * h(k + i * 9)); pg.lineTo(x * len + Math.cos(a) * q, y * len + Math.sin(a) * q); }
      pg.fill();
    });
    pg.globalCompositeOperation = 'source-atop';
    for (let i = 0, n = Math.min(10, Math.floor(lost * 11)); i < n; i++) {
      const x = (h(i) * 0.72 - 0.4) * len, y = (h(i + 40) * 0.13 - 0.085) * len, q = (0.8 + h(i + 70) * 1.1) * (len > 100 ? 1.5 : 1);
      pg.fillStyle = 'rgba(235,225,205,0.55)'; pg.beginPath(); pg.arc(x - 0.4, y - 0.4, q + 0.5, 0, TAU); pg.fill();
      pg.fillStyle = 'rgba(18,14,12,0.92)'; pg.beginPath(); pg.arc(x, y, q, 0, TAU); pg.fill();
    }
    if (lost > 0.55) {
      const k = Math.min(1, (lost - 0.55) / 0.35), g2 = pg.createRadialGradient(len * 0.24, 0, 1, len * 0.24, 0, len * 0.34);
      g2.addColorStop(0, `rgba(12,9,8,${0.75 * k})`); g2.addColorStop(1, 'rgba(12,9,8,0)');
      pg.fillStyle = g2; pg.fillRect(-len, -len, len * 2, len * 2);
    }
    pg.globalCompositeOperation = 'source-over';
  }

  let planeGrain = null;
  function makePlaneGrain() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const im = g.createImageData(64, 64);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() < 0.5 ? 0 : 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 10; }
    g.putImageData(im, 0, 0);
    // žebra potahu (svislé linky)
    g.fillStyle = 'rgba(0,0,0,0.07)'; for (let x = 0; x < 64; x += 8) g.fillRect(x, 0, 1, 64);
    planeGrain = pg.createPattern(c, 'repeat');
  }

  // ------------------------------------------------------------ cíle misí: balón, vzducholoď / AWACS, vlak, loď
  // loď éry: příď vpravo (+x), čára ponoru y = 0; guns = její zbylá děla (hlavně míří tam, kam děla)
  function drawShip(t, guns) {
    const dead = t.dead, col = (c) => (dead ? '#2b2a29' : c), wn = dead ? '#111' : theme.light < 0.7 ? '#ffd88a' : '#26323a';
    const poly = (c, ...p) => { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
    const line = (c, w, ...p) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i < p.length; i += 4) { ctx.moveTo(p[i], p[i + 1]); ctx.lineTo(p[i + 2], p[i + 3]); } ctx.stroke(); };
    const hull = (c0, c1) => { const gr = ctx.createLinearGradient(0, -20, 0, 6); gr.addColorStop(0, col(c0)); gr.addColorStop(1, col(c1)); return gr; };
    ctx.save(); ctx.scale(t.dir, 1);
    if (era === 1) { // pancéřový křižník: kolmá příď s klounem, tři komíny
      line(col('#4a4038'), 1.6, 52, -16, 52, -74, -64, -16, -64, -66); line('rgba(30,28,26,0.55)', 0.7, 52, -72, 112, -18, 52, -72, -64, -64, -64, -64, -116, -16);
      poly(col('#a79b7e'), 34, -16, 34, -31, 64, -31, 64, -16); poly(col('#8d8268'), 30, -31, 30, -35, 68, -35, 68, -31);
      for (const x of [-34, -10, 14]) { poly(col('#b0a27f'), x - 5, -16, x - 4.4, -46, x + 5.4, -46, x + 6, -16); poly('#2a2622', x - 4.6, -46, x - 4.4, -52, x + 5.4, -52, x + 5.5, -46); }
      poly(hull('#6d777c', '#454e54'), -125, -15, -119, 8, 112, 8, 129, 3, 120, -18, 60, -16);
      poly(col('#6e2c22'), -121, 3, -119, 8, 112, 8, 129, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; for (let x = -92; x < 100; x += 27) ctx.fillRect(x, -9, 11, 4.5);
      ctx.fillStyle = wn; for (let x = 38; x < 62; x += 7) ctx.fillRect(x, -28, 4, 4);
    } else if (era === 2) { // torpédoborec: šikmá příď, dva skloněné komíny, maskovací nátěr
      line(col('#3b434a'), 1.5, 46, -14, 42, -80, -50, -12, -52, -52); line('rgba(20,24,28,0.5)', 0.7, 42, -78, 144, -21, 42, -78, -52, -50, -52, -50, -140, -13); line(col('#3b434a'), 2, 34, -66, 52, -66);
      poly(col('#8f9aa1'), 46, -14, 48, -30, 84, -30, 90, -14); poly(col('#7d8890'), 52, -30, 54, -42, 76, -42, 80, -30); poly(col('#9aa5ab'), -34, -12, -34, -22, 38, -22, 38, -13);
      for (const x of [16, -16]) { poly(col('#87929a'), x - 6, -21, x - 11, -47, x + 3, -47, x + 9, -21); poly('#23272a', x - 11, -47, x - 12, -52, x + 2, -52, x + 3, -47); }
      poly(hull('#8b979e', '#56626a'), -145, -12, -138, 8, 118, 8, 152, -22, 96, -16, 50, -13);
      if (!dead) { ctx.fillStyle = 'rgba(38,52,66,0.55)'; for (const p of [[-120, -12, -84, -12, -104, 5, -130, 5], [-40, -13, 4, -13, 30, 5, -14, 5], [72, -14, 104, -17, 92, 5, 62, 5]]) { ctx.beginPath(); for (let i = 0; i < 8; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.fill(); } }
      poly(col('#5e2620'), -140, 3, -138, 8, 118, 8, 124, 3);
      ctx.fillStyle = wn; for (let x = 56; x < 78; x += 6) ctx.fillRect(x, -39, 4, 4);
      ctx.fillStyle = 'rgba(245,245,240,0.85)'; ctx.font = 'bold 11px Georgia,serif'; ctx.textAlign = 'center'; ctx.save(); ctx.translate(112, -4); ctx.scale(t.dir, 1); if (!dead) ctx.fillText(String(41 + t.id % 48), 0, 0); ctx.restore();
    } else { // fregata: hranatá nástavba, integrovaný stožár, plocha pro vrtulník
      poly(col('#7f8b93'), 20, -16, 26, -40, 72, -40, 82, -16); poly(col('#99a5ac'), 32, -40, 40, -70, 54, -70, 62, -40); poly(col('#6f7b83'), -46, -14, -42, -34, -4, -34, 0, -14); poly('#22272b', -34, -34, -32, -40, -14, -40, -12, -34);
      line(col('#59646b'), 1.4, 47, -70, 47, -84); ctx.fillStyle = col('#e8edf0'); ctx.beginPath(); ctx.arc(47, -74, 5, 0, TAU); ctx.arc(-22, -44, 4, 0, TAU); ctx.fill();
      if (!dead) { ctx.save(); ctx.translate(47, -84); ctx.fillStyle = '#4a555c'; const w = 13 * Math.cos(time * 2.4); ctx.fillRect(-w, -2, w * 2, 3); ctx.restore(); }
      poly(hull('#8e9aa2', '#5d6971'), -140, -14, -134, 8, 112, 8, 146, -22, 70, -16);
      poly(col('#3a2524'), -136, 3, -134, 8, 112, 8, 119, 3);
      line('rgba(255,255,255,0.55)', 1.2, -132, -15, -76, -15); ctx.fillStyle = wn; ctx.fillRect(30, -35, 40, 3.6);
      ctx.fillStyle = 'rgba(245,248,250,0.85)'; ctx.font = 'bold 12px Georgia,serif'; ctx.textAlign = 'center'; ctx.save(); ctx.translate(106, -4); ctx.scale(t.dir, 1); if (!dead) ctx.fillText('F' + (211 + t.id % 60), 0, 0); ctx.restore();
    }
    ctx.restore();
    // děla
    for (const u of guns) {
      const gx = u.ox != null ? u.ox * t.dir : dx(t.x, u.x), gy = -16, a = u.ang < -3 || u.ang > 0 ? -1.2 : u.ang;
      ctx.save(); ctx.translate(gx, gy - 6); ctx.rotate(a); ctx.fillStyle = '#20262a';
      ctx.fillRect(0, -2.6, u.kind === 'mg' ? 18 : 24, 2); ctx.fillRect(0, 0.8, u.kind === 'mg' ? 18 : 24, 2);
      ctx.restore();
      ctx.fillStyle = era === 1 ? '#7c868b' : '#6c777e'; ctx.beginPath(); ctx.arc(gx, gy, 9.5, Math.PI, 0); ctx.lineTo(gx + 11, gy + 3); ctx.lineTo(gx - 11, gy + 3); ctx.fill();
    }
    if (!dead) { ctx.save(); ctx.translate(-t.dir * t.w * 0.47, -14); flag(0, 0, 0.62, t.side); ctx.restore(); }
  }

  // ------------------------------------------------------------ obří letoun
  // které motory běží; online klient zná jen polohy zbylých „děl“, proto se párují podle místa
  const giantEngines = (g, t) => {
    const dir = Math.sign(t.vx || 1), list = g.turrets.filter((u) => u.follow === t.id && u.kind === 'engine');
    return DF.GIANTS[era].engines.map(([x, y]) => !t.dead && list.some((u) => Math.hypot(dx(t.x, u.x) * dir - x, u.y - 8 - t.y - y) < 22));
  };
  // místa vyřazených motorů ve světě (hoří a kouří)
  const deadEngines = (g, t) => { const dir = Math.sign(t.vx || 1), on = giantEngines(g, t); return DF.GIANTS[era].engines.filter((q, i) => !on[i]).map(([x, y]) => [wrapX(t.x + x * dir), t.y + y]); };
  // kreslí se do vedlejšího plátna kvůli stínování, stejně jako letadla
  function drawGiant(g, t, X, Y, z) {
    const dpr = R.dpr || 1, k = z * dpr, dir = Math.sign(t.vx || 1), lost = 1 - t.hp / t.maxhp;
    const w = Math.ceil(t.w * 1.24 * k) + 8, h = Math.ceil((t.dead ? 420 : 236) * k) + 8;
    if (pbuf.width < w || pbuf.height < h) { pbuf.width = Math.max(pbuf.width, w); pbuf.height = Math.max(pbuf.height, h); }
    pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalCompositeOperation = 'source-over'; pg.clearRect(0, 0, w, h);
    pg.setTransform(k * dir, 0, 0, k, w / 2, h / 2);
    pg.rotate(t.dead ? Math.min(0.55, t.rot || 0) : Math.sin(time * 0.5 + t.id) * 0.012);
    DF.drawGiant(pg, { era, sp: PLANES[DF.rosterType(era, t.side, 'bomber')], on: giantEngines(g, t), dead: t.dead, time });
    pg.globalCompositeOperation = 'source-atop';
    for (let i = 0, n = Math.floor(lost * 16); i < n; i++) { // průstřely a ožehlá místa na trupu
      const x = (hash(t.id + i * 7.3) - 0.5) * t.w * 0.84, y = (hash(t.id + i * 3.1 + 50) - 0.5) * 34, r = 3 + hash(i + 9) * 9, gr = pg.createRadialGradient(x, y, 0, x, y, r * 1.7);
      gr.addColorStop(0, 'rgba(12,10,9,0.95)'); gr.addColorStop(0.5, 'rgba(24,18,15,0.7)'); gr.addColorStop(1, 'rgba(24,18,15,0)');
      pg.fillStyle = gr; pg.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
    }
    pg.setTransform(1, 0, 0, 1, 0, 0);
    const lg = pg.createLinearGradient(0, h / 2 - 80 * k, 0, h / 2 + 70 * k);
    lg.addColorStop(0, 'rgba(255,246,220,0.34)'); lg.addColorStop(0.5, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(8,14,32,0.42)');
    pg.fillStyle = lg; pg.fillRect(0, 0, w, h);
    if (planeGrain) { pg.globalAlpha = 0.5; pg.fillStyle = planeGrain; pg.fillRect(0, 0, w, h); pg.globalAlpha = 1; }
    const li = lights.length ? lightAt(t.x, t.y) : null;
    if (li) { pg.fillStyle = `rgba(255,170,90,${Math.min(0.4, li.k * 0.5) * (t.dead ? 0.35 : 1)})`; pg.fillRect(0, 0, w, h); }
    if (t.hitT > 0 && !t.dead) { pg.fillStyle = `rgba(255,236,200,${Math.min(0.3, t.hitT * 1.2)})`; pg.fillRect(0, 0, w, h); }
    pg.globalCompositeOperation = 'source-over';
    ctx.drawImage(pbuf, 0, 0, w, h, X - w / 2 / dpr, Y - h / 2 / dpr, w / dpr, h / dpr);
    if (t.dead) return;
    for (const u of g.turrets) { // střelecké věže a zakroužkované motory, které je potřeba vyřadit
      if (u.follow !== t.id) continue;
      if (u.kind === 'engine') {
        // zlatý oblouk na tmavém podkladu ubývá s výdrží motoru; zasažený motor krátce zesvětlá
        const ex = X + dx(t.x, u.x) * z, ey = Y + (u.y - 8 - t.y) * z, e = engines.get(u.id) || { hp: u.hp, t: -9 };
        if (u.hp < e.hp - 0.01) e.t = time;
        e.hp = u.hp; engines.set(u.id, e);
        const hot = time - e.t < 0.16;
        ctx.strokeStyle = 'rgba(18,13,8,0.6)'; ctx.lineWidth = Math.max(3.4, 6.5 * z); ctx.beginPath(); ctx.arc(ex, ey, 25 * z, 0, TAU); ctx.stroke();
        ctx.strokeStyle = hot ? '#fffbe6' : '#ffc93f'; ctx.lineWidth = Math.max(1.8, (hot ? 5 : 3.4) * z);
        ctx.beginPath(); ctx.arc(ex, ey, 25 * z, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(u.hp / (u.maxhp || u.hp), 0.04, 1)); ctx.stroke();
        continue;
      }
      const gx = X + dx(t.x, u.x) * z, gy = Y + (u.y - 8 - t.y) * z;
      drawMount(u, gx, gy, z);
    }
  }
  // střelecká věž obra nebo vzducholodi; po zničení zmizí
  function drawMount(u, gx, gy, z) {
    ctx.save(); ctx.translate(gx, gy); ctx.scale(z, z);
    ctx.save(); ctx.rotate(u.ang); ctx.fillStyle = '#1d2226'; if (u.kind === 'sam') { ctx.fillRect(-4, -7, 24, 5); ctx.fillRect(-4, 1, 24, 5); } else { ctx.fillRect(4, -3, u.kind === 'mg' ? 17 : 23, 2); ctx.fillRect(4, 1, u.kind === 'mg' ? 17 : 23, 2); } ctx.restore();
    ctx.fillStyle = era === 1 ? '#4a3a28' : '#56626a'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = era === 1 ? 'rgba(210,180,130,0.55)' : 'rgba(170,205,225,0.75)'; ctx.beginPath(); ctx.arc(0, -1, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(-2, -3, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------ tábor k vyfotografování a hledáček nad ním
  function drawPhotoSite(t, X, z) {
    const at = (off, fn) => { const x = t.x + off; ctx.save(); ctx.translate(X + off * z, sy(terrain(x)) + 1); ctx.scale(z, z); fn(); ctx.restore(); };
    const box = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }, white = theme.snow ? 'rgba(245,250,255,0.85)' : null;
    const tent = (c, d) => () => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(0, -24); ctx.lineTo(22, 0); ctx.fill(); ctx.fillStyle = d; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(0, -20); ctx.lineTo(8, 0); ctx.fill(); if (white) { ctx.fillStyle = white; ctx.beginPath(); ctx.moveTo(-9, -14); ctx.lineTo(0, -25); ctx.lineTo(9, -14); ctx.fill(); } };
    const hut = (c) => () => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 22, Math.PI, 0); ctx.fill(); box('#23211d', -7, -13, 14, 13); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; for (const x of [-13, 13]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, -17); ctx.stroke(); } };
    const truck = (c) => () => { box(c, -20, -20, 28, 15); box('#3a3d38', 9, -15, 12, 10); box('#9fc4d6', 14, -14, 6, 5); ctx.fillStyle = '#171717'; for (const x of [-13, 0, 15]) { ctx.beginPath(); ctx.arc(x, -3, 4.4, 0, TAU); ctx.fill(); } };
    const crates = (c) => () => { box(c, -16, -11, 14, 11); box(c, 1, -11, 14, 11); box(c, -8, -22, 14, 11); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; for (const [x, y] of [[-16, -11], [1, -11], [-8, -22]]) { ctx.strokeRect(x, y, 14, 11); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 14, y + 11); ctx.stroke(); } };
    const mast = () => { ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(0, -58); ctx.lineTo(9, 0); ctx.moveTo(-6, -18); ctx.lineTo(6, -18); ctx.moveTo(-3, -38); ctx.lineTo(3, -38); ctx.stroke(); ctx.save(); ctx.translate(0, -60); ctx.scale(Math.cos(time * 1.8), 1); ctx.fillStyle = '#c9ced1'; ctx.beginPath(); ctx.ellipse(0, 0, 15, 7, 0, 0, TAU); ctx.fill(); ctx.restore(); };
    const rocket = () => { box('#59624a', -26, -9, 52, 6); ctx.fillStyle = '#171717'; for (const x of [-20, -8, 8, 20]) { ctx.beginPath(); ctx.arc(x, -3, 4, 0, TAU); ctx.fill(); } ctx.save(); ctx.translate(-20, -10); ctx.rotate(-0.55); box('#dfe3e0', 0, -4, 46, 7); ctx.fillStyle = '#b13b2c'; ctx.beginPath(); ctx.moveTo(46, -4); ctx.lineTo(57, -0.5); ctx.lineTo(46, 3); ctx.fill(); ctx.restore(); };
    const set = { 1: [tent('#b9a878', '#5a4a30'), tent('#a89868', '#4d4028'), crates('#8a6f48'), truck('#6d6a4a'), tent('#b3a273', '#54452c')], 2: [hut('#6f7a5e'), hut('#66715a'), truck('#59624a'), crates('#7a6a48'), mast], 3: [rocket, truck('#59624a'), mast, hut('#7d827a'), rocket] }[era];
    set.forEach((fn, i) => at(-112 + i * 56, fn));
    at(140, () => flag(0, 0, 0.9, t.side));
    drawFrame(t, X, z, DF.PHOTO_ALT);
  }
  // sestřelený letec se zelenou světlicí
  function drawAirmanSite(g, t, X, z) {
    if (!t.dead) {
      const near = g.planes.some((p) => p.slot >= 0 && p.st === 'fly' && Math.abs(dx(p.x, t.x)) < 900);
      ctx.save(); ctx.translate(X, sy(terrain(t.x)) + 1); ctx.scale(z, z); DF.drawAirman(ctx, { time, side: 1 - t.side, wave: near ? 1 : 0.25, id: t.id }); ctx.restore();
    }
    if (!t.gone) drawFrame(t, X, z, DF.AIRMAN.alt);
  }
  // rohy rámečku kolem místa, do kterého se má nízko vletět; plní se, dokud je letoun uvnitř
  function drawFrame(t, X, z, alt) {
    const w = t.w * z, y0 = sy(t.y - alt), y1 = sy(t.y) - 6 * z, L = X - w / 2, k = 1 - t.hp / t.maxhp, s = 26 * z;
    if (t.dead) { ctx.fillStyle = 'rgba(184,224,138,0.95)'; ctx.font = `${Math.max(14, 26 * z)}px Georgia,serif`; ctx.textAlign = 'center'; ctx.fillText('✔', X, sy(t.y - 96)); return; }
    ctx.strokeStyle = k > 0 ? 'rgba(255,255,255,0.95)' : `rgba(245,210,90,${0.6 + 0.3 * Math.sin(time * 4)})`; ctx.lineWidth = Math.max(1.6, 2.6 * z);
    ctx.beginPath();
    for (const [x, y, sx1, sy1] of [[L, y0, 1, 1], [L + w, y0, -1, 1], [L, y1, 1, -1], [L + w, y1, -1, -1]]) { ctx.moveTo(x + sx1 * s, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy1 * s); }
    ctx.stroke();
    ctx.save(); ctx.translate(X, y0); ctx.scale(z, z); ctx.fillStyle = ctx.strokeStyle;
    if (t.kind === 'photo') { ctx.fillRect(-13, -8, 26, 17); ctx.fillRect(-6, -12, 12, 5); ctx.fillStyle = '#1c1a16'; ctx.beginPath(); ctx.arc(0, 1, 6, 0, TAU); ctx.fill(); } // fotoaparát
    else { ctx.lineWidth = 2.4; ctx.beginPath(); for (const x of [-5, 5]) { ctx.moveTo(x, -9); ctx.lineTo(x, 26); } for (let y = -4; y < 26; y += 7) { ctx.moveTo(-5, y); ctx.lineTo(5, y); } ctx.stroke(); } // provazový žebřík
    ctx.restore();
    if (k > 0) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 50 * z, y0 + 18 * z, 100 * z, 6 * z); ctx.fillStyle = '#fff'; ctx.fillRect(X - 50 * z, y0 + 18 * z, 100 * z * k, 6 * z); }
  }

  // Frontová linie: rozrytá země nikoho, drátěné zátarasy, pěchota obou stran a vlajky
  function drawFront(g) {
    const z = cam.zoom, x0 = cam.x + dx(cam.x, g.line.x);
    if (Math.abs(x0 - cam.x) > VW / 2 / z + 420) return;
    const ours = (g.slots[0] || {}).side || 0, Y = (x) => sy(terrain(x)), pal = theme.snow ? 'rgba(92,84,76,' : theme.night ? 'rgba(20,18,16,' : 'rgba(70,52,34,';
    for (let k = Math.ceil((x0 - 210) / 22); k <= (x0 + 210) / 22; k++) { // místa jsou pevná ve světě, fronta je jen odkrývá
      const h = hash(mod(k, Math.round(W / 22)) * 1.9), x = k * 22 + h * 14, a = 1 - Math.abs(x - x0) / 215;
      if (a <= 0) continue;
      ctx.fillStyle = `${pal}${(0.65 * Math.min(1, a * 1.6)).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(sx(x), Y(x) + (3 + h * 12) * z, (13 + h * 15) * z, (3 + h * 4) * z, 0, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(38,34,30,0.9)'; ctx.lineWidth = Math.max(0.8, 1.1 * z); ctx.beginPath();
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { // kříže s ostnatým drátem
      const x = x0 + s * (13 + i * 9), X = sx(x), y = Y(x); ctx.moveTo(X - 4 * z, y); ctx.lineTo(X + 4 * z, y - 12 * z); ctx.moveTo(X + 4 * z, y); ctx.lineTo(X - 4 * z, y - 12 * z);
      if (i < 3) { ctx.moveTo(X, y - 7 * z); ctx.quadraticCurveTo(X + s * 4.5 * z, y - 2 * z, sx(x + s * 9), Y(x + s * 9) - 7 * z); }
    }
    ctx.stroke();
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { // pěšáci: klečí, střílejí a přebíhají
      const h = hash(i * 5.3 + s * 11 + 40), t = time * (0.16 + h * 0.08) + h * 9, run = (t % 1) < 0.35, x = x0 + s * (46 + i * 8 + h * 9 + Math.sin(Math.floor(t) * 2.4 + i) * 6 + (run ? Math.sin((t % 1) / 0.35 * Math.PI) * -7 : 0));
      const side = s < 0 ? ours : 1 - ours;
      ctx.save(); ctx.translate(sx(x), Y(x) + 1); ctx.scale(z * -s, z); DF.drawSoldier(ctx, { era, side, run, time: time + h * 7, fire: !run && Math.sin(time * 5 + h * 40) > 0.93 }); ctx.restore();
    }
    for (const s of [-1, 1]) flag(sx(x0 + s * 66), Y(x0 + s * 66), z * 1.15, s < 0 ? ours : 1 - ours);
  }

  function drawTargets(g) {
    for (const t of g.targets || []) {
      if (t.gone) continue;
      const dd = dx(cam.x, t.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + (t.w || 100)) continue;
      const z = cam.zoom, X = sx(cam.x + dd), Y = sy(t.y);
      if (t.kind === 'giant') { drawGiant(g, t, X, Y, z); continue; }
      ctx.save();
      if (t.kind === 'photo') drawPhotoSite(t, X, z);
      else if (t.kind === 'airman') drawAirmanSite(g, t, X, z);
      else if (g.isVehicle(t)) {
        const gun = g.turrets.find((u) => u.follow === t.id && u.hp > 0), slope = Math.atan2(terrain(t.x + 14) - terrain(t.x - 14), 28);
        ctx.translate(X, sy(terrain(t.x))); ctx.rotate(slope); ctx.scale(z * t.dir, z);
        DF.drawVehicle(ctx, { era, kind: t.kind, side: t.side, id: t.id, time, moving: !t.dead && t.speed > 0, dead: t.dead, snow: !!theme.snow, gun: gun ? Math.atan2(Math.sin(gun.ang), Math.cos(gun.ang) * t.dir) : null });
      }
      else if (t.kind === 'balloon') {
        const gy = sy(terrain(t.x));
        if (!t.dead) { ctx.strokeStyle = 'rgba(30,30,30,0.45)'; ctx.lineWidth = Math.max(1, z); ctx.beginPath(); ctx.moveTo(X, Y + 46 * z); ctx.quadraticCurveTo(X + 30 * z, (Y + gy) / 2, X + 70 * z, gy - 10 * z); ctx.stroke(); }
        ctx.translate(X, Y); ctx.scale(z, z);
        if (t.dead) ctx.rotate(Math.sin(time * 3) * 0.3);
        if (era === 3) { // radarový aerostat
          const gr = ctx.createLinearGradient(0, -24, 0, 24);
          gr.addColorStop(0, t.dead ? '#3a3a3a' : '#f6f7f5'); gr.addColorStop(1, t.dead ? '#1a1a1a' : '#a9afb2');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(0, -8, 50, 20, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = t.dead ? '#222' : '#c9cdcf';
          for (const sy1 of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-36, -8); ctx.lineTo(-60, -8 + sy1 * 22); ctx.lineTo(-50, -8); ctx.fill(); }
          ctx.fillStyle = '#8b9296'; ctx.beginPath(); ctx.ellipse(6, 12, 12, 7, 0, 0, TAU); ctx.fill();
        } else { // pozorovací balón (vlastní tvar: kapka s ploutvemi)
          const body = t.dead ? '#3b342c' : era === 1 ? '#c9bd94' : '#9aa08e';
          const gr = ctx.createRadialGradient(-12, -26, 4, 0, -12, 46);
          gr.addColorStop(0, t.dead ? '#5a4a3a' : '#f4ecd2'); gr.addColorStop(0.5, body); gr.addColorStop(1, t.dead ? '#1a1410' : '#6f6650');
          ctx.fillStyle = gr;
          ctx.beginPath(); ctx.ellipse(0, -14, 26, 34, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = t.dead ? '#2a241e' : '#857b5c';
          ctx.beginPath(); ctx.ellipse(0, 18, 10, 6, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(60,50,35,0.45)'; ctx.lineWidth = 1;
          for (const ox of [-14, 0, 14]) { ctx.beginPath(); ctx.moveTo(ox * 0.6, 18); ctx.lineTo(ox, -2); ctx.stroke(); }
          ctx.fillStyle = '#4a3a2a'; ctx.fillRect(-6, 26, 12, 9); // koš
          ctx.strokeStyle = '#4a3a2a'; ctx.beginPath(); ctx.moveTo(-6, 26); ctx.lineTo(-4, 22); ctx.moveTo(6, 26); ctx.lineTo(4, 22); ctx.stroke();
        }
      } else if (t.kind === 'airship') {
        ctx.translate(X, Y); ctx.scale(z, z);
        const dir = Math.sign(t.vx || 1);
        if (t.dead) ctx.rotate(dir * Math.min(0.6, t.rot || 0) + 0.1);
        ctx.scale(dir, 1);
        if (era === 3) { // AWACS: velký čtyřmotorový letoun s rotodomem
          const w = t.w;
          ctx.fillStyle = t.dead ? '#2c2c2c' : '#c8ccd0';
          ctx.beginPath(); ctx.moveTo(w / 2, 2); ctx.quadraticCurveTo(w / 2 - 6, -12, w / 2 - 26, -12); ctx.lineTo(-w / 2 + 16, -10); ctx.lineTo(-w / 2, -30); ctx.lineTo(-w / 2 - 6, -30); ctx.lineTo(-w / 2 + 4, 6); ctx.lineTo(w / 2 - 20, 10); ctx.closePath(); ctx.fill();
          ctx.fillStyle = t.dead ? '#222' : '#9ea4aa';
          ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-24, 22); ctx.lineTo(-34, 22); ctx.lineTo(-10, 0); ctx.fill();
          ctx.fillStyle = t.dead ? '#333' : '#7c8288'; ctx.fillRect(-14, 12, 14, 5); ctx.fillRect(-30, 18, 14, 5);
          ctx.fillStyle = t.dead ? '#1a1a1a' : '#e9ecee'; ctx.fillRect(-10, -20, 4, 9);
          ctx.beginPath(); ctx.ellipse(-8, -24, 26, 5, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(40,50,60,0.6)'; ctx.fillRect(-34, -25, 52, 2);
          ctx.fillStyle = '#2b3440'; for (let i = 0; i < 6; i++) ctx.fillRect(w / 2 - 40 - i * 12, -7, 5, 3);
        } else { // vzducholoď: protáhlý trup s ocasními plochami a gondolou
          const w = t.w, h = t.h;
          const gr = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
          gr.addColorStop(0, t.dead ? '#4a3a2e' : era === 1 ? '#d8d2bf' : '#b9bdb6'); gr.addColorStop(0.5, t.dead ? '#2a221c' : era === 1 ? '#aaa28a' : '#8f948c'); gr.addColorStop(1, t.dead ? '#140f0c' : era === 1 ? '#6d6754' : '#5a5e58');
          ctx.fillStyle = gr;
          ctx.beginPath(); ctx.moveTo(w / 2, 0);
          ctx.bezierCurveTo(w / 2, -h * 0.62, -w * 0.32, -h * 0.6, -w / 2, -h * 0.08);
          ctx.lineTo(-w / 2, h * 0.08);
          ctx.bezierCurveTo(-w * 0.32, h * 0.6, w / 2, h * 0.62, w / 2, 0); ctx.fill();
          ctx.strokeStyle = 'rgba(40,35,28,0.25)'; ctx.lineWidth = 1.2;
          for (let i = 1; i < 9; i++) { const x = w / 2 - i * w / 9.5; const hh = h * 0.48 * Math.sqrt(Math.max(0, 1 - Math.pow((x + w * 0.05) / (w * 0.55), 2))); ctx.beginPath(); ctx.moveTo(x, -hh); ctx.lineTo(x, hh); ctx.stroke(); }
          ctx.fillStyle = t.dead ? '#2a221c' : era === 1 ? '#8d8670' : '#70756d';
          for (const sy1 of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-w * 0.36, sy1 * h * 0.18); ctx.lineTo(-w / 2 - 6, sy1 * h * 0.62); ctx.lineTo(-w / 2 + 4, sy1 * h * 0.08); ctx.fill(); }
          ctx.fillStyle = t.dead ? '#1a1410' : '#4a4234';
          ctx.beginPath(); ctx.moveTo(w * 0.24, h / 2 - 2); ctx.lineTo(w * 0.06, h / 2 - 2); ctx.lineTo(w * 0.08, h / 2 + 12); ctx.lineTo(w * 0.22, h / 2 + 12); ctx.fill();
          ctx.fillRect(-w * 0.22, h / 2 - 6, 30, 10);
          ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.ellipse(w * 0.05, -h * 0.22, w * 0.36, h * 0.1, 0, 0, TAU); ctx.fill();
          if (!t.dead) { // vrtule gondol
            ctx.fillStyle = 'rgba(40,40,40,0.4)';
            for (const gx of [w * 0.06, -w * 0.22]) { ctx.beginPath(); ctx.ellipse(gx - 4, h / 2 + 4, 2, 9 * Math.abs(Math.sin(time * 30)), 0, 0, TAU); ctx.fill(); }
          }
          // znak na boku
          ctx.save(); ctx.scale(dir, 1);
          ctx.fillStyle = t.side === 0 ? '#2f4f8f' : '#222'; ctx.globalAlpha = t.dead ? 0.2 : 0.7;
          ctx.beginPath(); ctx.arc(-dir * w * 0.3, 0, h * 0.16, 0, TAU); ctx.fill(); ctx.restore();
        }
      } else if (t.kind === 'ship') {
        const rough = themeName === 'storm' ? 1 : 0.35, water = (sy(terrain(t.x)) - Y) / z;
        ctx.translate(X, Y); ctx.scale(z, z);
        ctx.beginPath(); ctx.rect(-t.w, -400, t.w * 2, 400 + water + 4); ctx.clip(); // trup pod hladinou není vidět
        ctx.translate(0, Math.sin(time * 1.1 + t.id) * 2.4 * rough);
        ctx.rotate(t.dead ? t.dir * (t.rot || 0) : Math.sin(time * 0.8 + t.id * 2) * 0.03 * rough);
        drawShip(t, g.turrets.filter((u) => u.follow === t.id));
        ctx.restore(); ctx.save(); ctx.translate(X, sy(terrain(t.x))); ctx.scale(z, z);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; // pěna u boků a brázda za zádí
        for (let i = 0; i < 13; i++) {
          const u = i / 12, x = t.dir * (t.w * 0.52 - u * t.w * 1.25), a = 0.5 + 0.5 * Math.sin(time * 3 + i * 1.9);
          ctx.globalAlpha = (0.6 - u * 0.42) * (t.dead ? 0.4 : 1); ctx.beginPath(); ctx.ellipse(x, 4 + a, 13 + a * 7, i ? 1.1 + a * 0.8 : 3, 0, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (t.kind === 'train') {
        const carsAt = DF.trainCars(t), cars = carsAt.length, cw = t.w / cars;
        const gun = g.turrets.find((u) => u.follow === t.id && u.hp > 0);
        for (let i = 0; i < cars; i++) {
          const car = carsAt[i], CX = wsx(car.x), CY = sy(car.y), ang = car.a;
          ctx.save(); ctx.translate(CX, CY); ctx.rotate(ang); ctx.scale(z * (t.dir > 0 ? 1 : -1), z);
          const dead = t.dead;
          ctx.fillStyle = '#1c1a18';
          for (const wx of [-cw * 0.3, cw * 0.3]) { ctx.beginPath(); ctx.arc(wx, -5, 5, 0, TAU); ctx.fill(); }
          if (i === 0) { // lokomotiva
            ctx.fillStyle = dead ? '#2a2622' : era === 3 ? '#9a3a2a' : '#2f3431';
            if (era === 3) { ctx.fillRect(-cw / 2 + 2, -30, cw - 4, 22); ctx.fillStyle = dead ? '#222' : '#e0c050'; ctx.fillRect(-cw / 2 + 2, -16, cw - 4, 3); ctx.fillStyle = '#26323c'; ctx.fillRect(cw / 2 - 18, -27, 12, 8); }
            else {
              ctx.beginPath(); ctx.ellipse(6, -20, cw * 0.4, 10, 0, 0, TAU); ctx.fill();
              ctx.fillRect(-cw / 2 + 2, -36, 22, 26); ctx.fillRect(cw * 0.25, -38, 7, 14);
              ctx.fillStyle = dead ? '#1a1a1a' : '#8a2a1e'; ctx.fillRect(-cw / 2 + 2, -38, 26, 4);
            }
          } else if (i === cars - 1) { // protiletadlový vagón
            ctx.fillStyle = dead ? '#2a2622' : '#4f5640'; ctx.fillRect(-cw / 2 + 2, -16, cw - 4, 8);
            ctx.fillStyle = dead ? '#222' : '#3d4331'; ctx.fillRect(-12, -24, 24, 8);
            if (!dead && gun) { ctx.save(); ctx.translate(0, -24); ctx.rotate(Math.atan2(Math.sin(gun.ang - ang), Math.cos(gun.ang - ang) * (t.dir > 0 ? 1 : -1))); ctx.fillStyle = '#222'; ctx.fillRect(0, -1.5, 22, 3); ctx.restore(); }
          } else { // nákladní vagóny
            ctx.fillStyle = dead ? '#2a2622' : i === 1 ? '#6a4a32' : '#55603f';
            ctx.fillRect(-cw / 2 + 3, -32, cw - 6, 24);
            ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
            for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-cw / 2 + 3 + k * (cw - 6) / 5, -32); ctx.lineTo(-cw / 2 + 3 + k * (cw - 6) / 5, -8); ctx.stroke(); }
            ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(-cw / 2 + 3, -32, cw - 6, 4);
          }
          if (theme.snow && !dead) { ctx.fillStyle = '#f2f6f9'; ctx.fillRect(-cw / 2 + 3, i === 0 ? -40 : -35, cw - 6, 3); }
          ctx.restore();
        }
        // koleje
        ctx.restore(); ctx.save();
      }
      if (t.kind === 'airship' && !t.dead) { // palubní kulomety
        ctx.restore(); ctx.save();
        for (const u of g.turrets) if (u.follow === t.id && u.hp > 0) drawMount(u, X + dx(t.x, u.x) * z, Y + (u.y - (era === 3 ? 8 : 0) - t.y) * z, z);
      }
      // ukazatel poškození
      if (!t.dead && t.hp < t.maxhp && t.kind !== 'photo' && t.kind !== 'airman') {
        const top = t.dir ? Y - ((t.h || 36) + 24) * z : Y - ((t.h || 90) * 0.5 + 26) * z;
        ctx.restore(); ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 30 * z, top, 60 * z, 4 * z);
        ctx.fillStyle = t.hp / t.maxhp > 0.5 ? '#d9a63a' : '#c9422f'; ctx.fillRect(X - 30 * z, top, 60 * z * (t.hp / t.maxhp), 4 * z);
      }
      ctx.restore();
    }
  }

  // kouřové clony es
  function drawAceSmoke(g) {
    for (const s of g.smokes || []) {
      const X = wsx(s.x), Y = sy(s.y), r = s.r * cam.zoom;
      if (X < -r || X > VW + r || Y < -r || Y > VH + r) continue;
      ctx.globalAlpha = Math.min(1, s.life / 2) * 0.85;
      ctx.drawImage(tintedPuff(theme.night ? 70 : 205), X - r, Y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawSnow() {
    ctx.fillStyle = 'rgba(250,252,255,0.85)';
    const n = theme.snowfall ? 260 : 90;
    for (let i = 0; i < n; i++) {
      const u = hash(i) * VW, v = hash(i + 91) * VH, d = 0.5 + hash(i + 7);
      const t = (time * 0.12 * d + hash(i + 3)) % 1;
      const x = (u + Math.sin(time * 0.8 + i) * 18 - (cam.sx * 0.15 * d) % VW - t * (theme.snowfall ? 260 : 60) + VW * 40) % VW;
      const y = (v + t * VH * 1.2 - (cam.sy * 0.15 * d) % VH + VH * 40) % VH;
      const r = d * (theme.snowfall ? 1.8 : 1.4);
      ctx.fillRect(x, y, r, r);
    }
  }

  // písečná bouře: šmouhy písku ve větru a hustší závoj u země
  function drawSand() {
    const top = sy(-620), base = sy(20);
    if (top < VH) { const g = ctx.createLinearGradient(0, top, 0, Math.max(top + 1, base)); g.addColorStop(0, 'rgba(206,164,108,0)'); g.addColorStop(1, 'rgba(206,164,108,0.36)'); ctx.fillStyle = g; ctx.fillRect(0, Math.max(0, top), VW, VH); }
    ctx.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      const d = 0.4 + hash(i) * 1.1, v = 620 * d, x = ((hash(i + 40) * 2000 - time * v - cam.sx * d * 0.6) % (VW + 200) + (VW + 200)) % (VW + 200) - 100, y = ((hash(i + 91) * 1400 + Math.sin(time * 0.9 + i) * 22 - cam.sy * d * 0.5) % (VH + 40) + VH + 40) % (VH + 40) - 20;
      ctx.strokeStyle = `rgba(238,205,152,${(0.1 + 0.16 * hash(i + 7)).toFixed(3)})`; ctx.lineWidth = 0.8 + d; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 24 + 46 * d, y - 2 - hash(i + 3) * 4); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  // ------------------------------------------------------------ kamera a hlavní kreslení
  R.setCamera = function (tx, ty, zoom, dt) {
    const k = 1 - Math.pow(0.0008, dt);
    const mx = dx(cam.x, tx) * k, my = (ty - cam.y) * k;
    cam.x = wrapX(cam.x + mx); cam.ux += mx;
    cam.y += my;
    cam.sx += mx * cam.zoom; cam.sy += my * cam.zoom; // posun obrazu v px (padající sníh): změna přiblížení ho neroztáhne
    cam.zoom += (zoom - cam.zoom) * (1 - Math.pow(0.02, dt));
    if (dt > 0) { const q = 1 - Math.pow(0.75, dt * 60); cam.vx += (mx / dt - cam.vx) * q; cam.vy += (my / dt - cam.vy) * q; }
  };
  R.snapCamera = function (tx, ty, zoom) { cam.x = cam.ux = tx; cam.y = ty; cam.zoom = zoom; cam.vx = cam.vy = cam.sx = cam.sy = 0; };
  // letoun na (wx, wy) udržet na obrazovce mezi top a bottom a aspoň side od bočních okrajů (px) – kamera se jen dorovná
  R.keepInView = function (wx, wy, side, top, bottom) {
    const Y = sy(wy), X = wsx(wx);
    if (Y < top) cam.y -= (top - Y) / cam.zoom; else if (Y > bottom) cam.y += (Y - bottom) / cam.zoom;
    const m = X < side ? (X - side) / cam.zoom : X > VW - side ? (X - VW + side) / cam.zoom : 0;
    cam.x = wrapX(cam.x + m); cam.ux += m;
  };

  R.baseZoom = (h) => clamp((h || VH) / 560, 0.6, 2.6);

  // déšť ve dvou vrstvách: při letu se kapky sklánějí proti pohybu; na zemi a na hladině drobné kroužky
  function drawRain() {
    const vx = clamp(cam.vx, -800, 800), z = cam.zoom;
    for (let l = 0; l < 2; l++) {
      const q = l ? 1 : 0.6, n = l ? 90 : 130, sx1 = -(7 + vx * 0.028) * q * 1.5, sy1 = 24 * q * 1.4;
      ctx.strokeStyle = `rgba(190,206,222,${l ? 0.38 : 0.2})`; ctx.lineWidth = l ? 1.3 : 0.9;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const k = i + l * 500, t = (time * (1.5 + 0.5 * q + hash(k + 7) * 0.3) + hash(k + 3)) % 1;
        const x = mod(hash(k) * VW - cam.sx * q * 0.5 + t * sx1 * 12, VW + 80) - 40, y = mod(hash(k + 91) * VH + t * VH * 1.3 - cam.sy * q * 0.5, VH + 60) - 40;
        ctx.moveTo(x, y); ctx.lineTo(x + sx1, y + sy1);
      }
      ctx.stroke();
    }
    if (sy(terrain(cam.x)) > VH + 40) return;
    ctx.strokeStyle = 'rgba(215,228,238,0.5)'; ctx.lineWidth = 1;
    const cell = 46, half = VW / 2 / z + cell;
    for (let i = Math.floor((cam.x - half) / cell); i <= (cam.x + half) / cell; i++) { // kapky padají na místa pevná ve světě
      const m = mod(i, Math.round(W / cell)), ph = time * 2.6 + hash(m) * 9, n = Math.floor(ph), f = ph - n, d = Math.pow(hash(m * 7 + n * 1.3), 1.4) * 300 + 3;
      const x = (i + hash(m * 3 + n * 5.7)) * cell, X = px(x, d), Y = py(x, d);
      if (Y > VH || X < 0 || X > VW) continue;
      ctx.globalAlpha = (1 - f) * 0.7; ctx.beginPath(); ctx.ellipse(X, Y, (1 + f * 6) * z * persp(d), (0.4 + f * 1.8) * z * persp(d), 0, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  let grainPat = null, vig = null, vigKey = '';
  const grainMat = typeof DOMMatrix !== 'undefined' ? new DOMMatrix() : null;
  R.draw = function (g, viewPlanes) {
    const dpr = R.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, VT * dpr);
    const sk = calm ? 0 : shake;
    ctx.save();
    if (views > 1) { ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip(); }
    ctx.save();
    if (sk > 0.3) ctx.translate((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk);

    skyGradient();
    drawCelestial();
    if (sky.cirrus.length) tiled(0.03, 2300, (ox) => { // řasy vysoko nad obzorem
      for (let i = 0; i < 3; i++) ctx.drawImage(sky.cirrus[i], VW / 2 + (ox + i * 760) * cam.zoom, VH * (0.02 + 0.13 * hash(i + 2)) - cam.y * 0.02, 900 * cam.zoom, 200 * cam.zoom);
    });
    drawClouds(false);
    drawBolt();
    drawFarLayers();
    // opar u horizontu
    const hy = farY(0.9, 0, 0.26), low = Math.max(hy, layerY(0.9, 0)); // drží se hor, dolů sahá až k zemi
    const hg = ctx.createLinearGradient(0, hy - 120 * cam.zoom, 0, hy + 30 * cam.zoom);
    hg.addColorStop(0, 'rgba(255,255,255,0)');
    const hc = theme.sky[2];
    hg.addColorStop(1, hc + Math.round(theme.haze * 140).toString(16).padStart(2, '0'));
    ctx.fillStyle = hg; ctx.fillRect(0, hy - 120 * cam.zoom, VW, low - hy + 150 * cam.zoom);
    drawClouds(true);
    drawGround();
    drawObjects();
    drawColumns();
    if (g.cfg && g.cfg.front && g.line) drawFront(g);
    drawTurrets(g);
    drawBases(g);
    drawTargets(g);
    if (themeName === 'fog') drawFog();
    drawPickups(g);

    // stíny letadel na zemi
    for (const p of g.planes) {
      if (p.st === 'gone') continue;
      const dd = dx(cam.x, p.x);
      const gy = terrain(p.x), h = gy - p.y;
      if (h > 700 || h < 0) continue;
      ctx.fillStyle = `rgba(0,0,0,${0.22 * (1 - h / 700)})`;
      ctx.beginPath(); ctx.ellipse(sx(cam.x + dd), sy(gy + 3), PLANES[p.type].len * 0.4 * cam.zoom * (1 - h / 1500), 3 * cam.zoom, 0, 0, TAU); ctx.fill();
    }

    drawBirds();
    drawAirStreaks();
    drawTrails();
    drawChutes();
    drawSmokeParts();
    drawAceSmoke(g);

    // letadla
    for (const p of g.planes) {
      if (p.st === 'gone') continue;
      const dd = dx(cam.x, p.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + 120) continue;
      ctx.globalAlpha = p.inv > 0 && Math.floor(time * 10) % 2 === 0 ? 0.35 : 1; // nezranitelný po startu: poloprůhledné blikání
      let fs = p.fs;
      if (p.man && p.man.k === 4) fs = Math.cos(p.man.t * 14) * (p.f || 1); // výkrut: rychlé točení kolem osy
      drawLitPlane({ type: p.type, paint: p.paint, x: 0, y: 0, a: p.a, fs, id: p.id, thr: p.st === 'fly' ? p.thr : 0, ab: p.st === 'fly' && p.ab, missiles: p.missiles, hitT: p.hitT,
        rim: !murky() || p.st !== 'fly' ? null : (viewPlanes || []).some((s) => g.slots[s] && g.slots[s].pid === p.id) ? 'rgba(244,248,255,0.95)' : 'rgba(222,232,244,0.4)',
        frac: p.maxhp ? p.hp / p.maxhp : 1, glow: lights.length ? lightAt(p.x, p.y) : null, beam: beams.some((b) => b.on === p.id) }, sx(cam.x + dd), sy(p.y), cam.zoom);
      if (p.armor > 0 && p.st === 'fly' && (p.armor > 2 || Math.floor(time * 6) % 2)) { // pancíř: bublina kolem letounu, před koncem bliká
        const len = PLANES[p.type].len * cam.zoom;
        ctx.save(); ctx.translate(sx(cam.x + dd), sy(p.y)); ctx.rotate(p.a);
        ctx.strokeStyle = `rgba(160,215,255,${0.5 + 0.2 * Math.sin(time * 6)})`; ctx.fillStyle = 'rgba(140,200,250,0.12)'; ctx.lineWidth = Math.max(1.4, 2.2 * cam.zoom);
        ctx.beginPath(); ctx.ellipse(0, 0, len * 0.72, len * 0.44, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    drawCoverClouds(g, viewPlanes);
    drawWisps();

    // světelný tón (noc, bouře, soumrak)
    const L = theme.light;
    if (L < 0.98) {
      ctx.globalCompositeOperation = 'multiply';
      const tint = theme.night ? '40,55,100' : themeName === 'dusk' || themeName === 'sunset' ? '255,170,130' : '150,160,170';
      ctx.fillStyle = `rgba(${tint},${(1 - L) * (theme.night ? 1.1 : 0.9)})`;
      ctx.fillRect(0, 0, VW, VH);
      ctx.globalCompositeOperation = 'source-over';
    }

    drawEmissive(g, viewPlanes);
    drawLocks(g, viewPlanes);
    drawStings(g, viewPlanes);
    drawPopups(viewPlanes);
    if (theme.rain) drawRain();
    if (theme.snow) drawSnow();
    if (theme.sand) drawSand();
    if (flash > 0) { ctx.fillStyle = `rgba(220,230,255,${flash * (calm ? 0.1 : 0.42)})`; ctx.fillRect(0, 0, VW, VH); }

    ctx.restore();

    // dobový filtr
    if (era === 1) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(236,216,176,0.24)'; ctx.fillRect(0, 0, VW, VH);
      ctx.globalCompositeOperation = 'source-over';
    } else if (era === 2) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(214,222,214,0.18)'; ctx.fillRect(0, 0, VW, VH);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(228,234,240,0.18)'; ctx.fillRect(0, 0, VW, VH);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (grain) {
      // náhodný posun vzoru přes jeho transformaci – vyplní se jen obraz, ne okraj navíc
      const pat = grainPat || (grainPat = ctx.createPattern(grain, 'repeat'));
      if (pat.setTransform && groundMat) { grainMat.e = Math.floor(Math.random() * 160); grainMat.f = Math.floor(Math.random() * 160); pat.setTransform(grainMat); }
      ctx.globalAlpha = era === 1 ? 0.24 : era === 2 ? 0.18 : 0.1; ctx.fillStyle = pat; ctx.fillRect(0, 0, VW, VH);
      ctx.globalAlpha = 1;
    }
    // vinětace
    const vkey = VW + 'x' + VH + 'e' + era;
    if (vigKey !== vkey) {
      vigKey = vkey;
      vig = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
      vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, era === 1 ? 'rgba(30,15,0,0.38)' : era === 2 ? 'rgba(0,0,0,0.32)' : 'rgba(0,0,0,0.26)');
    }
    ctx.fillStyle = vig; ctx.fillRect(0, 0, VW, VH);
    const hu = (viewPlanes || []).reduce((m, s) => Math.max(m, hurt[s]), 0);
    if (hu > 0) { // zásah do vlastního letounu: zarudlé okraje
      const m = Math.max(VW, VH);
      const hgr = ctx.createRadialGradient(VW / 2, VH / 2, m * 0.32, VW / 2, VH / 2, m * 0.66);
      hgr.addColorStop(0, 'rgba(190,20,10,0)'); hgr.addColorStop(1, `rgba(190,20,10,${(hu * (calm ? 0.16 : 0.42)).toFixed(3)})`);
      ctx.fillStyle = hgr; ctx.fillRect(0, 0, VW, VH);
    }

    ctx.restore();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // Mlha při zemi: řídne do výšky a převalují se v ní chuchvalce. Kreslí se před krajinou, ale za letouny, aby v ní šlo bojovat.
  const FOG_TOP = 470;
  function drawFog() {
    const z = cam.zoom, top = sy(-FOG_TOP), ground = sy(10);
    if (top > VH) return;
    const gr = ctx.createLinearGradient(0, top, 0, ground);
    gr.addColorStop(0, 'rgba(214,220,221,0)'); gr.addColorStop(0.55, 'rgba(210,217,218,0.36)'); gr.addColorStop(1, 'rgba(206,213,214,0.72)');
    ctx.fillStyle = gr; ctx.fillRect(0, top, VW, VH - top);
    const puff = tintedPuff(214);
    for (const [k, LP, wide, high, alt, alpha, drift] of [[0.75, 1700, 900, 190, 210, 0.46, 9], [1, 1300, 760, 150, 90, 0.54, 16]]) {
      ctx.globalAlpha = alpha;
      const off = cam.ux * k, reach = VW / 2 / z + wide; // chuchvalec zůstává ve své dlaždici, kreslí se i ty, které do obrazu zasahují jen okrajem
      for (let n = Math.floor((off - reach) / LP); n * LP < off + reach; n++) {
        for (let i = 0; i < 3; i++) {
          const at = (i + 0.5) * LP / 3 + Math.sin(time * 0.05 * k + i * 2.1) * 60 + time * drift, x = n * LP - off + ((at % LP) + LP) % LP, y = sy(-alt - 46 * hash(i * 3.7 + LP) + Math.sin(time * 0.21 + i * 1.7) * 9);
          ctx.drawImage(puff, VW / 2 + (x - wide / 2) * z, y - high / 2 * z, wide * z, high * z);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // noc, bouře, mlha a zataženo: letoun na pozadí splývá
  const murky = () => !!(theme.night || theme.dark || themeName === 'fog');
  R.murky = murky;
  R.worldToScreen = (wx, wy) => ({ x: wsx(wx), y: sy(wy) + VT });
  R.time = () => time;
  R.clearFx = () => { parts = []; popups = []; chutes = []; trails.clear(); muzzle.clear(); engines.clear(); hurt.fill(0); stings = []; shake = 0; };
  R.emitSpawn = (x, y) => fx.ring(x, y, 60);
})();
