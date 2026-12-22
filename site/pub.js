// Parent pages' data layer: they only ever call database functions, so a plain request does it (no staff sign-in library).
(function () {
  const cfg = window.HUB_CONFIG || {};
  async function post(path, body) {
    const r = await fetch(cfg.supabaseUrl + path, { method: 'POST', headers: { apikey: cfg.supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    const text = await r.text(); let d = null; try { d = text ? JSON.parse(text) : null; } catch (e) { if (r.ok) throw e; }
    if (!r.ok) throw new Error((d && (d.error || d.message)) || 'Something went wrong. Please try again.');
    return d;
  }
  window.DB = window.demoDB() || { demo: false, rpc: (n, a) => post('/rest/v1/rpc/' + n, a), fn: (n, b) => post('/functions/v1/' + n, b) };
})();
