/* Dogfights – HUD: ukazatele, skóre, radar, šipky k mimoobrazovkovým cílům */
(function () {
  const DF = window.DF;
  const { PLANES, dx, clamp } = DF;
  const R = DF.Render;
  const FONT = '"Special Elite","Courier New",monospace';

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
    ctx.fillStyle = 'rgba(15,12,8,0.5)'; ctx.fillRect(px - 8, y - 8, w + 16, 100);
    ctx.strokeStyle = 'rgba(240,230,200,0.25)'; ctx.strokeRect(px - 8.5, y - 8.5, w + 17, 101);
    const sl = g.slots[slotIdx];
    const type = sl ? sl.type : (plane && plane.type);
    const sp = PLANES[type];
    text(ctx, (label ? label + ' · ' : '') + (sp ? sp.name.replace('Messerschmitt', 'Me').replace('Mitsubishi ', '') : ''), px, y + 8, 13, '#f4e4b0');
    if (plane && plane.st !== 'gone') {
      const hpf = plane.hp / plane.maxhp;
      text(ctx, 'TRUP', px, y + 28, 11, '#c9bd98');
      bar(ctx, px + 48, y + 19, w - 48, 10, hpf, hpf > 0.5 ? '#7bb04a' : hpf > 0.25 ? '#d9a63a' : '#c9422f');
      text(ctx, 'PLYN', px, y + 44, 11, '#c9bd98');
      bar(ctx, px + 48, y + 35, w - 48, 10, plane.thr, '#6aa0c9');
      text(ctx, 'MUNICE', px, y + 60, 11, '#c9bd98');
      bar(ctx, px + 48, y + 51, w - 48, 10, plane.ammo / 120, plane.ammo < 20 ? '#c9422f' : '#e0c36a');
      const kmh = Math.round(plane.v * 0.9);
      const alt = Math.max(0, Math.round(-plane.y * 0.5));
      text(ctx, `${kmh} km/h   ${alt} m`, px, y + 80, 12, plane.stalled ? '#ff7a5a' : '#f1e8cf');
      if (sp.bombs > 0) text(ctx, `BOMBY ${plane.bombs}`, px + w, y + 80, 12, '#f1e8cf', 'right');
      if (plane.stalled) text(ctx, 'PÁD!', px + w / 2, y - 14, 16, '#ff7a5a', 'center');
    } else if (sl) {
      text(ctx, sl.waiting ? 'Sestřelen…' : '', px, y + 36, 14, '#e8a070');
    }
  }

  DF.Hud = {
    draw(ctx, g, opts) {
      const { w, h } = R.size();
      const mode = g.mode;
      ctx.save();
      const local = opts.local; // 2 hráči na jedné klávesnici
      const slots = opts.viewSlots;
      if (local) {
        panel(ctx, g, g.humanPlane(0), 0, 24, 24, 'HRÁČ 1', 'left');
        panel(ctx, g, g.humanPlane(1), 1, w - 24, 24, 'HRÁČ 2', 'right');
      } else {
        const s = slots[0];
        panel(ctx, g, g.humanPlane(s), s, 24, 24, '', 'left');
      }
      // střed nahoře
      ctx.textAlign = 'center';
      if (mode === 'bots') {
        const lvl = DF.LEVELS[g.cfg.level];
        const left = g.planes.filter((p) => p.slot < 0 && p.st === 'fly').length;
        text(ctx, `Level ${g.cfg.level + 1}: ${lvl.name}`, w / 2, 34, 20, '#f4e4b0', 'center');
        text(ctx, `Nepřátel: ${left}    Životy: ${'✈'.repeat(Math.max(0, g.slots[0].lives))}`, w / 2, 58, 15, '#f1e8cf', 'center');
      } else {
        const a = g.slots[0], b = g.slots[1];
        text(ctx, `${a ? a.kills : 0}  :  ${b ? b.kills : 0}`, w / 2, 40, 32, '#f4e4b0', 'center');
        text(ctx, `do ${g.target || g.cfg.target} sestřelů`, w / 2, 60, 13, '#c9bd98', 'center');
      }
      // šipky k nepřátelům mimo obrazovku
      const cam = R.cam;
      const margin = 38;
      for (const p of g.planes) {
        if (p.st !== 'fly') continue;
        const mine = slots.some((s) => { const hp = g.humanPlane(s); return hp && hp.side === p.side; });
        const sp = R.worldToScreen(p.x, p.y);
        if (sp.x > margin && sp.x < w - margin && sp.y > margin + 60 && sp.y < h - margin) continue;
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
      // radar (pruh)
      const rw = Math.min(520, w * 0.5), rh = 46, rx = w / 2 - rw / 2, ry = h - rh - 34;
      ctx.fillStyle = 'rgba(15,12,8,0.5)'; ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = 'rgba(240,230,200,0.3)'; ctx.strokeRect(rx + 0.5, ry + 0.5, rw, rh);
      const ref = g.humanPlane(slots[0]);
      const cxw = ref ? ref.x : cam.x, rng = 4500;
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
        if (Math.abs(d) > rng) continue;
        ctx.fillStyle = '#e5a04c'; ctx.fillRect(rx + rw / 2 + (d / rng) * (rw / 2) - 2, ry + rh - 5, 4, 3);
      }
      // oznámení o respawnu
      for (const s of slots) {
        const sl = g.slots[s];
        if (sl && sl.waiting && !g.over) {
          const yy = local ? h * 0.5 + (s * 28) : h * 0.45;
          text(ctx, mode === 'bots' && sl.lives <= 0 ? 'Poslední letoun sestřelen' : `${local ? 'Hráč ' + (s + 1) + ': ' : ''}Další letoun za ${Math.max(0, sl.respawnT).toFixed(1)} s`, w / 2, yy, 20, '#f0c8a0', 'center');
        }
      }
      ctx.restore();
    },
  };
})();
