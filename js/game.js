/* Dogfights – herní simulace (bez vykreslování) */
(function () {
  const DF = window.DF;
  const { W, G, CEIL, PLANES, wrapX, dx, wrapAngle, clamp, terrain } = DF;
  const EMPTY = { pitch: 0, thr: 0, fire: false, flip: false, bomb: false, missile: false, flare: false, ab: false };
  const MAX_AMMO = 120;

  // rakety
  const LOCK_CONE = 0.35, LOCK_RANGE = 1900, LOCK_TIME = 0.8;
  const MISSILE_SPEED = 1150, MISSILE_TURN = 3.2, MISSILE_LIFE = 6, MISSILE_DMG = 19, MISSILE_RADIUS = 80;
  const SEEKER_GIMBAL = 1.25; // rad – větší úhel mimo osu = ztráta cíle
  const FLARE_CHANCE = 0.4;
  const SAM_RANGE = 2300;
  const ALONE = 1.6; // násobek škod na základnách, když náš bombardér padl
  const BOMB_REGEN = 14, MISSILE_REGEN = 12, FLARE_REGEN = 7;
  const ACE_CD = [0, 7, 9, 16, 7]; // cooldown manévrů es 1–4 (s)
  const LIFE_EVERY = 5000; // život navíc každých n bodů
  // lodě podle éry: rozměry, rychlost a děla [druh, poloha vůči středu]
  const SHIPS = {
    1: { w: 250, h: 50, speed: 14, guns: [['mg', 74, -30], ['mg', -78, -28]] },
    2: { w: 290, h: 54, speed: 22, guns: [['flak', 88, -34], ['mg', -92, -30]] },
    3: { w: 280, h: 58, speed: 26, guns: [['aaa', 92, -32], ['aaa', -60, -34]] },
  };
  // Obří letoun podle éry: rozměry, rychlost, síla pum proti letišti, výdrž trupu a motoru, poloha motorů a děl vůči středu (nos vpravo).
  // Motor je „dělo“, které nestřílí: jde zasáhnout zvlášť a online ho přenáší stejný záznam.
  const GIANTS = {
    1: { w: 430, h: 66, speed: 44, blast: 1.5, hp: 48, engine: 11, engines: [[104, -22], [52, -22], [0, -22], [-52, -22]], guns: [['mg', 186, -12], ['mg', -104, -26], ['mg', -206, -12]] },
    2: { w: 440, h: 70, speed: 54, blast: 1.5, hp: 58, engine: 13, engines: [[84, 16], [44, 44], [64, -34], [24, -58]], guns: [['mg', 190, -6], ['flak', -58, -28], ['mg', -76, 34], ['mg', -206, -8]] },
    3: { w: 450, h: 70, speed: 78, blast: 1.8, hp: 70, engine: 15, engines: [[84, 18], [40, 46], [64, -34], [20, -58]], guns: [['aaa', 150, 28], ['sam', -70, -28], ['aaa', -196, -8]] },
  };
  const PHOTO_ALT = 260, PHOTO_TIME = { 1: 1, 2: 0.8, 3: 0.6 }; // snímek: do jaké výšky nad místem a kolik sekund nad místem
  DF.PHOTO_ALT = PHOTO_ALT;
  DF.GIANTS = GIANTS;
  // body za zničení
  const GOAL_BONUS = 1000; // bonus za splněný vedlejší cíl (viz goals)
  const CLOUD_IN = 0.76, CLOUD_NEAR = 170; // mrak kryje v tomhle podílu čtverce poloměru; blíž než CLOUD_NEAR je vidět i v něm
  const CREDIT_T = 20; // s: tak dlouho po zásahu se náraz do země připíše tomu, kdo trefil
  const AIR_TARGETS = ['airship', 'giant']; // cíle mise, které se počítají mezi sestřely
  const COMBO_TIME = 6, COMBO = 100; // sestřely do 6 s po sobě: bonus 100, 200, … bodů
  const PTS = { light: 100, std: 150, ace: 400, bomber: 250, turret: 50, base: 400, balloon: 150, airship: 600, train: 350, ship: 500, photo: 200, engine: 150, giant: 1000, truck: 100, tank: 200 };
  DF.ACE_CD = ACE_CD;
  DF.GOAL_BONUS = GOAL_BONUS;
  DF.MAX_PLAYERS = 4; // online
  const ASSIST_T = 8, ASSIST_PART = 0.2; // asistence: aspoň pětina trupu v posledních osmi vteřinách
  // Spolupráce: letouny navíc do společné zásoby a za každého spoluhráče stíhačka navíc. Na dva hráče letí v misi jen s první vlnou,
  // na tři a čtyři s každou; nad městem taky jen s první, další tam přilétají podle hodin a hromadily by se. lv = definice mise.
  // Změřeno autopilotem na těžkou: dva, tři i čtyři hráči vyhrávají zhruba stejně často.
  DF.coopLives = (players) => (players > 1 ? 2 * players : 0);
  DF.coopMore = (lv, wave, players) => (lv.scout || (wave && (players < 3 || lv.city)) ? 0 : players - 1);

  DF.LOCK_TIME = LOCK_TIME;

  // druhy základen podle éry
  const BASE_KINDS = { 1: ['hangar', 'depot', 'hq'], 2: ['hangar', 'depot', 'bunker'], 3: ['hangar', 'depot', 'radar'] };
  const GUN_KIND = { 1: 'mg', 2: 'flak', 3: 'aaa' };
  // bedny na padáku; oprava padá častěji
  const PICKUP_KINDS = { 1: ['repair', 'repair', 'ammo', 'power', 'armor'], 2: ['repair', 'repair', 'ammo', 'power', 'armor'], 3: ['repair', 'repair', 'ammo', 'missile', 'power', 'armor'] };
  const GUARD_RANGE = 1400; // jak blízko k hlídanému vlaku se smí, než zasáhne stráž
  const SHOT_LIFE = 0.75; // s: jak dlouho letí střela stíhačky
  const AB_AGAIN = 0.15; // kolik paliva musí po vyčerpání přibýt, než přídavné spalování znovu naskočí
  const POWER_T = 12, ARMOR_T = 10; // s: zápalná munice (dvojnásobné zásahy) a pancíř (jen 30 % poškození)
  DF.BOOSTS = { power: POWER_T, armor: ARMOR_T };

  // Srážka: křehký dvouplošník ztratí nejvýš stejný díl výdrže jako odolnější letoun
  const ramDamage = (p, max) => Math.min(max, PLANES[p.type].hp * 0.42);

  // Kam zamířit příď, aby střela z kulometu potkala cíl. Letoun letí za přídí, takže střele přidá svou rychlost. null = mimo dostřel.
  DF.leadPoint = (p, q) => {
    const sp = PLANES[p.type], speed = (sp.muzzle || 650) + p.v, rx = dx(p.x, q.x), ry = q.y - p.y;
    let time = 0;
    for (let i = 0; i < 8; i++) time = Math.max(0, Math.hypot(rx + q.vx * time, ry + q.vy * time) - sp.len * 0.45) / speed;
    return time > SHOT_LIFE ? null : { x: wrapX(q.x + q.vx * time), y: q.y + q.vy * time };
  };

  // vagóny vlaku, lokomotiva první: každý stojí na svém kousku terénu (stejně je kreslí render.js)
  const TRAIN_CARS = 4;
  DF.trainCars = (t) => {
    const cw = t.w / TRAIN_CARS, dir = t.dir > 0 ? 1 : -1;
    return Array.from({ length: TRAIN_CARS }, (q, i) => {
      const x = wrapX(t.x + dir * (t.w / 2 - cw / 2 - i * cw));
      return { x, y: terrain(x), a: Math.atan2(terrain(x + 10) - terrain(x - 10), 20), w: cw };
    });
  };

  // průběžná (swept) kolize: pohybuje-li se bod vůči středu kruhu o (mx, my) za krok a skončil v relativní
  // poloze (ex, ey), protnul během kroku kruh o poloměru r? Rychlá střela tak nepřeskočí cíl mezi dvěma kroky.
  function sweptHit(ex, ey, mx, my, r) {
    const r2 = r * r;
    if (ex * ex + ey * ey < r2) return true;
    const sx = ex - mx, sy = ey - my; // relativní poloha na začátku kroku
    const mm = mx * mx + my * my;
    if (mm < 1e-6) return false;
    const t = clamp(-(sx * mx + sy * my) / mm, 0, 1);
    const cx = sx + mx * t, cy = sy + my * t;
    return cx * cx + cy * cy < r2;
  }

  // snapshot letadla jako pole s pevným pořadím polí (bez opakovaných názvů klíčů) a zaokrouhlením
  // [pole, desetinná místa | null = beze změny]
  const PLANE_FIELDS = [['id', 0], ['type'], ['side', 0], ['slot', 0], ['x', 1], ['y', 1], ['a', 3], ['f', 0], ['fs', 2], ['v', 1], ['vx', 1], ['vy', 1],
    ['thr', 2], ['hp', 1], ['maxhp', 1], ['st'], ['inv', 2], ['hitT', 2], ['ammo', 0], ['bombs', 0], ['stalled'], ['missiles', 0], ['flares', 0],
    ['fuel', 2], ['ab'], ['lock', 0], ['lockT', 2], ['warn'], ['warnD', 0], ['man'], ['evade', 2], ['aceCd'], ['ace'], ['power', 1], ['armor', 1]];
  // Kooperace online: stav misí. Druhý prvek pole = desetinná místa, BOOL, nebo výčet povolených textů (posílá se index).
  const BOOL = 'bool';
  const TURRET_FIELDS = [['id', 0], ['x', 0], ['y', 0], ['side', 0], ['hp', 1], ['maxhp', 0], ['ang', 2], ['kind', ['mg', 'flak', 'aaa', 'sam', 'engine']], ['follow', 0], ['air', BOOL]];
  const BASE_FIELDS = [['id', 0], ['x', 0], ['y', 0], ['w', 0], ['h', 0], ['hp', 1], ['maxhp', 0], ['side', 0], ['kind', ['hangar', 'depot', 'hq', 'bunker', 'radar', 'block']], ['dead', BOOL], ['home', BOOL], ['hitT', 2]];
  const TARGET_FIELDS = [['id', 0], ['x', 1], ['y', 1], ['w', 0], ['h', 0], ['hp', 2], ['maxhp', 2], ['side', 0], ['kind', ['balloon', 'airship', 'train', 'ship', 'photo', 'giant', 'truck', 'tank', 'airman']], ['dead', BOOL], ['gone', BOOL],
    ['dir', 0], ['speed', 0], ['vx', 1], ['vy', 0], ['rot', 2], ['ax', 0], ['by', 0]];
  const GOAL_FIELDS = [['k', ['scout', 'base', 'front', 'escort', 'column', 'city', 'rescue', 'line']], ['st', ['open', 'won', 'lost']], ['eta', 1], ['flee', BOOL]];
  const MISSION = { turrets: TURRET_FIELDS, bases: BASE_FIELDS, targets: TARGET_FIELDS, goals: GOAL_FIELDS };
  const pack = (F, o) => F.map(([k, d]) => (d === BOOL ? (o[k] ? 1 : 0) : Array.isArray(d) ? d.indexOf(o[k]) : roundTo(o[k] || 0, d)));
  const okPack = (F, a) => Array.isArray(a) && a.length === F.length && F.every(([k, d], i) => fin(a[i]) && (k === 'id' || k === 'follow' || Math.abs(a[i]) < 2e4) && (!Array.isArray(d) || typeof d[a[i]] === 'string'));
  const unpack = (F, a, o) => { F.forEach(([k, d], i) => { o[k] = d === BOOL ? !!a[i] : Array.isArray(d) ? d[a[i]] : a[i]; }); return o; };
  const roundTo = (v, d) => { if (typeof v !== 'number') return v; const m = 10 ** d; return Math.round(v * m) / m; };
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); // data od protihráče: jen skutečné klíče
  const ST = PLANE_FIELDS.findIndex(([k]) => k === 'st');
  const MAX_NET = 3000; // horní mez počtu prvků v jedné kolekci snapshotu

  // semínko krajiny: mise kampaně mají pevné, zvláštní rozkazy podle svého
  DF.missionSeed = (cfg) => (cfg.orders ? 20 + cfg.orders % 900 : cfg.level + 1);
  // Definice mise, denní doba a krajina podle nastavení hry. Ptá se na ně i nabídka, která krajinu připravuje předem.
  DF.gameLevel = (cfg) => {
    const gen = cfg.remote ? cfg.gen || 1 : DF.GEN;
    return cfg.mode !== 'bots' ? null : cfg.training ? DF.TRAINING : cfg.survival ? DF.SURVIVAL : cfg.front ? DF.FRONT : cfg.orders ? DF.orders(cfg.orders, cfg.era, gen) : DF.levelFor(cfg.level, gen);
  };
  DF.gameTheme = (cfg, lv = DF.gameLevel(cfg)) => (lv && lv.theme) || cfg.theme || 'day';
  DF.gameTerrain = (cfg, lv = DF.gameLevel(cfg)) => {
    if (cfg.front) DF.frontTerrain(cfg.seed || 1, cfg.land);
    else if (lv && !cfg.survival && !cfg.training) DF.missionTerrain(DF.missionSeed(cfg), 3000, lv, cfg.era);
    else {
      const s = (cfg.seed || 1234) % 997;
      const isles = [{ x: 9300, w: 4200 }, { x: 1200, w: 1900 }, { x: 4100, w: 1100 }];
      DF.setTerrain(1 + s, [[3000, 200], [5200, 200]], cfg.land === 'isles' ? isles : s % 3 === 1 ? isles[0] : null, cfg.land); // třetina náhodných krajin má moře
    }
  };

  class Game {
    /**
     * cfg: { mode:'bots'|'versus', era, level, diff, players:[{type, paint}], target, seed, remote:bool }
     * mode 'bots' místo mise z kampaně (level) umí i survival:true (nekonečné vlny), training:true (výcvik)
     * a orders: semínko mise složené náhodně (DF.orders); front:true = bitva o frontu (front.js)
     * v souboji ('versus') wings = kolik wingmanů má každý hráč; jejich sestřely se počítají jemu
     * souboj týmů: na čí straně hráč je, určuje jeho letoun; sestřely se sčítají za celý tým. players[i].extra = wingmani navíc pro stranu s méně hráči
     * land = ráz krajiny mimo mise kampaně (DF.LANDS)
     * víc hráčů v players = kooperace: stejná strana, společná zásoba letounů
     * remote = true -> klient online hry (nesimuluje, jen přijímá snapshoty)
     */
    constructor(cfg) {
      this.cfg = cfg;
      this.mode = cfg.mode;
      this.coop = cfg.mode === 'bots' && cfg.players.length > 1;
      this.era = cfg.era;
      this.t = 0;
      this.planes = [];
      this.bullets = [];
      this.bombs = [];
      this.missiles = [];
      this.flares = [];
      this.turrets = [];
      this.bases = [];
      this.targets = []; // cíle misí: balóny, vzducholoď, vlak
      this.pickups = [];
      this.smokes = [];
      this.events = [];
      this.netEvents = [];
      this.nextId = 1;
      this.over = null;
      this.overT = 0;
      this.slots = [];
      this.flown = new Map(); // id letounu -> hráč, i když už letí v jiném
      this.leads = new Map(); // souboj: id wingmana -> jeho hráč, i když už wingman neletí
      this.allies = new Set(); // mise: id wingmanů a doprovázeného bombardéru, i když už neletí
      this.taken = []; // zabraná místa na zemi [střed, půl šířky]
      this.rand = DF.rng((cfg.seed || 1234) + (cfg.level || 0) * 77);
      this.assist = true;
      this.levelDef = DF.gameLevel(cfg);
      this.themeName = DF.gameTheme(cfg, this.levelDef);
      this.survival = cfg.survival ? { wave: 1 } : null;
      this.training = cfg.training ? new DF.Training(this) : null;
      this.enemyCount = 0;
      this.pickT = 14 + this.rand() * 8;
      this.diff = DF.DIFF[cfg.diff] || DF.DIFF.normal;
      this.aceN = this.levelDef && this.levelDef.ace || 0; // pořadí esa, které přiletí příště
      this.acesDown = []; // sestřelená esa
      this.waves = []; // vlny, které teprve přiletí
      this.openWaves = []; // Přežití: vlny, ze kterých ještě někdo letí
      this.waveT = 0;
      this.nextLife = LIFE_EVERY;
      this.goals = []; // vedlejší cíle za bonus: { k: 'scout' | 'base' | 'front' | 'escort', st: 'open' | 'won' | 'lost' }
      this.home = null; // naše základna
      DF.gameTerrain(cfg, this.levelDef);
      this.clouds = this.makeClouds((cfg.seed || 1234) + (cfg.level || 0) * 77);
      if (!cfg.remote) this.setup();
    }

    setup() {
      const cfg = this.cfg;
      if (this.mode === 'bots') {
        const type = cfg.players[0].type;
        const side = PLANES[type].side;
        const df = this.diff;
        const hx = 3000, lives = this.training ? 1 : df.lives + (this.levelDef.spare || 0) + (this.coop ? DF.coopLives(cfg.players.length) : 0);
        cfg.players.forEach((pc, s) => {
          this.slots.push({ type: pc.type, side, paint: pc.paint, lives, kills: 0, respawnT: 0, pid: 0, score: 0, mult: 1, shots: 0, hits: 0, spawnX: wrapX(hx - s * 190) });
          this.slots[s].pid = this.spawn(pc.type, side, this.slots[s].spawnX, -520 - s * 90, 0, { slot: s, inv: 2 }).id;
        });
        const eside = 1 - side;
        const lv = this.levelDef;
        if (lv.train) this.taken.push([hx - W * 0.3 + 950, 950 + 160]); // celá trať vlaku
        for (let k = 0; k < (lv.photos || 0); k++) this.taken.push([DF.photoX(lv, k, hx), 150]);
        if (lv.home || lv.recon || lv.column) this.taken.push([hx - 300, 75]);
        if (lv.rescue) for (const [x] of DF.groundClear(lv, hx)) this.taken.push([wrapX(x), 130]); // místo kolem letce
        if (lv.city) this.setupCity(wrapX(hx - 300), side);
        else if (lv.home || lv.recon || lv.column) { // vlastní letiště, které chrání jedno naše dělo
          const x = wrapX(hx - 300);
          this.home = { id: this.nextId++, x, y: terrain(x), w: 130, h: 46, hp: 220, maxhp: 220, side, kind: 'hangar', dead: false, home: true };
          this.bases.push(this.home);
          this.addTurret(wrapX(x + 170), side, 0.45, GUN_KIND[this.era]);
          if (lv.home) this.goals.push({ k: 'base', st: 'open' });
        }
        this.wings = this.coop ? 0 : +lv.wing || 0; // ve dvou je wingmanem druhý hráč
        if (this.wings) this.addWing(hx - 170, -600, 1);
        if (lv.escort) { // náš bombardér míří na nepřátelské základny
          const b = this.spawn(DF.rosterType(this.era, side, 'bomber'), side, wrapX(hx - 420), -820, 0, { skill: 0.5, role: 'bomber', inv: 3 });
          b.escort = true; this.allies.add(b.id); b.maxhp = b.hp = PLANES[b.type].hp * (this.era === 3 ? 2.4 : 1); // proti raketám musí vydržet víc
          this.goals.push({ k: 'escort', st: 'open', id: b.id });
        }
        if (this.training) return; // cíle si přidávají kroky výcviku
        if (cfg.front) { this.setupFront(side); return; }
        const waves = (this.survival ? [DF.survivalWave(1), DF.survivalWave(2)] : lv.waves).map((q, i) => this.coopWave(q, i));
        let skillSum = 0, skillN = 0;
        for (const wave of waves) for (const [, n, skill] of wave) { skillSum += skill * n; skillN += n; }
        this.enemyCount = skillN;
        this.waves = waves.slice(1);
        this.spawnWave(waves[0], hx, 1);
        const aaSkill = clamp((skillN ? skillSum / skillN : 0.5) * df.skill, 0.05, 0.95);
        const sam = lv.sam || 0;
        const guns = (lv.aa || 0) + (this.era === 3 ? 0 : sam);
        for (let k = 0; k < guns; k++) {
          const dir = k % 2 === 0 ? 1 : -1;
          const x = wrapX(hx + dir * (1700 + Math.floor(k / 2) * 1600 + this.rand() * 500));
          this.addTurret(x, eside, aaSkill, GUN_KIND[this.era]);
        }
        if (this.era === 3) {
          for (let k = 0; k < sam; k++) {
            const dir = k % 2 === 0 ? -1 : 1;
            const x = wrapX(hx + dir * (2300 + k * 1500 + this.rand() * 400));
            this.addTurret(x, eside, aaSkill, 'sam');
          }
        }
        // pozemní základny – co nejdál od místa startu
        const nb = lv.bases || 0;
        const kinds = BASE_KINDS[this.era];
        for (let k = 0; k < nb; k++) {
          const x = wrapX(hx + W / 2 + (k - (nb - 1) / 2) * 2300 + (this.rand() - 0.5) * 300);
          const kind = kinds[k % kinds.length];
          this.addBase(x, eside, kind, lv.baseHp || 40);
          this.addTurret(wrapX(x + (k % 2 ? -1 : 1) * 160), eside, aaSkill, GUN_KIND[this.era]);
        }
        this.setupTargets(lv, hx, eside, aaSkill);
      } else {
        // versus: P1 spojenci vlevo, P2 osa vpravo
        const target = cfg.target || 5;
        this.target = target;
        const first = PLANES[cfg.players[0].type].side, count = [0, 0]; // tým prvního hráče začíná vlevo, druhý vpravo
        cfg.players.forEach((pc, s) => {
          const type = pc.type;
          const side = PLANES[type].side, left = side === first, n = count[left ? 0 : 1]++;
          const ang = left ? 0 : Math.PI, sx = wrapX(3000 + (left ? -190 * n : 2200 + 190 * n));
          this.slots.push({ type, side, left, paint: pc.paint, lives: 99, kills: 0, respawnT: 0, pid: 0, spawnX: sx, shots: 0, hits: 0 });
          const pl = this.spawn(type, side, sx, (left ? -650 : -1150) - n * 90, ang, { slot: s, inv: 2 });
          this.slots[s].pid = pl.id;
          for (let k = 0; k < this.duelWings(s); k++) this.addDuelWing(s, sx - Math.cos(ang) * 170 * (k + 1), pl.y - 70 * (k + 1), ang);
        });
        this.wingT = this.slots.map(() => 0);
      }
    }

    // ------------------------------------------------------------ vlny nepřátel
    coopWave(list, i) {
      const more = DF.coopMore(this.levelDef, this.survival ? 0 : i, this.cfg.players.length); // průzkumník z první mise zůstává sám
      if (!more) return list;
      const k = list.findIndex(([role]) => role !== 'bomber' && role !== 'ace');
      return k < 0 ? list.concat([['light', more, 0.5]]) : list.map(([role, n, skill], j) => [role, j === k ? n + more : n, skill]);
    }

    // vlna přiletí celá z jedné strany (dir) z místa mimo obraz; bombardér startuje dál a letí k naší základně
    spawnWave(list, hx, dir) {
      const eside = 1 - this.slots[0].side, df = this.diff;
      if (this.survival) this.openWaves.push(this.survival.wave);
      let i = 0;
      for (const [role, n, skill0] of list) {
        for (let k = 0; k < n; k++) {
          const type = DF.rosterType(this.era, eside, role, this.rand), sp = PLANES[type], bomber = role === 'bomber';
          const skill = clamp(skill0 * df.skill, 0.05, 0.97);
          let dist = (2100 + i * 340 + this.rand() * 250) * (this.era === 3 ? 1.4 : 1);
          if (bomber && this.home) dist = clamp((sp.vmin + (sp.vmax - sp.vmin) * 0.75) * 36, 2600, W * 0.42);
          let from = dir, x = wrapX(hx + dir * dist);
          if (bomber && this.home) { // nálet začíná daleko od základny, ale nikdy ne hráči před nosem
            let far = -1;
            for (const [d, side] of [[dist, dir], [dist, -dir], [dist * 0.86, dir], [dist * 0.86, -dir]]) {
              const bx = wrapX(this.home.x + side * d), gap = Math.min(1800, Math.abs(dx(hx, bx)));
              if (gap > far) { far = gap; from = side; x = bx; }
            }
          }
          const scout = !!this.levelDef.scout && this.t === 0 && i === 0; // průzkumník letí kousek před hráčem stejným směrem: první cíl nového hráče
          if (scout) x = wrapX(hx + dir * (this.era === 3 ? 1100 : 750));
          const y = bomber ? -850 - this.rand() * 200 : scout ? -600 : -450 - this.rand() * 800;
          const p = this.spawn(type, eside, x, y, (from > 0) !== scout ? Math.PI : 0, { skill, role });
          p.maxhp = p.hp = sp.hp * (role === 'ace' ? 1.15 : 0.75 + 0.5 * skill) * df.hp * (bomber && this.levelDef.city ? DF.CITY_RAID.hp : 1);
          if (this.survival) p.wn = this.survival.wave;
          if (role === 'ace') this.makeAce(p);
          if (scout) { p.task = 'scout'; this.goals.push({ k: 'scout', st: 'open', id: p.id }); }
          i++;
        }
      }
    }

    // spojenecký wingman; vydrží víc než běžný bot, ať hráči chvíli pomáhá
    addWing(x, y, dir) {
      const side = this.slots[0].side, type = DF.rosterType(this.era, side, 'std');
      const w = this.spawn(type, side, wrapX(x), y, dir > 0 ? 0 : Math.PI, { skill: 0.6, role: 'wing', inv: 2 });
      w.wing = true; this.allies.add(w.id); w.maxhp = w.hp = PLANES[type].hp * 1.8;
      this.wings--;
    }

    duelWings(slot) { return (this.cfg.wings || 0) + (this.cfg.players[slot].extra || 0); }
    addDuelWing(slot, x, y, ang) {
      const side = this.slots[slot].side, w = this.spawn(DF.rosterType(this.era, side, 'std', this.rand), side, wrapX(x), y, ang, { skill: 0.55, role: 'wing', inv: 2 });
      w.wing = true; w.lead = slot; this.leads.set(w.id, slot);
    }
    // souboj: ztraceného wingmana po chvíli vystřídá další, přilétá zezadu za svým hráčem
    stepDuelWings(dt) {
      this.slots.forEach((sl, s) => {
        const me = this.humanPlane(s), n = this.planes.filter((p) => p.wing && p.lead === s && p.st === 'fly').length;
        if (n >= this.duelWings(s)) { this.wingT[s] = 0; return; }
        this.wingT[s] += dt;
        if (this.wingT[s] < 9 || !me || me.st !== 'fly') return;
        const d = Math.sign(me.vx) || 1;
        this.wingT[s] = 0; this.addDuelWing(s, me.x - d * 1100, clamp(me.y - 120, -1500, -500), d > 0 ? 0 : Math.PI);
      });
    }

    // eso dostane jméno, zbarvení a povahu
    makeAce(p) {
      const list = DF.eraAces(this.era), id = list[this.aceN++ % list.length];
      p.ace = p.paint = id; p.trait = DF.ACES[id].trait;
      if (p.trait === 'tank') { p.hp = p.maxhp *= 1.2; p.turnMul *= 0.86; p.dmgMul = 1.15; }
      this.event('aceIn', p.x, p.y, 1, { ace: id });
    }

    stepWaves(dt) {
      if (this.mode !== 'bots' || this.over || this.training || this.cfg.front) return;
      this.waveT += dt;
      const eside = 1 - this.slots[0].side;
      let foes = 0;
      for (const p of this.planes) if (p.side === eside && p.st === 'fly' && (this.survival || this.levelDef.city || PLANES[p.type].cls !== 'bomber')) foes++; // v Přežití a při obraně města patří k vlně i bombardér
      // další vlna: krátce po sestřelení předchozí, jinak po čase, aby se nedalo čekat donekonečna
      this.clearT = foes ? 0 : (this.clearT || 0) + dt;
      const me = this.leader();
      if (!me) return; // během návratu do hry nic nepřidávat
      if (foes) this.cleared = false; else if (!this.cleared) { this.cleared = true; this.waveCleared(); }
      // hlídaný vlak: kdo se k němu přiblíží, přivolá další vlnu hned, pokud už nebojuje se dvěma stíhači; přiletí od vlaku
      const train = this.levelDef.guard && this.targets.find((q) => q.kind === 'train' && !q.dead), away = train ? dx(me.x, train.x) : 0;
      const alarm = train && foes < 2 && this.pilots().some((p) => Math.abs(dx(p.x, train.x)) < GUARD_RANGE);
      if (!this.waves.length || (this.clearT < 3 && !alarm && this.waveT < (this.levelDef.gap || (foes > 1 ? 70 : 40))) || (this.survival && foes > 5)) return;
      const list = this.waves.shift(), extra = {};
      if (this.survival) { extra.wave = ++this.survival.wave; this.waves.push(this.coopWave(DF.survivalWave(extra.wave + 1))); }
      this.waveT = 0; this.clearT = 0;
      const side = this.rand() < 0.5 ? -1 : 1; this.spawnWave(list, me.x, train ? Math.sign(away) || side : side);
      this.event('wave', me.x, me.y, 1, Object.assign(extra, { n: list.reduce((s, q) => s + q[1], 0) }));
      // sestřeleného wingmana v dlouhých misích s další vlnou nahradí nový, přilétá zezadu
      if (this.wings > 0 && !this.planes.some((p) => p.wing && p.st === 'fly')) {
        const d = Math.sign(me.vx) || 1;
        this.addWing(me.x - d * 1100, clamp(me.y - 150, -1500, -500), d);
        this.event('wingIn', me.x, me.y);
      }
    }

    // obloha je na chvíli čistá: poškozenému hráči spadne kousek před nos bedna s opravou
    waveCleared() {
      const pilots = this.pilots();
      for (const me of pilots) if (me.hp < me.maxhp * this.diff.crate) {
        this.pickups.push({ id: this.nextId++, x: wrapX(me.x + (Math.sign(me.vx) || 1) * 700), y: clamp(me.y - 260, -1500, -600), vy: 40, kind: 'repair', land: 0 });
      }
    }
    // Přežití: body za vlnu, ze které už nikdo neletí, i když mezitím přiletěla další
    survivalClears() {
      const me = this.leader() || this.humanPlane(0) || { x: this.slots[0].spawnX, y: -600 };
      this.openWaves = this.openWaves.filter((wave) => {
        if (this.planes.some((p) => p.wn === wave && p.st === 'fly')) return true;
        this.event('waveClear', me.x, me.y, 1, { wave, pts: 100 * wave });
        this.teamScore(100 * wave);
        return false;
      });
    }

    // letící hráči; leader = první z nich, podle kterého se řídí vlny
    pilots() { return this.slots.map((s, i) => this.humanPlane(i)).filter((p) => p && p.st === 'fly'); }
    leader() { return this.pilots()[0] || null; }
    // nejbližší letící hráč k bodu: { p, d } | null
    nearestPilot(x, y) {
      let best = null;
      for (const p of this.pilots()) { const d = Math.hypot(dx(x, p.x), p.y - y); if (!best || d < best.d) best = { p, d }; }
      return best;
    }
    // společné body se mezi hráče rozdělí rovným dílem; zbytek dostanou první, ať součet přesně sedí
    share(pts) { const n = this.slots.length; pts = Math.round(pts); this.slots.forEach((sl, i) => { sl.score += Math.floor(pts / n) + (i < pts % n ? 1 : 0); }); }
    teamScore(pts) {
      this.share(pts);
      this.slots.forEach((sl, i) => { const p = this.humanPlane(i); this.extraLife(i, p || this.slots[0]); });
    }

    // nepřátelská letadla ve vzduchu i ta, která teprve přiletí (v Přežití přiletí další vždycky, počítá se jen vzduch)
    foesLeft() {
      if (this.cfg.remote) return this.left || 0; // online klient: počet posílá hostitel
      const eside = 1 - this.slots[0].side;
      let n = 0;
      for (const p of this.planes) if (p.side === eside && p.st === 'fly') n++;
      if (!this.survival) for (const w of this.waves) for (const q of w) n += q[1];
      return n;
    }

    // na jeden cíl smí naráz útočit jen diff.attackers botů, ostatní krouží opodál; napadený bot se brání přednostně
    assignAttackers(dt) {
      this.assignT = (this.assignT || 0) - dt;
      if (this.assignT > 0) return;
      this.assignT = 0.4;
      const list = [];
      for (const p of this.planes) {
        if (p.slot >= 0 || p.st !== 'fly' || !p.ai || PLANES[p.type].cls === 'bomber') continue;
        const q = this.planeById(p.ai.target);
        if (!q || q.st !== 'fly' || p.ai.flee > 0) { p.ai.engaged = false; continue; }
        const d = Math.hypot(dx(p.x, q.x), q.y - p.y);
        list.push({ p, q, d: d * (p.ai.engaged ? 0.75 : 1) * (p.ai.provoked > 0 ? 0.4 : 1) * (p.role === 'ace' ? 0.7 : 1) });
      }
      list.sort((a, b) => a.d - b.d);
      const cnt = new Map();
      for (const { p, q } of list) {
        const n = cnt.get(q.id) || 0;
        p.ai.engaged = n < (q.slot >= 0 ? (q.fresh > this.t ? 1 : this.diff.attackers) : q.wing ? 1 : 2);
        if (p.ai.engaged) cnt.set(q.id, n + 1);
      }
      if (this.mode === 'bots') this.pairUp(list);
    }

    // Dvě stíhačky na jednoho hráče útočí jako dvojice: jedna nalétává (lead), druhá krouží výš a nastoupí, jakmile první
    // prolétne, inkasuje nebo se dlouho nedostane k ráně. Kdo z nich je pod palbou, bojuje chvíli po svém. Esa létají sama.
    pairUp(list) {
      const eside = 1 - this.slots[0].side, free = new Map();
      for (const { p, q } of list) {
        const ai = p.ai, mate = ai.pair && this.planeById(ai.pair.mate);
        if (ai.pair && !(ai.engaged && q.slot >= 0 && mate && mate.st === 'fly' && mate.ai.engaged && mate.ai.target === ai.target && mate.ai.pair && mate.ai.pair.mate === p.id)) ai.pair = null;
        if (ai.engaged && p.side === eside && q.slot >= 0 && p.role !== 'ace' && !(ai.solo > this.t)) free.set(q.id, (free.get(q.id) || []).concat(p));
      }
      for (const [id, two] of free) {
        if (two.length !== 2) continue;
        const q = this.planeById(id), [a, b] = two; // blíž je a: seznam je podle vzdálenosti
        if (!a.ai.pair || !b.ai.pair) { a.ai.pair = { mate: b.id, lead: true, t: this.t }; b.ai.pair = { mate: a.id, lead: false, t: this.t }; continue; }
        const lead = a.ai.pair.lead ? a : b, cover = lead === a ? b : a, run = lead.ai.pair;
        if (cover.ai.provoked > 0) { for (const p of two) { p.ai.pair = null; p.ai.solo = this.t + 5; } continue; } // napadený se brání, dvojice se rozpadne
        const rx = dx(lead.x, q.x), ry = q.y - lead.y, d = Math.hypot(rx, ry), past = Math.abs(wrapAngle(Math.atan2(ry, rx) - lead.a)) > 1.5;
        if (d < 340) run.close = true;
        if ((run.close && (past || d > 620)) || lead.ai.provoked > 0 || this.t - run.t > 9) { // vystřídání
          lead.ai.pair = { mate: cover.id, lead: false, t: this.t }; cover.ai.pair = { mate: lead.id, lead: true, t: this.t };
        }
      }
    }

    // ------------------------------------------------------------ vedlejší cíle
    setGoal(k, ok, x, y) {
      const goal = this.goals.find((q) => q.k === k && q.st === 'open');
      if (!goal || this.over) return;
      goal.st = ok ? 'won' : 'lost';
      this.event('goal', x, y, 1, { goal: k, ok: ok ? 1 : 0 });
    }

    stepGoals(dt) {
      for (const goal of this.goals) {
        goal.eta = null; // sekundy do ztráty cíle (pro HUD)
        if (goal.st !== 'open') continue;
        if (goal.k === 'scout') {
          const p = this.planeById(goal.id);
          if (!p || p.st !== 'fly') { this.setGoal('scout', true, p ? p.x : 0, p ? p.y : 0); continue; }
          const near = this.nearestPilot(p.x, p.y), me = near && near.p;
          goal.flee = p.task === 'escape';
          if (p.task === 'scout') { goal.eta = Math.max(0, 40 - this.t); if (this.t > 40 || p.hp < p.maxhp * 0.5) { p.task = 'escape'; goal.run = 0; p.escDir = me ? -Math.sign(dx(p.x, me.x)) || 1 : 1; } }
          const d = near ? near.d : 0;
          if (p.task === 'escape') goal.run += dt;
          if (goal.run > 8 && d > 2500) { this.setGoal('scout', false, p.x, p.y); p.st = 'gone'; } // i vzdálený hráč má chvíli na stíhání
        } else if (goal.k === 'base' || goal.k === 'city') {
          if (goal.k === 'city') { this.stepCityGoal(goal); if (goal.st !== 'open') continue; }
          if (this.home.dead) { this.setGoal(goal.k, false, this.home.x, this.home.y - 40); continue; }
          for (const p of this.planes) {
            if (p.st !== 'fly' || PLANES[p.type].cls !== 'bomber' || p.side === this.home.side) continue;
            const d = dx(p.x, this.home.x);
            if (d * p.vx > 0) { const s = Math.abs(d) / Math.max(60, Math.abs(p.vx)); if (goal.eta == null || s < goal.eta) goal.eta = s; }
          }
          for (const t of this.targets) if (t.kind === 'giant' && !t.dead) { // letí stále stejným směrem kolem světa
            const d = dx(t.x, this.home.x) * Math.sign(t.vx), s = (d < 0 ? d + W : d) / Math.abs(t.vx);
            if (goal.eta == null || s < goal.eta) goal.eta = s;
          }
        } else if (goal.k === 'column') this.stepColumnGoal(goal);
        else if (goal.k === 'line') goal.eta = this.frontShare() * 100;
        else if (goal.k === 'escort') {
          const p = this.planeById(goal.id);
          if (!p || p.st !== 'fly') this.setGoal('escort', false, p ? p.x : 0, p ? p.y : 0);
        } else if (goal.k === 'front') {
          const t = this.targets.find((q) => q.kind === 'airship');
          if (!t || t.dead) { this.setGoal('front', true, t ? t.x : 0, t ? t.y : 0); continue; }
          goal.eta = t.left / Math.abs(t.vx);
          if (t.left <= 0) { this.setGoal('front', false, t.x, t.y); t.vx *= 0.4; }
        }
      }
    }

    // ------------------------------------------------------------ mraky, ve kterých se dá schovat
    // poloha je jen funkcí semínka a času, takže je online host nemusí posílat
    makeClouds(seed) {
      const r = DF.rng(seed * 7 + 311), n = (DF.THEMES[this.themeName] || {}).cover || 6, out = [];
      for (let i = 0; i < n; i++) {
        const x = (i + 0.15 + 0.7 * r()) * W / n, rx = 200 + r() * 130;
        out.push({ x0: x, x, y: -560 - r() * 1050, rx, ry: rx * 0.38, v: (r() - 0.5) * 16, spr: Math.floor(r() * 4) });
      }
      return out;
    }
    stepClouds() { for (const c of this.clouds) c.x = wrapX(c.x0 + c.v * this.t); }

    // je letoun schovaný v mraku?
    inCloud(p) {
      for (const c of this.clouds) {
        const ex = dx(c.x, p.x) / c.rx, ey = (p.y - c.y) / c.ry;
        if (ex * ex + ey * ey < CLOUD_IN) return true;
      }
      return false;
    }
    // Schovaný před soupeřem: letí v mraku a žádný protivník není tak blízko, aby ho viděl i tam.
    hidden(p) {
      return this.inCloud(p) && !this.planes.some((q) => q.st === 'fly' && q.side !== p.side && Math.hypot(dx(p.x, q.x), q.y - p.y) < CLOUD_NEAR);
    }
    cloudBlocks(ax, ay, bx, by) {
      const vx = dx(ax, bx), vy = by - ay;
      if (vx * vx + vy * vy < CLOUD_NEAR * CLOUD_NEAR) return false; // zblízka je vidět i v mraku
      for (const c of this.clouds) {
        const sx = dx(ax, c.x);
        if (Math.abs(sx) > c.rx + Math.abs(vx)) continue;
        // v souřadnicích, kde je mrak jednotkový kruh
        const px = -sx / c.rx, py = (ay - c.y) / c.ry, ux = vx / c.rx, uy = vy / c.ry;
        const t = clamp(-(px * ux + py * uy) / (ux * ux + uy * uy || 1), 0, 1);
        const ex = px + ux * t, ey = py + uy * t;
        if (ex * ex + ey * ey < CLOUD_IN) return true;
      }
      return false;
    }
    // výhled z bodu A na bod B zakrývá kouř nebo mrak
    sightBlocked(ax, ay, bx, by) { return this.smokeBlocks(ax, ay, bx, by) || this.cloudBlocks(ax, ay, bx, by); }

    // nejbližší suché a volné místo k x pro stavbu nebo dělo; half = půl šířky
    place(x, half) {
      const free = (q) => !DF.riverAt(q, half + 14) && this.taken.every(([c, h]) => Math.abs(dx(c, q)) > h + half);
      for (let k = 0; k < 80; k++) for (const s of k ? [1, -1] : [1]) {
        const q = wrapX(x + s * k * 25);
        if (free(q)) { this.taken.push([q, half]); return q; }
      }
      return DF.dry(x, half);
    }

    addBase(x, side, kind, hp) {
      x = this.place(x, 75);
      const b = { id: this.nextId++, x, y: terrain(x), w: 130, h: kind === 'radar' ? 70 : 46, hp, maxhp: hp, side, kind, dead: false };
      this.bases.push(b);
      return b;
    }

    addBalloon(x, side, up) {
      const hp = this.era === 3 ? 10 : 7;
      const t = { id: this.nextId++, kind: 'balloon', x, ax: x, y: 0, by: terrain(x) - up, hp, maxhp: hp, side, ph: this.rand() * 6, dead: false };
      t.y = t.by;
      this.targets.push(t);
      return t;
    }

    addTurret(x, side, skill, kind, o) {
      const hp = kind === 'sam' ? 9 : kind === 'mg' ? 6 : 7;
      if (!o) x = this.place(x, 26); // ne do řeky ani do jiné stavby
      const t = { id: this.nextId++, x, y: terrain(x), side, hp, maxhp: hp, cd: 1 + this.rand() * 2, skill, ang: -1, kind };
      if (o) Object.assign(t, o); // follow: id cíle, ox/oy: posun, air: nestojí na zemi, hull: trup vzducholodi mu brání ve střelbě
      this.turrets.push(t);
      return t;
    }

    // ------------------------------------------------------------ cíle misí
    setupTargets(lv, hx, side, skill) {
      const r = this.rand, era = this.era;
      const nbal = lv.balloons || 0;
      for (let k = 0; k < nbal; k++) {
        const x = DF.dry(wrapX(hx + (k % 2 ? -1 : 1) * (2400 + Math.floor(k / 2) * 1100 + r() * 500)), 110); // lano kotví na souši
        this.addBalloon(x, side, 560 + r() * 300);
        this.addTurret(wrapX(x + 70), side, skill, GUN_KIND[era]);
      }
      if (lv.airship) {
        // letí k frontě (k místu startu); rychlý AWACS to bere delší cestou kolem světa. left = kolik mu zbývá
        const x = wrapX(hx + W * 0.33), calm = lv.home ? 0.65 : 1; // když má hráč zároveň bránit letiště, letí k frontě pomaleji
        const t = era === 3
          ? { kind: 'airship', w: 150, h: 46, vx: 95 * calm, hp: 50, left: W * 0.67 }
          : { kind: 'airship', w: 340, h: 84, vx: (era === 1 ? -28 : -33) * calm, hp: era === 1 ? 60 : 70, left: W * 0.33 };
        this.goals.push({ k: 'front', st: 'open' });
        Object.assign(t, { id: this.nextId++, x, y: -1150 - r() * 150, by: 0, side, dead: false, ph: r() * 6, maxhp: t.hp });
        t.by = t.y;
        this.targets.push(t);
        if (era === 3) this.addTurret(x, side, skill, 'mg', { follow: t.id, ox: -40, oy: 24, air: true, hull: true });
        else {
          this.addTurret(x, side, skill, 'mg', { follow: t.id, ox: 70, oy: 46, air: true, hull: true });
          this.addTurret(x, side, skill, 'mg', { follow: t.id, ox: -60, oy: -44, air: true, hull: true });
        }
      }
      if (lv.train) {
        const x0 = wrapX(hx - W * 0.3);
        const t = { id: this.nextId++, kind: 'train', x: x0, x0, s: 0, range: 1900, dir: 1, speed: era === 3 ? 80 : 58, w: 300, h: 40, y: terrain(x0), hp: 40, maxhp: 40, side, dead: false };
        this.targets.push(t);
        this.addTurret(x0, side, skill, era === 1 ? 'mg' : GUN_KIND[era], { follow: t.id, ox: -110, oy: 0 });
      }
      for (let k = 0, n = lv.photos || 0; k < n; k++) {
        const x = DF.photoX(lv, k, hx);
        this.targets.push({ id: this.nextId++, kind: 'photo', x, y: terrain(x), w: 300, h: 80, hp: PHOTO_TIME[era], maxhp: PHOTO_TIME[era], side, dead: false });
        this.addTurret(wrapX(x + (k % 2 ? -1 : 1) * 230), side, skill, GUN_KIND[era]);
      }
      if (lv.giant) { // letí kolem světa a při každém přeletu shodí na naše letiště série pum
        const sp = GIANTS[era], x = wrapX(hx + W * 0.4), hull = sp.hp * this.diff.hp, ehp = sp.engine * this.diff.hp;
        const t = { id: this.nextId++, kind: 'giant', x, y: -1050, by: -1050, vx: -sp.speed, w: sp.w, h: sp.h, hp: hull, maxhp: hull, side, dead: false, dropped: 0, bcd: 0, eng: sp.engines.length, pop: 0 };
        this.targets.push(t);
        for (const [ox, oy] of sp.engines) this.addTurret(x, side, skill, 'engine', { follow: t.id, ox, oy: oy + 8, air: true, hp: ehp, maxhp: ehp }); // střed zásahu je 8 px nad y děla
        for (const [kind, ox, oy] of sp.guns) this.addTurret(x, side, skill, kind, { follow: t.id, ox, oy: oy + 8, air: true });
      }
      for (let k = 0, n = lv.ships || 0; k < n; k++) { // plují sem a tam po moři na opačné straně světa
        const x0 = wrapX(hx + W / 2 + (k - (n - 1) / 2) * Math.min(2200, 3200 / Math.max(1, n - 1)) - 350), sp = SHIPS[era];
        const t = { id: this.nextId++, kind: 'ship', x: x0, x0, s: k * 500, range: 700, dir: k % 2 ? -1 : 1, speed: sp.speed, w: sp.w, h: sp.h, y: terrain(x0), hp: 52, maxhp: 52, side, dead: false };
        this.targets.push(t);
        for (const [kind, ox, oy] of sp.guns) this.addTurret(x0, side, skill, kind, { follow: t.id, ox, oy, air: true });
      }
      this.setupGround(lv, hx, side, skill);
    }

    // obr je vyřízený, až když dopadne na zem
    targetsLeft() { return this.targets.filter((t) => this.needed(t) && (!t.dead || (t.kind === 'giant' && !t.gone))).length; }
    enginesLeft(t) { return this.turrets.filter((u) => u.follow === t.id && u.kind === 'engine' && u.hp > 0).length; }

    nearEngine(t, x, y) {
      let best = null, bd = Infinity;
      for (const u of this.turrets) if (u.follow === t.id && u.kind === 'engine' && u.hp > 0) { const d = Math.hypot(dx(x, u.x), u.y - 8 - y); if (d < bd) { bd = d; best = u; } }
      return best;
    }

    // místo k vyfotografování: letět nízko nad ním, dokud se snímek neexponuje
    stepPhoto(t, dt) {
      for (const p of this.pilots()) {
        if (Math.abs(dx(p.x, t.x)) > t.w / 2 || t.y - p.y > PHOTO_ALT) continue; // výška podle nakresleného rámečku
        t.hp -= dt;
        if (t.hp > 0) return;
        t.hp = 0; t.dead = true;
        this.event('photo', t.x, t.y, 1, { slot: p.slot, left: this.targetsLeft() });
        this.addScore(p.id, PTS.photo, true, t.x, t.y - 60);
        return;
      }
    }

    // obr: s každým ztraceným motorem letí pomaleji a níž, bez motorů klouže k zemi
    stepGiant(t, dt) {
      const sp = GIANTS[this.era], n = this.enginesLeft(t), f = n / sp.engines.length;
      if (n < t.eng) { t.eng = n; this.event('engine', t.x, t.y, 1, { left: n }); }
      t.vx = -sp.speed * (0.45 + 0.55 * f);
      t.x = wrapX(t.x + t.vx * dt);
      const low = -1050 + (1 - f) * 380;
      t.by = n ? Math.min(low, t.by + 30 * dt) : t.by + 17 * dt;
      t.y = t.by + Math.sin(this.t * 0.4) * 12;
      if (t.y > terrain(t.x) - 70) {

        this.damageTarget(t, 1e9, t.downBy || 0); return;
      }
      const h = this.home;
      t.bcd -= dt;
      if (!h || h.dead || this.truce) return;
      const d = Math.abs(dx(t.x, h.x));
      if (d > 1500) t.dropped = 0;
      const fall = (Math.sqrt(900 + 760 * Math.max(0, h.y - h.h - t.y - 20)) - 30) / 380;
      // neporušený zničí letiště prvním náletem, každý vyřazený motor znamená o dvě pumy méně (i když o něj přijde až při náletu)
      if (t.dropped < 2 * n && t.bcd <= 0 && Math.abs(dx(wrapX(t.x + t.vx * 0.9 * fall), h.x)) < 130) {
        t.dropped++; t.bcd = Math.min(0.55, 230 / sp.speed / 8); // rychlý obr stihne shodit všech osm
        this.bombs.push({ x: t.x, y: t.y + 30, vx: t.vx * 0.9, vy: 30, side: t.side, owner: 0, blast: sp.blast });
        this.event('bomb', t.x, t.y);
      }
    }
    // trosky obra padají v řetězu výbuchů
    fallGiant(t, dt) {
      t.vy = Math.min(260, (t.vy || 0) + 70 * dt); t.y += t.vy * dt; t.x = wrapX(t.x + t.vx * 0.7 * dt); t.rot = (t.rot || 0) + 0.09 * dt;
      t.pop -= dt;
      const r = this.rand;
      if (t.pop <= 0) { t.pop = 0.14 + r() * 0.2; this.event('boom', t.x + (r() - 0.5) * t.w * 0.85, t.y + (r() - 0.5) * 60, 0.8 + r() * 0.8); }
      if (t.y < terrain(t.x) - 30) return;
      t.gone = true;
      for (let k = -2; k <= 2; k++) { const x = wrapX(t.x + k * t.w * 0.22); this.event('boom', x, terrain(x), k ? 2 : 3.2); }
    }

    stepTargets(dt) {
      for (const t of this.targets) {
        if (t.dead) {
          if (t.kind === 'train' || t.kind === 'photo' || t.kind === 'airman' || this.isVehicle(t) || t.gone) continue;
          if (t.kind === 'giant') { this.fallGiant(t, dt); continue; }
          if (t.kind === 'ship') { // pomalu se potápí po přídi
            t.y += 9 * dt; t.rot = (t.rot || 0) + 0.035 * dt;
            if (t.y > terrain(t.x) + t.h + 14) t.gone = true;
            continue;
          }
          // hořící vrak padá k zemi
          t.vy = (t.vy || 0) + 160 * dt; t.y += t.vy * dt; t.rot = (t.rot || 0) + (t.kind === 'balloon' ? 0 : 0.25 * dt);
          if (t.y > terrain(t.x) - 10) { t.gone = true; this.event('boom', t.x, terrain(t.x), t.kind === 'airship' ? 3 : 1.6); }
          continue;
        }
        if (t.kind === 'photo') this.stepPhoto(t, dt);
        else if (t.kind === 'airman') this.stepAirman(t, dt);
        else if (this.isVehicle(t)) this.stepVehicle(t, dt);
        else if (t.kind === 'giant') this.stepGiant(t, dt);
        else if (t.kind === 'balloon') {
          t.x = wrapX(t.ax + Math.sin(this.t * 0.3 + t.ph) * 24);
          t.y = t.by + Math.sin(this.t * 0.5 + t.ph) * 14;
        } else if (t.kind === 'airship') {
          t.x = wrapX(t.x + t.vx * dt); t.left -= Math.abs(t.vx) * dt;
          t.y = t.by + Math.sin(this.t * 0.25 + t.ph) * 30;
        } else if (t.kind === 'train' || t.kind === 'ship') {
          t.s += t.dir * t.speed * dt;
          if (t.s > t.range) { t.s = t.range; t.dir = -1; } else if (t.s < 0) { t.s = 0; t.dir = 1; }
          t.x = wrapX(t.x0 + t.s); t.y = terrain(t.x);
        }
        if (t.hitT > 0) t.hitT -= dt;
      }
      // děla na pohyblivých cílech
      for (const u of this.turrets) {
        if (!u.follow) continue;
        const t = this.targets.find((q) => q.id === u.follow);
        if (!t || t.dead) { u.hp = 0; continue; }
        const dir = t.dir || Math.sign(t.vx || 1);
        u.x = wrapX(t.x + u.ox * dir);
        u.y = u.air ? t.y + u.oy : terrain(u.x);
      }
    }

    // zasáhl bod (x, y) cíl? pad = rezerva (poloměr výbuchu)
    hitTarget(t, x, y, pad) {
      if (t.kind === 'photo' || t.kind === 'airman') return false;
      const ddx = dx(t.x, x), ddy = y - t.y;
      if (t.kind === 'balloon') { const [a, b] = this.era === 3 ? [52 + pad, 24 + pad] : [30 + pad, 42 + pad]; return (ddx * ddx) / (a * a) + ((ddy + 10) * (ddy + 10)) / (b * b) < 1 || (this.era === 3 && ddx < -36 && ddx > -60 - pad && Math.abs(ddy + 8) < -36 - ddx + pad); } // aerostat má i ocasní ploutve
      if (t.kind === 'airship' || t.kind === 'giant') { const a = t.w / 2 + pad, b = t.h / 2 + pad; return (ddx * ddx) / (a * a) + (ddy * ddy) / (b * b) < 1; }
      if (t.kind === 'train') {
        if (Math.abs(ddx) > t.w / 2 + pad + 16) return false; // roh vagónu ve svahu přečnívá
        return DF.trainCars(t).some((c) => { // bod v souřadnicích nakloněného vagónu
          const ex = dx(c.x, x), ey = y - c.y, cos = Math.cos(c.a), sin = Math.sin(c.a), v = ey * cos - ex * sin;
          return Math.abs(ex * cos + ey * sin) < c.w / 2 + pad && v > -t.h - pad && v < 10;
        });
      }
      return Math.abs(ddx) < t.w / 2 + pad && y > t.y - t.h - pad && y < t.y + 10;
    }
    // Dělo na vzducholodi nestřílí skrz její trup: shora hrozí jen horní střelec, zdola jen dolní.
    hullBlocks(u, p) {
      const t = u.hull && this.targets.find((q) => q.id === u.follow);
      if (!t || t.dead) return false;
      const x0 = dx(t.x, u.x) / (t.w / 2), y0 = (u.y - t.y) / (t.h / 2), vx = dx(u.x, p.x) / (t.w / 2), vy = (p.y - u.y) / (t.h / 2);
      const k = clamp(-(x0 * vx + y0 * vy) / (vx * vx + vy * vy || 1), 0, 1), ex = x0 + vx * k, ey = y0 + vy * k;
      return ex * ex + ey * ey < 0.9;
    }

    damageTarget(t, amt, owner) {
      if (t.dead || this.truce) return;
      if (t.kind === 'giant' && amt < 1e6 && this.enginesLeft(t)) amt *= 0.12; // pancíř, dokud běží motory
      t.hp -= amt;
      t.hitT = 0.25;
      if (t.hp <= 0) {
        t.hp = 0; t.dead = true; t.vy = 0;
        this.event('boom', t.x, t.y - (t.dir ? 20 : 0), t.kind === 'airship' || t.kind === 'giant' ? 3.2 : this.isVehicle(t) ? 1.3 : t.dir ? 2.6 : 1.8);
        if (!this.isVehicle(t)) this.event('baseDown', t.x, t.y, 1, { kind: t.kind });
        this.creditKill(owner, PTS[t.kind], t.x, t.y, AIR_TARGETS.includes(t.kind));
        this.blow('target', t, owner);
      }
    }

    spawn(type, side, x, y, a, o = {}) {
      const sp = PLANES[type];
      const p = {
        id: this.nextId++, type, side, slot: o.slot != null ? o.slot : -1,
        x, y, a, f: Math.cos(a) >= 0 ? 1 : -1, fs: Math.cos(a) >= 0 ? 1 : -1,
        thr: 0.6, v: sp.vmin + (sp.vmax - sp.vmin) * 0.6, vx: 0, vy: 0,
        hp: sp.hp, maxhp: sp.hp, st: 'fly', inv: o.inv || 0, hitT: 0, cd: 0, bcd: 0,
        ammo: MAX_AMMO, bombs: sp.bombs, flipCd: 0, spin: 0, skill: o.skill || 0, role: o.role || '',
        turnMul: o.skill != null && o.slot == null ? 0.62 + 0.45 * o.skill : 1,
        ai: null, tw: 0, lastHitBy: 0, lastHitT: 0,
        missiles: sp.missiles || 0, mcd: 0, mreg: 0, flares: sp.flares || 0, fcd: 0, freg: 0, breg: 0,
        lock: 0, lockT: 0, warn: false, warnD: 1e9, fuel: 1, ab: false, power: 0, armor: 0,
      };
      if (p.slot >= 0) { p.paint = this.cfg.players[p.slot].paint; this.flown.set(p.id, p.slot); }
      this.planes.push(p);
      for (const m of [this.flown, this.leads]) if (m.size > 40) for (const id of m.keys()) { if (m.size <= 40) break; if (!this.planeById(id)) m.delete(id); } // dávno zničené letouny už nikoho nezasáhnou
      return p;
    }

    planeById(id) { for (const p of this.planes) if (p.id === id) return p; return null; }
    // který hráč letoun řídí nebo řídil (raketa může zasáhnout, až když už má nový); -1 = žádný
    pilotSlot(id) { return this.flown.has(id) ? this.flown.get(id) : -1; }
    humanPlane(slot) { const s = this.slots[slot]; return s ? this.planeById(s.pid) : null; }

    event(k, x, y, s, extra) {
      const e = Object.assign({ k, x, y, s: s || 1 }, extra);
      this.events.push(e);
      if ((this.cfg.online || this.taped) && this.netEvents.length < MAX_NET) this.netEvents.push(e); // bez odběru (hostitel nechal otevřený výsledek) fronta neroste
    }
    // Zničený letoun, cíl nebo stavba: podle téhle události najde záběr po konci hry, co ji rozhodlo (replay.js), a HUD vypíše, kdo koho dostal.
    // more u letounu: to = komu se sestřel počítá, wing = dostal ho jeho wingman, end = rozhodl souboj
    blow(on, o, owner, more) { if (!this.over) this.event('blow', o.x, o.y, 1, Object.assign({ on, id: o.id, by: owner || 0, side: o.side, who: on === 'plane' ? o.slot : -1 }, more)); }

    // ------------------------------------------------------------
    step(dt, inputs) {
      if (this.cfg.remote) return;
      this.t += dt;
      this.stepClouds();
      this.stepWaves(dt);
      if (this.mode === 'versus' && !this.over) this.stepDuelWings(dt);
      if (this.training) this.training.update(dt, inputs[0] || EMPTY);
      this.assignAttackers(dt);
      for (const p of this.planes) {
        p.warn = false;
        p.warnD = 1e9;
      }
      for (const m of this.missiles) {
        if (!m.tgt) continue;
        const q = this.planeById(m.tgt);
        if (q) { q.warn = true; q.warnD = Math.min(q.warnD, Math.hypot(dx(m.x, q.x), q.y - m.y)); }
      }
      for (const p of this.planes) {
        if (p.st === 'gone') continue;
        let inp;
        if (p.slot >= 0) inp = inputs[p.slot] || EMPTY;
        else {
          inp = DF.botControl(this, p, dt);
          if (this.truce) { inp.fire = inp.bomb = inp.missile = false; inp.ace = 0; }
        }
        this.stepPlane(p, inp, dt);
      }
      this.stepBullets(dt);
      this.stepBombs(dt);
      this.stepMissiles(dt);
      this.stepFlares(dt);
      this.stepSmokes(dt);
      this.stepTurrets(dt);
      this.stepPickups(dt);
      this.stepTargets(dt);
      for (const b of this.bases) if (b.hitT > 0) b.hitT -= dt;
      this.collidePlanes(dt);
      if (this.levelDef && this.levelDef.city) { this.cityHome(); this.stepLeavers(); }
      this.stepGoals(dt);
      if (this.cfg.front && !this.over) this.stepFront(dt);
      if (this.survival && !this.over) this.survivalClears(); // ještě před prohrou: bonus může přinést letoun navíc
      this.stepSlots(dt);
      // úklid
      if (this.planes.some((p) => p.st === 'gone')) this.planes = this.planes.filter((p) => p.st !== 'gone' || p.slot >= 0 && this.slots[p.slot].pid === p.id);
      this.turrets = this.turrets.filter((t) => t.hp > 0);
      this.checkOver(dt);
    }

    stepPlane(p, inp, dt) {
      const sp = PLANES[p.type];
      if (p.hitT > 0) p.hitT -= dt;
      if (p.inv > 0) p.inv -= dt;
      p.power = Math.max(0, p.power - dt); p.armor = Math.max(0, p.armor - dt);
      if (p.st === 'wreck') {
        p.ab = false;
        p.vy += 340 * dt;
        p.vx *= 1 - 0.1 * dt;
        p.x = wrapX(p.x + p.vx * dt);
        p.y += p.vy * dt;
        p.a += p.spin * dt;
        if (p.y >= terrain(p.x) - 4) {
          p.y = terrain(p.x);
          this.event('boom', p.x, p.y, sp.cls === 'bomber' ? 2.2 : 1.4);
          p.st = 'gone';
        }
        return;
      }
      const bomber = sp.cls === 'bomber';
      // rotační ovládání (jen hráč): turn +1 = proti směru hodinek na obrazovce, nezávisle na převratu
      const rotCtl = p.slot >= 0 && !!inp.rot && !bomber;
      let pitch = clamp(inp.pitch || 0, -1, 1);
      let turn = clamp(inp.turn || 0, -1, 1);
      let thrIn = inp.thr || 0;
      const sf = clamp(0.4 + 0.6 * (p.v / sp.vmax), 0.4, 1);
      // poškozený letoun hůř poslouchá
      const dmgK = clamp(p.hp / p.maxhp, 0, 1);
      const ctlMul = p.turnMul * (0.55 + 0.45 * dmgK);

      // manévry es: autopilot přepíše řízení
      this.stepAce(p, inp, dt);
      if (p.man) {
        const m = p.man;
        if (m.k === 1 || m.k === 2) { // přemet / obrat: plná rychlost otáčení „nos nahoru“
          turn = m.dir; pitch = 0; thrIn = 1;
        } else if (m.k === 4) { // výkrut: rychlé kličkování
          turn = Math.sin(m.t * 15) * 0.8; pitch = 0;
        }
      }
      const steer = rotCtl || p.man ? turn : pitch; // pro pomoc u země: hráč právě nic nedělá?
      p.thr = clamp(p.thr + thrIn * 0.9 * dt, 0, 1);
      if (rotCtl || (p.man && p.man.k !== 3)) p.a = wrapAngle(p.a - turn * sp.turn * sf * dt * ctlMul * (p.man ? 1.15 : 1));
      else p.a = wrapAngle(p.a - p.f * pitch * sp.turn * sf * dt * ctlMul);
      if (p.man && (p.man.k === 1 || p.man.k === 2)) this.trackAce(p, turn * sp.turn * sf * dt * ctlMul * 1.15);
      // těžce poškozený letoun: nos padá k zemi a kymácí se
      if (dmgK < 0.4 && !bomber) {
        const k = (0.4 - dmgK) / 0.4;
        p.a = wrapAngle(p.a + clamp(wrapAngle(Math.PI / 2 - p.a), -1, 1) * k * 0.35 * dt + Math.sin(this.t * 7 + p.id) * k * 0.5 * dt);
      }
      p.flipCd -= dt;
      if (bomber) {
        p.f = Math.cos(p.a) >= 0 ? 1 : -1;
      } else if (rotCtl || p.man) {
        // převrat je jen vizuální (kola dolů) – řízení na něm nezávisí; během přemetu se nepřevrací
        const inverted = Math.cos(p.a) * p.f;
        const looping = p.man && (p.man.k === 1 || (p.man.k === 2 && p.man.acc < Math.PI - 0.3));
        if (!looping && inverted < -0.2 && p.flipCd <= 0) { p.f = -p.f; p.flipCd = 0.35; }
      } else {
        // jak dlouho je náklon puštěný – automatický převrat hráče až po chvíli,
        // aby krátké puštění klávesy uprostřed přemetu nezměnilo smysl ovládání
        if (Math.abs(pitch) < 0.05) p.relT = (p.relT || 0) + dt; else p.relT = 0;
        const inverted = Math.cos(p.a) * p.f;
        let autoFlip;
        if (p.slot < 0) autoFlip = Math.abs(pitch) < 0.05 && inverted < -0.25; // boti jako dřív
        else autoFlip = this.assist && p.relT >= 0.4 && inverted < -0.5; // hráč: puštěno ≥ 0,4 s a zhruba vodorovně vzhůru nohama
        const wantFlip = inp.flip || autoFlip;
        if (wantFlip && p.flipCd <= 0) {
          p.f = -p.f; p.flipCd = 0.28;
          if (p.slot >= 0) this.event('flip', p.x, p.y, 1, { slot: p.slot, auto: !inp.flip });
        }
      }
      p.fs += (p.f - p.fs) * Math.min(1, dt * 14);

      // přídavné spalování
      if (p.fuel <= 0.02) p.dry = true; else if (p.fuel > AB_AGAIN) p.dry = false; // po vyčerpání nejdřív počkat, jinak by jen poblikávalo
      p.ab = !!(sp.ab && inp.ab && !p.dry);
      if (p.ab) p.fuel = Math.max(0, p.fuel - dt * 0.22);
      else p.fuel = Math.min(1, p.fuel + dt * 0.09);

      const target = p.ab ? sp.vmax * 1.35 : sp.vmin + (sp.vmax - sp.vmin) * p.thr;
      p.v += (target - p.v) * (p.ab ? 1.1 : 0.55) * dt + (inp.wide ? 0 : G * Math.sin(p.a) * dt); // wide = široká otočka bombardéru bez ztráty rychlosti
      p.v = clamp(p.v, 25, sp.vmax * 1.5);
      let sink = 0;
      p.stalled = false;
      if (p.v < sp.stall && !inp.wide) {
        const k = (sp.stall - p.v) / sp.stall;
        sink = k * 260;
        const diff = wrapAngle(Math.PI / 2 - p.a);
        p.a = wrapAngle(p.a + clamp(diff, -1, 1) * (1.0 + k * 2.5) * dt);
        p.stalled = true;
      }
      // pomoc při přiblížení k zemi
      const gy = terrain(p.x);
      if (p.slot >= 0 && this.assist && Math.abs(steer) < 0.05 && p.y > gy - (sp.jet ? 160 : 110) && Math.sin(p.a) > 0.1) {
        p.a = wrapAngle(p.a - p.f * 1.9 * dt);
      }
      if (p.y < CEIL) { // strop
        p.y = CEIL;
        p.a = wrapAngle(p.a + clamp(wrapAngle(Math.PI / 2 - p.a), -1, 1) * 2 * dt);
        p.v *= 1 - 0.8 * dt;
      }
      p.vx = Math.cos(p.a) * p.v;
      p.vy = Math.sin(p.a) * p.v + sink;
      p.x = wrapX(p.x + p.vx * dt);
      p.y += p.vy * dt;
      if (p.y > terrain(p.x) - 6) { // náraz do země
        if (this.truce && p.st === 'fly') { p.y = terrain(p.x) - 10; p.a = Math.cos(p.a) >= 0 ? -0.5 : -Math.PI + 0.5; p.v = Math.max(p.v, sp.stall * 1.3); return; } // pod výsledkem už nikdo nehavaruje
        p.y = terrain(p.x);
        this.killPlane(p, 0, true);
        this.event('boom', p.x, p.y, bomber ? 2.4 : 1.5);
        p.st = 'gone';
        return;
      }
      // střelba
      p.cd -= dt;
      p.bcd -= dt;
      p.mcd -= dt;
      p.fcd -= dt;
      p.ammo = Math.min(MAX_AMMO, p.ammo + 5 * dt);
      // pomalé doplňování bomb, raket a světlic
      if (sp.bombs && p.bombs < sp.bombs) { p.breg += dt; if (p.breg >= BOMB_REGEN) { p.breg = 0; p.bombs++; } } else p.breg = 0;
      if (sp.missiles && p.missiles < sp.missiles) { p.mreg += dt; if (p.mreg >= MISSILE_REGEN) { p.mreg = 0; p.missiles++; } } else p.mreg = 0;
      if (sp.flares && p.flares < sp.flares) { p.freg += dt; if (p.freg >= FLARE_REGEN) { p.freg = 0; p.flares++; } } else p.freg = 0;

      if (inp.flare && sp.flares && p.flares > 0 && p.fcd <= 0) this.dropFlares(p);

      if (!bomber) {
        const muzzle = sp.muzzle || 650;
        if (inp.fire && p.cd <= 1e-6 && p.ammo >= 1) {
          p.cd = Math.max(p.cd, -dt) + sp.fire; // zbytek kroku se neztrácí: kadence nezávisí na obnovovací frekvenci
          p.ammo -= sp.jet ? 0.8 : 1;
          const ang = p.a + (this.rand() - 0.5) * 0.04;
          this.shoot(p, p.x + Math.cos(p.a) * sp.len * 0.45, p.y + Math.sin(p.a) * sp.len * 0.45, ang, muzzle, p.vx, p.vy, SHOT_LIFE, (p.dmgMul || 1) * (p.power > 0 ? 2 : 1));
          this.event('shot', p.x, p.y, 1, { id: p.id });
        }
        if (inp.bomb && p.bombs > 0 && p.bcd <= 0) {
          p.bcd = 0.45;
          p.bombs--;
          this.bombs.push({ x: p.x, y: p.y + 8, vx: p.vx * 0.9, vy: p.vy * 0.5 + 30, side: p.side, owner: p.id });
          this.event('bomb', p.x, p.y, 1, { slot: p.slot });
        }
        if (sp.missiles) {
          this.updateLock(p, dt);
          if (inp.missile && p.missiles > 0 && p.mcd <= 0) this.fireMissile(p);
        }
      } else {
        if (inp.bomb && p.bcd <= 0 && p.load > 0) { // nálet na základnu: série pum
          p.bcd = 0.3; p.load--;
          this.bombs.push({ x: p.x, y: p.y + 14, vx: p.vx * 0.9, vy: 30, side: p.side, owner: p.id });
          this.event('bomb', p.x, p.y);
        }
        this.bomberGun(p, dt);
      }
    }

    // ------------------------------------------------------------ esa: speciální manévry
    // 1 přemet, 2 obrat (Immelmann), 3 kouřová clona, 4 výkrut
    stepAce(p, inp, dt) {
      const cds = p.aceCd || (p.aceCd = [0, 0, 0, 0, 0]);
      for (let k = 1; k <= 4; k++) if (cds[k] > 0) cds[k] = Math.max(0, cds[k] - dt);
      if (p.evade > 0) p.evade -= dt;
      const k = inp.ace | 0;
      if (k >= 1 && k <= 4 && !p.man && cds[k] <= 0 && PLANES[p.type].cls !== 'bomber') {
        cds[k] = ACE_CD[k] * (p.trait === 'acro' ? 0.5 : 1);
        p.man = { k, t: 0, acc: 0, dir: p.f, puff: 0 };
        if (k === 4) p.evade = 0.9;
        if (k === 3) {
          // moderní éra: s kouřem i klamné cíle (chaff) – rakety ztratí zámek
          if (this.era === 3) for (const m of this.missiles) if (m.tgt === p.id && this.rand() < 0.75) m.tgt = 0;
        }
        this.event('ace', p.x, p.y, 1, { slot: p.slot, ace: k, id: p.id });
      }
      const m = p.man;
      if (!m) return;
      m.t += dt;
      if (m.k === 1 || m.k === 2) {
        // nebezpečí nárazu do země – manévr přerušit
        if (terrain(p.x) - p.y < 150 && Math.sin(p.a) > 0.25) p.man = null;
        else if (m.acc >= (m.k === 1 ? Math.PI * 2 - 0.12 : Math.PI) || m.t > 4.5) p.man = null;
      } else if (m.k === 3) {
        m.puff -= dt;
        if (m.puff <= 0) {
          m.puff = 0.07;
          this.smokes.push({ id: this.nextId++, x: wrapX(p.x - Math.cos(p.a) * 22), y: p.y - Math.sin(p.a) * 22, vx: p.vx * 0.15, vy: p.vy * 0.15, r: 30, life: 7, side: p.side });
        }
        if (m.t > 1.3) p.man = null;
      } else if (m.k === 4) {
        if (m.t > 0.9) p.man = null;
      }
    }

    trackAce(p, d) { if (p.man) p.man.acc += Math.abs(d); }

    stepSmokes(dt) {
      for (const s of this.smokes) {
        s.life -= dt;
        s.r = Math.min(120, s.r + 45 * dt);
        s.vx *= 1 - 0.8 * dt; s.vy = s.vy * (1 - 0.8 * dt) - 4 * dt;
        s.x = wrapX(s.x + s.vx * dt); s.y += s.vy * dt;
      }
      if (this.smokes.length) this.smokes = this.smokes.filter((s) => s.life > 0);
    }

    // zakrývá kouř výhled z bodu A na bod B?
    smokeBlocks(ax, ay, bx, by) {
      if (!this.smokes.length) return false;
      const vx = dx(ax, bx), vy = by - ay;
      const L2 = vx * vx + vy * vy || 1;
      for (const s of this.smokes) {
        if (s.life < 1) continue;
        const sx = dx(ax, s.x), sy = s.y - ay;
        const t = clamp((sx * vx + sy * vy) / L2, 0, 1);
        const ex = sx - vx * t, ey = sy - vy * t;
        if (ex * ex + ey * ey < s.r * s.r * 0.6) return true;
      }
      return false;
    }

    // ------------------------------------------------------------ skóre
    // (x, y) = místo zničeného cíle, kde se ukážou získané body
    addScore(ownerId, pts, kill, x, y) {
      if (this.over) return;
      const slot = this.pilotSlot(ownerId);
      if (slot < 0) return;
      if (this.mode !== 'bots') { this.event('score', x, y, 1, { slot, pts: 0, mult: 1 }); return; }
      const sl = this.slots[slot];
      this.event('score', x, y, 1, { slot, pts, mult: sl.mult });
      sl.score += Math.round(pts * sl.mult);
      if (kill) sl.mult = Math.min(5, sl.mult + 1);
      this.extraLife(slot, this.humanPlane(slot) || { x, y });
    }

    // letoun navíc za každých 5000 bodů; ve dvou se body i letouny počítají společně
    extraLife(slot, at) {
      while (this.slots.reduce((n, q) => n + q.score, 0) >= this.nextLife) { this.nextLife += LIFE_EVERY; for (const q of this.slots) q.lives++; this.event('life', at.x || 0, at.y || 0, 1, { slot }); }
    }

    // ------------------------------------------------------------ rakety a světlice
    updateLock(p, dt) {
      let best = null, ba = LOCK_CONE;
      for (const q of this.planes) {
        if (q.st !== 'fly' || q.side === p.side || q.inv > 0) continue;
        const rx = dx(p.x, q.x), ry = q.y - p.y;
        const d = Math.hypot(rx, ry);
        if (d > LOCK_RANGE || d < 60 || this.sightBlocked(p.x, p.y, q.x, q.y)) continue; // za kouřem a v mraku nejde zaměřit
        const off = Math.abs(wrapAngle(Math.atan2(ry, rx) - p.a));
        if (off < ba) { ba = off; best = q; }
      }
      if (!best) { p.lock = 0; p.lockT = 0; return; }
      if (best.id === p.lock) p.lockT += dt;
      else { p.lock = best.id; p.lockT = 0; }
    }

    fireMissile(p) {
      p.mcd = 0.6;
      p.missiles--;
      const locked = p.lock && p.lockT >= LOCK_TIME;
      // raketa se odpojí pod letadlem
      const nx = -Math.sin(p.a) * p.f, ny = Math.cos(p.a) * p.f;
      const m = {
        id: this.nextId++, x: wrapX(p.x + nx * 8), y: p.y + ny * 8, a: p.a, v: p.v + 40,
        tgt: locked ? p.lock : 0, flare: 0, life: MISSILE_LIFE, side: p.side, owner: p.id,
        turn: MISSILE_TURN, vmax: MISSILE_SPEED, arm: 0.25,
      };
      this.missiles.push(m);
      this.event('missile', p.x, p.y, 1, { id: p.id, slot: p.slot });
    }

    launchSam(t, target) {
      const ang = -Math.PI / 2 + clamp(dx(t.x, target.x) / 1500, -0.7, 0.7);
      this.missiles.push({
        id: this.nextId++, x: t.x, y: t.y - 18, a: ang, v: 200, tgt: target.id, flare: 0,
        life: 7, side: t.side, owner: 0, turn: 2.5 + t.skill * 0.6, vmax: 1000, arm: 0.4, sam: true,
      });
      this.event('missile', t.x, t.y - 18, 1, { id: 0 });
    }

    dropFlares(p) {
      p.fcd = 0.9;
      p.flares--;
      for (let i = 0; i < 3; i++) {
        const sx = (this.rand() - 0.5) * 120, sy = 30 + this.rand() * 70;
        this.flares.push({
          id: this.nextId++, x: p.x - Math.cos(p.a) * 20, y: p.y - Math.sin(p.a) * 20,
          vx: p.vx * 0.35 + sx, vy: p.vy * 0.35 + sy, life: 2.6 + this.rand() * 0.6, side: p.side, tried: {},
        });
      }
      this.event('flare', p.x, p.y, 1, { id: p.id, slot: p.slot });
    }

    stepFlares(dt) {
      for (const f of this.flares) {
        f.life -= dt;
        f.vx *= 1 - 1.2 * dt; f.vy += 140 * dt; f.vy *= 1 - 0.6 * dt;
        f.x = wrapX(f.x + f.vx * dt); f.y += f.vy * dt;
        if (f.y > terrain(f.x)) f.life = 0;
      }
      this.flares = this.flares.filter((f) => f.life > 0);
    }

    stepMissiles(dt) {
      for (const m of this.missiles) {
        m.life -= dt;
        m.arm -= dt;
        m.v += (m.vmax - m.v) * 1.6 * dt;
        // světlice – každou novou v zorném poli hlavice zkusí jednou
        for (const f of this.flares) {
          if (f.side === m.side || f.tried[m.id]) continue;
          const rx = dx(m.x, f.x), ry = f.y - m.y, d = Math.hypot(rx, ry);
          if (d > 1100) continue;
          if (Math.abs(wrapAngle(Math.atan2(ry, rx) - m.a)) > 0.7) continue;
          f.tried[m.id] = true;
          if (m.tgt && this.rand() < FLARE_CHANCE) { m.tgt = 0; m.flare = f.id; }
        }
        // navádění
        let tx = null, ty = 0, tvx = 0, tvy = 0;
        if (m.tgt) {
          const q = this.planeById(m.tgt);
          if (q && q.st === 'fly' && !this.cloudBlocks(m.x, m.y, q.x, q.y)) { tx = q.x; ty = q.y; tvx = q.vx; tvy = q.vy; } else m.tgt = 0;
        } else if (m.flare) {
          const f = this.flares.find((ff) => ff.id === m.flare);
          if (f) { tx = f.x; ty = f.y; tvx = f.vx; tvy = f.vy; } else m.flare = 0;
        }
        if (tx != null) {
          const rx = dx(m.x, tx), ry = ty - m.y;
          const d = Math.hypot(rx, ry);
          const tgo = d / Math.max(300, m.v);
          const want = Math.atan2(ry + tvy * tgo * 0.7, rx + tvx * tgo * 0.7);
          const err = wrapAngle(want - m.a);
          if (Math.abs(wrapAngle(Math.atan2(ry, rx) - m.a)) > SEEKER_GIMBAL && m.arm < 0) { m.tgt = 0; m.flare = 0; } // cíl utekl z hlavice
          else m.a = wrapAngle(m.a + clamp(err, -m.turn * dt, m.turn * dt));
          if (m.flare && d < 30) { m.dead = true; this.event('boom', m.x, m.y, 0.6); continue; }
        }
        m.x = wrapX(m.x + Math.cos(m.a) * m.v * dt);
        m.y += Math.sin(m.a) * m.v * dt;
        if (m.y > terrain(m.x) - 2) { this.detonate(m, true); continue; }
        if (m.life <= 0) { this.detonate(m, false); continue; }
        if (m.arm > 0) continue;
        const mvx = Math.cos(m.a) * m.v, mvy = Math.sin(m.a) * m.v;
        for (const p of this.planes) {
          if (p.st !== 'fly' || p.side === m.side) continue;
          const r = PLANES[p.type].r + (p.id === m.tgt ? 18 : 6);
          const ex = dx(p.x, m.x), ey = m.y - p.y;
          const mx = (mvx - p.vx) * dt, my = (mvy - p.vy) * dt;
          if (Math.abs(ex) - Math.abs(mx) > r || Math.abs(ey) - Math.abs(my) > r) continue;
          if (sweptHit(ex, ey, mx, my, r)) { this.detonate(m, false); break; }
        }
        if (m.dead) continue;
        for (const b of this.bases) {
          if (b.dead || b.side === m.side) continue;
          if (Math.abs(dx(b.x, m.x)) < b.w / 2 && m.y > b.y - b.h) { this.detonate(m, true); break; }
        }
        if (m.dead) continue;
        for (const u of this.turrets) if (u.kind === 'engine' && u.hp > 0 && u.side !== m.side && Math.hypot(dx(u.x, m.x), u.y - 8 - m.y) < 28) { this.detonate(m, true); break; }
        if (m.dead) continue;
        for (const t of this.targets) if (!t.dead && t.side !== m.side && this.hitTarget(t, m.x, m.y, 6)) { this.detonate(m, true); break; }
      }
      this.missiles = this.missiles.filter((m) => !m.dead);
    }

    detonate(m, ground) {
      m.dead = true;
      this.event('boom', m.x, m.y, ground ? 1.3 : 1.0);
      for (const p of this.planes) {
        if (p.st !== 'fly' || p.side === m.side) continue;
        const d = Math.hypot(dx(m.x, p.x), p.y - m.y);
        if (d < MISSILE_RADIUS) this.damage(p, MISSILE_DMG * (1 - 0.6 * d / MISSILE_RADIUS), m.owner, 'missile');
      }
      if (!this.training) this.groundBlast(m.x, m.y, 90, 14, 6, m.side, m.owner); // ve výcviku má cíl zničit puma
    }

    // výbuch u země: poškození základen a děl
    groundBlast(x, y, radius, baseDmg, turretDmg, side, owner) {
      for (const b of this.bases) {
        if (b.dead || b.side === side) continue;
        const ddx = Math.max(0, Math.abs(dx(x, b.x)) - b.w / 2);
        const ddy = Math.max(0, (b.y - b.h) - y);
        const d = Math.hypot(ddx, ddy);
        if (d < radius) this.damageBase(b, baseDmg * (1 - 0.5 * d / radius), owner);
      }
      for (const t of this.targets) {
        if (t.dead || t.side === side) continue;
        if (this.hitTarget(t, x, y, radius * 0.6)) this.damageTarget(t, baseDmg * (t.kind === 'airship' ? 1.4 : t.dir ? 1.1 : 1), owner);
      }
      for (const t of this.turrets) {
        if (t.side === side || t.hp <= 0) continue;
        if (Math.abs(dx(x, t.x)) < radius * 0.8 && Math.abs(t.y - y) < radius * 0.8) {
          if (this.truce) continue;
          t.hp -= turretDmg;
          if (t.hp <= 0) this.gunDown(t, owner, 1.4);
        }
      }
    }

    // zničené dělo nebo motor obra
    gunDown(t, owner, size) {
      const engine = t.kind === 'engine', giant = engine && this.targets.find((q) => q.id === t.follow);
      if (giant && owner) giant.downBy = owner; // komu se připíše pád obra bez motorů
      this.event('boom', t.x, t.y, engine ? 1.7 : size);
      this.creditKill(owner, engine ? PTS.engine : PTS.turret, t.x, t.y);
    }

    damageBase(b, amt, owner) {
      if (b.dead || b.fixed || this.truce) return;
      // bez doprovázeného bombardéru zbývá celá práce na hráče: jeho zásahy pak základně ublíží víc
      if (!b.home && this.goals.some((q) => q.k === 'escort' && q.st === 'lost')) amt *= ALONE;
      b.hp -= amt;
      b.hitT = 0.25;
      if (b.hp <= 0) {
        b.hp = 0; b.dead = true;
        this.event('boom', b.x, b.y - 10, 2.6);
        this.event('baseDown', b.x, b.y, 1, { kind: b.kind });
        this.blow('base', b, owner);
        if (!b.home) this.creditKill(owner, PTS.base, b.x, b.y - b.h);
        if (b.supply) this.event('depot', b.x, b.y - 40, 1, { ok: b.home ? 0 : 1 });
      }
    }

    shoot(p, x, y, ang, speed, vx, vy, life, dmg) {
      if (p.slot >= 0 && !this.over) this.slots[p.slot].shots++; // po skončení hry už se do medailí nepočítá
      this.bullets.push({
        x, y, vx: Math.cos(ang) * speed + vx, vy: Math.sin(ang) * speed + vy,
        life, side: p.side, owner: p.id, dmg, hot: p.power > 0,
      });
    }

    bomberGun(p, dt) {
      if (this.truce) return;
      const sp = PLANES[p.type];
      const muzzle = sp.muzzle ? sp.muzzle * 0.9 : 620;
      let best = null, bd = sp.jet ? 800 : 560;
      for (const q of this.planes) {
        if (q.st !== 'fly' || q.side === p.side) continue;
        const d = Math.hypot(dx(p.x, q.x), q.y - p.y);
        if (q.y - p.y > Math.abs(dx(p.x, q.x)) * 0.8) continue; // pod břichem je střelec slepý
        if (d < bd && !this.sightBlocked(p.x, p.y, q.x, q.y)) { bd = d; best = q; }
      }
      if (best && p.cd <= 0) {
        p.cd = sp.fire * 1.6 * (this.mode === 'bots' && p.side !== this.slots[0].side ? this.diff.flak : 1);
        const tx = dx(p.x, best.x) + best.vx * bd / muzzle, ty = best.y - p.y + best.vy * bd / muzzle;
        const ang = Math.atan2(ty, tx) + (this.rand() - 0.5) * (0.2 - p.skill * 0.12);
        this.shoot(p, p.x, p.y, ang, muzzle, p.vx * 0.5, p.vy * 0.5, 0.9, 0.8);
        this.event('shot', p.x, p.y, 0.7, { id: p.id });
      }
    }

    // zásah střelou: a = směr letu střely (jiskry létají proti němu), slot = kdo trefil, on = zasažené letadlo
    hitEvent(b, on) {
      const slot = b.owner ? this.pilotSlot(b.owner) : -1;
      if (slot >= 0 && !this.over) this.slots[slot].hits++;
      this.event('hit', b.x, b.y, 1, { a: roundTo(Math.atan2(b.vy, b.vx), 2), slot, on: on || 0 });
    }

    stepBullets(dt) {
      const bl = this.bullets;
      for (const b of bl) {
        b.life -= dt;
        b.x = wrapX(b.x + b.vx * dt);
        b.y += b.vy * dt;
        if (b.life <= 0) { if (b.flak && this.era < 3) this.event('burst', b.x, b.y); continue; } // granát flaku vybuchne na konci dráhy
        if (b.y > terrain(b.x)) { b.life = 0; this.event('dust', b.x, b.y); continue; }
        for (const p of this.planes) {
          if (p.st !== 'fly' || p.side === b.side || b.evaded === p.id) continue;
          const r = PLANES[p.type].r + 3;
          const ex = dx(p.x, b.x), ey = b.y - p.y;
          const mx = (b.vx - p.vx) * dt, my = (b.vy - p.vy) * dt; // pohyb střely vůči letadlu za krok
          if (Math.abs(ex) - Math.abs(mx) > r || Math.abs(ey) - Math.abs(my) > r) continue; // rychlé vyřazení
          if (sweptHit(ex, ey, mx, my, r)) {
            if (p.evade > 0 && !b.tried) { b.tried = true; if (this.rand() < 0.6) { b.evaded = p.id; continue; } } // výkrut
            b.life = 0;
            this.damage(p, b.dmg, b.owner, 'gun');
            this.hitEvent(b, p.id);
            break;
          }
        }
        if (b.life <= 0) continue;
        for (const t of this.turrets) {
          if (t.side === b.side || t.hp <= 0) continue;
          const ex = dx(t.x, b.x), ey = b.y - (t.y - 8), r = t.kind === 'engine' ? 25 : 20;
          if (Math.abs(ex) > r + Math.abs(b.vx * dt) || Math.abs(ey) > r + Math.abs(b.vy * dt)) continue;
          if (sweptHit(ex, ey, b.vx * dt, b.vy * dt, r)) {
            b.life = 0; t.hp -= b.dmg; this.hitEvent(b);
            if (t.hp <= 0) this.gunDown(t, b.owner, 1.2);
            break;
          }
        }
        if (b.life <= 0) continue;
        for (const s of this.bases) {
          if (s.dead || s.side === b.side) continue;
          if (Math.abs(dx(s.x, b.x)) < s.w / 2 && b.y > s.y - s.h) {
            b.life = 0; this.hitEvent(b);
            if (!s.home && !this.training) this.damageBase(s, b.dmg * 0.35, b.owner); // naši základnu ohrozí jen pumy
            break;
          }
        }
        if (b.life <= 0 || b.owner === 0) continue;
        for (const t of this.targets) {
          if (t.dead || t.side === b.side) continue;
          if (this.hitTarget(t, b.x, b.y, 2)) {
            b.life = 0; this.hitEvent(b);
            // pancíř obra střely nepustí, ale otřes poškodí nejbližší motor
            const engine = t.kind === 'giant' && this.nearEngine(t, b.x, b.y);
            if (engine) { engine.hp -= b.dmg * 0.5; if (engine.hp <= 0) this.gunDown(engine, b.owner); break; }
            this.damageTarget(t, b.dmg * (t.kind === 'balloon' ? 1.6 : this.isVehicle(t) ? DF.VEHICLES[t.kind].gun : t.dir ? 0.4 : 0.8), b.owner);
            break;
          }
        }
      }
      this.bullets = bl.filter((b) => b.life > 0);
    }

    stepBombs(dt) {
      for (const b of this.bombs) {
        b.vy += 380 * dt;
        b.x = wrapX(b.x + b.vx * dt);
        b.y += b.vy * dt;
        let boom = b.y > terrain(b.x) - 2;
        if (!boom) {
          for (const p of this.planes) {
            if (p.st === 'fly' && p.side !== b.side && Math.hypot(dx(b.x, p.x), p.y - b.y) < PLANES[p.type].r + 6) { boom = true; break; }
          }
        }
        if (!boom) {
          for (const s of this.bases) {
            if (!s.dead && s.side !== b.side && Math.abs(dx(s.x, b.x)) < s.w / 2 && b.y > s.y - s.h) { boom = true; break; }
          }
        }
        if (!boom) for (const t of this.targets) if (!t.dead && t.side !== b.side && this.hitTarget(t, b.x, b.y, 4)) { boom = true; break; }
        if (boom) {
          b.dead = true;
          this.event('boom', b.x, b.y, 1.8);
          for (const p of this.planes) {
            if (p.st !== 'fly' || p.side === b.side) continue;
            const d = Math.hypot(dx(b.x, p.x), p.y - b.y);
            if (d < 95) this.damage(p, 16 * (1 - d / 160), b.owner, 'bomb');
          }
          this.groundBlast(b.x, b.y, 80, 24 * (b.blast || 1), 10, b.side, b.owner);
        }
      }
      this.bombs = this.bombs.filter((b) => !b.dead);
    }

    stepTurrets(dt) {
      if (this.truce) return;
      for (const t of this.turrets) {
        if (t.kind === 'engine' || t.hp <= 0) continue;
        t.cd -= dt;
        const sam = t.kind === 'sam';
        const slow = this.mode === 'bots' && t.side !== this.slots[0].side ? this.diff.flak : 1; // lehčí obtížnost: děla střílejí řidčeji
        let best = null, bd = sam ? SAM_RANGE : t.kind === 'mg' ? 850 : t.kind === 'aaa' ? 1300 : 1150;
        for (const p of this.planes) {
          if (p.st !== 'fly' || p.side === t.side || p.inv > 0) continue;
          const d = Math.hypot(dx(t.x, p.x), p.y - t.y);
          if (sam && terrain(p.x) - p.y < 120) continue; // nízko letící cíl SAM nevidí
          if (this.sightBlocked(t.x, t.y - 12, p.x, p.y)) continue; // za kouřovou clonou nebo v mraku
          if (d < bd && !this.hullBlocks(t, p)) { bd = d; best = p; }
        }
        if (!best) continue;
        if (sam) {
          t.ang = Math.atan2(best.y - t.y, dx(t.x, best.x));
          if (t.cd <= 0) {
            const busy = this.missiles.some((m) => m.sam && m.tgt === best.id);
            if (!busy) { this.launchSam(t, best); t.cd = (7 - t.skill * 2.5 + this.rand() * 2) * slow; }
          }
          continue;
        }
        const speed = t.kind === 'mg' ? 600 : t.kind === 'aaa' ? 900 : 520;
        const flight = bd / speed;
        const tx = dx(t.x, best.x) + best.vx * flight;
        const ty = best.y - t.y + best.vy * flight;
        t.ang = Math.atan2(ty, tx);
        if (t.cd <= 0) {
          const ang = t.ang + (this.rand() - 0.5) * (0.35 - t.skill * 0.22);
          const my = t.hull ? t.y : t.y - 12;
          if (this.hullBlocks(t, { x: wrapX(t.x + Math.cos(ang) * 420), y: t.y + Math.sin(ang) * 420 })) { t.cd = 0.1; continue; } // předsazená rána by šla skrz trup
          if (t.kind === 'mg') {
            t.cd = (0.22 + (1 - t.skill) * 0.25) * slow;
            this.bullets.push({ x: t.x, y: my, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, life: 1.4, side: t.side, owner: 0, dmg: 0.6 });
            this.event('shot', t.x, my, 0.6, { id: 0 });
          } else {
            t.cd = ((t.kind === 'aaa' ? 0.32 : 0.55) + (1 - t.skill) * 0.5) * slow;
            this.bullets.push({ x: t.x, y: t.y - 14, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, life: t.kind === 'aaa' ? 1.6 : 2.2, side: t.side, owner: 0, dmg: t.kind === 'aaa' ? 1.4 : 1.2, flak: true });
            this.event('flak', t.x, t.y - 14);
          }
        }
      }
    }

    // ------------------------------------------------------------ bonusy na padáku
    stepPickups(dt) {
      this.pickT -= dt;
      if (this.pickT <= 0 && !this.over && !this.training) {
        this.pickT = 20 + this.rand() * 12;
        const humans = this.slots.map((s, i) => this.humanPlane(i)).filter((p) => p && p.st === 'fly');
        if (humans.length && this.pickups.length < 2) {
          const h = humans[Math.floor(this.rand() * humans.length)];
          const kinds = PICKUP_KINDS[this.era];
          const x = wrapX(h.x + (this.rand() - 0.5) * 1800);
          this.pickups.push({ id: this.nextId++, x, y: -1300 - this.rand() * 500, vy: 55, kind: kinds[Math.floor(this.rand() * kinds.length)], land: 0 });
        }
      }
      for (const k of this.pickups) {
        const gy = terrain(k.x);
        if (k.y < gy - 9) { k.y += k.vy * dt; k.x = wrapX(k.x + Math.sin(this.t * 0.8 + k.id) * 12 * dt); }
        else { k.y = gy - 9; k.land += dt; if (k.land > 12) k.dead = true; }
        for (const p of this.planes) {
          if (p.st !== 'fly' || p.slot < 0) continue;
          const r = PLANES[p.type].r + 24;
          if (Math.abs(dx(p.x, k.x)) < r && Math.abs(p.y - k.y) < r) { this.collect(p, k); break; }
        }
      }
      this.pickups = this.pickups.filter((k) => !k.dead);
    }

    collect(p, k) {
      const sp = PLANES[p.type];
      k.dead = true;
      if (k.kind === 'repair') { p.hp = Math.min(p.maxhp, p.hp + p.maxhp * 0.4); if (p.hp >= p.maxhp) { p.lastHitBy = 0; p.hurts = null; } } // opravený letoun už za starý zásah nespadne
      else if (k.kind === 'ammo') { p.ammo = MAX_AMMO; p.bombs = sp.bombs; p.flares = sp.flares || 0; }
      else if (k.kind === 'missile') p.missiles = Math.min((sp.missiles || 0) + 2, p.missiles + 2);
      else if (k.kind === 'power') p.power = POWER_T;
      else if (k.kind === 'armor') p.armor = ARMOR_T;
      this.event('pickup', k.x, k.y, 1, { kind: k.kind, slot: p.slot });
    }

    collidePlanes(dt) {
      if (this.truce) return;
      const ps = this.planes;
      for (const t of this.targets) {
        if (t.dead || t.kind === 'train' || this.isVehicle(t)) continue;
        for (const p of ps) {
          if (p.st !== 'fly' || p.side === t.side || p.inv > 0 || p.colT > this.t) continue;
          if (this.hitTarget(t, p.x, p.y, 4)) {
            p.colT = this.t + 0.6;
            this.damage(p, ramDamage(p, 9), 0, 'ram'); this.damageTarget(t, 5, p.id);
            this.event('boom', p.x, p.y, 0.8);
          }
        }
      }
      for (let i = 0; i < ps.length; i++) {
        const a = ps[i];
        if (a.st !== 'fly') continue;
        for (let j = i + 1; j < ps.length; j++) {
          const b = ps[j];
          if (b.st !== 'fly' || a.side === b.side) continue; // vlastní letouny se míjejí (wingman ve formaci)
          const lim = (PLANES[a.type].r + PLANES[b.type].r) * 0.75;
          if (Math.abs(dx(a.x, b.x)) < lim && Math.abs(a.y - b.y) < lim && Math.hypot(dx(a.x, b.x), a.y - b.y) < lim) {
            if (a.inv > 0 || b.inv > 0) continue;
            // jedna srážka = jedno poškození (letadla se mohou překrývat několik kroků)
            if (a.colT > this.t || b.colT > this.t) continue;
            a.colT = b.colT = this.t + 0.6;
            this.damage(a, ramDamage(a, 11), b.id, 'ram'); this.damage(b, ramDamage(b, 11), a.id, 'ram');
            this.event('boom', wrapX(a.x + dx(a.x, b.x) / 2), (a.y + b.y) / 2, 0.8);
            // odraz
            const nx = dx(a.x, b.x), ny = b.y - a.y, d = Math.hypot(nx, ny) || 1;
            a.x = wrapX(a.x - (nx / d) * 14); a.y -= (ny / d) * 14;
            b.x = wrapX(b.x + (nx / d) * 14); b.y += (ny / d) * 14;
          }
        }
      }
    }

    damage(p, amt, owner, src) {
      if (this.truce) return; // hra skončila, letouny už tvoří jen pozadí výsledku
      if (p.only && p.only !== src) return; // cvičný cíl jen pro jednu zbraň
      if (p.st !== 'fly' || p.inv > 0 || (this.training && p.slot >= 0)) return; // ve výcviku hráče nic nezraní, jen náraz do země
      if (this.mode === 'bots' && p.slot >= 0) amt *= this.diff.dmg;
      if (p.armor > 0) amt *= 0.3;
      p.hp -= amt;
      p.hitT = 0.25;
      if (p.slot >= 0) this.event('ouch', p.x, p.y, 1, { slot: p.slot, pow: roundTo(Math.min(1, 0.25 + amt / 16), 2) }); // skutečně utržené poškození
      if (p.slot >= 0 && this.slots[p.slot] && this.slots[p.slot].mult) this.slots[p.slot].mult = 1; // zásah = konec série
      if (owner) { p.lastHitBy = owner; p.lastHitT = this.t; this.noteHit(p, owner, Math.min(amt, amt + p.hp)); }
      if (p.slot >= 0) { const own = src === 'missile' || src === 'ram' || src === 'bomb', q = owner && !own ? this.planeById(owner) : null; p.hurtBy = own ? src : !owner ? 'guns' : q && PLANES[q.type].cls === 'bomber' ? 'gunner' : 'fighter'; }
      if (p.ai) p.ai.provoked = 3;
      if (p.hp <= 0) { p.shot = true; this.killPlane(p, owner, false); }
    }

    // Kdo z hráčů letounu ublížil; amt = kolik trupu mu opravdu ubral. Když ho pak sestřelí spoluhráč, má ten druhý asistenci.
    noteHit(p, owner, amt) {
      const s = this.pilotSlot(owner);
      if (s < 0 || this.slots.length < 2 || this.slots[s].side === p.side) return;
      (p.hurts || (p.hurts = [])).push({ s, amt, t: this.t }); if (p.hurts.length > 80) p.hurts.shift();
    }
    creditAssist(p, to) {
      if (to < 0 || !p.hurts || this.over) return;
      const sum = this.slots.map(() => 0);
      for (const h of p.hurts) if (h.s !== to && this.slots[h.s].side === this.slots[to].side && this.t - h.t <= ASSIST_T) sum[h.s] += h.amt;
      const most = Math.max(...sum), best = sum.indexOf(most);
      if (most < p.maxhp * ASSIST_PART) return;
      this.slots[best].assists = (this.slots[best].assists || 0) + 1;
      this.event('assist', p.x, p.y, 1, { slot: best });
    }

    // air: letící cíl se počítá mezi sestřely, pozemní přinese jen body
    creditKill(ownerId, pts, x, y, air) {
      if (this.over) return;
      if (this.allies.has(ownerId)) { this.wingScore(pts, x, y); return; }
      const slot = this.pilotSlot(ownerId);
      if (slot >= 0 && air) this.slots[slot].kills++;
      if (pts) this.addScore(ownerId, pts, true, x, y);
    }

    // rychlé sestřely po sobě
    combo(slot, p) {
      const sl = this.slots[slot];
      sl.combo = this.t - (sl.killT == null ? -99 : sl.killT) < COMBO_TIME ? sl.combo + 1 : 1;
      sl.killT = this.t;
      sl.bestCombo = Math.max(sl.bestCombo || 1, sl.combo);
      if (sl.combo < 2) return;
      const pts = COMBO * (sl.combo - 1);
      sl.score += pts;
      this.event('combo', p.x, p.y, 1, { slot, n: sl.combo, pts });
      this.extraLife(slot, p);
    }

    // cíl zničil wingman nebo doprovázený bombardér: hráč dostane polovinu bodů, série se nemění
    wingScore(pts, x, y) {
      const sl = this.slots[0];
      if (this.mode !== 'bots' || this.over || !sl || !pts) return;
      sl.score += Math.round(pts / 2);
      this.extraLife(0, { x, y });
      this.event('score', x, y, 1, { slot: 0, pts: Math.round(pts / 2), mult: 1, wing: 1 });
    }

    killPlane(p, owner, crash) {
      if (p.st !== 'fly') return;
      // náraz se připíše poslednímu, kdo trefil: nedávno, nebo když letoun kvůli poškození táhlo k zemi
      if (!owner && p.lastHitBy && (this.t - p.lastHitT < CREDIT_T || p.hp < p.maxhp * 0.4)) owner = p.lastHitBy;
      const fault = crash && (p.hp >= p.maxhp * 0.4 || !p.hurtBy) ? 'ground' : p.hurtBy; // čím hráč o letoun přišel; těžce poškozený dorazí o zem ten, kdo ho trefil
      p.hp = 0;
      p.st = 'wreck';
      p.spin = (this.rand() < 0.5 ? -1 : 1) * (2 + this.rand() * 3);
      const slot = owner ? this.pilotSlot(owner) : -1, ally = this.allies.has(owner) && this.slots[0] && this.slots[0].side !== p.side;
      if (slot >= 0 && this.slots[slot].side !== p.side && !this.over) {
        this.slots[slot].kills++;
        const sp = PLANES[p.type];
        this.addScore(owner, sp.cls === 'bomber' ? PTS.bomber : PTS[p.role] || PTS.std, true, p.x, p.y);
        if (this.mode === 'bots' && !this.training) this.combo(slot, p);
      }
      if (p.ace && !this.over) { // do deníku patří jen eso, které dostala naše strana
        const ours = ally || (slot >= 0 && this.slots[slot].side !== p.side);
        if (ours) this.acesDown.push(p.ace);
        this.event('aceDown', p.x, p.y, 1, { ace: p.ace, ours });
      }
      if (ally) this.wingScore(PLANES[p.type].cls === 'bomber' ? PTS.bomber : PTS[p.role] || PTS.std, p.x, p.y);
      const lead = this.leads.get(owner);
      if (lead != null && this.slots[lead].side !== p.side && !this.over) { this.slots[lead].kills++; this.event('score', p.x, p.y, 1, { slot: lead, pts: 0, mult: 1, wing: 1 }); }
      if (p.wing && this.mode === 'bots') this.event('wingDown', p.x, p.y);
      if (p.slot >= 0 && this.slots[p.slot]) this.slots[p.slot].mult = 1;
      if (p.slot >= 0 && !this.over) { const sl = this.slots[p.slot], by = sl.lostTo || (sl.lostTo = {}); sl.deaths = (sl.deaths || 0) + 1; by[fault] = (by[fault] || 0) + 1; }
      this.event('down', p.x, p.y, 1, { id: p.id });
      const to = slot >= 0 && this.slots[slot].side !== p.side ? slot : lead != null && this.slots[lead].side !== p.side ? lead : -1;
      this.creditAssist(p, to);
      this.blow('plane', p, owner, { to, wing: to >= 0 && to !== slot ? 1 : 0, lead: p.lead == null ? -1 : p.lead, end: this.mode === 'versus' && to >= 0 && this.teamKills(this.teamOf(to)) === this.target ? 1 : 0 }); // jen ten, kterým tým dosáhl cíle, ne další v témže okamžiku
    }

    stepSlots(dt) {
      for (let s = 0; s < this.slots.length; s++) {
        const sl = this.slots[s];
        const p = this.planeById(sl.pid);
        if (p && p.st !== 'gone') continue;
        if (this.over) continue;
        if (sl.respawnT <= 0 && !sl.waiting) {
          // právě zničen
          if (this.mode === 'bots' && !this.training) for (const q of this.slots) q.lives--; // zásoba letounů je společná
          sl.waiting = true;
          sl.respawnT = 2.6;
          sl.out = this.noSpare(sl); // hned, ať hra neslibuje letoun, který nepřiletí
        }
        sl.respawnT -= dt;
        if (sl.respawnT <= 0 && sl.waiting) {
          if (this.mode === 'bots' && sl.lives <= 0) {
            if (this.slots.every((q) => q.waiting && q.respawnT <= 0)) { this.over = { win: false, wave: this.survival ? this.survival.wave : 0 }; this.overT = 0; }
            continue;
          }
          // kooperace: poslední letoun má spoluhráč – čekat na jeho výsledek nebo na letoun navíc
          sl.out = this.noSpare(sl);
          if (sl.out) continue;
          sl.waiting = false;
          const mate = this.leader(); // ve dvou se nový letoun připojí kousek za spoluhráčem
          let sx = this.coop && mate ? wrapX(mate.x - (Math.sign(mate.vx) || 1) * 600) : sl.spawnX;
          for (const q of this.planes) {
            if (q.st === 'fly' && q.side !== sl.side && Math.abs(dx(sx, q.x)) < 500) { sx = wrapX(sx + 1000); break; }
          }
          const right = sl.left || this.mode === 'bots';
          const np = this.spawn(sl.type, sl.side, sx, right ? -650 : -1150, right ? 0 : Math.PI, { slot: s, inv: 2.2 });
          sl.pid = np.id;
          np.fresh = this.t + 9; // po návratu do boje chvíli útočí jen jeden
          this.event('respawn', np.x, np.y);
        }
      }
    }

    // ve dvou: na hráče už nezbyl letoun, poslední má spoluhráč
    noSpare(sl) { return !!this.coop && sl.lives > 0 && sl.lives <= this.slots.filter((q) => q !== sl && !q.waiting).length; }
    // čí letoun hráč sleduje: svůj, nebo spoluhráčův, když už žádný nemá
    watched(slot) {
      const s = this.slots[slot], n = this.slots.length;
      if (s && s.out) for (let k = 1; k < n; k++) { const i = (slot + k) % n, p = this.humanPlane(i); if (p && p.st === 'fly' && !this.slots[i].out) return i; }
      return s && s.out && n === 2 ? 1 - slot : slot;
    }
    eyes(slot) { return this.humanPlane(this.watched(slot)) || this.humanPlane(slot); }

    // souboj: sestřely celého týmu, 0 = tým prvního hráče, 1 = jeho soupeři
    teamOf(slot) { return this.slots[slot].side === this.slots[0].side ? 0 : 1; }
    teamKills(team) { return this.slots.reduce((n, s, i) => n + (this.teamOf(i) === team ? s.kills : 0), 0); }

    basesLeft() { return this.bases.filter((b) => !b.dead && !b.home).length; }

    // město nebo letiště můžou rozhodnout ještě pumy, které už bombardér shodil: vítězství na ně počká
    bombsOnUs() { return !!(this.levelDef.city || this.levelDef.home) && this.bombs.some((b) => b.side !== this.slots[0].side); }

    checkOver(dt) {
      if (this.over) { this.overT += dt; return; }
      if (this.survival || this.training || this.cfg.front) return; // Přežití končí jen ztrátou letounů, výcvik posledním krokem, bitva o frontu ve front.js
      if (this.mode === 'bots') {
        const clear = this.basesLeft() === 0 && this.targetsLeft() === 0 && !this.bombsOnUs(), why = this.lostCause();
        if (why) { this.over = { win: false, why }; this.overT = 0; return; }
        // průzkum: místo sestřelení stíhačů stačí dovézt snímky nad naše letiště; nálet (strike) končí zničením cílů
        if (clear && (this.levelDef.recon ? this.pilots().some((p) => Math.abs(dx(p.x, this.home.x)) < 280) : this.levelDef.strike || this.foesLeft() === 0)) {
          for (const goal of this.goals) if (goal.st === 'open') goal.st = 'won';
          const won = this.goals.filter((q) => q.st === 'won').length;
          this.share(won * GOAL_BONUS);
          this.over = { win: true, t: this.t, bonus: won * GOAL_BONUS, lost: this.goals.filter((q) => q.st === 'lost').map((q) => q.k) };
          this.overT = 0;
        }
      } else {
        const won = [0, 1].filter((team) => this.teamKills(team) >= this.target);
        if (won.length) { this.over = won.length > 1 ? { draw: true } : { winner: won[0] && this.slots.findIndex((s, i) => this.teamOf(i) === 1) }; this.overT = 0; } // winner = první hráč vítězného týmu
      }
    }

    // ------------------------------------------------------------
    // Online: snapshot hostitele -> klient
    snapshot() {
      const ev = this.netEvents; this.netEvents = [];
      const r1 = (v) => Math.round(v * 10) / 10;
      const mission = {};
      if (this.mode === 'bots') {
        for (const k in MISSION) mission[k] = this[k].map((o) => pack(MISSION[k], k === 'goals' && o.eta == null ? Object.assign({}, o, { eta: -1 }) : o));
        mission.aces = this.acesDown.slice(0, 20);
        mission.left = this.foesLeft(); mission.wave = this.survival ? this.survival.wave : 0;
      }
      return Object.assign(mission, {
        t: this.t,
        planes: this.planes.map((p) => PLANE_FIELDS.map(([k, d]) => {
          if (k === 'man') return p.man ? [p.man.k, roundTo(p.man.t, 2)] : 0;
          if (k === 'aceCd') return p.aceCd ? p.aceCd.map((c) => roundTo(c, 1)) : 0;
          if (k === 'evade') return roundTo(p.evade || 0, 2);
          if (k === 'lockT') return Math.floor(p.lockT * 100) / 100; // zaokrouhlení nahoru by hostu ukázalo zámek dřív
          if (k === 'stalled' || k === 'ab' || k === 'warn') return p[k] ? 1 : 0;
          if (k === 'ace') return p.ace || 0;
          return d != null ? roundTo(p[k], d) : p[k];
        })),
        // projektily a kouř: celé pixely stačí (klient je stejně jen extrapoluje mezi snapshoty)
        smokes: this.smokes.map((s) => [Math.round(s.x), Math.round(s.y), Math.round(s.r), r1(s.life), s.id]),
        bullets: this.bullets.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), b.side, b.flak ? 1 : b.hot ? 2 : 0]),
        bombs: this.bombs.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy)]),
        missiles: this.missiles.map((m) => [r1(m.x), r1(m.y), roundTo(m.a, 3), r1(m.v), m.side, m.tgt, m.id]),
        flares: this.flares.map((f) => [r1(f.x), r1(f.y), r1(f.vx), r1(f.vy), r1(f.life), f.id]),
        pickups: this.pickups.map((k) => [r1(k.x), r1(k.y), k.kind, k.vy, k.id, k.land]),
        slots: this.slots.map((s) => ({ pid: s.pid, kills: s.kills, lives: s.lives, respawnT: s.respawnT, waiting: s.waiting, deaths: s.deaths || 0, score: s.score || 0, mult: s.mult || 1, out: !!s.out, shots: s.shots || 0, hits: s.hits || 0, bestCombo: s.bestCombo || 0, assists: s.assists || 0 })),
        over: this.over,
        events: ev,
      });
    }

    // kontrola tvaru dat od hostitele – neplatný snapshot se zahodí celý, živý stav zůstane
    static validSnapshot(s) {
      if (!s || typeof s !== 'object' || !fin(s.t) || !Array.isArray(s.planes) || !Array.isArray(s.slots)) return false;
      for (const k of ['planes', 'bullets', 'bombs', 'missiles', 'flares', 'pickups', 'smokes', 'events']) {
        if (s[k] != null && (!Array.isArray(s[k]) || s[k].length > MAX_NET)) return false;
      }
      for (const p of s.planes) {
        if (!Array.isArray(p) || p.length !== PLANE_FIELDS.length || !own(PLANES, p[1]) || !PLANE_FIELDS.every(([, d], i) => d == null || fin(p[i])) || !['fly', 'wreck', 'gone'].includes(p[ST])) return false;
      }
      for (const k of ['bullets', 'bombs', 'missiles', 'flares', 'pickups', 'smokes']) {
        for (const e of s[k] || []) if (!Array.isArray(e) || !fin(e[0]) || !fin(e[1])) return false;
      }
      for (const k in MISSION) if (s[k] != null && (!Array.isArray(s[k]) || s[k].length > 200 || !s[k].every((a) => okPack(MISSION[k], a)))) return false;
      for (const e of s.events || []) if (!e || typeof e !== 'object' || typeof e.k !== 'string' || !fin(e.x) || !fin(e.y)) return false;
      return true;
    }

    applySnapshot(s) {
      if (!Game.validSnapshot(s)) return false;
      if (s.slots.length !== this.cfg.players.length || !s.slots.every((o) => o && typeof o === 'object')) return false;
      const old = new Map();
      for (const p of this.planes) old.set(p.id, p);
      this.t = s.t;
      this.stepClouds();
      this.planes = s.planes.map((arr) => {
        const p = {};
        PLANE_FIELDS.forEach(([k], i) => { p[k] = arr[i]; });
        p.man = Array.isArray(p.man) ? { k: p.man[0], t: p.man[1] } : null;
        if (!Array.isArray(p.aceCd) || p.aceCd.length > 5 || !p.aceCd.every(fin)) p.aceCd = null;
        for (const k of ['bombs', 'missiles', 'flares']) p[k] = clamp(p[k], 0, 40); // HUD je kreslí po kusech
        if (p.slot >= 0 && this.cfg.players[p.slot]) p.paint = this.cfg.players[p.slot].paint;
        p.ace = own(DF.ACES, p.ace) ? p.ace : null;
        if (p.ace) p.paint = p.ace;
        p.stalled = !!p.stalled; p.ab = !!p.ab; p.warn = !!p.warn;
        // plynulé dorovnání: místo skoku na novou polohu se rozdíl rozpustí během ~0,1 s
        const o = old.get(p.id);
        if (o && o.st !== 'gone' && p.st !== 'gone') {
          const ex = dx(o.x, p.x), ey = p.y - o.y;
          if (ex * ex + ey * ey < 200 * 200) {
            p.cx = ex; p.cy = ey; p.ca = wrapAngle(p.a - o.a);
            p.x = o.x; p.y = o.y; p.a = o.a;
          }
        }
        return p;
      });
      this.bullets = (s.bullets || []).map((b) => ({ x: b[0], y: b[1], vx: b[2], vy: b[3], side: b[4], flak: b[5] === 1, hot: b[5] === 2 }));
      this.bombs = (s.bombs || []).map((b) => ({ x: b[0], y: b[1], vx: b[2], vy: b[3] }));
      this.missiles = (s.missiles || []).map((m) => ({ x: m[0], y: m[1], a: m[2], v: m[3], side: m[4], tgt: m[5], id: m[6] }));
      this.flares = (s.flares || []).map((f) => ({ x: f[0], y: f[1], vx: f[2], vy: f[3], life: f[4], id: f[5] }));
      this.pickups = (s.pickups || []).map((k) => ({ x: k[0], y: k[1], kind: k[2], vy: k[3], id: k[4], land: k[5] }));
      this.smokes = (s.smokes || []).map((k) => ({ x: k[0], y: k[1], r: k[2], life: k[3], id: k[4] }));
      // čísla od hostitele jdou i do HTML výsledků: přijmout jen čísla
      const n = (v) => (fin(v) ? v : 0);
      if (this.mode === 'bots') {
        // tytéž objekty zůstávají mezi snapshoty (světlomety a další kreslení si na nich drží stav)
        for (const k in MISSION) {
          const prev = this[k];
          this[k] = (s[k] || []).map((a, i) => unpack(MISSION[k], a, (k === 'goals' ? prev[i] : prev.find((o) => o.id === a[0])) || {}));
        }
        for (const q of this.goals) if (q.eta < 0) q.eta = null;
        if (this.levelDef.city) this.cityHome(); else this.home = this.bases.find((b) => b.home) || null;
        if (this.cfg.front) this.syncFront();
        this.left = n(s.left);
        // celý seznam, ne jen událost: snapshot, ve kterém eso padlo, se mohl ztratit
        if (Array.isArray(s.aces)) this.acesDown = s.aces.slice(0, 20).filter((id) => own(DF.ACES, id));
        if (this.survival) this.survival.wave = n(s.wave) || 1;
      }
      this.slots = s.slots.map((sl, i) => Object.assign({}, this.slots[i] || {}, {
        pid: n(sl.pid), kills: n(sl.kills), lives: n(sl.lives), respawnT: n(sl.respawnT), waiting: !!sl.waiting, deaths: n(sl.deaths), score: n(sl.score), mult: n(sl.mult) || 1, out: !!sl.out, shots: n(sl.shots), hits: n(sl.hits), bestCombo: n(sl.bestCombo), assists: n(sl.assists),
      }, { type: this.cfg.players[i].type, paint: this.cfg.players[i].paint, side: PLANES[this.cfg.players[i].type].side }));
      const o = s.over && typeof s.over === 'object' ? s.over : null;
      this.over = o && { win: !!o.win, draw: !!o.draw, winner: Number.isInteger(o.winner) && s.slots[o.winner] ? o.winner : 0, t: n(o.t), bonus: n(o.bonus), wave: n(o.wave), front: n(o.front), lost: Array.isArray(o.lost) ? GOAL_FIELDS[0][1].filter((k) => o.lost.includes(k)) : [] };
      if (o && DF.LOST_CAUSES.includes(o.why)) this.over.why = o.why;
      for (const e of s.events || []) { e.s = clamp(fin(e.s) ? e.s : 1, 0, 4); this.events.push(e); }
      return true;
    }

    // záběr po konci hry: letouny plynule mezi dvěma uloženými snapshoty (k = 0–1); střely a cíle dopočítá extrapolate
    between(a, b, k) {
      const [ID, X, Y, A, FS] = ['id', 'x', 'y', 'a', 'fs'].map((f) => PLANE_FIELDS.findIndex(([q]) => q === f));
      for (const p of this.planes) {
        const u = a.planes.find((q) => q[ID] === p.id), v = b.planes.find((q) => q[ID] === p.id);
        p.cx = p.cy = p.ca = 0;
        if (!u) continue;
        const w = v && v[ST] !== 'gone' ? v : u;
        p.x = wrapX(u[X] + dx(u[X], w[X]) * k); p.y = u[Y] + (w[Y] - u[Y]) * k;
        p.a = wrapAngle(u[A] + wrapAngle(w[A] - u[A]) * k); p.fs = u[FS] + (w[FS] - u[FS]) * k;
      }
    }

    // klient: dopočítání pohybu mezi snapshoty
    extrapolate(dt) {
      const k = Math.min(1, dt * 12);
      for (const p of this.planes) {
        if (p.st === 'gone') continue;
        if (p.st === 'wreck') p.vy += 340 * dt;
        p.x = wrapX(p.x + p.vx * dt);
        p.y += p.vy * dt;
        if (p.cx || p.cy || p.ca) { // dorovnání na polohu ze snapshotu
          p.x = wrapX(p.x + p.cx * k); p.y += p.cy * k; p.a = wrapAngle(p.a + p.ca * k);
          p.cx -= p.cx * k; p.cy -= p.cy * k; p.ca -= p.ca * k;
        }
        p.fs += (p.f - p.fs) * Math.min(1, dt * 14);
      }
      for (const b of this.bullets) { b.x = wrapX(b.x + b.vx * dt); b.y += b.vy * dt; }
      for (const b of this.bombs) { b.vy += 380 * dt; b.x = wrapX(b.x + b.vx * dt); b.y += b.vy * dt; }
      for (const m of this.missiles) { m.x = wrapX(m.x + Math.cos(m.a) * m.v * dt); m.y += Math.sin(m.a) * m.v * dt; }
      for (const f of this.flares) { f.vy += 140 * dt; f.x = wrapX(f.x + f.vx * dt); f.y += f.vy * dt; f.life -= dt; }
      for (const k of this.pickups) { if (k.y < terrain(k.x) - 9) k.y += k.vy * dt; }
      for (const t of this.targets) if (t.dead) {
        if (t.gone || !t.vy) continue;
        if (t.kind === 'giant') { t.vy = Math.min(260, t.vy + 70 * dt); t.x = wrapX(t.x + t.vx * 0.7 * dt); t.rot += 0.09 * dt; }
        t.y += t.vy * dt;
      } else { // pohyblivé cíle misí i s jejich děly
        const x0 = t.x;
        if (t.kind === 'airship' || t.kind === 'giant') t.x = wrapX(t.x + t.vx * dt);
        else if (t.kind === 'train' || t.kind === 'ship' || this.isVehicle(t)) { t.x = wrapX(t.x + t.dir * t.speed * dt); t.y = terrain(t.x); }
        const d = dx(x0, t.x);
        if (d) for (const u of this.turrets) if (u.follow === t.id) u.x = wrapX(u.x + d);
      }
    }
  }

  DF.Game = Game;
})();
