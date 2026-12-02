/* Dogfights – HUD: ukazatele, skóre, radar, šipky k mimoobrazovkovým cílům */
(function () {
  const DF = window.DF;
  const { PLANES, dx, clamp } = DF;
  const R = DF.Render;
  const FONT = '"Special Elite","Courier New",monospace';
  const DISPLAY = 'Rye,"Special Elite",Georgia,serif';
  const L = DF.t; // překlad

  // kovový štítek s nýty (dobový styl) – předkreslený do bitmapy podle rozměru (5 gradientů za štítek a snímek ušetřeno)
  const plateCache = new Map();
  function plate(ctx, x, y, w, h, alpha) {
    const dpr = R.dpr || 1;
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
  function planeIcon(ctx, type, x, y, size) {
    const dpr = R.dpr || 1;
    const key = `${type}|${size}|${dpr}`;
    let c = iconCache.get(key);
    const W = size * 3, H = size * 1.6;
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr);
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      DF.drawPlaneIcon(g, type, W / 2, H / 2, size);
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
    if (plane.man) text(ctx, L('ace.' + plane.man.k) + '!', x + (S * 4 + gap * 3) / 2, y + S + 16, 13, '#ffe9a8', 'center');
  }

  function bar(ctx, x, y, w, h, frac, col, bg) {
    ctx.fillStyle = bg || 'rgba(0,0,0,0.45)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(frac, 0, 1)), h - 2);
    ctx.strokeStyle = 'rgba(240,230,200,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function text(ctx, s, x, y, size, col, align) {
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = align || 'left';
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(s, x + 1.5, y + 1.5);
    ctx.fillStyle = col || '#f1e8cf'; ctx.fillText(s, x, y);
  }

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
      const alt = Math.max(0, Math.round(-plane.y * (sp.jet ? 2 : 0.5)));
      text(ctx, `${kmh} km/h   ${alt} m`, px, y + 80, 12, plane.stalled ? '#ff7a5a' : '#f1e8cf');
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
      if (plane.stalled) text(ctx, L('hud.stall'), px + w / 2, y - 14, 16, '#ff7a5a', 'center');
      if (plane.warn && Math.floor(R.time() * 6) % 2 === 0) text(ctx, L('hud.missile'), px + w / 2, y + ph + 14, 20, '#ff5a3a', 'center');
    } else if (sl) {
      text(ctx, sl.waiting ? L('hud.down') : '', px, y + 36, 14, '#e8a070');
    }
  }

  DF.Hud = {
    draw(ctx, g, opts) {
      // úzká / nízká okna: celý HUD se zmenší a rozvrhne na logickou šířku ≥ 1000 px, aby se panely nepřekrývaly
      const sz = R.size();
      const hk = clamp(Math.min(sz.w / 1000, sz.h / 600), 0.45, 1);
      const w = sz.w / hk, h = sz.h / hk;
      const wts = (x, y) => { const p = R.worldToScreen(x, y); p.x /= hk; p.y /= hk; return p; };
      const mode = g.mode;
      ctx.save();
      ctx.scale(hk, hk);
      const local = opts.local; // 2 hráči na jedné klávesnici
      const slots = opts.viewSlots;
      if (local) {
        panel(ctx, g, g.humanPlane(0), 0, 24, 24, L('hud.p1'), 'left');
        panel(ctx, g, g.humanPlane(1), 1, w - 24, 24, L('hud.p2'), 'right');
      } else {
        const s = slots[0];
        panel(ctx, g, g.humanPlane(s), s, 24, 24, '', 'left');
      }
      // střed nahoře
      ctx.textAlign = 'center';
      if (mode === 'bots') {
        const sl = g.slots[0];
        const left = g.planes.filter((p) => p.slot < 0 && p.st === 'fly').length;
        const nb = (g.bases || []).length;
        const bl = nb ? g.bases.filter((b) => !b.dead).length : 0;
        // skóre ×násobič
        const pw = 300;
        plate(ctx, w / 2 - pw / 2, 6, pw, 58);
        ctx.font = `26px ${DISPLAY}`; ctx.textAlign = 'center';
        const sc = String(sl.score || 0).padStart(7, '0');
        text(ctx, sc, w / 2 - 24, 40, 26, '#f6dc96', 'center');
        ctx.font = `20px ${DISPLAY}`;
        text(ctx, '×' + (sl.mult || 1), w / 2 + 92, 40, 20, (sl.mult || 1) > 1 ? '#ffb85a' : '#b8a27a', 'center');
        text(ctx, `${g.cfg.level + 1}. ${DF.levelName(g.cfg.level)}`, w / 2, 57, 12, '#c9b48a', 'center');
        // životy (ikony letadla)
        const lives = Math.max(0, sl.lives);
        for (let i = 0; i < Math.min(8, lives); i++) planeIcon(ctx, sl.type, 36 + i * 30, (PLANES[sl.type].missiles ? 172 : 136), 24);
        // úkoly mise
        const parts = [];
        if (left) parts.push(L('hud.planes', { n: left }));
        if (nb) parts.push(L('hud.bases', { a: bl, b: nb }));
        const T = g.targets || [];
        for (const kind of ['balloon', 'airship', 'train']) {
          const all = T.filter((t) => t.kind === kind);
          if (!all.length) continue;
          const alive = all.filter((t) => !t.dead).length;
          parts.push(`${DF.targetName(kind, g.era)}${all.length > 1 ? ` ${alive}/${all.length}` : alive ? '' : ' ✔'}`);
        }
        if (parts.length) text(ctx, parts.join('  ·  '), w / 2, 128, 13, '#f1e8cf', 'center');
        if (!left && (bl || (g.targetsLeft && g.targetsLeft()))) text(ctx, L('hud.goal'), w / 2, 146, 13, '#f0c080', 'center');
      } else {
        const a = g.slots[0], b = g.slots[1];
        text(ctx, `${a ? a.kills : 0}  :  ${b ? b.kills : 0}`, w / 2, 40, 32, '#f4e4b0', 'center');
        text(ctx, L('hud.toKills', { n: g.target || g.cfg.target }), w / 2, 60, 13, '#c9bd98', 'center');
      }
      // šipky k nepřátelům mimo obrazovku
      const cam = R.cam;
      const margin = 38;
      for (const p of g.planes) {
        if (p.st !== 'fly') continue;
        const mine = slots.some((s) => { const hp = g.humanPlane(s); return hp && hp.side === p.side; });
        const sp = wts(p.x, p.y);
        if (sp.x > margin && sp.x < w - margin && sp.y > margin + 100 && sp.y < h - margin) continue;
        const cx = w / 2, cy = h / 2;
        let vx = sp.x - cx, vy = sp.y - cy;
        const k = Math.min((w / 2 - margin) / Math.max(1, Math.abs(vx)), (h / 2 - margin) / Math.max(1, Math.abs(vy)));
        const ax = cx + vx * k, ay = cy + vy * k;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(vy, vx));
        ctx.fillStyle = mine ? 'rgba(110,190,120,0.85)' : 'rgba(220,80,60,0.9)';
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.fill();
        ctx.restore();
        const ref = g.humanPlane(slots[0]);
        if (ref) {
          const d = Math.round(Math.hypot(dx(ref.x, p.x), p.y - ref.y) / 2);
          text(ctx, d + ' m', clamp(ax, 30, w - 30), clamp(ay + (ay < h / 2 ? 28 : -16), 90, h - 10), 11, mine ? '#9fd6a4' : '#f0a08a', 'center');
        }
      }
      // šipky k základnám (bez vzdálenosti) a bednám
      const arrow = (wx, wy, col) => {
        const sp = wts(wx, wy);
        if (sp.x > margin && sp.x < w - margin && sp.y > margin + 60 && sp.y < h - margin) return;
        const cx = w / 2, cy = h / 2;
        const vx = sp.x - cx, vy = sp.y - cy;
        const k = Math.min((w / 2 - margin) / Math.max(1, Math.abs(vx)), (h / 2 - margin) / Math.max(1, Math.abs(vy)));
        ctx.save(); ctx.translate(cx + vx * k, cy + vy * k); ctx.rotate(Math.atan2(vy, vx));
        ctx.fillStyle = col; ctx.fillRect(-6, -6, 12, 12); ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(6, -6); ctx.lineTo(6, 6); ctx.fill();
        ctx.restore();
      };
      for (const b of g.bases || []) if (!b.dead) arrow(b.x, b.y - b.h, 'rgba(230,150,60,0.85)');
      // cíle mise: žlutá šipka s popiskem CÍL
      for (const t of g.targets || []) {
        if (t.dead) continue;
        const ty = t.kind === 'train' ? t.y - 30 : t.y;
        const sp = wts(t.x, ty);
        if (sp.x > margin && sp.x < w - margin && sp.y > margin + 60 && sp.y < h - margin) continue;
        const cx = w / 2, cy = h / 2, vx = sp.x - cx, vy = sp.y - cy;
        const k = Math.min((w / 2 - margin - 10) / Math.max(1, Math.abs(vx)), (h / 2 - margin - 10) / Math.max(1, Math.abs(vy)));
        const ax = cx + vx * k, ay = cy + vy * k;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(vy, vx));
        ctx.fillStyle = 'rgba(245,210,90,0.95)'; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-6, -10); ctx.lineTo(-2, 0); ctx.lineTo(-6, 10); ctx.fill();
        ctx.restore();
        text(ctx, L('hud.target'), clamp(ax, 30, w - 30), clamp(ay + (ay < h / 2 ? 30 : -18), 90, h - 10), 12, '#f5d25a', 'center');
      }
      // esa
      if (local) {
        acePanel(ctx, g.humanPlane(0), 24, h - 64, ['1', '2', '3', '4']);
        acePanel(ctx, g.humanPlane(1), w - 24 - 194, h - 64, ['N1', 'N2', 'N3', 'N4']);
      } else acePanel(ctx, g.humanPlane(slots[0]), w - 24 - 194, 14, ['1', '2', '3', '4']);
      for (const k of g.pickups || []) arrow(k.x, k.y, 'rgba(120,220,140,0.85)');
      // radar (pruh)
      const rw = Math.min(520, w * 0.42), rh = 40, rx = w / 2 - rw / 2, ry = 70;
      plate(ctx, rx - 6, ry - 4, rw + 12, rh + 8, 0.7);
      const ref = g.humanPlane(slots[0]);
      const cxw = ref ? ref.x : cam.x, rng = DF.W / 2;
      ctx.strokeStyle = 'rgba(240,230,200,0.12)'; ctx.beginPath(); ctx.moveTo(rx + rw / 2 + 0.5, ry); ctx.lineTo(rx + rw / 2 + 0.5, ry + rh); ctx.stroke();
      const rpos = (x, y) => [rx + rw / 2 + (dx(cxw, x) / rng) * (rw / 2), ry + rh - 4 - clamp((-y / 2600), 0, 1) * (rh - 8)];
      for (const b of g.bases || []) {
        const [bx] = rpos(b.x, 0);
        ctx.fillStyle = b.dead ? 'rgba(120,120,120,0.6)' : '#f08a3a'; ctx.fillRect(bx - 4, ry + rh - 8, 8, 6);
      }
      for (const t of g.targets || []) {
        if (t.dead) continue;
        const [tx, ty] = rpos(t.x, t.y);
        ctx.fillStyle = '#f5d25a'; ctx.fillRect(tx - 3, (t.kind === 'train' ? ry + rh - 7 : ty - 3), 6, t.kind === 'train' ? 4 : 6);
      }
      for (const k of g.pickups || []) { const [kx, ky] = rpos(k.x, k.y); ctx.fillStyle = '#7fe08f'; ctx.fillRect(kx - 1, ky - 3, 2, 6); ctx.fillRect(kx - 3, ky - 1, 6, 2); }
      for (const m of g.missiles || []) {
        const [mx, my] = rpos(m.x, m.y);
        const threat = slots.some((s) => { const hp = g.humanPlane(s); return hp && m.tgt === hp.id; });
        ctx.fillStyle = threat ? '#ff5a3a' : 'rgba(255,255,255,0.7)'; ctx.fillRect(mx - 1, my - 1, 2, 2);
      }
      for (const p of g.planes) {
        if (p.st === 'gone') continue;
        const d = dx(cxw, p.x);
        if (Math.abs(d) > rng) continue;
        const px = rx + rw / 2 + (d / rng) * (rw / 2);
        const py = ry + rh - 4 - clamp((-p.y / 2600), 0, 1) * (rh - 8);
        const mine = slots.some((s) => { const hp = g.humanPlane(s); return hp && hp.side === p.side; });
        const big = PLANES[p.type].cls === 'bomber';
        ctx.fillStyle = p.st === 'wreck' ? '#888' : mine ? '#8fd69a' : '#e5634c';
        ctx.fillRect(px - (big ? 3 : 2), py - (big ? 3 : 2), big ? 6 : 4, big ? 6 : 4);
        if (ref && p.id === ref.id) { ctx.strokeStyle = '#fff'; ctx.strokeRect(px - 4.5, py - 4.5, 9, 9); }
      }
      for (const t of g.turrets) {
        const d = dx(cxw, t.x);
        ctx.fillStyle = t.kind === 'sam' ? '#ff6ad0' : '#e5a04c'; ctx.fillRect(rx + rw / 2 + (d / rng) * (rw / 2) - 2, ry + rh - 5, 4, 3);
      }
      // oznámení o respawnu
      for (const s of slots) {
        const sl = g.slots[s];
        if (sl && sl.waiting && !g.over) {
          const yy = local ? h * 0.5 + (s * 28) : h * 0.45;
          text(ctx, mode === 'bots' && sl.lives <= 0 ? L('hud.lastDown') : (local ? L('hud.playerN', { n: s + 1 }) : '') + L('hud.nextPlane', { s: Math.max(0, sl.respawnT).toFixed(1) }), w / 2, yy, 20, '#f0c8a0', 'center');
        }
      }
      ctx.restore();
    },
  };
})();
