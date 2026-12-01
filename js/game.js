/* Dogfights – herní simulace (bez vykreslování) */
(function () {
  const DF = window.DF;
  const { W, G, CEIL, PLANES, wrapX, dx, wrapAngle, clamp, terrain } = DF;
  const EMPTY = { pitch: 0, thr: 0, fire: false, flip: false, bomb: false };
  const MAX_AMMO = 120;

  class Game {
    /**
     * cfg: { mode:'bots'|'versus', era, level, players:[{type}], target, remote:bool }
     * remote = true -> klient online hry (nesimuluje, jen přijímá snapshoty)
     */
    constructor(cfg) {
      this.cfg = cfg;
      this.mode = cfg.mode;
      this.era = cfg.era;
      this.t = 0;
      this.planes = [];
      this.bullets = [];
      this.bombs = [];
      this.turrets = [];
      this.events = [];
      this.netEvents = [];
      this.nextId = 1;
      this.over = null;
      this.overT = 0;
      this.slots = [];
      this.rand = DF.rng((cfg.seed || 1234) + cfg.level * 77);
      this.assist = true;
      this.levelDef = cfg.mode === 'bots' ? DF.LEVELS[cfg.level] : null;
      this.themeName = cfg.mode === 'bots' ? this.levelDef.theme : (cfg.theme || 'day');
      this.enemyCount = 0;
      if (!cfg.remote) this.setup();
    }

    setup() {
      const cfg = this.cfg;
      if (this.mode === 'bots') {
        const type = cfg.players[0].type;
        const side = PLANES[type].side;
        this.slots.push({ type, side, lives: 4, kills: 0, respawnT: 0, pid: 0 });
        const hx = 3000;
        this.slots[0].spawnX = hx;
        const pl = this.spawn(type, side, hx, -520, 0, { slot: 0, inv: 2 });
        this.slots[0].pid = pl.id;
        const eside = 1 - side;
        const roster = DF.ROSTER[this.era][eside];
        let i = 0;
        let skillSum = 0, skillN = 0;
        for (const [role, n, skill] of this.levelDef.enemies) {
          for (let k = 0; k < n; k++, i++) {
            const t = roster[role];
            const dir = i % 2 === 0 ? 1 : -1;
            const dist = 1500 + Math.floor(i / 2) * 420 + this.rand() * 300;
            const ex = wrapX(hx + dir * dist);
            const bomber = role === 'bomber';
            const ey = bomber ? -850 - this.rand() * 200 : -350 - this.rand() * 900;
            const ang = bomber ? (this.rand() < 0.5 ? 0 : Math.PI) : (dir > 0 ? Math.PI : 0);
            const bp = this.spawn(t, eside, ex, ey, ang, { skill, role });
            bp.maxhp = bp.hp = PLANES[t].hp * (role === 'ace' ? 1.15 : 0.75 + 0.5 * skill);
            skillSum += skill; skillN++;
          }
        }
        this.enemyCount = i;
        const aaSkill = skillN ? skillSum / skillN : 0.5;
        for (let k = 0; k < this.levelDef.aa; k++) {
          const dir = k % 2 === 0 ? 1 : -1;
          const x = wrapX(hx + dir * (900 + Math.floor(k / 2) * 1700 + this.rand() * 500));
          this.turrets.push({ id: this.nextId++, x, y: terrain(x), side: eside, hp: 7, cd: 1 + this.rand(), skill: aaSkill, ang: -1 });
        }
      } else {
        // versus: P1 spojenci vlevo, P2 osa vpravo
        const target = cfg.target || 5;
        this.target = target;
        cfg.players.forEach((pc, s) => {
          const type = pc.type;
          const side = PLANES[type].side;
          const sx = wrapX(3000 + s * 2200);
          this.slots.push({ type, side, lives: 99, kills: 0, respawnT: 0, pid: 0, spawnX: sx });
          const ang = s === 0 ? 0 : Math.PI;
          const pl = this.spawn(type, side, sx, -650, ang, { slot: s, inv: 2 });
          this.slots[s].pid = pl.id;
        });
        // pár pozemních děl pro scenérii/nebezpečí? ne – čistý souboj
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
        ai: null, tw: 0, lastHitBy: 0,
      };
      this.planes.push(p);
      return p;
    }

    planeById(id) { for (const p of this.planes) if (p.id === id) return p; return null; }
    humanPlane(slot) { const s = this.slots[slot]; return s ? this.planeById(s.pid) : null; }

    event(k, x, y, s, extra) {
      const e = Object.assign({ k, x, y, s: s || 1 }, extra);
      this.events.push(e);
      if (this.cfg.online) this.netEvents.push(e);
    }

    // ------------------------------------------------------------
    step(dt, inputs) {
      if (this.cfg.remote) return;
      this.t += dt;
      for (const p of this.planes) {
        if (p.st === 'gone') continue;
        let inp;
        if (p.slot >= 0) inp = inputs[p.slot] || EMPTY;
        else inp = DF.botControl(this, p, dt);
        this.stepPlane(p, inp, dt);
      }
      this.stepBullets(dt);
      this.stepBombs(dt);
      this.stepTurrets(dt);
      this.collidePlanes(dt);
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
      if (p.st === 'wreck') {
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
      p.thr = clamp(p.thr + (inp.thr || 0) * 0.9 * dt, 0, 1);
      const pitch = clamp(inp.pitch || 0, -1, 1);
      const sf = clamp(0.4 + 0.6 * (p.v / sp.vmax), 0.4, 1);
      p.a = wrapAngle(p.a - p.f * pitch * sp.turn * sf * dt * p.turnMul);
      p.flipCd -= dt;
      if (bomber) {
        p.f = Math.cos(p.a) >= 0 ? 1 : -1;
      } else {
        const wantFlip = inp.flip ||
          (Math.abs(pitch) < 0.05 && Math.cos(p.a) * p.f < -0.25 && (p.slot < 0 || this.assist));
        if (wantFlip && p.flipCd <= 0) { p.f = -p.f; p.flipCd = 0.28; }
      }
      p.fs += (p.f - p.fs) * Math.min(1, dt * 14);

      const target = sp.vmin + (sp.vmax - sp.vmin) * p.thr;
      p.v += (target - p.v) * 0.55 * dt + G * Math.sin(p.a) * dt;
      p.v = clamp(p.v, 25, sp.vmax * 1.5);
      let sink = 0;
      p.stalled = false;
      if (p.v < sp.stall) {
        const k = (sp.stall - p.v) / sp.stall;
        sink = k * 260;
        const diff = wrapAngle(Math.PI / 2 - p.a);
        p.a = wrapAngle(p.a + clamp(diff, -1, 1) * (1.0 + k * 2.5) * dt);
        p.stalled = true;
      }
      // pomoc při přiblížení k zemi
      const gy = terrain(p.x);
      if (p.slot >= 0 && this.assist && Math.abs(pitch) < 0.05 && p.y > gy - 110 && Math.sin(p.a) > 0.1) {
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
        p.y = terrain(p.x);
        p.hp = 0;
        this.killPlane(p, 0, true);
        this.event('boom', p.x, p.y, bomber ? 2.4 : 1.5);
        p.st = 'gone';
        return;
      }
      // střelba
      p.cd -= dt;
      p.bcd -= dt;
      p.ammo = Math.min(MAX_AMMO, p.ammo + 5 * dt);
      if (!bomber) {
        if (inp.fire && p.cd <= 0 && p.ammo >= 1) {
          p.cd = sp.fire;
          p.ammo -= 1;
          const ang = p.a + (this.rand() - 0.5) * 0.04;
          this.shoot(p, p.x + Math.cos(p.a) * sp.len * 0.45, p.y + Math.sin(p.a) * sp.len * 0.45, ang, 650, p.vx, p.vy, 0.75, 1);
          this.event('shot', p.x, p.y, 1, { id: p.id });
        }
        if (inp.bomb && p.bombs > 0 && p.bcd <= 0) {
          p.bcd = 0.45;
          p.bombs--;
          this.bombs.push({ x: p.x, y: p.y + 8, vx: p.vx * 0.9, vy: p.vy * 0.5 + 30, side: p.side, owner: p.id });
          this.event('bomb', p.x, p.y);
        }
      } else {
        this.bomberGun(p, dt);
      }
    }

    shoot(p, x, y, ang, speed, vx, vy, life, dmg) {
      this.bullets.push({
        x, y, vx: Math.cos(ang) * speed + vx, vy: Math.sin(ang) * speed + vy,
        life, side: p.side, owner: p.id, dmg,
      });
    }

    bomberGun(p, dt) {
      const sp = PLANES[p.type];
      let best = null, bd = 560;
      for (const q of this.planes) {
        if (q.st !== 'fly' || q.side === p.side) continue;
        const d = Math.hypot(dx(p.x, q.x), q.y - p.y);
        if (d < bd) { bd = d; best = q; }
      }
      if (best && p.cd <= 0) {
        p.cd = sp.fire * 1.6;
        const tx = dx(p.x, best.x) + best.vx * bd / 650, ty = best.y - p.y + best.vy * bd / 650;
        const ang = Math.atan2(ty, tx) + (this.rand() - 0.5) * (0.2 - p.skill * 0.12);
        this.shoot(p, p.x, p.y, ang, 620, p.vx * 0.5, p.vy * 0.5, 0.9, 0.8);
        this.event('shot', p.x, p.y, 0.7, { id: p.id });
      }
    }

    stepBullets(dt) {
      const bl = this.bullets;
      for (const b of bl) {
        b.life -= dt;
        b.x = wrapX(b.x + b.vx * dt);
        b.y += b.vy * dt;
        if (b.life <= 0) continue;
        if (b.y > terrain(b.x)) { b.life = 0; this.event('dust', b.x, b.y); continue; }
        for (const p of this.planes) {
          if (p.st !== 'fly' || p.side === b.side) continue;
          const r = PLANES[p.type].r + 3;
          if (Math.abs(dx(b.x, p.x)) < r && Math.abs(p.y - b.y) < r &&
              Math.hypot(dx(b.x, p.x), p.y - b.y) < r) {
            b.life = 0;
            this.damage(p, b.dmg, b.owner);
            this.event('hit', b.x, b.y);
            break;
          }
        }
        if (b.life <= 0) continue;
        for (const t of this.turrets) {
          if (t.side === b.side) continue;
          if (Math.hypot(dx(b.x, t.x), t.y - 8 - b.y) < 20) {
            b.life = 0; t.hp -= b.dmg; this.event('hit', b.x, b.y);
            if (t.hp <= 0) { this.event('boom', t.x, t.y, 1.2); this.creditKill(b.owner); }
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
        if (boom) {
          b.dead = true;
          this.event('boom', b.x, b.y, 1.8);
          for (const p of this.planes) {
            if (p.st !== 'fly' || p.side === b.side) continue;
            const d = Math.hypot(dx(b.x, p.x), p.y - b.y);
            if (d < 95) this.damage(p, 16 * (1 - d / 160), b.owner);
          }
          for (const t of this.turrets) {
            if (t.side === b.side) continue;
            if (Math.abs(dx(b.x, t.x)) < 70 && Math.abs(t.y - b.y) < 70) {
              t.hp -= 10;
              if (t.hp <= 0) { this.event('boom', t.x, t.y, 1.4); this.creditKill(b.owner); }
            }
          }
        }
      }
      this.bombs = this.bombs.filter((b) => !b.dead);
    }

    stepTurrets(dt) {
      for (const t of this.turrets) {
        t.cd -= dt;
        let best = null, bd = 1150;
        for (const p of this.planes) {
          if (p.st !== 'fly' || p.side === t.side) continue;
          const d = Math.hypot(dx(t.x, p.x), p.y - t.y);
          if (d < bd) { bd = d; best = p; }
        }
        if (!best) continue;
        const flight = bd / 520;
        const tx = dx(t.x, best.x) + best.vx * flight;
        const ty = best.y - t.y + best.vy * flight;
        t.ang = Math.atan2(ty, tx);
        if (t.cd <= 0) {
          t.cd = 0.55 + (1 - t.skill) * 0.5;
          const ang = t.ang + (this.rand() - 0.5) * (0.35 - t.skill * 0.22);
          this.bullets.push({ x: t.x, y: t.y - 14, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520, life: 2.2, side: t.side, owner: 0, dmg: 1.2, flak: true });
          this.event('flak', t.x, t.y - 14);
        }
      }
    }

    collidePlanes(dt) {
      const ps = this.planes;
      for (let i = 0; i < ps.length; i++) {
        const a = ps[i];
        if (a.st !== 'fly') continue;
        for (let j = i + 1; j < ps.length; j++) {
          const b = ps[j];
          if (b.st !== 'fly') continue;
          const lim = (PLANES[a.type].r + PLANES[b.type].r) * 0.75;
          if (Math.abs(dx(a.x, b.x)) < lim && Math.abs(a.y - b.y) < lim && Math.hypot(dx(a.x, b.x), a.y - b.y) < lim) {
            if (a.inv > 0 || b.inv > 0) continue;
            this.damage(a, 11, b.id); this.damage(b, 11, a.id);
            this.event('boom', (a.x + b.x) / 2, (a.y + b.y) / 2, 0.8);
            // odraz
            const nx = dx(a.x, b.x), ny = b.y - a.y, d = Math.hypot(nx, ny) || 1;
            a.x = wrapX(a.x - (nx / d) * 14); a.y -= (ny / d) * 14;
            b.x = wrapX(b.x + (nx / d) * 14); b.y += (ny / d) * 14;
          }
        }
      }
    }

    damage(p, amt, owner) {
      if (p.st !== 'fly' || p.inv > 0) return;
      p.hp -= amt;
      p.hitT = 0.25;
      p.lastHitBy = owner;
      if (p.hp <= 0) this.killPlane(p, owner, false);
    }

    creditKill(ownerId) {
      const o = this.planeById(ownerId);
      if (o && o.slot >= 0) this.slots[o.slot].kills++;
    }

    killPlane(p, owner, crash) {
      if (p.st !== 'fly') return;
      p.hp = 0;
      p.st = 'wreck';
      p.spin = (this.rand() < 0.5 ? -1 : 1) * (2 + this.rand() * 3);
      if (!owner && p.lastHitBy) owner = p.lastHitBy;
      const o = owner ? this.planeById(owner) : null;
      if (o && o.slot >= 0 && o.side !== p.side) this.slots[o.slot].kills++;
      if (p.slot >= 0) this.slots[p.slot].deaths = (this.slots[p.slot].deaths || 0) + 1;
      this.event('down', p.x, p.y, 1, { id: p.id });
    }

    stepSlots(dt) {
      for (let s = 0; s < this.slots.length; s++) {
        const sl = this.slots[s];
        const p = this.planeById(sl.pid);
        if (p && p.st !== 'gone') continue;
        if (this.over) continue;
        if (sl.respawnT <= 0 && !sl.waiting) {
          // právě zničen
          if (this.mode === 'bots') sl.lives--;
          sl.waiting = true;
          sl.respawnT = 2.6;
        }
        sl.respawnT -= dt;
        if (sl.respawnT <= 0 && sl.waiting) {
          if (this.mode === 'bots' && sl.lives <= 0) {
            if (!this.over) { this.over = { win: false }; this.overT = 0; }
            continue;
          }
          sl.waiting = false;
          let sx = sl.spawnX;
          for (const q of this.planes) {
            if (q.st === 'fly' && q.side !== sl.side && Math.abs(dx(sx, q.x)) < 500) { sx = wrapX(sx + 1000); break; }
          }
          const ang = s === 0 ? 0 : Math.PI;
          const np = this.spawn(sl.type, sl.side, sx, -650, ang, { slot: s, inv: 2.2 });
          sl.pid = np.id;
          this.event('respawn', np.x, np.y);
        }
      }
    }

    checkOver(dt) {
      if (this.over) { this.overT += dt; return; }
      if (this.mode === 'bots') {
        const alive = this.planes.some((p) => p.slot < 0 && p.st === 'fly');
        if (!alive) { this.over = { win: true }; this.overT = 0; }
      } else {
        for (let s = 0; s < this.slots.length; s++) {
          if (this.slots[s].kills >= this.target) { this.over = { winner: s }; this.overT = 0; }
        }
      }
    }

    // ------------------------------------------------------------
    // Online: snapshot hostitele -> klient
    snapshot() {
      const ev = this.netEvents; this.netEvents = [];
      return {
        t: this.t,
        planes: this.planes.map((p) => ({
          id: p.id, type: p.type, side: p.side, slot: p.slot, x: p.x, y: p.y, a: p.a, f: p.f, fs: p.fs,
          v: p.v, vx: p.vx, vy: p.vy, thr: p.thr, hp: p.hp, maxhp: p.maxhp, st: p.st, inv: p.inv,
          hitT: p.hitT, ammo: p.ammo, bombs: p.bombs, stalled: p.stalled,
        })),
        bullets: this.bullets.map((b) => [b.x, b.y, b.vx, b.vy, b.side, b.flak ? 1 : 0]),
        bombs: this.bombs.map((b) => [b.x, b.y, b.vx, b.vy]),
        slots: this.slots.map((s) => ({ pid: s.pid, kills: s.kills, lives: s.lives, respawnT: s.respawnT, waiting: s.waiting, deaths: s.deaths || 0 })),
        over: this.over,
        events: ev,
      };
    }

    applySnapshot(s) {
      this.t = s.t;
      this.planes = s.planes;
      this.bullets = s.bullets.map((b) => ({ x: b[0], y: b[1], vx: b[2], vy: b[3], side: b[4], flak: b[5] }));
      this.bombs = s.bombs.map((b) => ({ x: b[0], y: b[1], vx: b[2], vy: b[3] }));
      for (const sl of s.slots) { /* sloty */ }
      this.slots = s.slots.map((sl, i) => Object.assign({}, this.slots[i] || {}, sl, { type: this.cfg.players[i].type, side: PLANES[this.cfg.players[i].type].side }));
      this.over = s.over;
      for (const e of s.events) this.events.push(e);
    }

    // klient: dopočítání pohybu mezi snapshoty
    extrapolate(dt) {
      for (const p of this.planes) {
        if (p.st === 'gone') continue;
        if (p.st === 'wreck') p.vy += 340 * dt;
        p.x = wrapX(p.x + p.vx * dt);
        p.y += p.vy * dt;
        p.fs += (p.f - p.fs) * Math.min(1, dt * 14);
      }
      for (const b of this.bullets) { b.x = wrapX(b.x + b.vx * dt); b.y += b.vy * dt; }
      for (const b of this.bombs) { b.vy += 380 * dt; b.x = wrapX(b.x + b.vx * dt); b.y += b.vy * dt; }
    }
  }

  DF.Game = Game;
})();
