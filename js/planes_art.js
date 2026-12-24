/* Dogfights – procedurální kresba letadel (boční pohled, nos směrem +x) */
(function () {
  const DF = window.DF;

  function insignia(ctx, nation, x, y, r, era) {
    ctx.save();
    ctx.translate(x, y);
    if (nation === 'GB') {
      const cols = era === 1 ? ['#1d3a8a', '#f2f2f2', '#c8202a'] : ['#1d3a8a', '#f2f2f2', '#c8202a', '#f2d000'];
      ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.fillStyle = cols[1]; ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, 7); ctx.fill();
      ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, 7); ctx.fill();
    } else if (nation === 'FR') {
      ['#c8202a', '#f2f2f2', '#1d3a8a'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r * [1, 0.68, 0.36][i], 0, 7); ctx.fill(); });
    } else if (nation === 'US') {
      ctx.fillStyle = '#1d3a8a'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#f2f2f2'; ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * 1.2566, b = a + 0.628;
        ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
        ctx.lineTo(Math.cos(b) * r * 0.35, Math.sin(b) * r * 0.35);
      }
      ctx.fill();
    } else if (nation === 'DE') {
      ctx.fillStyle = '#f2f2f2';
      ctx.fillRect(-r * 1.05, -r * 0.42, r * 2.1, r * 0.84);
      ctx.fillRect(-r * 0.42, -r * 1.05, r * 0.84, r * 2.1);
      ctx.fillStyle = '#111';
      ctx.fillRect(-r * 0.9, -r * 0.3, r * 1.8, r * 0.6);
      ctx.fillRect(-r * 0.3, -r * 0.9, r * 0.6, r * 1.8);
    } else if (nation === 'RU') {
      const star = (rr) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? rr * 0.42 : rr; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); ctx.fill(); };
      ctx.fillStyle = '#f2f2f2'; star(r * 1.15);
      ctx.fillStyle = '#c2151b'; star(r * 0.9);
    } else if (nation === 'JP') {
      ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#c2151b'; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function prop(ctx, x, h, time, spin) {
    const ph = Math.abs(Math.cos(time * 55 + spin));
    ctx.fillStyle = 'rgba(25,25,25,0.22)';
    ctx.beginPath(); ctx.ellipse(x, 0, 1.6, h, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(20,20,20,0.85)';
    ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(x, -h * ph); ctx.lineTo(x, h * ph); ctx.stroke();
  }

  function wheel(ctx, x, y, r) {
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#6b6b6b';
    ctx.beginPath(); ctx.arc(x, y, r * 0.4, 0, 7); ctx.fill();
  }

  function shade(ctx, x0, y0, x1, y1, top, bot) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    return g;
  }

  function biplane(ctx, sp, time, tri, id, type) {
    const nieu = type === 'nieuport', d7 = type === 'dvii';
    // ocas
    ctx.fillStyle = sp.wing;
    ctx.beginPath(); ctx.moveTo(-29, -1); ctx.lineTo(-31, -11); ctx.lineTo(-25, -10); ctx.lineTo(-22, -1); ctx.fill();
    ctx.fillStyle = sp.accent;
    ctx.beginPath(); ctx.moveTo(-29, -1); ctx.lineTo(-30, -6); ctx.lineTo(-27, -5.5); ctx.lineTo(-25, -1); ctx.fill();
    ctx.fillStyle = sp.wing;
    ctx.fillRect(-31, 0.2, 10, 2);
    // spodní křídlo a podvozek
    ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(7, 3.5); ctx.lineTo(9, 10); ctx.moveTo(2, 3.5); ctx.lineTo(4, 10); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4, 10); ctx.lineTo(9, 10); ctx.stroke();
    wheel(ctx, 6.5, 10.5, 3.6);
    ctx.fillStyle = '#222'; ctx.fillRect(-28, 2, 5, 1.4);
    // trup
    ctx.fillStyle = shade(ctx, 0, -8, 0, 5, sp.under, sp.body);
    ctx.beginPath();
    ctx.moveTo(29, -2); ctx.quadraticCurveTo(29, -7.5, 21, -7.5);
    ctx.lineTo(4, -7); ctx.quadraticCurveTo(-8, -6, -20, -2.4); ctx.lineTo(-30, -0.5);
    ctx.lineTo(-30, 1); ctx.lineTo(-18, 2.6); ctx.quadraticCurveTo(-4, 5.5, 8, 5.5);
    ctx.lineTo(22, 5); ctx.quadraticCurveTo(29, 4.5, 29, -2); ctx.fill();
    ctx.fillStyle = sp.body;
    ctx.beginPath(); ctx.moveTo(-30, -0.5); ctx.quadraticCurveTo(-8, -5, 8, -7); ctx.lineTo(4, -2); ctx.lineTo(-30, 1); ctx.fill();
    // kapota motoru
    ctx.fillStyle = '#7c8186';
    ctx.beginPath(); ctx.ellipse(27.5, -1, 3.4, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#34383c';
    ctx.beginPath(); ctx.ellipse(28.5, -1, 1.6, 4.4, 0, 0, 7); ctx.fill();
    if (d7) { // řadový motor: hranatý chladič a výfuk
      ctx.fillStyle = sp.body; ctx.fillRect(20, -8, 9.5, 13.4); ctx.fillStyle = '#8b8f8a'; ctx.fillRect(28.4, -7.4, 1.9, 11.6);
      ctx.strokeStyle = 'rgba(20,20,20,0.6)'; ctx.lineWidth = 0.4; ctx.beginPath(); for (let y = -6.4; y < 4; y += 1.5) { ctx.moveTo(28.4, y); ctx.lineTo(30.3, y); } ctx.stroke();
      ctx.strokeStyle = '#3b3029'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(26, -5.4); ctx.lineTo(15, -5.8); ctx.lineTo(11, -3.6); ctx.stroke();
    }
    ctx.fillStyle = sp.accent; ctx.fillRect(-8, -3.2, 18, 1.4);
    insignia(ctx, sp.nation, -15, -1.2, 2.9, 1);
    // pilot
    ctx.fillStyle = '#5a3a22';
    ctx.beginPath(); ctx.arc(-1.5, -8, 3.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#e4bd98'; ctx.beginPath(); ctx.arc(-0.4, -7.7, 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#222'; ctx.fillRect(0.2, -9, 2, 1.3);
    // šála
    const w = Math.sin(time * 18 + id) * 1.2;
    ctx.fillStyle = '#e8e3cf';
    ctx.beginPath(); ctx.moveTo(-3.5, -6.6); ctx.lineTo(-9, -6.6 + w); ctx.lineTo(-9, -5 + w); ctx.lineTo(-3.5, -5.4); ctx.fill();
    // kulomet
    ctx.fillStyle = '#222'; ctx.fillRect(7, -9.2, 12, 1.5);
    // křídla
    const wings = tri ? [-13, -7, 1] : [-12, 4];
    for (const wy of wings) {
      const slim = nieu && wy > 0, x0 = tri ? -4 : slim ? 0 : -9, x1 = tri ? 16 : slim ? 10 : 18, th = d7 ? 4.3 : slim ? 2.3 : 3.4; // Nieuport: úzké spodní křídlo, D.VII: silný profil
      ctx.fillStyle = shade(ctx, 0, wy, 0, wy + th, sp.wing, sp.under);
      ctx.beginPath();
      ctx.moveTo(x1, wy); ctx.lineTo(x1 + 1.4, wy + th / 2); ctx.lineTo(x1, wy + th);
      ctx.lineTo(x0, wy + th - 0.2); ctx.lineTo(x0 - 1, wy + th / 2); ctx.lineTo(x0, wy + 0.2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.6; ctx.stroke();
    }
    // vzpěry a lanka
    ctx.strokeStyle = '#2b2218'; ctx.lineWidth = 1.2;
    const top = wings[0] + 3.4, bot = wings[wings.length - 1];
    ctx.beginPath();
    if (nieu) { ctx.moveTo(-3, top); ctx.lineTo(5, bot); ctx.lineTo(12, top); } // vzpěry do V
    else { ctx.moveTo(-2, top); ctx.lineTo(-2, bot); ctx.moveTo(13, top); ctx.lineTo(13, bot); }
    if (d7) { ctx.moveTo(-2, bot); ctx.lineTo(13, top); }
    if (tri) { ctx.moveTo(6, wings[0] + 3.4); ctx.lineTo(6, wings[2]); }
    ctx.stroke();
    ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(30,25,20,0.7)';
    if (!d7 && !nieu) { ctx.beginPath(); ctx.moveTo(-2, top); ctx.lineTo(13, bot); ctx.moveTo(13, top); ctx.lineTo(-2, bot); ctx.stroke(); }
    if (tri) { // zesílení pro triplán
      ctx.fillStyle = sp.accent; ctx.fillRect(-14, -3, 6, 1.4);
    }
    prop(ctx, 30.5, 8, time, id);
  }

  function mono(ctx, sp, time, id, type) {
    const zero = type === 'zero', ms = type === 'mustang', bf = type === 'bf109', hur = type === 'hurricane', fw = type === 'fw190';
    // ocas
    ctx.fillStyle = sp.cam;
    ctx.beginPath();
    if (bf) { ctx.moveTo(-26, -2); ctx.lineTo(-33, -14); ctx.lineTo(-24, -14); ctx.lineTo(-18, -3); }
    else { ctx.moveTo(-25, -2); ctx.quadraticCurveTo(-34, -6, -31.5, -15); ctx.quadraticCurveTo(-24, -12, -18, -3); }
    ctx.fill();
    ctx.fillStyle = sp.body; // směrovka
    ctx.fillRect(-33.2, -14.6, 3, 2);
    ctx.fillStyle = sp.cam;
    ctx.fillRect(-32, 0, 13, 2.4); // výškovka
    // trup
    ctx.fillStyle = shade(ctx, 0, -8, 0, 6, sp.cam, sp.body);
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.quadraticCurveTo(33, -4.5, 26, -5.6);
    ctx.lineTo(10, -6.5); ctx.quadraticCurveTo(-4, -7.8, -14, -5);
    ctx.lineTo(-33, -0.8); ctx.lineTo(-33, 0.8);
    ctx.lineTo(-14, 3.2); ctx.quadraticCurveTo(0, 6.2, 10, 5.7);
    ctx.lineTo(26, 4.6); ctx.quadraticCurveTo(33, 4.2, 32, 0); ctx.fill();
    // spodek
    ctx.fillStyle = sp.under;
    ctx.beginPath();
    ctx.moveTo(30, 2.5); ctx.lineTo(10, 4.8); ctx.quadraticCurveTo(0, 5.6, -14, 3.2); ctx.lineTo(-33, 0.6);
    ctx.lineTo(-33, 0.8); ctx.lineTo(-14, 3.6); ctx.quadraticCurveTo(0, 6.4, 10, 5.8); ctx.lineTo(28, 4.6); ctx.fill();
    if (hur) { // hřbet za kabinou a chladič pod břichem
      ctx.fillStyle = shade(ctx, 0, -11, 0, -3, sp.cam, sp.body); ctx.beginPath(); ctx.moveTo(-3, -6.6); ctx.quadraticCurveTo(-6, -10.6, -10, -9.4); ctx.quadraticCurveTo(-20, -7.2, -29, -3); ctx.lineTo(-28, -1); ctx.lineTo(-3, -5); ctx.fill();
      ctx.fillStyle = '#4b4a40'; ctx.beginPath(); ctx.moveTo(4, 5); ctx.lineTo(3, 8.4); ctx.lineTo(-6, 7.6); ctx.lineTo(-8, 4.4); ctx.fill();
    }
    if (ms) { ctx.fillStyle = '#555'; ctx.beginPath(); ctx.ellipse(2, 6, 4.6, 2, 0, 0, 7); ctx.fill(); }
    // kamufláž
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(30, -3); ctx.lineTo(10, -6.3); ctx.quadraticCurveTo(-4, -7.6, -14, -4.8); ctx.lineTo(-33, -0.7); ctx.lineTo(-14, 0.5); ctx.lineTo(30, -0.5);
    ctx.clip();
    ctx.fillStyle = sp.body; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.ellipse(12, -5, 9, 2.6, 0.12, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-14, -3, 8, 2.4, 0.18, 0, 7); ctx.fill();
    ctx.restore();
    // kapota + nos
    ctx.fillStyle = sp.cam; ctx.fillRect(24, -4.4, 6, 8.6);
    ctx.fillStyle = zero ? '#2d2d2d' : 'rgba(0,0,0,0.25)';
    ctx.fillRect(24, -4.4, 4.2, 4);
    ctx.fillStyle = sp.accent; ctx.fillRect(27, -4.6, 2, 9);
    ctx.fillStyle = sp.spin; ctx.beginPath(); ctx.moveTo(32, 0); ctx.quadraticCurveTo(33.6, -1, 32.4, -3.2); ctx.lineTo(31, -3.4); ctx.lineTo(31, 3.4); ctx.lineTo(32.4, 3.2); ctx.quadraticCurveTo(33.6, 1, 32, 0); ctx.fill();
    if (fw) { // hvězdicový motor: tlustý kryt, větrák, spirála na vrtulovém kuželu
      ctx.fillStyle = shade(ctx, 0, -8, 0, 7, sp.cam, sp.under); ctx.beginPath(); ctx.moveTo(15, -6.8); ctx.lineTo(28, -7); ctx.quadraticCurveTo(31.4, -6.4, 31.4, 0); ctx.quadraticCurveTo(31.4, 6, 28, 6.4); ctx.lineTo(15, 6); ctx.fill();
      ctx.fillStyle = sp.accent; ctx.fillRect(25.4, -7, 2, 13.4); ctx.fillStyle = '#17191b'; ctx.beginPath(); ctx.ellipse(31, -0.2, 1.5, 5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = sp.spin; ctx.beginPath(); ctx.ellipse(32, -0.2, 2.2, 2.6, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#eee'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(32.6, -0.2, 1.2, 0.4 + time * 40, 4 + time * 40); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(18, -6.8); ctx.lineTo(18, 6); ctx.stroke();
    }
    // výfuky
    ctx.fillStyle = '#463b30';
    for (let i = 0; i < 3; i++) ctx.fillRect(21 - i * 1.7, -3.8, 1.1, 1.6);
    // kokpit
    const cx = zero ? -1 : fw ? -3 : 0;
    ctx.fillStyle = 'rgba(190,225,240,0.9)';
    ctx.beginPath(); ctx.moveTo(cx + 8, -6.2); ctx.quadraticCurveTo(cx + 4, -11.5, cx - 3, -10.5); ctx.lineTo(cx - 9, -6.6); ctx.fill();
    ctx.strokeStyle = sp.body; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(cx + 2, -9.6); ctx.lineTo(cx + 2, -6.4); ctx.moveTo(cx - 3.2, -10.2); ctx.lineTo(cx - 3.2, -6.5); ctx.stroke();
    ctx.fillStyle = '#4a3320'; ctx.beginPath(); ctx.arc(cx - 1, -7.8, 2.1, 0, 7); ctx.fill();
    // křídlo (z boku tenký profil s perspektivou)
    ctx.fillStyle = shade(ctx, 0, 0, 0, 5, sp.wing, sp.under);
    ctx.beginPath();
    ctx.moveTo(14, 0.8); ctx.quadraticCurveTo(15.5, 2.6, 10, 4.6);
    ctx.lineTo(-10, 4.4); ctx.quadraticCurveTo(-12, 2.6, -8, 0.8); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.5; ctx.stroke();
    ctx.fillStyle = sp.accent; ctx.fillRect(-9, 3.4, 4, 0.9);
    // insignie
    insignia(ctx, sp.nation, -20, -1.8, 3.2, 2);
    if (sp.nation === 'DE') { ctx.fillStyle = sp.accent; ctx.fillRect(-28, -2.5, 3, 1.6); }
    // kolo (zatažené) – malá špička
    ctx.fillStyle = '#2a2a2a'; ctx.fillRect(9, 5.4, 4, 1.6);
    prop(ctx, 33.2, 9.2, time, id);
  }

  function bomber1(ctx, sp, time, id) { // velký dvouplošný bombardér, souřadnice ±60
    const s = sp.len / 120;
    ctx.save(); ctx.scale(s * 1.9, s * 1.9);
    // ocas
    ctx.fillStyle = sp.wing;
    ctx.beginPath(); ctx.moveTo(-28, -1); ctx.lineTo(-31, -13); ctx.lineTo(-23, -12); ctx.lineTo(-18, -1); ctx.fill();
    ctx.fillRect(-31, 0, 14, 2);
    // trup
    ctx.fillStyle = shade(ctx, 0, -7, 0, 6, sp.under, sp.body);
    ctx.beginPath();
    ctx.moveTo(26, -2); ctx.quadraticCurveTo(27, -6, 18, -6.5); ctx.lineTo(-10, -5); ctx.lineTo(-30, -0.5);
    ctx.lineTo(-30, 1.5); ctx.lineTo(-8, 4.6); ctx.lineTo(18, 4.8); ctx.quadraticCurveTo(27, 4.5, 26, -2); ctx.fill();
    ctx.fillStyle = 'rgba(190,220,235,0.8)'; ctx.fillRect(15, -5.4, 8, 3.8);
    ctx.fillStyle = sp.accent; ctx.fillRect(-14, -2.8, 24, 1.4);
    insignia(ctx, sp.nation, -18, -1, 3.2, 1);
    // střelci
    ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.arc(21, -7, 2.4, 0, 7); ctx.fill(); ctx.fillRect(22, -7.2, 7, 1.3);
    ctx.beginPath(); ctx.arc(-22, -3.2, 2.2, 0, 7); ctx.fill();
    // motory
    for (const mx of [-2, 12]) {
      ctx.fillStyle = '#3d4348'; ctx.fillRect(mx - 3, 4, 7, 5);
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx + 1, 9); ctx.lineTo(mx + 3, 14); ctx.stroke();
      prop(ctx, mx + 4.3, 7, time, id + mx);
    }
    wheel(ctx, 2, 14.5, 4); wheel(ctx, 11, 14.5, 4);
    // křídla
    for (const wy of [-13, 1]) {
      ctx.fillStyle = shade(ctx, 0, wy, 0, wy + 4, sp.wing, sp.under);
      ctx.beginPath(); ctx.moveTo(24, wy); ctx.lineTo(25.5, wy + 2); ctx.lineTo(24, wy + 4); ctx.lineTo(-18, wy + 4); ctx.lineTo(-19, wy + 2); ctx.lineTo(-18, wy); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.6; ctx.stroke();
    }
    ctx.strokeStyle = '#2b2218'; ctx.lineWidth = 1.2;
    ctx.beginPath(); for (const vx of [-12, -1, 10, 20]) { ctx.moveTo(vx, -9); ctx.lineTo(vx, 1); } ctx.stroke();
    ctx.restore();
  }

  function bomber2(ctx, sp, time, id, type) {
    const s = sp.len / 130;
    ctx.save(); ctx.scale(s * 2.0, s * 2.0);
    const he = type === 'he111';
    // ocas
    ctx.fillStyle = sp.wing;
    ctx.beginPath(); ctx.moveTo(-26, -1); ctx.lineTo(-31, -16); ctx.lineTo(-23, -16); ctx.lineTo(-14, -2); ctx.fill();
    ctx.fillRect(-31, -1, 16, 2.2);
    // trup
    ctx.fillStyle = shade(ctx, 0, -7, 0, 6, sp.wing, sp.under);
    ctx.beginPath();
    ctx.moveTo(30, he ? 1 : 0); ctx.quadraticCurveTo(30, -6, 20, -6.4);
    ctx.lineTo(0, -7); ctx.quadraticCurveTo(-14, -6.4, -32, -0.6); ctx.lineTo(-32, 1);
    ctx.lineTo(-10, 5); ctx.lineTo(18, 5.2); ctx.quadraticCurveTo(30, 5, 30, he ? 1 : 0); ctx.fill();
    // zasklený nos
    ctx.fillStyle = 'rgba(180,215,230,0.85)';
    ctx.beginPath(); ctx.moveTo(30, he ? 1 : 0); ctx.quadraticCurveTo(30, -5.4, 20, -6); ctx.lineTo(20, 4.8); ctx.quadraticCurveTo(30, 4.6, 30, he ? 1 : 0); ctx.fill();
    ctx.strokeStyle = sp.body; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(25, -5); ctx.lineTo(25, 4.5); ctx.moveTo(21, -6); ctx.lineTo(21, 4.8); ctx.stroke();
    // věž
    ctx.fillStyle = 'rgba(180,215,230,0.8)'; ctx.beginPath(); ctx.arc(2, -7, 3.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#222'; ctx.fillRect(2, -8.2, 8, 1.1);
    ctx.fillStyle = sp.accent; ctx.fillRect(-20, -2, 14, 1.5);
    insignia(ctx, sp.nation, -18, -1.2, 3.6, 2);
    // křídlo + motor
    ctx.fillStyle = shade(ctx, 0, 0, 0, 5, sp.wing, sp.under);
    ctx.beginPath(); ctx.moveTo(14, 1); ctx.lineTo(15, 3); ctx.lineTo(-12, 4.4); ctx.lineTo(-13, 2.4); ctx.fill();
    ctx.fillStyle = sp.body; ctx.fillRect(4, 0.6, 18, 5.6);
    ctx.fillStyle = '#2b2f33'; ctx.fillRect(20, 1.5, 4, 4);
    prop(ctx, 24.6, 10, time, id);
    ctx.restore();
  }

  // plamen z trysky (souřadnice letadla, tryska v x0, míří do -x)
  function exhaust(ctx, x0, h, thr, ab, time, id) {
    const flick = 0.85 + 0.15 * Math.sin(time * 60 + id * 3);
    const len = (ab ? 26 : 3 + thr * 7) * flick;
    if (len < 2) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(x0, 0, x0 - len, 0);
    if (ab) { g.addColorStop(0, 'rgba(255,245,220,0.95)'); g.addColorStop(0.25, 'rgba(255,170,70,0.85)'); g.addColorStop(1, 'rgba(255,80,20,0)'); }
    else { g.addColorStop(0, 'rgba(255,200,140,0.6)'); g.addColorStop(1, 'rgba(255,120,60,0)'); }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x0, -h); ctx.quadraticCurveTo(x0 - len * 0.5, -h * 0.9, x0 - len, 0); ctx.quadraticCurveTo(x0 - len * 0.5, h * 0.9, x0, h); ctx.fill();
    if (ab) { // rázové diamanty
      ctx.fillStyle = 'rgba(190,210,255,0.55)';
      for (let i = 1; i <= 3; i++) { const cx = x0 - len * i * 0.2; ctx.beginPath(); ctx.moveTo(cx + 2, 0); ctx.lineTo(cx, -h * 0.45); ctx.lineTo(cx - 2, 0); ctx.lineTo(cx, h * 0.45); ctx.fill(); }
    }
    ctx.restore();
  }

  function missileShape(ctx, x, y, len) {
    ctx.fillStyle = '#e8e8e2'; ctx.fillRect(x - len / 2, y - 0.6, len, 1.2);
    ctx.fillStyle = '#4a4a46'; ctx.beginPath(); ctx.moveTo(x + len / 2, y - 0.6); ctx.lineTo(x + len / 2 + 1.6, y); ctx.lineTo(x + len / 2, y + 0.6); ctx.fill();
    ctx.fillStyle = '#9a9a92'; ctx.fillRect(x - len / 2, y - 1.4, 1.6, 2.8); ctx.fillRect(x + len * 0.2, y - 1.1, 1.0, 2.2);
  }

  function jet(ctx, sp, time, p) {
    const m = sp.model;
    const twin = m === 'f35' || m === 'mig29' || m === 'su27', delta = m === 'typhoon' || m === 'mig21';
    const ru = sp.nation === 'RU';
    exhaust(ctx, -33.5, 2.3, p.thr == null ? 0.6 : p.thr, p.ab, time, p.id || 1);
    // zadní kýl (u dvoukýlových) – tmavší, mírně posunutý
    if (twin) {
      ctx.fillStyle = sp.accent; ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.moveTo(-17, -4); ctx.lineTo(-25, -16.5); ctx.lineTo(-30, -16.5); ctx.lineTo(-29, -4); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // kýl
    ctx.fillStyle = shade(ctx, 0, -18, 0, -3, sp.cam, sp.body);
    ctx.beginPath();
    if (twin) { ctx.moveTo(-19, -4); ctx.lineTo(-27, -17); ctx.lineTo(-32, -17); ctx.lineTo(-31, -4); }
    else { ctx.moveTo(-17, -4); ctx.lineTo(-27, -18.5); ctx.lineTo(-32, -18.5); ctx.lineTo(-31, -4); }
    ctx.fill();
    ctx.fillStyle = sp.accent; // pruh na kýlu
    if (twin) ctx.fillRect(-31, -16.6, 4.4, 1.6); else ctx.fillRect(-31.6, -18, 4.8, 1.6);
    // výškovka
    ctx.fillStyle = sp.wing;
    if (m !== 'typhoon') { ctx.beginPath(); ctx.moveTo(-21, 0.4); ctx.lineTo(-36, 1.6); ctx.lineTo(-36, 3); ctx.lineTo(-22, 2.4); ctx.fill(); }
    // trup
    ctx.fillStyle = shade(ctx, 0, -6, 0, 5, sp.cam, sp.under);
    ctx.beginPath();
    ctx.moveTo(37, 0.6);
    ctx.quadraticCurveTo(31, -2.6, 22, -3.6);
    ctx.lineTo(8, -4.8);
    ctx.lineTo(-20, -4.4);
    ctx.lineTo(-32, -2.8); ctx.lineTo(-32, 2.8);
    ctx.lineTo(-18, 4.4);
    ctx.lineTo(10, 4.6);
    ctx.quadraticCurveTo(28, 3.6, 37, 0.6);
    ctx.fill();
    // kamufláž (skvrny)
    if (ru || m === 'f16') {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(30, -2.4); ctx.lineTo(8, -4.7); ctx.lineTo(-20, -4.3); ctx.lineTo(-32, -2.7); ctx.lineTo(-32, 0); ctx.lineTo(30, 0); ctx.clip();
      ctx.fillStyle = sp.cam; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.ellipse(12, -4, 8, 2.2, 0.1, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-12, -3.4, 7, 2, -0.1, 0, 7); ctx.fill();
      ctx.restore();
    }
    // radom (špička nosu)
    ctx.fillStyle = ru ? '#5c6a72' : '#6d747a';
    ctx.beginPath(); ctx.moveTo(37, 0.6); ctx.quadraticCurveTo(34, -1.6, 30, -2.6); ctx.lineTo(30, 3.4); ctx.quadraticCurveTo(34, 2.6, 37, 0.6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(37, 0.6); ctx.lineTo(41, 0.5); ctx.stroke(); // pitotka
    if (m === 'mig21') { // sání v přídi s kuželem, hřbetní nádrž
      ctx.fillStyle = shade(ctx, 0, -5, 0, 5, sp.cam, sp.under); ctx.beginPath(); ctx.moveTo(20, -4); ctx.lineTo(34.5, -3.1); ctx.lineTo(34.5, 3.4); ctx.lineTo(20, 4); ctx.fill();
      ctx.fillStyle = '#23272a'; ctx.beginPath(); ctx.ellipse(34.6, 0.1, 1, 3.2, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#55666b'; ctx.beginPath(); ctx.moveTo(34, -1.9); ctx.lineTo(39, 0.1); ctx.lineTo(34, 2.1); ctx.fill();
      ctx.fillStyle = sp.cam; ctx.beginPath(); ctx.moveTo(9, -4.6); ctx.quadraticCurveTo(-6, -7.6, -20, -4.2); ctx.fill();
    }
    // sání
    ctx.fillStyle = '#2b2e31';
    if (m === 'mig21') { /* sání je v přídi */ }
    else if (m === 'typhoon') { ctx.beginPath(); ctx.moveTo(17, 3.8); ctx.lineTo(15, 7.6); ctx.lineTo(0, 7); ctx.lineTo(-4, 4.2); ctx.fill(); ctx.fillStyle = sp.under; ctx.fillRect(-2, 6, 15, 1.1); }
    else if (m === 'f16') { ctx.beginPath(); ctx.moveTo(14, 4.2); ctx.lineTo(13, 7.2); ctx.lineTo(4, 6.8); ctx.lineTo(2, 4.4); ctx.fill(); }
    else if (m === 'f35') { ctx.beginPath(); ctx.moveTo(10, -3.6); ctx.lineTo(13, 1.4); ctx.lineTo(4, 1.6); ctx.lineTo(3, -3.6); ctx.fill(); ctx.fillStyle = sp.body; ctx.fillRect(2, -3.8, 9, 1); }
    else { ctx.beginPath(); ctx.moveTo(11, 3.6); ctx.lineTo(11, 7.4); ctx.lineTo(-4, 7.4); ctx.lineTo(-6, 4); ctx.fill(); ctx.fillStyle = sp.under; ctx.fillRect(-4, 6.4, 14, 1); }
    // tryska
    ctx.fillStyle = '#3a3b3c'; ctx.fillRect(-34, -2.6, 3, 5.2);
    ctx.fillStyle = '#7a6a58'; ctx.fillRect(-34.6, -2.2, 0.8, 4.4);
    // kabina
    const cx = m === 'f16' ? 20 : 18;
    ctx.fillStyle = ru ? 'rgba(150,200,225,0.9)' : m === 'f35' ? 'rgba(210,175,80,0.85)' : 'rgba(200,180,110,0.85)';
    ctx.beginPath(); ctx.moveTo(cx + 7, -3.6); ctx.quadraticCurveTo(cx + 1, -9, cx - 6, -7.4); ctx.quadraticCurveTo(cx - 10, -5.8, cx - 11, -4.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(cx - 1, -6.6, 3, 0.8, -0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#2d2a26'; ctx.beginPath(); ctx.arc(cx - 3, -5.6, 1.6, 0, 7); ctx.fill(); // pilot
    // křídlo (boční pohled – šípové)
    ctx.fillStyle = shade(ctx, 0, 0, 0, 4, sp.wing, sp.under);
    ctx.beginPath();
    if (delta) { ctx.moveTo(m === 'mig21' ? 6 : 8, 0.4); ctx.lineTo(-23, 1.2); ctx.lineTo(-27, 3.6); ctx.lineTo(-6, 3.8); }
    else { ctx.moveTo(10, 0.6); ctx.lineTo(-13, 1.2); ctx.lineTo(-19, 3.4); ctx.lineTo(-2, 3.4); }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.5; ctx.stroke();
    if (m === 'typhoon') { ctx.fillStyle = sp.wing; ctx.beginPath(); ctx.moveTo(28, -1); ctx.lineTo(20, -0.8); ctx.lineTo(17, 1); ctx.lineTo(23, 1); ctx.closePath(); ctx.fill(); ctx.stroke(); } // kachní plochy
    // rakety pod křídlem podle zásoby
    const n = p.missiles == null ? (sp.missiles || 0) : p.missiles;
    if (n >= 1) missileShape(ctx, -6, 4.6, 13);
    if (n >= 3) missileShape(ctx, -3, 5.9, 12);
    // insignie
    insignia(ctx, sp.nation, -12, -1.2, 2.8, 3);
    if (ru) { ctx.save(); ctx.translate(-27.5, -10.5); ctx.scale(0.8, 0.8); insignia(ctx, 'RU', 0, 0, 3, 3); ctx.restore(); }
    else { ctx.fillStyle = sp.accent; ctx.font = 'bold 3px sans-serif'; ctx.fillText(sp.nation === 'GB' ? 'RAF' : 'AF', -30, -9); }
  }

  function jetbomber(ctx, sp, time, p) { // souřadnice ±32
    const s = sp.len / 64;
    ctx.save(); ctx.scale(s, s);
    const b52 = sp.model === 'b52';
    // kýl
    ctx.fillStyle = sp.wing;
    ctx.beginPath(); ctx.moveTo(-22, -3); ctx.lineTo(b52 ? -27 : -29, b52 ? -17 : -15); ctx.lineTo(b52 ? -32 : -33, b52 ? -17 : -15); ctx.lineTo(-32, -2); ctx.fill();
    ctx.fillRect(-33, 0, 10, 1.6);
    // trup
    ctx.fillStyle = shade(ctx, 0, -5, 0, 4, sp.body, sp.under);
    ctx.beginPath();
    if (b52) { ctx.moveTo(32, 0); ctx.quadraticCurveTo(31, -4.2, 24, -4.6); ctx.lineTo(-24, -3.6); ctx.lineTo(-33, -1.2); ctx.lineTo(-33, 1.4); ctx.lineTo(-24, 3.2); ctx.lineTo(24, 3.4); ctx.quadraticCurveTo(31, 3, 32, 0); }
    else { ctx.moveTo(34, 0.4); ctx.quadraticCurveTo(30, -3, 22, -3.4); ctx.lineTo(-22, -3); ctx.lineTo(-33, -1); ctx.lineTo(-33, 1.4); ctx.lineTo(-22, 3); ctx.lineTo(20, 3); ctx.quadraticCurveTo(30, 2.6, 34, 0.4); }
    ctx.fill();
    // kabina
    ctx.fillStyle = 'rgba(40,55,70,0.9)';
    if (b52) ctx.fillRect(24, -4.4, 4.5, 1.6); else { ctx.beginPath(); ctx.moveTo(27, -2.4); ctx.lineTo(23, -3.6); ctx.lineTo(19, -3.4); ctx.lineTo(19, -2.4); ctx.fill(); }
    ctx.fillStyle = sp.accent; ctx.fillRect(-20, -0.8, 18, 0.9);
    insignia(ctx, sp.nation, -16, 0.6, 2, 3);
    // křídlo + motory
    ctx.fillStyle = shade(ctx, 0, 0, 0, 3, sp.wing, sp.under);
    ctx.beginPath(); ctx.moveTo(10, -0.5); ctx.lineTo(-10, 0.6); ctx.lineTo(-14, 2.2); ctx.lineTo(4, 2); ctx.fill();
    const pods = b52 ? [[6, 3.2], [-4, 3.6]] : [[-14, 3.6]];
    for (const [px, py] of pods) {
      ctx.fillStyle = '#4f5550'; ctx.fillRect(px - 5, py, 10, 2.6);
      ctx.fillStyle = '#25282a'; ctx.fillRect(px + 4.4, py + 0.2, 0.8, 2.2);
      ctx.save(); ctx.translate(px - 5, py + 1.3); exhaust(ctx, 0, 1.1, (p.thr == null ? 0.6 : p.thr) * 0.6, false, time, (p.id || 1) + px); ctx.restore();
    }
    ctx.restore();
  }

  // tygří pruhy přes hotovou kresbu (plátno obsahuje jen letoun)
  function stripes(ctx, col) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = col; ctx.globalAlpha = 0.82;
    for (let i = 0; i < 6; i++) {
      const x = -28 + i * 7.4, w = 2.3 - i * 0.12;
      ctx.beginPath(); ctx.moveTo(x, -16); ctx.quadraticCurveTo(x + 4, -5, x + 1.5, 3.4); ctx.quadraticCurveTo(x + 4 + w, -5, x + w * 1.7, -16); ctx.fill();
    }
    ctx.restore();
  }

  DF.drawPlane = function (ctx, p, time) {
    const sp = DF.paintSpec(p.type, p.paint);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.scale(sp.len / 60, (p.fs || 1) * sp.len / 60);
    if (sp.art === 'biplane') biplane(ctx, sp, time, false, p.id, p.type);
    else if (sp.art === 'triplane') biplane(ctx, sp, time, true, p.id);
    else if (sp.art === 'mono') mono(ctx, sp, time, p.id, p.type);
    else if (sp.art === 'jet') jet(ctx, sp, time, p);
    else if (sp.art === 'jetbomber') { ctx.scale(60 / sp.len, 60 / sp.len); jetbomber(ctx, sp, time, p); }
    else if (sp.art === 'bomber1') { ctx.scale(60 / sp.len, 60 / sp.len); bomber1(ctx, sp, time, p.id); }
    else { ctx.scale(60 / sp.len, 60 / sp.len); bomber2(ctx, sp, time, p.id, p.type); }
    if (sp.stripes) stripes(ctx, sp.stripes);
    ctx.restore();
  };

  // ikona pro HUD
  DF.drawPlaneIcon = function (ctx, type, x, y, size, paint) {
    const sp = DF.PLANES[type];
    ctx.save(); ctx.translate(x, y); ctx.scale(size / 60, size / 60);
    DF.drawPlane(ctx, { type, paint, x: 0, y: 0, a: 0, fs: 1, id: 1, thr: 0.3 }, 0);
    ctx.restore();
  };

  // ------------------------------------------------------------ obři: cíl poslední mise (nos vpravo, střed trupu v počátku)
  // o: { era, sp: barvy, on: které motory běží, dead, time }; polohy motorů a děl jsou v DF.GIANTS (game.js)
  DF.drawGiant = function (ctx, o) {
    const { era, sp, on, dead, time } = o, E = DF.GIANTS[era].engines, col = (c) => (dead ? '#35302b' : c);
    const body = col(sp.body), wing = col(sp.wing), under = col(sp.under), accent = col(sp.accent), glass = dead ? '#15161a' : '#9fc4d6';
    const poly = (c, ...p) => { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); };
    const line = (c, w, ...p) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i < p.length; i += 4) { ctx.moveTo(p[i], p[i + 1]); ctx.lineTo(p[i + 2], p[i + 3]); } ctx.stroke(); };
    const smooth = (c, ...p) => { // uzavřený obrys zaoblený přes středy hran
      ctx.fillStyle = c; ctx.beginPath(); const n = p.length / 2, at = (i) => [p[(i % n) * 2], p[(i % n) * 2 + 1]];
      for (let i = 0; i < n; i++) { const [ax, ay] = at(i), [bx, by] = at(i + 1); if (!i) { const [zx, zy] = at(n - 1); ctx.moveTo((zx + ax) / 2, (zy + ay) / 2); } ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2); }
      ctx.closePath(); ctx.fill();
    };
    const grad = (y0, y1, a, b) => shade(ctx, 0, y0, 0, y1, a, b);
    const burnt = (i) => (on[i] ? null : '#1b1715'); // vyřazený motor je ožehnutý
    // vrtulový motor: gondola a disk vrtule před ní (front) nebo za ní
    const engine = (i, len, h, front, far) => {
      const [x, y] = E[i], c = burnt(i) || (far ? shade(ctx, 0, y - h, 0, y + h, wing, body) : shade(ctx, 0, y - h, 0, y + h, under, body)), d = front ? 1 : -1;
      smooth(c, x + d * len * 0.5, y - h * 0.5, x + d * len * 0.56, y, x + d * len * 0.5, y + h * 0.5, x, y + h * 0.62, x - d * len * 0.6, y + h * 0.2, x - d * len * 0.6, y - h * 0.2, x, y - h * 0.62);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x + d * len * 0.3 - 1.5, y - h * 0.42, 3, h * 0.84);
      if (on[i]) { ctx.save(); ctx.translate(0, y); prop(ctx, x + d * len * 0.55, 21, time, i * 1.7); ctx.restore(); } else line('#1a1a1a', 2.6, x + d * len * 0.55, y - 14, x + d * len * 0.55, y + 5);
    };

    if (era === 1) { // čtyřmotorový dvouplošník, motory v tandemu mezi křídly
      const planeEdge = (x0, x1, y, c0, c1) => { ctx.fillStyle = shade(ctx, 0, y - 5, 0, y + 5, c0, c1); ctx.beginPath(); ctx.moveTo(x1, y - 3); ctx.quadraticCurveTo(x1 + 9, y + 1, x1, y + 5); ctx.lineTo(x0, y + 3); ctx.quadraticCurveTo(x0 - 5, y, x0, y - 3); ctx.closePath(); ctx.fill(); };
      planeEdge(-96, 112, -76, body, body); planeEdge(-90, 106, 16, body, body); // vzdálenější poloviny křídel
      planeEdge(-226, -164, -44, body, body);
      line('rgba(40,30,20,0.55)', 1.6, 92, -74, 92, 16, 30, -74, 30, 16, -34, -74, -34, 16);
      smooth(grad(-30, 20, under, body), 216, -10, 206, -24, 120, -32, 0, -31, -120, -25, -228, -18, -230, -6, -120, 8, 0, 18, 130, 18, 206, 8);
      ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.lineWidth = 1; for (let x = -200; x < 190; x += 22) { const k = Math.min(1, (x + 240) / 130); ctx.beginPath(); ctx.moveTo(x, -12 - 17 * k); ctx.lineTo(x, -8 + 24 * k); ctx.stroke(); }
      for (let x = 146; x < 200; x += 13) { ctx.fillStyle = glass; ctx.fillRect(x, -24 + (x - 146) * 0.1, 9, 8); }
      ctx.fillStyle = accent; ctx.fillRect(-110, -8, 210, 3.4);
      poly(wing, -224, -14, -236, -62, -206, -58, -186, -20); planeEdge(-230, -168, -52, wing, under); planeEdge(-232, -166, -8, wing, under); line('#3a2f22', 2, -178, -50, -178, -8, -214, -50, -214, -8);
      insignia(ctx, sp.nation, -140, -8, 12, 1); insignia(ctx, sp.nation, -215, -38, 8, 1);
      for (const x of [58, 78, 98]) wheel(ctx, x, 40, 9.5); wheel(ctx, 176, 32, 7); line('#2b2218', 3, 66, 20, 60, 36, 90, 20, 97, 36, 176, 12, 176, 27, 60, 38, 98, 38);
      line('#2b2218', 1, 78, -56, 26, 20, 26, -56, 78, 20, -26, -56, -78, 20, -78, -56, -26, 20);
      E.forEach((q, i) => engine(i, 44, 19, i % 2 === 0));
      line('#3b2e20', 3, 118, -60, 118, 22, 78, -60, 78, 22, 26, -60, 26, 22, -26, -60, -26, 22, -78, -60, -78, 22);
      planeEdge(-92, 134, -62, wing, under); planeEdge(-86, 126, 26, wing, under);
      line('rgba(0,0,0,0.25)', 1, -92, -59, 134, -59, -86, 29, 126, 29);
      return;
    }

    if (era === 2) { // čtyřmotorová létající pevnost
      const sh = (y0, y1) => shade(ctx, 0, y0, 0, y1, wing, body);
      poly(sh(-84, -20), 92, -20, 14, -86, -10, -86, -34, -20); poly(wing, -160, -22, -196, -46, -214, -46, -206, -20); // odvrácené křídlo a výškovka
      engine(2, 50, 19, true, true); engine(3, 46, 18, true, true);
      poly(sh(-92, -20), -134, -24, -186, -90, -216, -92, -212, -14); line('rgba(0,0,0,0.35)', 1.4, -196, -90, -198, -18); // směrovka
      smooth(grad(-30, 28, body, under), 222, 0, 214, -16, 170, -27, 80, -31, -60, -27, -160, -20, -224, -13, -226, -3, -150, 14, -40, 26, 90, 27, 176, 21, 212, 13);
      if (sp.cam && !dead) { ctx.save(); ctx.globalAlpha = 0.5; for (const [x, y, w, h] of [[-150, -14, 50, 8], [-70, -18, 44, 9], [20, -20, 50, 8], [120, -16, 44, 8]]) { ctx.fillStyle = sp.cam; ctx.beginPath(); ctx.ellipse(x, y, w, h, 0.08, 0, 7); ctx.fill(); } ctx.restore(); }
      smooth(glass, 219, 0, 210, -15, 186, -22, 180, 0, 186, 16, 208, 13); line('rgba(20,30,38,0.7)', 1.6, 200, -20, 200, 16, 184, -2, 220, -2, 212, -14, 212, 12);
      poly(glass, 118, -30, 128, -43, 158, -41, 170, -27); line('rgba(20,30,38,0.7)', 1.6, 134, -43, 132, -29, 148, -42, 150, -28);
      line('rgba(0,0,0,0.22)', 1, -120, -23, -120, 17, -20, -28, -20, 26, 90, -30, 90, 27, 176, -26, 176, 20); line('rgba(0,0,0,0.14)', 1, -200, -2, 180, -2);
      ctx.fillStyle = accent; ctx.fillRect(-108, -22, 9, 38);
      insignia(ctx, sp.nation, -76, 0, 15, 2); insignia(ctx, sp.nation, -190, -52, 9, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; for (let x = -10; x < 110; x += 24) { ctx.beginPath(); ctx.arc(x, -10, 3.4, 0, 7); ctx.fill(); }
      poly(sh(0, 82), 98, 4, 18, 84, -10, 84, -36, 8); line('rgba(0,0,0,0.3)', 1.2, 78, 24, -30, 24, 56, 46, -22, 46, 34, 68, -14, 68); line('rgba(255,255,255,0.25)', 1.6, 97, 5, 18, 83);
      poly(wing, -156, -8, -202, 24, -222, 24, -208, -8);
      insignia(ctx, sp.nation, 14, 60, 9, 2);
      engine(0, 52, 21, true); engine(1, 48, 20, true);
      return;
    }

    // moderní éra: létající arzenál se čtyřmi proudovými motory
    const pod = (i, far) => {
      const [x, y] = E[i], hot = on[i];
      if (hot) { const g = ctx.createLinearGradient(x - 30, 0, x - 66, 0); g.addColorStop(0, 'rgba(255,190,110,0.75)'); g.addColorStop(1, 'rgba(255,110,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 28, y - 6); ctx.lineTo(x - 66, y); ctx.lineTo(x - 28, y + 6); ctx.fill(); }
      smooth(burnt(i) || shade(ctx, 0, y - 11, 0, y + 11, far ? wing : under, body), x + 30, y - 9, x + 32, y, x + 30, y + 9, x - 6, y + 12, x - 32, y + 7, x - 34, y, x - 32, y - 7, x - 6, y - 12);
      ctx.fillStyle = '#14171a'; ctx.beginPath(); ctx.ellipse(x + 28, y, 3.4, 8, 0, 0, 7); ctx.fill();
      if (!far) line('rgba(0,0,0,0.3)', 1.2, x + 8, y - 11, x + 8, y + 11);
    };
    const sh = (y0, y1) => shade(ctx, 0, y0, 0, y1, wing, body);
    poly(sh(-88, -20), 104, -18, -44, -88, -72, -88, -42, -18); pod(2, true); pod(3, true);
    poly(sh(-98, -18), -138, -22, -190, -96, -222, -98, -206, -12); // směrovka s výškovkou nahoře
    poly(wing, -176, -98, -226, -110, -244, -108, -226, -94); poly(under, -178, -96, -228, -86, -246, -88, -226, -98);
    smooth(grad(-32, 28, body, under), 232, 8, 216, -8, 176, -25, 90, -33, -70, -31, -160, -23, -230, -14, -228, -6, -150, 12, -50, 27, 100, 28, 190, 24);
    smooth(body, 60, -29, 74, -43, 30, -46, -40, -44, -84, -30, -20, -26); // hřbet s anténami
    poly(glass, 172, -23, 182, -30, 200, -20, 208, -11, 188, -12); line('rgba(20,30,38,0.7)', 1.4, 188, -27, 190, -12);
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; for (let x = -96; x < 96; x += 32) ctx.fillRect(x, 8, 24, 5); // pumovnice a šachty
    line('rgba(0,0,0,0.18)', 1, -160, -22, -160, 11, -110, -28, -110, 20, 110, -32, 110, 27, 160, -27, 160, 25);
    ctx.fillStyle = accent; ctx.fillRect(-150, -4, 300, 3);
    insignia(ctx, sp.nation, -128, -6, 13, 3); insignia(ctx, sp.nation, -200, -62, 9, 3);
    poly(sh(0, 88), 108, 6, -42, 88, -72, 88, -46, 10); line('rgba(0,0,0,0.28)', 1.2, 66, 28, -52, 28, 22, 52, -58, 52); line('rgba(255,255,255,0.25)', 1.6, 107, 7, -42, 87);
    insignia(ctx, sp.nation, -30, 64, 9, 3);
    pod(0); pod(1);
  };
})();
