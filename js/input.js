/* Dogfights – vstup z klávesnice */
(function () {
  const DF = window.DF;
  const down = new Set();
  const edge = { flip: [false, false], fs: false, pause: false, any: false };
  const FLIP = [['KeyQ', 'ShiftLeft', 'KeyX'], ['ShiftRight', 'Period']];
  const SINGLE_FLIP = ['KeyQ', 'ShiftLeft', 'ShiftRight', 'KeyX', 'Period'];

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      down.add(e.code);
      if (SINGLE_FLIP.includes(e.code)) edge.fs = true;
      if (FLIP[0].includes(e.code)) edge.flip[0] = true;
      if (FLIP[1].includes(e.code)) edge.flip[1] = true;
      if (e.code === 'Escape' || e.code === 'KeyP') edge.pause = true;
      edge.any = true;
    }
    if (DF.Audio) DF.Audio.resume();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());

  const any = (...codes) => codes.some((c) => down.has(c));

  DF.Input = {
    // vrací pole vstupů pro sloty podle režimu: 'single' | 'local'
    read(layout) {
      const out = [];
      if (layout === 'local') {
        out.push({
          pitch: (any('KeyW') ? 1 : 0) - (any('KeyS') ? 1 : 0),
          thr: (any('KeyD') ? 1 : 0) - (any('KeyA') ? 1 : 0),
          fire: any('KeyF', 'Space'), bomb: any('KeyE'), flip: edge.flip[0] && (edge.flip[0] = false, true),
        });
        out.push({
          pitch: (any('ArrowUp') ? 1 : 0) - (any('ArrowDown') ? 1 : 0),
          thr: (any('ArrowRight') ? 1 : 0) - (any('ArrowLeft') ? 1 : 0),
          fire: any('Enter', 'ControlRight', 'NumpadEnter'), bomb: any('Slash', 'Numpad0'), flip: edge.flip[1] && (edge.flip[1] = false, true),
        });
        edge.fs = false;
      } else {
        out.push({
          pitch: (any('KeyW', 'ArrowUp') ? 1 : 0) - (any('KeyS', 'ArrowDown') ? 1 : 0),
          thr: (any('KeyD', 'ArrowRight') ? 1 : 0) - (any('KeyA', 'ArrowLeft') ? 1 : 0),
          fire: any('Space', 'KeyF', 'Enter', 'ControlRight'),
          bomb: any('KeyE', 'KeyB', 'Slash'),
          flip: edge.fs && (edge.fs = false, true),
        });
        edge.flip[0] = edge.flip[1] = false;
      }
      return out;
    },
    pausePressed() { const v = edge.pause; edge.pause = false; return v; },
    anyPressed() { const v = edge.any; edge.any = false; return v; },
    held(code) { return down.has(code); },
    clearEdges() { edge.flip[0] = edge.flip[1] = edge.fs = false; edge.pause = false; },
  };
})();
