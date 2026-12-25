/* Dogfights – stavby v krajině: každá se jednou namaluje do bitmapy a při letu se už jen přenáší
 *
 * Kreslí se v jednotkách světa: počátek je levý dolní roh stavby, y roste dolů, světlo přichází zleva shora.
 * Jsou to jen kulisy, proto mají tlumené barvy – cíle mise musí být vidět víc.
 */
(function () {
  const DF = window.DF;
  const { rgb } = DF.Paint;
  const TAU = Math.PI * 2, SS = 2; // bitmapových bodů na jednotku světa
  const PAD = 12, FOOT = 20; // okraj po stranách a místo pod úrovní země: základy na svahu a stín
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const tone = (hex, k, a) => { const c = rgb(hex).map((v) => Math.round(clamp(v * k, 0, 255))); return a == null ? `rgb(${c.join()})` : `rgba(${c.join()},${a})`; };

  // ------------------------------------------------------------ zásoba bitmap
  const cache = new Map(), MAX = 150;
  let lights = []; // rozsvícená okna: malují se až po setmění celé stavby
  // o = vzhled { night, snow, v, foot }, w = šířka stavby, h = výška nad zemí i se střechou
  function sprite(name, o, w, h, paint) {
    const key = [name, o.v, o.night, o.snow, o.foot].join();
    let s = cache.get(key);
    if (s) return s;
    const cv = document.createElement('canvas'); cv.width = Math.ceil((w + PAD * 2) * SS); cv.height = Math.ceil((h + FOOT + 4) * SS);
    const g = cv.getContext('2d'); g.scale(SS, SS); g.translate(PAD, h + 4);
    paint(g, DF.rng(key.length * 7919 + [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7)));
    if (o.night) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(8,14,38,0.5)'; g.fillRect(-PAD, -h - 4, w + PAD * 2, h + FOOT + 4); g.globalCompositeOperation = 'source-over'; }
    for (const light of lights) light();
    lights = [];
    s = { cv, w: w + PAD * 2, h: h + FOOT + 4, top: h + 4 };
    cache.set(key, s);
    if (cache.size > MAX) cache.delete(cache.keys().next().value);
    return s;
  }
  // X, Y = levý dolní roh stavby na obrazovce, z = přiblížení
  const put = (ctx, s, X, Y, z) => ctx.drawImage(s.cv, X - PAD * z, Y - s.top * z, s.w * z, s.h * z);
  const step = (v, q) => Math.max(q, Math.round(v / q) * q); // zaokrouhlené rozměry: podobné stavby sdílejí bitmapu

  // ------------------------------------------------------------ malířské díly
  function grad(g, x0, y0, x1, y1, stops) { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([at, c]) => q.addColorStop(at, c)); return q; }
  function shape(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); }
  function ground(g, w) { // stín na trávě, ať stavba nestojí ve vzduchu
    const q = g.createRadialGradient(w / 2 + 5, 1, 2, w / 2 + 5, 1, w / 2 + 10);
    q.addColorStop(0, 'rgba(18,20,8,0.42)'); q.addColorStop(0.72, 'rgba(18,20,8,0.3)'); q.addColorStop(1, 'rgba(18,20,8,0)');
    g.save(); g.translate(0, 1); g.scale(1, 0.09); g.fillStyle = q; g.fillRect(-PAD, -w, w + PAD * 2, w * 2 + 20); g.restore();
  }
  // omítnutá zeď s bočním stínem, špínou u země a kamennou podezdívkou; foot = jak hluboko sahají základy na svahu
  function wall(g, r, w, h, col, foot, side = 0.28) {
    const s = w * (1 - side);
    g.fillStyle = grad(g, 0, 0, s, 0, [[0, tone(col, 1.08)], [1, tone(col, 0.96)]]); g.fillRect(0, -h, s, h);
    g.fillStyle = tone(col, 0.76); g.fillRect(s, -h, w - s, h);
    for (let i = 0; i < w * h / 70; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,248,226,0.07)' : 'rgba(52,34,16,0.07)'; const a = 2 + r() * 7, b = 1 + r() * 4; g.fillRect(clamp(r() * w, 0, w - a), -h + r() * (h - b), a, b); }
    g.fillStyle = grad(g, 0, -h * 0.45, 0, 0, [[0, 'rgba(48,34,18,0)'], [1, 'rgba(48,34,18,0.26)']]); g.fillRect(0, -h * 0.45, w, h * 0.45);
    g.fillStyle = tone(col, 0.62); g.fillRect(-0.6, -4.5, w + 1.2, 4.5 + foot);
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(s, -4.5, w - s + 0.6, 4.5 + foot);
    for (let y = -4.5, k = 0; y < foot; y += 3, k++) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(-0.6, y, w + 1.2, 0.5); for (let x = (k % 2) * 3 + r() * 2; x < w; x += 5 + r() * 2) g.fillRect(x, y, 0.5, 3); }
  }
  const lamp = (g, x, y, w, h, col = '#f3c870') => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  // okno: rám, sklo s odleskem, příčky a parapet; lit = svítí se v něm
  function pane(g, x, y, w, h, frame, lit) {
    const bars = () => { g.fillStyle = frame; g.fillRect(x + w / 2 - 0.35, y, 0.7, h); g.fillRect(x, y + h * 0.42, w, 0.7); };
    if (lit) lights.push(() => {
      const q = g.createRadialGradient(x + w / 2, y + h / 2, 1, x + w / 2, y + h / 2, w * 2.2); q.addColorStop(0, 'rgba(255,196,96,0.34)'); q.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = q; g.fillRect(x - w * 2, y - h, w * 5, h * 3);
      lamp(g, x, y, w, h); bars();
    });
    g.fillStyle = frame; g.fillRect(x - 0.9, y - 0.9, w + 1.8, h + 1.8);
    g.fillStyle = grad(g, 0, y, 0, y + h, [[0, '#6a7680'], [1, '#363d45']]); g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(226,238,246,0.28)'; shape(g, [[x, y], [x + w * 0.62, y], [x, y + h * 0.62]]); g.fill(); bars();
    g.fillStyle = 'rgba(255,250,236,0.4)'; g.fillRect(x - 1.5, y + h + 0.9, w + 3, 0.9); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x - 1.2, y + h + 1.8, w + 2.4, 0.8);
  }
  // sedlová střecha s řadami tašek; přesah o (px) na obě strany
  function gable(g, r, w, h, rise, col, o, snow) {
    const pts = [[-o, -h], [w / 2, -h - rise], [w + o, -h]];
    g.save(); shape(g, pts); g.clip();
    g.fillStyle = grad(g, 0, 0, w, 0, [[0, tone(col, 1.12)], [0.5, tone(col, 1)], [0.5, tone(col, 0.78)], [1, tone(col, 0.68)]]); g.fillRect(-o, -h - rise, w + o * 2, rise);
    for (let y = -h - 2.6, k = 0; y > -h - rise; y -= 2.6, k++) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(-o, y, w + o * 2, 0.6); for (let x = -o + (k % 2) * 1.6; x < w + o; x += 3.2) { g.fillStyle = r() < 0.16 ? 'rgba(255,226,190,0.16)' : 'rgba(0,0,0,0.09)'; g.fillRect(x, y, r() < 0.16 ? 2.4 : 0.5, 2.6); } }
    if (snow) { g.fillStyle = '#eef3f8'; shape(g, [[-o, -h - 1], [w / 2, -h - rise], [w + o, -h - 1]]); g.fill(); g.fillStyle = 'rgba(120,140,170,0.32)'; shape(g, [[w / 2, -h - rise], [w + o, -h], [w / 2 + 3, -h]]); g.fill(); for (let x = -o; x < w + o; x += 5) { g.fillStyle = tone(col, 0.8); g.fillRect(x + r() * 3, -h - 1.4, 1.5 + r() * 2.5, 1.4); } }
    g.restore();
    g.strokeStyle = snow ? 'rgba(255,255,255,0.8)' : 'rgba(255,232,204,0.35)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-o, -h); g.lineTo(w / 2, -h - rise); g.stroke();
    g.fillStyle = 'rgba(20,12,6,0.55)'; g.fillRect(-o, -h - 0.4, w + o * 2, 1.1);
    g.fillStyle = grad(g, 0, -h, 0, -h + 6, [[0, 'rgba(20,12,6,0.36)'], [1, 'rgba(20,12,6,0)']]); g.fillRect(0, -h, w, 6);
  }
  function chimney(g, x, y0, y1, w, snow) {
    g.fillStyle = grad(g, x, 0, x + w, 0, [[0, '#7d5748'], [1, '#4b332a']]); g.fillRect(x, y1, w, y0 - y1);
    g.fillStyle = 'rgba(0,0,0,0.2)'; for (let y = y1 + 2; y < y0; y += 2) g.fillRect(x, y, w, 0.4);
    g.fillStyle = snow ? '#eef3f8' : '#39281f'; g.fillRect(x - 0.8, y1 - 1.2, w + 1.6, 1.6);
  }
  function door(g, x, w, h) {
    g.fillStyle = 'rgba(238,226,198,0.6)'; g.fillRect(x - 1, -h - 1, w + 2, h + 1);
    g.fillStyle = grad(g, x, 0, x + w, 0, [[0, '#5b4030'], [1, '#38261b']]); g.fillRect(x, -h, w, h);
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x + 1.4, -h + 2, w - 2.8, h * 0.34); g.fillRect(x + 1.4, -h * 0.5, w - 2.8, h * 0.4);
    g.fillStyle = '#d9b45a'; g.fillRect(x + w - 1.8, -h * 0.46, 0.9, 0.9); g.fillStyle = 'rgba(222,212,190,0.7)'; g.fillRect(x - 1.8, -0.9, w + 3.6, 1.6);
  }

  // ------------------------------------------------------------ jednotlivé stavby
  // dům; o: { night, snow, v: varianta 0–2, foot }
  function house(w, h, col, roof, o) {
    w = step(w, 4); h = step(h, 6);
    const rise = w * 0.34;
    return sprite(['house', w, h, col, roof].join(), o, w, h + rise + 4, (g, r) => {
      const frame = o.v === 1 ? '#8f8a80' : '#e7dfcb', dx0 = w * 0.4, low = h < 46;
      ground(g, w); wall(g, r, w, h, col, o.foot);
      if (o.v === 2) { g.fillStyle = 'rgba(92,60,36,0.55)'; for (let y = -17 - 1; y > -h; y -= 17) g.fillRect(0, y, w, 1.2); for (let x = 0; x < w; x += w / 4) g.fillRect(x, -h, 1.3, h - 4); g.fillRect(w - 1.3, -h, 1.3, h - 4); } // hrázdění
      for (let wy = 10; wy < h - 8; wy += 17) for (let wx = 8; wx < w - 8; wx += 14) {
        if (wy < 18 && wx + 7 > dx0 - 1 && wx < dx0 + 10) continue; // tady jsou dveře
        pane(g, wx, -wy - 8.4, 5.4, 8.4, frame, o.night && r() > 0.62);
        if (low && o.v !== 1) { g.fillStyle = o.v ? '#5c6b50' : '#75503a'; g.fillRect(wx - 3.4, -wy - 8.4, 2.3, 8.4); g.fillRect(wx + 6.5, -wy - 8.4, 2.3, 8.4); } // okenice
        if (wx > w * 0.72) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(wx - 1.5, -wy - 9.4, 8.6, 11.4); }
      }
      door(g, dx0, 9, 15);
      chimney(g, w * 0.7, -h - rise * 0.3, -h - rise - 3, 5, o.snow);
      gable(g, r, w, h, rise, roof, 4.5, o.snow);
    });
  }
  // rozbitý dům: potrhaná koruna zdi, trčící krokve, prázdná začouzená okna a suť
  function ruin(w, h, col, o) {
    w = step(w, 4); h = step(h, 6);
    return sprite(['ruin', w, h, col].join(), o, w, h + 20, (g, r) => {
      ground(g, w);
      const top = [[0, -h * (0.7 + r() * 0.3)]]; for (let x = 0; x < w;) { x = Math.min(w, x + 3 + r() * 6); top.push([x, -h + (r() - 0.62) * 15]); }
      g.save(); shape(g, [...top, [w, FOOT], [0, FOOT]]); g.clip();
      wall(g, r, w, h + 14, col, o.foot);
      for (let wy = 10; wy < h - 8; wy += 17) for (let wx = 8; wx < w - 8; wx += 14) {
        g.fillStyle = '#1f1b18'; g.fillRect(wx, -wy - 8.4, 5.6, 8.4); g.fillStyle = grad(g, 0, -wy - 20, 0, -wy - 8, [[0, 'rgba(18,14,12,0)'], [1, 'rgba(18,14,12,0.5)']]); g.fillRect(wx - 1.4, -wy - 20, 8.4, 12);
      }
      for (let i = 0; i < 3; i++) { const x = r() * w, y = -r() * h * 0.8; g.fillStyle = '#7a5444'; g.beginPath(); g.ellipse(x, y, 3 + r() * 4, 2 + r() * 3, r(), 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x - 5, y, 9, 0.5); } // opadaná omítka
      g.restore();
      g.strokeStyle = 'rgba(28,20,14,0.6)'; g.lineWidth = 0.9; g.beginPath(); top.forEach(([x, y], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
      g.strokeStyle = '#4a382b'; g.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const x = w * (0.15 + i * 0.3) + r() * 4; g.beginPath(); g.moveTo(x, -h + 4); g.lineTo(x + 5 + r() * 7, -h - 8 - r() * 7); g.stroke(); }
      if (o.snow) { g.strokeStyle = '#eef3f8'; g.lineWidth = 1.8; g.beginPath(); top.forEach(([x, y], i) => { if (i) g.lineTo(x, y - 0.6); else g.moveTo(x, y - 0.6); }); g.stroke(); }
      for (let i = 0; i < 16; i++) { g.fillStyle = tone(col, 0.5 + r() * 0.4); const a = 2 + r() * 4; g.fillRect(-6 + r() * (w + 8), -r() * 4, a, 1.5 + r() * 2.4); }
    });
  }
  function church(broken, o) {
    return sprite('church' + broken, o, 78, 134, (g, r) => {
      const stone = '#bfb59b', slate = '#59504c', spire = broken ? 0 : 1;
      ground(g, 78);
      g.save(); g.translate(0, 0); wall(g, r, 52, 40, stone, o.foot, 0); // loď
      for (let i = 0; i < 3; i++) { const x = 8 + i * 15; g.fillStyle = '#e4dbc3'; g.beginPath(); g.moveTo(x - 1, -10); g.lineTo(x - 1, -24); g.arc(x + 3, -24, 4, Math.PI, 0); g.lineTo(x + 7, -10); g.fill(); g.fillStyle = o.night ? '#f2b060' : '#3f4a5c'; g.beginPath(); g.moveTo(x, -11); g.lineTo(x, -24); g.arc(x + 3, -24, 3, Math.PI, 0); g.lineTo(x + 6, -11); g.fill(); g.fillStyle = 'rgba(228,219,195,0.8)'; g.fillRect(x + 2.6, -26, 0.7, 15); }
      if (broken) { g.strokeStyle = '#4a382b'; g.lineWidth = 1.6; for (let i = 0; i < 5; i++) { const x = 3 + i * 10; g.beginPath(); g.moveTo(x, -39); g.lineTo(x + 9, -54 - r() * 5); g.stroke(); } g.fillStyle = 'rgba(20,14,10,0.45)'; g.fillRect(0, -40, 52, 3); } else { // valbová střecha lodi
        g.save(); shape(g, [[-4, -39], [6, -60], [52, -60], [52, -39]]); g.clip(); g.fillStyle = o.snow ? '#e9eff5' : grad(g, 0, -60, 0, -39, [[0, tone(slate, 1.2)], [1, tone(slate, 0.85)]]); g.fillRect(-4, -60, 60, 21); if (!o.snow) for (let y = -57; y < -39; y += 2.6) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(-4, y, 60, 0.6); } g.restore(); g.fillStyle = 'rgba(20,12,6,0.5)'; g.fillRect(-4, -39.5, 56, 1.2);
      }
      g.restore();
      g.save(); g.translate(50, 0); wall(g, r, 25, 82, stone, o.foot); // věž
      g.fillStyle = 'rgba(240,232,210,0.35)'; for (const y of [-28, -54]) g.fillRect(-0.8, y, 26.6, 1.6);
      g.fillStyle = '#26221f'; g.beginPath(); g.moveTo(7.5, -58); g.lineTo(7.5, -70); g.arc(12, -70, 4.5, Math.PI, 0); g.lineTo(16.5, -58); g.fill(); g.fillStyle = 'rgba(222,212,190,0.5)'; for (let y = -69; y < -58; y += 2.6) g.fillRect(7.5, y, 9, 0.7);
      g.fillStyle = '#e9e1cb'; g.beginPath(); g.arc(12, -43, 5, 0, TAU); g.fill(); g.strokeStyle = '#3a2f28'; g.lineWidth = 0.7; g.stroke(); g.beginPath(); g.moveTo(12, -43); g.lineTo(12, -46.6); g.moveTo(12, -43); g.lineTo(14.8, -42); g.stroke(); // hodiny
      if (spire) { shape(g, [[-2.5, -82], [12.5, -122], [27.5, -82]]); g.fillStyle = grad(g, 0, 0, 25, 0, [[0, tone(slate, 1.3)], [0.5, tone(slate, 1.02)], [0.5, tone(slate, 0.78)], [1, tone(slate, 0.7)]]); g.fill(); if (o.snow) { shape(g, [[1, -92], [12.5, -122], [15, -96], [8, -90]]); g.fillStyle = 'rgba(238,243,248,0.85)'; g.fill(); } g.strokeStyle = '#3a2f28'; g.lineWidth = 1; g.beginPath(); g.moveTo(12.5, -121); g.lineTo(12.5, -130); g.moveTo(9.8, -127); g.lineTo(15.2, -127); g.stroke(); } else { // ustřelená špička
        shape(g, [[0, -80], [0, -84], [7, -93], [11, -83], [17, -90], [25, -86], [25, -80]]); g.fillStyle = tone(stone, 0.72); g.fill(); g.strokeStyle = '#4a382b'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(5, -84); g.lineTo(13, -100); g.moveTo(20, -84); g.lineTo(14, -97); g.stroke();
      }
      g.restore();
    });
  }
  // kancelářská budova: skleněné pásy, vyšší patra zrcadlí oblohu
  function office(w, h, col, o) {
    w = step(w, 6); h = step(h, 12);
    return sprite(['office', w, h, col].join(), o, w, h + 8, (g, r) => {
      const s = w * 0.72;
      ground(g, w);
      g.fillStyle = grad(g, 0, 0, s, 0, [[0, tone(col, 1.1)], [1, tone(col, 0.98)]]); g.fillRect(0, -h, s, h + o.foot); g.fillStyle = tone(col, 0.72); g.fillRect(s, -h, w - s, h + o.foot);
      const cell = o.v === 1 ? 4.6 : o.v === 2 ? 7.4 : 5.8, gap = o.v === 1 ? 1.6 : 0.8;
      for (let y = -h + 6; y < -14; y += 9) {
        const n = Math.floor((w - 7 + gap) / cell), x0 = (w - n * cell + gap) / 2;
        for (let i = 0; i < n; i++) {
          const x = x0 + i * cell, up = clamp((-y - 14) / h, 0, 1), lit = o.night && r() > 0.6, dark = x > s - 2;
          if (lit) { const c = r() < 0.7 ? '#dfb65e' : '#b9cbd6'; lights.push(() => lamp(g, x, y, cell - gap, 5.6, c)); }
          g.fillStyle = o.night ? '#28313e' : tone(o.v === 1 ? '#4d606e' : '#5d7383', (0.78 + 0.42 * up + (r() - 0.5) * 0.16) * (dark ? 0.72 : 1));
          g.fillRect(x, y, cell - gap, 5.6);
        }
        g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(0, y + 6.6, s, 0.7); g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, y + 7.3, w, 0.8);
      }
      if (!o.night) { g.fillStyle = grad(g, 0, -h, s, -h * 0.35, [[0, 'rgba(222,238,248,0.2)'], [0.5, 'rgba(222,238,248,0.03)'], [0.52, 'rgba(222,238,248,0.13)'], [1, 'rgba(222,238,248,0)']]); g.fillRect(0, -h, s, h); }
      g.fillStyle = tone(col, 0.55); g.fillRect(0, -12, w, 12 + o.foot); for (let x = 3; x < w - 6; x += 8) { g.fillStyle = '#3b4852'; g.fillRect(x, -9.5, 6, 9); if (o.night) lights.push(() => lamp(g, x, -9.5, 6, 9, '#c79f55')); } // přízemí
      g.fillStyle = 'rgba(0,0,0,0.24)'; g.fillRect(s, -12, w - s, 12 + o.foot);
      g.fillStyle = tone(col, 1.14); g.fillRect(-1, -h - 1.8, w + 2, 2.6); g.fillStyle = tone(col, 0.66); g.fillRect(w * 0.16, -h - 6, w * 0.2, 4.4); g.fillRect(w * 0.58, -h - 5, w * 0.12, 3.4); // atika a strojovny
      if (o.snow) { g.fillStyle = '#eef3f8'; g.fillRect(-1, -h - 3, w + 2, 1.8); }
    });
  }
  function factory(o) {
    return sprite('factory', o, 166, 132, (g, r) => {
      const brick = '#7d6a60';
      ground(g, 166); wall(g, r, 120, 60, brick, o.foot, 0);
      g.fillStyle = 'rgba(0,0,0,0.1)'; for (let y = -58; y < -5; y += 2.4) g.fillRect(0, y, 120, 0.5);
      for (let i = 0; i < 4; i++) { // pilová střecha: strmá strana je prosklená
        const x = i * 30; shape(g, [[x, -60], [x + 24, -79], [x + 30, -60]]); g.fillStyle = o.snow ? '#e6edf4' : grad(g, x, 0, x + 24, 0, [[0, '#6b655e'], [1, '#544f49']]); g.fill();
        shape(g, [[x + 24, -79], [x + 30, -60], [x + 26, -60]]); g.fillStyle = o.night ? '#d9b366' : '#71828c'; g.fill(); g.strokeStyle = 'rgba(20,16,12,0.5)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, -60); g.lineTo(x + 24, -79); g.stroke();
      }
      g.fillStyle = 'rgba(20,14,10,0.5)'; g.fillRect(-1, -60.6, 122, 1.4);
      for (let i = 0; i < 7; i++) { const x = 7 + i * 16; g.fillStyle = '#a49484'; g.fillRect(x - 1, -47, 12, 1.8); for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) { const X = x + a * 3.5, Y = -45 + b * 5; g.fillStyle = tone('#4d5962', 0.75 + r() * 0.5); g.fillRect(X, Y, 2.9, 4.4); if (o.night && r() > 0.45) lights.push(() => lamp(g, X, Y, 2.9, 4.4, '#dcae5c')); } }
      g.fillStyle = '#3d342d'; g.fillRect(50, -19, 18, 19); g.fillStyle = 'rgba(255,240,210,0.16)'; for (let y = -17; y < 0; y += 2.6) g.fillRect(50, y, 18, 0.8); // vrata
      for (const [x, w, h] of [[130, 14, 125], [152, 12, 105]]) {
        shape(g, [[x - 1, o.foot], [x + 1, -h], [x + w - 1, -h], [x + w + 1, o.foot]]); g.fillStyle = grad(g, x, 0, x + w, 0, [[0, '#8d6352'], [0.35, '#7a5142'], [1, '#432b23']]); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = -h; y < 0; y += 3) g.fillRect(x, y, w, 0.5); g.fillStyle = 'rgba(232,218,196,0.32)'; g.fillRect(x + 0.6, -h + 14, w - 1.2, 3); g.fillRect(x + 0.6, -h + 22, w - 1.2, 3);
        g.fillStyle = '#2a211c'; g.fillRect(x - 1.5, -h - 3, w + 3, 5);
      }
    });
  }
  function hangar(o) {
    return sprite('hangar', o, 82, 42, (g, r) => {
      ground(g, 82);
      const arch = () => { g.beginPath(); g.moveTo(0, o.foot); g.lineTo(0, -24); g.quadraticCurveTo(41, -50, 82, -24); g.lineTo(82, o.foot); g.closePath(); };
      g.save(); arch(); g.clip(); g.fillStyle = grad(g, 0, 0, 82, 0, [[0, '#84906f'], [0.45, '#6f7a5e'], [1, '#4d5641']]); g.fillRect(0, -42, 82, 42 + FOOT);
      for (let x = 2; x < 82; x += 3.4) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, -42, 0.8, 60); g.fillStyle = 'rgba(255,255,230,0.07)'; g.fillRect(x + 0.8, -42, 0.8, 60); }
      for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(96,58,34,0.16)'; g.fillRect(r() * 80, -38 + r() * 30, 1 + r() * 2, 5 + r() * 12); }
      if (o.snow) { g.strokeStyle = '#eef3f8'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(41, -50, 82, -24); g.stroke(); }
      g.restore();
      g.strokeStyle = 'rgba(24,26,18,0.6)'; g.lineWidth = 1; arch(); g.stroke();
      g.fillStyle = o.night ? '#6a5532' : '#20241d'; g.fillRect(13, -23, 56, 23); g.fillStyle = grad(g, 0, -23, 0, 0, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(150,150,120,0.16)']]); g.fillRect(13, -23, 56, 23);
      for (const [x, k] of [[8, 1], [58, 0.8]]) { g.fillStyle = tone('#7c8768', k); g.fillRect(x, -23.5, 16, 23.5); g.fillStyle = 'rgba(0,0,0,0.2)'; for (let i = 1; i < 4; i++) g.fillRect(x + i * 4, -23.5, 0.7, 23.5); } // odsunutá vrata
    });
  }
  // řídicí věž letiště
  function tower(o) {
    return sprite('tower', o, 26, 64, (g, r) => {
      ground(g, 26); g.save(); g.translate(6, 0); wall(g, r, 14, 40, '#b9b4a2', o.foot); pane(g, 4, -16, 4.6, 7, '#e7dfcb', o.night); pane(g, 4, -32, 4.6, 7, '#e7dfcb', o.night); g.restore();
      g.fillStyle = '#7e7a6c'; g.fillRect(1, -42, 24, 3); shape(g, [[3, -42], [0.5, -52], [25.5, -52], [23, -42]]); g.fillStyle = o.night ? '#f0c878' : grad(g, 0, -52, 0, -42, [[0, '#9fb6c2'], [1, '#54656f']]); g.fill();
      g.fillStyle = '#5d594e'; for (const x of [6.5, 12.6, 18.8]) g.fillRect(x, -52, 0.9, 10); g.fillStyle = o.snow ? '#eef3f8' : '#6b6658'; g.fillRect(-1, -55, 28, 3.2); g.fillStyle = '#4a463d'; g.fillRect(12.5, -64, 0.9, 9);
    });
  }
  function radome(o) {
    return sprite('radome', o, 46, 74, (g, r) => {
      ground(g, 46); g.save(); g.translate(9, 0); wall(g, r, 28, 36, '#8f938f', o.foot); pane(g, 5, -26, 5, 7, '#d8dcd8', o.night); pane(g, 15, -26, 5, 7, '#d8dcd8', false); door(g, 10, 7, 13); g.restore();
      const q = g.createRadialGradient(16, -58, 3, 23, -50, 24); q.addColorStop(0, '#fbfcfb'); q.addColorStop(0.6, '#dfe3e2'); q.addColorStop(1, '#9ba3a4'); g.fillStyle = q; g.beginPath(); g.arc(23, -50, 22, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(70,82,88,0.22)'; g.lineWidth = 0.6; for (let i = 1; i < 5; i++) { g.beginPath(); g.ellipse(23, -50, 22 * Math.cos(i * 0.36), 22, 0, 0, TAU); g.stroke(); g.beginPath(); const y = -50 + (i - 2.5) * 11, a = Math.sqrt(Math.max(0, 484 - (y + 50) ** 2)); g.moveTo(23 - a, y); g.lineTo(23 + a, y); g.stroke(); }
    });
  }
  function silos(o) {
    return sprite('silos', o, 88, 42, (g) => {
      ground(g, 88);
      for (let i = 0; i < 3; i++) {
        const x = i * 30; g.fillStyle = grad(g, x, 0, x + 26, 0, [[0, '#a9aca3'], [0.3, '#c4c6bd'], [1, '#666a62']]); g.fillRect(x, -34, 26, 34 + o.foot);
        g.fillStyle = 'rgba(0,0,0,0.12)'; for (const y of [-26, -18, -10]) g.fillRect(x, y, 26, 0.7);
        g.fillStyle = o.snow ? '#eef3f8' : '#b4b7ae'; g.beginPath(); g.ellipse(x + 13, -34, 13, 4, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(40,44,38,0.4)'; g.lineWidth = 0.6; g.stroke();
        g.strokeStyle = 'rgba(52,56,50,0.65)'; g.lineWidth = 0.6; g.beginPath(); for (const a of [18, 21]) { g.moveTo(x + a, -36); g.lineTo(x + a, 0); } for (let y = -33; y < 0; y += 3) { g.moveTo(x + 18, y); g.lineTo(x + 21, y); } g.stroke(); // žebřík
        g.fillStyle = 'rgba(110,62,34,0.2)'; g.fillRect(x + 5 + i * 3, -30, 1.4, 14);
      }
    });
  }
  // tělo větrného mlýna; lopatky se točí, kreslí je render.js
  function mill(o) {
    return sprite('mill', o, 34, 76, (g, r) => {
      ground(g, 34); const body = [[1, o.foot], [7, -58], [27, -58], [33, o.foot]];
      g.save(); shape(g, body); g.clip(); g.fillStyle = grad(g, 0, 0, 34, 0, [[0, '#cbbb99'], [0.45, '#b5a584'], [1, '#776a52']]); g.fillRect(0, -58, 34, 58 + FOOT);
      for (let y = -56, k = 0; y < 4; y += 3.4, k++) { g.fillStyle = 'rgba(0,0,0,0.11)'; g.fillRect(0, y, 34, 0.5); for (let x = (k % 2) * 3; x < 34; x += 6) g.fillRect(x + r(), y, 0.5, 3.4); } g.restore();
      pane(g, 14.5, -40, 5, 7, '#e0d5ba', o.night); door(g, 13, 8, 14);
      shape(g, [[4, -58], [17, -75], [30, -58]]); g.fillStyle = o.snow ? '#eaf0f5' : grad(g, 4, 0, 30, 0, [[0, '#75594a'], [1, '#432f25']]); g.fill();
    });
  }
  function tent(v, o) {
    return sprite('tent' + v, o, 46, 28, (g) => {
      const col = v ? '#a99b72' : '#8d8d63';
      ground(g, 46); shape(g, [[1, 1], [23, -26], [45, 1]]); g.fillStyle = grad(g, 0, 0, 46, 0, [[0, tone(col, 1.15)], [0.5, tone(col, 0.95)], [0.5, tone(col, 0.68)], [1, tone(col, 0.6)]]); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 0.7; for (const x of [8, 15, 31, 38]) { g.beginPath(); g.moveTo(23, -26); g.lineTo(x, 1); g.stroke(); }
      shape(g, [[19, 1], [23, -17], [28, 1]]); g.fillStyle = 'rgba(28,24,14,0.72)'; g.fill(); if (o.snow) { shape(g, [[12, -13], [23, -26.6], [34, -13], [28, -15], [23, -19], [17, -14]]); g.fillStyle = '#eef3f8'; g.fill(); }
      g.strokeStyle = 'rgba(210,200,170,0.7)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(9, -9); g.lineTo(-4, 1); g.moveTo(37, -9); g.lineTo(50, 1); g.stroke();
    });
  }
  function bunker(o) {
    return sprite('bunker', o, 74, 26, (g, r) => {
      ground(g, 74); const pts = [[0, 2 + o.foot], [8, -22], [62, -22], [73, 2 + o.foot]];
      g.save(); shape(g, pts); g.clip(); g.fillStyle = grad(g, 0, -22, 0, 4, [[0, '#969a90'], [1, '#62665d']]); g.fillRect(0, -24, 74, 26 + FOOT);
      g.fillStyle = 'rgba(0,0,0,0.12)'; for (const y of [-16.5, -10, -3.5]) g.fillRect(0, y, 74, 0.6); for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(38,44,30,0.13)'; g.fillRect(r() * 72, -22, 1 + r() * 2, 6 + r() * 16); } g.fillStyle = 'rgba(0,0,0,0.2)'; shape(g, [[52, 6], [56, -22], [74, -22], [74, 6]]); g.fill(); g.restore();
      g.fillStyle = o.snow ? '#eef3f8' : '#aaada2'; g.fillRect(6.5, -23.6, 57, 2.2); g.fillStyle = '#17181a'; g.fillRect(20, -17.5, 30, 5.4); g.fillStyle = 'rgba(210,214,200,0.4)'; g.fillRect(19, -12, 32, 1.2);
    });
  }

  // ------------------------------------------------------------ poušť a ostrovy
  // hliněná zeď: měkké světlo, praskliny a oprýskaná místa, bez podezdívky
  function mud(g, r, x, w, h, col, foot) {
    g.fillStyle = grad(g, x, 0, x + w, 0, [[0, tone(col, 1.1)], [0.68, tone(col, 0.98)], [0.72, tone(col, 0.8)], [1, tone(col, 0.72)]]); g.fillRect(x, -h, w, h + foot);
    for (let i = 0; i < w * h / 60; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,238,204,0.1)' : 'rgba(92,52,22,0.09)'; const a = 2 + r() * 6, b = 1 + r() * 3; g.fillRect(x + r() * Math.max(0, w - a), -h + r() * (h - b), a, b); }
    g.fillStyle = grad(g, 0, -h * 0.4, 0, 0, [[0, 'rgba(96,58,26,0)'], [1, 'rgba(96,58,26,0.28)']]); g.fillRect(x, -h * 0.4, w, h * 0.4 + foot);
    g.fillStyle = tone(col, 1.2); g.fillRect(x - 0.6, -h - 0.8, w + 1.2, 1.6);
  }
  function adobe(w, h, col, o) {
    w = step(w, 4); h = step(h, 4);
    return sprite(['adobe', w, h, col].join(), o, w, h + 4, (g, r) => {
      ground(g, w); mud(g, r, 0, w, h, col, o.foot);
      for (let x = 4; x < w - 3; x += 7) { g.fillStyle = '#6e4a2b'; g.fillRect(x, -h + 4, 2, 1.8); g.fillStyle = 'rgba(70,38,14,0.34)'; shape(g, [[x, -h + 5.8], [x + 2, -h + 5.8], [x + 4.4, -h + 10], [x + 2.4, -h + 10]]); g.fill(); } // konce trámů se stínem
      const dx0 = o.v === 1 ? w * 0.2 : w * 0.54;
      g.fillStyle = '#3d2817'; g.beginPath(); g.moveTo(dx0, 0); g.lineTo(dx0, -9); g.arc(dx0 + 3.5, -9, 3.5, Math.PI, 0); g.lineTo(dx0 + 7, 0); g.fill(); g.strokeStyle = 'rgba(255,232,190,0.4)'; g.lineWidth = 0.8; g.stroke();
      for (const x of [o.v === 1 ? w * 0.56 : w * 0.18, w * 0.8]) if (h > 24 || x < w * 0.7) { g.fillStyle = 'rgba(255,236,200,0.4)'; g.fillRect(x - 0.8, -h * 0.62 - 0.8, 5.6, 6.8); g.fillStyle = '#3d2a1b'; g.fillRect(x, -h * 0.62, 4, 5.4); if (o.night && r() > 0.4) lights.push(() => lamp(g, x, -h * 0.62, 4, 5.4)); }
      if (o.v === 2) { g.strokeStyle = '#7d5a36'; g.lineWidth = 0.8; g.beginPath(); for (const a of [0, 3.4]) { g.moveTo(w * 0.32 + a, 0); g.lineTo(w * 0.32 + a + 3, -h - 3); } for (let y = -3; y > -h; y -= 3) { g.moveTo(w * 0.32 + 0.4 - y * 0.06, y); g.lineTo(w * 0.32 + 3.6 - y * 0.06, y); } g.stroke(); } // žebřík na střechu
    });
  }
  // kupole s minaretem; stojí na střeše a vedle domu širokého w a vysokého h
  function mosque(w, h, o) {
    w = step(w, 4); h = step(h, 4);
    return sprite(['mosque', w, h].join(), o, w + 18, 104, (g) => {
      const c = '#e6dabf', q = g.createRadialGradient(w / 2 - 5, -h - 8, 1, w / 2, -h - 2, 15); q.addColorStop(0, '#fbf3df'); q.addColorStop(0.6, c); q.addColorStop(1, '#a89a7c');
      g.fillStyle = q; g.beginPath(); g.moveTo(w / 2 - 12, -h); g.bezierCurveTo(w / 2 - 14, -h - 11, w / 2 - 4, -h - 14, w / 2, -h - 18); g.bezierCurveTo(w / 2 + 4, -h - 14, w / 2 + 14, -h - 11, w / 2 + 12, -h); g.fill(); g.fillStyle = '#b08a3a'; g.fillRect(w / 2 - 0.4, -h - 22, 0.8, 5);
      const x = w + 6; g.fillStyle = grad(g, x, 0, x + 9, 0, [[0, '#f3e9d0'], [0.4, c], [1, '#a3957a']]); g.fillRect(x, -84, 9, 84); g.fillRect(x - 2.5, -73, 14, 3); g.fillStyle = 'rgba(120,96,60,0.4)'; for (const y of [-60, -44, -28]) g.fillRect(x, y, 9, 1); g.fillStyle = 'rgba(60,40,20,0.3)'; g.fillRect(x - 2.5, -70, 14, 1.4);
      g.fillStyle = '#3d2a1b'; for (const y of [-80, -54, -38]) { g.beginPath(); g.moveTo(x + 3, y + 5); g.lineTo(x + 3, y + 1); g.arc(x + 4.5, y + 1, 1.5, Math.PI, 0); g.lineTo(x + 6, y + 5); g.fill(); } if (o.night) lights.push(() => lamp(g, x + 3, -80, 3, 5));
      g.fillStyle = grad(g, x, 0, x + 9, 0, [[0, '#8fb0a4'], [1, '#4c6a62']]); g.beginPath(); g.moveTo(x - 0.8, -84); g.quadraticCurveTo(x + 0.6, -92, x + 4.5, -100); g.quadraticCurveTo(x + 8.4, -92, x + 9.8, -84); g.fill();
    });
  }
  function fort(o) {
    return sprite('fort', o, 200, 62, (g, r) => { // počátek je o 10 vlevo od hradby
      const c = '#c89e6c', merlons = (x, w, y, n) => { g.fillStyle = tone(c, 1.06); const a = w / (n * 2 - 1); for (let i = 0; i < n; i++) g.fillRect(x + i * 2 * a, y - 6, a, 6.4); };
      const stones = (x, w, h) => { g.fillStyle = 'rgba(92,54,24,0.17)'; for (let y = -h + 4, k = 0; y < 2; y += 5, k++) { g.fillRect(x, y, w, 0.6); for (let q = (k % 2) * 4 + r() * 2; q < w; q += 8 + r() * 3) g.fillRect(x + q, y, 0.6, 5); } };
      ground(g, 200); mud(g, r, 10, 180, 34, c, o.foot); stones(10, 180, 34); merlons(12, 176, -34, 12);
      g.fillStyle = 'rgba(70,40,16,0.2)'; for (const x of [30, 116]) g.fillRect(x, -34, 10, 34 + o.foot); // stíny věží na hradbě
      for (const x of [2, 88, 172]) { mud(g, r, x, 28, 54, c, o.foot); stones(x, 28, 54); merlons(x, 28, -54, 3); g.fillStyle = '#4a3020'; g.fillRect(x + 12, -44, 2.4, 9); }
      g.fillStyle = 'rgba(255,232,190,0.35)'; g.beginPath(); g.moveTo(92, 1); g.lineTo(92, -15); g.arc(102, -15, 10, Math.PI, 0); g.lineTo(112, 1); g.fill(); g.fillStyle = '#4a3020'; g.beginPath(); g.moveTo(94, 1); g.lineTo(94, -15); g.arc(102, -15, 8, Math.PI, 0); g.lineTo(110, 1); g.fill();
      g.fillStyle = 'rgba(200,150,90,0.25)'; for (let x = 96; x < 110; x += 3) g.fillRect(x, -21, 0.8, 21); g.fillStyle = '#8a6a44'; g.fillRect(101.6, -23, 0.8, 24);
      if (o.night) lights.push(() => { lamp(g, 14, -44, 2.4, 9); lamp(g, 184, -44, 2.4, 9); });
    });
  }
  function columns(o) {
    return sprite('columns', o, 108, 68, (g, r) => {
      const c = '#ddd0b4'; ground(g, 108); g.fillStyle = tone(c, 0.72); g.fillRect(-2, -2.6, 112, 3 + o.foot); g.fillStyle = tone(c, 0.95); g.fillRect(-2, -2.6, 112, 1);
      for (let i = 0; i < 6; i++) {
        const whole = i === 2 || i === 3, h = whole ? 58 : 18 + r() * 38, x = 1 + i * 19;
        g.fillStyle = grad(g, x, 0, x + 8, 0, [[0, tone(c, 1.1)], [0.35, c], [1, tone(c, 0.62)]]); g.beginPath(); g.moveTo(x, -2); g.lineTo(x + 0.5, -h); if (!whole) { g.lineTo(x + 2.4, -h - 3); g.lineTo(x + 4.2, -h + 1.4); g.lineTo(x + 6, -h - 1.6); } g.lineTo(x + 7.5, -h); g.lineTo(x + 8, -2); g.fill();
        g.fillStyle = 'rgba(96,78,48,0.24)'; for (const k of [2.2, 4.1, 6]) g.fillRect(x + k, -h + 2, 0.5, h - 5); for (let y = -12; y > -h; y -= 13) g.fillRect(x, y, 8, 0.6); // žlábky a spáry
        g.fillStyle = tone(c, 0.9); g.fillRect(x - 1.4, -5, 10.8, 2.6); if (whole) { g.fillStyle = tone(c, 1.05); g.fillRect(x - 2, -h - 3, 12, 3.4); }
      }
      g.fillStyle = grad(g, 0, -68, 0, -61, [[0, tone(c, 1.12)], [1, tone(c, 0.82)]]); shape(g, [[35, -61], [36, -68], [69, -67], [71, -61]]); g.fill(); g.fillStyle = 'rgba(96,78,48,0.35)'; g.fillRect(35, -63, 36, 0.7); g.fillRect(52, -68, 0.6, 7);
      for (let i = 0; i < 7; i++) { g.fillStyle = tone(c, 0.66 + r() * 0.3); g.fillRect(r() * 104, -3 - r() * 2.4, 3 + r() * 5, 2 + r() * 2.4); }
    });
  }
  function lighthouse(o) {
    return sprite('lighthouse', o, 40, 120, (g) => {
      ground(g, 40); const w = (y) => 11 - y * 0.055, seg = (y0, y1) => shape(g, [[20 - w(y0), -y0], [20 - w(y1), -y1], [20 + w(y1), -y1], [20 + w(y0), -y0]]);
      for (let i = 0; i < 5; i++) { const c = i % 2 ? '#b0402f' : '#ebe5d6'; seg(i ? i * 19 : -o.foot, (i + 1) * 19); g.fillStyle = grad(g, 9, 0, 31, 0, [[0, tone(c, 1.06)], [0.4, tone(c, 0.98)], [1, tone(c, 0.6)]]); g.fill(); }
      g.fillStyle = '#2f3a42'; for (const y of [30, 58, 82]) { g.fillRect(18.6, -y, 3, 5); if (o.night) lights.push(() => lamp(g, 18.6, -y, 3, 5)); } door(g, 16.5, 7, 12);
      g.fillStyle = '#34383b'; g.fillRect(11, -98, 18, 3); g.fillRect(14.5, -112, 11, 2); shape(g, [[12.6, -111], [20, -120], [27.4, -111]]); g.fill(); g.strokeStyle = '#34383b'; g.lineWidth = 0.6; for (let x = 11.5; x <= 28.5; x += 3.4) { g.beginPath(); g.moveTo(x, -98); g.lineTo(x, -102); g.stroke(); } g.beginPath(); g.moveTo(11, -102); g.lineTo(29, -102); g.stroke();
    });
  }
  function hut(col, roof, o) {
    return sprite(['hut', col, roof].join(), o, 34, 42, (g, r) => {
      ground(g, 34); g.fillStyle = '#54412f'; for (const k of [1, 15, 29]) g.fillRect(k, -8, 2.6, 9 + o.foot); g.strokeStyle = '#54412f'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(2, -1); g.lineTo(15, -7); g.moveTo(17, -7); g.lineTo(30, -1); g.stroke();
      g.fillStyle = grad(g, 0, 0, 33, 0, [[0, tone(col, 1.08)], [0.7, tone(col, 0.95)], [0.72, tone(col, 0.76)], [1, tone(col, 0.72)]]); g.fillRect(0, -26, 33, 19); g.fillStyle = 'rgba(0,0,0,0.11)'; for (let y = -24; y < -7; y += 2.6) g.fillRect(0, y, 33, 0.6);
      pane(g, 5, -21.5, 5.4, 6, '#efe7d2', o.night && r() > 0.4); g.save(); g.translate(0, -7); door(g, 16, 6.4, 12); g.restore(); g.fillStyle = '#6b5238'; g.fillRect(-2, -7.6, 37, 1.8);
      g.save(); shape(g, [[-5, -25], [7, -38], [27, -38], [38, -25]]); g.clip(); g.fillStyle = grad(g, 0, -38, 0, -25, [[0, tone(roof, 1.16)], [1, tone(roof, 0.8)]]); g.fillRect(-5, -38, 44, 14); for (let x = -5; x < 39; x += 1.8) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,240,200,0.1)'; g.fillRect(x, -38, 0.8, 14); } g.restore(); g.fillStyle = 'rgba(20,12,6,0.45)'; g.fillRect(-5, -25.4, 43, 1);
    });
  }

  DF.Buildings = { put, house, ruin, church, office, factory, hangar, tower, radome, silos, mill, tent, bunker, adobe, mosque, fort, columns, lighthouse, hut };
})();
