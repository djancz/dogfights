# Dogfights

2D letecké souboje v prohlížeči (Canvas, procedurální grafika bez obrázků) ve třech érách:
1. světová válka (dvouplošníky), 2. světová válka (stíhačky s bombami) a moderní doba
(F-16, F-35, MiG-29, Su-27 – kanón, naváděné rakety, světlice, přídavné spalování).

## Spuštění
    npm install
    node server.js        # http://localhost:8080  (jiný port: PORT=8091 node server.js)

Server posílá statické soubory a zprostředkovává online hru pro dva hráče (místnosti s kódem).
Režim proti botům a lokální hra dvou hráčů fungují i bez serveru (otevřením index.html), online vyžaduje server.

## Ovládání
| | Proti botům / online | Hráč 1 (lokálně) | Hráč 2 (lokálně) |
|---|---|---|---|
| Náklon | W/S nebo ↑/↓ | W/S | ↑/↓ |
| Plyn | D/A nebo →/← | D/A | →/← |
| Střelba | Mezerník / F | F | Enter |
| Bomba | E | E | / |
| Převrátit | Q / Shift | Q | pravý Shift |
| Raketa (moderní) | R | R | ' |
| Světlice (moderní) | C | C | ; |
| Přídavné spalování (držet) | Z | Z | Num 0 / AltGr |

Esc = pauza, M = zvuk.

**Gamepad:** levá páčka náklon · RT/LT plyn · A střelba · X bomba · B raketa · Y světlice · LB převrátit ·
RB přídavné spalování · Start pauza (v menu A/Start potvrdí). Lokálně: 1. gamepad = hráč 1, 2. gamepad = hráč 2.

## Herní prvky
- **Rakety:** držte nepřítele v zaměřovači, dokud rámeček nezčervená (LOCK) – pak se raketa navede.
  Bez zámku letí rovně. Zásoba se pomalu doplňuje.
- **Světlice:** když na vás míří raketa (⚠ RAKETA! + pípání), vypusťte světlice a prudce zatočte.
- **Pozemní základny:** v některých levelech je nutné kromě letadel zničit i základny – hlavně bombami.
  Chrání je protiletadlová děla, v moderní éře i raketové odpalovače (SAM). Bomby se pomalu doplňují.
- **Bedny na padáku:** oprava, munice + bomby + světlice, rakety. Stačí jimi proletět.
- **Radar** nahoře ukazuje celý (zacyklený) svět: nepřátele, základny, děla, bedny a rakety.

## Struktura
`js/data.js` letadla a levely · `game.js` simulace · `ai.js` boti · `render.js` + `planes_art.js` grafika · `hud.js` · `audio.js` · `input.js` (klávesnice + gamepad) · `net.js` + `server.js` online · `main.js` menu a smyčka.
