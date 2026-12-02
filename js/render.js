/* Dogfights – vykreslování světa: nebe, krajina, efekty */
(function () {
  const DF = window.DF;
  const { W, PLANES, terrain, dx, wrapX, clamp } = DF;
  const TAU = Math.PI * 2;

  const R = (DF.Render = {});
  let canvas, ctx, VW = 1280, VH = 720;
  const cam = { x: 0, y: -400, zoom: 1, shake: 0 };
  let theme = DF.THEMES.day, era = 1, time = 0, themeName = 'day';
  let objects = [], clouds = [], cloudSprites = [], grain = null, balloons = [];
  let parts = [];
  let ranges = [], groundPat = null, groundTile = null, groundKind = '';
  const pbuf = document.createElement('canvas'); const pg = pbuf.getContext('2d'); // buffer pro stínování letadel
  let flash = 0, nextFlash = 5;
  const rnd = DF.rng(99);

  R.cam = cam;
  const groundTiles = {};
  R.init = function (cv) {
    canvas = cv; ctx = cv.getContext('2d');
    makeCloudSprites();
    makeGrain();
    groundTiles.grass = DF.Paint.makeGroundTile(17, 'grass');
    groundTiles.snow = DF.Paint.makeGroundTile(23, 'snow');
    makePuff();
    makePlaneGrain();
    R.resize();
  };
  const MAX_PIXELS = 5.2e6; // ~1600×1000 při DPR 2 nebo 1920×1080 při DPR 1,6
  R.resize = function () {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (w * h))));
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    VW = w; VH = h; R.dpr = dpr;
  };
  R.size = () => ({ w: VW, h: VH });
  R.ctx = () => ctx;

  // ------------------------------------------------------------ příprava
  function makeCloudSprites() {
    cloudSprites = [];
    for (let tint = 0; tint < 2; tint++) for (let v = 0; v < 4; v++) cloudSprites.push(DF.Paint.makeCloud(500 + v * 13 + tint * 7, tint === 1));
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
  function tintedPuff(c) { // c: 0..255 šedá
    const k = c >> 3;
    if (puffCache[k]) return puffCache[k];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    g.drawImage(puffSpr, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = `rgb(${k * 8},${k * 8},${k * 8 + 2})`; g.fillRect(0, 0, 64, 64);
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

  function genObjects(e) {
    const r = DF.rng(e === 1 ? 4141 : e === 2 ? 8282 : 9393);
    const out = [];
    let x = 80;
    while (x < W - 100) {
      const roll = r();
      let o;
      if (e === 1) {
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
      out.push(o);
      x += (o.w || 160 + (o.n || 1) * 60) + 120 + r() * 380;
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
    objects = genObjects(eraNum);
    clouds = genClouds(theme.clouds);
    clouds.length = theme.clouds * 2;
    parts = [];
    balloons = [];
    buildRanges();
    groundKind = theme.snow ? 'snow' : 'grass';
    groundPat = ctx.createPattern(groundTiles[groundKind], 'repeat');
    flash = 0; nextFlash = 4;
  };

  // ------------------------------------------------------------ pomocné
  const sx = (wx) => (wx - cam.x) * cam.zoom + VW / 2;
  const sy = (wy) => (wy - cam.y) * cam.zoom + VH / 2;
  // světová x -> obrazovková s ohledem na zacyklení (nejkratší)
  const wsx = (wx) => dx(cam.x, wx) * cam.zoom + VW / 2;

  function hash(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  function skyGradient() {
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    const alt = clamp((-cam.y - 200) / 2400, 0, 1);
    const s = theme.sky;
    g.addColorStop(0, s[0]);
    g.addColorStop(0.55, s[1]);
    g.addColorStop(1, s[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    if (alt > 0 && !theme.night) { ctx.fillStyle = `rgba(10,20,45,${alt * 0.28})`; ctx.fillRect(0, 0, VW, VH); }
  }

  function drawCelestial() {
    const hy = sy(0) - 10 * cam.zoom; // horizont
    if (theme.stars) {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 140; i++) {
        const u = hash(i) * 3000, v = hash(i + 500);
        const x = ((u - cam.x * 0.02) % 3000 + 3000) % 3000 / 3000 * VW;
        const y = v * hy * 0.95 - cam.y * 0.01;
        ctx.globalAlpha = 0.35 + 0.65 * hash(i + 900) * (0.7 + 0.3 * Math.sin(time * (1 + hash(i)) + i));
        ctx.fillRect(x, y, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }
    if (theme.moon) {
      const mx = VW * 0.78 - cam.x * 0.01, my = Math.max(60, hy * 0.25);
      const g = ctx.createRadialGradient(mx, my, 10, mx, my, 120);
      g.addColorStop(0, 'rgba(220,230,255,0.4)'); g.addColorStop(1, 'rgba(220,230,255,0)');
      ctx.fillStyle = g; ctx.fillRect(mx - 120, my - 120, 240, 240);
      ctx.fillStyle = '#e8edf6'; ctx.beginPath(); ctx.arc(mx, my, 30, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(150,160,185,0.35)';
      for (const [ax, ay, ar] of [[-9, -6, 7], [8, 5, 9], [-4, 12, 4], [10, -12, 4]]) { ctx.beginPath(); ctx.arc(mx + ax, my + ay, ar, 0, TAU); ctx.fill(); }
    }
    if (theme.sun) {
      const sxp = VW * 0.25 - cam.x * 0.01;
      const syp = theme.sunLow ? hy - 70 - clamp(-cam.y * 0.02, 0, 50) : Math.max(70, hy * 0.2);
      const rr = theme.sunLow ? 190 : 150;
      const g = ctx.createRadialGradient(sxp, syp, 8, sxp, syp, rr);
      g.addColorStop(0, 'rgba(255,245,200,0.95)'); g.addColorStop(0.12, 'rgba(255,235,170,0.55)'); g.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = g; ctx.fillRect(sxp - rr, syp - rr, rr * 2, rr * 2);
      ctx.fillStyle = theme.sunLow ? '#ffd9a0' : '#fff7d6';
      ctx.beginPath(); ctx.arc(sxp, syp, theme.sunLow ? 34 : 26, 0, TAU); ctx.fill();
    }
  }

  // tiled parallax: items v [0,LP), jedna kopie dostatečně vlevo/vpravo
  function tiled(k, LP, fn) {
    const off = cam.x * k;
    const half = VW / 2 / cam.zoom;
    const base = Math.floor((off - half) / LP) - 0;
    for (let n = base; n * LP < off + half + LP; n++) fn(n * LP - off);
  }

  function layerY(kk, off) { return VH / 2 - cam.y * kk * cam.zoom + off * cam.zoom; }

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
    const key = era + '|' + themeName;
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
    const seed = era * 1000 + (snowy ? 50 : 0);
    const defs = [
      { k: 0.06, kk: 0.82, off: 60, o: { w: 4800, amp: 340, cells: 4, layers: 3, ridged: true, seed: seed + 1, hazeK: 0.18 + 0.4 * hz, layerHaze: 0.16, snowLine: snowy ? 0 : 0.55, treeLine: 0.18, depth: 320 } },
      { k: 0.14, kk: 0.88, off: 40, o: { w: 4000, amp: 180, cells: 4, layers: 3, seed: seed + 2, hazeK: 0.1 + 0.32 * hz, layerHaze: 0.14, snowLine: snowy ? 0 : 0.92, treeLine: 0.5, trees: 0.55, conifer: era !== 1 || snowy, depth: 300 } },
      { k: 0.32, kk: 0.93, off: 18, o: { w: 3400, amp: 74, cells: 4, layers: 2, seed: seed + 3, hazeK: 0.04 + 0.2 * hz, treeLine: 1.2, trees: 0.12, treeSize: 1.6, conifer: snowy, valley: 0.4, depth: 260 } },
    ];
    ranges = defs.map((d) => {
      const r = P.makeRange(Object.assign({ rock, grass, forest, snow, snowShade, haze, snowy, sun: -1 }, d.o));
      const c = r.canvas.getContext('2d').getImageData(Math.floor(r.canvas.width / 2), r.canvas.height - 1, 1, 1).data;
      return { k: d.k, kk: d.kk, off: d.off, r, fill: `rgb(${c[0]},${c[1]},${c[2]})` };
    });
    rangeCache.set(key, ranges);
    // omezená cache (každá scéna ~6 MiB bitmap) – nejstarší pryč
    while (rangeCache.size > 4) rangeCache.delete(rangeCache.keys().next().value);
  }

  function drawRange(L) {
    const z = cam.zoom, r = L.r;
    const yTop = layerY(L.kk, L.off) - r.base * z;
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
        for (let i = 0; i < 9; i++) {
          const u = ox + i * 450 + hash(i + 5) * 120;
          const bw = 18 + hash(i) * 30, bh = (20 + hash(i + 40) * 50) * (era === 3 && i % 3 === 0 ? tall : 1);
          const x = VW / 2 + u * cam.zoom;
          const y = layerY(0.88, 40) - 60 * cam.zoom;
          ctx.fillStyle = col;
          ctx.fillRect(x, y - bh * cam.zoom * 0.7, bw * cam.zoom, bh * cam.zoom);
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
          const y = layerY(0.9, 10) - 40 * cam.zoom;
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
      const off = (cam.x * c.k + time * c.d) ;
      const spr = cloudSprites[(theme.dark ? 4 : 0) + c.v];
      const wpx = 480 * c.sc * cam.zoom, hpx = 200 * c.sc * cam.zoom;
      for (let n = -1; n <= 2; n++) {
        const px = VW / 2 + ((c.u + n * LP - off) % (LP * 4)) * cam.zoom - (LP * cam.zoom);
        const xx = ((px % (LP * cam.zoom)) + LP * cam.zoom) % (LP * cam.zoom);
        for (let m = -1; m < Math.ceil(VW / (LP * cam.zoom)) + 1; m++) {
          const X = xx + m * LP * cam.zoom - wpx / 2;
          if (X > VW || X + wpx < 0) continue;
          const Y = layerY(0.7 + c.k * 0.5, c.y * 0.9) - hpx / 2;
          ctx.globalAlpha = (theme.night ? 0.28 : 0.85) * (behind ? 0.7 : 0.95);
          ctx.drawImage(spr, X, Y, wpx, hpx);
        }
        break;
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ země
  const PAL = {
    1: { top: ['#7d8a4a', '#9a9255', '#6e7a42', '#a39a5c', '#8a7a48'], soil: '#5a4630', deep: '#2b2118', grass: '#9fae5c', hedge: '#3f5226' },
    2: { top: ['#6f8a3f', '#8a9a48', '#a08f50', '#5f7c3a', '#9a8450'], soil: '#4f4030', deep: '#231b14', grass: '#9ab85a', hedge: '#355224' },
    3: { top: ['#6c9147', '#86a352', '#a7a35e', '#5d8743', '#93a15a'], soil: '#4d4335', deep: '#201b16', grass: '#93c25e', hedge: '#2f5126' },
    snow: { top: ['#e6edf3', '#dbe4ec', '#f1f5f8', '#d2dce6', '#e9eef1'], soil: '#a9b6c3', deep: '#5d6875', grass: '#ffffff', hedge: '#33452f', snow: true },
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

  const groundMat = typeof DOMMatrix !== 'undefined' ? new DOMMatrix() : null;
  function drawGround() {
    const pal = theme.snow ? PAL.snow : PAL[era];
    const zoom = cam.zoom;
    // při malém přiblížení stačí řidší vzorkování (na obrazovce ~12–16 px)
    const step = zoom < 0.5 ? 24 : 12;
    const half = VW / 2 / zoom + 40;
    const x0 = cam.x - half, x1 = cam.x + half;
    const top = sampleEdge(x0, x1, step);
    if (top > VH + 10) return; // země celá pod obrazem
    const yb = VH + 40;
    const top0 = Math.max(0, Math.floor(top) - 8);
    // základ půdy
    const gr = ctx.createLinearGradient(0, sy(-120), 0, sy(220));
    gr.addColorStop(0, pal.soil); gr.addColorStop(1, pal.deep);
    ctx.fillStyle = gr;
    edgePath(yb);
    ctx.fill();
    // pole v pruzích
    const seg = 170;
    const i0 = Math.floor(x0 / seg), i1 = Math.ceil(x1 / seg);
    for (let i = i0; i <= i1; i++) {
      const ia = ((i % Math.round(W / seg)) + Math.round(W / seg)) % Math.round(W / seg);
      const h = hash(ia);
      const w = seg * (0.75 + 0.5 * hash(ia + 7));
      const xa = i * seg, xb = xa + w;
      const dep = 30 + h * 34;
      ctx.fillStyle = pal.top[Math.floor(hash(ia + 3) * pal.top.length)];
      ctx.beginPath();
      ctx.moveTo(sx(xa), sy(terrain(xa)));
      for (let x = xa; x <= xb; x += step * 2) ctx.lineTo(sx(x), sy(terrain(x)));
      ctx.lineTo(sx(xb), sy(terrain(xb)));
      ctx.lineTo(sx(xb) - 10 * cam.zoom, sy(terrain(xb) + dep));
      ctx.lineTo(sx(xa) + 10 * cam.zoom, sy(terrain(xa) + dep));
      ctx.fill();
      // brázdy
      if (cam.zoom > 0.45) {
        ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.lineWidth = Math.max(1, cam.zoom);
        ctx.beginPath();
        const dir = h > 0.5 ? 1 : -1;
        for (let x = xa + 6; x < xb - 4; x += 9) {
          ctx.moveTo(sx(x), sy(terrain(x) + 2));
          ctx.lineTo(sx(x + dir * 12), sy(terrain(x) + dep * 0.9));
        }
        ctx.stroke();
      }
    }
    // hlubší vrstvy polí (perspektiva)
    for (let i = i0; i <= i1; i++) {
      const ia = ((i % Math.round(W / seg)) + Math.round(W / seg)) % Math.round(W / seg);
      const h = hash(ia);
      const w = seg * (0.75 + 0.5 * hash(ia + 7));
      const xa = i * seg + 20, xb = i * seg + w - 20;
      const dep = 30 + h * 34;
      for (let b = 0; b < 3; b++) {
        const y0 = dep + b * 46 + 4, y1 = y0 + 40 + b * 8;
        ctx.fillStyle = pal.top[Math.floor(hash(ia * 3 + b + 11) * pal.top.length)];
        ctx.globalAlpha = 0.55 - b * 0.1;
        ctx.beginPath();
        ctx.moveTo(sx(xa - b * 14), sy(terrain(xa) + y0));
        ctx.lineTo(sx(xb + b * 14), sy(terrain(xb) + y0));
        ctx.lineTo(sx(xb + b * 14 + 14), sy(terrain(xb) + y1));
        ctx.lineTo(sx(xa - b * 14 - 14), sy(terrain(xa) + y1));
        ctx.fill();
      }
      ctx.globalAlpha = 1;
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
      ctx.globalAlpha = pal.snow ? 0.7 : 0.85;
      ctx.fillStyle = groundPat; ctx.fillRect(0, top0, VW, VH - top0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      // světlo shora: horní okraj světlejší
      const lg = ctx.createLinearGradient(0, sy(-140), 0, sy(60));
      lg.addColorStop(0, pal.snow ? 'rgba(255,255,255,0.25)' : 'rgba(255,250,210,0.12)'); lg.addColorStop(1, 'rgba(0,0,0,0.18)');
      ctx.fillStyle = lg; ctx.fillRect(0, top0, VW, VH - top0);
      ctx.restore();
    }
    // horní hrana trávy + živé ploty
    ctx.strokeStyle = pal.grass; ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
    ctx.beginPath();
    for (let i = 0; i < edgeN; i++) { if (i) ctx.lineTo(edgeX[i], edgeY[i]); else ctx.moveTo(edgeX[i], edgeY[i]); }
    ctx.stroke();
    ctx.fillStyle = pal.hedge;
    for (let i = i0; i <= i1; i++) {
      const ia = ((i % Math.round(W / seg)) + Math.round(W / seg)) % Math.round(W / seg);
      if (hash(ia + 21) < 0.45) continue;
      const xa = i * seg;
      for (let x = xa; x < xa + 22; x += 5) {
        ctx.beginPath(); ctx.arc(sx(x), sy(terrain(x)), (3.5 + hash(x) * 3) * cam.zoom, Math.PI, 0); ctx.fill();
      }
      if (pal.snow) { // sněhové čepice na keřích
        ctx.fillStyle = '#f4f8fb';
        for (let x = xa; x < xa + 22; x += 5) { ctx.beginPath(); ctx.ellipse(sx(x) - 0.5 * cam.zoom, sy(terrain(x)) - (2.5 + hash(x) * 2.5) * cam.zoom, (2.6 + hash(x) * 2) * cam.zoom, 1.6 * cam.zoom, 0, 0, TAU); ctx.fill(); }
        ctx.fillStyle = pal.hedge;
      }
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
        ctx.fillStyle = night && hash(x + wx + wy) > 0.65 ? '#f2c76a' : '#2d2b2a';
        ctx.fillRect(X + wx * z, Y - (wy + 9) * z, 6 * z, 9 * z);
      }
    }
    ctx.fillStyle = '#3b2a22'; ctx.fillRect(X + w * 0.4 * z, Y - 16 * z, 9 * z, 16 * z);
  }

  function tree(x, h, col, bare) {
    const gy = terrain(x), X = sx(x), Y = sy(gy), z = cam.zoom;
    ctx.fillStyle = '#4a382a'; ctx.fillRect(X - 1.6 * z, Y - h * 0.5 * z, 3.2 * z, h * 0.5 * z);
    if (bare) {
      ctx.strokeStyle = '#3a2d24'; ctx.lineWidth = 1.6 * z;
      ctx.beginPath(); ctx.moveTo(X, Y - h * 0.4 * z); ctx.lineTo(X, Y - h * z);
      ctx.moveTo(X, Y - h * 0.6 * z); ctx.lineTo(X - 10 * z, Y - h * 0.85 * z); ctx.moveTo(X, Y - h * 0.5 * z); ctx.lineTo(X + 9 * z, Y - h * 0.75 * z);
      ctx.moveTo(X, Y - h * 0.8 * z); ctx.lineTo(X + 6 * z, Y - h * 0.98 * z);
      ctx.stroke();
      return;
    }
    ctx.fillStyle = col;
    for (const [ox, oy, r] of [[0, 0.62, 0.28], [-0.2, 0.5, 0.22], [0.2, 0.5, 0.22], [0, 0.82, 0.22]]) {
      ctx.beginPath(); ctx.arc(X + ox * h * 0.9 * z, Y - h * oy * z, r * h * z, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,200,0.12)';
    ctx.beginPath(); ctx.arc(X - h * 0.08 * z, Y - h * 0.7 * z, h * 0.14 * z, 0, TAU); ctx.fill();
    if (theme.snow) {
      ctx.fillStyle = 'rgba(244,248,252,0.92)';
      for (const [ox, oy, r] of [[0, 0.82, 0.2], [-0.2, 0.6, 0.15], [0.2, 0.6, 0.15]]) { ctx.beginPath(); ctx.ellipse(X + ox * h * 0.9 * z, Y - (oy + 0.08) * h * z, r * h * z, r * h * 0.45 * z, 0, 0, TAU); ctx.fill(); }
    }
  }

  function poplar(x, h) {
    const gy = terrain(x), X = sx(x), Y = sy(gy), z = cam.zoom;
    ctx.fillStyle = '#3b2e22'; ctx.fillRect(X - 1.2 * z, Y - 12 * z, 2.4 * z, 12 * z);
    ctx.fillStyle = '#4c6430';
    ctx.beginPath(); ctx.ellipse(X, Y - (12 + h * 0.5) * z, h * 0.13 * z, h * 0.5 * z, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(190,210,120,0.18)';
    ctx.beginPath(); ctx.ellipse(X - 1 * z, Y - (12 + h * 0.58) * z, h * 0.06 * z, h * 0.34 * z, 0, 0, TAU); ctx.fill();
  }

  function smokeStack(x, y, strength) {
    // animovaný kouř z komína (x,y obrazovkově)
    for (let i = 0; i < 6; i++) {
      const t = ((time * 0.35 + i / 6) % 1);
      const px = x + (t * 40 + Math.sin(t * 5 + i) * 5) * cam.zoom;
      const py = y - t * 110 * cam.zoom;
      ctx.fillStyle = `rgba(${60 + t * 60},${60 + t * 60},${62 + t * 60},${(1 - t) * 0.5 * strength})`;
      ctx.beginPath(); ctx.arc(px, py, (5 + t * 22) * cam.zoom, 0, TAU); ctx.fill();
    }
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
      case 'poplar': for (let i = 0; i < o.n; i++) poplar(x + i * 34, 90 + hash(x + i) * 40); break;
      case 'deadtree': for (let i = 0; i < o.n; i++) tree(x + i * 60, 60 + hash(x + i) * 30, '#333', true); break;
      case 'tree': for (let i = 0; i < o.n; i++) tree(x + i * 46, 48 + hash(x + i) * 40, hash(x + i * 3) > 0.5 ? '#3f6228' : '#4d7030'); break;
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
          const w = 44 + hash(x + i) * 40, h = 40 + hash(x + i * 2) * 70;
          const cols = ['#cdbfa3', '#b8a98c', '#a59a86', '#d7ccb2'];
          house(x + i * 74, w, h, cols[(i + Math.floor(o.s * 4)) % 4], ['#7a3b2c', '#5b4636', '#4a4a4f'][i % 3], hash(x + i * 5) > 0.72);
        }
        if (o.s > 0.5) smokeStack(sx(x + 100), sy(terrain(x + 100) - 60), 0.8);
        break;
      }
      case 'ruins': for (let i = 0; i < o.n; i++) { house(x + i * 62, 40 + hash(x + i) * 20, 28 + hash(x + i * 3) * 40, '#9c917c', '#333', true); } smokeStack(sx(x + 30), sy(terrain(x + 30) - 40), 1); smokeStack(sx(x + 90), sy(terrain(x + 90) - 30), 0.7); break;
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
      case 'bunker': { const X = sx(x), Y = sy(terrain(x + 30)); ctx.fillStyle = '#7d8077'; ctx.beginPath(); ctx.moveTo(X, Y + 2); ctx.lineTo(X + 8 * z, Y - 22 * z); ctx.lineTo(X + 62 * z, Y - 22 * z); ctx.lineTo(X + 72 * z, Y + 2); ctx.fill(); ctx.fillStyle = '#25262a'; ctx.fillRect(X + 22 * z, Y - 17 * z, 28 * z, 5 * z); break; }
      case 'tanks': for (let i = 0; i < o.n; i++) { const wx = x + i * 56; const X = sx(wx), Y = sy(terrain(wx)); ctx.fillStyle = '#5c6048'; ctx.fillRect(X, Y - 9 * z, 40 * z, 9 * z); ctx.fillRect(X + 9 * z, Y - 16 * z, 20 * z, 8 * z); ctx.fillRect(X + 28 * z, Y - 14 * z, 22 * z, 2.5 * z); ctx.fillStyle = '#2a2a2a'; ctx.fillRect(X - 2 * z, Y - 6 * z, 44 * z, 6 * z); ctx.fillStyle = '#444'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(X + (4 + k * 8) * z, Y - 3 * z, 2.6 * z, 0, TAU); ctx.fill(); } } break;
      case 'radar': { const X = sx(x), Y = sy(terrain(x)); ctx.strokeStyle = '#444'; ctx.lineWidth = 2.5 * z; ctx.beginPath(); ctx.moveTo(X - 10 * z, Y); ctx.lineTo(X, Y - 70 * z); ctx.lineTo(X + 10 * z, Y); ctx.moveTo(X - 6 * z, Y - 30 * z); ctx.lineTo(X + 6 * z, Y - 30 * z); ctx.stroke(); ctx.save(); ctx.translate(X, Y - 74 * z); ctx.rotate(Math.sin(time) * 0.4); ctx.strokeStyle = '#666'; ctx.strokeRect(-14 * z, -6 * z, 28 * z, 12 * z); ctx.restore(); break; }
      case 'city': {
        for (let i = 0; i < o.n; i++) {
          const wx = x + i * 70, w = 50 + hash(x + i) * 22, h = 70 + hash(x + i * 2) * 140;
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
      if (b.kind === 'hangar') {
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
      flag(L + w + 6 * z, Y, z, b.side);
      // ukazatel poškození
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 30 * z, Y - h - 30 * z, 60 * z, 4 * z);
      ctx.fillStyle = b.hp / b.maxhp > 0.5 ? '#d9a63a' : '#c9422f'; ctx.fillRect(X - 30 * z, Y - h - 30 * z, 60 * z * (b.hp / b.maxhp), 4 * z);
    }
  }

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
    for (let i = 0; i < 16 * s; i++) { const a = Math.random() * TAU, v = (30 + Math.random() * 110) * s; fx.fire(x, y, Math.cos(a) * v, Math.sin(a) * v - 20, (14 + Math.random() * 16) * s, 0.5 + Math.random() * 0.5); }
    for (let i = 0; i < 12 * s; i++) { const a = Math.random() * TAU, v = 20 + Math.random() * 70; fx.smoke(x, y, Math.cos(a) * v, Math.sin(a) * v - 30, (14 + Math.random() * 16) * s, 1.6 + Math.random() * 1.6, 1); }
    for (let i = 0; i < 10 * s; i++) { const a = Math.random() * TAU, v = 90 + Math.random() * 220; fx.debris(x, y, Math.cos(a) * v, Math.sin(a) * v - 90, 0.9 + Math.random() * 0.9); }
    cam.shake = Math.max(cam.shake, Math.min(14, 5 * s));
  }

  function vol(x, y) { const d = Math.hypot(dx(cam.x, x), y - cam.y); return clamp(1 - d / 2400, 0, 1); }

  R.consumeEvents = function (g, viewSlots) {
    const A = DF.Audio;
    const evs = g.events; g.events = [];
    const mine = (e) => e.slot != null && e.slot >= 0 && viewSlots && viewSlots.includes(e.slot);
    for (const e of evs) {
      const v = vol(e.x, e.y);
      switch (e.k) {
        case 'missile': fx.flash(e.x, e.y, 14); if (v > 0.02) A.missile(mine(e) ? 1 : v); break;
        case 'flare': if (v > 0.02) A.flare(mine(e) ? 1 : v); break;
        case 'flip': if (mine(e)) A.flip(); break;
        case 'pickup': fx.ring(e.x, e.y, 50); if (mine(e)) A.pickup(); break;
        case 'baseDown': explosion(e.x, e.y - 20, 1.6); A.baseDown(Math.max(0.3, v)); break;
        case 'shot': fx.flash(e.x, e.y, 9); if (Math.random() < 0.5) fx.spark(e.x, e.y, 0, 0, 0.1); if (v > 0.02) A.shot(v); break;
        case 'flak': fx.smoke(e.x, e.y, 0, -20, 5, 0.6, 0.6); if (v > 0.02) A.flak(v); break;
        case 'hit': for (let i = 0; i < 3; i++) fx.spark(e.x, e.y, (Math.random() - 0.5) * 220, (Math.random() - 0.5) * 220, 0.3); if (v > 0.05) A.hit(v); break;
        case 'dust': fx.dust(e.x, e.y); break;
        case 'boom': explosion(e.x, e.y, e.s || 1); A.boom(e.s || 1, v); break;
        case 'bomb': A.bomb(); break;
        case 'down': {
          A.down(v);
          // odlétající kusy potahu a křídel v barvách letounu
          const p = g.planes && g.planes.find((q) => q.id === e.id);
          const sp = p && PLANES[p.type];
          if (sp) for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, sv = 60 + Math.random() * 140; addPart({ k: 'debris', x: e.x, y: e.y, vx: Math.cos(a) * sv + (p.vx || 0) * 0.4, vy: Math.sin(a) * sv - 60, life: 1.8 + Math.random(), max: 2.6, size: 4 + Math.random() * 5, rot: Math.random() * 6, col: i % 2 ? sp.wing : sp.body, smoke: i < 2 }); }
          fx.flash(e.x, e.y, 40);
          break;
        }
        case 'respawn': fx.ring(e.x, e.y, 60); break;
        case 'ace': fx.ring(e.x, e.y, 46); if (mine(e) && A.ace) A.ace(e.ace); break;
        case 'life': fx.ring(e.x, e.y, 80); if (mine(e)) A.pickup(); break;
      }
    }
  };

  R.updateFx = function (g, dt) {
    time += dt;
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
      if (t.gone || Math.abs(dx(cam.x, t.x)) > VW / cam.zoom + 200) continue;
      const frac = t.hp / t.maxhp;
      const spread = (t.w || 60) * 0.4;
      if (t.dead && t.kind !== 'train') { // hořící padající vrak
        if (Math.random() < dt * 50) fx.fire(t.x + (Math.random() - 0.5) * spread, t.y + (Math.random() - 0.5) * 20, 0, -40, 12 + Math.random() * 14, 0.6);
        if (Math.random() < dt * 40) fx.smoke(t.x + (Math.random() - 0.5) * spread, t.y, 0, -40, 14 + Math.random() * 10, 2.2, 1);
      } else if (t.dead) {
        if (Math.random() < dt * 12) fx.smoke(t.x + (Math.random() - 0.5) * spread * 2, t.y - 20, 6, -30, 12, 2.6, 1);
        if (Math.random() < dt * 6) fx.fire(t.x + (Math.random() - 0.5) * spread * 2, t.y - 12, 0, -25, 9, 0.5);
      } else if (frac < 0.6 && Math.random() < dt * (frac < 0.3 ? 16 : 6)) fx.smoke(t.x + (Math.random() - 0.5) * spread, t.y - (t.kind === 'train' ? 25 : 0), 4, -26, 9, 2, 0.8);
      if (t.kind === 'train' && !t.dead && era !== 3 && Math.random() < dt * 9) { // pára z lokomotivy
        const lx = t.x + t.dir * (t.w / 2 - 30);
        fx.smoke(lx, terrain(lx) - 44, -t.dir * 20, -40, 7, 1.6, -0.6);
      }
    }
    for (const m of g.missiles || []) {
      // stopa: vlákno světlého kouře za raketou
      const n = Math.ceil(dt * 70);
      for (let i = 0; i < n; i++) {
        const back = (i / n) * m.v * dt;
        fx.smoke(m.x - Math.cos(m.a) * (8 + back), m.y - Math.sin(m.a) * (8 + back), (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 3 + Math.random() * 2, 1.6 + Math.random() * 0.6, -1);
      }
    }
    for (const f of g.flares || []) {
      if (Math.random() < dt * 40) fx.smoke(f.x, f.y, 0, -8, 3.5, 1.0, -0.8);
    }
    for (const b of g.bases || []) {
      if (Math.abs(dx(cam.x, b.x)) > VW / cam.zoom) continue;
      const frac = b.hp / b.maxhp;
      if (b.dead) { if (Math.random() < dt * 14) fx.smoke(b.x + (Math.random() - 0.5) * b.w * 0.6, b.y - 10, 6, -30, 10 + Math.random() * 8, 2.6, 1); if (Math.random() < dt * 8) fx.fire(b.x + (Math.random() - 0.5) * b.w * 0.5, b.y - 6, 0, -25, 8, 0.5); }
      else if (frac < 0.6 && Math.random() < dt * (frac < 0.3 ? 14 : 6)) fx.smoke(b.x + (Math.random() - 0.5) * b.w * 0.6, b.y - b.h * 0.6, 4, -26, 8, 2, 0.8);
    }
    const sub = dt;
    for (const p of parts) {
      p.life -= sub;
      p.x = wrapX(p.x + p.vx * sub); p.y += p.vy * sub;
      if (p.k === 'debris') { p.vy += 380 * sub; p.rot += sub * 8; if (p.smoke && Math.random() < sub * 30) fx.smoke(p.x, p.y, 0, -10, 4, 0.9, 1); }
      else if (p.k === 'smoke') { p.vx *= 1 - 0.7 * sub; p.vy -= 18 * sub; p.size += 11 * sub; }
      else if (p.k === 'fire') { p.vx *= 1 - 1.5 * sub; p.vy *= 1 - 1.5 * sub; p.size *= 1 - 0.7 * sub; }
      else if (p.k === 'dust') { p.vy += 60 * sub; }
    }
    parts = parts.filter((p) => p.life > 0);
    cam.shake *= Math.pow(0.02, dt);
    // blesky
    if (themeName === 'storm') {
      nextFlash -= dt;
      if (nextFlash <= 0) { flash = 1; nextFlash = 3 + Math.random() * 6; }
      flash = Math.max(0, flash - dt * 2.5);
    }
  };

  function drawSmokeParts() {
    for (const p of parts) {
      if (p.k !== 'smoke' && p.k !== 'dust') continue;
      const dd = dx(cam.x, p.x);
      const X = sx(cam.x + dd), Y = sy(p.y), t = p.life / p.max;
      const r = p.size * cam.zoom;
      if (X < -r || X > VW + r || Y < -r || Y > VH + r) continue;
      const c = p.k === 'dust' ? 130 : Math.round(120 - p.dark * 95);
      ctx.globalAlpha = t * (p.k === 'dust' ? 0.55 : 0.5 + p.dark * 0.15);
      ctx.drawImage(tintedPuff(c), X - r, Y - r, r * 2, r * 2);
      continue;
    }
    ctx.globalAlpha = 1;
  }

  function drawEmissive(g) {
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
      else { grd.addColorStop(0, 'rgba(255,230,120,0)'); grd.addColorStop(1, 'rgba(255,255,190,1)'); ctx.lineWidth = Math.max(1.6, 2.2 * cam.zoom); }
      ctx.strokeStyle = grd; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(X, Y); ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      if (p.k !== 'fire' && p.k !== 'flash' && p.k !== 'spark' && p.k !== 'ring') continue;
      const dd = dx(cam.x, p.x);
      const X = sx(cam.x + dd), Y = sy(p.y), t = p.life / p.max, r = p.size * cam.zoom;
      if (X < -r - 80 || X > VW + r + 80 || Y < -r - 80 || Y > VH + r + 80) continue;
      if (p.k === 'ring') { ctx.strokeStyle = `rgba(255,200,120,${t * 0.5})`; ctx.lineWidth = 3 * cam.zoom; ctx.beginPath(); ctx.arc(X, Y, r * (1 - t), 0, TAU); ctx.stroke(); continue; }
      if (p.k === 'spark') { ctx.fillStyle = `rgba(255,220,140,${t})`; ctx.fillRect(X, Y, 2, 2); continue; }
      const g2 = ctx.createRadialGradient(X, Y, 0, X, Y, Math.max(1, r));
      if (p.k === 'flash') { g2.addColorStop(0, `rgba(255,255,230,${t})`); g2.addColorStop(1, 'rgba(255,200,100,0)'); }
      else { g2.addColorStop(0, `rgba(255,${Math.round(160 + 80 * t)},${Math.round(60 * t)},${t * 0.85})`); g2.addColorStop(1, 'rgba(255,60,0,0)'); }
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
    pg.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 3 * scale; ctx.shadowOffsetY = 2 * scale;
    ctx.drawImage(pbuf, 0, 0, S, S, X - S / 2 / dpr, Y - S / 2 / dpr, S / dpr, S / dpr);
    ctx.restore();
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

  // ------------------------------------------------------------ cíle misí: balón, vzducholoď / AWACS, vlak
  function drawTargets(g) {
    for (const t of g.targets || []) {
      if (t.gone) continue;
      const dd = dx(cam.x, t.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + (t.w || 100)) continue;
      const z = cam.zoom, X = sx(cam.x + dd), Y = sy(t.y);
      ctx.save();
      if (t.kind === 'balloon') {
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
      } else if (t.kind === 'train') {
        const w = t.w, cars = 4, cw = w / cars;
        for (let i = 0; i < cars; i++) {
          // každý vagón sedí na terénu
          const cx = t.x + (t.dir > 0 ? 1 : -1) * (w / 2 - cw / 2 - i * cw);
          const cdd = dx(cam.x, cx);
          const CX = sx(cam.x + cdd), CY = sy(terrain(cx));
          const ang = Math.atan2(terrain(cx + 10) - terrain(cx - 10), 20);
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
            if (!dead) { ctx.save(); ctx.translate(0, -24); ctx.rotate(-1.0); ctx.fillStyle = '#222'; ctx.fillRect(0, -1.5, 22, 3); ctx.restore(); }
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
      // ukazatel poškození
      if (!t.dead && t.hp < t.maxhp) {
        const top = t.kind === 'train' ? Y - 60 * z : Y - ((t.h || 90) * 0.5 + 26) * z;
        ctx.setTransform(R.dpr || 1, 0, 0, R.dpr || 1, 0, 0);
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
      const x = (u + Math.sin(time * 0.8 + i) * 18 - cam.x * 0.15 * d * cam.zoom - t * (theme.snowfall ? 260 : 60) + VW * 40) % VW;
      const y = (v + t * VH * 1.2 - cam.y * 0.15 * d * cam.zoom + VH * 40) % VH;
      const r = d * (theme.snowfall ? 1.8 : 1.4);
      ctx.fillRect(x, y, r, r);
    }
  }

  // ------------------------------------------------------------ kamera a hlavní kreslení
  R.setCamera = function (tx, ty, zoom, dt) {
    const k = 1 - Math.pow(0.0008, dt);
    cam.x = wrapX(cam.x + dx(cam.x, tx) * k);
    cam.y += (ty - cam.y) * k;
    cam.zoom += (zoom - cam.zoom) * (1 - Math.pow(0.02, dt));
  };
  R.snapCamera = function (tx, ty, zoom) { cam.x = tx; cam.y = ty; cam.zoom = zoom; };

  R.baseZoom = () => clamp(VH / 560, 0.6, 1.8);

  function drawRain() {
    ctx.strokeStyle = 'rgba(190,205,220,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 160; i++) {
      const u = hash(i) * VW, v = hash(i + 91) * VH;
      const t = (time * 1.8 + hash(i + 3)) % 1;
      const x = (u - t * 90 + VW * 2) % VW, y = (v + t * VH * 1.3) % VH;
      ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 20);
    }
    ctx.stroke();
  }

  let grainPat = null, vig = null, vigKey = '';
  const grainMat = typeof DOMMatrix !== 'undefined' ? new DOMMatrix() : null;
  R.draw = function (g, viewPlanes) {
    const dpr = R.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sk = cam.shake;
    ctx.save();
    if (sk > 0.3) ctx.translate((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk);

    skyGradient();
    drawCelestial();
    drawClouds(false);
    drawFarLayers();
    // opar u horizontu
    const hy = layerY(0.9, 0);
    const hg = ctx.createLinearGradient(0, hy - 120 * cam.zoom, 0, hy + 30 * cam.zoom);
    hg.addColorStop(0, 'rgba(255,255,255,0)');
    const hc = theme.sky[2];
    hg.addColorStop(1, hc + Math.round(theme.haze * 140).toString(16).padStart(2, '0'));
    ctx.fillStyle = hg; ctx.fillRect(0, hy - 120 * cam.zoom, VW, 150 * cam.zoom);
    drawClouds(true);
    drawGround();
    drawObjects();
    drawTurrets(g);
    drawBases(g);
    drawTargets(g);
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

    drawSmokeParts();
    drawAceSmoke(g);

    // letadla
    for (const p of g.planes) {
      if (p.st === 'gone') continue;
      const dd = dx(cam.x, p.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + 120) continue;
      if (p.inv > 0 && Math.floor(time * 14) % 2 === 0) continue;
      let fs = p.fs;
      if (p.man && p.man.k === 4) fs = Math.cos(p.man.t * 14) * (p.f || 1); // výkrut: rychlé točení kolem osy
      drawLitPlane({ type: p.type, x: 0, y: 0, a: p.a, fs, id: p.id, thr: p.st === 'fly' ? p.thr : 0, ab: p.st === 'fly' && p.ab, missiles: p.missiles }, sx(cam.x + dd), sy(p.y), cam.zoom);
      ctx.save();
      ctx.translate(sx(cam.x + dd), sy(p.y)); ctx.scale(cam.zoom, cam.zoom);
      if (p.hitT > 0) {
        ctx.globalAlpha = Math.min(0.6, p.hitT * 3);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, PLANES[p.type].r * 1.1, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    // světelný tón (noc, bouře, soumrak)
    const L = theme.light;
    if (L < 0.98) {
      ctx.globalCompositeOperation = 'multiply';
      const tint = theme.night ? '40,55,100' : themeName === 'dusk' || themeName === 'sunset' ? '255,170,130' : '150,160,170';
      ctx.fillStyle = `rgba(${tint},${(1 - L) * (theme.night ? 1.1 : 0.9)})`;
      ctx.fillRect(0, 0, VW, VH);
      ctx.globalCompositeOperation = 'source-over';
    }

    drawEmissive(g);
    drawLocks(g, viewPlanes);
    if (theme.rain) drawRain();
    if (theme.snow) drawSnow();
    if (flash > 0) { ctx.fillStyle = `rgba(220,230,255,${flash * 0.55})`; ctx.fillRect(0, 0, VW, VH); }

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
      ctx.globalAlpha = era === 1 ? 0.4 : era === 2 ? 0.28 : 0.12; ctx.fillStyle = pat; ctx.fillRect(0, 0, VW, VH);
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
    if (era === 1) { // jemné škrábance filmu
      ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
      if (Math.random() < 0.25) { const x = Math.random() * VW; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (Math.random() - 0.5) * 6, VH); ctx.stroke(); }
    }
  };

  R.worldToScreen = (wx, wy) => ({ x: wsx(wx), y: sy(wy) });
  R.time = () => time;
  R.clearFx = () => { parts = []; };
  R.emitSpawn = (x, y) => fx.ring(x, y, 60);
})();
