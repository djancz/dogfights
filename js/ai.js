/* Dogfights – umělá inteligence botů */
(function () {
  const DF = window.DF;
  const { PLANES, dx, wrapAngle, clamp, terrain } = DF;

  DF.botControl = function (g, p, dt) {
    const sp = PLANES[p.type];
    const inp = { pitch: 0, thr: 0, fire: false, flip: false, bomb: false, missile: false, flare: false, ab: false };
    if (!p.ai) p.ai = { target: 0, retarget: 0, phase: Math.random() * 10, jink: 0, fireDelay: 0.3 + Math.random() * 0.5, hold: 0, mDelay: 2 + Math.random() * 3, flareCd: 0 };
    const ai = p.ai;
    const skill = p.skill;
    const bomber = sp.cls === 'bomber';
    const cosA = Math.cos(p.a), sinA = Math.sin(p.a);

    // ---------- protiopatření proti raketám ----------
    ai.flareCd -= dt;
    if (p.warn && sp.flares && p.flares > 0 && ai.flareCd <= 0 && p.warnD < 900 + skill * 400) {
      ai.flareCd = 1.1 + (1 - skill) * 1.2;
      if (Math.random() < 0.35 + 0.6 * skill) inp.flare = true;
    }

    // ---------- bombardér: letí rovně ve výšce ----------
    if (bomber) {
      const wantY = -900;
      const dy = wantY - p.y;
      const dirA = cosA >= 0 ? 0 : Math.PI;
      // kladný úhel = nos dolů jen při letu doprava; při letu doleva je smysl opačný
      let desired = dirA + clamp(dy / 500, -0.25, 0.25) * (cosA >= 0 ? 1 : -1);
      const clear = terrain(p.x + cosA * 400) - p.y;
      if (clear < 300) desired = dirA - 0.5 * Math.sign(cosA || 1);
      const d = wrapAngle(desired - p.a);
      inp.pitch = clamp(-p.f * d * 3, -1, 1);
      inp.thr = p.thr < 0.75 ? 1 : 0;
      return inp;
    }

    // ---------- výběr cíle ----------
    ai.retarget -= dt;
    let tgt = g.planeById(ai.target);
    if (!tgt || tgt.st !== 'fly' || ai.retarget <= 0) {
      let bd = 1e9;
      tgt = null;
      for (const q of g.planes) {
        if (q.st !== 'fly' || q.side === p.side) continue;
        const d = Math.hypot(dx(p.x, q.x), q.y - p.y) * (PLANES[q.type].cls === 'bomber' ? 0.8 : 1);
        if (d < bd) { bd = d; tgt = q; }
      }
      ai.target = tgt ? tgt.id : 0;
      ai.retarget = 1.2 + Math.random();
    }
    // cíl schovaný za kouřovou clonou – bot ho ztratí z očí
    if (tgt && g.smokeBlocks(p.x, p.y, tgt.x, tgt.y)) { tgt = null; ai.lost = 0.8; }
    else if (ai.lost > 0) { ai.lost -= dt; if (ai.lost > 0) tgt = null; }

    const muzzle = (sp.muzzle || 650) + 50;
    const gunRange = (sp.muzzle || 650) * 0.75 + 150;
    let desired = p.a;
    let dist = 9999, bearing = p.a;
    if (tgt) {
      const rx = dx(p.x, tgt.x), ry = tgt.y - p.y;
      dist = Math.hypot(rx, ry);
      const tflight = dist / muzzle;
      const lead = 0.4 + skill * 0.7;
      const tx = rx + tgt.vx * tflight * lead - p.vx * tflight * 0.5 * lead;
      const ty = ry + tgt.vy * tflight * lead - p.vy * tflight * 0.5 * lead;
      bearing = Math.atan2(ty, tx);
      const wobble = Math.sin(g.t * (1.3 + ai.phase * 0.1) + ai.phase) * (1 - skill) * 0.28;
      desired = bearing + wobble;
      // těsně před soupeřem: uhnout, ať nedojde ke srážce
      const closing = -((tgt.vx - p.vx) * rx + (tgt.vy - p.vy) * ry) / Math.max(1, dist); // rychlost přibližování
      if (dist < (sp.jet ? 160 : 110) + Math.max(0, closing) * 0.6 && Math.abs(wrapAngle(bearing - p.a)) < 0.6) ai.avoid = 0.7;
      if (ai.avoid > 0) { ai.avoid -= dt; desired = p.a + (ai.phase > 5 ? 1 : -1) * 1.2; } // uhýbat ještě chvíli
      // pod palbou: kličkovat
      if (p.hitT > 0 && skill > 0.35) ai.jink = 0.6 + Math.random() * 0.5;
      if (ai.jink > 0) {
        ai.jink -= dt;
        desired += Math.sin(g.t * 6 + ai.phase) * (0.5 + skill * 0.6);
      }
      // slabý bot občas ztratí zájem
      if (skill < 0.3 && dist < 250 && Math.random() < dt * 0.5) ai.hold = 0.8;
    } else {
      desired = p.a + Math.sin(g.t) * 0.3;
    }
    // raketa na krku: ostrý úhyb kolmo k ní (zkušení boti)
    if (p.warn && p.warnD < 700 && skill > 0.3) desired = p.a + (ai.phase > 5 ? 1.4 : -1.4);
    if (ai.hold > 0) { ai.hold -= dt; desired = p.a + 0.9; }

    // ---------- vyhýbání zemi a stropu ----------
    const look = 0.7 + p.v / 500;
    const clear = terrain(p.x + cosA * p.v * 0.4) - (p.y + sinA * p.v * look * 0.5);
    const gnd = terrain(p.x) - p.y;
    let emergency = false;
    const margin = sp.jet ? 200 : 140;
    if ((clear < margin || gnd < margin - 30) && sinA > -0.1) {
      desired = cosA >= 0 ? -1.1 : -Math.PI + 1.1;
      emergency = true;
    }
    if (p.y < -2300 && !emergency) desired = cosA >= 0 ? 0.6 : Math.PI - 0.6;

    // ---------- řízení ----------
    const d = wrapAngle(desired - p.a);
    inp.pitch = clamp(-p.f * d * 3.2, -1, 1);
    if (Math.abs(d) < 0.03) inp.pitch = 0;

    // plyn
    if (p.v < sp.stall * 1.25 || emergency) inp.thr = 1;
    else if (tgt && dist < 260 && Math.abs(wrapAngle(bearing - p.a)) < 0.5 && tgt.v < p.v) inp.thr = -1;
    else inp.thr = p.thr < 0.85 ? 1 : 0;
    if (p.stalled) inp.pitch = clamp(-p.f * wrapAngle(Math.PI / 2 - p.a) * 3, -1, 1);

    // přídavné spalování: útěk před raketou, ztráta rychlosti, dohánění vzdáleného cíle
    if (sp.ab) {
      const want = p.warn || p.v < sp.stall * 1.4 || (tgt && dist > 1100 && skill > 0.4);
      inp.ab = want && (p.ab || p.fuel > 0.35);
    }

    // střelba
    const aimErr = Math.abs(wrapAngle(bearing - p.a));
    const cone = 0.06 + skill * 0.1;
    ai.fireDelay -= dt;
    if (tgt && dist < gunRange && dist > 40 && aimErr < cone && !emergency) {
      if (ai.fireDelay <= 0) inp.fire = true;
    } else {
      ai.fireDelay = Math.max(ai.fireDelay, 0.25 + (1 - skill) * 0.45);
    }

    // rakety
    if (sp.missiles) {
      ai.mDelay -= dt;
      if (p.missiles > 0 && p.lock && p.lockT >= DF.LOCK_TIME && ai.mDelay <= 0 && !emergency) {
        const q = g.planeById(p.lock);
        const dq = q ? Math.hypot(dx(p.x, q.x), q.y - p.y) : 0;
        if (q && dq > 350) {
          inp.missile = true;
          ai.mDelay = 3 + (1 - skill) * 6 + Math.random() * 2;
        }
      }
    }
    return inp;
  };
})();
