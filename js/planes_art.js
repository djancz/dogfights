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
})();
