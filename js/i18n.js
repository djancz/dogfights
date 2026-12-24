/* Dogfights – překlady (angličtina je výchozí, čeština volitelná)
 *
 * DF.t(klíč, {proměnné}) vrací text v aktuálním jazyce; {x} se nahradí hodnotou.
 * Hodnota může být i funkce (množné číslo apod.), pak se zavolá s proměnnými.
 * Chybějící klíč spadne na angličtinu, pak na samotný klíč.
 */
(function () {
  const DF = (window.DF = window.DF || {});

  // české množné číslo: 1 sestřel, 2–4 sestřely, 5+ sestřelů
  const csPl = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

  const STR = {
    en: {
      'doc.title': 'Dogfights – aerial combat',
      'lang.en': 'English', 'lang.cs': 'Čeština',

      // hlavní menu
      'menu.subtitle': 'AERIAL COMBAT 1914 – TODAY',
      'menu.bots': 'Play against bots',
      'menu.local': 'Two players – one keyboard',
      'menu.online': 'Online game for two',
      'menu.controls': 'Controls',
      'btn.back': 'Back',
      'btn.mainMenu': 'Main menu',

      // ovládání
      'ctl.title': 'Controls',
      'ctl.rot': 'Rotational (recommended)',
      'ctl.pilot': 'Pilot (classic)',
      'ctl.rotDesc': 'The up arrow always turns the plane anticlockwise and the down arrow clockwise – no matter which way it is flying.<br>The plane rolls over by itself, but the controls never reverse.',
      'ctl.pilotDesc': 'Pitch is from the pilot\'s point of view: W raises the nose. After a flip (Q) the controls flip with the plane.',
      'ctl.colSingle': 'Vs. bots / online', 'ctl.colP1': 'Player 1 (local)', 'ctl.colP2': 'Player 2 (local)',
      'ctl.turn': 'Turn anticlockwise / clockwise',
      'ctl.throttle': 'Throttle up / down',
      'ctl.fire': 'Fire',
      'ctl.bomb': 'Bomb',
      'ctl.pitch': 'Pitch up / down',
      'ctl.flip': 'Flip the plane',
      'ctl.aces': 'Aces: loop · turnabout · smoke · roll',
      'ctl.missile': 'Missile (modern)',
      'ctl.flare': 'Flares (modern)',
      'ctl.ab': 'Afterburner',
      'ctl.hold': '(hold)',
      'ctl.pause': 'Pause / sound / music',
      'snd.sound': 'Sound', 'snd.music': 'Music', 'snd.on': 'on', 'snd.off': 'off',
      'ctl.or': 'or',
      'ctl.rshift': 'right {k}',
      'key.space': 'Space',
      'ctl.pad': '<b>Gamepad:</b> left stick {stick} · RT/LT throttle · A fire · X bomb · B missile · Y flares · RB afterburner · d-pad aces (↑ loop, → turnabout, ↓ smoke, ← roll) · Start pause',
      'ctl.padRot': 'up/down turns',
      'ctl.padPilot': 'up/down pitch · LB flip',
      'ctl.notes': '<b>Aces:</b> loop = a full loop · turnabout = half a loop and flying the other way · smoke screen = enemies cannot see you through it · roll = dodge bullets for a moment.<br>' +
        'A damaged plane turns worse and sinks towards the ground. A streak of kills without being hit raises the score multiplier (up to ×5); every 5000 points earns an extra life.<br>' +
        'A missile only homes in on a locked target – keep the enemy in your sights until the frame turns red. Flares and a hard turn beat a missile.<br>' +
        'Inside a cloud neither fighters nor guns can see you and missiles cannot lock on – the same goes for the enemy.<br>' +
        'At low speed the plane loses lift – add throttle and point the nose down. The world wraps around past the horizon.',

      // éra
      'era.title': 'Choose an era',
      'era.sub.bots': 'Against bots – 10 levels',
      'era.sub.local': 'Two-player duel on one keyboard',
      'era.sub.online': 'Online duel – you are the host',
      'era.1.kind': 'Biplanes', 'era.1.desc': 'slow, agile, machine guns,<br>trenches and barbed wire',
      'era.2.kind': 'Fighters', 'era.2.desc': 'fast, tough, bombs,<br>cities, factories, airfields',
      'era.3.kind': 'Jet fighters', 'era.3.desc': 'cannons, guided missiles, flares,<br>afterburners, SAM sites',
      'era.name.1': 'World War I', 'era.name.2': 'World War II', 'era.name.3': 'Modern era',
      'side.1.0': 'Entente', 'side.1.1': 'Central Powers',
      'side.2.0': 'Allies', 'side.2.1': 'Axis',
      'side.3.0': 'NATO', 'side.3.1': 'East',

      // letadla
      'plane.pickP1': 'Player 1 – choose a plane',
      'plane.pickP2': 'Player 2 – choose a plane (opposing side)',
      'plane.pick': 'Choose your plane',
      'stat.speed': 'speed', 'stat.agility': 'agility', 'stat.armor': 'armour', 'stat.bombs': 'bombs', 'stat.missiles': 'missiles',
      'nation.GB': 'Britain', 'nation.DE': 'Germany', 'nation.US': 'USA', 'nation.JP': 'Japan', 'nation.RU': 'Russia',

      // levely a briefing
      'lv.title': 'Choose a level',
      'lv.done': 'completed {n}/10',
      'brief.mission': 'Mission {n} / {total} · {era}',
      'brief.tip': 'Tip',
      'brief.best': 'Your best: {n} points',
      'brief.launch': 'Take off!',
      'tip.ctrlRot': 'The ↑/↓ arrows turn the plane, →/← is the throttle. The plane rolls over by itself – the controls never reverse.',
      'tip.ctrlPilot': 'W/S raises and lowers the nose, A/D is the throttle, Q flips the plane.',

      // duel
      'tgt.title': 'How many kills?',
      'tgt.sub': 'The first to reach the target wins.',
      'tgt.btn': '{n} kills',

      // online
      'on.title': 'Online game',
      'on.sub': 'One player creates a room, the other joins with its code.<br>The game runs on the host; the server only relays messages.',
      'on.create': 'Create a room',
      'on.joinCode': 'Join with a code',
      'on.room': 'Online room',
      'on.giveCode': 'Give your friend this code (or the address of this page):',
      'on.howJoin': 'Your friend opens <b>{host}</b> → Online game → Join with a code.',
      'on.peerReady': 'Your friend is ready ({plane}).',
      'on.peerPicking': 'Your friend has joined – choosing a plane…',
      'on.waitPeer': 'Waiting for your friend…',
      'on.start': 'Start game',
      'on.cancel': 'Cancel',
      'on.joinTitle': 'Join a game',
      'on.joinSub': 'Enter the four-character code from the host:',
      'on.join': 'Join',
      'on.ready': 'Ready',
      'on.waitHost': 'Waiting for the host to start the game…',
      'on.leave': 'Leave',
      'on.connecting': 'Connecting to the server…',
      'on.noServer': 'Server unavailable',
      'on.noServerSub': 'Run <b>node server.js</b> and open the game via the server address.',
      'on.hostLeft': 'The host ended the game.',
      'on.peerLeft': 'Your friend disconnected.',
      'on.connected': 'Connected',
      'on.waitCfg': 'Waiting for the host\'s settings…',
      'on.lost': 'Connection to the server was lost.',
      'on.codeShort': 'Enter the four-character code.',
      'on.serverDown': 'Server unavailable.',
      'net.err.noroom': 'Room does not exist.',
      'net.err.full': 'The room is full.',
      'net.err.rate': 'Too many attempts – wait a minute and try again.',
      'tip.bombRot': 'Shift, Ctrl or E', 'tip.bombPilot': 'E or Ctrl',
      'net.err.connect': 'Could not connect to the server.',
      'on.stalled': 'Connection interrupted – waiting for the other player…',

      // obtížnost, vedlejší cíle, hlášky
      'diff.easy': 'Easy', 'diff.normal': 'Normal', 'diff.hard': 'Hard',
      'diff.desc.easy': 'One attacker at a time, 6 planes, weaker hits.',
      'diff.desc.normal': 'At most two attackers at a time, 4 planes.',
      'diff.desc.hard': 'Sharper and tougher enemies, 3 planes, harder hits.',
      'brief.bonus': 'Bonus {n} points: ',
      'brief.goal.scout': 'shoot the scout down before it gets away.',
      'brief.goal.base': 'keep our airfield standing under the bomber raid.',
      'brief.goal.front': (v) => `stop the ${v.era === 3 ? 'AWACS' : 'airship'} before it reaches the front.`,
      'brief.wing': 'A wingman is flying with you.',
      'goal.scout.eta': 'Scout leaves in {s} s', 'goal.scout.run': 'The scout is getting away – catch it!',
      'goal.base.eta': 'Bomber over our base in {s} s · base {p}%', 'goal.base.ok': 'Our base {p}%',
      'goal.front.eta': '{target} reaches the front in {s} s',
      'goal.won.scout': 'Scout shot down – bonus secured', 'goal.won.base': 'Base defended – bonus secured', 'goal.won.front': '{target} stopped – bonus secured',
      'goal.lost.scout': 'The scout got away – bonus lost', 'goal.lost.base': 'Our base was destroyed – bonus lost', 'goal.lost.front': '{target} reached the front – bonus lost',
      'msg.wave': (v) => `Next wave: ${v.n} enemy plane${v.n === 1 ? '' : 's'}`,
      'msg.wingDown': 'Your wingman was shot down',
      'over.bonus': 'Bonus <b>+{n}</b>',
      'hud.home': 'BASE', 'hud.wing': 'WINGMAN', 'hud.hidden': 'hidden in the cloud',

      // pauza a konec hry
      'pause.title': 'Paused',
      'pause.online': 'The online game keeps running.',
      'pause.resume': 'Resume',
      'pause.quit': 'Quit game',
      'over.score': 'Score <b>{n}</b>',
      'over.newBest': ' – new record!',
      'over.best': ' · record {n}',
      'over.victory': 'Victory!',
      'over.done': 'Mission accomplished',
      'over.allDone': 'All 10 missions completed – you are the ace of the front!',
      'over.targets': 'All mission targets have been destroyed.',
      'over.next': 'Next level',
      'over.again': 'Play again',
      'over.levels': 'Level select',
      'over.lost': 'Shot down',
      'over.noPlanes': 'You have run out of planes.',
      'over.retry': 'Try again',
      'over.pWins': 'Player {n} wins!',
      'over.draw': 'Draw!',
      'over.youWin': 'You won!',
      'over.youLose': 'You lost',
      'over.duel': 'Score {a} : {b}',
      'over.waitRematch': 'Waiting to see if the host offers a rematch…',
      'over.rematch': 'Rematch',

      // nápověda během hry
      'hint.p1Rot': 'Player 1: W/S turn · D/A throttle · F · E · 1–4 aces',
      'hint.p1Pilot': 'Player 1: W S A D · F · E · Q · 1–4 aces',
      'hint.p1Jet': ' · R missile · C flares · Z AB',
      'hint.p2Rot': 'Player 2: ↑/↓ turn · →/← throttle · Enter · / · Num 1–4',
      'hint.p2Pilot': 'Player 2: ↑ ↓ ← → · Enter · / · Shift · Num 1–4',
      'hint.p2Jet': " · ' missile · ; flares · Num0 AB",
      'hint.rot': '↑/↓ turn · →/← throttle · Space fire · Shift/Ctrl bomb · 1–4 aces',
      'hint.pilot': 'W/S pitch · A/D throttle · Space fire · E bomb · Q flip · 1–4 aces',
      'hint.jet': ' · R missile · C flares · Z afterburner',
      'hint.pause': ' · Esc pause',

      // HUD
      'hud.p1': 'PLAYER 1', 'hud.p2': 'PLAYER 2',
      'hud.hull': 'HULL', 'hud.thr': 'THROT', 'hud.ammo': 'AMMO', 'hud.missiles': 'MSL',
      'hud.flares': 'FLARES {n}',
      'hud.stall': 'STALL!',
      'hud.missile': '⚠ MISSILE!',
      'hud.down': 'Shot down…',
      'hud.planes': 'Planes {n}',
      'hud.bases': 'Bases {a}/{b}',
      'hud.goal': 'Mission targets remain – follow the yellow TARGET arrows',
      'hud.toKills': 'first to {n} kills',
      'hud.target': 'TARGET',
      'hud.lastDown': 'Last plane shot down',
      'hud.nextPlane': 'Next plane in {s} s',
      'hud.playerN': 'Player {n}: ',
      'ace.1': 'Loop', 'ace.2': 'Turnabout', 'ace.3': 'Smoke', 'ace.4': 'Roll',

      // cíle misí
      'target.balloon.1': 'Balloon', 'target.balloon.2': 'Balloon', 'target.balloon.3': 'Aerostat',
      'target.airship.1': 'Airship', 'target.airship.2': 'Airship', 'target.airship.3': 'AWACS',
      'target.train.1': 'Train', 'target.train.2': 'Train', 'target.train.3': 'Train',
      'term.B.1': 'observation balloons', 'term.B.2': 'observation balloons', 'term.B.3': 'radar aerostats',
      'term.Ba.1': 'the observation balloons', 'term.Ba.2': 'the observation balloons', 'term.Ba.3': 'the radar aerostats',
      'term.V.1': 'an enemy airship', 'term.V.2': 'an enemy airship', 'term.V.3': 'an enemy AWACS aircraft',
      'term.Vc.1': 'An enemy airship', 'term.Vc.2': 'An enemy airship', 'term.Vc.3': 'An enemy AWACS aircraft',

      // briefingy: {B} = balóny / aerostaty (cs 2. pád), {Ba} = totéž (cs 4. pád), {V} = vzducholoď / AWACS, {Vc} = totéž s velkým písmenem
      levels: [
        { name: 'First Flight',
          brief: 'A lone scout is circling over our airfield. Shoot it down before it flies home with its photographs.',
          tip: 'ctrl' },
        { name: 'Dawn Patrol',
          brief: 'A pair of enemy fighters is patrolling over the snowy hills. Drive them out of the sky.',
          tip: 'A streak of kills without taking a single hit raises the score multiplier up to ×5.' },
        { name: 'Fog over the Front',
          brief: 'The enemy is spotting for its artillery from {B}. Destroy them along with their escort.',
          tip: 'Balloons catch fire after a few bursts. The yellow TARGET arrow shows where to find them.' },
        { name: 'Bomber Sighted',
          brief: 'A bomber is heading for our rear lines, and the enemy keeps a supply depot behind the hills. Shoot down the bomber and destroy the depot.',
          tip: 'Drop a bomb with {bomb}. Come in low and release it just before the target.' },
        { name: 'Dusk',
          brief: 'At dusk {V} is approaching the front. It must not get through – destroy it along with its escort.',
          tip: 'Attack from behind and above, where the onboard guns cannot reach. A bomb or a missile does the most damage.' },
        { name: 'Blizzard',
          brief: 'In a snowstorm, anti-aircraft guns guard two enemy bases. Destroy both.',
          tip: 'A smoke screen (key 3) hides you from the guns and from fighters alike.' },
        { name: 'Ace over the Front',
          brief: 'An enemy ace is escorting a supply train. Shoot down the ace and stop the train.',
          tip: 'The ace is agile. A turnabout (key 2) quickly turns you to face a pursuer.' },
        { name: 'Storm',
          brief: 'The enemy is using the storm to cover an air raid. Shoot down the bomber and destroy two bases.',
          tip: 'A roll (key 4) makes you harder to hit for a moment – handy with an enemy on your tail.' },
        { name: 'Night Raid',
          brief: 'Night operation: destroy {Ba}, the train and the bases, and deal with the night fighters.',
          tip: 'A damaged plane turns worse and sinks towards the ground. A repair crate restores it.' },
        { name: 'Grand Finale',
          brief: 'The decisive battle. {Vc}, bases, aces and a bomber – destroy everything that bears enemy markings.',
          tip: 'Every 5000 points earns you an extra plane.' },
      ],
    },

    cs: {
      'doc.title': 'Dogfights – letecké souboje',
      'lang.en': 'English', 'lang.cs': 'Čeština',

      'menu.subtitle': 'LETECKÉ SOUBOJE 1914 – DNES',
      'menu.bots': 'Hra proti botům',
      'menu.local': 'Dva hráči – jedna klávesnice',
      'menu.online': 'Online hra pro dva',
      'menu.controls': 'Ovládání',
      'btn.back': 'Zpět',
      'btn.mainMenu': 'Hlavní menu',

      'ctl.title': 'Ovládání',
      'ctl.rot': 'Rotační (doporučeno)',
      'ctl.pilot': 'Pilotní (klasické)',
      'ctl.rotDesc': 'Šipka nahoru letoun vždy otáčí proti směru hodinek, dolů po směru – bez ohledu na to, kam letí.<br>Letoun se sám převrací kolem osy, ovládání se ale nikdy neobrátí.',
      'ctl.pilotDesc': 'Náklon je z pohledu pilota: W zvedá nos. Po převratu (Q) se smysl otočí s letounem.',
      'ctl.colSingle': 'Hra proti botům / online', 'ctl.colP1': 'Hráč 1 (lokálně)', 'ctl.colP2': 'Hráč 2 (lokálně)',
      'ctl.turn': 'Otáčet proti / po směru hodinek',
      'ctl.throttle': 'Plyn přidat / ubrat',
      'ctl.fire': 'Střelba',
      'ctl.bomb': 'Bomba',
      'ctl.pitch': 'Náklon nahoru / dolů',
      'ctl.flip': 'Převrátit letoun',
      'ctl.aces': 'Esa: přemet · obrat · kouř · výkrut',
      'ctl.missile': 'Raketa (moderní)',
      'ctl.flare': 'Světlice (moderní)',
      'ctl.ab': 'Přídavné spalování',
      'ctl.hold': '(držet)',
      'ctl.pause': 'Pauza / zvuk / hudba',
      'snd.sound': 'Zvuk', 'snd.music': 'Hudba', 'snd.on': 'zap.', 'snd.off': 'vyp.',
      'ctl.or': 'nebo',
      'ctl.rshift': '{k} vpravo',
      'key.space': 'Mezerník',
      'ctl.pad': '<b>Gamepad:</b> levá páčka {stick} · RT/LT plyn · A střelba · X bomba · B raketa · Y světlice · RB přídavné spalování · d-pad esa (↑ přemet, → obrat, ↓ kouř, ← výkrut) · Start pauza',
      'ctl.padRot': 'nahoru/dolů otáčí',
      'ctl.padPilot': 'nahoru/dolů náklon · LB převrátit',
      'ctl.notes': '<b>Esa:</b> přemet = smyčka · obrat = půl smyčky a let opačným směrem · kouřová clona = nepřátelé vás za ní nevidí · výkrut = chvíli uhýbáte střelám.<br>' +
        'Poškozený letoun hůř zatáčí a táhne k zemi. Série sestřelů bez zásahu zvyšuje násobič skóre (až ×5), každých 5000 bodů život navíc.<br>' +
        'Raketa se navede jen na zamčený cíl – držte nepřítele v zaměřovači, dokud rámeček nezčervená. Na raketu platí světlice a prudká zatáčka.<br>' +
        'V mraku vás nevidí stíhači ani děla a rakety vás nezaměří – totéž platí pro nepřítele.<br>' +
        'Při nízké rychlosti letoun ztratí vztlak – přidejte plyn a zamiřte nosem dolů. Za horizont se svět zacykluje.',

      'era.title': 'Vyberte éru',
      'era.sub.bots': 'Hra proti botům – 10 levelů',
      'era.sub.local': 'Duel dvou hráčů na jedné klávesnici',
      'era.sub.online': 'Online duel – vy jste hostitel',
      'era.1.kind': 'Dvouplošníky', 'era.1.desc': 'pomalé, obratné, kulomety,<br>zákopy a ostnatý drát',
      'era.2.kind': 'Stíhačky', 'era.2.desc': 'rychlé, odolné, bomby,<br>města, továrny, letiště',
      'era.3.kind': 'Proudové stíhačky', 'era.3.desc': 'kanóny, naváděné rakety, světlice,<br>přídavné spalování, raketová PVO',
      'era.name.1': 'První světová válka', 'era.name.2': 'Druhá světová válka', 'era.name.3': 'Moderní doba',
      'side.1.0': 'Dohoda', 'side.1.1': 'Ústřední mocnosti',
      'side.2.0': 'Spojenci', 'side.2.1': 'Osa',
      'side.3.0': 'NATO', 'side.3.1': 'Východ',

      'plane.pickP1': 'Hráč 1 – vyberte letoun',
      'plane.pickP2': 'Hráč 2 – vyberte letoun (protistrana)',
      'plane.pick': 'Vyberte svůj letoun',
      'stat.speed': 'rychlost', 'stat.agility': 'obratnost', 'stat.armor': 'pancíř', 'stat.bombs': 'bomby', 'stat.missiles': 'rakety',
      'nation.GB': 'Británie', 'nation.DE': 'Německo', 'nation.US': 'USA', 'nation.JP': 'Japonsko', 'nation.RU': 'Rusko',

      'lv.title': 'Vyberte level',
      'lv.done': 'splněno {n}/10',
      'brief.mission': 'Mise {n} / {total} · {era}',
      'brief.tip': 'Tip',
      'brief.best': 'Váš rekord: {n} bodů',
      'brief.launch': 'Vzlet!',
      'tip.ctrlRot': 'Šipkami ↑/↓ letoun otáčíte, →/← je plyn. Letoun se sám převrací – ovládání se nikdy neobrátí.',
      'tip.ctrlPilot': 'W/S zvedá a sklání nos, A/D je plyn, Q letoun převrátí.',

      'tgt.title': 'Do kolika sestřelů?',
      'tgt.sub': 'První, kdo dosáhne cíle, vyhrává.',
      'tgt.btn': (v) => `${v.n} ${csPl(v.n, 'sestřel', 'sestřely', 'sestřelů')}`,

      'on.title': 'Online hra',
      'on.sub': 'Jeden hráč vytvoří místnost, druhý se připojí kódem.<br>Hra běží na hostiteli, server pouze přeposílá zprávy.',
      'on.create': 'Vytvořit místnost',
      'on.joinCode': 'Připojit se kódem',
      'on.room': 'Online místnost',
      'on.giveCode': 'Dejte spoluhráči tento kód (nebo adresu této stránky):',
      'on.howJoin': 'Spoluhráč otevře <b>{host}</b> → Online hra → Připojit se kódem.',
      'on.peerReady': 'Spoluhráč je připraven ({plane}).',
      'on.peerPicking': 'Spoluhráč se připojil – vybírá letoun…',
      'on.waitPeer': 'Čekám na spoluhráče…',
      'on.start': 'Začít hru',
      'on.cancel': 'Zrušit',
      'on.joinTitle': 'Připojit se do hry',
      'on.joinSub': 'Zadejte čtyřmístný kód od hostitele:',
      'on.join': 'Připojit',
      'on.ready': 'Připraveno',
      'on.waitHost': 'Čekám, až hostitel zahájí hru…',
      'on.leave': 'Odejít',
      'on.connecting': 'Připojuji se k serveru…',
      'on.noServer': 'Server není dostupný',
      'on.noServerSub': 'Spusťte <b>node server.js</b> a otevřete hru přes adresu serveru.',
      'on.hostLeft': 'Hostitel hru ukončil.',
      'on.peerLeft': 'Spoluhráč se odpojil.',
      'on.connected': 'Připojeno',
      'on.waitCfg': 'Čekám na nastavení od hostitele…',
      'on.lost': 'Spojení se serverem bylo ztraceno.',
      'on.codeShort': 'Zadejte čtyřmístný kód.',
      'on.serverDown': 'Server není dostupný.',
      'net.err.noroom': 'Místnost neexistuje.',
      'net.err.full': 'Místnost je plná.',
      'net.err.rate': 'Příliš mnoho pokusů – chvíli počkejte a zkuste to znovu.',
      'tip.bombRot': 'Shift, Ctrl nebo E', 'tip.bombPilot': 'E nebo Ctrl',
      'net.err.connect': 'Spojení se serverem se nezdařilo.',
      'on.stalled': 'Spojení přerušeno – čekám na druhého hráče…',

      'diff.easy': 'Lehká', 'diff.normal': 'Normální', 'diff.hard': 'Těžká',
      'diff.desc.easy': 'Útočí jen jeden nepřítel naráz, 6 letounů, slabší zásahy.',
      'diff.desc.normal': 'Naráz útočí nejvýš dva nepřátelé, 4 letouny.',
      'diff.desc.hard': 'Přesnější a odolnější nepřátelé, 3 letouny, silnější zásahy.',
      'brief.bonus': 'Bonus {n} bodů: ',
      'brief.goal.scout': 'sestřelte průzkumníka, než uletí.',
      'brief.goal.base': 'ubraňte naše letiště před náletem.',
      'brief.goal.front': (v) => `zastavte ${v.era === 3 ? 'AWACS' : 'vzducholoď'}, než doletí k frontě.`,
      'brief.wing': 'Letí s vámi wingman.',
      'goal.scout.eta': 'Průzkumník odletí za {s} s', 'goal.scout.run': 'Průzkumník prchá – dožeňte ho!',
      'goal.base.eta': 'Bombardér nad naší základnou za {s} s · základna {p} %', 'goal.base.ok': 'Naše základna {p} %',
      'goal.front.eta': '{target} u fronty za {s} s',
      'goal.won.scout': 'Průzkumník sestřelen – bonus zajištěn', 'goal.won.base': 'Základna ubráněna – bonus zajištěn', 'goal.won.front': (v) => `${v.era === 3 ? 'AWACS sestřelen' : 'Vzducholoď sestřelena'} – bonus zajištěn`,
      'goal.lost.scout': 'Průzkumník unikl – bonus propadl', 'goal.lost.base': 'Naše základna je zničená – bonus propadl', 'goal.lost.front': '{target} u fronty – bonus propadl',
      'msg.wave': (v) => `Další vlna: ${v.n} ${csPl(v.n, 'nepřátelský letoun', 'nepřátelské letouny', 'nepřátelských letounů')}`,
      'msg.wingDown': 'Wingman byl sestřelen',
      'over.bonus': 'Bonus <b>+{n}</b>',
      'hud.home': 'ZÁKLADNA', 'hud.wing': 'WINGMAN', 'hud.hidden': 'skrytý v mraku',

      'pause.title': 'Pauza',
      'pause.online': 'Hra online běží dál.',
      'pause.resume': 'Pokračovat',
      'pause.quit': 'Ukončit hru',
      'over.score': 'Skóre <b>{n}</b>',
      'over.newBest': ' – nový rekord!',
      'over.best': ' · rekord {n}',
      'over.victory': 'Vítězství!',
      'over.done': 'Mise splněna',
      'over.allDone': 'Všech 10 misí dokončeno – jste eso nad frontou!',
      'over.targets': 'Všechny cíle mise byly zničeny.',
      'over.next': 'Další level',
      'over.again': 'Hrát znovu',
      'over.levels': 'Výběr levelu',
      'over.lost': 'Sestřeleni',
      'over.noPlanes': 'Došly vám letouny.',
      'over.retry': 'Zkusit znovu',
      'over.pWins': 'Vítězí hráč {n}!',
      'over.draw': 'Remíza!',
      'over.youWin': 'Vyhráli jste!',
      'over.youLose': 'Prohráli jste',
      'over.duel': 'Skóre {a} : {b}',
      'over.waitRematch': 'Čekám, zda hostitel nabídne odvetu…',
      'over.rematch': 'Odveta',

      'hint.p1Rot': 'Hráč 1: W/S otáčení · D/A plyn · F · E · 1–4 esa',
      'hint.p1Pilot': 'Hráč 1: W S A D · F · E · Q · 1–4 esa',
      'hint.p1Jet': ' · R raketa · C světlice · Z AB',
      'hint.p2Rot': 'Hráč 2: ↑/↓ otáčení · →/← plyn · Enter · / · Num 1–4',
      'hint.p2Pilot': 'Hráč 2: ↑ ↓ ← → · Enter · / · Shift · Num 1–4',
      'hint.p2Jet': " · ' raketa · ; světlice · Num0 AB",
      'hint.rot': '↑/↓ otáčení · →/← plyn · Mezerník střelba · Shift/Ctrl bomba · 1–4 esa',
      'hint.pilot': 'W/S náklon · A/D plyn · Mezerník střelba · E bomba · Q převrátit · 1–4 esa',
      'hint.jet': ' · R raketa · C světlice · Z přídavné spalování',
      'hint.pause': ' · Esc pauza',

      'hud.p1': 'HRÁČ 1', 'hud.p2': 'HRÁČ 2',
      'hud.hull': 'TRUP', 'hud.thr': 'PLYN', 'hud.ammo': 'MUNICE', 'hud.missiles': 'RAKETY',
      'hud.flares': 'SVĚTLICE {n}',
      'hud.stall': 'PÁD!',
      'hud.missile': '⚠ RAKETA!',
      'hud.down': 'Sestřelen…',
      'hud.planes': 'Letouny {n}',
      'hud.bases': 'Základny {a}/{b}',
      'hud.goal': 'Zbývá zničit cíle mise – sledujte žluté šipky CÍL',
      'hud.toKills': (v) => `do ${v.n} ${csPl(v.n, 'sestřelu', 'sestřelů', 'sestřelů')}`,
      'hud.target': 'CÍL',
      'hud.lastDown': 'Poslední letoun sestřelen',
      'hud.nextPlane': 'Další letoun za {s} s',
      'hud.playerN': 'Hráč {n}: ',
      'ace.1': 'Přemet', 'ace.2': 'Obrat', 'ace.3': 'Kouř', 'ace.4': 'Výkrut',

      'target.balloon.1': 'Balón', 'target.balloon.2': 'Balón', 'target.balloon.3': 'Aerostat',
      'target.airship.1': 'Vzducholoď', 'target.airship.2': 'Vzducholoď', 'target.airship.3': 'AWACS',
      'target.train.1': 'Vlak', 'target.train.2': 'Vlak', 'target.train.3': 'Vlak',
      'term.B.1': 'pozorovacích balónů', 'term.B.2': 'pozorovacích balónů', 'term.B.3': 'radarových aerostatů',
      'term.Ba.1': 'pozorovací balóny', 'term.Ba.2': 'pozorovací balóny', 'term.Ba.3': 'radarové aerostaty',
      'term.V.1': 'nepřátelská vzducholoď', 'term.V.2': 'nepřátelská vzducholoď', 'term.V.3': 'nepřátelský letoun AWACS',
      'term.Vc.1': 'Nepřátelská vzducholoď', 'term.Vc.2': 'Nepřátelská vzducholoď', 'term.Vc.3': 'Nepřátelský letoun AWACS',

      levels: [
        { name: 'První vzlet',
          brief: 'Nad naším letištěm krouží osamělý průzkumník. Sestřelte ho, než odletí s fotografiemi.',
          tip: 'ctrl' },
        { name: 'Ranní hlídka',
          brief: 'Dvojice nepřátelských stíhačů hlídkuje nad zasněženými kopci. Vyžeňte je z oblohy.',
          tip: 'Série sestřelů bez jediného zásahu zvyšuje násobič skóre až na ×5.' },
        { name: 'Mlha nad frontou',
          brief: 'Nepřítel řídí dělostřelbu z {B}. Zničte je i s jejich doprovodem.',
          tip: 'Balóny chytnou po pár dávkách. Žlutá šipka CÍL ukazuje, kde je hledat.' },
        { name: 'Bombardér v dohledu',
          brief: 'Bombardér míří na naše zázemí a nepřítel má za kopci zásobovací sklad. Sestřelte bombardér a zničte sklad.',
          tip: 'Bombu shodíte klávesou {bomb}. Přileťte nízko a pusťte ji kousek před cílem.' },
        { name: 'Soumrak',
          brief: 'Za soumraku se k frontě blíží {V}. Nesmí doletět – zničte ji i s doprovodem.',
          tip: 'Útočte zezadu a shora, kam palubní kulomety nedostřelí. Bomba nebo raketa způsobí největší škodu.' },
        { name: 'Vánice',
          brief: 'Ve sněhové vánici kryjí dvě nepřátelské základny protiletadlová děla. Zničte obě.',
          tip: 'Kouřová clona (klávesa 3) vás skryje před děly i před stíhači.' },
        { name: 'Eso nad frontou',
          brief: 'Nepřátelské eso kryje zásobovací vlak. Sestřelte eso a zastavte vlak.',
          tip: 'Eso je obratné. Obrat (klávesa 2) vás rychle otočí proti pronásledovateli.' },
        { name: 'Bouře',
          brief: 'Nepřítel využívá bouři k náletu. Sestřelte bombardér a zničte dvě základny.',
          tip: 'Výkrut (klávesa 4) na chvíli ztíží zásah – hodí se, když máte nepřítele za zády.' },
        { name: 'Noční nálet',
          brief: 'Noční operace: zničte {Ba}, vlak i základny a vyřiďte noční stíhače.',
          tip: 'Poškozený letoun hůř zatáčí a táhne k zemi. Bedna s opravou mu vrátí sílu.' },
        { name: 'Velké finále',
          brief: 'Rozhodující bitva. {Vc}, základny, esa i bombardér – ničte všechno, co nese nepřátelské znaky.',
          tip: 'Každých 5000 bodů dostanete letoun navíc.' },
      ],
    },
  };
  DF.STR = STR;

  let lang = 'en';
  try { if (localStorage.getItem('df_lang') === 'cs') lang = 'cs'; } catch (e) { /* nic */ }

  function applyDoc() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.lang = lang;
    document.title = DF.t('doc.title');
  }

  DF.t = (key, vars) => {
    let v = STR[lang][key];
    if (v == null) v = STR.en[key];
    if (v == null) return key;
    if (typeof v === 'function') return v(vars || {});
    return vars ? String(v).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m)) : v;
  };
  Object.defineProperty(DF, 'lang', { get: () => lang, configurable: true });
  DF.setLang = (l) => {
    lang = l === 'cs' ? 'cs' : 'en';
    try { localStorage.setItem('df_lang', lang); } catch (e) { /* nic */ }
    applyDoc();
  };

  // pomocníci pro data s texty
  const lvl = (i) => STR[lang].levels[i] || STR.en.levels[i];
  DF.eraName = (era) => DF.t('era.name.' + era);
  DF.sideName = (era, s) => DF.t(`side.${era}.${s}`);
  DF.levelName = (i) => lvl(i).name;
  DF.levelBrief = (i, era) => lvl(i).brief.replace(/\{(\w+)\}/g, (m, k) => DF.t(`term.${k}.${era}`));
  DF.levelTip = (i, rot) => { const tip = lvl(i).tip; return tip === 'ctrl' ? DF.t(rot ? 'tip.ctrlRot' : 'tip.ctrlPilot') : tip.replace('{bomb}', DF.t(rot ? 'tip.bombRot' : 'tip.bombPilot')); };
  DF.targetName = (kind, era) => DF.t(`target.${kind}.${era}`);
  DF.nationName = (n) => { const k = 'nation.' + n; const v = DF.t(k); return v === k ? n : v; };

  applyDoc();
})();
