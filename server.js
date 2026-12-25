/* Dogfights – statický server + WebSocket relay pro online hru pro 2 hráče */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const ROOT = __dirname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const PUBLIC = new Set(['index.html', 'manifest.webmanifest', 'icon.svg']);

const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); return res.end('Bad request'); }
  if (url === '/') url = '/index.html';
  const file = path.normalize(path.join(ROOT, url));
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const ok = PUBLIC.has(rel) || rel.startsWith('js/') || rel.startsWith('assets/');
  if (!ok || rel.includes('..')) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 256 * 1024 });
const rooms = new Map(); // code -> { host, guest }

function code() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); } while (rooms.has(c));
  return c;
}
const MAX_BUFFERED = 512 * 1024; // pomalý příjemce: další relay zprávy zahodit (snapshoty se stejně přepisují)
const MSG_PER_SEC = 120, CREATE_JOIN_PER_MIN = 20;
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

wss.on('connection', (ws) => {
  ws.room = null;
  ws.alive = true;
  ws.rate = { t: Date.now(), n: 0, cj: 0, cjT: Date.now() };
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => {
    // jednoduchý limit rychlosti zpráv na spojení
    const now = Date.now(), rt = ws.rate;
    if (now - rt.t >= 1000) { rt.t = now; rt.n = 0; }
    if (++rt.n > MSG_PER_SEC) return ws.close(1008, 'rate');
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (m.t === 'create' || m.t === 'join') {
      if (now - rt.cjT >= 60000) { rt.cjT = now; rt.cj = 0; }
      if (++rt.cj > CREATE_JOIN_PER_MIN) return send(ws, { t: 'error', code: 'rate', msg: 'Too many attempts.' });
    }
    if (m.t === 'create') {
      leave(ws);
      const c = code();
      rooms.set(c, { host: ws, guest: null });
      ws.room = c; ws.role = 'host';
      send(ws, { t: 'created', code: c });
    } else if (m.t === 'join') {
      leave(ws);
      const c = String(m.code || '').toUpperCase().trim().slice(0, 8);
      const r = rooms.get(c);
      if (!r) return send(ws, { t: 'error', code: 'noroom', msg: 'Room does not exist.' });
      if (r.guest) return send(ws, { t: 'error', code: 'full', msg: 'The room is full.' });
      r.guest = ws; ws.room = c; ws.role = 'guest';
      send(ws, { t: 'joined', code: c });
      send(r.host, { t: 'peer', joined: true });
    } else if (m.t === 'relay') {
      const r = rooms.get(ws.room);
      if (!r || !m.d || typeof m.d !== 'object') return;
      const to = ws.role === 'host' ? r.guest : r.host;
      // pomalému spojení se zahazuje jen to, co hned nahradí další zpráva (stav hry, vstup), ne třeba start mise
      const fresh = m.d.k === 'snap' || m.d.k === 'in';
      if (to && to.bufferedAmount > MAX_BUFFERED * (fresh ? 1 : 4)) return;
      send(to, { t: 'relay', d: m.d });
    }
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => {});
});

// ping/pong: mrtvá spojení (bez close) uvolní místnost
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    try { ws.ping(); } catch { /* nic */ }
  }
}, 15000);
wss.on('close', () => clearInterval(heartbeat));

function leave(ws) {
  const r = rooms.get(ws.room);
  if (!r) return;
  if (ws.role === 'host') { send(r.guest, { t: 'peer', joined: false, closed: true }); rooms.delete(ws.room); }
  else { r.guest = null; send(r.host, { t: 'peer', joined: false }); }
  ws.room = null;
}

server.listen(PORT, '0.0.0.0', () => {
  const nets = require('os').networkInterfaces();
  console.log(`Dogfights running at:  http://localhost:${PORT}`);
  for (const n of Object.values(nets)) for (const a of n) if (a.family === 'IPv4' && !a.internal) console.log(`   on your network:     http://${a.address}:${PORT}`);
});
