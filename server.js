/* Dogfights – statický server + WebSocket relay pro online hru pro 2 hráče */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const ROOT = __dirname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PUBLIC = new Set(['index.html']);

const server = http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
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
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

wss.on('connection', (ws) => {
  ws.room = null;
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'create') {
      leave(ws);
      const c = code();
      rooms.set(c, { host: ws, guest: null });
      ws.room = c; ws.role = 'host';
      send(ws, { t: 'created', code: c });
    } else if (m.t === 'join') {
      leave(ws);
      const c = String(m.code || '').toUpperCase().trim();
      const r = rooms.get(c);
      if (!r) return send(ws, { t: 'error', code: 'noroom', msg: 'Room does not exist.' });
      if (r.guest) return send(ws, { t: 'error', code: 'full', msg: 'The room is full.' });
      r.guest = ws; ws.room = c; ws.role = 'guest';
      send(ws, { t: 'joined', code: c });
      send(r.host, { t: 'peer', joined: true });
    } else if (m.t === 'relay') {
      const r = rooms.get(ws.room);
      if (!r) return;
      send(ws.role === 'host' ? r.guest : r.host, { t: 'relay', d: m.d });
    }
  });
  ws.on('close', () => leave(ws));
  ws.on('error', () => {});
});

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
