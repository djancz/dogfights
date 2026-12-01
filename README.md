# Dogfights

2D letecké souboje z 1. a 2. světové války v prohlížeči (Canvas, procedurální grafika bez obrázků).

## Spuštění
    npm install
    node server.js        # http://localhost:8080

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
Esc = pauza, M = zvuk.

## Struktura
`js/data.js` letadla a levely · `game.js` simulace · `ai.js` boti · `render.js` + `planes_art.js` grafika · `hud.js` · `net.js` + `server.js` online · `main.js` menu a smyčka.
