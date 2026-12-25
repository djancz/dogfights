/* Dogfights – dění na zemi: vozidla na silnici, naše město a sestřelení letci. Rozšiřuje DF.Game o cíle misí 13–15. */
(function () {
  const DF = window.DF, G = DF.Game.prototype;
  const { W, wrapX, dx, terrain } = DF;

  // gun: díl škody z kulometu (na tank platí hlavně pumy), shell: škoda za sekundu na letišti, ke kterému dojede
  const VEHICLES = {
    truck: { w: 42, h: 22, hp: [6, 7, 10], gun: 1, shell: 1.2 },
    tank: { w: 48, h: 21, hp: [13, 15, 20], gun: 0.35, shell: 2.4 },
  };
  const SPEED = { 1: 30, 2: 36, 3: 50 }; // rychlost kolony podle éry
  const AIRMAN = { alt: 210, w: 250, time: { 1: 0.9, 2: 0.7, 3: 0.5 } }; // vyzvednutí: jak nízko, jak široké místo a kolik sekund nad ním
  // hlídky k letcům: odkud (px, + = zprava) a za kolik sekund podle éry; jejich cesty se s jiným letcem nekříží
  const PATROL = { from: [1500, 1900, -2300], 1: [58, 84, 112], 2: [50, 72, 96], 3: [42, 60, 80] };
  const REACH = 40; // tak blízko k letci hlídka dojede
  const CITY = 5; // čtvrtí ve městě
  DF.CITY_RAID = { load: { easy: 2, normal: 3, hard: 5 }, passes: 2, hp: 0.7 }; // nálet na město: pum na jeden přelet podle obtížnosti, kolik přeletů, než se bombardér vrátí domů, a jeho výdrž
  const CITY_KEEP = 3; // kolik jich musí zůstat kvůli bonusu
  DF.VEHICLES = VEHICLES; DF.AIRMAN = AIRMAN; DF.CITY_KEEP = CITY_KEEP;

  // místa, kam nesmí řeka: trasa kolony, město a cesta hlídek k letcům
  const airmanX = (hx, k) => wrapX(hx + W * [0.21, 0.43, -0.27][k]);
  DF.groundAvoid = (lv, hx, era) => {
    const out = [];
    if (lv.column) out.push([hx + 1900, 2400]);
    if (lv.city) out.push([hx - 300, 640]);
    for (let k = 0; k < (lv.rescue || 0); k++) out.push([airmanX(hx, k) + PATROL.from[k] / 2, Math.abs(PATROL.from[k]) / 2 + 260]);
    return out;
  };

  // místa, kde nemají stát domy ani stromy krajiny
  DF.groundClear = (lv, hx) => (lv.city ? [[hx - 300, 640]] : []).concat(Array.from({ length: lv.rescue || 0 }, (q, k) => [airmanX(hx, k), 190]));

  G.isVehicle = (t) => !!VEHICLES[t.kind];
  // cíl, bez kterého mise neskončí: vlastní vozidla a hlídky pronásledující letce se nepočítají
  G.needed = function (t) { return t.side !== (this.slots[0] || {}).side && !(VEHICLES[t.kind] && (this.cfg.front || (this.levelDef && this.levelDef.rescue))); };

  G.addVehicle = function (kind, x, side, dir, to, speed) {
    const v = VEHICLES[kind], hp = v.hp[this.era - 1];
    const t = { id: this.nextId++, kind, x: wrapX(x), y: terrain(x), w: v.w, h: v.h, hp, maxhp: hp, side, dir, speed, to: wrapX(to), dead: false, cd: this.rand() * 1.5 };
    this.targets.push(t);
    return t;
  };

  G.setupGround = function (lv, hx, side, skill) {
    const era = this.era;
    // kolona jede k našemu letišti; druhé a předposlední vozidlo nese protiletadlové dělo
    if (lv.column) {
      const n = lv.column;
      for (let i = 0; i < n; i++) {
        const kind = i % 3 === 0 ? 'tank' : 'truck', t = this.addVehicle(kind, hx + 3600 + i * 105, side, -1, this.home.x + 210 + i * 58, SPEED[era]);
        if (i === 1 || i === n - 2) this.addTurret(t.x, side, skill, era === 3 ? 'aaa' : 'mg', { follow: t.id, ox: 6, oy: 0 });
      }
      this.goals.push({ k: 'column', st: 'open' });
    }
    // sestřelení letci: ke každému se blíží hlídka
    for (let k = 0; k < (lv.rescue || 0); k++) {
      const x = airmanX(hx, k), from = PATROL.from[k], s = Math.sign(from), time = AIRMAN.time[era];
      this.targets.push({ id: this.nextId++, kind: 'airman', x, y: terrain(x), w: AIRMAN.w, h: 60, hp: time, maxhp: time, side, dead: false });
      const t = this.addVehicle('truck', x + from, side, -s, x + s * REACH, (Math.abs(from) - REACH) / PATROL[era][k]);
      t.prey = this.targets[this.targets.length - 2].id;
    }
    if (lv.rescue) this.goals.push({ k: 'rescue', st: 'open' });
  };

  // naše město: řada čtvrtí, na které míří bombardéry, a dvě děla
  G.setupCity = function (x, side) {
    for (let k = 0; k < CITY; k++) {
      const bx = wrapX(x + (k - (CITY - 1) / 2) * 215);
      this.taken.push([bx, 90]);
      this.bases.push({ id: this.nextId++, x: bx, y: terrain(bx), w: 170, h: 74, hp: 120, maxhp: 120, side, kind: 'block', dead: false, home: true });
    }
    this.home = this.bases[Math.floor(CITY / 2)];
    for (const d of this.era === 3 ? [-640, 640] : [-760, -640, 640, 760]) this.addTurret(wrapX(x + d), side, 0.7, { 1: 'mg', 2: 'flak', 3: 'aaa' }[this.era]);
    this.goals.push({ k: 'city', st: 'open' });
  };
  G.blocks = function () { return this.bases.filter((b) => b.kind === 'block'); };

  // Stavba, na kterou letí nepřátelský bombardér. Ve městě pokaždé nejbližší stojící čtvrť.
  G.raidBase = function (p) {
    if (this.cfg.front) return this.frontRaid(p);
    const h = this.home;
    if (!h || h.side === p.side) return null;
    if (h.kind !== 'block') return h.dead ? null : h;
    let best = null;
    for (const b of this.blocks()) if (!b.dead && (!best || Math.abs(dx(p.x, b.x)) < Math.abs(dx(p.x, best.x)))) best = b;
    return best;
  };

  // bombardér, který nad městem odházel pumy, odlétá a za obzorem zmizí
  G.stepLeavers = function () {
    for (const p of this.planes) if (p.task === 'leave' && p.st === 'fly' && Math.abs(dx(p.x, this.home.x)) > 2700) p.st = 'gone';
  };

  // za kolik sekund bude nad městem nejbližší bombardér, který k němu právě letí; null = žádný (funguje i u hosta online hry)
  G.raidEta = function () {
    let eta = null;
    for (const p of this.planes) {
      if (p.st !== 'fly' || DF.PLANES[p.type].cls !== 'bomber' || p.side === this.home.side) continue;
      const d = dx(p.x, this.home.x);
      if (d * p.vx > 0) { const s = Math.ceil(Math.abs(d) / Math.max(60, Math.abs(p.vx))); if (eta == null || s < eta) eta = s; }
    }
    return eta;
  };

  G.stepVehicle = function (t, dt) {
    if (this.cfg.front) { if (!this.over) t.x = wrapX(t.x + t.dir * t.speed * dt); t.y = terrain(t.x); return; } // kam má jet, určuje front.js
    if (t.speed && dx(t.x, t.to) * t.dir > 0) t.x = wrapX(t.x + t.dir * t.speed * dt); else t.speed = 0;
    t.y = terrain(t.x);
    if (t.speed || this.over) return;
    if (t.prey != null) { // hlídka je u letce a dál už nic nedělá
      const a = this.targets.find((q) => q.id === t.prey);
      t.prey = 0;
      if (a && !a.dead) { a.dead = a.gone = true; this.event('captured', a.x, a.y, 1, { left: this.airmen().filter((q) => !q.dead).length, ok: this.goals.some((q) => q.k === 'rescue' && q.st === 'open') ? 1 : 0 }); this.setGoal('rescue', false, a.x, a.y); } // ok: první zajatý, toho ohlásí ztracený bonus
    } else if (this.home && !this.home.dead && this.home.side !== t.side) { // kolona ostřeluje letiště
      t.cd -= dt;
      if (t.cd > 0) return;
      t.cd = 1.2 + this.rand() * 0.8;
      const h = this.home, x = wrapX(h.x + (this.rand() - 0.5) * h.w);
      this.event('shot', t.x + t.dir * 20, t.y - 16, 0.8, { id: 0 }); this.event('boom', x, h.y - this.rand() * h.h * 0.7, 0.7);
      this.damageBase(h, VEHICLES[t.kind].shell * 1.6, 0);
    }
  };

  G.airmen = function () { return this.targets.filter((t) => t.kind === 'airman'); };
  G.rescued = function () { return this.airmen().filter((t) => t.dead && !t.gone).length; };
  // za jak dlouho dojede k letci hlídka; null = nikdo k němu nejede (funguje i u hosta online hry)
  G.patrolEta = function (a) {
    let eta = null;
    for (const t of this.targets) {
      if (t.dead || !VEHICLES[t.kind] || !t.speed) continue;
      const d = dx(t.x, a.x) * t.dir - REACH;
      // vzdálenější jede k jinému letci
      if (d > 0 && d < 2500 && (eta == null || d / t.speed < eta)) eta = d / t.speed;
    }
    return eta;
  };
  // letec se chytí provazového žebříku, když nad ním někdo proletí dost nízko
  G.stepAirman = function (t, dt) {
    for (const p of this.pilots()) {
      if (Math.abs(dx(p.x, t.x)) > t.w / 2 || t.y - p.y > AIRMAN.alt) continue;
      t.hp -= dt;
      if (t.hp > 0) return;
      t.hp = 0; t.dead = true;
      this.addScore(p.id, 300, true, t.x, t.y - 60);
      this.event('rescue', t.x, t.y, 1, { slot: p.slot, left: this.targetsLeft() });
      return;
    }
  };

  // vedlejší cíl: žádné vozidlo se nedostane na dostřel letiště
  G.stepColumnGoal = function (goal) {
    for (const t of this.targets) if (!t.dead && this.isVehicle(t) && this.needed(t)) {
      if (!t.speed) { this.setGoal('column', false, this.home.x, this.home.y - 40); return; }
      const s = Math.abs(dx(t.x, t.to)) / t.speed;
      if (goal.eta == null || s < goal.eta) goal.eta = s;
    }
  };
  // vedlejší cíl: město si má zachovat aspoň CITY_KEEP čtvrtí
  G.stepCityGoal = function (goal) {
    const up = this.blocks().filter((b) => !b.dead);
    if (up.length < CITY_KEEP) { const b = this.blocks().find((q) => q.dead); this.setGoal('city', false, b.x, b.y - 40); }
  };
  // „domov“ ve městě = prostřední stojící čtvrť: ukazuje na ni šipka a měří se k ní odpočet náletu; host online hry ji určí stejně
  G.cityHome = function () {
    const up = this.blocks().filter((b) => !b.dead);
    if (up.length && !up.includes(this.home)) this.home = up[Math.floor(up.length / 2)];
  };

  // Čím je mise prohraná, i když hráč ještě má letouny: 'home' | 'city' | 'rescue' | null
  G.lostCause = function () {
    const lv = this.levelDef;
    if (lv.column && this.home.dead) return 'home';
    if (lv.city && this.blocks().every((b) => b.dead)) return 'city';
    if (lv.rescue && !this.targetsLeft() && !this.rescued()) return 'rescue';
    return null;
  };
  DF.LOST_CAUSES = ['home', 'city', 'rescue'];
})();
