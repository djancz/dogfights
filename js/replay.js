/* Dogfights – záběr rozhodující rány: hra si nahrává posledních pár vteřin a po konci je zpomaleně přehraje.
 * Nahrávají se tytéž snapshoty, jaké hostitel posílá online, takže záběr stejně vznikne sólo, u hostitele i u hosta. */
(function () {
  const DF = window.DF;
  const BEFORE = 1.9, AFTER = 1.15; // s před ranou a po ní
  const SLOW = [0.45, 0.35]; // zpomalí se kousek před ranou a chvíli po ní
  const KEEP = BEFORE + AFTER + 0.5;
  const NEAR = 1100; // dál od sebe už se střelec a cíl do obrazu nevejdou
  const SEEN = new Set(['shot', 'flak', 'burst', 'hit', 'boom', 'baseDown', 'down', 'missile', 'flare', 'bomb', 'dust', 'ace']); // bez hlášek, bodů a znělek
  const num = (v) => typeof v === 'number' && Number.isFinite(v);

  // Nahrávka: poslední vteřiny a k nim poslední zničený letoun, cíl a stavba každé strany.
  DF.Tape = class {
    constructor() { this.frames = []; this.cuts = new Map(); this.open = true; this.overT = null; }

    push(s) {
      const f = this.frames;
      if (!this.open || (f.length && s.t < f[f.length - 1].t)) return;
      f.push(s);
      if (s.over && this.overT == null) this.overT = s.t;
      for (const e of s.events || []) if (e.k === 'blow' && num(e.id) && num(e.by)) this.cuts.set(`${e.side}${e.on}${e.who >= 0}${e.end}`, { on: e.on, id: e.id, by: e.by, side: e.side, who: e.who, end: +e.end || 0, to: e.to, wing: !!e.wing, lead: e.lead, x: e.x, y: e.y, t: s.t, frames: null });
      for (const c of this.cuts.values()) if (!c.frames && s.t >= c.t + AFTER) c.frames = this.around(c.t);
      while (f.length > 2 && f[1].t < s.t - KEEP) f.shift();
      if (this.overT != null && s.t > this.overT + AFTER + 0.3) this.open = false; // dál už se nic nerozhodne
    }
    get last() { const f = this.frames; return f.length ? f[f.length - 1].t : 0; }
    around(t) { return this.frames.filter((s) => s.t > t - BEFORE - 0.1 && s.t < t + AFTER + 0.1); }

    // Rána, která hru rozhodla, nebo null: ne každá hra končí sestřelem (snímky dovezené domů, vypršelý čas).
    decisive(g) {
      const o = g.over, me = g.slots[0];
      if (!o || !me || this.overT == null) return null;
      let ok;
      if (g.mode === 'versus') ok = (c) => c.on === 'plane' && this.overT - c.t < 0.5 && (o.draw || c.side !== g.slots[o.winner].side);
      else if (o.win) { if (g.cfg.front || (g.levelDef.recon && !g.levelDef.strike)) return null; ok = (c) => c.side !== me.side && this.overT - c.t < 3 && (c.on !== 'plane' || !g.levelDef.strike); } // poslední pumy ještě dopadaly; při náletu stíhači o ničem nerozhodují
      else if (o.why) ok = (c) => o.why !== 'rescue' && c.on === 'base' && c.side === me.side && this.overT - c.t < 3;
      else ok = (c) => !o.front && c.on === 'plane' && c.who >= 0 && this.overT - c.t < 14; // pád, dopad a čekání na letoun, který už nepřiletí
      const rank = { base: 2, target: 1, plane: 0 }, list = [...this.cuts.values()].filter(ok).sort((a, b) => b.end - a.end || b.t - a.t || rank[b.on] - rank[a.on]); // jedna puma zničí i víc věcí naráz
      return list[0] || null;
    }
    // je už nahráno i to, co se stalo po ráně?
    ready(c) { return !!c.frames || this.last > c.t + AFTER - 0.15; }

    // snímky rozhodující rány, nebo null, když jich je na záběr málo (hra skončila hned po začátku)
    part(g) {
      const c = this.decisive(g), frames = c && (c.frames || this.around(c.t));
      return frames && frames.length > 12 && c.t - frames[0].t > 0.5 && frames[frames.length - 1].t - c.t > 0.3 ? { c, frames } : null;
    }
    film(g) { const p = this.part(g); return p && new DF.Film(g.cfg, p.frames, p.c); }
  };

  // Přehrávání nahrávky: vlastní hra, která jen přijímá uložené snapshoty.
  DF.Film = class {
    constructor(cfg, frames, cut) {
      this.frames = frames; this.cut = cut; this.i = 0; this.real = 0; this.speed = 1; this.skip = false;
      this.t = Math.max(frames[0].t, cut.t - BEFORE); this.end = Math.min(frames[frames.length - 1].t, cut.t + AFTER);
      DF.borrowTerrain(() => { this.g = new DF.Game(Object.assign({}, cfg, { remote: true, online: false, gen: cfg.remote ? cfg.gen : DF.GEN })); });
      this.g.film = [cut.id, cut.by]; // kvůli komu se má mrak zprůhlednit
      this.at = { x: cut.x, y: cut.y }; // kde rána padla, dokud záběr nenajde sám cíl
      while (this.i + 1 < frames.length && frames[this.i + 1].t <= this.t) this.i++;
      this.show(this.i); this.g.events = [];
      this.move(this.t - frames[this.i].t);
    }

    show(i) { const s = this.frames[i]; this.g.applySnapshot(Object.assign({}, s, { events: (s.events || []).filter((e) => SEEN.has(e.k)).map((e) => Object.assign({}, e)) })); }
    move(dt) {
      const a = this.frames[this.i], b = this.frames[Math.min(this.i + 1, this.frames.length - 1)];
      this.g.extrapolate(dt);
      this.g.between(a, b, b.t > a.t ? DF.clamp((this.t - a.t) / (b.t - a.t), 0, 1) : 0);
    }
    // posune záběr o dt skutečných sekund; false = konec
    step(dt) {
      const left = this.t - this.cut.t, want = left < -SLOW[0] ? 1 : left < SLOW[1] ? 0.3 : 0.75;
      this.real += dt; this.speed += (want - this.speed) * Math.min(1, dt * 12);
      this.d = dt * this.speed; this.t += this.d;
      const from = this.i;
      while (this.i + 1 < this.frames.length && this.frames[this.i + 1].t <= this.t) this.show(++this.i);
      this.move(this.i === from ? this.d : this.t - this.frames[this.i].t);
      return !this.skip && this.t < this.end;
    }

    // co má být v obraze: a = zasažený, b = střelec nebo to, co na něj letí
    subjects() {
      const { g, cut } = this, dist = (o) => Math.hypot(DF.dx(this.at.x, o.x), o.y - this.at.y);
      const hit = cut.on === 'plane' ? g.planeById(cut.id) : (cut.on === 'base' ? g.bases : g.targets).find((q) => q.id === cut.id);
      if (hit && hit.st !== 'gone' && !hit.gone) this.at = { x: hit.x, y: hit.y - (cut.on === 'base' ? hit.h / 2 : 0), w: hit.w || 0 };
      let b = null;
      if (this.t < cut.t) b = cut.on === 'plane' ? g.missiles.find((m) => m.tgt === cut.id && dist(m) < 700) : g.bombs.concat(g.missiles).filter((q) => dist(q) < 700).sort((p, q) => dist(p) - dist(q))[0];
      if (!b) { const p = cut.by && cut.by !== cut.id && (g.planeById(cut.by) || g.turrets.find((q) => q.id === cut.by)); if (p && p.st !== 'gone' && dist(p) < NEAR) b = p; }
      return { a: this.at, b: b ? { x: b.x, y: b.y } : null };
    }
    // kam se má kamera dívat: nejdřív oba, s ranou se přiblíží k zasaženému
    camera(w, h, base) {
      const { a, b } = this.subjects(), jet = this.g.era === 3, near = DF.clamp((this.t - this.cut.t + 0.7) / 0.7, 0, 1), k = near * near * (3 - 2 * near);
      const ex = b ? DF.dx(a.x, b.x) : 0, ey = b ? b.y - a.y : 0, size = Math.max(90, a.w || 0);
      const wide = DF.clamp(Math.min(w * 0.6 / (Math.abs(ex) + 190), h * 0.52 / (Math.abs(ey) + 190)), base * 0.3, base * 1.3);
      const close = Math.min(base * (jet ? 1.25 : 1.55), w * 0.5 / size), zoom = wide + (close - wide) * k;
      const y = a.y + ey * 0.5 * (1 - k);
      return { x: DF.wrapX(a.x + ex * 0.5 * (1 - k)), y: Math.min(y, 100 - h / (2 * zoom)), zoom }; // země nesmí zmizet z obrazu
    }
    // popisek: kdo koho dostal; name(slot) = jak říkat hráči. Zároveň připraví jména k oběma letounům.
    caption(name) {
      const { g, cut } = this, plane = (id) => { for (const s of this.frames) { const p = s.planes.find((q) => q[0] === id); if (p) return { id, type: p[1], slot: p[3], ace: g.planes.find((q) => q.id === id && q.ace) }; } return null; };
      const own = (p) => (p.ace ? DF.t('foe.' + p.ace.ace) : DF.PLANES[p.type].name), full = (p) => own(p) + (p.slot >= 0 && name(p.slot) ? ` (${name(p.slot)})` : '');
      const by = cut.by && cut.by !== cut.id ? plane(cut.by) : null, hit = cut.on === 'plane' ? plane(cut.id) : null;
      const wing = (s) => (Number.isInteger(s) && g.slots[s] ? DF.t('feed.wing', { who: name(s) }) : ''); // v souboji má wingman svého hráče
      this.tags = [by && [by, cut.wing && wing(cut.to)], hit && [hit, wing(cut.lead)]].filter(Boolean).map(([p, w]) => ({ id: p.id, s: (p.slot >= 0 ? name(p.slot) : g.mode === 'versus' && w) || own(p) }));
      const q = cut.on === 'target' && g.targets.find((o) => o.id === cut.id);
      const what = hit ? full(hit) : q ? DF.targetName(q.kind, g.era) : DF.t(cut.on === 'base' && g.slots[0] && cut.side !== g.slots[0].side ? 'hud.foeBase' : 'film.ours');
      return (by ? full(by) + '  →  ' : '') + what;
    }
    // jména u obou letounů v okamžiku, na kterém záleží: [{ p, s, k: průhlednost }]
    labels() {
      const left = this.t - this.cut.t, k = DF.clamp(Math.min((left + 1.3) / 0.25, (0.45 - left) / 0.3), 0, 1);
      return k ? this.tags.map((q) => ({ p: this.g.planeById(q.id), s: q.s, k })).filter((q) => q.p && q.p.st !== 'gone') : [];
    }
  };
})();
