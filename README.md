# Dogfights

**English** · [Čeština](README.cs.md)

2D aerial combat in the browser (Canvas, procedural graphics with no image files) across three eras:
World War I (biplanes), World War II (fighters with bombs) and the modern era
(F-16, F-35, Typhoon, MiG-21, MiG-29, Su-27 – cannon, guided missiles, flares, afterburner).

## Running
    npm install
    node server.js        # http://localhost:8080  (other port: PORT=8091 node server.js)

The server serves the static files and relays the online game for two to four players (rooms with a code).
Single player against bots and local two-player work without the server too (just open index.html); online play needs the server.

## Controls
The default is **rotational control**: the up arrow always turns the plane anticlockwise and the down arrow clockwise –
no matter which way it is flying. The plane rolls over by itself, but the controls never reverse.
In the *Controls* menu you can switch to the classic **pilot** scheme (W raises the nose from the pilot's view, Q flips the plane).

| Rotational mode | Vs. bots / online | Player 1 (local) | Player 2 (local) |
|---|---|---|---|
| Turn ⟲ / ⟳ | ↑ / ↓ or W / S | W / S | ↑ / ↓ |
| Throttle + / − | → / ← or D / A | D / A | → / ← |
| Fire | Space / F | F | Enter |
| Bomb | E / Shift | E | / |
| Aces 1–4 | 1 2 3 4 | 1 2 3 4 | Num 1–4 / 7 8 9 0 |
| Missile (modern) | R | R | ' |
| Flares (modern) | C | C | ; |
| Afterburner (hold) | Z | Z | Num 0 / AltGr |

Esc = pause, M = sound, N = music. The game also pauses when you switch to another window or tab (except online). The volume of both and the screen shake can be set in the pause and *Controls* menus. The game starts in the language of the browser; English and Czech can be switched in the main menu or in the *Controls* menu.

**Gamepad:** left stick up/down turns (up = anticlockwise; in pilot mode it pitches, LB flips) · RT/LT throttle · A fire · X bomb ·
B missile · Y flares · RB afterburner · d-pad aces (↑ loop, → turnabout, ↓ smoke, ← roll) · Start pause.
Local play: 1st gamepad = player 1, 2nd gamepad = player 2. Gamepads that support it vibrate when you are hit (off together with the screen shake).

**Mouse:** pick *Mouse* in the *Controls* or pause menu. The plane flies towards the cursor · left button fire · right button bomb · wheel (or W/S) throttle ·
wheel click (or R) missile; flares, afterburner and aces stay on the keyboard. At one keyboard player 1 has the mouse and player 2 the arrow keys.

**Touch** (phone, tablet): put your left thumb anywhere on the left and point where the plane should fly; the farther from the centre, the more throttle.
Weapons are on the right with the number of rounds left, aces at the bottom. The guns fire by themselves when an enemy plane is in your sights; you can switch this off in the *Controls* and pause menus.
Best held sideways. The Back button pauses the flight, and *Add to home screen* in the browser menu runs the game in full screen.

**Menus** work without a mouse: arrows / d-pad / left stick move between choices, Enter, Space or A confirms, B goes back, Start picks the highlighted main option.

## Features
- **Two players together:** co-op against bots at one keyboard or online – missions, special orders, the Battle for the Front and Survival. You share the spare planes and the enemy sends one more
  fighter. At one keyboard you share the view while you fly close together; when you split up, so does the screen. Medals and records are for solo flights.
  Online, the others read the briefing of the mission the host has chosen.
- **Online for three and four:** a room has four seats. The host gives the others its code or a link (`?room=CODE`) that opens the page with the code filled in.
  In co-op the enemy sends one more fighter for every teammate: against two players in the first wave, against three and four in every wave. Records are kept for each number of players.
  A duel is a fight of two teams: the kills of the whole team count, the host can move players between the teams, and the smaller team gets a wingman for every missing player.
  You can enter a name that the others see at your plane, in the list of teammates and in the results. In a duel everybody reads who shot down whom, a teammate in trouble is marked in amber,
  and whoever took at least a fifth of the hull in the last eight seconds before a teammate's kill gets an assist. After the game the guests can tell the host that they want another round.
  When someone leaves or loses the connection, the autopilot flies their plane and the others play on, also when the host switches to another tab; whoever comes during a game joins the next one.
- **Duel:** two players against each other at one keyboard or online, first to 3, 5, 10 or 20 kills. Each side can bring one or two wingmen;
  their kills count for their player. The number of duels won stays on the result while you keep playing rematches.
- **Training:** a few short tasks teach the controls (turning, throttle, guns, shooting ahead of a moving target, aces, bombs, plus missiles and flares in the modern era).
  When you keep missing, a ring shows where to aim. A new player finds it as the first button of the main menu, later it is in the mission select.
  The first mission helps too: the scout starts ahead of you, and if you keep missing, the same ring appears.
- **Continue:** the first button of the main menu takes you straight to your next mission with the plane you flew last.
  It says what the mission is about. After three missions the menu also offers the orders of the day until you carry them out.
- **Survival:** endless, ever stronger waves of enemies until you run out of planes. Start it from the mission select; the best wave and score are saved.
- **Battle for the Front:** two flights and two armies fight over a front line, solo or as co-op. Vehicles drive to the front from both sides and whoever is stronger there pushes it forward (a tank counts as two trucks). Without your help our army slowly loses.
  Bomb and strafe the enemy ones, stop the bombers heading for the front and destroy the enemy depot, which cuts off their reinforcements for 45 seconds.
  You win at the enemy headquarters, or with more than half of the territory after five minutes. The first win in each era earns a point towards your rank.
- **Special orders:** missions put together at random from targets, enemy waves, weather and terrain. The orders of the day are the same for everyone and earn a point
  towards your rank once a day; *Other orders* gives you a new mission every time.
- **Replay:** after a won mission and after a duel the last shot is shown again in slow motion, with the one who fired and the one who was hit. Any key or a tap skips it, *Watch the replay* in the result shows it again.
  After a loss it is only shown when you ask for it. It can be switched off in the pause and *Controls* menus.
- **Medals:** every mission has three – for time, for shooting accuracy and for finishing without losing a plane. The briefing shows the limits
  and the result tells you which one you only just missed.
- **Enemy aces:** every era has four named aces with their own paint and fighting style – one attacks head-on, another dodges with manoeuvres, one is tough
  but clumsy and one hides in the clouds when damaged. They appear in missions 7, 10, 12 and 16, in every fifth wave of Survival, in some special orders and later in the Battle for the Front.
- **Pilot's logbook:** (main menu) your totals and records and the gallery of enemy aces you have shot down.
- **Ranks and paint:** you get a point for every completed mission, every medal, every enemy ace in the logbook, for reaching waves 5, 10 and 15 in Survival, for the first win at the front in each era and for each day you carry out the orders of the day. Points raise your rank
  from Cadet to General, and every rank unlocks a new paint for your plane (pick it on the plane screen; online your opponent sees it too).
- **Missions with briefings:** every mission has an objective and a tip. Besides planes you destroy observation balloons
  (radar aerostats in the modern era), an airship (AWACS), a supply train, ground bases and warships at sea. Yellow arrows with the name of the target show the way.
  An enemy bomber on its way to our airfield, the city or the front has an orange mark.
  The guns of an airship cannot fire through its hull: from above only the top one can reach you, from below only the lower one.
- **Reconnaissance (mission 11):** fly low through the marked frames over four enemy camps until the camera shutter clicks, then bring the photos home. Fighting is optional.
- **The Giant (mission 12):** a huge four-engined aircraft with its own gun turrets heads for our airfield. Its hull is armoured until you knock out all the engines;
  every lost engine makes it slower and lower and leaves it two bombs fewer. Undamaged, it destroys the airfield in its first pass.
- **Waves and difficulty:** enemies arrive in waves and at most two attack the player at once (only one on easy); the others circle nearby.
  Easy, normal and hard change the strength of enemies, hits and gunfire and the number of planes; best scores are kept separately for each.
  After beating a wave a damaged player gets a repair crate (on hard only when badly hit), and right after you return in a new plane only one enemy attacks.
- **The Column (mission 13):** trucks and tanks drive towards our airfield. Once in range they start firing at it, and if they destroy it, the mission is lost.
  Guns are enough for a truck, a tank takes a bomb.
- **City under Fire (mission 14):** waves of bombers come over our city at night. Each bomber passes twice and leaves; the mission is lost when all five districts are in ruins.
- **Behind Enemy Lines (mission 15):** three airmen wait behind the front and an enemy patrol is on its way to each of them. Fly low through the marked frame to pick them up and bring them home.
  You can also stop the patrols. If the enemy captures everybody, the mission is lost.
- **The Flying Circus (mission 16):** all four aces of the era against you.
- **Bonus objectives:** the scout runs away after a while, bombers drop bombs on our airfield, the airship heads for the front. Preventing
  each of these is worth 1000 points, and so is bringing our own bomber through mission 6. Failing only costs the bonus; the mission goes on.
- **Wingman:** from mission 4 an ally flies with you and mostly goes after whoever is attacking you. You get half the points for its kills.
  In missions 8, 9, 10, 12, 14 and 16 a new one arrives with the next wave if the first is shot down.
- **Clouds:** inside a dense cloud neither fighters, guns nor missile seekers can see you and you are off the radar, unless an enemy is right next to you; a missile already in flight loses you too. The same goes for the enemy.
- **Bombers** defend themselves with a gunner who cannot see below the plane – attack from underneath.
- **Quick kills:** another kill within 6 seconds earns bonus points.
- **Planes:** six per era, three on each side, with their own speed, agility, armour and weapons. Enemy waves mix the types.
- **Bots** have different styles, aces use the same manoeuvres as you do, and a badly damaged bot breaks away. On normal and hard two fighters attack as a pair:
  one makes its pass while the other waits above you and dives as soon as the first one breaks off.
- **Escort (mission 6):** the mission ends as soon as both enemy bases are destroyed. Guard the bomber, or leave it for a while and bomb the bases yourself.
- **Aces (special manoeuvres):** 1 loop, 2 turnabout (Immelmann – half a loop and flying the other way), 3 smoke screen
  (enemies and guns cannot see through it; in the modern era also chaff against missiles), 4 roll (briefly dodge bullets). Each ace has a cooldown.
- **Damage:** a damaged plane turns worse, smokes and sinks towards the ground; a badly damaged one burns.
- **Score:** points for every destroyed target; a streak of kills without being hit raises the multiplier up to ×5. Every 5000 points earns an extra plane (in co-op it is the shared score).
  The best score of each mission is saved.
- **Missiles:** keep the enemy in your sights until the frame turns red (LOCK) – then the missile homes in.
  Without a lock it flies straight. The supply slowly refills.
- **Flares:** when a missile is coming at you (⚠ MISSILE! + beeping), release flares and turn hard.
- **Ground bases** are protected by anti-aircraft guns, in the modern era also by missile launchers (SAM). Bombs slowly refill.
- **Parachute crates:** repair, ammo + bombs + flares, missiles, incendiary rounds (double damage for 12 seconds) and armour (hits do only a third of the damage for 10 seconds). Just fly through them.
- **Radar** at the top shows the whole (wrapping) world: enemies, mission targets, bases, guns, crates and missiles.

## Graphics
Everything is drawn procedurally, with no images: painted mountain ranges (noise, slope lighting, snow, forests, haze) are generated
when a mission starts (`js/paint.js`), planes are shaded with light from above, and winter missions have snow and snowfall.
Every mission has its own terrain with fields, forests, a road and rivers, some have a stretch of sea with waves, glitter and boats. Besides fields there are autumn woods, a desert with
table mountains and caravans, and islands with palms and lighthouses. Winter nights have an aurora, the desert has sandstorms, and herds run away from low-flying planes. Storms bring rain, lightning and thunder. Clouds take their colour from the time of day, searchlights look
for planes at night, explosions light up their surroundings, pilots bail out on parachutes, and fights leave craters and columns of smoke behind. Planes show their damage.
Music and sounds are synthesised on the fly (`js/audio.js`); the music picks up when an enemy is near.

The game was inspired by classic Flash aerial combat games (especially *Dogfight 2*); all graphics, texts
and code are original.

## Structure
`js/data.js` planes and missions · `i18n.js` texts (EN/CS) · `progress.js` medals, ranks, records · `game.js` simulation · `ground.js` + `ground_art.js` vehicles, the city and downed airmen · `front.js` battle for the front · `training.js` training · `ai.js` bots · `render.js` + `paint.js` + `planes_art.js` + `buildings_art.js` graphics · `hud.js` · `replay.js` the replay of the last shot · `audio.js` · `input.js` (keyboard + gamepad) · `touch.js` (touch) · `net.js` + `crew.js` + `server.js` online · `main.js` menus and the game loop.
