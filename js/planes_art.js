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

  function biplane(ctx, sp, time, tri, id) {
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
      const x0 = tri ? -4 : -9, x1 = tri ? 16 : 18;
      ctx.fillStyle = shade(ctx, 0, wy, 0, wy + 3.4, sp.wing, sp.under);
      ctx.beginPath();
      ctx.moveTo(x1, wy); ctx.lineTo(x1 + 1.4, wy + 1.7); ctx.lineTo(x1, wy + 3.4);
      ctx.lineTo(x0, wy + 3.2); ctx.lineTo(x0 - 1, wy + 1.7); ctx.lineTo(x0, wy + 0.2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.6; ctx.stroke();
    }
    // vzpěry a lanka
    ctx.strokeStyle = '#2b2218'; ctx.lineWidth = 1.2;
    const top = wings[0] + 3.4, bot = wings[wings.length - 1];
    ctx.beginPath();
    ctx.moveTo(-2, top); ctx.lineTo(-2, bot); ctx.moveTo(13, top); ctx.lineTo(13, bot);
    if (tri) { ctx.moveTo(6, wings[0] + 3.4); ctx.lineTo(6, wings[2]); }
    ctx.stroke();
    ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(30,25,20,0.7)';
    ctx.beginPath();
    ctx.moveTo(-2, top); ctx.lineTo(13, bot); ctx.moveTo(13, top); ctx.lineTo(-2, bot); ctx.stroke();
    if (tri) { // zesílení pro triplán
      ctx.fillStyle = sp.accent; ctx.fillRect(-14, -3, 6, 1.4);
    }
    prop(ctx, 30.5, 8, time, id);
  }

  function mono(ctx, sp, time, id, type) {
    const zero = type === 'zero', ms = type === 'mustang', bf = type === 'bf109';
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
    // výfuky
    ctx.fillStyle = '#463b30';
    for (let i = 0; i < 3; i++) ctx.fillRect(21 - i * 1.7, -3.8, 1.1, 1.6);
    // kokpit
    const cx = zero ? -1 : 0;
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

  DF.drawPlane = function (ctx, p, time) {
    const sp = DF.PLANES[p.type];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.scale(sp.len / 60, (p.fs || 1) * sp.len / 60);
    if (sp.art === 'biplane') biplane(ctx, sp, time, false, p.id);
    else if (sp.art === 'triplane') biplane(ctx, sp, time, true, p.id);
    else if (sp.art === 'mono') mono(ctx, sp, time, p.id, p.type);
    else if (sp.art === 'bomber1') { ctx.scale(60 / sp.len, 60 / sp.len); bomber1(ctx, sp, time, p.id); }
    else { ctx.scale(60 / sp.len, 60 / sp.len); bomber2(ctx, sp, time, p.id, p.type); }
    ctx.restore();
  };

  // ikona pro HUD
  DF.drawPlaneIcon = function (ctx, type, x, y, size) {
    const sp = DF.PLANES[type];
    ctx.save(); ctx.translate(x, y); ctx.scale(size / 60, size / 60);
    DF.drawPlane(ctx, { type, x: 0, y: 0, a: 0, fs: 1, id: 1 }, 0);
    ctx.restore();
  };
})();
