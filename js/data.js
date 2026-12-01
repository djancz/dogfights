/* Dogfights – data: konstanty, typy letadel, levely */
(function () {
  const DF = (window.DF = window.DF || {});

  DF.W = 12288; // šířka světa (zacyklený)
  DF.G = 260; // gravitace působící na rychlost
  DF.CEIL = -2700; // strop

  // side: 0 = spojenci, 1 = osa; era: 1 = WWI, 2 = WWII
  DF.PLANES = {
    // ---------- 1. světová ----------
    camel: { era: 1, side: 0, name: 'Sopwith Camel', nation: 'GB', cls: 'light', art: 'biplane',
      hp: 16, vmin: 115, vmax: 285, stall: 88, turn: 3.0, fire: 0.09, bombs: 0, r: 20, len: 56,
      body: '#6b6a3a', wing: '#8a8a52', accent: '#caa24a', under: '#b9b17a' },
    se5: { era: 1, side: 0, name: 'S.E.5a', nation: 'GB', cls: 'std', art: 'biplane',
      hp: 19, vmin: 130, vmax: 315, stall: 100, turn: 2.5, fire: 0.085, bombs: 0, r: 20, len: 58,
      body: '#4f5e3a', wing: '#6e7c4c', accent: '#b8b8b8', under: '#c1bb95' },
    dri: { era: 1, side: 1, name: 'Fokker Dr.I', nation: 'DE', cls: 'light', art: 'triplane',
      hp: 15, vmin: 105, vmax: 270, stall: 82, turn: 3.25, fire: 0.09, bombs: 0, r: 19, len: 50,
      body: '#a21a1a', wing: '#b8261f', accent: '#1b1b1b', under: '#c64a3c' },
    albatros: { era: 1, side: 1, name: 'Albatros D.V', nation: 'DE', cls: 'std', art: 'biplane',
      hp: 19, vmin: 130, vmax: 322, stall: 100, turn: 2.4, fire: 0.085, bombs: 0, r: 20, len: 58,
      body: '#4a5560', wing: '#667380', accent: '#d8d2b8', under: '#aeb6bd' },
    handley: { era: 1, side: 0, name: 'Handley Page', nation: 'GB', cls: 'bomber', art: 'bomber1',
      hp: 40, vmin: 95, vmax: 185, stall: 60, turn: 0.9, fire: 0.18, bombs: 0, r: 40, len: 120,
      body: '#6f7348', wing: '#8a8d5d', accent: '#caa24a', under: '#b9b17a' },
    gotha: { era: 1, side: 1, name: 'Gotha G.V', nation: 'DE', cls: 'bomber', art: 'bomber1',
      hp: 40, vmin: 95, vmax: 185, stall: 60, turn: 0.9, fire: 0.18, bombs: 0, r: 40, len: 120,
      body: '#6a6e72', wing: '#8b8f92', accent: '#d8d2b8', under: '#b6b9ba' },
    // ---------- 2. světová ----------
    spit: { era: 2, side: 0, name: 'Spitfire', nation: 'GB', cls: 'std', art: 'mono',
      hp: 21, vmin: 150, vmax: 400, stall: 115, turn: 2.45, fire: 0.075, bombs: 2, r: 20, len: 62,
      body: '#56653c', wing: '#4d5a37', accent: '#2f3d5e', under: '#9fb0b3', cam: '#6e5a3a', spin: '#222' },
    mustang: { era: 2, side: 0, name: 'P-51 Mustang', nation: 'US', cls: 'ace', art: 'mono',
      hp: 25, vmin: 160, vmax: 430, stall: 125, turn: 2.05, fire: 0.07, bombs: 4, r: 20, len: 66,
      body: '#b9bec2', wing: '#aab0b5', accent: '#2f4a8a', under: '#d3d7d9', cam: '#a2a8ad', spin: '#a21a1a' },
    bf109: { era: 2, side: 1, name: 'Messerschmitt Bf 109', nation: 'DE', cls: 'std', art: 'mono',
      hp: 21, vmin: 150, vmax: 410, stall: 115, turn: 2.45, fire: 0.075, bombs: 2, r: 20, len: 60,
      body: '#6e7a82', wing: '#5f6b73', accent: '#e6d34a', under: '#a9b9c4', cam: '#4d5a44', spin: '#d8b020' },
    zero: { era: 2, side: 1, name: 'Mitsubishi A6M Zero', nation: 'JP', cls: 'light', art: 'mono',
      hp: 15, vmin: 130, vmax: 372, stall: 100, turn: 3.0, fire: 0.075, bombs: 2, r: 19, len: 60,
      body: '#c5cbc0', wing: '#b8bfb3', accent: '#b01515', under: '#dfe3d8', cam: '#c5cbc0', spin: '#1b1b1b' },
    lanc: { era: 2, side: 0, name: 'Lancaster', nation: 'GB', cls: 'bomber', art: 'bomber2',
      hp: 55, vmin: 130, vmax: 235, stall: 80, turn: 0.8, fire: 0.14, bombs: 0, r: 46, len: 140,
      body: '#3f4a36', wing: '#4a5640', accent: '#2f3d5e', under: '#1f2430' },
    he111: { era: 2, side: 1, name: 'Heinkel He 111', nation: 'DE', cls: 'bomber', art: 'bomber2',
      hp: 52, vmin: 130, vmax: 240, stall: 80, turn: 0.8, fire: 0.14, bombs: 0, r: 44, len: 130,
      body: '#59656e', wing: '#4b565e', accent: '#e6d34a', under: '#9aa7b0' },
  };

  // které letadlo hrají boti v dané éře za danou stranu podle role
  DF.ROSTER = {
    1: {
      1: { light: 'dri', std: 'albatros', ace: 'dri', bomber: 'gotha' },
      0: { light: 'camel', std: 'se5', ace: 'se5', bomber: 'handley' },
    },
    2: {
      1: { light: 'zero', std: 'bf109', ace: 'bf109', bomber: 'he111' },
      0: { light: 'spit', std: 'spit', ace: 'mustang', bomber: 'lanc' },
    },
  };

  DF.PLAYER_CHOICES = {
    1: { 0: ['camel', 'se5'], 1: ['dri', 'albatros'] },
    2: { 0: ['spit', 'mustang'], 1: ['bf109', 'zero'] },
  };

  // témata oblohy
  DF.THEMES = {
    day: { sky: ['#5fa2d8', '#9cc9e6', '#dcecf0'], sun: true, clouds: 14, haze: 0.35, light: 1 },
    dawn: { sky: ['#4a5f94', '#d58f7c', '#f3cf9a'], sun: true, sunLow: true, clouds: 10, haze: 0.5, light: 0.9 },
    fog: { sky: ['#8f9ba0', '#b4bdbf', '#cfd3d0'], clouds: 6, haze: 0.8, light: 0.85 },
    dusk: { sky: ['#2c3a6b', '#b25a57', '#f0a45f'], sun: true, sunLow: true, clouds: 12, haze: 0.5, light: 0.7 },
    overcast: { sky: ['#6b7479', '#8c969a', '#aeb4b4'], clouds: 26, dark: true, haze: 0.6, light: 0.75 },
    storm: { sky: ['#2d363e', '#505b62', '#7a8486'], clouds: 30, dark: true, rain: true, haze: 0.7, light: 0.6 },
    night: { sky: ['#050913', '#0d1830', '#1c2b4a'], stars: true, moon: true, clouds: 8, night: true, haze: 0.5, light: 0.4 },
    sunset: { sky: ['#32265a', '#c0524e', '#f6b25c'], sun: true, sunLow: true, clouds: 14, haze: 0.5, light: 0.65 },
  };

  // 10 levelů podle obtížnosti. enemies: [role, počet, skill]
  DF.LEVELS = [
    { name: 'První vzlet', theme: 'day', enemies: [['light', 1, 0.12]], aa: 0 },
    { name: 'Ranní hlídka', theme: 'dawn', enemies: [['light', 2, 0.22]], aa: 0 },
    { name: 'Mlha nad frontou', theme: 'fog', enemies: [['light', 2, 0.32], ['std', 1, 0.32]], aa: 0 },
    { name: 'Bombardér v dohledu', theme: 'day', enemies: [['bomber', 1, 0.4], ['light', 2, 0.4]], aa: 0 },
    { name: 'Soumrak', theme: 'dusk', enemies: [['std', 3, 0.5]], aa: 2 },
    { name: 'Zataženo', theme: 'overcast', enemies: [['std', 4, 0.55]], aa: 2 },
    { name: 'Eso nad frontou', theme: 'sunset', enemies: [['ace', 1, 0.85], ['std', 2, 0.55]], aa: 3 },
    { name: 'Bouře', theme: 'storm', enemies: [['std', 4, 0.65], ['bomber', 1, 0.6]], aa: 3 },
    { name: 'Noční nálet', theme: 'night', enemies: [['std', 3, 0.72], ['light', 1, 0.72], ['bomber', 1, 0.7]], aa: 4 },
    { name: 'Velké finále', theme: 'sunset', enemies: [['ace', 2, 0.88], ['std', 3, 0.78], ['bomber', 1, 0.8]], aa: 5 },
  ];

  // ---------- pomocné funkce světa ----------
  const W = DF.W;
  const TAU = Math.PI * 2;
  DF.wrapX = (x) => ((x % W) + W) % W;
  DF.dx = (a, b) => { // nejkratší vzdálenost b - a ve zacyklném světě
    let d = (b - a) % W;
    if (d > W / 2) d -= W; else if (d < -W / 2) d += W;
    return d;
  };
  DF.wrapAngle = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
  DF.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  DF.terrain = (x) => { // y povrchu země
    const k = TAU / W;
    return -(55 + 38 * Math.sin(3 * k * x + 1.3) + 26 * Math.sin(7 * k * x + 0.4) +
      14 * Math.sin(17 * k * x + 2.0) + 8 * Math.sin(35 * k * x));
  };

  // deterministický PRNG
  DF.rng = (seed) => {
    let s = seed >>> 0 || 1;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
})();
