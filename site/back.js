// The back button (22 Dec 2026). Anything open on top of a screen (a pop-up, the search, a step in a builder) gets one extra
// step in the browser's own history, so back, forward, the iPhone edge swipe and Android back close it before leaving the page.
//   Back.start({ depth: () => how many things are open, close: n => close from the top until n are open,
//                forward: n => open them again if that makes sense, unsaved: () => typed something not saved yet })
//   Back.sync() after something opens or closes; Back.go(hash) to change screen.
window.Back = (() => {
  let cfg = null, moving = false, then = null, busy = 0;
  const at = () => (history.state && history.state.ov) || 0;
  const step = by => { moving = true; history.go(by); };
  function sync() {
    if (!cfg || moving) return;
    const want = cfg.depth(); let have = at();
    while (have < want) history.pushState(Object.assign({}, history.state, { ov: ++have }), '');
    if (have > want) step(want - have); // closed with its own button: take its history step away too
  }
  function clear(f) { // the steps of whatever was open go first, so back is one step later on
    if (moving) then = () => clear(f); else if (at()) { then = f; step(-at()); } else f();
  }
  const go = hash => { if (moving || location.hash !== hash) clear(() => { location.hash = hash; }); };
  addEventListener('popstate', () => {
    if (!cfg) return;
    if (moving) { moving = false; const f = then; then = null; if (f) f(); else sync(); return; }
    if (at() < cfg.depth()) cfg.close(at()); else if (at() > cfg.depth() && cfg.forward) cfg.forward(at());
    sync();
  });
  // leaving the page altogether: ask only when something would really be lost
  addEventListener('beforeunload', e => { if (busy || (cfg && cfg.unsaved && cfg.unsaved())) { e.preventDefault(); e.returnValue = ''; } });
  return { start(c) { cfg = c; }, sync, go, clear, at, async uploading(p) { busy++; try { return await p; } finally { busy--; } } };
})();
