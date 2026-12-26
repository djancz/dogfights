/* Dogfights – syntetizovaný zvuk (WebAudio) a generovaná hudba */
(function () {
  const DF = window.DF;
  let ctx = null, master = null, sfx = null, noiseBuf = null, eng = null;
  let muted = false, cockpitT = 0, jet = null, foe = null, whizzT = 0, markT = -1;
  // rána podle éry: délka, šum od–do, tón těla (Hz), hlasitost vlastního kulometu (změřená tak, aby nezanikla pod motorem a hudbou)
  const GUNS = { 1: [0.08, 2200, 420, 120, 0.36], 2: [0.07, 2700, 520, 150, 0.34], 3: [0.055, 3500, 700, 95, 0.26] };
  let shotT = 0;
  const cough = { until: 0, next: 0 }; // vynechávání motoru těsně nad pádovou rychlostí
  const MASTER = 0.75;
  // hlasitost efektů a hudby po čtvrtinách (0–4)
  const VOL = 4, vol = { sound: VOL, music: VOL };
  try { (localStorage.getItem('df_vol') || '').split('|').forEach((v, i) => { if (/^[0-4]$/.test(v)) vol[i ? 'music' : 'sound'] = +v; }); } catch (e) { /* nic */ }
  const gainOf = (k) => Math.pow(vol[k] / VOL, 1.6); // ucho vnímá hlasitost zhruba logaritmicky
  let dull = null, drag = 1; // záběr po konci hry: efekty zní tlumeně a protáhle
  let pan = 0; // stereo poloha právě spouštěného zvuku (-1 vlevo … 1 vpravo)

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    // omezovač na výstupu: souběh výbuchů, střelby a hudby se nesmí přebudit
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 10; lim.attack.value = 0.004; lim.release.value = 0.18;
    lim.connect(ctx.destination);
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER;
    master.connect(lim);
    sfx = ctx.createGain(); sfx.gain.value = gainOf('sound'); sfx.connect(master);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // na skryté kartě zvuk stojí (motor ani hudba nehrají do prázdna)
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
  }

  // výstup efektu: podle polohy vlevo / vpravo
  function out(p) {
    if (!p || !ctx.createStereoPanner) return sfx;
    const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(sfx);
    return n;
  }

  function noise(dur, f0, f1, vol, type, p) {
    if (!ctx || muted) return;
    dur *= drag;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type || 'lowpass';
    const t = ctx.currentTime;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out(p == null ? pan : p));
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  function tone(freq, dur, vol, type, slide, p) {
    if (!ctx || muted) return;
    dur *= drag; freq /= Math.sqrt(drag); if (slide) slide /= Math.sqrt(drag);
    const o = ctx.createOscillator();
    o.type = type || 'square';
    const t = ctx.currentTime;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out(p == null ? pan : p));
    o.start(t); o.stop(t + dur + 0.02);
  }

  // ------------------------------------------------------------ hudba
  // Skládá se za běhu po šestnáctinách: osmitaktový postup akordů, basa, plocha, motiv z tónů akordu a bicí.
  // Nálada: 'menu' (klid), 'calm' (let), 'fight' (nepřítel blízko), 'boss' (obr: těžší a hlubší boj); střídá se vždy na začátku doby.
  const SONGS = {
    // root = tónika (MIDI), prog = [posun základního tónu, mollový?], bpm podle nálady
    1: { root: 50, bpm: { menu: 80, calm: 100, fight: 116 }, lead: 'sawtooth', cut: 1500, march: true,
      prog: [[0, 1], [-4, 0], [3, 0], [-2, 0], [5, 1], [0, 1], [7, 0], [7, 0]] },
    2: { root: 48, bpm: { menu: 76, calm: 104, fight: 126 }, lead: 'sawtooth', cut: 1900, march: true,
      prog: [[0, 1], [0, 1], [-4, 0], [3, 0], [5, 1], [0, 1], [-4, 0], [7, 0]] },
    3: { root: 52, bpm: { menu: 84, calm: 112, fight: 132 }, lead: 'square', cut: 1300, march: false,
      prog: [[0, 1], [0, 1], [-4, 0], [-2, 0], [0, 1], [3, 0], [-4, 0], [-2, 0]] },
  };
  // rytmy motivu: šestnáctiny, na kterých zazní tón (na těžké době vždy tón akordu)
  const RHYTHMS = [[0, 6, 8, 12], [0, 4, 6, 8], [0, 3, 6, 8, 12], [0, 8, 10, 12], [0, 6, 12, 14]];
  const MUSIC_VOL = 0.62;
  const mus = { on: true, bus: null, timer: null, mood: null, era: 1, step: 0, t: 0, motif: [], songEra: 0 };
  try { if (localStorage.getItem('df_music') === '0') mus.on = false; } catch (e) { /* nic */ }
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function note(type, midi, t, dur, vol, cut, attack) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.value = hz(midi);
    f.type = 'lowpass'; f.frequency.value = cut;
    const a = Math.min(attack || 0.012, dur * 0.4);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setValueAtTime(vol, t + Math.max(a, dur * 0.55));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(mus.bus);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function drum(kind, t, vol) {
    const g = ctx.createGain(); g.connect(mus.bus);
    if (kind === 'kick') {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); o.start(t); o.stop(t + 0.2);
      return;
    }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = kind === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'hat' ? 7000 : 1900; f.Q.value = 0.8;
    const len = kind === 'hat' ? 0.04 : 0.11;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f); f.connect(g); s.start(t, Math.random()); s.stop(t + len + 0.02);
  }

  // motiv na čtyři takty (opakuje se s jinými akordy, aby byl k zapamatování): [krok, stupeň akordu, oktáva]
  function makeMotif(seed) {
    const r = DF.rng(seed), out = [];
    const bars = [];
    for (let b = 0; b < 2; b++) {
      const rh = RHYTHMS[Math.floor(r() * RHYTHMS.length)];
      let deg = Math.floor(r() * 3);
      bars.push(rh.map((st, i) => { if (i) deg = Math.max(0, Math.min(5, deg + [-1, 1, 1, -1, 2, -2][Math.floor(r() * 6)])); return [st, deg]; }));
    }
    for (const b of [0, 1, 0, 1]) out.push(bars[b]);
    return out;
  }

  function playStep(song, mood, step, t, s16) {
    const bar = Math.floor(step / 16) % 8, st = step % 16;
    const [off, minor] = song.prog[bar];
    const root = song.root + off, chord = [0, minor ? 3 : 4, 7];
    const boss = mood === 'boss', fight = mood === 'fight' || boss, menu = mood === 'menu';
    if (boss && st % 8 === 0) { note('sawtooth', root - 12, t, s16 * 7, 0.075, 360, 0.02); note('sawtooth', root - 5, t, s16 * 7, 0.05, 420, 0.02); } // dunivá kvinta v basu
    if (st === 0) for (let i = 0; i < 3; i++) note('sawtooth', root + chord[i] + (i ? 0 : 12), t, s16 * 16.4, menu ? 0.046 : 0.022, menu ? 620 : 520, 0.35);
    // basa
    if (fight ? st % 2 === 0 : st % 8 === 0) note('triangle', root - 12 + (fight && st % 8 === 6 ? 7 : 0), t, s16 * (fight ? 1.8 : 6), fight ? 0.17 : 0.15, 420);
    // motiv: v boji zní každé druhé čtyřtaktí, jinak ho nese jen polovina hlasitosti
    const sing = boss ? true : fight ? Math.floor(step / 64) % 2 === 1 : menu ? true : Math.floor(step / 64) % 2 === 0;
    if (sing) {
      const m = mus.motif[bar % 4], i = m.findIndex((q) => q[0] === st);
      if (i >= 0) {
        const deg = m[i][1], end = i + 1 < m.length ? m[i + 1][0] : 16;
        note(menu ? 'triangle' : song.lead, root + (boss ? 0 : 12) + chord[deg % 3] + 12 * Math.floor(deg / 3), t, s16 * (end - st) * 0.92, menu ? 0.1 : boss ? 0.07 : fight ? 0.05 : 0.036, song.cut, 0.03);
      }
    }
    // bicí
    if (menu) return;
    if (boss && st % 4 === 0) drum('kick', t, st % 8 ? 0.26 : 0.4);
    if (song.march) { // vířivý bubínek
      if (st % 4 === 0) drum('snare', t, st % 8 === 4 ? 0.12 : 0.05);
      if (fight && (st === 10 || st === 11 || st === 14 || st === 15)) drum('snare', t, 0.05);
      if (st === 0 || (fight && st === 8)) drum('kick', t, fight ? 0.34 : 0.22);
    } else {
      if (fight ? st % 4 === 0 : st % 16 === 0) drum('kick', t, 0.32);
      if (fight && st % 8 === 4) drum('snare', t, 0.12);
      if (st % 4 === 2 || (fight && st % 2 === 0)) drum('hat', t, 0.045);
    }
  }

  function applyVol() { // uložit a poslat do zvukového řetězce
    try { localStorage.setItem('df_vol', vol.sound + '|' + vol.music); } catch (e) { /* nic */ }
    if (sfx) sfx.gain.setTargetAtTime(gainOf('sound'), ctx.currentTime, 0.02);
    if (mus.bus) mus.bus.gain.setTargetAtTime(musicGain(), ctx.currentTime, 0.02);
  }
  const musicGain = () => (mus.on ? MUSIC_VOL * gainOf('music') * (mus.duck || mus.hush ? 0.55 : 1) : 0);

  function tick() {
    if (!ctx || ctx.state !== 'running' || !mus.mood) return;
    const now = ctx.currentTime;
    if (mus.t < now - 0.3) mus.t = now + 0.06; // po pauze nedohánět zameškané doby
    while (mus.t < now + 0.32) {
      if (mus.step % 4 === 0 && mus.cur !== mus.mood) mus.cur = mus.mood;
      if (mus.songEra !== mus.era) { mus.songEra = mus.era; mus.step = 0; mus.cur = mus.mood; mus.motif = makeMotif(31 * mus.era + 7); }
      const song = SONGS[mus.era] || SONGS[1];
      const s16 = 60 / (song.bpm[mus.cur] || song.bpm.fight - 10) / 4;
      if (mus.on && !muted) playStep(song, mus.cur, mus.step, mus.t, s16);
      mus.t += s16; mus.step++;
    }
  }

  DF.Audio = {
    resume() { init(); if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume(); },
    toggleMute() { // M: ztiší všechno
      muted = !muted;
      if (!muted && !vol.sound && !(vol.music && mus.on)) { vol.sound = VOL; applyVol(); } // znovu zapnutý zvuk musí být slyšet; ztišené efekty při hrající hudbě jsou ale volba hráče
      if (master) master.gain.value = muted ? 0 : MASTER;
      for (const e of [eng, jet, foe]) if (e) for (const k of ['g', 'og']) if (e[k]) e[k].gain.value = 0;
      return muted;
    },
    // hudba: vlastní vypínač, volba se pamatuje
    toggleMusic() {
      mus.on = !(mus.on && vol.music);
      if (!vol.music) { vol.music = VOL; applyVol(); }
      try { localStorage.setItem('df_music', mus.on ? '1' : '0'); } catch (e) { /* nic */ }
      if (mus.bus) mus.bus.gain.setTargetAtTime(musicGain(), ctx.currentTime, 0.08);
      return mus.on;
    },
    // hlasitost 'sound' | 'music' v procentech; 0 = není slyšet (ztišeno klávesou, vypnuto nebo staženo na nulu)
    volume(k) { return muted || (k === 'music' && !mus.on) ? 0 : vol[k] * 100 / VOL; },
    // o stupeň tišeji, z nuly zpět na maximum
    cycleVolume(k) {
      if (!this.volume(k)) { if (muted) this.toggleMute(); if (k === 'music' && !mus.on) this.toggleMusic(); if (!vol[k]) vol[k] = VOL; } else vol[k]--;
      applyVol();
    },
    thunder(near) { // hrom přijde po blesku: čím dál, tím později a tišeji
      const v = 0.25 + 0.75 * near;
      setTimeout(() => { if (near > 0.6) noise(0.3, 3800, 300, 0.3 * v, 'lowpass', 0); noise(2.8, 420, 45, 0.55 * v, 'lowpass', 0); tone(52, 1.6, 0.16 * v, 'sine', 30, 0); }, 150 + 1300 * (1 - near));
    },
    // volá se každý snímek; mood: 'menu' | 'calm' | 'fight' | null (ticho)
    music(mood, era) {
      if (!ctx) return;
      mus.mood = mood; mus.era = era;
      if (!mus.bus) {
        mus.bus = ctx.createGain(); mus.bus.gain.value = musicGain(); mus.bus.connect(master);
        mus.cur = mood; mus.timer = setInterval(tick, 90);
      }
    },
    // rozhodnuto, ale ještě se dolétává: hudba ztichne, ať vynikne dopad
    hush(on) { if (on !== !!mus.hush) { mus.hush = on; if (mus.bus) mus.bus.gain.setTargetAtTime(musicGain(), ctx.currentTime, on ? 0.12 : 0.5); } },
    // záběr po konci hry: speed = rychlost přehrávání, null = konec záběru
    film(speed) {
      drag = speed == null ? 1 : Math.min(2.2, 1 / Math.max(0.2, speed));
      if (!ctx) return;
      if (!dull) { if (speed == null) return; dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.connect(master); }
      if (dull.on !== (speed != null)) { dull.on = speed != null; sfx.disconnect(); sfx.connect(dull.on ? dull : master); }
      if (dull.on) dull.frequency.setTargetAtTime(700 + 5200 * Math.pow(Math.min(1, speed), 2), ctx.currentTime, 0.05);
    },
    // stereo poloha pro následující zvuky; 0 = střed
    setPan(p) { pan = Math.max(-0.85, Math.min(0.85, p || 0)); },
    // vol 0..1 podle vzdálenosti
    // own: vlastní kulomet má i tělo rány; cizí palba se zahušťuje jen do určité míry, aby ji nepřehlušila
    shot(vol, era, own) {
      if (!ctx) return;
      const [dur, f0, f1, body, loud] = GUNS[era] || GUNS[1];
      if (own) { noise(dur, f0, f1, loud); tone(body, dur * 0.9, loud * 0.5, 'triangle', body * 0.55); return; }
      if (ctx.currentTime < shotT) return;
      shotT = ctx.currentTime + 0.045;
      noise(dur, f0 * 0.9, f1, 0.14 * vol);
    },
    hit(vol) { noise(0.05, 4200, 1500, 0.1 * vol, 'bandpass'); tone(900, 0.04, 0.03 * vol, 'square', 400); },
    // potvrzení vlastního zásahu: nejvýš jednou za 80 ms, první po odmlce zazvoní víc
    hitMark() {
      if (!ctx || ctx.currentTime < markT + 0.08) return;
      if (ctx.currentTime > markT + 0.4) { tone(2350, 0.11, 0.045, 'triangle', 1900, 0); noise(0.05, 5200, 2600, 0.09, 'bandpass', 0); }
      markT = ctx.currentTime; tone(1500, 0.045, 0.05, 'triangle', 2100, 0);
    },
    hurt() { noise(0.13, 900, 180, 0.26, 'lowpass', 0); tone(150, 0.1, 0.12, 'square', 70, 0); }, // zásah do vlastního letounu
    score(k) { tone(587, 0.1, 0.07, 'triangle', 587, 0); setTimeout(() => tone(880 + 60 * (k || 0), 0.2, 0.07, 'triangle', 880 + 60 * (k || 0), 0), 80); },
    wave() { tone(294, 0.28, 0.06, 'sawtooth', 294, 0); setTimeout(() => tone(392, 0.4, 0.06, 'sawtooth', 392, 0), 200); }, // houkačka: další vlna
    aceIn() { [196, 185, 131].forEach((q, i) => setTimeout(() => { tone(q, 0.42, 0.07, 'sawtooth', q * 0.99, 0); tone(q * 1.5, 0.42, 0.03, 'square', q * 1.5, 0); }, i * 240)); }, // hrozivý nástup esa
    goal(ok) { const f = ok ? [523, 659, 784] : [392, 330, 262]; f.forEach((q, i) => setTimeout(() => tone(q, 0.26, 0.07, 'triangle', q, 0), i * 130)); },
    // střela prosvištěla těsně kolem
    whizz(p) { if (!ctx || ctx.currentTime < whizzT) return; whizzT = ctx.currentTime + 0.07; noise(0.12, 5200, 1700, 0.13, 'bandpass', p); },
    shutter(vol) { noise(0.03, 5200, 2600, 0.3 * vol, 'highpass', 0); setTimeout(() => noise(0.05, 3800, 1200, 0.26 * vol, 'bandpass', 0), 70); setTimeout(() => tone(1320, 0.12, 0.05, 'triangle', 1760, 0), 160); }, // závěrka fotoaparátu
    boom(size, vol) { noise(0.5 + size * 0.35, 900, 60, 0.5 * vol * Math.min(1.4, size)); tone(80, 0.4, 0.25 * vol, 'sine', 30); },
    flak(vol) { noise(0.14, 700, 120, 0.2 * vol); },
    bomb(vol) { tone(900, 0.7, 0.07 * (vol == null ? 1 : vol), 'sine', 200); },
    click() { tone(520, 0.05, 0.08, 'square', 760, 0); },
    down(vol) { tone(700, 0.9, 0.08 * vol, 'sawtooth', 90); },
    missile(vol) { noise(1.1, 3000, 400, 0.22 * vol, 'bandpass'); noise(0.25, 1200, 200, 0.2 * vol); },
    flare(vol) { const p = pan; for (let i = 0; i < 3; i++) setTimeout(() => noise(0.08, 3500, 900, 0.12 * vol, 'highpass', p), i * 70); },
    flip() { noise(0.22, 600, 2200, 0.06, 'bandpass'); },
    ace(k) { if (k === 3) noise(0.9, 900, 200, 0.14); else noise(0.45, 500, 2400, 0.09, 'bandpass'); tone(440 + k * 110, 0.12, 0.05, 'triangle', 660 + k * 110); },
    pickup() { tone(660, 0.12, 0.08, 'triangle', 990); setTimeout(() => tone(990, 0.18, 0.08, 'triangle', 1320), 110); },
    baseDown(vol) { noise(1.6, 600, 40, 0.5 * vol); tone(55, 0.9, 0.3 * vol, 'sine', 25); },
    // kokpitové tóny: st = null | {warn, d} | {lock, locked}
    cockpit(st) {
      if (!ctx) return;
      const now = ctx.currentTime, duck = !!(st && st.warn);
      if (duck !== !!mus.duck) { mus.duck = duck; if (mus.bus) mus.bus.gain.setTargetAtTime(musicGain(), now, duck ? 0.06 : 0.7); } // před raketou hudba ustoupí varování
      if (muted) return;
      if (!st) { cockpitT = 0; return; }
      if (now < cockpitT) return;
      if (st.warn) { // varování: čím blíž raketa, tím rychlejší pípání
        tone(1250, 0.06, 0.07, 'square', 0, 0);
        cockpitT = now + Math.max(0.08, Math.min(0.4, st.d / 2500));
      } else if (st.locked) {
        tone(1650, 0.16, 0.035, 'sine', 0, 0); cockpitT = now + 0.15;
      } else if (st.lock) {
        tone(880, 0.05, 0.035, 'sine', 0, 0); cockpitT = now + 0.22;
      }
    },
    // motor nejbližšího nepřítele: st = null | { d: vzdálenost, p: stereo, v: rychlost, closing: přibližování (px/s) }
    foeEngine(st, era) {
      if (!ctx) return;
      const t = ctx.currentTime;
      if (!foe) {
        if (!st) return;
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
        const og = ctx.createGain(), ng = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'lowpass'; f.frequency.value = 600; g.gain.value = 0; og.gain.value = 1; ng.gain.value = 0;
        const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        o.connect(og); og.connect(f); n.connect(ng); ng.connect(f); f.connect(g);
        if (p) { g.connect(p); p.connect(sfx); } else g.connect(sfx);
        o.start(); n.start();
        foe = { o, f, g, p, tone: og, hiss: ng };
      }
      const near = st && !muted ? Math.max(0, 1 - st.d / 900) : 0;
      foe.g.gain.setTargetAtTime(near * near * (era === 3 ? 0.13 : 0.1), t, 0.1);
      if (!st) return;
      const dop = Math.max(0.75, Math.min(1.35, 1 + st.closing / 2400)); // přelet: tón nahoru a dolů
      foe.o.frequency.setTargetAtTime(((era === 1 ? 50 : 68) + st.v * 0.13) * dop, t, 0.06);
      foe.f.frequency.setTargetAtTime((era === 3 ? 900 : 520) * dop + near * 500, t, 0.08);
      foe.tone.gain.setTargetAtTime(era === 3 ? 0.15 : 1, t, 0.1);
      foe.hiss.gain.setTargetAtTime(era === 3 ? 1 : 0.08, t, 0.1);
      if (foe.p) foe.p.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, st.p)), t, 0.06);
    },
    // strain 0–1: jak blízko je pádová rychlost; motor při tom vynechává
    engine(on, speed, thr, era, ab, strain) {
      if (!ctx) return;
      if (strain > 0 && ctx.currentTime > cough.next) { cough.until = ctx.currentTime + 0.05; cough.next = ctx.currentTime + 0.12 + Math.random() * 0.34 * (1.5 - strain); }
      const dip = strain > 0 && ctx.currentTime < cough.until;
      if (!eng) {
        const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
        o1.type = 'sawtooth'; o2.type = 'square';
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
        const g = ctx.createGain(); g.gain.value = 0;
        o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfx);
        o1.start(); o2.start();
        eng = { o1, o2, f, g };
      }
      const t = ctx.currentTime;
      if (era === 3) {
        // proudový motor: šum (hukot) + vysoký tón turbíny
        if (!jet) {
          const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
          const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.7;
          const g = ctx.createGain(); g.gain.value = 0;
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 900;
          const og = ctx.createGain(); og.gain.value = 0;
          s.connect(f); f.connect(g); g.connect(sfx); o.connect(og); og.connect(sfx);
          s.start(); o.start();
          jet = { f, g, o, og };
        }
        const k = on && !muted ? 1 : 0;
        jet.f.frequency.setTargetAtTime(300 + thr * 500 + (ab ? 500 : 0), t, 0.2);
        jet.g.gain.setTargetAtTime(k * (0.06 + thr * 0.05 + (ab ? 0.09 : 0)) * (dip ? 0.35 : 1), t, strain > 0 ? 0.03 : 0.2);
        jet.o.frequency.setTargetAtTime(700 + speed * 0.9 + thr * 300, t, 0.2);
        jet.og.gain.setTargetAtTime(k * 0.006, t, 0.2);
        eng.g.gain.setTargetAtTime(0, t, 0.1);
        return;
      }
      if (jet) { jet.g.gain.setTargetAtTime(0, t, 0.1); jet.og.gain.setTargetAtTime(0, t, 0.1); }
      const base = (era === 1 ? 42 : 58) + speed * 0.14 + thr * 16;
      eng.o1.frequency.setTargetAtTime(base, t, 0.08);
      eng.o2.frequency.setTargetAtTime(base * 1.505, t, 0.08);
      eng.f.frequency.setTargetAtTime(260 + thr * 380, t, 0.1);
      eng.g.gain.setTargetAtTime(on && !muted ? (0.05 + thr * 0.035) * (dip ? 0.25 : 1) : 0, t, strain > 0 ? 0.02 : 0.15);
    },
  };
})();
