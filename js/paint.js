/* Dogfights – předrenderovaná „malovaná“ grafika: pásy hor a kopců se šumem, osvětlením svahů,
 * sněhem, lesy a oparem; textury země; mraky. Vše procedurálně, generuje se jednou při změně scény. */
(function () {
  const DF = window.DF;
  const TAU = Math.PI * 2;

  // ------------------------------------------------------------ šum (periodický ve směru x)
  function lattice(seed, nx, ny) {
    const r = DF.rng(seed);
    const a = new Float32Array(nx * ny);
    for (let i = 0; i < a.length; i++) a[i] = r();
    return a;
  }
  // fBm: součet oktáv 2D value noise s periodou px·2^o v ose x (pás se bezešvě opakuje), v ose y po 64.
  // Volá se milionkrát za scénu, proto je šum rozepsaný přímo ve smyčce.
  function makeFbm(seed, px, oct) {
    const tabs = [];
    let norm = 0;
    for (let o = 0; o < oct; o++) { tabs.push(lattice(seed + o * 101, px << o, 64)); norm += 0.5 / (1 << o); }
    return (x, y) => {
      let s = 0, amp = 0.5;
      for (let o = 0; o < oct; o++) {
        const m = 1 << o, p = px * m, X = x * m, Y = y * m, tab = tabs[o];
        const ix = Math.floor(X), iy = Math.floor(Y);
        let fx = X - ix, fy = Y - iy;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        let x0 = ix % p; if (x0 < 0) x0 += p;
        const x1 = x0 + 1 === p ? 0 : x0 + 1, r0 = (iy & 63) * p, r1 = ((iy + 1) & 63) * p;
        const a = tab[r0 + x0], b = tab[r0 + x1], c = tab[r1 + x0], d = tab[r1 + x1];
        s += (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * amp;
        amp *= 0.5;
      }
      return s / norm;
    };
  }

  function rgb(hex) { const v = parseInt(hex.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }
  const lerp = (a, b, t) => a + (b - a) * t;
  const mixc = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /**
   * Malovaný pás krajiny (opakuje se horizontálně).
   * o: { w, amp, seed, cells, ridged, mesa, rock, grass, forest, snow, haze, hazeK, snowLine, treeLine, light, sun, trees, snowy }
   * Vrací { canvas, scale, w, h, base } – canvas v poloviční velikosti (scale = 2), base = y úpatí v px pásu (1:1).
   */
  function makeRange(o) {
    const S = 2; // poloviční rozlišení = měkčí malovaný vzhled a rychlé generování
    const cw = Math.round(o.w / S);
    const amp = o.amp / S;
    const top = 16 / S + amp * 1.05;
    const base = top; // úpatí: výška 0
    const ch = Math.ceil(base + (o.depth || 260) / S);
    const cells = o.cells || 6;
    const K = o.layers || 3; // počet hřebenů za sebou (vzadu vyšší a zamlženější)
    const TP = Math.max(4, Math.round(cw / 10)), SP = Math.max(4, Math.round(cw / 5)); // celé periody = bez švu
    const tex = makeFbm(o.seed + 7, TP, 4);
    const streak = makeFbm(o.seed + 13, SP, 3);
    const WP = Math.max(4, Math.round(cw / 40)), wind = makeFbm(o.seed + 19, WP, 1); // křivolakost hřebenů (jedna oktáva stačí)
    // profily hřebenů
    const Hs = [], Ss = [], Ls = [];
    for (let k = 0; k < K; k++) {
      const ridge = makeFbm(o.seed + k * 31, cells + k * 2, 5);
      const H = new Float32Array(cw);
      const kk = K > 1 ? k / (K - 1) : 1; // 0 = zadní, 1 = přední
      const a = amp * (1 - kk * (o.front == null ? 0.55 : o.front));
      for (let u = 0; u < cw; u++) {
        const x = (u / cw) * (cells + k * 2);
        let n = ridge(x, 0.5 + k);
        if (o.ridged) { n = 1 - Math.abs(2 * n - 1); n = Math.pow(n, 1.6); } // ostré štíty
        else n = clamp((n - 0.2) / 0.6, 0, 1);
        if (o.mesa) { const q = n * 3, f = q - Math.floor(q); n = (Math.floor(q) + Math.pow(f, 7)) / 3; } // stolové hory: plošiny a strmé srázy
        H[u] = (0.08 + 0.92 * n) * a;
      }
      const S2 = new Float32Array(cw);
      for (let u = 0; u < cw; u++) S2[u] = (H[(u + 1) % cw] - H[(u - 1 + cw) % cw]) / 2;
      Hs.push(H); Ss.push(S2);
      const L2 = new Float32Array(cw); // sklon pro osvětlení, trochu rozmazaný: předěl světla a stínu nemá schody
      for (let u = 0; u < cw; u++) { let s = 0; for (let j = -3; j <= 3; j++) s += S2[(u + j + cw) % cw] * (4 - Math.abs(j)); L2[u] = s / 16; }
      Ls.push(L2);
    }
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d');
    const im = g.createImageData(cw, ch);
    const D = im.data;
    const rock = rgb(o.rock), grass = rgb(o.grass), forest = rgb(o.forest || o.grass), snow = rgb(o.snow || '#f3f6f9');
    const snowShade = rgb(o.snowShade || '#8fa3bd');
    const haze = rgb(o.haze);
    const sun = o.sun || -1; // -1 = světlo zleva
    const ridgeYs = new Float32Array(cw); // horní obrys (pro stromy)
    // barva hřebene k v bodě (u, v)
    const shade = (k, u, v) => {
      const H = Hs[k];
      const top = base - H[u];
      const d = v - top; // hloubka pod hřebenem
      // rozhraní světla a stínu pod štítem sbíhá po svahu křivolace, ne svislým řezem
      const wob = (wind((u / cw) * WP, v / 40 + k * 3) - 0.5) * Math.min(d, 45) * 0.9 + Math.min(d, 70) * (k % 2 ? 0.3 : -0.3);
      const su0 = (((u + wob) % cw) + cw) % cw, ui = Math.floor(su0), uf = su0 - ui;
      const slope = Ls[k][ui] * (1 - uf) + Ls[k][(ui + 1) % cw] * uf;
      const kk = K > 1 ? k / (K - 1) : 1;
      const above = base - v;
      const rel = clamp(above / Math.max(1, amp), -1, 1);
      const tu = (u / cw) * TP, tv = v / 6 + k * 9;
      const n = tex(tu, tv);
      const su = (u / cw) * SP + d * 0.05 * (k % 2 ? 1 : -1), sv = v / 15 + k * 5;
      const st = streak(su, sv);
      const tl0 = (o.treeLine == null ? 0.35 : o.treeLine) + (n - 0.5) * 0.25;
      // les: skvrnitá textura korun; skála: rýhy
      const gx = rel < tl0 ? (tex(tu + 0.3, tv) - tex(tu - 0.3, tv)) * 1.1 : streak(su + 0.4, sv) - streak(su - 0.4, sv);
      // u hrany rozhoduje sklon hřebene, hlouběji reliéf (rýhy, žebra), který se v dálce/hloubce ztrácí
      const edge = Math.exp(-d / (6 + amp * 0.12));
      const relief = 0.35 + 0.65 * Math.exp(-d / (amp * 0.7));
      let light = 0.82 - slope * sun * 1.1 * edge - gx * sun * 1.1 * relief * (1 - edge * 0.6) + (n - 0.5) * 0.22 + edge * 0.08;
      light = clamp(light, 0.32, 1.3);
      // povrch podle výšky: les/tráva dole, skála výš, sníh na vrcholcích
      let col;
      const tl = tl0;
      if (rel < tl) col = mixc(forest, grass, clamp((n - 0.35) * 2.2, 0, 1));
      else col = mixc(grass, rock, clamp((rel - tl) * 4, 0, 1));
      if (o.mesa) { const band = Math.sin(above * 0.42 + n * 2.4 + k * 2) * 0.5 + 0.5; col = mixc(col, mixc(rock, [96, 52, 40], 0.55), clamp(rel * 2.2, 0, 1) * band * 0.5); } // vrstvy usazenin
      const sl = (o.snowLine == null ? 2 : o.snowLine) + (st - 0.5) * 0.3 + Math.abs(slope) * 0.5 - edge * 0.05;
      let c = [col[0] * light, col[1] * light, col[2] * light];
      // sníh: stinné svahy do modra; měkký přechod na sněhové čáře
      const s0 = mixc(snowShade, snow, clamp((light - 0.5) / 0.6, 0, 1));
      if (o.snowy) {
        // zasněžená krajina: místy prosvítají skály a lesy
        const bare = rel < sl ? clamp((st - 0.62) * 4 + Math.abs(gx) * 1.5, 0, 1) * relief : 0;
        c = mixc(s0, c, bare * 0.75);
      } else {
        const snowAmt = clamp((rel - sl) * 9, 0, 1);
        if (snowAmt > 0) c = mixc(c, s0, snowAmt);
      }
      // opar: zadní hřebeny víc, dole v údolí mlha
      const hk = clamp(o.hazeK + (1 - kk) * (o.layerHaze == null ? 0.2 : o.layerHaze) + clamp(d / (amp * 1.4), 0, 1) * 0.25 * (o.valley == null ? 1 : o.valley), 0, 0.97);
      c = mixc(c, haze, hk);
      return c;
    };
    // podíl pixelu pod obrysem hřebene q; na strmém svahu se hrana rozloží do víc řádků, jinak je zubatá
    const cover = (q, u, v) => clamp((v - (base - Hs[q][u]) + 0.5) / Math.max(1, Math.abs(Ss[q][u]) * 1.3), 0, 1);
    for (let u = 0; u < cw; u++) {
      let topAll = ch;
      for (let k = 0; k < K; k++) topAll = Math.min(topAll, base - Hs[k][u]);
      ridgeYs[u] = topAll;
      const y0 = Math.max(0, Math.floor(topAll));
      for (let v = y0; v < ch; v++) {
        // viditelný hřeben = nejbližší (nejvyšší k), jehož obrys je nad pixelem; na jeho hraně prosvítá ten za ním
        let c = null, a = 0;
        for (let q = K - 1; q >= 0 && a < 0.996; q--) {
          const w = cover(q, u, v) * (1 - a);
          if (w <= 0) continue;
          const s = shade(q, u, v);
          c = c ? mixc(s, c, a / (a + w)) : s; a += w;
        }
        if (!c) continue;
        const i = (v * cw + u) * 4;
        D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255 * a;
      }
    }
    g.putImageData(im, 0, 0);
    // stromy na hřebeni a ve svahu
    if (o.trees) {
      const r = DF.rng(o.seed + 99);
      const tc = mixc(forest, haze, o.hazeK * 0.9);
      const dark = `rgb(${tc[0] * 0.75 | 0},${tc[1] * 0.75 | 0},${tc[2] * 0.75 | 0})`;
      const lit = `rgb(${Math.min(255, tc[0] * 1.25) | 0},${Math.min(255, tc[1] * 1.25) | 0},${Math.min(255, tc[2] * 1.2) | 0})`;
      const sn = mixc(snow, haze, o.hazeK * 0.6);
      const snc = `rgb(${sn[0] | 0},${sn[1] | 0},${sn[2] | 0})`;
      for (let u = 0; u < cw; u += 1 + r() * 3) {
        const uu = Math.floor(u);
        if (r() < o.trees) continue;
        const rows = 1 + (r() < 0.5 ? 1 : 0);
        for (let k = 0; k < rows; k++) {
          const x = uu + (r() - 0.5) * 2;
          const y = base - Hs[K - 1][uu] + k * (3 + r() * 6) + 1; // na předním hřebeni
          const th = (3 + r() * 4) * (o.treeSize || 1);
          const conifer = o.conifer ? r() < 0.8 : r() < 0.25;
          const draw = (dx, dy, col) => {
            g.fillStyle = col; g.beginPath();
            if (conifer) { g.moveTo(x + dx, y - th * 1.5 + dy); g.lineTo(x + th * 0.55 + dx, y + dy); g.lineTo(x - th * 0.55 + dx, y + dy); }
            else g.ellipse(x + dx, y - th * 0.6 + dy, th * 0.55, th * 0.7, 0, 0, TAU);
            g.fill();
          };
          draw(0, 0, dark);
          draw(sun * 0.6, -0.6, lit);
          g.globalAlpha = 0.55; draw(-sun * 0.4, 0.4, dark); g.globalAlpha = 1;
          if (o.snowy) { g.globalAlpha = 0.85; g.fillStyle = snc; g.beginPath(); g.ellipse(x + sun * 0.3, y - th * (conifer ? 1.05 : 0.95), th * 0.3, th * 0.18, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
        }
      }
    }
    return { canvas: cv, scale: S, w: cw * S, h: ch * S, base: base * S };
  }

  // ------------------------------------------------------------ textura země (dlaždice 256×256, šedá – kreslí se přes soft-light)
  function makeGroundTile(seed, kind) {
    const N = 256;
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d');
    const im = g.createImageData(N, N);
    const f = makeFbm(seed, 8, 5);
    const fine = makeFbm(seed + 3, 64, 2);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const n = f((x / N) * 8, (y / N) * 8 * 0.6);
        const m = fine((x / N) * 64, (y / N) * 64 * 0.8);
        let v = 128 + (n - 0.5) * 120 + (m - 0.5) * (kind === 'snow' ? 40 : 90);
        if (kind !== 'snow' && m > 0.72) v += 40; // trsy trávy / kamínky
        const i = (y * N + x) * 4;
        D_set(im.data, i, v);
      }
    }
    g.putImageData(im, 0, 0);
    return cv;
  }
  function D_set(D, i, v) { v = clamp(v, 0, 255); D[i] = D[i + 1] = D[i + 2] = v; D[i + 3] = 255; }

  // ------------------------------------------------------------ mraky: objemové, nasvícené shora, stín dole
  // cols = [stín, tělo, nasvícený okraj] jako 'r,g,b'; full = plný oválný mrak, ve kterém se dá schovat
  function makeCloud(seed, cols, full) {
    const cv = document.createElement('canvas');
    cv.width = 480; cv.height = 200;
    const g = cv.getContext('2d');
    const r = DF.rng(seed);
    const puffs = [];
    // chomáč se vždy vejde do bitmapy, jinak by měl mrak rovně uříznutý okraj
    const add = (x, y, R) => puffs.push([clamp(x, R + 6, 474 - R), clamp(y, R + 16, 182 - R), R]);
    if (full) {
      for (let i = 0; i < 9; i++) add(90 + i * 37 + (r() - 0.5) * 14, 116 + (r() - 0.5) * 10, 40 + 12 * Math.sin((i / 8) * Math.PI) + r() * 6);
      for (let i = 0; i < 20; i++) { const t = r() * Math.PI * 2, q = 0.62 + r() * 0.3; add(240 + Math.cos(t) * 176 * q, 108 + Math.sin(t) * 58 * q, 20 + r() * 20); }
    } else {
      const n = 13 + Math.floor(r() * 6);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), bump = Math.sin(t * Math.PI), R = 20 + bump * 26 + r() * 14;
        add(66 + t * 348 + (r() - 0.5) * 30, 140 - bump * (20 + r() * 30) - R * 0.25, R);
        if (bump > 0.5 && r() < 0.6) add(66 + t * 348 + (r() - 0.5) * 50, 132, R * 0.8); // vyplnit spodek
      }
    }
    // hustota = splynutí chomáčů + šum; z ní průhlednost okraje i plastické nasvícení zleva shora
    const W0 = 480, H0 = 200, f = makeFbm(seed + 5, 12, 4), f2 = makeFbm(seed + 9, 22, 2), D = new Float32Array(W0 * H0);
    for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) {
      let m = 0;
      for (const [px, py, R] of puffs) { const ex = x - px, ey = y - py, q = 1 - (ex * ex + ey * ey) / (R * R * 1.5); if (q > 0) m += q * q; }
      if (m <= 0) continue;
      const edge = Math.min(1, x / 24, (W0 - 1 - x) / 24, y / 16, (H0 - 1 - y) / 16); // k okraji bitmapy vždy do ztracena
      D[y * W0 + x] = (1 - Math.exp(-m * 1.7) + (f(x / 40, y / 27) - 0.5) * 1.05 - 0.16) * edge;
    }
    const c0 = cols.map((c) => c.split(',').map(Number));
    const im = g.createImageData(W0, H0);
    for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) {
      const i = y * W0 + x, d = D[i];
      if (d <= 0) continue;
      const at = (ox, oy) => D[clamp(y + oy, 0, H0 - 1) * W0 + clamp(x + ox, 0, W0 - 1)];
      const slope = (at(4, 0) - at(-4, 0)) * 0.5 + (at(0, 5) - at(0, -5)); // >0 = svah ke světlu
      const l = clamp(0.6 + slope * 1.25 - (y - 96) / 135 + (f2(x / 22, y / 18 + 7) - 0.5) * 0.35, 0, 1);
      const c = l < 0.5 ? mixc(c0[0], c0[1], l * 2) : mixc(c0[1], c0[2], (l - 0.5) * 2);
      const a = clamp(d / 0.3, 0, 1);
      im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; im.data[i * 4 + 3] = 250 * a * a * (3 - 2 * a);
    }
    g.putImageData(im, 0, 0);
    return cv;
  }

  // řasy vysoko na obloze
  function makeCirrus(seed, col) {
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 160;
    const g = cv.getContext('2d'), r = DF.rng(seed);
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = 60 + r() * 420, y = 30 + r() * 90, len = 60 + r() * 150, bend = 10 + r() * 26;
      const gr = g.createLinearGradient(x, 0, x + len, 0);
      gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.3, `rgba(${col},${0.05 + r() * 0.12})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.strokeStyle = gr; g.lineWidth = 2 + r() * 9;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len * 0.6, y - 2, x + len, y - bend); g.stroke();
    }
    return cv;
  }

  // sluneční paprsky: klíny různé šířky, ke kraji se ztrácejí
  function makeRays(seed, col) {
    const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'), r = DF.rng(seed);
    g.translate(N / 2, N / 2);
    for (let a = 0; a < TAU;) {
      const w = 0.05 + r() * 0.16, al = 0.12 + r() * 0.5;
      const reach = N / 2 * (0.6 + r() * 0.4), soft = 7;
      for (let i = 0; i < soft; i++) { // klíny v sobě: do stran paprsek slábne, nemá ostrou hranu
        const gr = g.createRadialGradient(0, 0, 14, 0, 0, reach), in_ = w * 0.5 * i / soft;
        gr.addColorStop(0, `rgba(${col},${al / soft})`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, N / 2, a + in_, a + w - in_); g.fill();
      }
      a += w + 0.05 + r() * 0.2;
    }
    return cv;
  }

  // svislý pruh polární záře: dole ostrý zelený lem, nahoru do modra a fialova do ztracena
  function makeAurora() {
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 256;
    const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    for (const [at, c] of [[0, 'rgba(120,70,190,0)'], [0.3, 'rgba(110,90,200,0.22)'], [0.62, 'rgba(60,190,160,0.55)'], [0.9, 'rgba(120,255,170,1)'], [1, 'rgba(90,240,150,0)']]) gr.addColorStop(at, c);
    g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
    return cv;
  }

  // měkká záře (výbuchy, světla) jako bitmapa
  function makeGlow(c0, c1) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, `rgba(${c0},1)`); gr.addColorStop(0.25, `rgba(${c0},0.55)`); gr.addColorStop(0.6, `rgba(${c1},0.16)`); gr.addColorStop(1, `rgba(${c1},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return cv;
  }

  // strom jako bitmapa 96×128 (pata uprostřed dole): 'leaf' | 'conifer' | 'bush' | 'palm' | 'cactus'
  // topol: štíhlá koruna z drobných chomáčů listí, které míří vzhůru; nahoře řídne a prosvítá
  function paintPoplar(g, r, tone, snowy) {
    const lean = (r() - 0.5) * 9, axis = (t) => 36 + lean * t * t, wide = (t) => 21 * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * t)), 0.8) * (1 - 0.35 * t) + 2;
    g.strokeStyle = '#43342a'; g.lineCap = 'round'; g.lineWidth = 6; g.beginPath(); g.moveTo(36, 223); g.lineTo(axis(0.1), 180); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(axis(0.1), 190); g.quadraticCurveTo(axis(0.4), 120, axis(0.95), 22); g.stroke(); // kmen prosvítá mezerami
    const tufts = [];
    for (let i = 0; i < 88; i++) {
      const t = Math.pow((i + r()) / 88, 0.92), side = r() + r() - 1, w = wide(t);
      if (t > 0.6 && r() < (t - 0.6) * 0.5) continue;
      tufts.push([axis(t) + side * w, 204 - t * 190, (3 + r() * 3) * (1 - 0.4 * t), side]);
    }
    const puff = ([x, y, R, s], dx, dy, k, stretch) => { g.beginPath(); g.ellipse(x + dx, y + dy, R * k, R * k * stretch, s * 0.5, 0, TAU); g.fill(); };
    for (const q of tufts) { g.fillStyle = tone(0.56 + 0.08 * r()); puff(q, 1.4, 3, 1.25, 1.9); }
    for (const q of tufts) { g.fillStyle = tone(0.86 - q[3] * 0.16 + (r() - 0.5) * 0.12); puff(q, 0, 0, 1, 1.8); }
    g.globalAlpha = 0.75; for (const q of tufts) if (q[3] < 0.35) { g.fillStyle = tone(1.24 - q[3] * 0.14); puff(q, -q[2] * 0.3, -q[2] * 0.5, 0.5, 1.6); } g.globalAlpha = 1;
    if (snowy) for (const q of tufts) if (r() < 0.6) { g.fillStyle = 'rgba(244,248,252,0.85)'; puff(q, -0.5, -q[2] * 0.9, 0.7, 0.7); }
  }
  // holý strom: kmen se větví, větve se tenčí a stáčejí vzhůru; světlo padá zleva
  function paintBare(g, r, tone, snowy) {
    const limbs = [];
    const grow = (x, y, a, len, w, n) => {
      const bend = (r() - 0.5) * 0.5, x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len, mx = (x + x1) / 2 + Math.cos(a + 1.57) * bend * len * 0.4, my = (y + y1) / 2 + Math.sin(a + 1.57) * bend * len * 0.4;
      limbs.push([x, y, mx, my, x1, y1, w]);
      if (n) for (const s of r() < 0.35 && n < 4 ? [-1, 0.1, 1] : [-1, 1]) grow(x1, y1, a + s * (0.32 + r() * 0.34) - (a + 1.57) * 0.18, len * (0.62 + r() * 0.2), w * 0.62, n - 1);
    };
    grow(48, 127, -1.57 + (r() - 0.5) * 0.16, 36, 6.4, 4);
    g.lineCap = 'round';
    for (const [k, dx, kw] of [[0.75, 0.5, 1], [1.35, -0.4, 0.38]]) for (const [x, y, mx, my, x1, y1, w] of limbs) { g.strokeStyle = tone(k); g.lineWidth = w * kw; g.beginPath(); g.moveTo(x + dx * w * 0.5, y); g.quadraticCurveTo(mx + dx * w * 0.5, my, x1 + dx * w * 0.35, y1); g.stroke(); }
    if (snowy) for (const [x, y, , , x1, y1, w] of limbs) if (w < 5 && Math.abs(x1 - x) > 4) { g.strokeStyle = 'rgba(244,248,252,0.85)'; g.lineWidth = Math.max(1, w * 0.5); g.beginPath(); g.moveTo(x, y - w * 0.5); g.lineTo(x1, y1 - w * 0.4); g.stroke(); }
  }
  function makeTree(seed, kind, col, snowy) {
    const cv = document.createElement('canvas'); cv.width = kind === 'poplar' ? 72 : 96; cv.height = kind === 'poplar' ? 224 : 128;
    const g = cv.getContext('2d'), r = DF.rng(seed), c = rgb(col);
    const tone = (k) => `rgb(${clamp(c[0] * k, 0, 255) | 0},${clamp(c[1] * k, 0, 255) | 0},${clamp(c[2] * k, 0, 255) | 0})`;
    if (kind === 'poplar') { paintPoplar(g, r, tone, snowy); return cv; }
    if (kind === 'bare') { paintBare(g, r, tone, snowy); return cv; }
    if (kind !== 'bush') { g.fillStyle = '#43342a'; g.fillRect(45, 84, 6, 44); }
    if (kind === 'conifer') {
      for (let i = 0; i < 5; i++) {
        const y = 112 - i * 21, w = 34 - i * 5.6, h = 34;
        g.fillStyle = tone(0.68 + i * 0.03); g.beginPath(); g.moveTo(48, y - h); g.lineTo(48 + w, y); g.lineTo(48 - w, y); g.fill();
        g.fillStyle = tone(1.05 + i * 0.05); g.beginPath(); g.moveTo(48, y - h); g.lineTo(44, y - 3); g.lineTo(48 - w, y); g.fill();
        if (snowy) { g.fillStyle = 'rgba(244,248,252,0.9)'; g.beginPath(); g.moveTo(48, y - h); g.lineTo(48 + w * 0.55, y - h * 0.42); g.lineTo(48, y - h * 0.55); g.lineTo(48 - w * 0.75, y - h * 0.26); g.fill(); }
      }
    } else if (kind === 'palm') {
      g.clearRect(0, 0, 96, 128); const lean = (r() - 0.5) * 22, top = 34 + r() * 8;
      g.strokeStyle = '#7a5f40'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(48 - lean * 0.5, 127); g.quadraticCurveTo(48 - lean * 0.6, 80, 48 + lean * 0.5, top); g.stroke();
      g.strokeStyle = 'rgba(40,26,14,0.4)'; g.lineWidth = 1.4; g.beginPath(); for (let y = 120; y > top + 6; y -= 7) { const x = 48 - lean * 0.5 + lean * Math.pow((127 - y) / (127 - top), 1.6); g.moveTo(x - 3, y); g.lineTo(x + 3, y - 2); } g.stroke();
      const X = 48 + lean * 0.5;
      for (let i = 0; i < 11; i++) { // listy: oblouky se zpeřením
        const a = -Math.PI + (i + 0.5) / 11 * Math.PI * 1.24 - 0.38, L = 30 + r() * 9, ex = X + Math.cos(a) * L, ey = top + Math.sin(a) * L * 0.62 + 16, mx = X + Math.cos(a) * L * 0.6, my = top + Math.sin(a) * L * 0.75 - 7;
        for (const [w, k, dy] of [[7, 0.6, 2], [4.4, 1, 0], [1.6, 1.4, -1.4]]) { g.strokeStyle = tone(k); g.lineWidth = w; g.beginPath(); g.moveTo(X, top + dy); g.quadraticCurveTo(mx, my + dy, ex, ey + dy); g.stroke(); }
      }
      g.fillStyle = '#6b4a26'; for (const x of [-3, 2, 5]) { g.beginPath(); g.arc(X + x, top + 5, 3, 0, TAU); g.fill(); }
    } else if (kind === 'cactus') {
      g.clearRect(0, 0, 96, 128); g.lineCap = 'round';
      const arm = (x0, y0, side, h) => { g.moveTo(x0, y0); g.quadraticCurveTo(x0 + side * 17, y0, x0 + side * 17, y0 - 12); g.lineTo(x0 + side * 17, y0 - h); };
      const a1 = 26 + r() * 14, a2 = 24 + r() * 18, y1 = 96 - r() * 12, y2 = 88 - r() * 18;
      for (const [w, k, d] of [[13, 0.7, 1.4], [10, 1, 0], [3, 1.35, -2.6]]) { g.strokeStyle = tone(k); g.lineWidth = w; g.beginPath(); g.moveTo(48 + d, 126); g.lineTo(48 + d, 46); g.stroke(); g.lineWidth = w * 0.72; g.beginPath(); arm(48 + d, y1, 1, a1); arm(48 + d, y2, -1, a2); g.stroke(); }
    } else {
      const cy = kind === 'bush' ? 108 : 52, ry = kind === 'bush' ? 14 : 38, rx = kind === 'bush' ? 32 : 32, n = kind === 'bush' ? 9 : 16;
      const blobs = []; for (let i = 0; i < n; i++) { const a = r() * TAU, q = Math.sqrt(r()); blobs.push([48 + Math.cos(a) * rx * q, cy + Math.sin(a) * ry * q, (kind === 'bush' ? 8 : 12) + r() * 6]); }
      for (const [x, y, R] of blobs) { g.fillStyle = tone(0.62); g.beginPath(); g.arc(x + 1, y + 3, R, 0, TAU); g.fill(); }
      for (const [x, y, R] of blobs) { g.fillStyle = tone(0.86 + (cy - y) / 130); g.beginPath(); g.arc(x, y, R * 0.88, 0, TAU); g.fill(); }
      for (const [x, y, R] of blobs) { g.fillStyle = tone(1.18 + (cy - y) / 110); g.globalAlpha = 0.65; g.beginPath(); g.arc(x - R * 0.3, y - R * 0.35, R * 0.45, 0, TAU); g.fill(); g.globalAlpha = 1; }
      if (snowy) for (const [x, y, R] of blobs) if (y < cy + 4) { g.fillStyle = 'rgba(244,248,252,0.88)'; g.beginPath(); g.ellipse(x, y - R * 0.5, R * 0.8, R * 0.42, 0, 0, TAU); g.fill(); }
    }
    return cv;
  }

  DF.Paint = { makeRange, makeGroundTile, makeCloud, makeCirrus, makeRays, makeAurora, makeGlow, makeTree, mixc, rgb };
})();
