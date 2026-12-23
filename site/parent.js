// Shared bits for the parent pages (book, me, enrol, spot). Parents never sign in: links carry a token.
window.P = (function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const qs = new URLSearchParams(location.search);
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const time = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (m ? ':' + String(m).padStart(2, '0') : '') + ap; };
  const date = (d, o) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-AU', o || { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const longDate = d => date(d, { weekday: 'long', day: 'numeric', month: 'long' });
  const STAR = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 17l-5.8 3.3 1.4-6.4L2.7 9.5l6.5-.7z"/></svg>';
  const logo = '<img class="logo" src="../img/logo.png" width="188" height="80" alt="Ascendance Academy">';
  const root = () => document.getElementById('root');
  const contact = st => { st = st || {}; return [st.phone ? `call <a href="tel:${esc(st.phone.replace(/\s/g, ''))}">${esc(st.phone)}</a>` : '', st.email ? `email <a href="mailto:${esc(st.email)}">${esc(st.email)}</a>` : ''].filter(Boolean).join(' or ') || 'contact the studio'; };
  const demoQ = DB.demo ? '&demo=1' : '', privacyUrl = '../privacy/' + (DB.demo ? '?demo=1' : '');
  const privacy = t => `<a href="${privacyUrl}" target="_blank" rel="noopener">${t || 'privacy page'}</a>`;
  const show = html => { root().innerHTML = logo + html + `<p class="foot">${privacy('How we look after your family\'s details')}</p>`; window.scrollTo(0, 0); };
  // a parent or guardian says yes before we keep a child's details. The date is the version of the privacy page they saw.
  const CONSENT_V = '2026-12-23';
  const consent = () => `<label class="check consent"><input type="checkbox" name="consent" required><span>I'm the parent or guardian. I'm happy for Ascendance to keep these details to run classes and keep my child safe, as the ${privacy()} explains.</span></label>`;
  const agree = f => f.consent.checked ? null : [f.consent, 'Please tick the box to say you\'re the parent or guardian.'];
  const noEmail = x => x.value.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.value.trim()) ? [x, 'That email doesn\'t look right.'] : null;
  const noMobile = x => x.value.replace(/\D/g, '').length < 9 ? [x, x.value.trim() ? 'That mobile looks too short.' : 'Please add your mobile.'] : null;
  const blank = (x, words) => x.value.trim() ? null : [x, words];
  // which ad or link brought them here: the utm_ words in the address, kept for this tab only and sent with a booking. No cookies.
  const utm = () => { const u = {}; ['source', 'medium', 'campaign', 'content'].forEach(k => { const v = (qs.get('utm_' + k) || '').trim().slice(0, 60); if (v) u[k] = v; }); if (Object.keys(u).length) store('utm', u); return store('utm') || undefined; };
  const yesNo = (name, on, attr) => `<span class="yn">${[['true', 'Yes'], ['false', 'No']].map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${attr || ''} ${String(on) === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</span>`;
  const broken = () => show('<div class="card"><h1>This link is not working</h1><p>Please check you opened the full link from our message, or call us on 0432 997 949 and we will send a new one.</p></div>');
  const done = (title, text) => show(`<div class="card done">${STAR}<h1>${title}</h1><p>${text}</p></div>`);
  const year = y => y === 'Pre' ? 'Preschool' : y === 'K' ? 'Kindergarten' : y ? 'Year ' + y : '';
  const YEARS = ['Pre', 'K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
  // same age rule as the hub: which age groups a school year can join
  function groupsFor(y) {
    if (!y) return null;
    if (y === 'Pre') return ['tiny'];
    if (['K', '1', '2'].includes(y)) return ['shooting', 'open'];
    const n = Number(y);
    if (n <= 5) return ['shining', 'y3to12', 'open'];
    if (n <= 8) return ['future', 'futureall', 'y3to12', 'open'];
    return ['all', 'futureall', 'y3to12', 'open'];
  }
  // busy buttons: disable while saving, show the error under the form
  async function busy(btn, msgEl, fn) {
    btn.disabled = true; if (msgEl) { msgEl.textContent = 'Saving…'; msgEl.className = 'small'; }
    try { await fn(); if (msgEl && msgEl.textContent === 'Saving…') msgEl.textContent = ''; }
    catch (e) { if (msgEl) { msgEl.textContent = e.message || 'Something went wrong. Please try again.'; msgEl.className = 'small err-t'; } }
    finally { if (document.body.contains(btn)) btn.disabled = false; }
  }
  // a half-filled form is kept on this phone until it is sent or the tab is closed (back, a refresh, a tap on another link)
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem(k) || 'null'); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; };
  const boxes = f => [...f.querySelectorAll('input:not([name=website]):not([name=consent]):not([type=hidden]),select,textarea')], tick = x => ['checkbox', 'radio'].includes(x.type);
  const draft = {
    save: (k, f, extra) => store('draft-' + k, { v: boxes(f).map(x => tick(x) ? x.checked : x.value), extra }),
    load: k => store('draft-' + k),
    fill: (k, f) => { const d = store('draft-' + k), b = boxes(f); if (!d || d.v.length !== b.length) return false; b.forEach((x, i) => { if (tick(x)) x.checked = d.v[i]; else x.value = d.v[i]; }); return true; },
    drop: k => store('draft-' + k, null) };
  // the same answers sent again (back, double tap, bad signal) carry the same key, so the server saves them once
  function once(k, payload) { const sum = JSON.stringify(payload); let had = store('once-' + k); if (!had || had.sum !== sum) { had = { sum, key: crypto.randomUUID() }; store('once-' + k, had); } return had.key; }
  return { esc, qs, DAYS, time, date, longDate, STAR, logo, root, contact, show, broken, done, year, YEARS, groupsFor, busy, draft, once, sent: k => store('once-' + k, null), demoQ, privacy, consent, agree, noEmail, noMobile, blank, utm, yesNo, CONSENT_V, token: qs.get('t') || '' };
})();
