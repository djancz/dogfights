# Repository Guidelines

## Project Structure & Module Organization

- `index.html` loads the browser scripts, defines the page styles, and embeds the favicon. `manifest.webmanifest` and `icon.svg` let phones install the game.
- `js/main.js` manages menus and the game loop. `js/data.js` defines aircraft and missions, `js/game.js` runs the simulation, `js/ground.js` adds the war on the ground (vehicles, the city, downed airmen), `js/front.js` runs the battle for the front, `js/training.js` holds the training steps, and `js/ai.js` controls bots.
- `js/progress.js` stores medals, ranks, records, and unlocked paints in `localStorage`.
- `js/render.js`, `js/paint.js`, `js/planes_art.js`, `js/buildings_art.js`, and `js/ground_art.js` draw the procedural Canvas artwork. `js/hud.js`, `js/input.js`, `js/touch.js`, and `js/audio.js` handle the HUD, keyboard and gamepad input, touch controls, and sound. `js/replay.js` records the last seconds of a game and shows the deciding shot again.
- `js/net.js` is the online client and `js/crew.js` keeps the host's list of guests, their teams and inputs. `server.js` serves the game and relays WebSocket messages within rooms of up to four players.
- `test/` holds the automated tests. They load the simulation into Node without a browser (`test/helpers.js`); `test/browser.js` is a stand-in for the browser that also runs the menus, the HUD, the drawing code, and connected online games (`test/pair.test.js` for two, `test/room.js` for up to four players).

## Build, Test, and Development Commands

- `npm ci` installs the locked `ws` dependency.
- `npm test` runs the automated tests with the test runner built into Node (version 20 or newer), in under 20 seconds.
- `node server.js` serves the game at `http://localhost:8080` and enables online play. Use `PORT=8091 node server.js` to change the port.
- Open `index.html` directly for play against bots or local two-player play. The browser scripts run without a build step.

## Coding Style & Naming Conventions

Use two-space indentation, single-quoted JavaScript strings, camelCase functions and variables, and uppercase names for shared constants such as `DF.PLANES`. Browser scripts share `window.DF` and load in dependency order in `index.html`. The server uses CommonJS. Follow nearby code style. The repository has no configured formatter or linter.

Use `DF.t()` for player-facing text and add matching English and Czech entries in `js/i18n.js`. Update `README.md` and `README.cs.md` together when documented controls or behavior change.

## Testing Guidelines

Run `npm test` before each commit. It checks the syntax of every script, flies all missions and modes with a bot, compares the state of an online guest with its host, and checks the server, saved progress, and that English and Czech texts match, draws every mission, and walks through the menus. When you add a rule to the simulation or a field to the snapshot, extend the matching file in `test/`. There is no coverage requirement. The drawing and menu tests only catch errors, invalid numbers, and broken texts. They cannot see how the result looks, and nothing covers input devices or sound, so smoke-test affected modes in the browser. For online changes, create a room in one tab, join by code in another, and check that play stays in sync and disconnections return players to the expected screen. For interface changes, check both languages.

## Commit & Pull Request Guidelines

Write commit messages in English: a short subject, often with a topic prefix, as in `Menu: add spacing between the language switch and the buttons`, optionally followed by a bulleted body. Commits are authored and signed only by the repository owner. Never add `Co-Authored-By` trailers, "Generated with" lines, or any other AI attribution. In pull requests, summarize player-visible changes and verification steps, link related issues when available, and attach screenshots for visual changes.
