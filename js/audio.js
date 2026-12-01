/* Dogfights – syntetizovaný zvuk (WebAudio) */
(function () {
  const DF = window.DF;
  let ctx = null, master = null, noiseBuf = null, eng = null;
  let muted = false;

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
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; if (eng) eng.g.gain.value = 0; return muted; },
    isMuted() { return muted; },
    // vol 0..1 podle vzdálenosti
    shot(vol) { noise(0.07, 2600, 500, 0.16 * vol); },
    hit(vol) { noise(0.05, 4200, 1500, 0.1 * vol, 'bandpass'); tone(900, 0.04, 0.03 * vol, 'square', 400); },
    boom(size, vol) { noise(0.5 + size * 0.35, 900, 60, 0.5 * vol * Math.min(1.4, size)); tone(80, 0.4, 0.25 * vol, 'sine', 30); },
    flak(vol) { noise(0.14, 700, 120, 0.2 * vol); },
    bomb() { tone(900, 0.7, 0.07, 'sine', 200); },
    click() { tone(520, 0.05, 0.08, 'square', 760); },
    down(vol) { tone(700, 0.9, 0.08 * vol, 'sawtooth', 90); },
    engine(on, speed, thr, era) {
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
      const base = (era === 1 ? 42 : 58) + speed * 0.14 + thr * 16;
      eng.o1.frequency.setTargetAtTime(base, t, 0.08);
      eng.o2.frequency.setTargetAtTime(base * 1.505, t, 0.08);
      eng.f.frequency.setTargetAtTime(260 + thr * 380, t, 0.1);
      eng.g.gain.setTargetAtTime(on && !muted ? 0.05 + thr * 0.035 : 0, t, 0.15);
    },
  };
})();
