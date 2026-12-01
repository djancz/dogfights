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
  let flash = 0, nextFlash = 5;
  const rnd = DF.rng(99);

  R.cam = cam;
  R.init = function (cv) {
    canvas = cv; ctx = cv.getContext('2d');
    makeCloudSprites();
    makeGrain();
    makePuff();
    R.resize();
  };
  R.resize = function () {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    VW = w; VH = h; R.dpr = dpr;
  };
  R.size = () => ({ w: VW, h: VH });
  R.ctx = () => ctx;

  // ------------------------------------------------------------ příprava
  function makeCloudSprites() {
    cloudSprites = [];
    for (let tint = 0; tint < 2; tint++) {
      for (let v = 0; v < 4; v++) {
        const c = document.createElement('canvas');
        c.width = 420; c.height = 170;
        const g = c.getContext('2d');
        const r = DF.rng(500 + v * 13 + tint);
        const puffs = 11 + Math.floor(r() * 6);
        for (let i = 0; i < puffs; i++) {
          const t = i / (puffs - 1);
          const px = 60 + t * 300 + (r() - 0.5) * 30;
          const py = 112 - Math.sin(t * Math.PI) * (30 + r() * 20) + (r() - 0.5) * 12;
          const pr = 26 + Math.sin(t * Math.PI) * 26 + r() * 14;
          const gr = g.createRadialGradient(px - pr * 0.25, py - pr * 0.3, pr * 0.1, px, py, pr);
          if (tint === 0) { gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.7, 'rgba(228,236,242,0.85)'); gr.addColorStop(1, 'rgba(200,214,224,0)'); }
          else { gr.addColorStop(0, 'rgba(150,158,164,0.95)'); gr.addColorStop(0.7, 'rgba(110,119,126,0.85)'); gr.addColorStop(1, 'rgba(80,88,96,0)'); }
          g.fillStyle = gr; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
        }
        cloudSprites.push(c);
      }
    }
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
    const r = DF.rng(e === 1 ? 4141 : 8282);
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
    if (era === 1) {
      const r = DF.rng(777);
      for (let i = 0; i < 6; i++) balloons.push({ x: r() * W, y: -520 - r() * 380 });
    }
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

  function drawFarLayers() {
    const haze = theme.sky[2];
    const hz = theme.haze;
    const g1 = theme.night ? '#0e1830' : era === 1 ? '#8e9aa0' : '#7b8c98';
    const g2 = theme.night ? '#0a1224' : era === 1 ? '#74846a' : '#667a62';
    const g3 = theme.night ? '#070d1a' : era === 1 ? '#52633f' : '#4a5d3e';
    hills(0.06, 0.82, 5200, 60, 150, mix(hex(g1), hex(haze), hz * 0.8), [[1, 60, 0.3], [3, 38, 1.7], [7, 14, 0.2], [13, 7, 2.2]]);
    hills(0.14, 0.88, 4100, 40, 80, mix(hex(g2), hex(haze), hz * 0.55), [[1, 36, 2.1], [4, 22, 0.5], [9, 10, 1.0], [19, 4, 0.3]]);
    // vzdálená města / siluety / požáry
    if (era === 2) {
      tiled(0.2, 4100, (ox) => {
        for (let i = 0; i < 9; i++) {
          const u = ox + i * 450 + hash(i + 5) * 120;
          const bw = 18 + hash(i) * 30, bh = 20 + hash(i + 40) * 50;
          const x = VW / 2 + u * cam.zoom;
          const y = layerY(0.88, 40) - 90 * cam.zoom;
          ctx.fillStyle = mix(hex(g2), hex(haze), hz * 0.45);
          ctx.fillRect(x, y - bh * cam.zoom * 0.7, bw * cam.zoom, bh * cam.zoom);
        }
      });
    }
    hills(0.32, 0.93, 3500, 18, 40, mix(hex(g3), hex(haze), hz * 0.3), [[1, 14, 0.9], [5, 10, 2.2], [11, 5, 1.1], [23, 3, 0.2]], true);
    // záblesky děl na horizontu
    if (theme.night || themeName === 'dusk' || themeName === 'storm' || themeName === 'sunset' || era === 1) {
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
      const wpx = 420 * c.sc * cam.zoom, hpx = 170 * c.sc * cam.zoom;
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
  };

  function drawGround() {
    const pal = PAL[era];
    const half = VW / 2 / cam.zoom + 40;
    const x0 = cam.x - half, x1 = cam.x + half;
    const yb = cam.y + VH / 2 / cam.zoom + 40;
    const step = 12;
    // základ půdy
    const gr = ctx.createLinearGradient(0, sy(-120), 0, sy(220));
    gr.addColorStop(0, pal.soil); gr.addColorStop(1, pal.deep);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(sx(x0), sy(yb));
    for (let x = x0; x <= x1 + step; x += step) ctx.lineTo(sx(x), sy(terrain(x)));
    ctx.lineTo(sx(x1 + step), sy(yb));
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
      for (let x = xa; x <= xb; x += step) ctx.lineTo(sx(x), sy(terrain(x)));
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
    // horní hrana trávy + živé ploty
    ctx.strokeStyle = pal.grass; ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
    ctx.beginPath();
    for (let x = x0; x <= x1 + step; x += step) { const px = sx(x), py = sy(terrain(x)); if (x === x0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
    ctx.stroke();
    ctx.fillStyle = pal.hedge;
    for (let i = i0; i <= i1; i++) {
      const ia = ((i % Math.round(W / seg)) + Math.round(W / seg)) % Math.round(W / seg);
      if (hash(ia + 21) < 0.45) continue;
      const xa = i * seg;
      for (let x = xa; x < xa + 22; x += 5) {
        ctx.beginPath(); ctx.arc(sx(x), sy(terrain(x)), (3.5 + hash(x) * 3) * cam.zoom, Math.PI, 0); ctx.fill();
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
      const dd = dx(cam.x, t.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + 60) continue;
      const X = sx(cam.x + dd), Y = sy(t.y), z = cam.zoom;
      ctx.fillStyle = '#4a4638'; ctx.beginPath(); ctx.ellipse(X, Y, 22 * z, 9 * z, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#6a6552'; ctx.fillRect(X - 9 * z, Y - 12 * z, 18 * z, 10 * z);
      ctx.save(); ctx.translate(X, Y - 12 * z); ctx.rotate(t.ang < -3 ? -1 : t.ang);
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(0, -1.6 * z, 30 * z, 3.2 * z); ctx.restore();
      ctx.fillStyle = '#c43'; ctx.fillRect(X - 10 * z, Y - 22 * z, 20 * z * (t.hp / 7), 2.4 * z);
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

  R.consumeEvents = function (g) {
    const A = DF.Audio;
    const evs = g.events; g.events = [];
    for (const e of evs) {
      const v = vol(e.x, e.y);
      switch (e.k) {
        case 'shot': fx.flash(e.x, e.y, 9); if (Math.random() < 0.5) fx.spark(e.x, e.y, 0, 0, 0.1); if (v > 0.02) A.shot(v); break;
        case 'flak': fx.smoke(e.x, e.y, 0, -20, 5, 0.6, 0.6); if (v > 0.02) A.flak(v); break;
        case 'hit': for (let i = 0; i < 3; i++) fx.spark(e.x, e.y, (Math.random() - 0.5) * 220, (Math.random() - 0.5) * 220, 0.3); if (v > 0.05) A.hit(v); break;
        case 'dust': fx.dust(e.x, e.y); break;
        case 'boom': explosion(e.x, e.y, e.s || 1); A.boom(e.s || 1, v); break;
        case 'bomb': A.bomb(); break;
        case 'down': A.down(v); break;
        case 'respawn': fx.ring(e.x, e.y, 60); break;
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
    const sub = dt;
    for (const p of parts) {
      p.life -= sub;
      p.x = wrapX(p.x + p.vx * sub); p.y += p.vy * sub;
      if (p.k === 'debris') { p.vy += 380 * sub; p.rot += sub * 8; }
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
      const len = 0.045;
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
      ctx.save(); ctx.translate(X, Y); ctx.rotate(p.rot); ctx.fillStyle = '#2b2622'; ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size); ctx.restore();
    }
    // bomby
    for (const b of g.bombs) {
      const dd = dx(cam.x, b.x), X = sx(cam.x + dd), Y = sy(b.y);
      ctx.save(); ctx.translate(X, Y); ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.scale(cam.zoom, cam.zoom);
      ctx.fillStyle = '#2f3330'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#6a6e68'; ctx.fillRect(-9, -3, 3, 6); ctx.restore();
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

    // letadla
    for (const p of g.planes) {
      if (p.st === 'gone') continue;
      const dd = dx(cam.x, p.x);
      if (Math.abs(dd) > VW / 2 / cam.zoom + 120) continue;
      if (p.inv > 0 && Math.floor(time * 14) % 2 === 0) continue;
      ctx.save();
      ctx.translate(sx(cam.x + dd), sy(p.y)); ctx.scale(cam.zoom, cam.zoom);
      DF.drawPlane(ctx, { type: p.type, x: 0, y: 0, a: p.a, fs: p.fs, id: p.id }, time);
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
    if (theme.rain) drawRain();
    if (flash > 0) { ctx.fillStyle = `rgba(220,230,255,${flash * 0.55})`; ctx.fillRect(0, 0, VW, VH); }

    ctx.restore();

    // dobový filtr
    if (era === 1) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(232,208,160,0.5)'; ctx.fillRect(0, 0, VW, VH);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = 'rgba(205,215,205,0.35)'; ctx.fillRect(0, 0, VW, VH);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (grain) {
      const pat = ctx.createPattern(grain, 'repeat');
      ctx.save(); ctx.translate(Math.floor(Math.random() * 160), Math.floor(Math.random() * 160));
      ctx.globalAlpha = era === 1 ? 0.9 : 0.55; ctx.fillStyle = pat; ctx.fillRect(-160, -160, VW + 320, VH + 320); ctx.restore();
      ctx.globalAlpha = 1;
    }
    // vinětace
    const vg = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, era === 1 ? 'rgba(30,15,0,0.55)' : 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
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
