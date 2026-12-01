/* Dogfights – síťový klient (relay přes WebSocket) */
(function () {
  const DF = window.DF;
  let ws = null;
  const handlers = {};

  DF.Net = {
    on(k, fn) { handlers[k] = fn; },
    connected() { return ws && ws.readyState === 1; },
    connect() {
      return new Promise((resolve, reject) => {
        if (this.connected()) return resolve();
        try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (e) { return reject(e); }
        ws.onopen = () => resolve();
        ws.onerror = () => reject(new Error('Spojení se serverem se nezdařilo.'));
        ws.onclose = () => { if (handlers.close) handlers.close(); };
        ws.onmessage = (ev) => {
          let m; try { m = JSON.parse(ev.data); } catch { return; }
          if (handlers[m.t]) handlers[m.t](m);
        };
      });
    },
    send(o) { if (this.connected()) ws.send(JSON.stringify(o)); },
    relay(d) { this.send({ t: 'relay', d }); },
    close() { if (ws) { ws.onclose = null; ws.close(); ws = null; } },
  };
})();
