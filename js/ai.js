/* Dogfights – umělá inteligence botů
 *
 * Styl bota: 'aggr' (útočí zblízka a čelně), 'calm' (drží si odstup, brzy odpoutává),
 * 'energy' (nabírá výšku a útočí střemhlav). Kdo z botů smí zrovna útočit, určuje Game.assignAttackers,
 * kdo z útočící dvojice nalétává a kdo čeká nad ní, Game.pairUp.
 */
(function () {
  const DF = window.DF;
  const { PLANES, dx, wrapAngle, clamp, terrain } = DF;

  const STYLES = ['aggr', 'calm', 'energy'];
  const PERCH = [330, 260]; // kde čeká druhý z dvojice: tolik za cílem a tolik nad ním

  // je protivník q na dostřel za námi a míří na nás?
  function onMyTail(p, q) {
    const rx = dx(q.x, p.x), ry = p.y - q.y;
    return Math.hypot(rx, ry) < 480 && Math.abs(wrapAngle(Math.atan2(ry, rx) - q.a)) < 0.35 && Math.abs(wrapAngle(Math.atan2(-ry, -rx) - p.a)) > 1.6;
  }

  // Srazí se letoun p při současném letu do T sekund s nějakým nepřítelem? Vrací stranu, kam uhnout (+1 = po směru hodinek), nebo 0.
  function collisionSide(g, p, ai, T) {
    let first = T, side = 0;
    for (const q of g.planes) {
      if (q.st !== 'fly' || q.side === p.side) continue;
      const rx = dx(p.x, q.x), ry = q.y - p.y, vx = q.vx - p.vx, vy = q.vy - p.vy, vv = vx * vx + vy * vy;
      const t = -(rx * vx + ry * vy) / Math.max(1, vv); // čas největšího přiblížení
      if (t <= 0 || t >= first) continue;
      const mx = rx + vx * t, my = ry + vy * t;
      if (Math.hypot(mx, my) > (PLANES[p.type].r + PLANES[q.type].r) * 1.5) continue;
      const off = Math.cos(p.a) * my - Math.sin(p.a) * mx; // na které straně soupeř prolétne
      first = t; side = Math.abs(off) < 4 ? (ai.phase > 5 ? 1 : -1) : -Math.sign(off);
    }
    return side;
  }

  // esa a zkušení piloti používají stejné manévry jako hráč; vrací číslo manévru nebo 0
  function pickAce(g, p, ai, dt) {
    ai.aceT = (ai.aceT == null ? 2 + Math.random() * 3 : ai.aceT) - dt;
    const ace = p.role === 'ace';
    if (p.man || ai.aceT > 0 || !(ace || p.skill > 0.6)) return 0;
    const chased = g.planes.some((q) => q.st === 'fly' && q.side !== p.side && PLANES[q.type].cls !== 'bomber' && onMyTail(p, q));
    if (!chased && !p.warn) return 0;
    if (Math.random() > dt * (ace ? 3.2 : 1)) return 0; // reakční doba
    const cds = p.aceCd || [0, 0, 0, 0, 0];
    const room = terrain(p.x) - p.y, sp = PLANES[p.type];
    const opts = [];
    if (p.hitT > 0 || p.warn) opts.push(4);
    if (p.hp < p.maxhp * 0.6 || (g.era === 3 && p.warn)) opts.push(3);
    if (room > 260 && p.v > sp.vmin * 1.15 && p.y > DF.CEIL + 600) opts.push(1, 2);
    const ok = opts.filter((k) => cds[k] <= 0);
    if (!ok.length) return 0;
    ai.aceT = (p.trait === 'acro' ? 1.2 : ace ? 2.5 : 6) + Math.random() * 3;
    return ok[Math.floor(Math.random() * ok.length)];
  }

  // „duch“: při dvou třetinách a při třetině výdrže se jednou ztratí v nejbližším mraku a trochu se v něm opraví
  function hideInCloud(g, p, ai, dt) {
    if (ai.hide > 0) {
      ai.hide -= dt;
      if (g.inCloud(p)) p.hp = Math.min(p.maxhp * 0.8, p.hp + p.maxhp * 0.035 * dt);
      return;
    }
    if ((ai.hides || 0) >= 2 || p.hp > p.maxhp * (ai.hides ? 0.35 : 0.66)) return;
    let best = null, bd = 2600;
    for (const c of g.clouds) { const d = Math.hypot(dx(p.x, c.x), c.y - p.y); if (d < bd) { bd = d; best = c; } }
    if (best) { ai.hides = (ai.hides || 0) + 1; ai.hide = 5 + bd / p.v; ai.cloud = best; }
  }

  const SCOUT_CALM = 9; // s
  DF.botControl = function (g, p, dt) {
    const sp = PLANES[p.type];
    const inp = { pitch: 0, thr: 0, fire: false, flip: false, bomb: false, missile: false, flare: false, ab: false };
    const calm = p.task === 'scout' && g.t < SCOUT_CALM && p.hp >= p.maxhp; // průzkumník si nepřítele všimne až po chvíli, nebo když ho někdo zasáhne
    if (p.task === 'drone' || calm) { // cvičný cíl: neútočí, letí v mírných vlnách ve střední výšce
      const right = Math.cos(p.a) >= 0, want = (right ? 0 : Math.PI) + (clamp((-800 - p.y) / 600, -0.3, 0.3) + Math.sin(g.t * 0.5) * 0.2) * (right ? 1 : -1);
      inp.pitch = clamp(-p.f * wrapAngle(want - p.a) * 3, -1, 1);
      inp.thr = clamp(((calm ? 0.45 : 0.3) - p.thr) * 8, -1, 1);
      return inp;
    }
    if (!p.ai) p.ai = { target: 0, retarget: 0, phase: Math.random() * 10, jink: 0, fireDelay: 0.3 + Math.random() * 0.5, hold: 0, mDelay: 2 + Math.random() * 3, flareCd: 0,
      style: p.trait === 'duel' || p.trait === 'tank' ? 'aggr' : p.role === 'ace' ? 'energy' : STYLES[p.id % 3], engaged: p.slot >= 0, provoked: 0, flee: 0, seen: null };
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
      let dirA = cosA >= 0 ? 0 : Math.PI;
      // nálet: letět k základně protivníka, shodit sérii pum, přeletět a vrátit se na další průlet
      let base = g.raidBase(p);
      if (p.escort) for (const b of g.bases) if (!b.dead && b.side !== p.side && (!base || Math.abs(dx(p.x, b.x)) < Math.abs(dx(p.x, base.x)))) base = b;
      if (base) {
        const d = dx(p.x, base.x);
        const city = base.raid || (base.kind === 'block' && DF.CITY_RAID), load = city ? city.load[g.cfg.diff] || city.load.normal || city.load : 5;
        if (ai.leg == null) { ai.leg = Math.sign(d) || 1; ai.runs = 1; p.load = load; }
        if (d * ai.leg < -1300) {
          if (city && ai.runs >= city.passes) p.task = 'leave'; else { ai.leg = -ai.leg; ai.runs++; p.load = load; }
        }
        dirA = ai.leg > 0 ? 0 : Math.PI;
        const h = Math.max(0, base.y - base.h - p.y - 14);
        const fall = (Math.sqrt(900 + 760 * h) - 30) / 380; // doba pádu pumy z výšky h
        if (cosA * ai.leg > 0.9 && Math.abs(dx(p.x + p.vx * 0.9 * fall, base.x)) < 95) inp.bomb = true;
      }
      // kladný úhel = nos dolů jen při letu doprava; při letu doleva je smysl opačný
      let desired = dirA + clamp(dy / 500, -0.25, 0.25) * (dirA === 0 ? 1 : -1);
      const clear = terrain(p.x + cosA * 400) - p.y;
      if (clear < 300) desired = dirA - 0.5 * (dirA === 0 ? 1 : -1);
      let d = wrapAngle(desired - p.a);
      if (Math.abs(d) > 1.2) { // otočka na další průlet: vždy nahoru, od země
        inp.wide = true;
        if (Math.abs(d) > 2.2) d = (cosA >= 0 ? -1 : 1) * Math.abs(d);
      }
      inp.pitch = clamp(-p.f * d * 3, -1, 1);
      inp.thr = p.thr < 0.75 ? 1 : 0;
      return inp;
    }

    // ---------- výběr cíle ----------
    ai.retarget -= dt;
    if (ai.provoked > 0) ai.provoked -= dt;
    const lead0 = p.wing ? g.humanPlane(p.lead || 0) : null; // wingman se drží svého hráče
    const leader = lead0 && lead0.st === 'fly' ? lead0 : null;
    let tgt = g.planeById(ai.target);
    if (!tgt || tgt.st !== 'fly' || ai.retarget <= 0) {
      let bd = 1e9;
      tgt = null;
      for (const q of g.planes) {
        if (q.st !== 'fly' || q.side === p.side) continue;
        let d = Math.hypot(dx(p.x, q.x), q.y - p.y) * (q.escort ? 0.4 : PLANES[q.type].cls === 'bomber' ? 0.8 : 1); // doprovázený bombardér je pro nepřítele přednější
        if (leader) { // přednost má ten, kdo jde po hráči; daleko od něj wingman neodlétá
          const dl = Math.hypot(dx(leader.x, q.x), q.y - leader.y);
          if (dl > 1700) continue;
          d = d * 0.5 + dl * 0.5;
          if (q.ai && q.ai.engaged && q.ai.target === leader.id) d *= 0.5;
        }
        if (g.sightBlocked(p.x, p.y, q.x, q.y)) d = d * 1.6 + 200; // přednost má soupeř, kterého vidí
        if (d < bd) { bd = d; tgt = q; }
      }
      if (p.slot < 0 && ai.target !== (tgt ? tgt.id : 0)) ai.engaged = false; // nový cíl: počkat na přidělení útoku
      ai.target = tgt ? tgt.id : 0;
      ai.retarget = 1.2 + Math.random();
    }
    // cíl za kouřem nebo v mraku: bot letí tam, kde ho viděl naposledy, a nestřílí; po chvíli dostane hlášení o nové poloze
    let blind = false;
    if (tgt) {
      if (g.sightBlocked(p.x, p.y, tgt.x, tgt.y)) {
        blind = true;
        if (!ai.seen || ai.seen.id !== tgt.id || g.t - ai.seen.t > 3.5) ai.seen = { id: tgt.id, x: tgt.x + (Math.random() - 0.5) * 500, y: tgt.y + (Math.random() - 0.5) * 260, t: g.t };
        tgt = { x: ai.seen.x, y: ai.seen.y, vx: 0, vy: 0, v: 0 };
      } else ai.seen = { id: tgt.id, x: tgt.x, y: tgt.y, t: g.t };
    }

    // ---------- ústup: těžce poškozený bot se jednou odpoutá ----------
    if (p.trait === 'ghost') hideInCloud(g, p, ai, dt);
    else if (p.hp < p.maxhp * 0.35 && !ai.fled && !p.task) { ai.fled = true; ai.flee = 6 + Math.random() * 3; }
    if (ai.flee > 0) ai.flee -= dt;
    inp.ace = pickAce(g, p, ai, dt);

    const muzzle = (sp.muzzle || 650) + 50;
    const gunRange = (sp.muzzle || 650) * 0.75 + 150;
    let desired = p.a;
    let dist = 9999, bearing = p.a, cover = false, wait = 0; // cover: druhý z dvojice, wait: jak daleko má na své místo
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
      const engaged = ai.engaged || ai.provoked > 0;
      cover = !!ai.pair && !ai.pair.lead && !(ai.provoked > 0);
      if (!engaged && !(ai.flee > 0)) {
        // čeká, až na něj přijde řada: krouží opodál ve výšce a neútočí
        const away = Math.atan2(-ry, -rx), turnDir = p.id % 2 ? 1 : -1;
        const ring = clamp((dist - 1000) / 400, -1, 1); // >0 daleko, <0 blízko
        desired = away + turnDir * (Math.PI / 2 + ring * 1.1);
        if (p.y > -650) desired = cosA >= 0 ? -0.5 : -Math.PI + 0.5;
      } else if (cover && !(ai.flee > 0)) {
        // druhý z dvojice: drží se nad cílem a za ním, aby mohl nastoupit, jakmile první prolétne
        const dir = Math.sign(tgt.vx) || 1, px = rx - dir * PERCH[0], py = clamp(tgt.y - PERCH[1], -2250, terrain(p.x) - 260) - p.y;
        wait = Math.hypot(px, py);
        desired = wait > 140 ? Math.atan2(py + tgt.vy * 0.4, px + tgt.vx * 0.4) : dir > 0 ? 0 : Math.PI;
      } else if (ai.style === 'energy' && dist > 520 && p.y > tgt.y - 220 && tgt.y > -1900) {
        desired = Math.atan2(ry - 420, rx); // nejdřív nabrat výšku, pak střemhlav
      }
      // pod palbou: kličkovat
      if (p.hitT > 0 && skill > 0.35) ai.jink = 0.6 + Math.random() * 0.5;
      if (ai.jink > 0) {
        ai.jink -= dt;
        desired += Math.sin(g.t * 6 + ai.phase) * (0.5 + skill * 0.6);
      }
      // opatrný bot se po sérii zblízka odpoutá a najíždí znovu
      if (ai.style === 'calm' && dist < 230 && p.role !== 'ace' && Math.random() < dt * 0.8) ai.hold = 0.7;
      // slabý bot občas ztratí zájem
      if (skill < 0.3 && dist < 250 && Math.random() < dt * 0.5) ai.hold = 0.8;
      if (ai.flee > 0) { // pryč od nepřítele, ne pod 500 a ne ke stropu
        const side = rx > 0 ? -1 : 1, climb = p.y > -500 ? 0.35 : p.y < -1600 ? -0.2 : 0.08;
        desired = side > 0 ? -climb : Math.PI + climb;
        if (dist > 2200) ai.flee = 0;
      }
    } else if (leader) {
      // formace: kousek za hráčem a nad ním
      const fx = leader.x - Math.cos(leader.a) * 150, fy = clamp(leader.y - 60, -2300, terrain(p.x) - 200);
      const rx = dx(p.x, fx), ry = fy - p.y, d = Math.hypot(rx, ry);
      desired = d > 130 ? Math.atan2(ry, rx) : leader.a;
      ai.form = d;
    } else {
      desired = p.a + Math.sin(g.t) * 0.3;
    }
    // „duch“ je na cestě do mraku nebo v něm krouží
    if (ai.hide > 0) { const c = ai.cloud, rx = dx(p.x, c.x), ry = c.y - p.y, near = Math.hypot(rx / c.rx, ry / c.ry) < 0.75; desired = Math.atan2(ry, rx) + (near ? 1.3 : 0); }
    // průzkumník prchá: pryč od hráče, mírně snížený plyn, aby ho každý typ letounu dohnal
    if (p.task === 'escape') desired = (p.escDir > 0 ? 0 : Math.PI) + clamp((-900 - p.y) / 700, -0.3, 0.3) * (p.escDir > 0 ? 1 : -1);
    // raketa na krku: ostrý úhyb kolmo k ní (zkušení boti)
    if (p.warn && p.warnD < 700 && skill > 0.3) desired = p.a + (ai.phase > 5 ? 1.4 : -1.4);
    if (ai.hold > 0) { ai.hold -= dt; desired = p.a + 0.9; }

    // hrozí srážka: uhnout na tu stranu, kde soupeř nebude
    const side = collisionSide(g, p, ai, ai.style === 'aggr' ? 0.62 : ai.style === 'calm' ? 0.9 : 0.75);
    if (side) { ai.avoid = 0.3; ai.avoidDir = side; }
    if (ai.avoid > 0) { ai.avoid -= dt; desired = p.a + ai.avoidDir * 1.3; }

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
    if (p.task === 'escape') inp.thr = clamp((0.5 - p.thr) * 8, -1, 1);
    if (!tgt && leader && ai.form < 400 && !emergency) inp.thr = clamp(((leader.v + (ai.form - 130) * 0.5 - sp.vmin) / (sp.vmax - sp.vmin) - p.thr) * 6, -1, 1);
    if (cover && wait < 420 && !emergency) inp.thr = clamp(((tgt.v + (wait - 120) * 0.4 - sp.vmin) / (sp.vmax - sp.vmin) - p.thr) * 6, -1, 1);
    if (p.stalled) inp.pitch = clamp(-p.f * wrapAngle(Math.PI / 2 - p.a) * 3, -1, 1);

    // přídavné spalování: útěk před raketou, ztráta rychlosti, dohánění vzdáleného cíle
    if (sp.ab) {
      const want = p.warn || ai.flee > 0 || p.v < sp.stall * 1.4 || (tgt && dist > 1100 && skill > 0.4);
      inp.ab = want && (p.ab || p.fuel > 0.35);
    }

    // střelba
    const aimErr = Math.abs(wrapAngle(bearing - p.a));
    const cone = (0.06 + skill * 0.1) * (p.trait === 'duel' ? 1.2 : ai.style === 'aggr' ? 1.15 : 1);
    const mayFire = tgt && !blind && !(ai.flee > 0) && !(ai.hide > 0) && p.task !== 'escape' && ai.engaged && !cover;
    ai.fireDelay -= dt;
    if (mayFire && dist < gunRange && dist > 40 && aimErr < cone && !emergency) {
      if (ai.fireDelay <= 0) inp.fire = true;
    } else {
      ai.fireDelay = Math.max(ai.fireDelay, 0.25 + (1 - skill) * 0.45);
    }

    // rakety
    if (sp.missiles) {
      ai.mDelay -= dt;
      if (mayFire && p.missiles > 0 && p.lock === ai.target && p.lockT >= DF.LOCK_TIME && ai.mDelay <= 0 && !emergency) {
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
