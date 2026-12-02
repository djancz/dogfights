/* Dogfights – syntetizovaný zvuk (WebAudio) */
(function () {
  const DF = window.DF;
  let ctx = null, master = null, noiseBuf = null, eng = null;
  let muted = false, cockpitT = 0, jet = null;

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  function noise(dur, f0, f1, vol, type) {
    if (!ctx || muted) return;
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
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  function tone(freq, dur, vol, type, slide) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator();
    o.type = type || 'square';
    const t = ctx.currentTime;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  DF.Audio = {
    resume() { init(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; if (eng) eng.g.gain.value = 0; if (jet) { jet.g.gain.value = 0; jet.og.gain.value = 0; } return muted; },
    isMuted() { return muted; },
    // vol 0..1 podle vzdálenosti
    shot(vol) { noise(0.07, 2600, 500, 0.16 * vol); },
    hit(vol) { noise(0.05, 4200, 1500, 0.1 * vol, 'bandpass'); tone(900, 0.04, 0.03 * vol, 'square', 400); },
    boom(size, vol) { noise(0.5 + size * 0.35, 900, 60, 0.5 * vol * Math.min(1.4, size)); tone(80, 0.4, 0.25 * vol, 'sine', 30); },
    flak(vol) { noise(0.14, 700, 120, 0.2 * vol); },
    bomb() { tone(900, 0.7, 0.07, 'sine', 200); },
    click() { tone(520, 0.05, 0.08, 'square', 760); },
    down(vol) { tone(700, 0.9, 0.08 * vol, 'sawtooth', 90); },
    missile(vol) { noise(1.1, 3000, 400, 0.22 * vol, 'bandpass'); noise(0.25, 1200, 200, 0.2 * vol); },
    flare(vol) { for (let i = 0; i < 3; i++) setTimeout(() => noise(0.08, 3500, 900, 0.12 * vol, 'highpass'), i * 70); },
    flip() { noise(0.22, 600, 2200, 0.06, 'bandpass'); },
    ace(k) { if (k === 3) noise(0.9, 900, 200, 0.14); else noise(0.45, 500, 2400, 0.09, 'bandpass'); tone(440 + k * 110, 0.12, 0.05, 'triangle', 660 + k * 110); },
    pickup() { tone(660, 0.12, 0.08, 'triangle', 990); setTimeout(() => tone(990, 0.18, 0.08, 'triangle', 1320), 110); },
    baseDown(vol) { noise(1.6, 600, 40, 0.5 * vol); tone(55, 0.9, 0.3 * vol, 'sine', 25); },
    // kokpitové tóny: st = null | {warn, d} | {lock, locked}
    cockpit(st) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      if (!st) { cockpitT = 0; return; }
      if (now < cockpitT) return;
      if (st.warn) { // varování: čím blíž raketa, tím rychlejší pípání
        tone(1250, 0.06, 0.07, 'square');
        cockpitT = now + Math.max(0.08, Math.min(0.4, st.d / 2500));
      } else if (st.locked) {
        tone(1650, 0.16, 0.035, 'sine'); cockpitT = now + 0.15;
      } else if (st.lock) {
        tone(880, 0.05, 0.035, 'sine'); cockpitT = now + 0.22;
      }
    },
    engine(on, speed, thr, era, ab) {
      if (!ctx) return;
      if (!eng) {
        const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
        o1.type = 'sawtooth'; o2.type = 'square';
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
        const g = ctx.createGain(); g.gain.value = 0;
        o1.connect(f); o2.connect(f); f.connect(g); g.connect(master);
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
          s.connect(f); f.connect(g); g.connect(master); o.connect(og); og.connect(master);
          s.start(); o.start();
          jet = { f, g, o, og };
        }
        const k = on && !muted ? 1 : 0;
        jet.f.frequency.setTargetAtTime(300 + thr * 500 + (ab ? 500 : 0), t, 0.2);
        jet.g.gain.setTargetAtTime(k * (0.06 + thr * 0.05 + (ab ? 0.09 : 0)), t, 0.2);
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
      eng.g.gain.setTargetAtTime(on && !muted ? 0.05 + thr * 0.035 : 0, t, 0.15);
    },
  };
})();
