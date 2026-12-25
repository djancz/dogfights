/* Dogfights – kresba pozemních cílů: vozidla kolony, čtvrti města a sestřelený letec. Počátek je na zemi, +x vpřed, y nahoru záporné. */
(function () {
  const DF = window.DF;
  const TAU = Math.PI * 2;
  // barvy vozidel podle éry a strany: korba, plachta, tmavé díly
  const COL = {
    1: [['#6b6a43', '#b3a778', '#3f3c28'], ['#5a5f5c', '#8d8a78', '#33373a']],
    2: [['#59623c', '#7f7a52', '#363b26'], ['#6a6b5c', '#575b50', '#383a34']],
    3: [['#8a7f5e', '#9c9170', '#4a4534'], ['#4f5a40', '#5e6a4a', '#2f3627']],
  };

  // o: { era, kind: 'truck' | 'tank', side, id, time, moving, dead, snow, gun: úhel děla vůči vozidlu | null }
  DF.drawVehicle = function (g, o) {
    const [body, cloth, dark] = o.dead ? ['#2c2723', '#241f1c', '#171412'] : COL[o.era][o.side ? 1 : 0];
    const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
    const spin = o.moving ? o.time * 9 : 0, bob = o.moving ? Math.sin(o.time * 17 + o.id) * 0.5 : 0;
    const wheel = (x, r, spoke) => {
      g.fillStyle = '#17171a'; g.beginPath(); g.arc(x, -r, r, 0, TAU); g.fill();
      g.fillStyle = o.dead ? '#2a2623' : spoke ? '#8b7448' : '#5b5b56'; g.beginPath(); g.arc(x, -r, r * 0.5, 0, TAU); g.fill();
      if (spoke) { g.strokeStyle = '#8b7448'; g.lineWidth = 1; g.beginPath(); for (let k = 0; k < 3; k++) { const a = spin + k * TAU / 6; g.moveTo(x - Math.cos(a) * r * 0.85, -r - Math.sin(a) * r * 0.85); g.lineTo(x + Math.cos(a) * r * 0.85, -r + Math.sin(a) * r * 0.85); } g.stroke(); }
    };
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(0, 1, 25, 3, 0, 0, TAU); g.fill();
    g.save(); g.translate(0, bob);
    if (o.kind === 'tank') {
      if (o.era === 1) { // kosočtverec s dělem v boku
        poly(body, -24, -8, -15, -20, 13, -20, 25, -11, 18, -1, -17, -1);
        g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.moveTo(-24, -8); g.lineTo(-15, -20); g.lineTo(13, -20); g.lineTo(25, -11); g.lineTo(18, -1); g.lineTo(-17, -1); g.closePath(); g.stroke();
        box(cloth, -5, -14, 12, 8); box(dark, 7, -11.5, 13, 2.6); box(body, -2, -24, 9, 4);
      } else {
        const modern = o.era === 3, top = modern ? -13 : -12;
        poly(dark, -25, -7, -20, -1, 19, -1, 25, -7, 22, -10, -23, -10); // pásy
        g.fillStyle = o.dead ? '#2a2623' : '#6d6a5e'; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(-18 + k * 7.2, -4.2, 2.7, 0, TAU); g.fill(); }
        poly(body, -24, -9, -21, top, 17, top, 25, -9);
        if (o.dead) { g.save(); g.translate(-2, top); g.rotate(-0.3); poly(cloth, -12, 0, -9, -8, 8, -8, 13, 0); g.restore(); } // utržená věž
        else {
          poly(cloth, -13, top, -10, top - 8, modern ? 6 : 8, top - 8, modern ? 14 : 12, top);
          box(dark, 9, top - 5.6, modern ? 27 : 20, 2.2); box(dark, modern ? 24 : 27, top - 6.4, 4, 3.8);
          box(dark, -5, top - 10, 6, 2.4);
        }
      }
    } else {
      const r = o.era === 1 ? 5 : 4.4;
      box(dark, -20, -8, 41, 3.4); // rám
      if (o.gun == null) { // plachta na obloucích
        g.fillStyle = cloth; g.beginPath(); g.moveTo(-20, -8); g.lineTo(-20, -18); g.quadraticCurveTo(-19, -23, -13, -23); g.lineTo(0, -23); g.quadraticCurveTo(5, -23, 6, -18); g.lineTo(6, -8); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1; g.beginPath(); for (const x of [-13, -6.5, 0]) { g.moveTo(x, -22.5); g.lineTo(x, -9); } g.stroke();
      } else { // valník s dělem
        box(body, -20, -12, 26, 4.5);
        g.save(); g.translate(-7, -14); g.fillStyle = body; g.beginPath(); g.arc(0, 0, 5, Math.PI, 0); g.fill(); g.rotate(o.gun); box('#1f2022', 0, -2.4, 19, 1.8); box('#1f2022', 0, 0.8, 19, 1.8); g.restore();
      }
      if (o.era === 1) { box(body, 7, -17, 7, 10); box(dark, 14, -13, 8, 6.5); box('#1c1b18', 7, -21, 8, 2); } // otevřená kabina
      else { poly(body, 7, -7, 7, -19, 15, -19, 18, -12, 23, -11, 23, -6); poly(o.dead ? '#171412' : '#9fc0cc', 11, -17, 14.4, -17, 16.6, -12, 11, -12); }
      for (const x of o.era === 3 ? [-15, -5, 15] : [-13, 14]) wheel(x, r, o.era === 1);
    }
    if (o.snow && !o.dead) { g.fillStyle = 'rgba(244,248,252,0.9)'; g.fillRect(o.kind === 'tank' ? -11 : -19, o.kind === 'tank' ? (o.era === 1 ? -22 : -23) : -24.5, o.kind === 'tank' ? 18 : 24, 2.4); }
    g.restore();
  };

  // Čtvrť města, šířka 170. o: { era, seed, hp: 0–1, night, time, glow }; s ubývající výdrží zhasínají okna a přibývají díry.
  // glow: jen svítící okna a oheň, kreslí se ještě jednou přes noční ztmavení
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  DF.drawBlock = function (g, o) {
    const walls = { 1: ['#c9bb98', '#b7a684', '#d3c7a8', '#a99a7e'], 2: ['#c6b79a', '#b09f86', '#a8a08e', '#d0c2a4'], 3: ['#a7afb2', '#8d979d', '#bdbcb1', '#7c8890'] }[o.era];
    const roofs = { 1: ['#7a3b2c', '#6a4634', '#8a4a36'], 2: ['#6e3a2e', '#54504e', '#7d4736'], 3: ['#5c646a', '#4c545a', '#6c7276'] }[o.era];
    const h0 = o.era === 3 ? 62 : 38, vary = o.era === 3 ? 62 : 26, n = o.era === 3 ? 4 : 5, step = 170 / n;
    for (let i = 0; i < n; i++) {
      const a = hash(o.seed * 3.1 + i), b = hash(o.seed * 5.7 + i * 2.3), w = step * (0.82 + a * 0.2), x = -85 + i * step, h = h0 + b * vary, hit = o.hp < (i * 2 % n + 1) / (n + 1); // domy padají v různém pořadí
      const top = hit ? h * (0.45 + a * 0.2) : h;
      if (!o.glow) {
        g.fillStyle = walls[Math.floor(a * 4)]; g.beginPath(); g.moveTo(x, 2); g.lineTo(x, -top);
        if (hit) for (let k = 1; k <= 4; k++) g.lineTo(x + w * k / 4, -top - (hash(o.seed + i * 7 + k) - 0.35) * 16); else g.lineTo(x + w, -top);
        g.lineTo(x + w, 2); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x + w * 0.72, -top * (hit ? 0.9 : 1), w * 0.28, top * (hit ? 0.9 : 1) + 2);
        if (!hit) {
          g.fillStyle = roofs[i % 3];
          if (o.era === 3) { g.fillRect(x - 1, -h - 3, w + 2, 4); if (b > 0.6) { g.fillRect(x + w * 0.45, -h - 20, 1.6, 18); g.fillStyle = Math.floor(o.time * 1.4 + i) % 2 ? '#ff4433' : '#701a14'; g.fillRect(x + w * 0.45 - 1, -h - 22, 3.6, 3); } }
          else { g.beginPath(); g.moveTo(x - 3, -h); g.lineTo(x + w / 2, -h - w * 0.42); g.lineTo(x + w + 3, -h); g.fill(); g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.moveTo(x + w / 2, -h - w * 0.42); g.lineTo(x + w + 3, -h); g.lineTo(x + w / 2, -h); g.fill(); }
          if (o.era !== 3 && i === 2) { // kostelní nebo radniční věž
            g.fillStyle = walls[(i + 1) % 4]; g.fillRect(x + w * 0.3, -h - 34, 13, 36); g.fillStyle = roofs[(i + 1) % 3]; g.beginPath(); g.moveTo(x + w * 0.3 - 2, -h - 34); g.lineTo(x + w * 0.3 + 6.5, -h - 56); g.lineTo(x + w * 0.3 + 15, -h - 34); g.fill();
            g.fillStyle = o.night ? '#f2d79a' : '#e9e2c8'; g.beginPath(); g.arc(x + w * 0.3 + 6.5, -h - 25, 3.6, 0, TAU); g.fill();
          }
        }
      }
      for (let wy = 9; wy < top - 9; wy += 12) for (let wx = 5; wx < w - 7; wx += 9) { // okna; v zasažených domech tma a místy oheň
        const v = hash(o.seed + i * 13 + wx * 3 + wy * 7), burn = hit && v > 0.8, lit = !hit && o.night && v > 0.45;
        if (o.glow && !burn && !lit) continue;
        g.fillStyle = burn ? `rgba(255,${140 + 60 * Math.sin(o.time * 9 + wx + wy)},60,0.95)` : hit ? '#1b1815' : lit ? '#ffd98c' : o.night ? '#26262c' : 'rgba(48,56,66,0.6)';
        g.fillRect(x + wx, -wy - 6, 4.6, 6.4);
      }
    }
  };

  // pěšák u fronty, dívá se doprava. o: { era, side, run, fire, time }
  DF.drawSoldier = function (g, o) {
    const coat = o.era === 1 ? (o.side ? '#5c6158' : '#6f6440') : o.era === 2 ? (o.side ? '#59605a' : '#665f3c') : o.side ? '#4c553c' : '#7d7352', step = o.run ? Math.sin(o.time * 14) * 3.2 : 0, low = o.run ? 0 : 3.4; // bez běhu klečí
    g.strokeStyle = '#2f2b22'; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath();
    g.moveTo(0, -6 + low); g.lineTo(-2 - step, 0); g.moveTo(0, -6 + low); g.lineTo(low ? 3.6 : 2 + step, 0); g.stroke();
    g.strokeStyle = coat; g.lineWidth = 3.6; g.beginPath(); g.moveTo(0, -6 + low); g.lineTo(o.run ? 1.6 : 0.6, -12 + low); g.stroke();
    g.strokeStyle = '#1d1b18'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-1, -10 + low); g.lineTo(9, -10.6 + low); g.stroke();
    g.fillStyle = '#c9a07a'; g.beginPath(); g.arc(1.4, -14.4 + low, 2, 0, TAU); g.fill(); g.fillStyle = o.side ? '#4a4f49' : '#5d5636'; g.beginPath(); g.arc(1.4, -15 + low, 2.5, Math.PI, 0); g.fill();
    if (o.fire) { g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(11, -10.7 + low, 2.2, 0, TAU); g.fill(); }
    g.lineCap = 'butt';
  };

  // letec u světlice: mává, když se blíží letadlo. o: { time, side, wave: 0–1, id }
  DF.drawAirman = function (g, o) {
    g.save(); g.translate(-58, 0); g.rotate(0.24); // vrak jeho letounu
    g.fillStyle = '#3a342c'; g.beginPath(); g.moveTo(-30, 2); g.lineTo(-24, -9); g.lineTo(14, -11); g.lineTo(30, -4); g.lineTo(28, 3); g.fill();
    g.fillStyle = '#4b443a'; g.beginPath(); g.moveTo(-28, -6); g.lineTo(-38, -24); g.lineTo(-30, -24); g.lineTo(-17, -9); g.fill(); g.fillRect(-4, -20, 5, 12);
    g.restore();
    g.fillStyle = '#efe9d6'; g.beginPath(); g.ellipse(34, -1, 22, 4.5, 0, Math.PI, TAU); g.fill(); // složený padák
    const up = Math.sin(o.time * 8 + o.id) * o.wave;
    g.strokeStyle = o.side ? '#5a4632' : '#6b5334'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-2.4, 0); g.lineTo(-0.6, -8); g.moveTo(2.4, 0); g.lineTo(0.6, -8); g.moveTo(0, -8); g.lineTo(0, -16);
    g.moveTo(0, -15); g.lineTo(-6, -15 - 7 * (0.3 + 0.7 * o.wave) + up * 3); g.moveTo(0, -15); g.lineTo(6, -15 - 7 * (0.3 + 0.7 * o.wave) - up * 3); g.stroke();
    g.fillStyle = '#d9b48c'; g.beginPath(); g.arc(0, -19.4, 3, 0, TAU); g.fill(); g.fillStyle = '#5a3a24'; g.beginPath(); g.arc(0, -20.2, 3.1, Math.PI, 0); g.fill();
    g.lineCap = 'butt';
  };
})();
