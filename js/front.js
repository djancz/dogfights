/* Dogfights – Bitva o frontu: dvě letky a pozemní vojsko se přetahují o frontovou linii. Rozšiřuje DF.Game (cfg.front).
 *
 * Mezi naším a nepřátelským velitelstvím leží fronta (line.x). Obě strany k ní posílají vozidla; kdo je na místě silnější
 * (tank platí za dva náklaďáky), ten frontu posouvá. Hráč pomáhá pumami i střelbou, ničí nepřátelský sklad (bez něj nejezdí posily) a chrání vlastní.
 * Vyhrává, kdo dotlačí frontu k velitelství druhého, po vypršení času ten, kdo drží větší část území.
 */
(function () {
  const DF = window.DF, G = DF.Game.prototype;
  const { wrapX, dx, terrain, clamp, PLANES } = DF;

  const F = (DF.FRONT = {
    waves: [], aa: 0, spare: 6, front: true,
    hq: [2700, 9000], // velitelství: naše vlevo, nepřátelské vpravo; za nimi je moře
    time: 300, // s: jak dlouho bitva nejvýš trvá
    push: 46, // px/s: rychlost fronty, když na ní stojí jen jedna strana
    supply: 26, // s: po kolika sekundách vyjede další četa
    rebuild: 45, // s: jak dlouho po zničení skladu nejezdí posily
  });
  const SPEED = 82; // vozidla na cestě k frontě
  const GAP = 46, NEAR = 78, ROWS = 5; // rozestupy u fronty, vzdálenost prvního od ní a kolik vozidel naráz bojuje
  const MAX = 9; // vozidel jedné strany
  const HQ = 0.96; // s takovým podílem území padne nepřátelské velitelství
  const WEIGHT = { truck: 1, tank: 2 }, HIT = { truck: 0.9, tank: 2.2 };
  const RAID = { load: 5, passes: 2 }; // nálet na frontu: pum na přelet a kolik přeletů
  const FOES = { easy: 2, normal: 3, hard: 4 }, SUPPLY = { easy: 1, normal: 1, hard: 0.8 }; // stíhaček ve vzduchu a násobek prodlevy nepřátelských posil
  const EDGE = { 1: 1.2, 2: 1.4, 3: 1.65 }; // o kolik lépe střílí nepřátelské vojsko: bez hráčovy pomoci naši prohrávají; v pozdějších érách toho hráč svede víc
  const AIM = { easy: 0.88, normal: 1, hard: 1 }; // totéž podle obtížnosti

  DF.frontTerrain = (seed, land) => DF.setTerrain(1 + seed % 997, [[(F.hq[0] + F.hq[1]) / 2, 3700]], { x: 0, w: 4300 }, land);

  G.setupFront = function (side) {
    const mid = (F.hq[0] + F.hq[1]) / 2;
    this.line = { x: mid, supply: [6, 6], raid: [70, 46], fly: [], wait: 0, seen: 0.5 };
    this.goals.push({ k: 'line', st: 'open' });
    [side, 1 - side].forEach((s, i) => {
      const dir = i ? -1 : 1, hq = F.hq[i];
      this.taken.push([hq, 90]);
      const b = { id: this.nextId++, x: hq, y: terrain(hq), w: 130, h: 46, hp: 220, maxhp: 220, side: s, kind: 'hangar', dead: false, home: true, fixed: true };
      this.bases.push(b); if (!i) this.home = b;
      const depot = this.addBase(hq + dir * 700, s, 'depot', 70);
      depot.home = !i; depot.supply = true;
      const kind = { 1: 'mg', 2: 'flak', 3: 'aaa' }[this.era];
      for (const d of [180, 860]) this.addTurret(wrapX(hq + dir * d), s, i ? 0.5 * this.diff.skill : 0.5, kind);
      for (const d of [NEAR, NEAR + GAP, 700]) this.troop(i, mid - dir * d, d > NEAR ? 'truck' : 'tank');
    });
    for (let k = 0; k < this.frontMates(); k++) this.frontAlly(F.hq[0] - 260 - k * 170, k === 0 && !this.coop);
    for (let k = 0; k < this.frontFoes(); k++) this.frontFoe(F.hq[1] - 500 - k * 260);
  };
  G.frontFoes = function () { return (FOES[this.cfg.diff] || 3) + this.cfg.players.length - 1; };
  G.frontMates = function () { return Math.max(0, 3 - this.cfg.players.length); }; // místo botů letí spoluhráči
  // i: 0 = naši, 1 = nepřítel
  G.troop = function (i, x, kind) {
    const side = i ? 1 - this.slots[0].side : this.slots[0].side, dir = i ? -1 : 1;
    return this.addVehicle(kind, x, side, dir, x, SPEED);
  };
  G.frontAlly = function (x, wing) {
    const side = this.slots[0].side, type = DF.rosterType(this.era, side, 'std', this.rand);
    const p = this.spawn(type, side, wrapX(x), -640 - this.rand() * 200, 0, { skill: 0.55, role: 'wing', inv: 2 });
    this.allies.add(p.id); p.maxhp = p.hp = PLANES[type].hp * 1.3; if (wing) p.wing = true;
    return p;
  };
  G.frontFoe = function (x) {
    const side = 1 - this.slots[0].side, r = this.rand(), role = this.t > 90 && r < 0.12 ? 'ace' : r < 0.55 ? 'light' : 'std';
    const skill = clamp((0.42 + Math.min(0.22, this.t / 1400) + (role === 'ace' ? 0.14 : 0)) * this.diff.skill, 0.05, 0.95), type = DF.rosterType(this.era, side, role, this.rand);
    const p = this.spawn(type, side, wrapX(x), -600 - this.rand() * 500, Math.PI, { skill, role, inv: 1.5 });
    p.maxhp = p.hp = PLANES[type].hp * (role === 'ace' ? 1.15 : 0.75 + 0.5 * skill) * this.diff.hp;
    if (role === 'ace') this.makeAce(p);
    return p;
  };

  G.stepFront = function (dt) {
    const L = this.line, ours = this.slots[0].side;
    // posily po zemi; bez skladu nejezdí a sklad se po čase obnoví
    [0, 1].forEach((i) => {
      const depot = this.bases.find((b) => b.supply && (b.side === ours) === !i), dir = i ? -1 : 1;
      if (depot.dead) {
        if (!depot.cut) { depot.cut = true; depot.hitT = F.rebuild; } // hitT tu odpočítává opravu, zná ho i host online hry
        if (depot.hitT > 0) return;
        depot.cut = depot.dead = false; depot.hp = depot.maxhp; L.supply[i] = 4;
        this.event('depot', depot.x, depot.y - 40, 1, { ok: i ? 0 : 1, up: 1 });
      }
      L.supply[i] -= dt;
      if (L.supply[i] > 0) return;
      L.supply[i] = F.supply * (i ? SUPPLY[this.cfg.diff] || 1 : 1);
      const n = this.troops(i).length;
      ['tank', 'truck', 'truck'].slice(0, Math.max(0, MAX - n)).forEach((kind, k) => {
        const t = this.troop(i, F.hq[i] + dir * (260 - k * 62), kind);
        if (k === 1 && this.turrets.filter((u) => u.follow && u.side === t.side).length < 1) this.addTurret(t.x, t.side, i ? 0.45 * this.diff.skill : 0.45, this.era === 3 ? 'aaa' : 'mg', { follow: t.id, ox: 6, oy: 0 });
      });
    });
    const power = [0, 1].map((i) => this.moveTroops(i, dt));
    if (power[0] + power[1] > 0) L.x = wrapX(L.x + F.push * (power[0] - power[1]) / (power[0] + power[1] + 2) * dt);
    this.stepFrontAir(dt);
    const share = this.frontShare();
    if (Math.abs(share - L.seen) > 0.1) { this.event('line', L.x, terrain(L.x) - 60, 1, { ok: share > L.seen ? 1 : 0, p: Math.round(share * 100) }); L.seen = share; }
    if (this.slots.every((q) => q.waiting && q.lives <= 0)) return; // poslední letoun je pryč: bitva je prohraná, i kdyby zrovna vypršel čas
    if (share >= HQ || share <= 1 - HQ || this.t >= F.time) this.endFront(share);
  };
  // jakou část území držíme (0–1)
  G.frontShare = function () { return clamp((this.line.x - F.hq[0] - 260) / (F.hq[1] - F.hq[0] - 520), 0, 1); };
  G.endFront = function (share) {
    const win = share > 0.5;
    if (win) for (const sl of this.slots) sl.score += Math.round(2000 * share / this.slots.length);
    const p = Math.round(share * 100);
    // procenta nesmí odporovat výsledku: 50 % není výhra ani prohra a 96 % (4 %) znamená dobyté velitelství
    this.over = { win, front: win ? clamp(p, 51, share >= HQ ? 100 : 95) : clamp(p, share <= 1 - HQ ? 1 : 5, 49) }; this.overT = 0;
  };

  G.troops = function (i) { const ours = this.slots[0].side; return this.targets.filter((t) => !t.dead && this.isVehicle(t) && (t.side === ours) === !i); };
  // seřadí vozidla jedné strany u fronty, posune je a nechá střílet; vrací sílu, kterou na frontu tlačí
  G.moveTroops = function (i, dt) {
    const L = this.line, dir = i ? -1 : 1, foes = this.troops(1 - i), list = this.troops(i).sort((a, b) => dx(a.x, L.x) * dir - dx(b.x, L.x) * dir);
    let power = 0;
    list.forEach((t, row) => {
      const gap = dx(t.x, L.x) * dir - NEAR - row * GAP; // kolik mu chybí na jeho místo, záporné = fronta ustoupila za něj
      t.speed = Math.abs(gap) < 3 ? 0 : clamp(gap * 2, -SPEED, SPEED);
      t.to = t.x;
      if (row >= ROWS || gap > 60) return;
      power += WEIGHT[t.kind];
      t.cd -= dt;
      if (t.cd > 0 || !foes.length) return;
      t.cd = 1.6 + this.rand() * 1.8;
      const near = foes.filter((q) => Math.abs(dx(q.x, L.x)) < NEAR + GAP * ROWS), q = near[Math.floor(this.rand() * near.length)];
      if (!q) return;
      this.event('shot', t.x + dir * 22, t.y - 15, 0.6, { id: 0 });
      this.event('dust', q.x - dir * (6 + this.rand() * 26), q.y, 1);
      this.damageTarget(q, HIT[t.kind] * (i ? EDGE[this.era] * (AIM[this.cfg.diff] || 1) : 1), 0);
    });
    return power;
  };
  // zničená vozidla nezůstávají navždy
  G.cleanFront = function () { this.targets = this.targets.filter((t) => { if (!t.dead) return true; t.wreck = (t.wreck || 0) + 1 / 60; return t.wreck < 14; }); };

  G.stepFrontAir = function (dt) {
    const L = this.line, ours = this.slots[0].side, live = (test) => this.planes.filter((p) => p.st === 'fly' && test(p)).length;
    // náhrada za sestřelené: po chvíli přiletí další od svého velitelství
    L.wait -= dt;
    if (L.wait <= 0) {
      L.wait = 1;
      const foes = live((p) => p.side !== ours && p.role !== 'bomber'), allies = live((p) => p.side === ours && p.slot < 0 && p.role !== 'bomber');
      if (foes < this.frontFoes() && (L.foeT = (L.foeT || 0) + 1) > 9) { L.foeT = 0; this.frontFoe(F.hq[1] - 100); }
      if (allies < this.frontMates() && (L.allyT = (L.allyT || 0) + 1) > 13) { L.allyT = 0; this.frontAlly(F.hq[0] - 200, !this.coop && !this.planes.some((p) => p.wing && p.st === 'fly')); }
    }
    [0, 1].forEach((i) => { // nálety bombardérů, střídavě naše a jejich
      L.raid[i] -= dt;
      if (L.raid[i] > 0) return;
      L.raid[i] = 78;
      const side = i ? 1 - ours : ours, type = DF.rosterType(this.era, side, 'bomber');
      const p = this.spawn(type, side, F.hq[i] - (i ? -1 : 1) * 900, -900, i ? Math.PI : 0, { skill: 0.5, role: 'bomber', inv: 1 });
      p.maxhp = p.hp = PLANES[type].hp * (i ? this.diff.hp * 0.85 : 1);
      if (!i) this.allies.add(p.id);
      this.event('raid', p.x, p.y, 1, { ok: i ? 0 : 1 });
    });
    for (const p of this.planes) if (p.task === 'leave' && p.st === 'fly' && Math.abs(dx(p.x, L.x)) > 2600) p.st = 'gone';
    this.cleanFront();
  };
  // na co letí bombardér: nepřátelské vozy u fronty
  G.frontRaid = function (p) {
    const L = this.line, dir = p.side === this.slots[0].side ? 1 : -1, x = wrapX(L.x + dir * (NEAR + GAP));
    return { x, y: terrain(x), h: 16, raid: RAID };
  };
  // host online hry zná jen podíl území: polohu linie z něj dopočítá
  G.syncFront = function () {
    const q = this.goals.find((o) => o.k === 'line');
    if (!this.line) this.line = { x: (F.hq[0] + F.hq[1]) / 2 };
    if (q && q.eta != null) this.line.x = wrapX(F.hq[0] + 260 + q.eta / 100 * (F.hq[1] - F.hq[0] - 520));
  };
})();
