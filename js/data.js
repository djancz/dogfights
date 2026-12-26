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
      hp: 16, vmin: 115, vmax: 285, stall: 88, turn: 3.0, fire: 0.09, bombs: 2, r: 20, len: 56,
      body: '#6b6a3a', wing: '#8a8a52', accent: '#caa24a', under: '#b9b17a' },
    se5: { era: 1, side: 0, name: 'S.E.5a', nation: 'GB', cls: 'std', art: 'biplane',
      hp: 19, vmin: 130, vmax: 315, stall: 100, turn: 2.5, fire: 0.085, bombs: 2, r: 20, len: 58,
      body: '#4f5e3a', wing: '#6e7c4c', accent: '#b8b8b8', under: '#c1bb95' },
    dri: { era: 1, side: 1, name: 'Fokker Dr.I', nation: 'DE', cls: 'light', art: 'triplane',
      hp: 15, vmin: 105, vmax: 270, stall: 82, turn: 3.25, fire: 0.09, bombs: 2, r: 19, len: 50,
      body: '#a21a1a', wing: '#b8261f', accent: '#1b1b1b', under: '#c64a3c' },
    albatros: { era: 1, side: 1, name: 'Albatros D.V', nation: 'DE', cls: 'std', art: 'biplane',
      hp: 19, vmin: 130, vmax: 322, stall: 100, turn: 2.4, fire: 0.085, bombs: 2, r: 20, len: 58,
      body: '#4a5560', wing: '#667380', accent: '#d8d2b8', under: '#aeb6bd' },
    nieuport: { era: 1, side: 0, name: 'Nieuport 17', nation: 'FR', cls: 'light', art: 'biplane',
      hp: 16, vmin: 112, vmax: 300, stall: 86, turn: 3.05, fire: 0.1, bombs: 2, r: 19, len: 52,
      body: '#a9adae', wing: '#b7bbbb', accent: '#2f4a8a', under: '#d2d5d4' },
    dvii: { era: 1, side: 1, name: 'Fokker D.VII', nation: 'DE', cls: 'std', art: 'biplane',
      hp: 20, vmin: 122, vmax: 310, stall: 92, turn: 2.6, fire: 0.09, bombs: 2, r: 20, len: 57,
      body: '#4d5a48', wing: '#6f6a86', accent: '#e4dcc0', under: '#9aa398' },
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
      hp: 17, vmin: 130, vmax: 372, stall: 100, turn: 3.0, fire: 0.075, bombs: 2, r: 19, len: 60,
      body: '#c5cbc0', wing: '#b8bfb3', accent: '#b01515', under: '#dfe3d8', cam: '#c5cbc0', spin: '#1b1b1b' },
    hurricane: { era: 2, side: 0, name: 'Hawker Hurricane', nation: 'GB', cls: 'std', art: 'mono',
      hp: 25, vmin: 140, vmax: 368, stall: 105, turn: 2.6, fire: 0.075, bombs: 2, r: 21, len: 62,
      body: '#5d5a3a', wing: '#4c5236', accent: '#d8d2b8', under: '#a9b7b8', cam: '#4a5633', spin: '#2a2a2a' },
    fw190: { era: 2, side: 1, name: 'Focke-Wulf Fw 190', nation: 'DE', cls: 'std', art: 'mono',
      hp: 26, vmin: 158, vmax: 422, stall: 124, turn: 2.1, fire: 0.07, bombs: 4, r: 20, len: 60,
      body: '#78838a', wing: '#5a666d', accent: '#c8402a', under: '#b3c0c8', cam: '#48555c', spin: '#1c1f22' },
    lanc: { era: 2, side: 0, name: 'Lancaster', nation: 'GB', cls: 'bomber', art: 'bomber2',
      hp: 55, vmin: 130, vmax: 235, stall: 80, turn: 0.8, fire: 0.14, bombs: 0, r: 46, len: 140,
      body: '#3f4a36', wing: '#4a5640', accent: '#2f3d5e', under: '#1f2430' },
    he111: { era: 2, side: 1, name: 'Heinkel He 111', nation: 'DE', cls: 'bomber', art: 'bomber2',
      hp: 52, vmin: 130, vmax: 240, stall: 80, turn: 0.8, fire: 0.14, bombs: 0, r: 44, len: 130,
      body: '#59656e', wing: '#4b565e', accent: '#e6d34a', under: '#9aa7b0' },
    // ---------- moderní doba ----------
    // jet: proudový, missiles/flares: zásoba raket a světlic, ab: přídavné spalování, muzzle: rychlost střel kanónu, kmh: převod rychlosti pro HUD
    f16: { era: 3, side: 0, name: 'F-16 Fighting Falcon', nation: 'US', cls: 'std', art: 'jet', jet: true, model: 'f16',
      hp: 26, vmin: 210, vmax: 600, stall: 160, turn: 2.55, fire: 0.05, bombs: 2, missiles: 4, flares: 8, ab: 1, muzzle: 1000, kmh: 2.2, r: 21, len: 70,
      body: '#9aa3ab', wing: '#8c959d', accent: '#4b5560', under: '#bcc3c9', cam: '#a7b0b8' },
    f35: { era: 3, side: 0, name: 'F-35 Lightning II', nation: 'US', cls: 'ace', art: 'jet', jet: true, model: 'f35',
      hp: 30, vmin: 220, vmax: 590, stall: 165, turn: 2.3, fire: 0.055, bombs: 4, missiles: 6, flares: 6, ab: 1, muzzle: 1000, kmh: 2.2, r: 22, len: 72,
      body: '#6f777e', wing: '#666e75', accent: '#3a4046', under: '#848c93', cam: '#757d84' },
    mig29: { era: 3, side: 1, name: 'MiG-29 Fulcrum', nation: 'RU', cls: 'light', art: 'jet', jet: true, model: 'mig29',
      hp: 24, vmin: 205, vmax: 610, stall: 155, turn: 2.75, fire: 0.05, bombs: 2, missiles: 4, flares: 10, ab: 1, muzzle: 1000, kmh: 2.2, r: 21, len: 70,
      body: '#a9b5bd', wing: '#97a5ae', accent: '#3d4a55', under: '#c9d3d9', cam: '#7f949f' },
    su27: { era: 3, side: 1, name: 'Su-27 Flanker', nation: 'RU', cls: 'ace', art: 'jet', jet: true, model: 'su27',
      hp: 30, vmin: 215, vmax: 630, stall: 160, turn: 2.4, fire: 0.055, bombs: 2, missiles: 6, flares: 8, ab: 1, muzzle: 1000, kmh: 2.2, r: 23, len: 78,
      body: '#a3bccb', wing: '#8fabbd', accent: '#2f4f6a', under: '#cfdde6', cam: '#6f93ab' },
    typhoon: { era: 3, side: 0, name: 'Eurofighter Typhoon', nation: 'GB', cls: 'light', art: 'jet', jet: true, model: 'typhoon',
      hp: 25, vmin: 212, vmax: 625, stall: 158, turn: 2.7, fire: 0.055, bombs: 2, missiles: 4, flares: 8, ab: 1, muzzle: 1000, kmh: 2.2, r: 21, len: 68,
      body: '#8d989f', wing: '#7e8a92', accent: '#3f4a54', under: '#b4bec5', cam: '#9aa6ae' },
    mig21: { era: 3, side: 1, name: 'MiG-21 Fishbed', nation: 'RU', cls: 'light', art: 'jet', jet: true, model: 'mig21',
      hp: 21, vmin: 220, vmax: 650, stall: 170, turn: 2.5, fire: 0.05, bombs: 4, missiles: 3, flares: 8, ab: 1, muzzle: 1000, kmh: 2.2, r: 20, len: 66,
      body: '#b9bdbb', wing: '#a7acab', accent: '#b01515', under: '#d3d6d4', cam: '#8f9a8a' },
    b52: { era: 3, side: 0, name: 'B-52 Stratofortress', nation: 'US', cls: 'bomber', art: 'jetbomber', jet: true, model: 'b52',
      hp: 72, vmin: 200, vmax: 340, stall: 140, turn: 0.75, fire: 0.1, bombs: 0, flares: 12, muzzle: 1000, kmh: 2.2, r: 52, len: 160,
      body: '#7d8478', wing: '#6c7368', accent: '#3a3f38', under: '#a4aaa0' },
    tu160: { era: 3, side: 1, name: 'Tu-160 Blackjack', nation: 'RU', cls: 'bomber', art: 'jetbomber', jet: true, model: 'tu160',
      hp: 70, vmin: 210, vmax: 360, stall: 145, turn: 0.75, fire: 0.1, bombs: 0, flares: 12, muzzle: 1000, kmh: 2.2, r: 50, len: 156,
      body: '#e4e6e4', wing: '#d3d6d4', accent: '#b01515', under: '#f2f3f2' },
  };

  // které letadlo hrají boti v dané éře za danou stranu podle role; pole = jeden z typů náhodně
  DF.ROSTER = {
    1: {
      1: { light: 'dri', std: ['albatros', 'dvii'], ace: 'dri', bomber: 'gotha' },
      0: { light: ['camel', 'nieuport'], std: 'se5', ace: 'se5', bomber: 'handley' },
    },
    2: {
      1: { light: 'zero', std: ['bf109', 'fw190'], ace: 'bf109', bomber: 'he111' },
      0: { light: 'spit', std: ['spit', 'hurricane'], ace: 'mustang', bomber: 'lanc' },
    },
    3: {
      1: { light: ['mig21', 'mig29'], std: 'mig29', ace: 'su27', bomber: 'tu160' },
      0: { light: ['f16', 'typhoon'], std: 'f16', ace: 'f35', bomber: 'b52' },
    },
  };

  // typ letadla pro roli; bez generátoru r vždy první z nabídky
  DF.rosterType = (era, side, role, r) => { const t = [].concat(DF.ROSTER[era][side][role]); return t[r && t.length > 1 ? Math.floor(r() * t.length) : 0]; };

  DF.PLAYER_CHOICES = {
    1: { 0: ['camel', 'se5', 'nieuport'], 1: ['dri', 'albatros', 'dvii'] },
    2: { 0: ['spit', 'mustang', 'hurricane'], 1: ['bf109', 'zero', 'fw190'] },
    3: { 0: ['f16', 'f35', 'typhoon'], 1: ['mig29', 'su27', 'mig21'] },
  };

  // zbarvení hráčova letounu; rank = hodnost, která ho odemkne, barvy přepisují barvy typu
  DF.PAINTS = {
    std: { rank: 0 },
    winter: { rank: 1, col: { body: '#dfe6ea', wing: '#cbd5dc', under: '#f1f5f8', cam: '#a9b8c2' } },
    desert: { rank: 2, col: { body: '#c4a26b', wing: '#b08f5c', accent: '#6a4a2a', under: '#e0cfa8', cam: '#8b7043' } },
    sea: { rank: 3, col: { body: '#33557c', wing: '#416792', accent: '#f2f2f2', under: '#b3c4d2', cam: '#24405f' } },
    night: { rank: 4, col: { body: '#2a2e38', wing: '#363b47', accent: '#a32626', under: '#1b1e25', cam: '#444b5a', spin: '#a32626' } },
    red: { rank: 5, col: { body: '#a21a1a', wing: '#b8261f', accent: '#1b1b1b', under: '#cf5a49', cam: '#7f1414', spin: '#1b1b1b' } },
    tiger: { rank: 6, stripes: '#1d1712', col: { body: '#d9862a', wing: '#cf7a22', accent: '#1d1712', under: '#f3dfb8', cam: '#e2983f', spin: '#1d1712' } },
    gold: { rank: 7, col: { body: '#caa33d', wing: '#dab957', accent: '#3b2a10', under: '#f2dfa0', cam: '#a37f25', spin: '#3b2a10' } },
  };
  // Nepřátelská esa: vlastní zbarvení a povaha (trait).
  // duel = útočí čelně a přesně, acro = manévry es dvakrát častěji, tank = odolné a silně zasahuje, hůř zatáčí,
  // ghost = zraněné se ukryje v mraku a tam se částečně opraví. Jména jsou v i18n.js (foe.<id>).
  DF.ACES = {
    fox: { era: 1, trait: 'duel', col: { body: '#b5461f', wing: '#c65a2a', accent: '#f4ead2', under: '#e2b08a' } },
    wolf: { era: 1, trait: 'acro', col: { body: '#5b626b', wing: '#737c86', accent: '#d8d8d8', under: '#c2c8ce' } },
    digger: { era: 1, trait: 'tank', stripes: '#e9e2cf', col: { body: '#23201f', wing: '#2f2b2a', accent: '#e9e2cf', under: '#5a5452' } },
    owl: { era: 1, trait: 'ghost', col: { body: '#e8e6dc', wing: '#d6d3c6', accent: '#6b5a3c', under: '#f6f4ec' } },
    panther: { era: 2, trait: 'duel', col: { body: '#1f2226', wing: '#2a2e33', accent: '#e0b62e', under: '#454b52', cam: '#14161a', spin: '#e0b62e' } },
    bolt: { era: 2, trait: 'acro', stripes: '#22303a', col: { body: '#e3c233', wing: '#d2b12c', accent: '#22303a', under: '#efe0a0', cam: '#b8961f', spin: '#22303a' } },
    duke: { era: 2, trait: 'tank', col: { body: '#5d4a3a', wing: '#6d5846', accent: '#b01515', under: '#a08d7a', cam: '#3f3228', spin: '#b01515' } },
    wraith: { era: 2, trait: 'ghost', col: { body: '#9fb3bd', wing: '#8ea4af', accent: '#f4f8fa', under: '#d5e0e6', cam: '#b9c9d1', spin: '#f4f8fa' } },
    viper: { era: 3, trait: 'duel', col: { body: '#3f6b3a', wing: '#345a30', accent: '#d9e04a', under: '#7fa070', cam: '#26451f' } },
    warlock: { era: 3, trait: 'acro', col: { body: '#4a3568', wing: '#3e2c58', accent: '#d36ad0', under: '#7b6699', cam: '#2c1f42' } },
    shark: { era: 3, trait: 'tank', stripes: '#dfe6ea', col: { body: '#33424e', wing: '#2b3843', accent: '#e04a3a', under: '#dfe6ea', cam: '#1f2932' } },
    frost: { era: 3, trait: 'ghost', col: { body: '#e6eef3', wing: '#d2dee6', accent: '#3a7fb0', under: '#ffffff', cam: '#b6cddb' } },
  };
  DF.eraAces = (era) => Object.keys(DF.ACES).filter((id) => DF.ACES[id].era === era);

  const paintCache = {};
  // údaje typu letadla v daném zbarvení
  DF.paintSpec = (type, paint) => {
    const sp = DF.PLANES[type], q = DF.PAINTS[paint] || DF.ACES[paint];
    if (!q || !q.col) return sp;
    const k = type + '|' + paint;
    return paintCache[k] || (paintCache[k] = Object.assign({}, sp, q.col, { stripes: q.stripes }));
  };

  // názvy er, stran, levelů, briefingy a tipy jsou v i18n.js (DF.eraName, DF.levelName, …)

  // témata oblohy (cover = počet mraků, ve kterých se dá schovat; cl = barvy mraků: stín, tělo, nasvícený okraj)
  DF.THEMES = {
    day: { cl: ['142,162,190', '222,231,241', '255,255,255'], cover: 6, sky: ['#5fa2d8', '#9cc9e6', '#dcecf0'], sun: true, clouds: 14, haze: 0.35, light: 1 },
    dawn: { cl: ['112,98,140', '226,172,158', '255,228,190'], cover: 6, sky: ['#4a5f94', '#d58f7c', '#f3cf9a'], sun: true, sunLow: true, clouds: 10, haze: 0.5, light: 0.9 },
    fog: { cl: ['146,154,159', '194,201,204', '224,229,229'], cover: 8, sky: ['#8f9ba0', '#b4bdbf', '#cfd3d0'], clouds: 6, haze: 0.8, light: 0.85 },
    dusk: { cl: ['66,52,100', '190,104,110', '255,192,140'], cover: 6, sky: ['#2c3a6b', '#b25a57', '#f0a45f'], sun: true, sunLow: true, clouds: 12, haze: 0.5, light: 0.7 },
    overcast: { cl: ['88,96,106', '136,144,152', '184,190,196'], cover: 9, sky: ['#6b7479', '#8c969a', '#aeb4b4'], clouds: 26, dark: true, haze: 0.6, light: 0.75 },
    storm: { cl: ['46,54,64', '80,90,100', '126,136,146'], cover: 10, sky: ['#2d363e', '#505b62', '#7a8486'], clouds: 30, dark: true, rain: true, haze: 0.7, light: 0.6 },
    night: { cl: ['16,23,44', '42,55,88', '108,128,172'], cover: 6, sky: ['#050913', '#0d1830', '#1c2b4a'], stars: true, moon: true, clouds: 8, night: true, haze: 0.5, light: 0.4 },
    sunset: { cl: ['74,46,98', '204,100,98', '255,200,132'], cover: 6, sky: ['#32265a', '#c0524e', '#f6b25c'], sun: true, sunLow: true, clouds: 14, haze: 0.5, light: 0.65 },
    winter: { cl: ['130,147,173', '204,215,229', '248,251,255'], cover: 6, sky: ['#3f5f86', '#6f8fae', '#b9c8d4'], clouds: 12, haze: 0.45, light: 0.9, snow: true },
    sand: { cl: ['150,112,72', '206,164,112', '236,204,156'], cover: 8, sky: ['#8f6a44', '#c09462', '#dcb989'], clouds: 12, dark: true, haze: 0.75, light: 0.85, sand: true },
    aurora: { cl: ['14,26,44', '36,62,88', '96,136,164'], cover: 6, sky: ['#040a16', '#0b1f33', '#1d3f50'], stars: true, clouds: 6, night: true, haze: 0.4, light: 0.46, snow: true, aurora: true },
    blizzard: { cl: ['104,116,129', '156,168,179', '206,214,222'], cover: 9, sky: ['#56636e', '#7d8a94', '#aab4ba'], clouds: 24, dark: true, haze: 0.65, light: 0.75, snow: true, snowfall: true },
  };

  // Ráz krajiny: jen vzhled (pole, podzim, poušť), u souostroví (isles) i víc moří
  DF.LANDS = ['fields', 'autumn', 'desert', 'isles'];
  DF.land = 'fields';

  // Mise kampaně podle obtížnosti. waves: vlny nepřátel, každá [[role, počet, skill], …]; další vlna přiletí,
  // až je předchozí sestřelená nebo po čase
  // aa: protiletadlová děla, sam: raketové odpalovače (v éře 1–2 se z nich stanou další děla),
  // bases: pozemní základny, které je nutné zničit (hlavně bombami)
  // sea: část krajiny zabírá moře; ships: lodě na něm (cíle mise)
  // balloons / airship / train: cíle misí, které je nutné zničit
  // photos + recon: místa k vyfotografování z malé výšky; mise končí návratem nad naše letiště, stíhače netřeba sestřelit
  // giant: obří letoun, trup je pancéřovaný, dokud mu běží aspoň jeden motor
  // land: ráz krajiny (viz DF.LANDS)
  // column: kolona vozidel jede k našemu letišti, city: bombardéry útočí na naše město, rescue: letci k vyzvednutí za linií;
  // zničené letiště, zničené město nebo zajatí letci = prohraná mise (viz ground.js)
  // escort: náš bombardér letí zničit nepřátelské základny, hráč ho doprovází
  // strike: mise končí zničením cílů, stíhače netřeba sestřelit; baseHp: výdrž základen; gap: po kolika sekundách nejpozději přiletí další vlna
  // guard: eso hlídá vlak, přiletí od něj a dřív, když se k němu hráč přiblíží
  // scout: první letoun je průzkumník a po čase prchá; home: naše základna, na kterou míří bombardéry
  // spare: letouny navíc v dlouhých misích; par: čas na medaili v sekundách podle éry
  // ace: které eso éry přiletí jako první (viz DF.ACES)
  // wing: kolik spojeneckých wingmanů postupně přiletí (další až po ztrátě předchozího). Uniklý průzkumník, zničená základna nebo vzducholoď u fronty = ztráta bonusu.
  DF.LEVELS = [
    { theme: 'day', waves: [[['light', 1, 0.12]]], aa: 0, scout: true, par: [30, 30, 30] },
    { theme: 'winter', waves: [[['light', 2, 0.22]]], aa: 0, par: [60, 60, 50] },
    { theme: 'fog', land: 'autumn', waves: [[['light', 2, 0.26]], [['std', 1, 0.28]]], aa: 0, balloons: 2, spare: 1, par: [105, 90, 115] },
    { theme: 'day', land: 'desert', waves: [[['bomber', 1, 0.4], ['light', 1, 0.4]], [['light', 1, 0.4]]], aa: 0, bases: 1, home: true, wing: 1, par: [100, 80, 75] },
    { theme: 'dusk', waves: [[['std', 2, 0.5]], [['std', 1, 0.5]]], aa: 2, airship: 1, sea: true, wing: 1, spare: 1, par: [150, 130, 75] },
    { theme: 'blizzard', waves: [[['std', 2, 0.55]], [['std', 2, 0.55]], [['light', 2, 0.55]]], aa: 2, sam: 1, bases: 2, baseHp: 170, escort: true, strike: true, gap: 22, wing: 1, spare: 1, par: [115, 95, 85] },
    { theme: 'sunset', land: 'desert', waves: [[['std', 2, 0.55]], [['ace', 1, 0.78]]], aa: 3, sam: 1, train: 1, guard: true, ace: 0, wing: 1, spare: 2, par: [85, 80, 90] },
    { theme: 'storm', waves: [[['bomber', 1, 0.55], ['std', 1, 0.6]], [['std', 2, 0.58]]], aa: 2, sam: 1, sea: true, ships: 2, home: true, wing: 2, spare: 2, par: [160, 160, 145] },
    { theme: 'night', waves: [[['std', 2, 0.62]], [['bomber', 1, 0.6], ['light', 1, 0.65]], [['std', 1, 0.65]]], aa: 3, sam: 1, bases: 2, balloons: 2, train: 1, home: true, wing: 2, spare: 4, par: [260, 230, 200] },
    { theme: 'sunset', land: 'autumn', waves: [[['std', 2, 0.5]], [['bomber', 1, 0.55], ['ace', 1, 0.6]], [['light', 1, 0.55], ['ace', 1, 0.68]]], aa: 2, sam: 1, bases: 2, airship: 1, home: true, ace: 1, wing: 2, spare: 6, par: [320, 280, 230] },
    { theme: 'overcast', land: 'autumn', waves: [[['light', 1, 0.5], ['std', 1, 0.5]], [['std', 2, 0.55]], [['light', 2, 0.6]]], aa: 2, photos: 4, recon: true, wing: 1, spare: 1, par: [85, 80, 70] },
    { theme: 'dawn', waves: [[['std', 2, 0.5]], [['light', 2, 0.55]], [['ace', 1, 0.7]]], aa: 0, giant: true, home: true, ace: 3, wing: 2, spare: 5, par: [260, 270, 160] },
    { theme: 'sand', land: 'desert', waves: [[['light', 1, 0.5]], [['std', 1, 0.52]], [['light', 2, 0.55]]], aa: 0, column: 7, strike: true, gap: 40, wing: 1, spare: 2, par: [125, 110, 85] },
    { theme: 'night', waves: [[['bomber', 1, 0.45], ['light', 1, 0.45]], [['bomber', 2, 0.5]], [['bomber', 1, 0.55], ['std', 1, 0.55]], [['bomber', 2, 0.55], ['light', 1, 0.55]]], aa: 0, city: 5, gap: 45, wing: 2, spare: 3, par: [175, 185, 125] },
    { theme: 'aurora', waves: [[['light', 1, 0.5], ['std', 1, 0.5]], [['std', 1, 0.55]], [['light', 2, 0.58]]], aa: 2, rescue: 3, recon: true, wing: 1, spare: 2, par: [105, 95, 78] },
    { theme: 'sunset', land: 'isles', sea: true, waves: [[['ace', 1, 0.58]], [['ace', 1, 0.64], ['light', 1, 0.5]], [['ace', 1, 0.7]], [['ace', 1, 0.76], ['std', 1, 0.55]]], aa: 0, ace: 0, wing: 2, spare: 4, par: [165, 200, 170] },
  ];

  // Zvláštní rozkazy: mise složená podle semínka (u obou hráčů online i každý den pro všechny stejná).
  // parts = úkoly pro briefing [druh, počet], tier = náročnost 1–3
  // gen = verze obsahu: starší stránka u protihráče zná jen původní úkoly, proto se pro ni skládá mise bez nových
  DF.GEN = 2;
  // Mise podle verze stránky hostitele: ve starší končila šestá mise až sestřelením všech stíhačů
  DF.levelFor = (i, gen) => (gen < 2 && i === 5 ? Object.assign({}, DF.LEVELS[i], { strike: false }) : DF.LEVELS[i]);
  const NEW_THEMES = ['sand', 'aurora'], NEW_ORDERS = ['column', 'rescue'], ALONE = ['photos', 'escort', 'column', 'rescue']; // ALONE: úkoly, ke kterým se nepřidává druhý ani nálet
  DF.orders = (seed, era, gen = DF.GEN) => {
    const r = DF.rng(seed * 31 + era * 7 + 5), pick = (a) => a[Math.floor(r() * a.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1));
    const tier = int(1, 3), lv = { theme: pick(Object.keys(DF.THEMES).filter((k) => gen > 1 || !NEW_THEMES.includes(k))), aa: int(0, tier), sam: tier > 1 ? 1 : 0, wing: r() < 0.65 ? (tier > 2 ? 2 : 1) : 0 }, parts = [];
    const add = {
      balloons: () => { lv.balloons = int(2, 4); return lv.balloons; },
      airship: () => (lv.airship = 1),
      train: () => (lv.train = 1),
      ships: () => { lv.sea = true; lv.ships = int(1, tier); return lv.ships; },
      bases: () => { lv.bases = int(1, tier); return lv.bases; },
      photos: () => { lv.recon = true; lv.photos = int(3, 5); return lv.photos; },
      escort: () => { lv.escort = true; lv.bases = 2; return 1; },
      column: () => { lv.strike = true; lv.gap = 40; lv.column = int(4, 5 + tier); return lv.column; },
      rescue: () => { lv.recon = true; lv.rescue = 3; return lv.rescue; },
    };
    const main = pick(Object.keys(add).filter((k) => gen > 1 || !NEW_ORDERS.includes(k)));
    parts.push([main, add[main]()]);
    if (!ALONE.includes(main) && r() < 0.35 + tier * 0.12) { // druhý úkol; na moři nemůže stát základna ani jezdit vlak
      const ground = ['bases', 'train'], rest = ['balloons', 'airship', 'train', 'ships', 'bases'].filter((k) => k !== main && !(main === 'ships' && ground.includes(k)) && !(k === 'ships' && ground.includes(main)));
      const k = pick(rest); parts.push([k, add[k]()]);
    }
    // vlny stíhačů; na konci někdy eso, v jedné z nich někdy bombardér mířící na naše letiště
    lv.waves = [];
    for (let i = 0, n = tier > 1 ? 3 : 2; i < n; i++) lv.waves.push([[r() < 0.5 ? 'light' : 'std', r() < 0.3 + tier * 0.15 ? 2 : 1, Math.min(0.7, 0.34 + tier * 0.06 + i * 0.05 + r() * 0.06)]]);
    if (r() < 0.2 + tier * 0.15) { lv.ace = int(0, 3); lv.waves[lv.waves.length - 1].push(['ace', 1, 0.55 + tier * 0.05]); }
    if (!ALONE.includes(main) && r() < 0.35) { lv.home = true; lv.waves[int(0, 1)].push(['bomber', 1, 0.5]); }
    const foes = lv.waves.flat().reduce((n, q) => n + q[1], 0);
    lv.spare = Math.max(0, Math.round((foes - 3) * 0.5 + parts.length * 0.6 + (lv.bases || 0) * 0.4 + (lv.ships || 0) * 0.3 - 0.4));
    if (gen > 1) lv.land = lv.theme === 'sand' ? 'desert' : DF.THEMES[lv.theme].snow ? 'fields' : pick(['fields', 'autumn', lv.sea ? 'isles' : 'desert']);
    return Object.assign(lv, { parts, tier, foes });
  };
  DF.isDaily = (seed) => seed > 2e7; // rozkaz dne má za semínko datum, ostatní rozkazy menší čísla
  DF.today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }; // semínko rozkazu dne

  // Přežití: nekonečné vlny, každá o kus silnější; po čtyřech vlnách bombardér, po pěti eso
  DF.SURVIVAL = { waves: [], aa: 0, ace: 3 };
  DF.survivalWave = (n) => {
    const skill = Math.min(0.85, 0.12 + n * 0.04), wave = [];
    const ace = n % 5 === 0, total = Math.min(5, 1 + Math.floor((n + 1) / 3)) - (ace ? 1 : 0);
    const std = n < 4 ? 0 : Math.min(total, Math.floor(n / 3));
    if (std) wave.push(['std', std, skill]);
    if (total > std) wave.push(['light', total - std, skill]);
    if (ace) wave.push(['ace', 1, Math.min(0.92, skill + 0.12)]);
    if (n % 4 === 0) wave.push(['bomber', 1, skill]);
    return wave;
  };
  // výcvik: bez nepřátel, cíle si přidávají jednotlivé kroky (training.js)
  DF.TRAINING = { theme: 'day', waves: [], aa: 0 };

  // obtížnost: skill a výdrž nepřátel, kolik jich smí útočit naráz na jednoho, počet letounů a síla zásahů do hráče,
  // flak = prodleva mezi výstřely děl, crate = pod jakou výdrží spadne po odražené vlně bedna s opravou
  DF.DIFFS = ['easy', 'normal', 'hard'];
  DF.STALL_NEAR = 1.2; // pod tímto násobkem pádové rychlosti hra varuje, že letoun ztrácí vztlak
  DF.DIFF = {
    easy: { skill: 0.68, hp: 0.7, attackers: 1, lives: 6, dmg: 0.7, flak: 1.8, crate: 0.9 },
    normal: { skill: 0.9, hp: 0.78, attackers: 2, lives: 4, dmg: 1, flak: 1.3, crate: 0.75 },
    hard: { skill: 1, hp: 0.9, attackers: 2, lives: 4, dmg: 1.15, flak: 1, crate: 0.5 },
  };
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

  // ---------- terén ----------
  // Výška povrchu je součet vln podle semínka mise (online stejné u obou hráčů). Leží v tabulce po 4 px,
  // protože se na ni simulace i kreslení ptají tisíckrát za snímek.
  const TN = 3072, TS = W / TN;
  const table = new Float32Array(TN + 1);
  const RIVER_H = 6; // výška hladiny nad nulou
  const BANK = 150; // šířka břehu
  DF.rivers = []; // { x: střed, w: šířka, ph: tvar meandru, sea: moře }
  DF.terrainSeed = -1;
  DF.terrain = (x) => { // y povrchu země
    let u = x / TS; u -= Math.floor(u / TN) * TN;
    const i = u | 0;
    return table[i] + (table[i + 1] - table[i]) * (u - i);
  };
  // avoid: [[střed, poloměr], …] = místa, kudy řeka nesmí (základny, trať); sea: { x, w } = moře nebo jejich seznam; land: viz DF.LANDS
  DF.clearSpots = []; // [střed, půl šířky] míst, kde nemají stát ozdobné stavby a stromy
  DF.setTerrain = (seed, avoid, sea, land) => {
    DF.clearSpots = []; DF.land = land || 'fields';
    const r = DF.rng(seed * 131 + 17), k = TAU / W;
    DF.terrainSeed = seed;
    // ráz krajiny: roviny, pahorkatina, kopce
    const [base, ...amp] = [[44, 20, 15, 9, 5], [55, 38, 26, 14, 8], [78, 52, 34, 16, 8]][seed ? Math.floor(r() * 3) : 1];
    const n = seed ? [2 + Math.floor(r() * 3), 6 + Math.floor(r() * 4), 13 + Math.floor(r() * 7), 31 + Math.floor(r() * 8)] : [3, 7, 17, 35];
    const ph = seed ? n.map(() => r() * TAU) : [1.3, 0.4, 2.0, 0];
    DF.rivers = [].concat(sea || []).map((q, i) => ({ x: DF.wrapX(q.x), w: q.w, ph: 1 + i, sea: true }));
    const taken = DF.rivers.length;
    for (let tries = 0, want = 1 + Math.floor(r() * 2); seed && tries < 40 && DF.rivers.length < want + taken; tries++) {
      const q = { x: r() * W, w: 230 + r() * 190, ph: r() * 6 };
      const free = ([c, h]) => Math.abs(DF.dx(c, q.x)) > h + q.w / 2 + BANK;
      if ((avoid || []).every(free) && DF.rivers.every((o) => free([o.x, Math.max(2200, o.w / 2 + 500)]))) DF.rivers.push(q);
    }
    for (let i = 0; i <= TN; i++) {
      const x = i * TS;
      let h = base;
      for (let j = 0; j < 4; j++) h += amp[j] * Math.sin(n[j] * k * x + ph[j]);
      if (seed) h = Math.max(h, 12);
      for (const q of DF.rivers) { // údolí s plochou hladinou
        const t = DF.clamp((Math.abs(DF.dx(q.x, x)) - q.w / 2) / BANK, 0, 1);
        h = RIVER_H + (h - RIVER_H) * t * t * (3 - 2 * t);
      }
      table[i] = -h;
    }
  };
  // řeka na souřadnici x (s rezervou pad) nebo null
  DF.riverAt = (x, pad) => { for (const q of DF.rivers) if (Math.abs(DF.dx(q.x, x)) < q.w / 2 + (pad || 0)) return q; return null; };
  // nejbližší suché místo k x
  DF.dry = (x, pad) => {
    const q = DF.riverAt(x, pad);
    return q ? DF.wrapX(q.x + (DF.dx(q.x, x) < 0 ? -1 : 1) * (q.w / 2 + pad + 10)) : x;
  };
  // místa k vyfotografování jsou rovnoměrně kolem světa
  DF.photoX = (lv, k, hx) => DF.wrapX(hx + W * (k + 1) / (lv.photos + 1));
  // krajina mise podle semínka; hx = místo startu, lv = definice mise kvůli místům, kudy nesmí řeka
  DF.missionTerrain = (seed, hx, lv, era) => {
    const avoid = [[hx, 200]];
    if (lv.home || lv.recon) avoid.push([hx - 300, 420]);
    for (let k = 0; k < (lv.photos || 0); k++) avoid.push([DF.photoX(lv, k, hx), 260]);
    if (lv.train) avoid.push([hx - W * 0.3 + 950, 1250]);
    for (let k = 0, nb = lv.bases || 0; k < nb; k++) avoid.push([hx + W / 2 + (k - (nb - 1) / 2) * 2300, 520]);
    avoid.push(...DF.groundAvoid(lv, hx, era || 1));
    DF.setTerrain(seed, avoid, lv.sea ? [{ x: hx + W / 2, w: 5200 }].concat(lv.land === 'isles' ? [{ x: hx + 1750, w: 1300 }, { x: hx - 1950, w: 1700 }] : []) : null, lv.land);
    DF.clearSpots = DF.groundClear(lv, hx);
  };
  DF.setTerrain(0);
  // krajina jiné hry jen na chvíli: fn si z ní vezme, co potřebuje, a pak se vrátí ta současná
  DF.borrowTerrain = (fn) => {
    const old = table.slice(), { rivers, terrainSeed, land, clearSpots } = DF;
    try { fn(); } finally { table.set(old); Object.assign(DF, { rivers, terrainSeed, land, clearSpots }); }
  };
})();
