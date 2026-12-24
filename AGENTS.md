# Repository Guidelines

## Project Structure & Module Organization

- `index.html` loads the browser scripts, defines the page styles, and embeds the favicon.
- `js/main.js` manages menus and the game loop. `js/data.js` defines aircraft and missions, `js/game.js` runs the simulation, `js/training.js` holds the training steps, and `js/ai.js` controls bots.
- `js/progress.js` stores medals, ranks, records, and unlocked paints in `localStorage`.
- `js/render.js`, `js/paint.js`, and `js/planes_art.js` draw the procedural Canvas artwork. `js/hud.js`, `js/input.js`, `js/touch.js`, and `js/audio.js` handle the HUD, keyboard and gamepad input, touch controls, and sound.
- `js/net.js` is the online client. `server.js` serves the game and relays WebSocket messages between two-player rooms.

## Build, Test, and Development Commands

- `npm ci` installs the locked `ws` dependency.
- `node server.js` serves the game at `http://localhost:8080` and enables online play. Use `PORT=8091 node server.js` to change the port.
- Open `index.html` directly for play against bots or local two-player play. The browser scripts run without a build step.

## Coding Style & Naming Conventions

Use two-space indentation, single-quoted JavaScript strings, camelCase functions and variables, and uppercase names for shared constants such as `DF.PLANES`. Browser scripts share `window.DF` and load in dependency order in `index.html`. The server uses CommonJS. Follow nearby code style. The repository has no configured formatter or linter.

Use `DF.t()` for player-facing text and add matching English and Czech entries in `js/i18n.js`. Update `README.md` and `README.cs.md` together when documented controls or behavior change.

## Testing Guidelines

`npm test` is a placeholder that exits with an error. There is no automated suite or coverage requirement. Run `node --check path/to/file.js` for each changed JavaScript file. Smoke-test affected modes in the browser. For online changes, create a room in one tab, join by code in another, and check that play stays in sync and disconnections return players to the expected screen. For interface changes, check both languages.

## Commit & Pull Request Guidelines

Write commit messages in English: a short subject, often with a topic prefix, as in `Menu: add spacing between the language switch and the buttons`, optionally followed by a bulleted body. Commits are authored and signed only by the repository owner. Never add `Co-Authored-By` trailers, "Generated with" lines, or any other AI attribution. In pull requests, summarize player-visible changes and verification steps, link related issues when available, and attach screenshots for visual changes.
