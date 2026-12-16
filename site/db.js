// Data layer: the same small API over Supabase (live) or this browser's storage (demo, ?demo=1).
(function () {
  const cfg = window.HUB_CONFIG || {};
  const demo = new URLSearchParams(location.search).has('demo') || !cfg.supabaseUrl;

  function applyOpts(rows, o = {}) {
    let r = rows.slice();
    for (const [k, v] of Object.entries(o.eq || {})) r = r.filter(x => x[k] === v);
    for (const [k, v] of Object.entries(o.gte || {})) r = r.filter(x => x[k] != null && x[k] >= v);
    for (const [k, v] of Object.entries(o.lte || {})) r = r.filter(x => x[k] != null && x[k] <= v);
    for (const [k, v] of Object.entries(o.in || {})) r = r.filter(x => v.includes(x[k]));
    if (o.order) { const [c, dir] = o.order.split('.'); r.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
    if (o.limit) r = r.slice(0, o.limit);
    return r;
  }

  // ---------------- live (Supabase) ----------------
  function live() {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
    const q = (t, o = {}) => {
      let x = sb.from(t).select('*');
      for (const [k, v] of Object.entries(o.eq || {})) x = x.eq(k, v);
      for (const [k, v] of Object.entries(o.gte || {})) x = x.gte(k, v);
      for (const [k, v] of Object.entries(o.lte || {})) x = x.lte(k, v);
      for (const [k, v] of Object.entries(o.in || {})) x = x.in(k, v);
      if (o.order) { const [c, dir] = o.order.split('.'); x = x.order(c, { ascending: dir !== 'desc' }); }
      if (o.limit) x = x.limit(o.limit);
      return x;
    };
    const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    const match = (x, m) => { if (typeof m === 'string') return x.eq('id', m); for (const [k, v] of Object.entries(m)) x = x.eq(k, v); return x; };
    return {
      demo: false,
      async all(t, o) {
        // page past the 1000-row API cap
        if (o && o.limit) return ok(await q(t, o));
        let out = [], from = 0;
        for (;;) { const d = ok(await q(t, o).range(from, from + 999)); out = out.concat(d); if (d.length < 1000) return out; from += 1000; }
      },
      async insert(t, row) { const d = ok(await sb.from(t).insert(row).select()); return Array.isArray(row) ? d : d[0]; },
      async update(t, m, patch) { return ok(await match(sb.from(t).update(patch), m).select()); },
      async upsert(t, row, onConflict) { return ok(await sb.from(t).upsert(row, { onConflict }).select()); },
      async del(t, m) { return ok(await match(sb.from(t).delete(), m)); },
      async rpc(n, a) { return ok(await sb.rpc(n, a)); },
      async fn(name, body) {
        const { data, error } = await sb.functions.invoke(name, { body });
        if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || j.message || msg; } catch (_) {} throw new Error(msg); }
        return data;
      },
      auth: {
        async session() { return (await sb.auth.getSession()).data.session; },
        async password(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error(error.message); },
        async link(email) { const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } }); if (error) throw new Error(error.message); },
        async out() { await sb.auth.signOut(); },
        on(fn) { sb.auth.onAuthStateChange((ev) => fn(ev)); }
      }
    };
  }

  // ---------------- demo (this browser only) ----------------
  function local() {
    const KEY = 'ascendance-hub-demo-v1';
    let D = null;
    const save = () => localStorage.setItem(KEY, JSON.stringify(D));
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2) + Date.now());
    const now = () => new Date().toISOString();
    const pad = n => String(n).padStart(4, '0');
    const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const keys = { student_skills: ['student_id', 'skill_id'], settings: ['key'], automations: ['key'], age_groups: ['id'] };
    async function ready() {
      if (D) return;
      const s = localStorage.getItem(KEY);
      if (s) { D = JSON.parse(s); return; }
      const base = document.querySelector('script[src$="db.js"]').src.replace(/db\.js.*$/, '');
      D = await (await fetch(base + 'demo/seed.json')).json();
      // move the sample dates to this week, keeping weekdays lined up
      const days = Math.round((Date.parse(today()) - Date.parse(D.base)) / 864e5 / 7) * 7;
      if (days) {
        const shift = v => v.replace(/^(\d{4}-\d{2}-\d{2})/, d => { const x = new Date(Date.parse(d) + days * 864e5); return x.toISOString().slice(0, 10); });
        const walk = o => { for (const k in o) { const v = o[k]; if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) o[k] = shift(v); else if (v && typeof v === 'object') walk(v); } };
        walk(D);
      }
      save();
    }
    // sample conversations for the Inbox demo (made once from the sample families)
    function demoInbox() {
      if (D.msg_threads) return;
      const ago = m => new Date(Date.now() - m * 6e4).toISOString();
      const said = [
        [['in', 'Hi, is there class on Saturday with the long weekend?', 50], ['out', 'Hi! Yes, Saturday classes are on as normal. See you then.', 40], ['in', 'Great thanks!', 35]],
        [['in', 'Hi, Mia is sick today so she will miss Dance Tuesday', 130]],
        [['out', 'Hi, just a reminder that the 7-day class pass ends on Sunday. Reply if you have any questions.', 2900, 1], ['in', 'Can we book her into the Thursday acro class too?', 300]],
        [['in', 'Thanks for a great class last night, she loved it', 4000], ['out', 'So glad to hear it! See you next week.', 3900]],
        [['in', 'Do you have holiday workshops in January?', 20, 0, 'email', 'Holiday workshops']],
        [['in', 'What do I need to bring for the first circus class?', 900], ['out', 'Comfy clothes they can move in, a water bottle and bare feet is fine. See you there!', 880]]
      ];
      D.msg_threads = []; D.msg_messages = []; D.msg_notes = [];
      D.families.slice(0, said.length).forEach((f, i) => {
        const id = 'demo-conv-' + i, msgs = said[i];
        msgs.forEach(([dir, body, m, auto, ch, subj], k) => D.msg_messages.push({ id: id + '-' + k, conv_id: id, dir, channel: ch || 'sms', subject: subj || null, body, at: ago(m), auto: !!auto, by_name: dir === 'out' && !auto ? 'Staff' : '', status: 'delivered' }));
        const lastM = msgs[msgs.length - 1];
        D.msg_threads.push({ id, contact_id: 'demo', name: f.parent_first + ' ' + f.parent_last, phone: f.mobile || '', mobile9: String(f.mobile || '').replace(/\D/g, '').slice(-9), email: (f.email || '').toLowerCase() || null,
          n: msgs.length, last_at: ago(lastM[2]), last_in: lastM[0] === 'in', last_body: (lastM[5] ? lastM[5] + ': ' : '') + lastM[1], last_auto: !!lastM[3], last_channel: lastM[4] || 'sms',
          channels: lastM[4] || 'sms', unread: lastM[0] === 'in' ? 1 : 0, status: 'open', handler: null, seen_at: null });
      });
      save();
    }
    // sample concert, exam and incidents for the demo (made once)
    function demoExtra() {
      if (D.events) return;
      const day = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
      D.events = []; D.event_groups = []; D.event_entries = []; D.incidents = D.incidents || [];
      const ev = { id: uid(), name: 'End of Year Concert', kind: 'concert', date: day(12), venue: 'Sutherland Entertainment Centre', notes: 'Dress rehearsal the day before, 4pm.', status: 'upcoming', created_at: now() };
      const ex = { id: uid(), name: 'Acro exams', kind: 'exam', date: day(30), venue: 'In the studio', notes: '', status: 'upcoming', created_at: now() };
      D.events.push(ev, ex);
      const sizes = ['Child XS', 'Child S', 'Child M', 'Child L', 'Adult XS'], st = ['to_order', 'to_order', 'ordered', 'arrived', 'handed_out'];
      const picks = D.classes.filter(c => c.active).filter((c, i) => i % 9 === 0).slice(0, 4);
      picks.forEach((c, gi) => {
        const g = { id: uid(), event_id: ev.id, name: c.name + ' routine', class_id: c.id, costume: ['Purple sequin leotard', 'Black jazz pants and gold top', 'Pink tutu and crown', 'Circus stripes'][gi], fee: [65, 45, 80, 55][gi], sort: gi, created_at: now() };
        D.event_groups.push(g);
        D.enrolments.filter(e => e.class_id === c.id && !e.end_date).slice(0, 6).forEach((e, k) => D.event_entries.push({ id: uid(), event_id: ev.id, group_id: g.id, student_id: e.student_id, size: k % 3 === 2 ? null : sizes[(k + gi) % 5], costume_status: st[(k + gi) % 5], paid: (k + gi) % 3 !== 0, result: null, notes: null, created_at: now() }));
      });
      const g2 = { id: uid(), event_id: ex.id, name: 'Acro Level 1', class_id: null, discipline: 'acro', level: (D.skills.find(k => k.discipline === 'acro') || {}).level || 'Level 1', costume: null, fee: 40, sort: 0, created_at: now() };
      D.event_groups.push(g2);
      D.students.filter(x => x.status === 'active').slice(3, 6).forEach(x => D.event_entries.push({ id: uid(), event_id: ex.id, group_id: g2.id, student_id: x.id, size: null, costume_status: 'none', paid: false, result: null, notes: null, created_at: now() }));
      const kid = D.students[4], kid2 = D.students[9];
      D.incidents.push({ id: uid(), occurred_at: new Date(Date.now() - 2 * 864e5).toISOString(), student_id: kid.id, family_id: kid.family_id, class_id: picks[0] && picks[0].id, kind: 'injury', severity: 'minor', what: 'Rolled her ankle landing a cartwheel on the mat.', action: 'Ice pack for 10 minutes, sat out the rest of class. Walking fine at pick-up.', parent_told: true, parent_told_how: 'Told mum at pick-up', witnesses: 'Mia Coach', follow_up: '', status: 'closed', closed_note: 'Back in class, no issues.', by: D.staff[0].id, created_at: now() },
        { id: uid(), occurred_at: new Date(Date.now() - 3 * 36e5).toISOString(), student_id: kid2.id, family_id: kid2.family_id, class_id: picks[1] && picks[1].id, kind: 'illness', severity: 'moderate', what: 'Felt dizzy and sick halfway through class.', action: 'Sat with a teacher, water, called parent to collect early.', parent_told: true, parent_told_how: 'Phoned dad', witnesses: '', follow_up: 'Check in tomorrow how she is.', status: 'open', closed_note: null, by: D.staff[0].id, created_at: now() });
      save();
    }
    const unreadT = t => t.seen_at === '1970-01-01T00:00:00Z' || (t.last_in && (t.seen_at ? t.seen_at < t.last_at : t.unread > 0));
    const DEF = { events: { status: 'upcoming', kind: 'concert' }, event_groups: { fee: 0, sort: 0 }, event_entries: { costume_status: 'to_order', paid: false }, incidents: { status: 'open', severity: 'minor', kind: 'injury', parent_told: false }, families: { status: 'lead' }, students: { status: 'trial', media_ok: true }, memberships: { status: 'active' }, trials: { status: 'booked' },
      holds: { status: 'sent', cert_needed: false }, cancellations: { status: 'sent' }, changes: { status: 'sent' }, makeups: { status: 'owed' }, tasks: { done: false },
      staff: { active: true, role: 'teacher' }, mail_jobs: { status: 'draft', design: {}, audience: {}, links: [], total: 0, html: '' }, classes: { active: true, capacity: 12 }, plans: { active: true, sort: 0 }, automations: { mode: 'record' } };
    function defaults(t, r) {
      r = Object.assign({}, DEF[t] || {}, r);
      if (!keys[t] && !r.id) r.id = uid();
      if (!r.created_at && t !== 'settings') r.created_at = now();
      D.seq = D.seq || { hold: 0, cancel: 0, change: 0 };
      if (t === 'holds' && !r.ref) r.ref = 'HLD-' + pad(++D.seq.hold);
      if (t === 'cancellations' && !r.ref) r.ref = 'CX-' + pad(++D.seq.cancel);
      if (t === 'changes' && !r.ref) r.ref = 'MC-' + pad(++D.seq.change);
      if (t === 'sign_requests') { r.token = r.token || (uid() + uid()).replace(/-/g, '').slice(0, 36); r.status = r.status || 'open'; }
      if (t === 'outbox' && r.related && D.outbox.some(o => o.related === r.related)) throw new Error('duplicate key value violates unique constraint "outbox_related_once"');
      if (t === 'attendance' && D.attendance.some(a => a.student_id === r.student_id && a.class_id === r.class_id && a.date === r.date)) throw new Error('duplicate key value (attendance)');
      if (t === 'enrolments' && !r.start_date) r.start_date = today();
      return r;
    }
    const matches = (x, m) => typeof m === 'string' ? x.id === m : Object.entries(m).every(([k, v]) => x[k] === v);
    return {
      demo: true,
      async all(t, o) { await ready(); demoExtra(); return applyOpts(D[t] || [], o); },
      async insert(t, row) { await ready(); D[t] = D[t] || []; const rows = (Array.isArray(row) ? row : [row]).map(r => defaults(t, r)); D[t].push(...rows); save(); return Array.isArray(row) ? rows : rows[0]; },
      async update(t, m, patch) { await ready(); const out = []; (D[t] || []).forEach(x => { if (matches(x, m)) { Object.assign(x, patch); out.push(x); } }); save(); return out; },
      async upsert(t, row, onConflict) {
        await ready(); const cols = (onConflict || 'id').split(',');
        const ex = (D[t] || []).find(x => cols.every(c => x[c] === row[c]));
        if (ex) { Object.assign(ex, row); save(); return [ex]; }
        return [await this.insert(t, row)];
      },
      async del(t, m) { await ready(); D[t] = (D[t] || []).filter(x => !matches(x, m)); save(); return []; },
      async rpc(n, a) {
        await ready();
        if (n === 'link_me') return D.staff[0];
        if (n === 'inbox_list' || n === 'inbox_counts') {
          demoInbox(); const me = D.staff[0].id, q = (a.p_q || '').toLowerCase();
          const base = D.msg_threads.filter(t => !a.p_chan || t.channels.includes(a.p_chan));
          const box = { open: t => t.status === 'open', unread: unreadT, reply: t => t.status === 'open' && t.last_in, mine: t => t.status === 'open' && t.handler === me, done: t => t.status === 'done', all: () => true };
          if (n === 'inbox_counts') return Object.fromEntries(Object.entries(box).map(([k, f]) => [k, base.filter(f).length]));
          return base.filter(box[a.p_box] || box.all).filter(t => !q || [t.name, t.phone, t.email].join(' ').toLowerCase().includes(q) || D.msg_messages.some(m => m.conv_id === t.id && m.body.toLowerCase().includes(q)))
            .sort((x, y) => y.last_at.localeCompare(x.last_at)).slice(0, a.p_limit || 50).map(t => Object.assign({}, t, { unread: unreadT(t) }));
        }
        if (n === 'mail_stats') return [];
        if (n === 'sign_get') {
          const r = D.sign_requests.find(x => x.token === a.p_token); if (!r) return null;
          const f = D.families.find(x => x.id === r.family_id);
          const rec = (D.holds.concat(D.cancellations, D.changes)).find(x => x.id === r.record_id) || {};
          return { title: r.title, lines: r.lines, terms: r.terms, status: r.status, signed_name: r.signed_name, signed_at: r.signed_at, ref: rec.ref, parent: f.parent_first + ' ' + f.parent_last, studio: (D.settings.find(s => s.key === 'studio') || {}).value };
        }
        if (n === 'sign_submit') {
          const r = D.sign_requests.find(x => x.token === a.p_token && x.status === 'open');
          if (!r) throw new Error('this link has already been used or is no longer valid');
          Object.assign(r, { status: 'signed', signed_name: a.p_name.trim(), signature: a.p_signature, signed_at: now() });
          const tbl = { hold: 'holds', cancel: 'cancellations', change: 'changes' }[r.kind];
          const rec = D[tbl].find(x => x.id === r.record_id); if (rec && rec.status === 'sent') rec.status = 'signed';
          save(); return { ok: true, signed_at: r.signed_at };
        }
        throw new Error('unknown rpc ' + n);
      },
      async fn(name, body) {
        await ready();
        if (name === 'ghl' && body && body.act === 'reply') { // the demo never sends: it only adds the reply to this browser's sample
          const t = D.msg_threads.find(x => x.id === body.conv); if (!t) return { ok: false, error: 'Conversation not found.' };
          D.msg_messages.push({ id: uid(), conv_id: t.id, dir: 'out', channel: body.channel, subject: body.channel === 'email' ? (body.subject || 'Re: your email') : null, body: body.text, at: now(), auto: false, by_name: D.staff[0].name, status: 'demo' });
          Object.assign(t, { n: t.n + 1, last_at: now(), last_in: false, last_body: body.text, last_auto: false, handler: t.handler || D.staff[0].id }); save(); return { ok: true };
        }
        throw new Error('EFC and GHL are only available in the live hub, not the demo.');
      },
      reset() { localStorage.removeItem(KEY); D = null; },
      auth: { async session() { return { user: { email: 'demo@ascendance.local' } }; }, async password() {}, async link() {}, async out() {}, on() {} }
    };
  }

  window.DB = demo ? local() : live();
})();
