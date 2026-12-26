/* Dogfights – HUD: ukazatele, skóre, radar, šipky k mimoobrazovkovým cílům */
(function () {
  const DF = window.DF;
  const { PLANES, dx, clamp } = DF;
  const R = DF.Render;
  const FONT = 'Arrows,"Special Elite","Courier New",monospace';
  const DISPLAY = 'Rye,"Special Elite",Georgia,serif';
  const L = DF.t; // překlad

  // hustota bitmap: na velkém okně se HUD zvětšuje, předkreslené štítky a ikony musí zůstat ostré
  const density = () => Math.round((R.dpr || 1) * Math.max(1, hudScale()) * 100) / 100;

  // kovový štítek s nýty (dobový styl) – předkreslený do bitmapy podle rozměru (5 gradientů za štítek a snímek ušetřeno)
  const plateCache = new Map();
  function plate(ctx, x, y, w, h, alpha) {
    const dpr = density();
    const key = `${w}|${h}|${alpha}|${dpr}`;
    let c = plateCache.get(key);
    if (!c) {
      if (plateCache.size > 40) plateCache.clear();
      c = document.createElement('canvas');
      c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      plateRaw(g, 0, 0, w, h, alpha);
      plateCache.set(key, c);
    }
    ctx.drawImage(c, x, y, c.width / dpr, c.height / dpr);
  }
  function plateRaw(ctx, x, y, w, h, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.88 : alpha;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#4a3e2c'); g.addColorStop(0.5, '#2c251b'); g.addColorStop(1, '#1b1611');
    ctx.fillStyle = g;
    rr(ctx, x, y, w, h, 6); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(214,170,90,0.75)'; ctx.lineWidth = 1.5; rr(ctx, x + 2.5, y + 2.5, w - 5, h - 5, 4); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 6); ctx.stroke();
    for (const [rx, ry] of [[x + 7, y + 7], [x + w - 7, y + 7], [x + 7, y + h - 7], [x + w - 7, y + h - 7]]) {
      const rg = ctx.createRadialGradient(rx - 0.8, ry - 0.8, 0.2, rx, ry, 2.6);
      rg.addColorStop(0, '#f4dca0'); rg.addColorStop(1, '#6a5028');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(rx, ry, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // ikona letadla (životy) – vektorová kresba jednou, pak jen bitmapa
  const iconCache = new Map();
  function planeIcon(ctx, type, x, y, size, paint) {
    const dpr = density();
    const key = `${type}|${paint || ''}|${size}|${dpr}`;
    let c = iconCache.get(key);
    const W = size * 3, H = size * 1.6;
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr);
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      DF.drawPlaneIcon(g, type, W / 2, H / 2, size, paint);
      if (iconCache.size > 60) iconCache.clear(); // při změně velikosti okna vznikají další
      iconCache.set(key, c);
    }
    ctx.drawImage(c, x - W / 2, y - H / 2, W, H);
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ikony es (vlastní kresba)
  function aceIcon(ctx, k, cx, cy, s, col) {
    ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    const arrow = (x, y, a) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a - 0.5) * 6, y - Math.sin(a - 0.5) * 6); ctx.lineTo(x - Math.cos(a + 0.5) * 6, y - Math.sin(a + 0.5) * 6); ctx.closePath(); ctx.fill(); };
    if (k === 1) { ctx.beginPath(); ctx.arc(0, -2, s * 0.34, 0.9, Math.PI * 2 + 0.3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-s * 0.42, s * 0.3); ctx.lineTo(s * 0.2, s * 0.22); ctx.stroke(); arrow(s * 0.34 * Math.cos(0.3), -2 + s * 0.34 * Math.sin(0.3), 0.3 + Math.PI / 2); }
    else if (k === 2) { ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.3); ctx.lineTo(s * 0.05, s * 0.3); ctx.arc(s * 0.05, 0, s * 0.3, Math.PI / 2, -Math.PI / 2, true); ctx.lineTo(-s * 0.25, -s * 0.3); ctx.stroke(); arrow(-s * 0.4, -s * 0.3, Math.PI); }
    else if (k === 3) { for (const [x, y, r] of [[-s * 0.2, s * 0.08, s * 0.2], [s * 0.08, -s * 0.06, s * 0.24], [s * 0.3, s * 0.12, s * 0.16], [0, s * 0.18, s * 0.18]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); } }
    else { ctx.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, x = -s * 0.42 + t * s * 0.84, y = Math.sin(t * Math.PI * 3) * s * 0.22; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); arrow(s * 0.44, 0, 0); }
    ctx.restore();
  }

  function acePanel(ctx, plane, x, y, keys) {
    if (!plane || plane.st !== 'fly' || PLANES[plane.type].cls === 'bomber') return;
    const cds = plane.aceCd || [0, 0, 0, 0, 0];
    const S = 44, gap = 6;
    for (let k = 1; k <= 4; k++) {
      const px = x + (k - 1) * (S + gap);
      plate(ctx, px, y, S, S, 0.8);
      const cd = cds[k] || 0, max = DF.ACE_CD ? DF.ACE_CD[k] : 8;
      const active = plane.man && plane.man.k === k;
      aceIcon(ctx, k, px + S / 2, y + S / 2 - 3, S * 0.7, active ? '#ffe9a8' : cd > 0 ? 'rgba(200,180,140,0.45)' : '#f1d58f');
      if (cd > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.moveTo(px + S / 2, y + S / 2); ctx.arc(px + S / 2, y + S / 2, S * 0.42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (cd / max)); ctx.closePath(); ctx.fill();
        text(ctx, String(Math.ceil(cd)), px + S / 2, y + S / 2 + 5, 14, '#f1e8cf', 'center');
      }
      text(ctx, keys[k - 1], px + S - 6, y + S - 4, 10, '#c9a860', 'right');
    }
    if (plane.man) text(ctx, L('ace.' + plane.man.k) + '!', x + (S * 4 + gap * 3) / 2, DF.Touch.on ? y - 8 : y + S + 16, 13, '#ffe9a8', 'center');
  }

  function bar(ctx, x, y, w, h, frac, col, bg) {
    ctx.fillStyle = bg || 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(frac, 0, 1)), h - 2);
    ctx.strokeStyle = 'rgba(240,230,200,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  const fontPx = (size) => Math.max(size, minText);
  let minText = 0; // nejmenší písmo v logických px: na telefonu se HUD zmenšuje, popisky ale musí zůstat čitelné
  function text(ctx, s, x, y, size, col, align) {
    ctx.font = `${fontPx(size)}px ${FONT}`;
    ctx.textAlign = align || 'left';
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(s, x + 1.5, y + 1.5);
    ctx.fillStyle = col || '#f1e8cf'; ctx.fillText(s, x, y);
  }

  // text přímo na obloze: tmavý proužek pod ním, ať je čitelný i na písku, sněhu a světlých mracích
  // max: do jaké šířky se musí vejít, jinak se zmenší
  function skyText(ctx, s, x, y, size, col, max) {
    ctx.font = `${fontPx(size)}px ${FONT}`;
    let w = ctx.measureText(s).width + 18; const h = size + 5;
    if (w > max) { size = Math.max(9, Math.floor(size * max / w)); ctx.font = `${fontPx(size)}px ${FONT}`; w = ctx.measureText(s).width + 18; }
    ctx.fillStyle = 'rgba(18,13,8,0.5)'; ctx.fillRect(x - w / 2, y - size * 0.8 - 2, w, h);
    text(ctx, s, x, y, size, col, 'center');
  }

  // kolik metrů ukazuje výškoměr a vzdálenost cíle na jednotku světa: proudové letouny bojují v širším prostoru
  const metres = (g) => (g.era === 3 ? 2 : 0.5);

  function panel(ctx, g, plane, slotIdx, x, y, label, align) {
    const w = 210;
    const right = align === 'right';
    const px = right ? x - w : x;
    const sl = g.slots[slotIdx];
    const type = sl ? sl.type : (plane && plane.type);
    const sp = PLANES[type];
    const jet = sp && sp.missiles;
    const ph = jet ? 134 : 100;
    plate(ctx, px - 12, y - 10, w + 24, ph + 4);
    text(ctx, (label ? label + ' · ' : '') + (sp ? sp.name.replace('Messerschmitt', 'Me').replace('Mitsubishi ', '') : ''), px, y + 8, 13, '#f4e4b0');
    if (plane && plane.st !== 'gone') {
      const hpf = plane.hp / plane.maxhp;
      text(ctx, L('hud.hull'), px, y + 28, 11, '#c9bd98');
      bar(ctx, px + 48, y + 19, w - 48, 10, hpf, hpf > 0.5 ? '#7bb04a' : hpf > 0.25 ? '#d9a63a' : '#c9422f');
      text(ctx, L('hud.thr'), px, y + 44, 11, '#c9bd98');
      bar(ctx, px + 48, y + 35, w - 48, 10, plane.thr, '#6aa0c9');
      text(ctx, L('hud.ammo'), px, y + 60, 11, '#c9bd98');
      bar(ctx, px + 48, y + 51, w - 48, 10, plane.ammo / 120, plane.ammo < 20 ? '#c9422f' : '#e0c36a');
      const kmh = Math.round(plane.v * (sp.kmh || 0.9));
      const alt = Math.max(0, Math.round(-plane.y * metres(g)));
      const slow = !plane.stalled && plane.st === 'fly' && plane.v < sp.stall * DF.STALL_NEAR; // blízko pádové rychlosti
      text(ctx, `${kmh} km/h`, px, y + 80, 12, plane.stalled ? '#ff7a5a' : slow ? '#ffb52e' : '#f1e8cf');
      const sw = ctx.measureText(`${kmh} km/h`).width;
      if (slow) { ctx.fillStyle = '#ffb52e'; ctx.beginPath(); ctx.moveTo(px + sw + 5, y + 72); ctx.lineTo(px + sw + 14, y + 72); ctx.lineTo(px + sw + 9.5, y + 79); ctx.fill(); }
      text(ctx, `${alt} m`, px + sw + 20, y + 80, 12, '#f1e8cf');
      if (sp.bombs > 0) { // bomby jako ikonky
        for (let i = 0; i < sp.bombs; i++) {
          const bx = px + w - 6 - i * 10, by = y + 76;
          ctx.fillStyle = i < plane.bombs ? '#d8d2bc' : 'rgba(255,255,255,0.15)';
          ctx.beginPath(); ctx.ellipse(bx, by, 2.6, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(bx - 2.6, by - 9, 5.2, 2.4);
        }
      }
      if (jet) {
        text(ctx, 'AB', px, y + 100, 11, '#c9bd98');
        bar(ctx, px + 48, y + 91, w - 48, 8, plane.fuel == null ? 1 : plane.fuel, plane.ab ? '#ff9a3a' : '#d08a4a');
        // rakety jako ikonky
        text(ctx, L('hud.missiles'), px, y + 118, 11, '#c9bd98');
        for (let i = 0; i < Math.max(sp.missiles, plane.missiles || 0); i++) { // i rakety navíc z bedny
          const mx = px + 56 + i * 11, my = y + 113;
          ctx.fillStyle = i < plane.missiles ? '#ece9dc' : 'rgba(255,255,255,0.15)';
          ctx.fillRect(mx, my, 8, 3); ctx.fillRect(mx - 1, my - 1.5, 2, 6);
        }
        text(ctx, L('hud.flares', { n: plane.flares }), px + w, y + 118, 12, plane.flares ? '#f1e8cf' : '#c9422f', 'right');
      }
      // varování pod štítkem (proti botům až pod řadou zbývajících letounů)
      let wy = y - 24 + warnTop(g, slotIdx);
      if (plane.stalled) { text(ctx, L('hud.stall'), px + w / 2, wy, 18, '#ff7a5a', 'center'); wy += 24; }
      if (plane.warn && Math.floor(R.time() * 6) % 2 === 0) text(ctx, L('hud.missile'), px + w / 2, wy, 20, '#ff5a3a', 'center');
    } else if (sl) {
      text(ctx, sl.waiting ? L('hud.down') : '', px, y + 36, 14, '#e8a070');
    }
    if (plane && plane.st === 'fly') { // dočasná vylepšení z beden: znak a ubývající čas vedle štítku
      const tight = !right && R.size().w / hudScale() < 900; // úzké okno: vedle štítku už je skóre
      let by = tight ? Math.max(y + ph + 58, matesEnd(g, slotIdx) + 12) : y + 8;
      for (const k of ['power', 'armor']) {
        if (!(plane[k] > 0)) continue;
        const bx = right ? px - 32 : tight ? px + w - 4 : px + w + 32, u = plane[k] / DF.BOOSTS[k];
        ctx.fillStyle = 'rgba(20,14,8,0.6)'; ctx.beginPath(); ctx.arc(bx, by, 15, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = k === 'power' ? '#ff9a3a' : '#9fd0f2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx, by, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * u); ctx.stroke();
        ctx.save(); ctx.translate(bx, by); ctx.scale(0.82, 0.82); DF.boostIcon(ctx, k); ctx.restore();
        by += 38;
      }
    }
    if (g.coop && sl) { // ve dvou má každý svoje body a sérii
      text(ctx, String(sl.score || 0), px, y + ph + 12, 14, '#f6dc96');
      text(ctx, '×' + (sl.mult || 1), px + w, y + ph + 12, 14, (sl.mult || 1) > 1 ? '#ffb85a' : '#b8a27a', 'right');
    }
  }

  // náš bombardér, kterého hráč doprovází
  const escortOf = (g) => (g.slots[0] ? g.planes.find((p) => p.slot < 0 && p.st === 'fly' && p.side === g.slots[0].side && PLANES[p.type].cls === 'bomber') : null);
  const wingOf = (g) => g.planes.find((p) => p.wing && p.st === 'fly');

  // průzkum: všechno je vyfocené, zbývá návrat
  // Bitva o frontu: pruh s podílem území, zbývající čas a přerušené zásobování
  function frontBar(ctx, g, w, y) {
    const share = g.frontShare(), bw = Math.min(380, w * 0.4), x = w / 2 - bw / 2, left = Math.max(0, DF.FRONT.time - g.t), at = x + bw * share;
    const seconds = Math.ceil(left), clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    ctx.fillStyle = 'rgba(18,13,8,0.75)'; ctx.fillRect(x - 3, y - 11, bw + 6, 14);
    ctx.fillStyle = '#6fae62'; ctx.fillRect(x, y - 8, bw * share, 8); ctx.fillStyle = '#c9503a'; ctx.fillRect(at, y - 8, bw * (1 - share), 8);
    ctx.fillStyle = 'rgba(255,246,220,0.75)'; ctx.fillRect(w / 2 - 0.75, y - 11, 1.5, 14); // polovina
    ctx.fillStyle = '#fff6dc'; ctx.strokeStyle = 'rgba(18,13,8,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(at - 6, y - 16); ctx.lineTo(at + 6, y - 16); ctx.lineTo(at, y - 7); ctx.closePath(); ctx.stroke(); ctx.fill();
    skyText(ctx, L('fr.hud', { p: Math.round(share * 100), t: clock }), w / 2, y + 19, 14, left < 45 ? '#ff9a6a' : share >= 0.5 ? '#cfe6b8' : '#f0c080');
    const cut = g.bases.filter((b) => b.kind === 'depot' && b.dead).map((b) => L(b.home ? 'fr.cutUs' : 'fr.cut', { s: Math.max(1, Math.ceil(b.hitT || 0)) }));
    if (cut.length) skyText(ctx, cut.join('  ·  '), w / 2, y + 38, 12, '#f0c080');
  }
  const goHome = (g) => !!(g.levelDef && g.levelDef.recon && g.targets.length && !g.targetsLeft() && !g.over);
  // za kolik sekund dojede k letci hlídka
  const patrolIn = (g, t) => { const eta = g.patrolEta(t); return eta == null ? '' : ` ${Math.ceil(eta)} s`; };

  // stav vedlejších cílů: { s: text, hot: hoří }
  function goalTexts(g) {
    const out = [];
    for (const q of g.goals || []) {
      if (q.st !== 'open') continue;
      const s = q.eta == null ? null : Math.ceil(q.eta), target = DF.targetName('airship', g.era);
      if (q.k === 'scout') { const run = q.flee; out.push({ s: run ? L('goal.scout.run') : L('goal.scout.eta', { s: s || 0 }), hot: run }); }
      else if (q.k === 'base' && g.home) { const p = Math.round(100 * g.home.hp / g.home.maxhp); out.push({ s: s == null ? L('goal.base.ok', { p }) : L('goal.base.eta', { s, p }), hot: (s != null && s < 12) || p < 50 }); }
      else if (q.k === 'escort') { const b = escortOf(g); if (b) { const p = Math.round(100 * b.hp / b.maxhp); out.push({ s: L('goal.escort.ok', { p }), hot: p < 45 }); } }
      else if (q.k === 'column' && s != null) out.push({ s: L('goal.column.eta', { s }), hot: s < 25 });
      else if (q.k === 'front' && s != null) out.push({ s: L('goal.front.eta', { s, target }), hot: s < 25 });
    }
    const lv = g.levelDef || {}, pct = (b) => Math.round(100 * b.hp / b.maxhp);
    if (lv.city && !g.over) { // stav města zůstává vidět i po ztrátě bonusu: jeho pád je prohra
      const all = g.blocks(), a = all.filter((b) => !b.dead).length, q = (g.goals || []).find((o) => o.k === 'city'), eta = q && q.eta != null ? Math.ceil(q.eta) : g.raidEta();
      out.push({ s: L(eta == null ? 'goal.city.ok' : 'goal.city.eta', { s: eta, a, b: all.length }), hot: a < DF.CITY_KEEP || (eta != null && eta < 12) });
    }
    if (lv.column && g.home && g.home.hp < g.home.maxhp && !g.over) out.push({ s: L('goal.column.fire', { p: pct(g.home) }), hot: true });
    return out;
  }

  // Název klávesy v textu výcviku: uzavřený do ‹ ›, mezery uvnitř nezalomitelné; kreslí se zvýrazněný a bez závorek.
  const KEY = /‹([^›]*)›/g;
  const markKeys = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `‹${v.replace(/ /g, '\u00a0')}›`]));
  function keyText(ctx, s, x, y, size) {
    ctx.font = `${fontPx(size)}px ${FONT}`;
    const parts = s.split(/(‹[^›]*›)/).filter(Boolean).map((q) => { const t = q.replace(KEY, '$1'); return { t, key: t !== q, w: ctx.measureText(t).width }; });
    let cx = x - parts.reduce((n, q) => n + q.w, 0) / 2;
    for (const q of parts) { text(ctx, q.t, cx, y, size, q.key ? '#ffd36a' : '#f6ecd0'); cx += q.w; }
  }

  // zalomení textu na řádky do šířky max (podle právě nastaveného písma)
  function wrap(ctx, s, max) {
    const out = []; let line = '';
    for (const word of s.split(' ')) { const next = line ? line + ' ' + word : word; if (line && ctx.measureText(next.replace(KEY, '$1')).width > max) { out.push(line); line = word; } else line = next; }
    out.push(line);
    return out;
  }

  // výcvik: štítek s právě plněným krokem a jeho postupem
  const TRAIN_W = 600;
  let trainH = 84; // roste s počtem řádků (náhradní písmo bývá širší)
  // Výcvik nemá skóre: štítek leží úplně nahoře a radar pod ním. V úzkém okně by zakryl panel letounu, tam je až pod ukazateli.
  const trainWide = (w) => w / 2 - TRAIN_W / 2 >= 255;
  const trainTop = (g, w) => (trainWide(w) ? 8 : g.era === 3 ? 160 : 122);
  const trainRadar = (w) => (trainWide(w) ? 8 + trainH + 10 : 70);
  function trainPanel(ctx, tr, w) {
    const x = w / 2 - TRAIN_W / 2, y = trainTop(tr.g, w), step = tr.step;
    ctx.font = `16px ${FONT}`;
    const lines = step ? wrap(ctx, L('tr.step.' + step + (ringSeen ? 'Aim' : tr.far ? 'Far' : ''), markKeys(trainKeys())), TRAIN_W - 60) : [];
    trainH = 84 + Math.max(0, lines.length - 2) * 21;
    plate(ctx, x, y, TRAIN_W, trainH, 0.86);
    if (!step) { ctx.font = `24px ${DISPLAY}`; ctx.textAlign = 'center'; ctx.fillStyle = '#b8e08a'; ctx.fillText(L('tr.good'), w / 2, y + 50); return; }
    text(ctx, `${L('tr.name')} · ${tr.i + 1} / ${tr.list.length}`, w / 2 - 142, y + trainH - 11, 13, '#c9a860', 'right');
    lines.forEach((s, i) => keyText(ctx, s, w / 2, y + (lines.length > 1 ? 28 : 38) + i * 21, 16));
    bar(ctx, w / 2 - 130, y + trainH - 19, 260, 8, tr.prog, '#b8e08a');
  }
  // názvy kláves (nebo tlačítek gamepadu) do textů výcviku
  function trainKeys() {
    const rot = DF.Input.ctrl === 'rot', key = (k) => L('tr.mouse.' + k);
    if (DF.Touch.on) return Object.fromEntries(['turn', 'thrUp', 'thrDown', 'fire', 'bomb', 'ace', 'missile', 'flare'].map((k) => [k, L('tr.touch.' + k)]));
    if (DF.Input.hasPad()) return { turn: L('tr.stick'), thrUp: 'RT', thrDown: 'LT', fire: 'A', bomb: 'X', ace: 'd-pad', missile: 'B', flare: 'Y' };
    if (DF.Input.ctrl === 'mouse') return { turn: key('turn'), thrUp: key('thrUp'), thrDown: key('thrDown'), fire: key('fire'), bomb: key('bomb'), ace: '1–4', missile: key('missile'), flare: 'C' };
    return { turn: rot ? '↑ / ↓' : 'W / S', thrUp: rot ? '→' : 'D', thrDown: rot ? '←' : 'A', fire: L('key.space'), bomb: L(rot ? 'tip.bombRot' : 'tip.bombPilot'), ace: '1–4', missile: 'R', flare: 'C' };
  }

  // hlášky uprostřed pod ukazateli (další vlna, splněný či ztracený cíl)
  let banners = [];
  function drawBanners(ctx, w) {
    const now = R.time();
    banners = banners.filter((b) => now - b.t < b.hold && now >= b.t);
    banners.forEach((b, i) => {
      const k = now - b.t;
      ctx.globalAlpha = clamp(Math.min(k / 0.2, (b.hold - k) / 0.6), 0, 1);
      ctx.font = `22px ${DISPLAY}`; ctx.textAlign = 'center';
      const y = topPad + 42 + i * 32 - 10 * (1 - clamp(k / 0.2, 0, 1));
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(20,12,5,0.75)'; ctx.strokeText(b.s, w / 2, y);
      ctx.fillStyle = b.col; ctx.fillText(b.s, w / 2, y);
    });
    ctx.globalAlpha = 1;
  }

  // titulek na začátku letu: název mise nebo režimu; pod letounem, ať ho nezakrývá (při dotyku je dole nápověda)
  const TITLE_T = 3;
  function drawTitle(v) {
    const { ctx, g, w, h } = v, k = clamp(Math.min(g.t / 0.35, (TITLE_T - g.t) / 0.7), 0, 1);
    if (g.t > TITLE_T || g.training || !k) return;
    const bots = g.mode === 'bots', name = !bots ? L('era.duel') : g.survival ? L('sv.name') : g.cfg.front ? L('fr.name') : g.cfg.orders ? DF.ordersName(g.cfg.orders) : DF.levelName(g.cfg.level);
    const sub = !bots ? L('hud.toKills', { n: g.target || g.cfg.target }) : g.survival ? L('sv.desc') : g.cfg.front ? DF.eraName(g.era) : g.cfg.orders ? `${L('ord.name')} · ${DF.eraName(g.era)}` : L('brief.mission', { n: g.cfg.level + 1, total: DF.LEVELS.length, era: DF.eraName(g.era) });
    ctx.save(); ctx.globalAlpha = k; ctx.translate(w / 2, h * (DF.Touch.on ? 0.36 : 0.68)); const s = 0.94 + 0.06 * Math.min(1, g.t / 0.5); ctx.scale(s, s);
    ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.font = `50px ${DISPLAY}`;
    ctx.strokeStyle = 'rgba(20,12,5,0.8)'; ctx.lineWidth = 8; ctx.strokeText(name, 0, 0); ctx.fillStyle = '#f6dc96'; ctx.fillText(name, 0, 0);
    const W = ctx.measureText(name).width / 2 + 46; ctx.fillStyle = 'rgba(214,170,90,0.9)'; ctx.fillRect(-W, 18, W * 2, 2);
    text(ctx, sub, 0, 44, 16, '#f1e8cf', 'center');
    ctx.restore();
  }

  const TOP = 150; // výška horních ukazatelů (skóre, radar, úkoly) v logických px
  const SPLIT_TOP = [100, 40]; // totéž při rozdělené obrazovce: radar leží na předělu obou polovin
  let topPad = TOP; // totéž pro právě kreslenou hru: ve výcviku i se štítkem úkolu
  // Úzká / nízká okna: celý HUD se zmenší a rozvrhne na logickou šířku ≥ 1000 px, aby se panely nepřekrývaly.
  // Na velkých oknech naopak roste s obrazem, jinak by na velkém monitoru nešel přečíst.
  const hudScale = () => { const sz = R.size(), k = Math.min(sz.w / 1000, sz.h / (DF.Touch.on ? 520 : 600)); return k < 1 ? Math.max(0.45, k) : clamp(Math.min(sz.w / 1440, sz.h / 810), 1, 2.6); };
  const COL = {
    ally: { arrow: 'rgba(110,190,120,0.85)', text: '#9fd6a4', dot: '#8fd69a' },
    foe: { arrow: 'rgba(238,78,56,0.95)', text: '#ffb5a0', dot: '#f0593f' },
    raid: { arrow: 'rgba(255,160,50,0.98)', text: '#ffd08a', dot: '#ff9d2e' }, // bombardér, kterého je třeba zastavit
  };
  // nepřátelský bombardér v misi, kde na něm záleží: ohrožuje letiště, město nebo frontu
  const raider = (g, p) => PLANES[p.type].cls === 'bomber' && p.side !== (g.slots[0] || {}).side && !!g.levelDef && !!(g.levelDef.home || g.levelDef.city || g.cfg.front);

  // jak hráči říkat: jeho jméno, jinak Hráč 1–4
  const who = (g, s) => (g.cfg.players[s] && g.cfg.players[s].name) || L('who', { n: s + 1 });
  // Má letoun člověka v online hře nést jméno? Dvěma hráčům beze jmen stačí „spoluhráč“.
  const named = (g, s) => s >= 0 && !!g.cfg.online && (g.slots.length > 2 || !!(g.cfg.players[s] || {}).name);
  // spoluhráči v online hře: jméno a výdrž, nebo za jak dlouho se vrátí
  const matesOf = (g, me) => (g.cfg.online && g.slots[me] ? g.slots.map((q, i) => i).filter((i) => i !== me && g.slots[i].side === g.slots[me].side) : []);
  // Kdo ze spoluhráčů potřebuje pomoc: míří na něj raketa, nebo rychle přišel o pětinu trupu. Zvýrazní se nejvýš jeden.
  let hulls = new Map(); // pozice hráče -> { id letounu, log: [[čas, trup]], hot: do kdy zvýraznit }
  function inTrouble(g, me) {
    const t = R.time(); let worst = null;
    for (const i of matesOf(g, me)) {
      const p = g.humanPlane(i); let q = hulls.get(i);
      if (!p || p.st !== 'fly') { hulls.delete(i); continue; }
      if (!q || q.id !== p.id) hulls.set(i, q = { id: p.id, log: [], hot: 0 });
      q.log.push([t, p.hp]); while (q.log[0][0] < t - 1.5) q.log.shift();
      if (q.log[0][1] - p.hp >= p.maxhp * 0.2) q.hot = t + 2;
      const k = p.warn ? 2 : q.hot > t ? 1 : 0, hp = p.hp / p.maxhp;
      if (k && (!worst || k > worst.k || (k === worst.k && hp < worst.hp))) worst = { slot: i, k, hp };
    }
    return worst;
  }
  const matesTop = (g) => (g.era === 3 ? 172 : 138) + (g.coop ? 10 : 0); // ve spolupráci je nad nimi řádek s vlastním skóre
  // kde pod štítkem letounu začínají varování před pádem a raketou
  const warnTop = (g, s) => Math.max((g.era === 3 ? 158 : 124) + (g.mode === 'bots' ? (wingOf(g) ? 64 : 42) : 20), matesEnd(g, s) + 8);
  const matesEnd = (g, me) => { const n = matesOf(g, me).length; return n ? matesTop(g) + 17 * n : 0; }; // kde seznam končí
  function drawMates(v, me) {
    const { ctx, g } = v;
    matesOf(g, me).forEach((i, k) => {
      const y = matesTop(g) + k * 17, sl = g.slots[i], p = g.humanPlane(i), on = p && p.st === 'fly';
      text(ctx, named(g, i) ? who(g, i) : L('hud.mate'), 24, y, 11, on ? '#9fd6a4' : '#b8a27a');
      if (v.alarm && v.alarm.slot === i) text(ctx, L(v.alarm.k > 1 ? 'hud.mateMissile' : 'hud.mateHit'), 206, y, 11, '#ffb52e');
      if (on) bar(ctx, 118, y - 9, 80, 9, p.hp / p.maxhp, p.hp < p.maxhp * 0.35 ? '#d8553c' : '#7bb04a');
      else if (!sl.out && sl.waiting && (g.mode !== 'bots' || sl.lives > 0)) text(ctx, Math.max(0, sl.respawnT).toFixed(1) + ' s', 118, y, 11, '#f0c8a0');
      else text(ctx, '–', 118, y, 11, '#b8a27a');
    });
  }

  // Pohled jednoho hráče (nebo obou, když mají společný obraz): panely, esa, šipky k cílům mimo obraz.
  // v: { ctx, g, w, h, wts, split, local, coop, duel, mySide }, y0–y1 = svislý rozsah pohledu
  function drawView(v, slots, y0, y1) {
    const { ctx, g, w, h, wts, split, local } = v;
    const lower = split && slots[0] === 1;
    const jet = g.era === 3, panelH = jet ? 148 : 114; // výška panelu letounu i s okrajem
    v.alarm = local || g.over ? null : inTrouble(g, slots[0]);
    // dva hráči u jedné obrazovky: panel hráče 1 vlevo, hráče 2 vpravo
    for (const s of slots) {
      const right = local && s === 1;
      panel(ctx, g, g.humanPlane(s), s, right ? w - 24 : 24, y0 + 24, local ? L(right ? 'hud.p2' : 'hud.p1') : '', right ? 'right' : 'left');
    }
    // šipky k cílům mimo obrazovku: leží na okraji plochy pod ukazateli a navzájem se nepřekrývají
    const box = { l: 38, r: w - 38, t: split ? y0 + SPLIT_TOP[lower ? 1 : 0] + 14 : topPad + 22 + 20 * feed.length, b: split && !lower ? y1 - 46 : y1 - 40 };
    const arrows = [];
    // group: šipky stejného druhu u stejného okraje se sloučí do jedné s počtem
    // prio: když se u okraje všechny nevejdou, zůstanou ty s nejnižším číslem (0 = ohrožené letiště) a z nich nejbližší
    // force: cíl je sice v obraze, ale pod ukazateli
    const addArrow = (wx, wy, prio, kind, col, label, labelCol, group, force) => {
      const sp = wts(wx, wy);
      if (!force && sp.x > box.l && sp.x < box.r && sp.y > box.t - 14 && sp.y < box.b) return;
      const cx = (box.l + box.r) / 2, cy = (box.t + box.b) / 2, vx = sp.x - cx, vy = sp.y - cy;
      const kx = (box.r - box.l) / 2 / Math.max(1, Math.abs(vx)), ky = (box.b - box.t) / 2 / Math.max(1, Math.abs(vy)), k = Math.min(kx, ky);
      const side = kx < ky ? (vx < 0 ? 'l' : 'r') : (vy < 0 ? 't' : 'b'), d = Math.hypot(vx, vy), same = group && arrows.find((q) => q.label === label && q.side === side);
      const at = { x: cx + vx * k, y: cy + vy * k, a: Math.atan2(vy, vx), d };
      if (same) { same.n++; if (d < same.d) Object.assign(same, at); return; } // ukazuje na nejbližší z nich
      arrows.push(Object.assign(at, { side, prio, kind, col, label, labelCol, n: 1 }));
    };
    const goalArrow = (x, y, label) => addArrow(x, y, 1, 'target', 'rgba(245,210,90,0.95)', label.toUpperCase(), '#f5d25a', true);
    const shared = slots.length > 1, me = g.eyes(slots[0]), mine = (g.slots[slots[0]] || {}).side;
    for (const p of g.planes) {
      if (p.st !== 'fly') continue;
      const c = teamColor(v, p);
      if (!shared && me && p.id === me.id) { if (local) planeMark(v, p, c, y0, y1); else selfMark(v, p); continue; }
      if (p.side !== mine && (!v.duel || split) && g.hidden(p)) continue; // v mraku o něm nevíme
      const tag = named(g, p.slot) ? nameTag(v, p, c, slots[0]) : false;
      planeMark(v, p, c, y0, y1);
      const help = v.alarm && p.slot === v.alarm.slot; if (tag) continue; // je vidět i se jménem, šipka by jen překážela
      const mate = local && p.slot >= 0 ? p.slot + 1 + ' · ' : named(g, p.slot) ? who(g, p.slot) + ' ' : v.coop && p.slot >= 0 ? L('hud.mate') + ' ' : c === COL.ally && PLANES[p.type].cls === 'bomber' ? L('hud.bomber') + ' ' : c === COL.raid ? L('hud.raider') + ' ' : '';
      addArrow(p.x, p.y, p.slot >= 0 || p.escort || c === COL.raid ? 1 : 2, 'plane', help ? 'rgba(255,181,46,0.98)' : c.arrow, me ? mate + Math.round(Math.hypot(dx(me.x, p.x), p.y - me.y) * metres(g)) + ' m' : '', c.text, false, tag === null);
    }
    for (const b of g.bases || []) {
      if (b.dead) continue;
      const raid = b.home && (g.goals || []).find((q) => q.k === 'base' && q.eta != null && q.eta < 40);
      if (g.cfg.front && b.side === mine) continue;
      if (!b.home) { goalArrow(b.x, b.y - b.h, L(g.training || g.cfg.front ? 'hud.depot' : 'hud.foeBase')); groundMark(v, b.x, b.y - b.h - 38, y0, y1); }
      else if (b.kind === 'block') { if (g.home === b) addArrow(b.x, b.y - b.h, 0, 'base', 'rgba(110,190,120,0.9)', L('hud.city'), '#9fd6a4'); } // jedna šipka za celé město
      else if (raid && raid.eta < 15) addArrow(b.x, b.y - b.h, 0, 'base', `rgba(255,120,80,${0.7 + 0.3 * Math.sin(R.time() * 7)})`, L('hud.home'), '#ff9a7a'); // nálet je tu
      else if (raid || goHome(g)) addArrow(b.x, b.y - b.h, 0, 'base', 'rgba(110,190,120,0.9)', L('hud.home'), '#9fd6a4');
    }
    for (const q of g.targets || []) {
      if (q.dead || !g.needed(q)) { if (!q.dead && g.cfg.front && q.side !== mine) groundMark(v, q.x, q.y - q.h - 26, y0, y1); continue; }
      const men = q.kind === 'airman', eta = men ? g.patrolEta(q) : null, col = 'rgba(245,210,90,0.95)';
      if (men) addArrow(q.x, q.y - 100, 0, 'target', eta != null && eta < 20 ? 'rgba(255,120,80,0.95)' : col, L('hud.airman').toUpperCase() + patrolIn(g, q), '#f5d25a');
      else goalArrow(q.x, q.kind === 'photo' ? q.y - 130 : q.dir ? q.y - 30 : q.y, DF.targetName(q.kind, g.era));
      if (q.dir) groundMark(v, q.x, q.y - q.h - 34, y0, y1);
    }
    if (g.cfg.front && g.line && !g.over) addArrow(g.line.x, DF.terrain(g.line.x) - 60, 0, 'base', 'rgba(255,240,205,0.95)', L('fr.line').toUpperCase(), '#fff0cd');
    for (const k of g.pickups || []) addArrow(k.x, k.y, 3, 'base', 'rgba(120,220,140,0.85)');
    // u levého a pravého okraje až pod panelem letounu (a pod řadou životů)
    let topL = box.t, topR = box.t;
    if (split) { if (lower) topR = y0 + panelH + 34; else topL = y0 + panelH + 34; }
    else if (g.mode === 'bots' && !local) topL += (jet ? 52 : 18) + (wingOf(g) ? 20 : 0);
    else if (jet) { topL += 24; if (local) topR += 24; }
    const mates = local ? [] : matesOf(g, slots[0]);
    if (mates.length) { drawMates(v, slots[0]); topL = Math.max(topL, matesEnd(g, slots[0]) + 10); }
    const own = !split && !local && g.humanPlane(slots[0]), alarms = own && own.st === 'fly' ? (own.stalled ? 1 : 0) + (own.warn ? 1 : 0) : 0;
    if (alarms) topL = Math.max(topL, warnTop(g, slots[0]) + 24 * alarms); // šipka ani její popisek nesmí překrýt varování
    ctx.font = `${fontPx(11)}px ${FONT}`;
    for (const q of arrows) {
      if (q.n > 1) q.label += ' ×' + q.n;
      q.half = q.label ? Math.max(28, ctx.measureText(q.label).width / 2) + 6 : 14; // popisek celý na obrazovce
    }
    // na telefonu: šířka pruhu s tlačítky zbraní vpravo dole a výška řady es dole, kam šipky ani popisky nesmí
    const touch = DF.Touch.on && !local ? 240 / v.hk : 0, low = touch ? (DF.Touch.aceBottom + DF.Touch.aceSize) / v.hk : 0;
    // v rohu má přednost šipka z horního nebo dolního okraje, ta z boku se odsune
    const corner = (side, at) => (arrows.some((q) => q.side === at && !q.off && (side === 'l' ? q.x < 130 : q.x > w - 130)) ? (at === 'b' ? 62 : 40) : 0); // popisek je u dolního okraje nad šipkou, jinde pod ní
    for (const side of ['t', 'b', 'l', 'r']) { // rozestupy podél okraje: svisle podle výšky, vodorovně podle šířky popisků
      const vert = side === 'l' || side === 'r', ax = vert ? 'y' : 'x', gap = (p, q) => (vert ? 40 : p.half + q.half);
      const aces = vert && local && slots.includes(side === 'l' ? 0 : 1); // v rohu dole leží ikony es
      const under = side === 't' && g.mode === 'bots' && !local ? (jet ? 306 : wingOf(g) || mates.length ? 206 : 0) : mates.length ? 206 : 0; // řada zbývajících letounů a wingman vlevo
      const duel = side === 't' && g.mode === 'versus' && !split; // v souboji sahají štítky letounů níž než radar
      const lo = side === 'l' ? topL + corner(side, 't') : side === 'r' ? topR + corner(side, 't') : duel || (split && !lower && side === 't') ? 262 : Math.max(box.l, under);
      const hi = touch && side === 'b' ? w - touch : touch && side === 'r' ? box.b - low - 40 : vert ? (aces ? y1 - (split && !lower ? 116 : 92) : box.b - corner(side, 'b')) : (duel && local) || (split && lower && side === 't') ? w - 262 : box.r;
      let list = arrows.filter((q) => q.side === side).sort((p, q) => p[ax] - q[ax]);
      const need = () => list.reduce((sum, q, i) => sum + (i ? gap(list[i - 1], q) : 0), 0);
      while (list.length > 1 && need() > hi - lo) { const last = list.reduce((p, q) => (q.prio > p.prio || (q.prio === p.prio && q.d > p.d) ? q : p)); last.off = true; list = list.filter((q) => q !== last); }
      if (list.length) list[0][ax] = Math.max(lo, list[0][ax]);
      for (let i = 1; i < list.length; i++) list[i][ax] = Math.max(list[i][ax], list[i - 1][ax] + gap(list[i - 1], list[i]));
      for (let i = list.length - 1, max = hi; i >= 0; i--) { list[i][ax] = Math.max(lo, Math.min(list[i][ax], max)); if (i) max = list[i][ax] - gap(list[i - 1], list[i]); }
    }
    if (touch) for (const q of arrows) { // uhnout i ikonám es dole a tlačítkům zbraní vpravo
      if (q.side === 'b') q.y -= low; else if (q.side === 'r' && q.y > y1 - (jet ? 270 : 125) / v.hk) q.x = w - touch;
    }
    for (const q of arrows) {
      if (q.off) continue;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.fillStyle = q.col;
      ctx.strokeStyle = 'rgba(18,13,8,0.75)'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.beginPath(); // tmavý obrys: červená šipka se na rudém nebi jinak ztratí
      if (q.kind === 'base') { ctx.moveTo(-6, -6); ctx.lineTo(6, -6); ctx.lineTo(14, 0); ctx.lineTo(6, 6); ctx.lineTo(-6, 6); }
      else { const s = q.kind === 'target' ? 1.12 : 1; ctx.moveTo(14 * s, 0); ctx.lineTo(-8 * s, -9 * s); ctx.lineTo(-4 * s, 0); ctx.lineTo(-8 * s, 9 * s); }
      ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
      if (q.label) text(ctx, q.label, clamp(q.x, q.half, w - q.half), q.side === 'b' ? q.y - 14 : q.y + 24, 11, q.labelCol, 'center');
    }
    // esa: hráč 1 vlevo dole, hráč 2 vpravo dole; jeden hráč vpravo nahoře
    const aces = !g.training || g.training.reached('ace');
    if (local) for (const s of slots) acePanel(ctx, g.humanPlane(s), s ? w - 24 - 194 : 24, y1 - (split && !lower ? 94 : 64), s ? ['N1', 'N2', 'N3', 'N4'] : ['1', '2', '3', '4']);
    else if (DF.Touch.on && aces) { // pod prsty: dole uprostřed, stejně velké jako dotykové plochy (viz #touch .t-aces)
      const s = DF.Touch.aceSize / 50 / v.hk;
      ctx.save(); ctx.translate(DF.Touch.aceX / v.hk - 97 * s, h - DF.Touch.aceBottom / v.hk - 50 * s); ctx.scale(s, s); acePanel(ctx, g.humanPlane(slots[0]), 0, 0, ['', '', '', '']); ctx.restore();
    } else if (aces) acePanel(ctx, g.humanPlane(slots[0]), w - 24 - 194, 14, ['1', '2', '3', '4']);
    aimRing(v);
    // vlastní letoun v mraku: nepřítel ho nevidí
    for (const s of slots) {
      const p = g.humanPlane(s);
      if (p && p.st === 'fly' && g.hidden(p)) { const q = wts(p.x, p.y); text(ctx, L('hud.hidden'), q.x, q.y + 52, 12, '#e6eef5', 'center'); }
    }
    // oznámení o novém letounu
    for (const s of slots) {
      const sl = g.slots[s];
      if (!sl || !sl.waiting || g.over) continue;
      if (sl.out) { text(ctx, (local ? L('hud.playerN', { n: s + 1 }) : '') + L('hud.out'), w / 2, y1 - 92, 14, '#f0c8a0', 'center'); continue; } // sleduje spoluhráče, nápis nesmí překážet
      const yy = split ? y0 + (y1 - y0) * 0.55 : local ? h * 0.5 + s * 28 : h * 0.45;
      const who = local && !split ? L('hud.playerN', { n: s + 1 }) : '';
      const msg = g.mode === 'bots' && sl.lives <= 0 ? L('hud.lastDown') : L('hud.nextPlane', { s: Math.max(0, sl.respawnT).toFixed(1) });
      text(ctx, who + msg, w / 2, yy, 20, '#f0c8a0', 'center');
    }
  }

  // výcvik a první mise: kroužek v místě, kam má mířit příď, spojený s cílem
  let ringSeen = false; // kroužek je právě vidět: jen pak na něj smí odkazovat rada
  function aimRing(v) {
    const tr = v.g.training, aim = tr ? tr.aim && { at: tr.aim, foe: tr.st.p } : v.aim;
    ringSeen = false;
    if (!aim) return;
    const { ctx } = v, a = v.wts(aim.at.x, aim.at.y), b = v.wts(aim.foe.x, aim.foe.y);
    ringSeen = a.x > 10 && a.x < v.w - 10 && a.y > topPad && a.y < v.h - 10;
    for (const [col, w] of [['rgba(18,13,8,0.6)', 5], ['#ffd36a', 2.2]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); ctx.arc(a.x, a.y, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.arc(a.x, a.y, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  // zlatá šipka nad pozemním cílem mise v obraze, ať se neztratí mezi domy
  function groundMark(v, x, y, y0, y1) {
    const { ctx, w } = v, q = v.wts(x, y), Y = q.y + 2.5 * Math.sin(R.time() * 4);
    if (q.x < 0 || q.x > w || Y < y0 + 10 || Y > y1) return;
    ctx.fillStyle = 'rgba(245,210,90,0.95)'; ctx.strokeStyle = 'rgba(18,13,8,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(q.x - 8, Y - 9); ctx.lineTo(q.x + 8, Y - 9); ctx.lineTo(q.x, Y + 2); ctx.closePath(); ctx.stroke(); ctx.fill();
  }

  // Vlastní letoun: bílá stříška. Po startu zeslábne, ale nezmizí; výrazná zůstává, kde letoun splývá s pozadím nebo je na obrazovce malý.
  function selfMark(v, p) {
    const size = PLANES[p.type].len * R.cam.zoom / v.hk, lost = R.murky() || size < 46 || (v.g.clouds || []).some((c) => Math.hypot(dx(c.x, p.x) / (c.rx * 1.35), (p.y - c.y) / (c.ry * 1.5)) < 1);
    const a = Math.max(lost ? 0.62 : 0.3, clamp((3.5 - v.g.t) / 0.8, 0, 0.8), p.inv > 0 ? 0.8 : 0);
    const { ctx } = v, q = v.wts(p.x, p.y), y = q.y - PLANES[p.type].len * 0.5 * R.cam.zoom / v.hk - 10;
    ctx.globalAlpha = a; ctx.lineCap = ctx.lineJoin = 'round';
    for (const [col, w] of [['rgba(18,13,8,0.7)', 5], ['#fffaf0', 2.4]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(q.x - 7, y - 5); ctx.lineTo(q.x, y + 1); ctx.lineTo(q.x + 7, y - 5); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt';
  }

  // Značka nad letounem v obraze: trojúhelník v barvě strany, u dvou hráčů číslo hráče; poškozený nepřítel má i ukazatel výdrže.
  function planeMark(v, p, c, y0, y1) {
    const { ctx, w } = v, q = v.wts(p.x, p.y), k = R.cam.zoom / v.hk, y = q.y - PLANES[p.type].len * (PLANES[p.type].cls === 'bomber' ? 0.34 : 0.5) * k - 9;
    if (q.x < 0 || q.x > w || y < y0 + 4 || y > y1) return;
    if (p.slot >= 0 && v.local) { // hráči u jedné obrazovky: 1 v kolečku, 2 ve čtverci
      ctx.fillStyle = 'rgba(18,13,8,0.82)'; ctx.strokeStyle = c.dot; ctx.lineWidth = 2; ctx.beginPath();
      if (p.slot) ctx.rect(q.x - 8.5, y - 11, 17, 17); else ctx.arc(q.x, y - 2.5, 9.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.font = `bold 13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff6dc'; ctx.fillText(String(p.slot + 1), q.x, y + 2); return;
    }
    ctx.globalAlpha = 0.85; ctx.fillStyle = c.dot; ctx.strokeStyle = 'rgba(18,13,8,0.7)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    const raid = c === COL.raid, s = raid ? 1.45 : 1;
    ctx.beginPath(); for (const top of raid ? [y - 9, y] : [y]) { ctx.moveTo(q.x - 5.5 * s, top - 6 * s); ctx.lineTo(q.x + 5.5 * s, top - 6 * s); ctx.lineTo(q.x, top + 1.5); ctx.closePath(); } ctx.stroke(); ctx.fill(); ctx.globalAlpha = 1; // bombardér má dvojitou a větší značku
    if (v.alarm && p.slot === v.alarm.slot) { // spoluhráč v nouzi: dvojitý jantarový obrys kolem značky
      ctx.strokeStyle = '#ffb52e'; ctx.lineWidth = 2;
      for (const r of [5, 10]) { ctx.beginPath(); ctx.moveTo(q.x - 5.5 - r, y - 6 - r * 0.6); ctx.lineTo(q.x + 5.5 + r, y - 6 - r * 0.6); ctx.lineTo(q.x, y + 1.5 + r); ctx.closePath(); ctx.stroke(); }
    }
    if (c === COL.ally || p.hp >= p.maxhp || p.ace) return; // eso má vlastní velký ukazatel
    const by = y - (raid ? 24 : 11);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(q.x - 14, by, 28, 4);
    ctx.fillStyle = c.dot; ctx.fillRect(q.x - 13, by + 1, 26 * clamp(p.hp / p.maxhp, 0, 1), 2);
  }

  // Jméno u letounu jiného hráče: nad značkou, a když tam není místo, pod letounem. Vrací false, když letoun není v obraze, a null, když je pod ukazateli.
  function nameTag(v, p, c, me) {
    const { ctx, g, w, h } = v, q = v.wts(p.x, p.y), half = PLANES[p.type].len * 0.5 * R.cam.zoom / v.hk, s = who(g, p.slot), low = DF.Touch.on ? (DF.Touch.aceBottom + DF.Touch.aceSize) / v.hk : 0;
    const under = (x, y) => (Math.abs(x - w / 2) < Math.min(260, w * 0.21) + 12 && y < topPad) || (x < 262 && y < Math.max(warnTop(g, me) - 16, matesEnd(g, me))) || (x > w - 236 && y < 84); // skóre a radar, štítek a spoluhráči, esa
    if (q.x < 16 || q.x > w - 16 || q.y < 8 || q.y > h - 14 - low) return false;
    if (under(q.x, q.y)) return null;
    ctx.font = `${fontPx(13)}px ${FONT}`;
    const tw = ctx.measureText(s).width + 8, x = clamp(q.x, tw / 2 + 4, w - tw / 2 - 4), above = q.y - half - 32, y = above - 12 > 4 && !under(x, above - 10) ? above : q.y + half + 20;
    ctx.fillStyle = 'rgba(18,13,8,0.5)'; ctx.fillRect(x - tw / 2, y - 12, tw, 17);
    text(ctx, s, x, y, 13, c.text, 'center');
    return true;
  }

  // Kdo koho dostal: v souboji to krátce vidí všichni, i když se to stalo na druhém konci oblohy.
  let feed = []; // { parts: [[text, slot nebo -1]], t }
  function addFeed(g, e) {
    const ok = (s) => Number.isInteger(s) && s >= 0 && s < g.slots.length;
    if (g.mode !== 'versus' || !g.cfg.online || e.on !== 'plane' || (!ok(e.who) && !ok(e.lead))) return;
    const pilot = (s, wing) => [wing ? L('feed.wing', { who: who(g, s) }) : who(g, s), s], hit = ok(e.who) ? pilot(e.who) : pilot(e.lead, true), parts = [];
    if (ok(e.to)) { parts.push(pilot(e.to, !!e.wing), ['→', -1], hit); if (!g.over && g.teamKills(g.teamOf(e.to)) === (g.target || g.cfg.target) - 1) parts.push(['· ' + L('feed.point'), -1]); }
    else parts.push(hit, [L('feed.crash'), -1]);
    feed.push({ parts, t: R.time() }); if (feed.length > 2) feed.shift();
  }
  function drawFeed(v) {
    const { ctx, g, w } = v; feed = feed.filter((q) => R.time() - q.t < 3);
    feed.forEach((q, i) => {
      ctx.font = `${fontPx(13)}px ${FONT}`;
      const gap = 7, size = q.parts.map(([s]) => ctx.measureText(s).width), all = size.reduce((a, b) => a + b, gap * (size.length - 1)), y = topPad + 10 + i * 20;
      let x = w / 2 - all / 2;
      ctx.globalAlpha = clamp((3 - (R.time() - q.t)) / 0.4, 0, 1);
      ctx.fillStyle = 'rgba(18,13,8,0.55)'; ctx.fillRect(x - 9, y - 13, all + 18, 18);
      q.parts.forEach(([s, slot], k) => { text(ctx, s, x, y, 13, slot < 0 ? '#f4e4b0' : g.slots[slot] && g.slots[slot].side === v.mySide ? COL.ally.text : COL.foe.text); x += size[k] + gap; });
      ctx.globalAlpha = 1;
    });
  }

  // dva hráči proti sobě u jedné obrazovky: hráč 1 zeleně, hráč 2 červeně; jinak vlastní strana zeleně, nepřítel červeně
  const teamColor = (v, p) => (p.side === v.mySide ? COL.ally : raider(v.g, p) ? COL.raid : COL.foe);

  // střed nahoře: skóre, název mise, zbývající cíle
  function drawCenter(v) {
    const { ctx, g, w } = v;
    ctx.textAlign = 'center';
    if (g.mode !== 'bots') {
      if (!g.slots.length) return; // online klient ještě nemá první snapshot
      text(ctx, `${g.teamKills(0)}  :  ${g.teamKills(1)}`, w / 2, 38, 30, '#f4e4b0', 'center');
      if (g.slots.length > 2) [0, 1].forEach((team) => { // souboj týmů: čí skóre je které
        const side = team ? 1 - g.slots[0].side : g.slots[0].side;
        text(ctx, DF.sideName(g.era, side), w / 2 + (team ? 70 : -70), 36, 13, side === v.mySide ? COL.ally.text : COL.foe.text, team ? 'left' : 'right');
      });
      text(ctx, L('hud.toKills', { n: g.target || g.cfg.target }), w / 2, 54, 11, '#c9bd98', 'center'); // hned pod ním je radar
      return;
    }
    const sl = g.slots[0], left = g.foesLeft();
    if (!sl) return; // online klient ještě nemá první snapshot
    const nb = g.bases.filter((b) => !b.home).length, bl = g.basesLeft();
    // skóre ×násobič; ve dvou společné skóre a zásoba letounů (násobiče mají hráči pod svými panely)
    if (g.training) { trainPanel(ctx, g.training, w); return; }
    const pw = 264;
    plate(ctx, w / 2 - pw / 2, 6, pw, 48);
    const sc = String(g.slots.reduce((n, q) => n + (q.score || 0), 0)).padStart(7, '0');
    text(ctx, sc, w / 2 - 22, 33, 21, '#f6dc96', 'center');
    if (v.coop) { planeIcon(ctx, sl.type, w / 2 + 66, 25, 22, sl.paint); text(ctx, String(Math.max(0, sl.lives)), w / 2 + 100, 32, 18, '#f6dc96', 'center'); }
    else text(ctx, '×' + (sl.mult || 1), w / 2 + 84, 33, 18, (sl.mult || 1) > 1 ? '#ffb85a' : '#b8a27a', 'center');
    text(ctx, g.survival ? L('sv.hud', { n: g.survival.wave }) : g.cfg.front ? L('fr.name') : g.cfg.orders ? DF.ordersName(g.cfg.orders) : `${g.cfg.level + 1}. ${DF.levelName(g.cfg.level)}`, w / 2, 49, 12, '#c9b48a', 'center');
    // životy (ikony letadla)
    const lifeY = PLANES[sl.type].missiles ? 172 : 136, lives = v.coop ? 0 : Math.max(0, sl.lives);
    for (let i = 0; i < Math.min(8, lives); i++) planeIcon(ctx, sl.type, 36 + i * 30, lifeY, 24, sl.paint);
    if (lives > 8) text(ctx, '+' + (lives - 8), 268, lifeY + 5, 13, '#f1e8cf');
    // úkoly mise
    const parts = [];
    if (left && !(g.levelDef && (g.levelDef.recon || g.levelDef.strike))) parts.push(L('hud.planes', { n: left })); // při průzkumu a náletu nejsou stíhači úkolem
    if (nb) parts.push(L('hud.bases', { a: bl, b: nb }));
    const T = g.targets || [];
    for (const kind of ['balloon', 'airship', 'train', 'ship', 'photo', 'giant', 'tank', 'truck', 'airman']) {
      const all = T.filter((t) => t.kind === kind && g.needed(t));
      if (!all.length) continue;
      const alive = all.filter((t) => !t.dead).length;
      parts.push(`${DF.targetName(kind, g.era)}${all.length > 1 ? ` ${alive}/${all.length}` : alive ? '' : ' ✔'}`);
    }
    // Co hoří, je první a největší; při rozdělení je radar na předělu a úkoly se posunou na jeho místo.
    const goals = goalTexts(g), hot = goals.some((q) => q.hot), rows = [];
    if (g.cfg.front) frontBar(ctx, g, w, v.split ? 89 : 122);
    else if (parts.length) rows.push([parts.join('  ·  '), 14, '#f1e8cf']);
    if (goals.length) rows[hot ? 'unshift' : 'push']([goals.map((q) => q.s).join('  ·  '), hot ? 16 : 14, hot ? '#ff9a6a' : '#f0c080']);
    else if (goHome(g)) rows.push([L(g.levelDef.rescue ? 'hud.goHomeMen' : 'hud.goHome'), 15, '#b8e08a']);
    else if (!left && !g.cfg.front && (bl || g.targetsLeft())) rows.push([L('hud.goal'), 14, '#f0c080']);
    let ty = v.split ? 80 : g.cfg.front ? 140 : 122;
    for (const [s, size, col] of rows) { skyText(ctx, s, w / 2, ty, size, col, w - 24); ty += size + 7; }
    // wingman: výdrž pod řadou zbývajících letounů
    const wing = wingOf(g);
    if (wing) {
      const wy = lifeY + 22;
      text(ctx, L('hud.wing'), 24, wy, 11, '#9fd6a4');
      bar(ctx, 84, wy - 9, 90, 9, wing.hp / wing.maxhp, '#7bb04a');
    }
  }

  // radar (pruh): celý svět, uprostřed vlastní letoun
  function drawRadar(v, slots, ry) {
    const { ctx, g, w } = v;
    const rw = Math.min(520, w * 0.42), rh = 40, rx = w / 2 - rw / 2;
    plate(ctx, rx - 6, ry - 4, rw + 12, rh + 8, 0.7);
    const ref = g.eyes(slots[0]) || (slots.length > 1 ? g.humanPlane(slots[1]) : null);
    const cxw = ref ? ref.x : R.cam.x, rng = DF.W / 2;
    ctx.strokeStyle = 'rgba(240,230,200,0.12)'; ctx.beginPath(); ctx.moveTo(rx + rw / 2 + 0.5, ry); ctx.lineTo(rx + rw / 2 + 0.5, ry + rh); ctx.stroke();
    const rpos = (x, y) => [rx + rw / 2 + (dx(cxw, x) / rng) * (rw / 2), ry + rh - 4 - clamp((-y / 2600), 0, 1) * (rh - 8)];
    for (const c of g.clouds || []) { // mraky k úkrytu
      const [kx, ky] = rpos(c.x, c.y);
      ctx.fillStyle = 'rgba(215,225,235,0.2)'; ctx.beginPath(); ctx.ellipse(clamp(kx, rx + 6, rx + rw - 6), ky, Math.max(4, c.rx / rng * rw / 2), 3.4, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const q of DF.rivers) if (q.sea) { // moře: modrý pruh u spodního okraje
      const half = q.w / 2 / rng * rw / 2, [mx] = rpos(q.x, 0);
      ctx.fillStyle = 'rgba(90,150,200,0.6)';
      for (const o of [-rw, 0, rw]) { const a = Math.max(rx, mx + o - half), b = Math.min(rx + rw, mx + o + half); if (b > a) ctx.fillRect(a, ry + rh - 3, b - a, 3); }
    }
    if (g.cfg.front && g.line) { // území obou stran a fronta
      const [a, b] = DF.FRONT.hq, [lx] = rpos(g.line.x, 0), k = rw / DF.W;
      for (const [from, len, col] of [[lx - dx(a, g.line.x) * k, dx(a, g.line.x) * k, 'rgba(111,174,98,0.42)'], [lx, dx(g.line.x, b) * k, 'rgba(201,80,58,0.42)']]) for (const o of [-rw, 0, rw]) { const p = Math.max(rx, from + o), q = Math.min(rx + rw, from + len + o); ctx.fillStyle = col; if (q > p) ctx.fillRect(p, ry + rh - 9, q - p, 9); }
      ctx.fillStyle = '#fff6dc'; ctx.fillRect(lx - 1, ry + rh - 16, 2, 16);
    }
    for (const b of g.bases || []) {
      const [bx] = rpos(b.x, 0);
      ctx.fillStyle = b.dead ? 'rgba(120,120,120,0.6)' : b.side === v.mySide ? '#8fd69a' : '#f08a3a'; ctx.fillRect(bx - 4, ry + rh - 8, 8, 6);
    }
    for (const t of g.targets || []) {
      if (t.dead) continue;
      const [tx, ty] = rpos(t.x, t.y);
      ctx.fillStyle = g.cfg.front ? (t.side === v.mySide ? '#a8e0a0' : '#ff8a5a') : '#f5d25a'; ctx.fillRect(tx - 3, (t.dir ? ry + rh - 7 : ty - 3), 6, t.dir ? 4 : 6);
    }
    for (const k of g.pickups || []) { const [kx, ky] = rpos(k.x, k.y); ctx.fillStyle = '#7fe08f'; ctx.fillRect(kx - 1, ky - 3, 2, 6); ctx.fillRect(kx - 3, ky - 1, 6, 2); }
    for (const m of g.missiles || []) {
      const [mx, my] = rpos(m.x, m.y);
      const threat = slots.some((s) => { const hp = g.humanPlane(s); return hp && m.tgt === hp.id; });
      ctx.fillStyle = threat ? '#ff5a3a' : 'rgba(255,255,255,0.7)'; ctx.fillRect(mx - 1, my - 1, 2, 2);
    }
    for (const p of g.planes) {
      if (p.st === 'gone') continue;
      if (p.st === 'fly' && (v.duel ? v.split : teamColor(v, p) !== COL.ally) && g.hidden(p)) continue; // rozdělený souboj má radar společný: v mraku na něm není nikdo
      const [px, py] = rpos(p.x, p.y);
      const big = PLANES[p.type].cls === 'bomber';
      ctx.fillStyle = p.st === 'wreck' ? '#888' : teamColor(v, p).dot;
      ctx.fillRect(px - (big ? 3 : 2), py - (big ? 3 : 2), big ? 6 : 4, big ? 6 : 4);
      if ((ref && p.id === ref.id) || (!v.duel && p.slot >= 0 && p.side === v.mySide)) { ctx.strokeStyle = ref && p.id === ref.id ? '#fff' : '#8fd69a'; ctx.strokeRect(px - 4.5, py - 4.5, 9, 9); }
    }
    for (const t of g.turrets) {
      const [px] = rpos(t.x, 0);
      ctx.fillStyle = t.side === v.mySide ? '#8fd69a' : t.kind === 'sam' ? '#ff6ad0' : '#e5a04c'; ctx.fillRect(px - 2, ry + rh - 5, 4, 3);
    }
  }

  // ukazatel výdrže nejbližšího nepřátelského esa: dole uprostřed
  function drawAce(v, slots) {
    const { ctx, g, w, h } = v;
    let ace = null, bd = 3400;
    for (const s of slots) {
      const me = g.eyes(s);
      if (me) for (const p of g.planes) if (p.ace && p.st === 'fly') { const d = Math.hypot(dx(me.x, p.x), p.y - me.y); if (d < bd) { bd = d; ace = p; } }
    }
    if (g.over) return;
    const W = 340, x = w / 2 - W / 2, hidden = !!ace && g.hidden(ace);
    let y = h - 86 - (DF.Touch.on && !v.local ? (DF.Touch.aceBottom + 60) / v.hk : 0);
    const big = g.targets.find((t) => t.kind === 'giant' && !t.dead && slots.some((s) => { const me = g.eyes(s); return me && Math.abs(dx(me.x, t.x)) < 3400; }));
    if (big) { // obr: výdrž trupu a běžící motory; dokud běží, je trup pancéřovaný
      const n = g.enginesLeft(big), all = DF.GIANTS[g.era].engines.length;
      plate(ctx, x, y, W, 44, 0.86);
      ctx.font = `17px ${DISPLAY}`; ctx.textAlign = 'left'; ctx.fillStyle = '#ffc9a8'; ctx.fillText(DF.targetName('giant', g.era), x + 18, y + 20);
      text(ctx, L(n ? 'hud.engines' : 'hud.hullOpen'), x + W - (n ? 24 + all * 15 : 18), y + 19, 12, n ? '#ffd36a' : '#ff9a7a', 'right');
      for (let i = 0; n && i < all; i++) { ctx.fillStyle = i < n ? '#ffb85a' : 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.arc(x + W - 24 - (all - 1 - i) * 15, y + 15, 5, 0, Math.PI * 2); ctx.fill(); }
      bar(ctx, x + 18, y + 27, W - 36, 9, big.hp / big.maxhp, n ? '#8a8f95' : '#d8553c');
      y -= 50;
    }
    if (!ace) return;
    plate(ctx, x, y, W, 44, 0.86);
    ctx.font = `17px ${DISPLAY}`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffc9a8';
    ctx.fillText(L('foe.' + ace.ace) + (hidden ? ' · ' + L('hud.aceHidden') : ''), w / 2, y + 20);
    bar(ctx, x + 18, y + 27, W - 36, 9, ace.hp / ace.maxhp, hidden ? '#8a8f95' : '#d8553c');
  }

  // předěl rozdělené obrazovky
  function drawDivider(ctx, w, y) {
    ctx.fillStyle = '#17120c'; ctx.fillRect(0, y - 3, w, 6);
    ctx.fillStyle = 'rgba(214,170,90,0.8)'; ctx.fillRect(0, y - 0.75, w, 1.5);
  }

  // Záběr po konci hry: černé pruhy jako ve filmu, blikající značka nahrávání, kdo koho dostal a jak záběr přeskočit.
  function drawFilm(ctx, o) {
    const sz = R.size(), hk = hudScale(), w = sz.w / hk, h = sz.h / hk, k = Math.min(1, o.real / 0.35), bar = Math.max(30, h * 0.085) * k * (2 - k);
    minText = Math.min(24, 10.5 / hk);
    ctx.save(); ctx.scale(hk, hk);
    ctx.fillStyle = '#0b0906'; ctx.fillRect(0, 0, w, bar); ctx.fillRect(0, h - bar, w, bar);
    const y = bar / 2 + 6;
    ctx.globalAlpha = k;
    if (R.calm() || o.real % 1 < 0.6) { ctx.fillStyle = '#d8553c'; ctx.beginPath(); ctx.arc(30, y - 5.5, 6, 0, Math.PI * 2); ctx.fill(); }
    text(ctx, L('film.title'), 44, y, 17, '#f4e4b0');
    ctx.font = `${fontPx(15)}px ${FONT}`; if (ctx.measureText(o.head).width < w - 520) text(ctx, o.head, w / 2, y, 15, '#f4e4b0', 'center');
    for (const q of o.labels()) { // jméno na vodítku u každého z obou letounů
      const at = R.worldToScreen(q.p.x, q.p.y), x0 = at.x / hk, y0 = at.y / hk, half = PLANES[q.p.type].len * 0.5 * R.cam.zoom / hk, up = y0 - half - 34 > bar + 16 ? -1 : 1, ly = y0 + up * (half + 30);
      if (x0 < 10 || x0 > w - 10 || ly < bar || ly > h - bar) continue;
      ctx.globalAlpha = k * q.k; ctx.font = `${fontPx(14)}px ${FONT}`; const tw = ctx.measureText(q.s).width + 14, x = clamp(x0, tw / 2 + 6, w - tw / 2 - 6);
      ctx.strokeStyle = '#d6aa5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, y0 + up * (half * 0.6 + 6)); ctx.lineTo(x, ly - up * 9); ctx.stroke();
      ctx.fillStyle = 'rgba(28,21,12,0.85)'; ctx.fillRect(x - tw / 2, ly - 11, tw, 21); ctx.strokeRect(x - tw / 2, ly - 11, tw, 21);
      text(ctx, q.s, x, ly + 5, 14, '#ffe9a8', 'center');
    }
    ctx.globalAlpha = k;
    text(ctx, L(DF.Touch.on ? 'film.tap' : 'film.skip'), w - 24, y, 13, '#c9bd98', 'right');
    let size = Math.max(18, minText); ctx.font = `${size}px ${FONT}`; const wide = ctx.measureText(o.text).width;
    if (wide > w - 48) { size = Math.max(9, Math.floor(size * (w - 48) / wide)); minText = 0; }
    text(ctx, o.text, w / 2, h - bar / 2 + 6, size, '#f4e4b0', 'center');
    ctx.restore();
  }

  DF.Hud = {
    who,
    film: drawFilm, // o = DF.Film: real = jak dlouho běží, text = popisek dole, head = nahoře, labels() = jména u letounů
    // key: nová hláška nahradí starší stejného druhu
    banner(s, col, key, hold = 3.2) { if (key) banners = banners.filter((b) => b.key !== key); banners.push({ s, col, key, hold, t: R.time() }); if (banners.length > 3) banners.shift(); },
    clear() { banners = []; feed = []; hulls = new Map(); },
    feed: addFeed, // zničený letoun v online souboji
    keys: () => trainKeys(), // názvy kláves pro rady za letu
    ringSeen: () => ringSeen, // je v obraze kroužek, kam mířit?
    // výška pásu ukazatelů nahoře v px obrazovky – kamera pod ním nechává letoun; view = polovina rozdělené obrazovky
    topHeight: (view) => (view == null ? topPad : SPLIT_TOP[view]) * hudScale(),
    fullTop: () => TOP * hudScale(),
    scale: () => hudScale(),
    // opts: { local: dva hráči u jedné obrazovky, viewSlots: čí letouny se sledují, aim: { at, foe } = kam mířit na který letoun, over: už je vidět výsledek }
    draw(ctx, g, opts) {
      const sz = R.size(), hk = hudScale(), w = sz.w / hk, h = sz.h / hk;
      const slots = opts.viewSlots, split = R.views() > 1;
      const v = {
        ctx, g, w, h, hk, split, local: opts.local, coop: g.coop, duel: opts.local && !g.coop, mySide: (g.slots[slots[0]] || {}).side, aim: opts.aim,
        wts: (x, y) => { const p = R.worldToScreen(x, y); p.x /= hk; p.y /= hk; return p; },
      };
      minText = DF.Touch.on ? Math.min(13, 9.6 / hk) : 0;
      topPad = split ? SPLIT_TOP[0] : g.training ? Math.max(trainTop(g, w) + trainH, g.training.reached('fire') ? trainRadar(w) + 44 : 0) : g.mode === 'versus' ? 112 : TOP; // v souboji pod radarem nejsou úkoly
      if (opts.over) return; // pod výsledkem by šipky a odpočty jen rušily
      ctx.save();
      ctx.scale(hk, hk);
      if (split) for (const s of slots) { R.useView(s); drawView(v, [s], s * h / 2, (s + 1) * h / 2); }
      else drawView(v, slots, 0, h);
      if (split) drawDivider(ctx, w, h / 2);
      drawCenter(v);
      if (!g.training || g.training.reached('fire')) drawRadar(v, slots, split ? h / 2 - 20 : g.training ? trainRadar(w) : 60);
      if (g.mode === 'bots') drawAce(v, slots);
      drawTitle(v);
      drawFeed(v);
      drawBanners(ctx, w);
      ctx.restore();
    },
  };
})();
