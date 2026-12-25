/* Dogfights – pomůcky testů: načte skripty hry bez prohlížeče a nechá hráče řídit botem */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SIM = ['data', 'i18n', 'progress', 'game', 'ground', 'front', 'training', 'ai']; // skripty, které nepotřebují prohlížeč
const DT = 1 / 60;
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

// Skript jako funkce s vlastními „globálními“ proměnnými: na rozdíl od vm.createContext nezpomaluje každé Math.cos.
// Přeloží se jednou, každá hra pak dostane vlastní kopii jeho stavu.
const compiled = new Map();
function script(file, names) {
  const key = file + names;
  if (!compiled.has(key)) compiled.set(key, vm.compileFunction(read(file), names, { filename: file }));
  return compiled.get(key);
}

// Samostatná kopie hry s vlastním úložištěm. Náhoda je daná semínkem, takže každý běh dopadne stejně.
function loadGame({ seed = 7, store = {}, language = 'en-US' } = {}) {
  let s = seed;
  const math = Object.create(Math);
  for (const k of Object.getOwnPropertyNames(Math)) math[k] = Math[k];
  math.random = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x80000000; };
  const window = {};
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  for (const f of SIM) script(`js/${f}.js`, ['window', 'Math', 'localStorage', 'navigator'])(window, math, localStorage, { language });
  return window.DF;
}

// vstupy všech hráčů: letouny řídí bot dané zručnosti
function autopilot(DF, g, skill = 0.75) {
  return g.slots.map((sl, i) => {
    const p = g.humanPlane(i);
    if (!p || p.st !== 'fly') return {};
    const own = p.skill;
    p.skill = skill;
    const inp = DF.botControl(g, p, DT);
    p.skill = own;
    return inp;
  });
}

// popis nastavení hry do hlášení o chybě
const name = (cfg) => JSON.stringify(cfg, (k, v) => (k === 'players' ? v.map((p) => p.type).join('+') : v));

module.exports = { ROOT, SIM, DT, read, script, loadGame, autopilot, name };
