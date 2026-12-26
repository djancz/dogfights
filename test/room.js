/* Online místnost až čtyř celých oken propojených falešným serverem: stejná pravidla jako server.js, zprávy dorazí v dalším snímku */
const assert = require('node:assert/strict');
const { openGame } = require('./browser');

const tick = () => new Promise((r) => setImmediate(r));

function window_(name, seed, room, address) {
  const w = openGame({ store: Object.assign({ df_prog_1: '3' }, name ? { df_name: name } : {}), seed, host: address }), on = {};
  Object.assign(w, { on, name, inbox: [], input: {}, id: 0 });
  const to = (q, m) => { if (q && !q.gone) q.inbox.push(JSON.stringify(m)); };
  w.DF.Net = {
    connect: async () => {}, connected: () => !w.gone, on: (k, fn) => { on[k] = fn; },
    close() { if (w.gone) return; w.gone = true; if (w === room.host) for (const g of room.guests) to(g, { t: 'peer', joined: false, closed: true }); else { room.guests = room.guests.filter((g) => g !== w); to(room.host, { t: 'peer', joined: false, id: w.id }); } },
    send(m) { if (m.t === 'create') room.size = m.size || 2; if (m.t === 'kick') { const g = room.guests.find((q) => q.id === m.id); room.guests = room.guests.filter((q) => q !== g); to(g, { t: 'peer', joined: false, closed: true, kicked: true }); to(room.host, { t: 'peer', joined: false, id: m.id }); } },
    relay(d, id) { if (w.gone) return; if (w !== room.host) to(room.host, { t: 'relay', d, from: w.id }); else for (const g of room.guests) if (id == null || g.id === id) to(g, { t: 'relay', d }); },
  };
  w.DF.Input.read = () => [Object.assign({ rot: true, turn: 0, pitch: 0, thr: 0, fire: false, bomb: false, ab: false, ace: 0 }, w.input)];
  w.click = (sel) => { const b = w.ui.querySelector(sel); assert.ok(b, `${name}: ${sel} is missing in ${w.ui.innerHTML.replace(/<[^>]*>/g, ' ').slice(0, 300)}`); assert.ok(!b.disabled, `${name}: ${sel} is disabled`); b.click(); };
  w.sees = (s) => w.ui.innerHTML.includes(s);
  return w;
}

// hostitel založí místnost; join přidá hosta (a hned mu vybere letoun, když pick není false)
async function openRoom({ coop, level = 0, wings = 0, target = 3, name = 'Ada', address }) {
  const room = { guests: [], windows: [], last: 0, size: 2 }, host = room.host = window_(name, 5, room, address);
  room.windows.push(host);
  room.step = (n = 1) => { for (let i = 0; i < n; i++) for (const w of room.windows) { for (const m of w.inbox.splice(0)) { const q = JSON.parse(m); w.on[q.t](q); } w.run(1); } };
  host.click('[data-mode="online"]'); host.click('[data-act="onlineHost"]'); host.click(`[data-act="setCoop"][data-c="${coop ? 1 : 0}"]`); host.click('[data-era="1"]'); host.click('[data-act="plane"]');
  if (coop) { host.click(`[data-level="${level}"]`); host.click('[data-act="launch"]'); } else { if (wings) host.click(`[data-w="${wings}"]`); host.click(`[data-n="${target}"]`); }
  await tick(); host.on.created({ code: 'ABCD' });
  room.join = async (who, pick = true) => {
    const g = window_(who, 6 + room.last, room); room.windows.push(g);
    g.click('[data-mode="online"]'); g.click('[data-act="onlineJoinForm"]'); g.ui.nodes.find((n) => n.id === 'code').value = 'ABCD'; g.click('[data-act="join"]'); await tick();
    assert.ok(room.guests.length < room.size - 1, 'the room is full');
    g.id = ++room.last; room.guests.push(g); g.on.joined({ code: 'ABCD' }); host.on.peer({ joined: true, id: g.id }); room.step(2);
    if (pick) { g.click('[data-act="plane"]'); room.step(2); }
    return g;
  };
  room.problems = () => room.windows.flatMap((w) => w.problems);
  return room;
}

module.exports = { openRoom };
