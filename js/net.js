/* Dogfights – síťový klient (relay přes WebSocket) */
(function () {
  const DF = window.DF;
  let ws = null;
  let pending = null; // rozpracované připojení – opakované connect() ho sdílí
  const handlers = {};

  DF.Net = {
    on(k, fn) { handlers[k] = fn; },
    connected() { return ws && ws.readyState === 1; },
    connect() {
      if (this.connected()) return Promise.resolve();
      if (pending) return pending;
      pending = new Promise((resolve, reject) => {
        let sock;
        try { sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (e) { pending = null; return reject(e); }
        ws = sock;
        // zpětná volání starého socketu už nesmí ovlivnit nový
        sock.onopen = () => { if (ws === sock) { pending = null; resolve(); } };
        sock.onerror = () => { if (ws === sock && pending) { pending = null; ws = null; reject(new Error(DF.t('net.err.connect'))); } };
        sock.onclose = () => { if (ws !== sock) return; ws = null; if (pending) { pending = null; reject(new Error(DF.t('net.err.connect'))); } else if (handlers.close) handlers.close(); };
        sock.onmessage = (ev) => {
          if (ws !== sock) return;
          let m; try { m = JSON.parse(ev.data); } catch { return; }
          if (m && typeof m.t === 'string' && handlers[m.t]) handlers[m.t](m);
        };
      });
      return pending;
    },
    send(o) { if (this.connected()) ws.send(JSON.stringify(o)); },
    // hostitel: to = id hosta, bez něj všem; host píše vždy hostiteli
    relay(d, to) { this.send(to == null ? { t: 'relay', d } : { t: 'relay', d, to }); },
    close() { if (ws) { const s = ws; ws = null; pending = null; s.onclose = null; s.close(); } },
  };
})();
