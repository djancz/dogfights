/* Dogfights – výcvik: krátká řada úkolů, které hráče provedou ovládáním
 *
 * Krok: start(g, me, st) připraví cíl, prog(g, me, inp, dt, st) vrací postup 0–1 (1 = splněno).
 * Texty kroků jsou v i18n.js pod klíči tr.step.<název>.
 */
(function () {
  const DF = window.DF;
  const { PLANES, dx, wrapX, wrapAngle, clamp } = DF;

  const ahead = (me, d) => wrapX(me.x + (Math.cos(me.a) >= 0 ? 1 : -1) * d);
  // je cvičný letoun sestřelený? když spadl sám, přiletí nový
  const shotDown = (g, me, st) => {
    const p = g.planeById(st.id);
    if (p && p.st === 'fly') return false;
    if (!st.p.shot) drone(g, me, st, st.p.only);
    return st.p.shot;
  };
  // cvičný letoun protivníka: neozbrojený, letí stejným směrem jako hráč
  // only: 'gun' | 'missile' = jiná zbraň ani náraz mu neublíží; pro kulomet začíná skoro na dostřel
  function drone(g, me, st, only) {
    const side = 1 - me.side, right = Math.cos(me.a) >= 0, dist = only === 'gun' ? [420, 420, 650] : [750, 750, 1100];
    const p = g.spawn(DF.rosterType(g.era, side, 'light'), side, ahead(me, dist[g.era - 1]), clamp(me.y, -1200, -500), right ? 0 : Math.PI, { skill: 0.2, role: 'light' });
    p.task = 'drone'; p.hp = p.maxhp = PLANES[p.type].hp * 0.6;
    p.only = only;
    st.id = p.id; st.p = p;
  }

  // Pomůcka pro míření: po několika ranách mimo ukáže bod předsazení a nechá ho, dokud se hráč párkrát netrefí.
  // Rány mimo dostřel se nepočítají, na ně kroužek neporadí. Kromě výcviku pomáhá i v první misi (viz main.js).
  class AimAid {
    constructor(misses = 6) { Object.assign(this, { misses, miss: 0, got: 0, on: false, shots: null, hits: 0 }); }
    // sl = součty střelby hráče, foe = cíl; vrací bod, kam mířit, nebo null
    update(sl, me, foe) {
      const at = foe && foe.st === 'fly' ? DF.leadPoint(me, foe) : null, shots = this.shots == null ? 0 : sl.shots - this.shots, hits = this.shots == null ? 0 : sl.hits - this.hits;
      this.shots = sl.shots; this.hits = sl.hits;
      if (hits > 0) { this.miss = 0; this.got += hits; if (this.got >= 3) this.on = false; } else if (at) this.miss += shots;
      if (!this.on && this.miss >= this.misses) { this.on = true; this.got = 0; }
      return this.on ? at : null;
    }
  }
  DF.AimAid = AimAid;

  const STEPS = {
    turn: { // plný kruh vlastním zatáčením
      start(g, me, st) { st.sum = 0; st.a = me.a; },
      prog(g, me, inp, dt, st) {
        const d = wrapAngle(me.a - st.a); st.a = me.a;
        if (!me.man && Math.abs(inp.turn || 0) + Math.abs(inp.pitch || 0) > 0.1 && Math.abs(d) < 0.5) st.sum += d; // jen vlastním řízením, dokola jedním směrem
        return Math.abs(st.sum) / (Math.PI * 2);
      },
    },
    thr: { // plyn na maximum a zase ubrat
      start(g, me, st) { st.full = false; },
      prog(g, me, inp, dt, st) {
        if (me.thr > 0.97) st.full = true;
        return st.full ? (me.thr < 0.5 ? 1 : 0.5) : Math.min(0.45, me.thr * 0.45);
      },
    },
    fire: {
      start(g, me, st) { st.t = g.addBalloon(ahead(me, 1500), 1 - me.side, 620); },
      prog(g, me, inp, dt, st) { return st.t.dead ? 1 : 0.9 * (1 - st.t.hp / st.t.maxhp); },
    },
    bomb: { // na sklad stačí jeden přesný zásah, pumy se hned doplňují
      start(g, me, st) { st.b = g.addBase(DF.dry(ahead(me, 2200), 140), 1 - me.side, 'depot', 20); },
      prog(g, me, inp, dt, st) {
        if (me.bombs < 1 && !g.bombs.length) me.bombs = PLANES[me.type].bombs;
        return st.b.dead ? 1 : 0.9 * (1 - st.b.hp / st.b.maxhp);
      },
    },
    ace: { // dva různé manévry es
      start(g, me, st) { st.used = new Set(); },
      prog(g, me, inp, dt, st) { if (me.man) st.used.add(me.man.k); return st.used.size / 2; },
    },
    duel: { // kdo střílí mimo, uvidí, kam mířit; komu cvičný letoun uletěl, dostane jinou radu
      start(g, me, st) { drone(g, me, st, 'gun'); st.aid = new AimAid(); st.away = 0; },
      prog(g, me, inp, dt, st) {
        st.aim = st.aid.update(g.slots[0], me, st.p); if (g.hidden(st.p) || g.sightBlocked(me.x, me.y, st.p.x, st.p.y)) st.aim = null; // mrak nesmí prozradit
        st.away = st.p.st === 'fly' && !DF.leadPoint(me, st.p) ? st.away + dt : 0;
        return shotDown(g, me, st) ? 1 : 0.9 * (1 - st.p.hp / st.p.maxhp);
      },
    },
    missile: {
      start(g, me, st) { drone(g, me, st, 'missile'); },
      prog(g, me, inp, dt, st) {
        if (me.missiles < 1 && !g.missiles.length) me.missiles = PLANES[me.type].missiles;
        return shotDown(g, me, st) ? 1 : 0.6 * Math.min(1, me.lock === st.id ? me.lockT / DF.LOCK_TIME : 0);
      },
    },
    flare: { // zezadu přiletí cvičná raketa; splněno, když proti ní hráč vypustí světlice
      start(g, me, st) { st.next = 0.5; st.old = new Set(); },
      prog(g, me, inp, dt, st) {
        const live = g.missiles.some((m) => m.drill), aimed = g.missiles.some((m) => m.drill && m.tgt === me.id);
        // počítají se jen světlice vypuštěné, když raketa míří na hráče (ta ale mohla na světlici zareagovat hned)
        if ((aimed || st.aimed) && g.flares.some((f) => !st.old.has(f.id))) return 1;
        st.aimed = aimed; st.old = new Set(g.flares.map((f) => f.id));
        if (!live) st.next -= dt;
        if (st.next <= 0) {
          st.next = 4;
          g.launchSam({ x: ahead(me, -2100), y: me.y + 60, side: 1 - me.side, skill: 0 }, me);
          const m = g.missiles[g.missiles.length - 1];
          m.drill = true; m.a = Math.atan2(me.y - m.y, dx(m.x, me.x));
        }
        return 0;
      },
    },
  };

  class Training {
    constructor(g) {
      this.g = g;
      this.list = g.era === 3 ? ['turn', 'thr', 'fire', 'duel', 'missile', 'flare', 'ace', 'bomb'] : ['turn', 'thr', 'fire', 'duel', 'ace', 'bomb'];
      this.i = 0; this.prog = 0; this.wait = 0; this.st = null; this.pid = 0; // první úkol běží hned: kdo zatáčí od startu, má kruh celý
    }
    // název právě plněného kroku; null = pochvala mezi kroky
    get step() { return this.wait > 0 && this.i > 0 ? null : this.list[Math.min(this.i, this.list.length - 1)]; }
    // pomůcka pro míření: bod před cvičným letounem, nebo null
    get aim() { return (this.step === 'duel' && this.st && this.st.aim) || null; }
    // cvičný letoun je déle mimo dostřel
    get far() { return this.step === 'duel' && !!this.st && this.st.away > 2; }
    // došlo už na krok k? Radar a esa se ukážou, až když jsou potřeba.
    reached(k) { return this.i >= this.list.indexOf(k); }
    update(dt, inp) {
      const g = this.g, me = g.humanPlane(0);
      if (g.over || !me || me.st !== 'fly') return;
      const S = STEPS[this.list[this.i]];
      if (this.wait > 0) { this.wait -= dt; this.st = null; if (this.wait > 0) return; }
      if (!this.st) { this.st = {}; this.pid = me.id; S.start(g, me, this.st); }
      if (this.pid !== me.id) { this.pid = me.id; if (this.st.a != null) this.st.a = me.a; } // nový letoun po nárazu do země
      this.prog = clamp(S.prog(g, me, inp, dt, this.st), 0, 1);
      if (this.prog < 1) return;
      g.event('train', me.x, me.y, 1);
      this.i++; this.wait = 1.6; this.prog = 0;
      if (this.i >= this.list.length) { g.over = { win: true, training: true }; g.overT = 0; }
    }
  }
  DF.Training = Training;
})();
