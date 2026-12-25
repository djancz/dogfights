/* Falešný prohlížeč: spustí celou hru i s menu, HUD a kreslením v Node. Obraz nevzniká, ale výjimka nebo NaN v kreslení test shodí. */
const vm = require('vm');
const { read } = require('./helpers');

const SCRIPTS = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);

// kontext plátna: každé volání projde, jen čísla musí být skutečná
function fakeContext(canvas, note) {
  const image = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, Math.floor(w) * Math.floor(h) * 4)) });
  const paint = () => ({ addColorStop(at, color) { if (!(at >= 0 && at <= 1) || /NaN|undefined/.test(color)) note(`addColorStop(${at}, ${color})`); }, setTransform() {} });
  const special = {
    canvas, measureText: (s) => ({ width: String(s).length * 7 }), createLinearGradient: paint, createRadialGradient: paint, createPattern: paint,
    getImageData: (x, y, w, h) => image(w, h), createImageData: (w, h) => (typeof w === 'object' ? image(w.width, w.height) : image(w, h)),
  };
  const check = (name, args) => { for (const a of args) if ((typeof a === 'number' && !Number.isFinite(a)) || (typeof a === 'string' && /NaN|undefined/.test(a))) note(`${name}(${args.map((q) => (typeof q === 'object' ? typeof q : q)).join(', ')})`); };
  const props = {}, calls = {};
  return new Proxy(props, {
    get(o, k) {
      if (k in o) return o[k];
      return calls[k] || (calls[k] = (...args) => { check(k, args); return typeof special[k] === 'function' ? special[k](...args) : undefined; });
    },
    has: () => true,
    set(o, k, v) { check(k + ' =', [v]); o[k] = v; return true; },
  });
}

// prvek stránky; potomci jsou plochý seznam značek z innerHTML, víc hra k běhu nepotřebuje
class Element {
  constructor(tag, page, attrs = {}) {
    Object.assign(this, { tagName: tag.toUpperCase(), page, attrs, id: attrs.id || '', dataset: {}, style: { setProperty() {} }, listeners: {}, nodes: [], value: '', textContent: '', width: 300, height: 150, disabled: 'disabled' in attrs });
    for (const k in attrs) if (k.startsWith('data-')) this.dataset[k.slice(5)] = attrs[k];
    const set = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
    this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, on = !set.has(c)) => (on ? set.add(c) : set.delete(c)) };
  }
  get className() { return this.attrs.class || ''; }
  set className(v) { this.attrs.class = v; }
  get innerHTML() { return this.html || ''; }
  set innerHTML(html) {
    this.html = html;
    this.nodes = [...html.matchAll(/<([a-z][a-z0-9]*)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>/g)].map(([, tag, list]) => {
      const attrs = Object.fromEntries([...list.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], m[2] || '']));
      return new Element(tag, this.page, attrs);
    });
  }
  get firstChild() { return this.nodes[0] || null; }
  get lastChild() { return this.nodes[this.nodes.length - 1] || null; }
  matches(selector) {
    return selector.split(',').some((part) => {
      const last = part.trim().split(/\s*>\s*|\s+/).pop(), not = [...last.matchAll(/:not\(([^)]*)\)/g)].map((m) => m[1]), own = last.replace(/:not\([^)]*\)/g, '');
      return not.every((s) => !this.matches(s)) && [...own.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]|\.([\w-]+)|#([\w-]+)|(\w+)/g)].every(([, attr, val, cls, id, tag]) =>
        (attr ? (attr === 'disabled' ? this.disabled : attr in this.attrs) && (val == null || this.attrs[attr] === val) : cls ? this.classList.contains(cls) : id ? this.id === id : this.tagName === tag.toUpperCase()));
    });
  }
  querySelectorAll(selector) { return this.nodes.filter((n) => n.matches(selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest() { return null; }
  addEventListener(k, fn) { (this.listeners[k] || (this.listeners[k] = [])).push(fn); }
  dispatch(k, e = {}) { for (const fn of this.listeners[k] || []) fn(Object.assign({ target: this, code: '', preventDefault() {} }, e)); }
  click() { if (!this.disabled) this.dispatch('click'); }
  getContext() { return this.ctx || (this.ctx = fakeContext(this, this.page.note)); }
  getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20, x: 0, y: 0 }; }
  appendChild(n) { this.nodes.push(n); }
  insertAdjacentHTML(where, html) { this.html = html + this.html; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  remove() {} focus() {} scrollIntoView() {} scrollBy() {}
}

// Bitmapy hor, mraků a země se počítají po pixelech a trvají sekundy. Na jejich obsahu tu nezáleží: každý malíř proběhne jednou.
const painted = {};
const once = (name, paint) => (...args) => painted[name] || (painted[name] = paint(...args));

// spustí hru; search = parametry v adrese, store = uložený postup
function openGame({ search = '', store = {}, width = 1280, height = 720, seed = 7 } = {}) {
  const problems = [], frames = [], timers = [];
  let now = 1000, s = seed;
  const page = { note: (what) => { if (problems.length < 20 && !problems.includes(what)) problems.push(what); } };
  const math = Object.create(Math);
  for (const k of Object.getOwnPropertyNames(Math)) math[k] = Math[k];
  math.random = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x80000000; };
  const canvas = new Element('canvas', page, { id: 'c' }), ui = new Element('div', page, { id: 'ui' }), hint = new Element('div', page, { id: 'hint' }), byId = { c: canvas, ui, hint };
  const window = new Element('window', page), body = new Element('body', page), root = new Element('html', page), document = new Element('document', page);
  Object.assign(document, { hidden: false, activeElement: null, body, documentElement: root, title: '', getElementById: (id) => byId[id] || ui.nodes.find((n) => n.id === id) || null, createElement: (tag) => new Element(tag, page) });
  Object.assign(window, { innerWidth: width, innerHeight: height, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  const scope = {
    window, document, Math: math, innerWidth: width, innerHeight: height, devicePixelRatio: 1, screen: {}, location: { search, host: 'localhost', protocol: 'http:' },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, navigator: { language: 'en-US', getGamepads: () => [] },
    performance: { now: () => now }, requestAnimationFrame: (fn) => frames.push(fn), setTimeout: (fn, ms) => timers.push({ fn, at: now + (ms || 0) }), setInterval: () => 0,
    DOMMatrix: class { constructor() { this.e = this.f = 0; } }, Path2D: class { constructor() { return fakeContext(null, page.note); } }, matchMedia: window.matchMedia,
  };
  for (const f of SCRIPTS) {
    vm.compileFunction(read(f), Object.keys(scope), { filename: f })(...Object.values(scope));
    if (f === 'js/paint.js') for (const k in window.DF.Paint) if (k.startsWith('make')) window.DF.Paint[k] = once(k, window.DF.Paint[k]);
  }
  return {
    DF: window.DF, S: window.__df, ui, hint, problems, store,
    // posune čas o n snímků
    run(n, dt = 1000 / 60) {
      for (let i = 0; i < n; i++) {
        now += dt;
        for (const t of timers.splice(0)) if (t.at <= now) t.fn(); else timers.push(t);
        for (const fn of frames.splice(0)) fn(now);
      }
    },
    key(code) { for (const k of ['keydown', 'keyup']) window.dispatch(k, { code, target: body }); },
  };
}

module.exports = { openGame };
