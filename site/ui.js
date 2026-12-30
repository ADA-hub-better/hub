// Small helpers every page shares: light or dark, the skip link, show password, and marking the box that needs fixing.
window.UX = (function () {
  const root = document.documentElement, KEY = 'ada-theme';
  // light or dark: follows the device until someone picks. (A one-line script in each page's head sets it before anything is drawn.)
  const theme = () => root.dataset.theme || 'auto';
  const paint = () => document.querySelectorAll('[data-look]').forEach(b => { const on = b.dataset.look === theme(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const apply = t => { if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme; paint(); };
  const setTheme = t => { try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch (e) {} apply(t); };
  const look = () => `<div class="seg look" role="group" aria-label="Light or dark">${[['auto', 'Auto', 'Same as this device'], ['light', 'Light', 'Always light'], ['dark', 'Dark', 'Always dark']].map(([k, l, t]) => `<button type="button" data-look="${k}" title="${t}" class="${theme() === k ? 'on' : ''}" aria-pressed="${theme() === k}">${l}</button>`).join('')}</div>`;
  addEventListener('storage', e => { if (e.key === KEY) apply(e.newValue); });

  // the first Tab on a page offers a way past the menu
  const toMain = () => { const m = document.getElementById('main'); if (m) { m.tabIndex = -1; m.focus({ preventScroll: true }); } return m; };

  // mark each box that needs fixing, say why under it, and go to the first. list: [[box, words], ...]. Returns true if there was anything.
  let n = 0;
  const clear = el => { const id = el.dataset.bad; if (!id) return; delete el.dataset.bad; el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); const m = document.getElementById(id); if (m) m.remove(); };
  function bad(form, list, msg) {
    (form || document).querySelectorAll('[data-bad]').forEach(clear);
    list = list.filter(x => x && x[0]); if (!list.length) return false;
    list.forEach(([el, words]) => {
      const m = document.createElement('small'); m.className = 'ferr'; m.id = el.dataset.bad = 'bad' + ++n; m.textContent = words;
      if (el.type !== 'radio' && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute('aria-invalid', 'true');
      el.setAttribute('aria-describedby', m.id);
      const box = el.closest('label'), stacked = box && box.matches('.f,.pf'), row = el.closest('.pw');
      if (stacked) box.append(m); else if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) (row || box || el).after(m); else el.append(m);
    });
    if (msg) { msg.textContent = list[0][1] + (list.length > 1 ? ` (and ${list.length - 1} more, marked above)` : ''); msg.className = 'small err-t'; }
    const el = list[0][0], go = el.matches('input,select,textarea,canvas') ? el : el.querySelector('input:not([disabled]),button') || el;
    go.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }); return true;
  }
  // fixing it takes the mark away
  ['input', 'change'].forEach(t => document.addEventListener(t, e => { const el = e.target.closest && e.target.closest('[data-bad]'); if (el) clear(el); }, true));

  // every other form: the browser finds the problem, we show it the same way
  let found = null;
  const words = el => { const v = el.validity; return v.valueMissing ? (el.type === 'checkbox' ? 'Please tick this box.' : el.tagName === 'SELECT' || el.type === 'radio' ? 'Please choose one.' : 'Please fill this in.') : v.typeMismatch && el.type === 'email' ? 'That email doesn\'t look right.' : el.validationMessage; };
  document.addEventListener('invalid', e => {
    const el = e.target; if (!el.form || !el.getClientRects().length) return;
    e.preventDefault();
    if (!found) { found = []; setTimeout(() => { const l = found; found = null; if (document.contains(l[0].form)) bad(l[0].form, l.map(x => [x, words(x)])); }); }
    if (!found.some(x => x.type === 'radio' && x.name === el.name)) found.push(el);
  }, true);

  // a password box with a Show button beside it
  const password = (name, label) => `<div class="f"><label for="pw-${name}">${label}</label><div class="pw"><input id="pw-${name}" name="${name}" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false"><button type="button" data-pw aria-controls="pw-${name}" aria-pressed="false" aria-label="Show password">Show</button></div></div>`;
  const hidePw = f => f.querySelectorAll('[data-pw][aria-pressed=true]').forEach(b => b.click());

  document.addEventListener('click', e => {
    if (!e.target.closest) return;
    const l = e.target.closest('[data-look]'); if (l) return setTheme(l.dataset.look);
    if (e.target.closest('.skip')) { e.preventDefault(); const m = toMain(); if (m) m.scrollIntoView(); return; }
    const b = e.target.closest('[data-pw]'); if (!b) return;
    const i = b.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
  });
  // a colour level ("belt"): its colour beside its name. Levels without a colour are just the name.
  const LV = { pink: '#ff5fa8', purple: '#8a4fd0', rainbow: 'linear-gradient(90deg,#f0433a,#ff9f1c,#ffd93b,#37b24d,#2f80ed,#8a4fd0)', yellow: '#ffd21f', green: '#2fa84f', blue: '#2f80ed', orange: '#ff8a1f', navy: '#1d2f6f', red: '#e0322b' };
  const levelName = g => String(g || '').replace(/\s*\(stage \d+\)\s*$/i, '').replace(/\s+/g, ' ').trim();
  const levelDot = g => { const c = levelName(g).toLowerCase().split(' ').filter(w => LV[w]).map(w => LV[w]); return c.length ? `<i class="lv-dot" style="background:${c.length > 1 ? `linear-gradient(90deg,${c[0]} 50%,${c[1]} 50%)` : c[0]}"></i>` : ''; };
  const level = (g, p) => { const n = levelName(g), c = n.toLowerCase().split(' ').filter(w => LV[w]).map(w => LV[w]), h = x => String(x).replace(/[&<>"']/g, m => `&#${m.charCodeAt(0)};`); return `<span class="chip lv">${c.length ? `<i style="background:${c.length > 1 ? `linear-gradient(90deg,${c[0]} 50%,${c[1]} 50%)` : c[0]}"></i>` : ''}${p ? h(p) + ': ' : ''}${h(n)}</span>`; };
  // skills written as "Pirouette: At barre" sit together under "Pirouette"
  const skillGroups = list => { const out = []; list.forEach(k => { const m = /^([^:]{2,40}):\s+(\S.*)$/.exec(k.name), t = m ? m[1].trim() : '', g = out.find(x => x.t === t); (g || (out.push({ t, list: [] }), out[out.length - 1])).list.push(Object.assign({}, k, { short: m ? m[2] : k.name })); }); return out; };
  /** The kind of video a file is, for grading videos: the three the hub keeps. Phones don't always say, so the name helps. */
  const video = f => { const n = f ? f.type + ' ' + f.name.toLowerCase() : ''; return /quicktime|\.mov$/.test(n) ? { ext: 'mov', type: 'video/quicktime' } : /webm/.test(n) ? { ext: 'webm', type: 'video/webm' } : /mp4|m4v/.test(n) ? { ext: 'mp4', type: 'video/mp4' } : null; };
  return { video, skillGroups, level, levelDot, levelName, look, setTheme, toMain, bad, clear, password, hidePw, still: () => matchMedia('(prefers-reduced-motion:reduce)').matches };
})();
