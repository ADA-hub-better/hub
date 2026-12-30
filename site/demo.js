// The demo's data layer: sample families kept in this browser only. Loaded by demoDB() in config.js when a page is opened with ?demo=1.
(function () {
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

  // ---------------- demo (this browser only) ----------------
  function local() {
    const KEY = 'ascendance-hub-demo-v1';
    let D = null;
    const save = () => localStorage.setItem(KEY, JSON.stringify(D));
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2) + Date.now());
    const now = () => new Date().toISOString();
    const pad = n => String(n).padStart(4, '0');
    const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const keys = { text_suppress: ['mobile9'], mail_suppress: ['email'], student_skills: ['student_id', 'skill_id'], settings: ['key'], automations: ['key'], age_groups: ['id'], staff_certs: ['staff_id'] };
    async function ready() {
      if (D) return;
      const s = localStorage.getItem(KEY);
      if (s) { D = JSON.parse(s); return; }
            D = await (await fetch('/demo/seed.json')).json();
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
    // a holiday camp that is on now, with children signing in, and one waiting for an owner to look at
    function demoCamp() {
      const add = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); }, t0 = today(), monday = d => add(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
      const camp = (name, slug, days, themes, more) => { const id = uid(); D.events.push(Object.assign({ id, name, kind: 'camp', date: days[0], end_date: days[days.length - 1], venue: '9A Resolution Drive, Caringbah', status: 'upcoming', slug, preview_token: 'demo', created_at: now(), details: { theme: 'stars', cover: location.origin + '/img/trial/studio.webp', photos: ['studio', 'circus', 'acro', 'hiphop'].map(n => location.origin + '/img/trial/' + n + '.webp'), ages: '5 to 12', times: '9am to 3pm', tagline: 'Dance, acro and circus every day', about: 'A holiday week in the studio. Every day has its own theme, with dance, acro and circus, craft, games and a small show for parents on the last afternoon.', includes: 'Dance, acro and circus every day\nCraft and games\nA show for parents on the last day', bring: 'Lunch, snacks, a water bottle and comfy clothes', price_note: '$80 a day', social: ['Holiday camp is on at Ascendance.'], flyer: { headline: name, line: 'Dance, acro, circus, craft and games' } } }, more));
        return days.map((d, i) => { const g = { id: uid(), event_id: id, name: themes[i], date: d, start_time: '09:00', end_time: '15:00', capacity: 24, fee: 80, sort: i, created_at: now() }; D.event_groups.push(g); return g; }); };
      const start = [5, 6].includes((new Date(t0 + 'T12:00:00').getDay() + 6) % 7) ? t0 : monday(t0), days = [0, 1, 2, 3, 4].map(n => add(start, n)), gs = camp('Summer Holiday Camp', 'test-camp', days, ['Circus day', 'Hip hop day', 'Acro day', 'Musical theatre day', 'Show day'], { pack: 'live' }), kids = D.students.filter(x => x.status === 'active').slice(0, 26);
      gs.forEach((g, i) => kids.filter((s, k) => k < 14 + i * 2 && (k + i) % 5).forEach((s, k) => { const f = D.families.find(x => x.id === s.family_id) || {}, paid = (k + i) % 6 !== 0, on = g.date === t0 && k < 7;
        D.event_entries.push({ id: uid(), event_id: g.event_id, group_id: g.id, student_id: s.id, costume_status: 'none', paid, in_at: on ? t0 + 'T08:5' + k + ':00' : null, created_at: now() });
        D.event_bookings.push({ id: uid(), ref: 'E' + (1000 + D.event_bookings.length), event_id: g.event_id, group_id: g.id, student_id: s.id, status: paid ? 'paid' : 'pay_at_studio', amount: 80, parent_first: f.parent_first, parent_last: f.parent_last, mobile: f.mobile, child_first: s.first, child_last: s.last, created_at: now() }); }));
      const next = monday(add(t0, 28)); camp('Circus Week', 'circus-week', [0, 1, 2].map(n => add(next, n)), ['Aerials', 'Tumbling', 'Clowning and show'], { pack: 'review' });
      [['Roster staff for each day', -3, 1], ['Buy supplies and check first aid', -1, 0], ['Read through medical and allergy notes', 0, 0], ['Print the roll and set up the room', 1, 0]].forEach(([title, n, done], i) => D.event_todos.push({ id: uid(), event_id: gs[0].event_id, title, due: add(t0, n), done_at: done ? now() : null, done_by: done ? D.staff[0].id : null, sort: i }));
    }
    const evLeft = g => g.capacity ? Math.max(0, g.capacity - D.event_entries.filter(x => x.group_id === g.id).length) : null;
    function eventRpc(n, a) { // the public booking page and the day's changes, as the database does them
      if (n === 'event_public') { const e = D.events.find(x => x.slug === a.p_slug); if (!e || !(e.pack === 'live' || a.p_preview && a.p_preview === e.preview_token)) return null;
        return { id: e.id, name: e.name, kind: e.kind, date: e.date, end_date: e.end_date, venue: e.venue, live: e.pack === 'live', per_child: true, pay: false, details: e.details, sessions: D.event_groups.filter(g => g.event_id === e.id && (!g.date || g.date >= today())).sort((x, y) => (x.date || '').localeCompare(y.date || '')).map(g => ({ id: g.id, name: g.name, date: g.date, start: g.start_time, end: g.end_time, fee: g.fee, left: evLeft(g) })) }; }
      if (n === 'event_book') { const p = a.p, e = D.events.find(x => x.slug === p.slug), ref = 'E' + (1000 + D.event_bookings.length); let total = 0; if (!e || e.pack !== 'live') throw new Error('This event is not open for booking.');
        const f = { id: uid(), parent_first: p.parent_first, parent_last: p.parent_last, mobile: p.mobile, email: p.email, status: 'lead', created_at: now() }; D.families.push(f);
        p.kids.forEach(k => { const s = { id: uid(), family_id: f.id, first: k.first, last: k.last || p.parent_last, medical: k.medical || null, media_ok: k.photo_ok === 'yes', status: 'trial', created_at: now() }; D.students.push(s);
          (k.sessions || p.sessions).forEach(id => { const g = D.event_groups.find(x => x.id === id); if (evLeft(g) === 0) throw new Error(g.name + ' is full.'); total += Number(g.fee); D.event_entries.push({ id: uid(), event_id: e.id, group_id: id, student_id: s.id, costume_status: 'none', paid: false, created_at: now() }); D.event_bookings.push({ id: uid(), ref, event_id: e.id, group_id: id, student_id: s.id, status: 'pay_at_studio', amount: g.fee, parent_first: p.parent_first, parent_last: p.parent_last, mobile: p.mobile, child_first: k.first, child_last: s.last, child_age: k.age, created_at: now() }); }); });
        save(); return { ok: true, ref, total, pay: false }; }
      if (n === 'event_booking_status') return 'pending';
      if (n === 'event_send_back') { Object.assign(D.events.find(x => x.id === a.p_event), { pack: 'draft', back_note: a.p_text }); save(); return null; }
      if (n === 'event_take_off') { const en = D.event_entries.find(x => x.id === a.p_entry), b = en ? D.event_bookings.find(x => x.group_id === en.group_id && x.student_id === en.student_id && x.status !== 'cancelled') : D.event_bookings.find(x => x.id === a.p_booking), refund = !!(en && en.paid); if (b) b.status = 'cancelled'; D.event_entries = D.event_entries.filter(x => x !== en); if (refund) D.tasks.push(defaults('tasks', { title: 'Refund or credit to check: ' + ((D.students.find(s => s.id === en.student_id) || {}).first || '') })); save(); return { ok: true, refund }; }
      if (n === 'event_move') { const en = D.event_entries.find(x => x.id === a.p_entry), b = D.event_bookings.find(x => x.group_id === en.group_id && x.student_id === en.student_id && x.status !== 'cancelled'), g = D.event_groups.find(x => x.id === a.p_group); if (evLeft(g) === 0) throw new Error('That day is full.'); if (b) b.group_id = g.id; Object.assign(en, { group_id: g.id, in_at: null, out_at: null, out_to: null }); save(); return { ok: true }; }
    }
    // teachers' requests, and the answers (the real ones are in 0076)
    function demoIdeas() {
      if (D.ideas) return; const ask = (D.staff.find(x => x.role === 'teacher') || D.staff[1] || D.staff[0]).id, d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), c = D.classes.find(x => x.active) || {}, show = D.events.find(e => e.kind === 'concert') || {};
      const add = (n, x) => Object.assign({ id: uid(), status: 'sent', talk: [], asked_by: ask, created_at: new Date(Date.now() - n * 864e5).toISOString(), decided_by: null, decided_at: null, event_id: null, needs: null }, x);
      D.ideas = [add(1, { kind: 'event', title: 'Aerial Silks Workshop', about: 'Two hours on the silks: climbs, a foot lock and a short sequence to finish. I would teach it.', needs: 'One more teacher to spot, and the crash mats out.', data: { type: 'workshop', from: d(45), start: '10:00', end: '12:00', ages: '8 to 12', cap: 12 } }),
        add(2, { kind: 'routine', title: 'City Lights', about: 'Upbeat jazz with kicks and a turn section. About two and a half minutes.', needs: 'Black pants and a silver top.', data: { class: c.id, class_name: c.name, show: show.id, song: 'City Lights', from: d(7) } })];
    }
    const ideaYes = (i, text = '') => { i.talk.push({ by: D.staff[0].id, at: now(), what: 'yes', text }); Object.assign(i, { status: 'yes', decided_by: D.staff[0].id, decided_at: now() }); };
    function ideaRpc(n, a) {
      demoIdeas(); const me = D.staff[0].id, say = (i, what, text) => i.talk.push({ by: me, at: now(), what, text });
      if (n === 'idea_to') { D.settings = D.settings.filter(x => x.key !== 'ideas').concat({ key: 'ideas', value: { to: a.p_staff } }); save(); return null; }
      const i = D.ideas.find(x => x.id === (a.p ? a.p.id : a.p_id));
      if (n === 'idea_send') { const p = a.p, x = { title: p.title, about: p.about, needs: p.needs || null, data: Object.fromEntries(Object.entries(p.data).filter(y => y[1])) };
        if (x.data.to && x.data.from && x.data.to < x.data.from) throw new Error('The last day must be on or after the first day.'); if (x.data.start && x.data.end && x.data.end <= x.data.start) throw new Error('It has to finish after it starts.');
        if (!i) D.ideas.push(Object.assign({ id: p.id, kind: p.kind, status: 'sent', talk: [], asked_by: me, created_at: now(), event_id: null }, x)); else { Object.assign(i, x); if (p.note) { say(i, 'answer', p.note); i.status = 'sent'; } } }
      if (n === 'idea_answer') { say(i, 'answer', a.p_text); i.status = 'sent'; }
      if (n === 'idea_withdraw') i.status = 'withdrawn';
      if (n === 'idea_decide') { if (!['sent', 'question'].includes(i.status)) throw new Error('It has been answered already. Refresh to see it.'); if (a.p_what === 'yes' && i.kind === 'event') throw new Error('Build the event first, then approve it.'); say(i, a.p_what, a.p_text || ''); i.status = a.p_what; if (a.p_what !== 'question') Object.assign(i, { decided_by: me, decided_at: now() }); }
      if (n === 'idea_link') { i.event_id = a.p_event; if (i.kind === 'event' && i.status !== 'yes' && ['none', 'live'].includes((D.events.find(e => e.id === a.p_event) || {}).pack || 'none')) ideaYes(i); }
      save(); return i ? i.id : a.p.id;
    }
    // the yearly calendar's sample dates (made once), and what the public page gets: the same rules as calendar_public() in 0080
    function demoCal() {
      if (D.calendar_items) return; const y = +addD(today(), 31).slice(0, 4), it = (title, kind, a, b, o) => Object.assign({ id: uid(), title, kind, start_date: a, end_date: b || null, start_time: null, end_time: null, place: null, ages: null, blurb: null, notes: null, link: null, photo: null, is_public: false, cancelled: false }, o), P = { is_public: true };
      D.calendar_items = [it('Confidence', 'theme', y + '-01-01', null, P), it('Teamwork', 'theme', y + '-03-01', null, P), it('Performance', 'theme', y + '-06-01', null, P), it('Celebration', 'theme', y + '-12-01', null, P), it('Autumn school holidays', 'school', '2027-04-12', '2027-04-23', P), it('Winter school holidays', 'school', '2027-07-05', '2027-07-16', P), it('Spring school holidays', 'school', '2027-09-27', '2027-10-08', P), it('Good Friday', 'holiday', '2027-03-26', null, P), it('Easter Monday', 'holiday', '2027-03-29', null, P), it('Anzac Day', 'holiday', '2027-04-25', null, P), it("King's Birthday", 'holiday', '2027-06-14', null, P), it('Labour Day', 'holiday', '2027-10-04', null, P),
        it('Parent watch week', 'watch', y + '-03-15', y + '-03-20', { ...P, blurb: 'Come in and watch your child\'s class. All classes, all week.', ages: 'All families' }), it('Pyjama week', 'dress', y + '-06-21', y + '-06-26', { ...P, blurb: 'Dance in your favourite pyjamas.' }), it('Concert costume money due', 'deadline', y + '-08-27', null, { ...P, notes: 'Chase from the Monday after.' }), it('Teacher training day', 'staff', y + '-02-06', null, { start_time: '09:00', end_time: '13:00', notes: 'First aid refresher.' })];
      save();
    }
    function calPublic(rev) {
      const t5 = t => t ? t.slice(0, 5) : undefined, y0 = today().slice(0, 4) + '-01-01', tidy = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== false && v !== ''));
      const items = D.calendar_items.filter(i => i.is_public).map(i => ({ id: 'i-' + i.id, kind: i.kind, title: i.title, from: i.start_date, to: i.end_date || i.start_date, start: t5(i.start_time), end: t5(i.end_time), place: i.place, ages: i.ages, blurb: i.blurb, url: i.link, cancelled: i.cancelled, photo: i.photo }))
        .concat(D.events.filter(e => e.show_public || e.pack === 'live').map(e => { const g = D.event_groups.filter(x => x.event_id === e.id), days = [...new Set(g.map(x => x.date).filter(Boolean))].sort(), ts = [...new Set(g.filter(x => x.start_time).map(x => t5(x.start_time) + '|' + (t5(x.end_time) || '')))], all = days.concat(e.date || [], e.end_date || []).sort(), one = ts.length === 1 ? ts[0].split('|') : [], z = e.details || {}, live = e.pack === 'live' && !!e.slug, on = v => live && v || null;
          return { id: 'e-' + e.id, kind: e.kind, title: e.name, from: all[0], to: all[all.length - 1], days: days.length ? days : null, start: one[0], end: one[1], times: z.times, place: e.venue, ages: z.ages, blurb: on(z.about) || z.tagline, photo: /^https:/.test(z.cover || '') ? z.cover : null, price: on(z.price_note), includes: on(z.includes), bring: on(z.bring), url: live ? '/e/?s=' + e.slug : null, book: live }; }),
        (((D.settings.find(x => x.key === 'closures') || {}).value) || []).filter(c => c.public === true).map(c => ({ id: `c-${c.from}-${c.to}`, kind: 'closed', title: c.name, from: c.from, to: c.to })))
        .filter(i => i.from && i.to >= y0).map(tidy).sort((a, b) => a.from.localeCompare(b.from)), r = JSON.stringify(items) + today();
      return r === rev ? { rev: r } : { rev: r, today: today(), studio: (D.settings.find(s => s.key === 'studio') || {}).value, items };
    }
    addEventListener('storage', e => { if (e.key === KEY) D = null; }); // changed in another tab: the public calendar beside the hub follows it
    // sample concert, exam and incidents for the demo (made once)
    function demoExtra() {
      if (D.events) return;
      const day = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
      D.events = []; D.event_groups = []; D.event_entries = []; D.event_bookings = []; D.event_todos = []; D.incidents = D.incidents || [];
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
      demoCamp();
      const kid = D.students[4], kid2 = D.students[9];
      D.incidents.push({ id: uid(), occurred_at: new Date(Date.now() - 2 * 864e5).toISOString(), student_id: kid.id, family_id: kid.family_id, class_id: picks[0] && picks[0].id, kind: 'injury', severity: 'minor', what: 'Rolled her ankle landing a cartwheel on the mat.', action: 'Ice pack for 10 minutes, sat out the rest of class. Walking fine at pick-up.', parent_told: true, parent_told_how: 'Told mum at pick-up', witnesses: 'Mia Coach', follow_up: '', status: 'closed', closed_note: 'Back in class, no issues.', by: D.staff[0].id, created_at: now() },
        { id: uid(), occurred_at: new Date(Date.now() - 3 * 36e5).toISOString(), student_id: kid2.id, family_id: kid2.family_id, class_id: picks[1] && picks[1].id, kind: 'illness', severity: 'moderate', what: 'Felt dizzy and sick halfway through class.', action: 'Sat with a teacher, water, called parent to collect early.', parent_told: true, parent_told_how: 'Phoned dad', witnesses: '', follow_up: 'Check in tomorrow how she is.', status: 'open', closed_note: null, by: D.staff[0].id, created_at: now() });
      save();
    }
    // parent links: tokens on every family, and the new tables (made once)
    const tok = () => (uid() + uid()).replace(/-/g, ''), passTok = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
    const code = () => Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '7');
    function demoEfc() { // a few EFC members who aren't in the hub yet, so "Add from EFC" can be tried
      if (D.level_pages && D.efc_members && D.efc_members.length) return;
      const d = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
      D.efc_members = [
        { id: 'efc-1', reference: 'E1001', student: 'Ruby Castellano', age: 8, parent: 'Maria Castellano', mobile: '0411 222 301', mobile9: '411222301', email: 'maria.c@example.com', groups: 'Junior Acro', last_attended: d(3), month_classes: 3, next_invoice: d(-4), next_amount: 38, overdue: 0 },
        { id: 'efc-2', reference: 'E1002', student: 'Leo Castellano', age: 6, parent: 'Maria Castellano', mobile: '0411 222 301', mobile9: '411222301', email: 'maria.c@example.com', groups: 'Mini Movers', last_attended: d(3), month_classes: 2, next_invoice: d(-4), next_amount: 32, overdue: 0 },
        { id: 'efc-3', reference: 'E1003', student: 'Aria Nguyen', age: 11, parent: 'Thi Nguyen', mobile: '0422 555 919', mobile9: '422555919', email: 'thi.n@example.com', groups: 'Circus Tweens', last_attended: d(75), month_classes: 0, next_invoice: null, next_amount: null, overdue: 0 },
      ];
      // colour levels for the sample students, with two pages filled in
      const LV = { Acrobatics: ['Pink (Stage 1)', 'Purple (Stage 1)', 'Rainbow (Stage 1)', 'Yellow (Stage 2)', 'Green (Stage 2)', 'Blue (Stage 2)', 'Orange (Stage 3)', 'Navy (Stage 3)', 'Red (Stage 3)'], Circus: ['Pink (Stage 1)', 'Purple (Stage 1)', 'Rainbow (Stage 1)', 'Yellow (Stage 2)', 'Green Blue (Stage 2)', 'Blue (Stage 2)', 'Orange (Stage 3)', 'Red (Stage 3)'], Ballet: ['Leap N Learn', 'Beginner 1', 'Beginner 2', 'Intermediate 1', 'Intermediate 2', 'Advanced 1'] };
      D.level_pages = Object.entries(LV).flatMap(([p, l]) => l.map((g, i) => ({ id: uid(), programme: p, level: g, sort: (i + 1) * 10, notes: null, video: null, published: false }))); D.level_moves = []; D.joins = D.joins || []; D.join_forms = D.join_forms || [];
      const pg = D.level_pages.find(x => x.programme === 'Acrobatics' && x.level.startsWith('Purple')); Object.assign(pg, { published: true, notes: 'Sample page: strong arms and neat landings.', video: 'https://www.youtube.com/watch?v=sample' });
      ['Cartwheel both sides', 'Bridge from standing', 'Handstand hold, 3 seconds'].forEach((n, i) => D.skills.push({ id: uid(), page_id: pg.id, discipline: 'acro', level: 'Purple', name: n, video: null, sort: 1000 + i }));
      const pb = D.level_pages.filter(x => x.programme === 'Ballet' && x.level.startsWith('Beginner'));
      pb.forEach(b => ['Pirouette: Balance at the barre', 'Pirouette: From fourth', 'Jumps: Small jumps in first', 'Jumps: Changing feet', 'Barre: Slow leg lifts to the front'].forEach((n, i) => D.skills.push({ id: uid(), page_id: b.id, discipline: 'dance', level: 'Ballet ' + b.level, name: n, video: null, sort: 1010 + i })));
      D.students.filter(s => s.status !== 'past').forEach((s, i) => { const f = D.families.find(x => x.id === s.family_id), pr = Object.keys(LV)[i % 3], pick = p => ({ p, g: i % 3 ? LV[p][i % LV[p].length] : LV[p][i % 5] });
        D.efc_members.push({ id: 'efc-s' + i, student: s.first + ' ' + s.last, parent: f.parent_first + ' ' + f.parent_last, mobile: f.mobile, mobile9: (f.mobile || '').replace(/\D/g, '').slice(-9), groups: pr, last_attended: d(4), month_classes: 3, next_invoice: d(-5), next_amount: 35, overdue: 0, levels: i % 4 ? [pick(pr)] : [pick('Acrobatics'), pick('Ballet')] }); });
      if (!D.settings) D.settings = []; if (!D.settings.some(x => x.key === 'join_terms')) D.settings.push({ key: 'join_terms', value: { live: { v: '2026-12-29', at: now(), list: [{ title: 'Payments', body: 'Sample wording: your membership is paid each week in advance.' }, { title: 'Cancelling', body: 'Sample wording: tell us in writing 30 days before you want to stop.' }] } } });
      D.settings = D.settings || []; if (!D.settings.some(x => x.key === 'efc')) D.settings.push({ key: 'efc', value: { location: 'Demo studio', members: 3, last_pull: new Date().toISOString() } });
      save();
    }
    function demoLearn() { // a small sample curriculum
      if (D.learn_sections) return;
      const sec = (title, parent_id = null, sort = 0, published = true) => { const x = { id: uid(), parent_id, title, about: null, sort, published }; D.learn_sections.push(x); return x.id; }, add = (section_id, rows) => rows.forEach(([title, body, video], sort) => D.learn_lessons.push({ id: uid(), section_id, title, body: body || null, video: video || null, pic: null, sort, published: true }));
      D.learn_sections = []; D.learn_lessons = [];
      add(sec('Documents'), [['Getting started', '# Welcome\n\nA sample page.\n\n- Arrive **10 minutes early**\n- Check the roll for medical notes\n  - Ask the front desk if unsure\n\n[Studio website](https://example.com)']]);
      const ac = sec('Acrobatics', null, 1); add(sec('Lesson plans', ac), [['Lesson plan 1', '## Skills\n\n| **Strength** | < | **Flexibility** |\n| Bridge | Sit-ups | Splits |\n\n1. Warm up\n2. Skills\n3. Cool down']]); add(sec('Pink skills', ac, 1), [['Cartwheel', '', 'https://www.youtube.com/watch?v=sample'], ['Bridge']]);
      const jz = sec('Jazz Curriculum', null, 1); add(sec('Lesson Plans', jz), [1, 2].map(n => ['Written Lesson Plan ' + n, `Lesson ${n}\n\n| **Activity** | **Front Kick** | **Split Leap** | **Tuck Jump** |\n| **Beginner 1** | Kick at the barre | Split on the floor | Tuck on the spot |\n| Beginner 2 | Kick in the centre | Leap from a step | Tuck with a run up |\n| Intermediate1 | Kick travelling | Leap across the floor |  |`]));
      add(sec('Skills', jz, 1), [['Front Kicks', '', 'https://www.youtube.com/watch?v=sample'], ['Split Leap', '', 'https://www.youtube.com/watch?v=sample'], ['Tuck Jump']]);
      add(sec('Next term', null, 2, false), [['Routine idea', 'Still being planned.']]); save();
    }
    function demoGrade() { // a starting list for the sample exam
      if (D.grading_todos) return; const ex = D.events.find(x => x.kind === 'exam');
      D.grading_videos = D.grading_videos || []; D.grading_todos = ex ? ['Book the studio', 'Print the certificates', 'Tell families the times'].map((title, sort) => ({ id: uid(), event_id: ex.id, title, sort, done_at: null, done_by: null, created_at: now() })) : []; save();
    }
    const vids = {}; // sample videos stay in this tab only
    function demoParents() {
      const about = 'trial_booked_email trial_day_before trial_two_hours trial_welcome pass_welcome pass_pick hold_sign hold_remind hold_signed hold_start hold_mid hold_back cancel_sign cancel_signed cancel_earlystop cancel_sendoff change_sign makeup_owed spot_offer portal_invite level_complete'.split(' ');
      (D.automations || []).forEach(x => { if (x.marketing == null) x.marketing = x.audience !== 'staff' && !about.includes(x.key); });
      if (D.pass_requests) return;
      D.families.forEach(f => { f.portal_token = f.portal_token || tok(); f.referral_code = f.referral_code || code(); });
      D.waitlist = []; D.referrals = []; D.pass_requests = [];
      D.checklist_ticks = [];
      const pid = () => uid(), pr = [['Ascendance leotard', 'Uniform', 'Child 6', 55, 4], ['Ascendance leotard', 'Uniform', 'Child 8', 55, 1], ['Ascendance leotard', 'Uniform', 'Child 10', 55, 6], ['Bike shorts', 'Uniform', 'Child S', 30, 8], ['Hoodie', 'Merch', 'Child 10', 65, 2], ['Drink bottle', 'Merch', null, 15, 12], ['Tan ballet shoes', 'Shoes', 'Size 12', 35, 0]];
      D.products = pr.map(([name, category, size, price, stock]) => ({ id: pid(), name, category, size, price, stock, low_at: 2, active: true, created_at: now() }));
      D.stock_moves = [{ id: uid(), product_id: D.products[0].id, change: -1, reason: 'sale', family_id: D.families[0].id, note: 'Paid by card', by: D.staff[0].id, at: new Date(Date.now() - 864e5).toISOString() }];
      const mon = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })(), dd = n => { const x = new Date(mon); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
      D.shifts = []; D.time_entries = [];
      D.staff.forEach((p, i) => [0, 1, 2, 3, 4, 5].forEach(n => { if ((n + i) % 3 !== 2) D.shifts.push({ id: uid(), staff_id: p.id, date: dd(n), start_time: n === 5 ? '08:00:00' : '15:30:00', end_time: n === 5 ? '13:00:00' : '19:30:00', note: i === 0 || i === 3 ? 'Front desk' : null, class_ids: [], status: 'published', created_at: now() }); }));
      D.shifts.filter(x => !x.note).forEach(x => { const day = (new Date(x.date + 'T12:00:00').getDay() + 6) % 7, taken = D.shifts.filter(y => y.date === x.date).flatMap(y => y.class_ids); let at = x.start_time; D.classes.filter(c => c.active && c.day === day && !taken.includes(c.id)).sort((p, q) => p.start_time.localeCompare(q.start_time)).forEach(c => { if (c.start_time >= at && c.end_time <= x.end_time) { x.class_ids.push(c.id); at = c.end_time; } }); });
      { const on = n => { const x = new Date(); x.setDate(x.getDate() + n); return { date: x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') }; }, kids = D.students.filter(s => s.status === 'active'), who = D.staff.find(s => s.role === 'teacher') || D.staff[0];
        D.private_types = [[30, 40], [45, 55], [60, 70]].map(([mins, price], i) => ({ id: uid(), name: mins === 60 ? '1 hour' : mins + ' minutes', mins, price, active: true, sort: i + 1 }));
        D.private_times = [3, 5, 10, 12, 17].map(n => ({ id: uid(), staff_id: who.id, ...on(n), start_time: '12:00:00', end_time: '14:00:00' }));
        D.private_bookings = [[3, 'booked', false], [-4, 'done', false], [-11, 'done', true]].map(([n, status, paid], i) => ({ id: uid(), staff_id: who.id, student_id: kids[i].id, type_name: '45 minutes', ...on(n), start_time: '12:00:00', end_time: '12:45:00', price: 55, status, paid, notes: i ? null : 'Back walkover', booked_by: D.staff[0].id, created_at: now() })); }
      D.parties = [{ id: uid(), family_id: null, contact_name: 'Sophie Lee', mobile: '0412 555 666', email: null, child_name: 'Mila', child_age: 7, date: dd(12), start_time: '13:00:00', package: 'Acro party', guests: 14, room: 'Studio 1', total: 450, deposit: 100, deposit_paid: false, paid: false, status: 'booked', notes: 'Unicorn theme, one nut allergy', created_at: now() },
        { id: uid(), family_id: null, contact_name: 'Ben Ortiz', mobile: '0413 777 888', email: null, child_name: 'Theo', child_age: 9, date: null, start_time: null, package: 'Circus party', guests: null, room: null, total: null, deposit: null, deposit_paid: false, paid: false, status: 'enquiry', notes: 'Wants a Saturday in February', created_at: now() }];
      const A = (key, flow, name, description, body, sort) => { if (!D.automations.some(x => x.key === key)) D.automations.push({ key, flow, name, description, channel: 'sms', audience: 'family', subject: null, body, mode: 'record', approved_by: null, approved_at: null, sort }); };
      A('trial_welcome', 'pass', 'Free trial booked', 'Sent when a free trial of one class is booked.', "Hi {parent}, we have a free trial booked for {students} at Ascendance Academy: {first_class}. Wear comfy sports clothes with hair tied up and bring a water bottle; we supply all equipment. Any questions, or if you can't make it, just reply here.", 5);
      A('pass_pick', 'pass', 'Class pass: book your other classes', 'Sent as soon as a class pass is paid for online, or when staff book the pass if it was not.', "Hi {parent}, {students}'s 7-day class pass is ready! Book in your other trial classes here: {pass_link} Come to as many as you like in the 7 days, and change them any time with the same link.", 12);
      [["trial_booked_email", "email", "Booked: what to expect", "Sent with the booking text, for free trials and class passes, if we have an email.", "You're booked: {students}'s first class on {day_name}", "Hi {parent},\n\nWe're looking forward to meeting {students} at Ascendance Academy, {address}.\n\nFirst class: {first_class}\n\nBEFORE YOU COME\n\nArrive 10 minutes early so we can say hello and show you around.\n\nWear comfy sports clothes with hair tied up. We supply all the equipment.\n\nBring a water bottle.\n\nAfter class, tell us how it went and we'll help you find the classes that suit best. No pressure to decide on the day.\n\nBRING A FRIEND\n\nDance is better with a friend. Send them this link to book a free trial too: {friend_link}\n\nNeed to change the time? Just reply to this email or call {phone}.\n\nThe Ascendance team", 6], ["trial_day_before", "sms", "Reminder: the day before", "Sent from 5pm the day before their first class.", null, "Hi {parent}, see you tomorrow at {time} for {students}'s first class at Ascendance Academy, {address}. Comfy sports clothes, hair tied up and a water bottle is all they need.", 7], ["trial_two_hours", "sms", "Reminder: 2 hours before", "Sent 2 hours before their first class, if it was booked more than a day ahead.", null, "Hi {parent}, looking forward to meeting {students} at {time} today. Please arrive 10 minutes early so we can say hello. Ascendance Academy", 8], ["trial_thanks", "sms", "Free trial: thank you for coming", "Sent from 9am the day after a free trial they came to.", null, "Hi {parent}, it was great having {students} in class yesterday! Any questions about classes or memberships, just reply here. Ascendance Academy", 13], ["trial_day7", "email", "Day 7: their place is still here", "Sent from 10am, 7 days after the free trial or class pass ends, if they came and haven't joined.", "{students}'s place at Ascendance Academy", "Hi {parent},\n\nThanks again for bringing {students} to try our classes.\n\nIf you'd like to keep going, just reply to this email and we'll set it up for you.\n\nIf something's holding you back (days, times or cost), reply and tell us. There's often an option that works.\n\nOr call us on {phone}.\n\nThe Ascendance team", 31], ["trial_day14", "sms", "Day 14: should we keep their place?", "Sent from 10am, 14 days after the free trial or class pass ends, if they came and haven't joined.", null, "Hi {parent}, should we keep {students}'s place open? Reply YES and we'll call you, or NO and we'll close it off. Ascendance Academy", 32], ["trial_missed", "sms", "Missed it: sorry we missed you", "Sent once the class is over and staff have marked them absent on the roll.", null, "Hi {parent}, sorry we missed {students} at Ascendance Academy. No problem at all. Would you like to book another time? Just reply here and we'll find a class that suits.", 40], ["trial_missed3", "sms", "Missed it: day 3", "Sent 3 days after a class they were marked absent from, if they have not booked again.", null, "Hi {parent}, just checking in after {students}'s missed class at Ascendance. We'd love to see {students} in the studio. Would you like another time? Just reply here and we'll book one in.", 41], ["trial_missed14", "sms", "Missed it: day 14", "Sent 14 days after a class they were marked absent from, if they have not booked again.", null, "Hi {parent}, we still have a trial class waiting for {students} at Ascendance Academy. If you'd like to give it another go, just reply and we'll find a class that suits. No pressure at all.", 42], ["trial_missed_month", "sms", "Missed it: monthly", "Sent 30, 60 and 90 days after a class they were marked absent from, if they have not booked again.", null, "Hi {parent}, it's Ascendance Academy. If {students} would still like to try dance, acro or circus, the trial class is still waiting. Reply anytime and we'll book a class that suits.", 43], ["trial_cancelled", "sms", "Cancelled: find another time", "Sent the day after staff mark a coming trial or class pass as cancelled.", null, "Hi {parent}, we saw {students}'s first class at Ascendance Academy was cancelled. No problem at all. Would you like to book another time? Just reply here and we'll find a class that suits.", 44]].forEach(([k, channel, name, when, subject, body, sort]) => { A(k, 'pass', name, when, body, sort); Object.assign(D.automations.find(x => x.key === k), { channel, subject }); });
      A('portal_invite', 'parents', 'Parent app link', 'Sent when staff text a family their parent app link.', 'Hi {parent}, here is your Ascendance parent app: {link} See your classes, book make-ups and update medical details. Save it to your home screen.', 200);
      A('spot_offer', 'parents', 'Waitlist spot offer', 'Sent when a spot opens and staff offer it to the next family on the waitlist.', 'Hi {parent}, great news: a spot has opened in {class} for {students}. We can hold it for 48 hours. Tap to say yes or no: {link}', 220);
      A('miss_you', 'care', 'We miss you', 'Sent when a student has missed 2 weeks of class (not on a hold).', "Hi {parent}, we have missed {students} in class the last couple of weeks! Everything OK? If the times aren't working any more, just reply and we can find a better class.", 300);
      A('new_week1', 'care', 'New family: week 1', 'Sent one week after a new family starts.', "Hi {parent}, it's the team at Ascendance. How was {students}'s first week? Any questions about classes, uniform or anything else, just reply here. Your parent app: {app}", 310);
      A('new_week4', 'care', 'New family: week 4', 'Sent four weeks after a new family starts.', 'Hi {parent}, {students} has been with us a month now! We would love to hear how it is going. Want to try another style? Members can come to any class for their age.', 320);
      A('birthday', 'care', 'Happy birthday', "Sent on a student's birthday.", 'Happy birthday {students}! Have the best day. From everyone at Ascendance Academy.', 330);
      A('level_complete', 'care', 'Level complete', 'Sent when a student earns every star in a level.', 'Hi {parent}, big news: {students} has finished {level} in {discipline}! Every skill done. We are so proud. See their stars in your parent app: {app}', 340);
      const ago = h => new Date(Date.now() - h * 36e5).toISOString();
      const c3 = D.classes.find(c => c.active && c.age_group === 'shining'), cK = D.classes.find(c => c.active && c.age_group === 'shooting');
      const ref = D.families[2];
      D.pass_requests.push(
        { id: uid(), parent_first: 'Priya', parent_last: 'Nair', mobile: '0411 222 333', email: 'priya@example.com', suburb: 'Miranda', child_first: 'Asha', child_last: 'Nair', school_year: '3', dob: null, medical: null, class_id: c3 && c3.id, start_date: today(), source: 'Friend or family', ref_code: ref.referral_code, referrer_family_id: ref.id, note: 'She has done some gymnastics before.', status: 'new', family_id: null, created_at: ago(3) },
        { id: uid(), parent_first: 'Tom', parent_last: 'Baker', mobile: '0422 333 444', email: null, suburb: 'Sylvania', child_first: 'Ivy', child_last: 'Baker', school_year: 'K', dob: null, medical: 'Asthma, has a puffer', class_id: cK && cK.id, start_date: null, source: 'Instagram', utm: 'instagram / summer-reel', ref_code: null, referrer_family_id: null, note: null, status: 'new', family_id: null, created_at: ago(20) });
      const full = D.classes.find(c => c.active && c.age_group !== 'star'), waitKid = D.students.find(s => s.status === 'active' && !D.enrolments.some(e => e.student_id === s.id && e.class_id === full.id));
      D.waitlist.push({ id: uid(), class_id: full.id, student_id: waitKid.id, family_id: waitKid.family_id, name: waitKid.first, mobile: null, note: 'Wants a second class', status: 'waiting', offered_at: null, token: tok(), created_at: ago(200) },
        { id: uid(), class_id: full.id, student_id: null, family_id: null, name: 'Lily Chen', mobile: '0433 444 555', note: 'New family, Year 4', status: 'waiting', offered_at: null, token: tok(), created_at: ago(90) });
      save();
    }
    const regulars = cid => D.enrolments.filter(e => e.class_id === cid && (!e.end_date || e.end_date >= today())).filter(e => { const s = D.students.find(x => x.id === e.student_id); return s && s.status !== 'past'; }).length;
    const studioPub = () => { const v = (D.settings.find(s => s.key === 'studio') || {}).value || {}; return { name: v.name, phone: v.phone, email: v.email, address: v.address, reward: v.referral_reward || null }; };
    const hm = t => (t || '').slice(0, 5);
    const famByTok = t => t && t.length >= 32 ? D.families.find(f => f.portal_token === t) : null;
    const kidClasses = sid => D.enrolments.filter(e => e.student_id === sid && (!e.end_date || e.end_date >= today())).map(e => D.classes.find(c => c.id === e.class_id)).filter(Boolean)
      .sort((a, b) => a.day - b.day || a.start_time.localeCompare(b.start_time)).map(c => ({ id: c.id, day: c.day, start: hm(c.start_time), end: hm(c.end_time), name: c.name }));
    const fmtAm = t => { let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ap; };
    const addD = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    function makeupOptions(t, mid) {
      const f = famByTok(t); if (!f) return [];
      const m = D.makeups.find(x => x.id === mid && x.status === 'owed'); if (!m) return [];
      const s = D.students.find(x => x.id === m.student_id); if (!s || s.family_id !== f.id) return [];
      const mine = D.enrolments.filter(e => e.student_id === s.id), groups = new Set(mine.map(e => (D.classes.find(c => c.id === e.class_id) || {}).age_group));
      const out = [];
      for (let i = 1; i <= 21; i++) {
        const d = addD(today(), i); if (d > m.expires_on) break;
        const wd = (new Date(d + 'T12:00:00').getDay() + 6) % 7;
        D.classes.filter(c => c.active && c.day === wd && groups.has(c.age_group) && !mine.some(e => e.class_id === c.id && (!e.end_date || e.end_date >= d)))
          .filter(c => regulars(c.id) + D.makeups.filter(b => b.booked_class_id === c.id && b.booked_date === d && b.status === 'booked').length < c.capacity)
          .sort((a, b) => a.start_time.localeCompare(b.start_time)).forEach(c => out.push({ class_id: c.id, date: d, name: c.name, start: hm(c.start_time) }));
      }
      return out;
    }
    function sessions(t, days) {
      const f = famByTok(t); if (!f) return [];
      const n = Math.min(Math.max(Number(days) || 28, 1), 63), nowT = new Date().toTimeString().slice(0, 5), out = [];
      const kids = D.students.filter(s => s.family_id === f.id && s.status !== 'past');
      for (let i = 0; i <= n; i++) {
        const d = addD(today(), i), wd = (new Date(d + 'T12:00:00').getDay() + 6) % 7;
        kids.forEach(k => {
          if (D.holds.some(h => (h.student_ids || []).includes(k.id) && ['sent', 'signed', 'active', 'ended'].includes(h.status) && h.start_date <= d && h.end_date > d)) return;
          D.enrolments.filter(e => e.student_id === k.id && (e.start_date || '') <= d && (!e.end_date || e.end_date >= d)).forEach(e => {
            const c = D.classes.find(x => x.id === e.class_id); if (!c || !c.active || c.day !== wd) return;
            const at = D.attendance.find(x => x.student_id === k.id && x.class_id === c.id && x.date === d);
            const m = D.makeups.filter(x => x.student_id === k.id && x.missed_class_id === c.id && x.missed_date === d).pop(), bc = m && D.classes.find(x => x.id === m.booked_class_id);
            out.push({ kind: 'regular', student_id: k.id, first: k.first, class_id: c.id, name: c.name, start: hm(c.start_time), end: hm(c.end_time), date: d,
              away: !!at && at.status === 'absent', here: !!at && at.status !== 'absent', by_parent: !!at && at.source === 'parent',
              makeup: m ? { id: m.id, status: m.status, booked_date: m.booked_date, booked: bc ? bc.name + ' ' + fmtAm(hm(bc.start_time)) : null } : null,
              locked: d < today() || (d === today() && hm(c.start_time) <= nowT) });
          });
        });
      }
      D.makeups.filter(m => m.status === 'booked' && m.booked_date >= today() && m.booked_date <= addD(today(), 63)).forEach(m => {
        const k = kids.find(x => x.id === m.student_id), c = D.classes.find(x => x.id === m.booked_class_id); if (!k || !c) return;
        out.push({ kind: 'makeup', student_id: k.id, first: k.first, class_id: c.id, name: c.name, start: hm(c.start_time), end: hm(c.end_time), date: m.booked_date, makeup_id: m.id, locked: m.booked_date <= today() });
      });
      return out.sort((x, y) => x.date.localeCompare(y.date) || x.start.localeCompare(y.start) || x.first.localeCompare(y.first));
    }
    // Star Stage (the parent app game): same rules as the database
    const GITEMS = { 'outfit:purple': 0, 'outfit:pink': 60, 'outfit:teal': 60, 'outfit:tutu': 150, 'outfit:jazz': 150, 'outfit:stripes': 220, 'outfit:gold': 350, 'outfit:galaxy': 600,
      'hair:bun': 0, 'hair:short': 0, 'hair:pony': 40, 'hair:pigtails': 60, 'hair:curly': 80, 'hair:long': 80, 'hair:crown': 400,
      'stage:studio': 0, 'stage:theatre': 150, 'stage:spot': 250, 'stage:bigtop': 300, 'stage:night': 450, 'stage:beach': 350,
      'fx:hearts': 0, 'fx:stars': 120, 'fx:confetti': 200, 'fx:bubbles': 160, 'outfit:sash': -1 };
    function gameView(sid) {
      D.game_state = D.game_state || {};
      const classes = D.attendance.filter(x => x.student_id === sid && ['present', 'makeup', 'trial'].includes(x.status)).length;
      const mySk = D.student_skills.filter(k => k.student_id === sid);
      const discs = new Set([...kidClasses(sid).map(c => (D.programs.find(p => p.id === (D.classes.find(x => x.id === c.id) || {}).program_id) || {}).discipline).filter(d => d && d !== 'mixed'), ...mySk.map(k => (D.skills.find(x => x.id === k.skill_id) || {}).discipline).filter(Boolean)]);
      if (!discs.size) discs.add('dance');
      const worlds = [...discs].sort().map(d => { const lv = {}; D.skills.filter(k => k.discipline === d && !k.page_id).forEach(k => { const o = lv[k.level] = lv[k.level] || { name: k.level, ms: k.sort, done: 0, total: 0 }; o.total++; o.ms = Math.min(o.ms, k.sort); if (mySk.some(x => x.skill_id === k.id)) o.done++; });
        return { id: d, levels: Object.values(lv).sort((x, y) => x.ms - y.ms).map(o => ({ name: o.name, done: o.done, total: o.total, complete: o.done === o.total })),
          tricks: mySk.slice().sort((x, y) => (x.achieved_on || '').localeCompare(y.achieved_on || '')).map(k => D.skills.find(x => x.id === k.skill_id)).filter(k => k && k.discipline === d).map(k => k.name) }; });
      const s = D.students.find(x => x.id === sid);
      return { student: { id: s.id, first: s.first }, state: JSON.parse(JSON.stringify(D.game_state[sid] || {})), classes, start: 5, per_class: 3, items: GITEMS, worlds };
    }
    function gameOpen(v, w, stg) {
      const wd = v.worlds.find(x => x.id === w); if (!wd || !/^\d{1,2}-(\d{1,2}|S)$/.test(stg)) return false;
      const [chS, n] = stg.split('-'), ch = +chS, lv = wd.levels, nl = Math.max(lv.length, 1), best = v.state.best || {};
      if (ch < 1 || ch > nl + 1) return false;
      if (ch > 1 && lv.length >= ch - 1 && !lv[ch - 2].complete) return false;
      if (ch === nl + 1 && (!lv.length || !lv[nl - 1].complete)) return false;
      if (n === 'S') { for (let i = 1; i <= 8; i++) if (!best[w + ':' + ch + '-' + i]) return false; return true; }
      if (+n < 1 || +n > (ch === nl + 1 ? 30 : 8)) return false;
      return (ch - 1) * 8 + +n <= v.start + v.per_class * v.classes;
    }
    function gameRpc(n, a) {
      const f = famByTok(a.p_token), s = f && D.students.find(x => x.id === a.p_student && x.family_id === f.id && x.status !== 'past'); if (!s) throw new Error('Link not valid.');
      const v = gameView(s.id), st = v.state, put = () => { D.game_state[s.id] = st; save(); };
      if (n === 'portal_game') return v;
      if (n === 'portal_game_save') {
        if (!gameOpen(v, a.p_world, a.p_stage)) throw new Error('That stage is not open yet.');
        if (st.last_save && Date.parse(st.last_save) > Date.now() - 15000) throw new Error('Slow down, superstar!');
        const key = a.p_world + ':' + a.p_stage; let add = Math.min(Math.max(a.p_coins | 0, 0), /-S$/.test(a.p_stage) ? 150 : 60); if ((a.p_stars | 0) < 1) add = Math.min(add, 5);
        st.best = st.best || {}; if ((a.p_stars | 0) >= 1 && (!st.best[key] || st.best[key].score < a.p_score)) st.best[key] = { score: a.p_score, stars: Math.min(3, a.p_stars), on: today() };
        st.coins = (st.coins || 0) + add; st.last_save = now(); put(); return { ok: true, added: add, coins: st.coins, best: st.best };
      }
      if (n === 'portal_game_buy') {
        const price = GITEMS[a.p_item]; if (price == null || price < 0) throw new Error('That is not in the shop.');
        st.owned = st.owned || []; if (price === 0 || st.owned.includes(a.p_item)) throw new Error('You already have this.');
        if ((st.coins || 0) < price) throw new Error('Not enough coins yet. Play more stages!');
        st.coins -= price; st.owned.push(a.p_item); put(); return { ok: true, coins: st.coins, owned: st.owned };
      }
      if (n === 'portal_game_wear') {
        const own = st.owned || [], anyLevel = v.worlds.some(w => w.levels.some(l => l.complete)), look = {};
        ['outfit', 'hair', 'stage', 'fx'].forEach(sl => { const it = a.p_look[sl]; if (it == null) return; const id = sl + ':' + it, pr = GITEMS[id];
          if (pr == null) throw new Error('Unknown item.'); if (pr > 0 && !own.includes(id)) throw new Error('Buy it in the shop first.'); if (pr < 0 && !anyLevel) throw new Error('Finish a level at the studio to wear the sash.'); look[sl] = it; });
        ['skin', 'hc'].forEach(k => { if (a.p_look[k] != null) look[k] = Math.min(5, Math.max(0, a.p_look[k] | 0)); });
        if (a.p_look.name != null) look.name = String(a.p_look.name).replace(/[^A-Za-z0-9 '-]/g, '').slice(0, 16);
        st.look = Object.assign(st.look || {}, look); put(); return { ok: true, look: st.look };
      }
      if (n === 'portal_game_quiz') {
        if (st.quiz_on === today()) return { ok: true, added: 0, coins: st.coins || 0, done: true };
        const add = Math.min(5, Math.max(0, a.p_right | 0)) * 6; st.coins = (st.coins || 0) + add; st.quiz_on = today(); put(); return { ok: true, added: add, coins: st.coins };
      }
    }
    const task = (title, fid) => D.tasks.push({ id: uid(), title, due: today(), family_id: fid || null, assigned_to: null, done: false, done_at: null, created_by: null, created_at: now() });
    const picksOf = key => (D.pass_picks = D.pass_picks || []).filter(p => (p.trial_id || p.request_id) === key);
    const passKids = () => D.trials.filter(t => t.pass_end > t.pass_start).map(t => { const s = D.students.find(x => x.id === t.student_id) || {}; return { key: t.id, trial_id: t.id, request_id: null, token: t.plan_token, first: s.first, yr: s.school_year, class_id: t.first_class_id, d: t.pass_start, state: t.status === 'not_joining' ? 'off' : t.pass_end < today() ? 'over' : 'on' }; })
      .concat((D.pass_requests || []).filter(r => (r.kind || 'pass') === 'pass' && !r.trial_id).map(r => ({ key: r.id, trial_id: null, request_id: r.id, token: r.plan_token, first: r.child_first, yr: r.school_year, class_id: r.class_id, d: r.start_date, state: r.status !== 'new' ? 'off' : r.wait || !r.start_date ? 'wait' : r.pay_status === 'pending' ? 'pay' : addD(r.start_date, 6) < today() ? 'over' : 'on' })));
    // what the database does when staff book a website pass or move one: its classes follow, inside its seven days
    const passFollow = (t, rows, patch) => { D.pass_picks = D.pass_picks || []; if (t === 'pass_requests' && patch.trial_id) rows.forEach(r => { const x = D.trials.find(y => y.id === r.trial_id); if (x && r.plan_token) x.plan_token = r.plan_token; D.pass_picks.forEach(p => { if (p.request_id === r.id) { p.request_id = null; p.trial_id = r.trial_id; } }); });
      const ids = t === 'trials' ? rows.map(x => x.id) : t === 'pass_requests' ? rows.map(x => x.trial_id) : []; D.pass_picks = D.pass_picks.filter(p => { const x = ids.includes(p.trial_id) && D.trials.find(y => y.id === p.trial_id); return !x || (p.date >= x.pass_start && p.date <= x.pass_end && !(p.date === x.pass_start && p.class_id === x.first_class_id)); }); };
    function parentRpc(n, a) {
      if (n === 'studio_public') return studioPub();
      if (n === 'portal_levels') {
        const f = famByTok(a.p_token); if (!f) return []; const t = x => String(x || '').replace(/\s+/g, ' ').trim();
        return D.students.filter(s => s.family_id === f.id && s.status !== 'past').flatMap(s => ((D.efc_members.find(m => m.student === s.first + ' ' + s.last) || {}).levels || []).map(l => { const pg = D.level_pages.find(x => x.programme === t(l.p) && x.level === t(l.g) && x.published), nx = pg && D.level_pages.filter(x => x.programme === pg.programme && x.sort > pg.sort).sort((x, y) => x.sort - y.sort)[0];
          return { student: s.id, programme: t(l.p), level: t(l.g), page: pg ? { notes: pg.notes, video: pg.video, next: nx ? nx.level : null, skills: D.skills.filter(k => k.page_id === pg.id).map(k => ({ name: k.name, video: k.video, on: (D.student_skills.find(x => x.skill_id === k.id && x.student_id === s.id) || {}).achieved_on || null })) } : null }; }));
      }
      if (n === 'join_get' || n === 'join_draft' || n === 'join_submit') {
        const j = (D.joins || []).find(x => x.token === a.p_token), f = j && D.families.find(x => x.id === j.family_id); if (!j) { if (n === 'join_get') return null; throw new Error('This link is not working. Please call us.'); }
        const x = D.join_forms.find(y => y.join_id === j.id) || (D.join_forms.push({ join_id: j.id }), D.join_forms[D.join_forms.length - 1]);
        if (n === 'join_get') { if (j.status === 'void') return { status: 'void', studio: studioPub() }; if (!a.p_preview && !j.opened_at) j.opened_at = now(); save();
          const o = { status: j.status, ref: j.ref, studio: studioPub(), first: f.parent_first, weekly: j.weekly, due: j.due, due_note: j.due_note, pay_url: j.status === 'signed' && !j.done_at ? j.pay_url : null, terms: j.terms, terms_v: j.terms_v, rec: !!j.why, start: (j.facts || {}).start || null, plan: j.kids.map(k => ({ name: k.name, plan: k.plan, classes: k.classes || [] })), signed_name: j.signed_name, signed_at: j.signed_at };
          return j.status === 'signed' ? o : Object.assign(o, { draft: x.draft || null, step: j.step, ask_source: !f.source, me: { parent_first: f.parent_first, parent_last: f.parent_last, mobile: f.mobile, email: f.email, emergency_name: f.emergency_name, emergency_phone: f.emergency_phone }, kids: j.kids.map(k => { const s = D.students.find(y => y.id === k.student_id); return { id: s.id, first: s.first, last: s.last, dob: s.dob, school_year: s.school_year, medical: s.medical, media_ok: s.media_ok, plan: k.plan }; }) }); }
        if (n === 'join_draft') { if (j.status !== 'open') return { ok: false }; x.draft = a.p; j.step = a.p_step; save(); return { ok: true }; }
        if (j.status === 'signed') return { ok: true, again: true, pay_url: j.pay_url }; if (j.status !== 'open') throw new Error('This form is no longer open. Please call us and we will send a new one.');
        a.p.kids.forEach(k => { const s = D.students.find(y => y.id === k.id); Object.assign(s, { first: k.first, last: k.last, dob: k.dob, school_year: k.school_year, medical: k.medical || null, media_ok: k.photo_ok === 'true' }); });
        Object.assign(f, { parent_first: a.p.parent_first, parent_last: a.p.parent_last, mobile: a.p.mobile, email: a.p.email, emergency_name: a.p.emergency_name, emergency_phone: a.p.emergency_phone, source: f.source || a.p.source || null, consent_at: now() });
        Object.assign(j, { status: 'signed', signed_name: a.p_name, signed_at: now(), step: 3 }); const p = a.p; Object.assign(x, { draft: null, signature: a.p_signature, data: { parent_first: p.parent_first, parent_last: p.parent_last, mobile: p.mobile, email: p.email, emergency_name: p.emergency_name, emergency_phone: p.emergency_phone, kids: p.kids.map((k, i) => ({ name: k.first + ' ' + k.last, dob: k.dob, plan: j.kids[i].plan, photos: k.photo_ok === 'true', medical: !!k.medical })) } });
        task('Joining form signed (' + j.ref + '): ' + f.parent_first + ' ' + f.parent_last + '. Set up their payments in EFC and start the membership.', f.id); save(); return { ok: true, pay_url: j.pay_url };
      }
      if (n === 'portal_gradings') {
        demoGrade(); const f = famByTok(a.p_token); if (!f) return [];
        return D.event_entries.flatMap(n => { const s = D.students.find(x => x.id === n.student_id && x.family_id === f.id && x.status !== 'past'), e = D.events.find(x => x.id === n.event_id && x.kind === 'exam' && x.status === 'upcoming' && (!x.date || x.date >= today())); if (!s || !e) return [];
          return [{ entry: n.id, student: s.id, event: e.name, date: e.date, level: (D.event_groups.find(g => g.id === n.group_id) || {}).name, no: s.media_ok === false, ai: false, videos: D.grading_videos.filter(v => v.student_id === s.id && v.event_id === e.id && v.source === 'family').sort((x, y) => y.created_at.localeCompare(x.created_at)).map(v => ({ at: v.created_at, result: v.result || null, feedback: v.feedback || null })) }]; });
      }
      if (n === 'portal_reports') { const f = (D.families || []).find(x => x.portal_token === a.p_token); if (!f) return []; const ids = D.students.filter(x => x.family_id === f.id).map(x => x.id);
        return (D.report_cards || []).filter(r => r.status === 'shared' && ids.includes(r.student_id)).map(r => { const e = (D.events || []).find(x => x.id === r.event_id) || {}; return { id: r.id, student: r.student_id, event: e.name, date: e.date, level: r.level, result: r.result, strengths: r.strengths, working_on: r.working_on, comment: r.comment, teacher: 'Demo', shared: r.shared_at }; }); }
      const passPay = () => { const g = k => (D.settings.find(x => x.key === k) || {}).value || {}; return { price: +g('pass').price || 0, pay: !!g('stripe').stripe_on }; };
      if (n === 'pass_pay_status') { const l = D.pass_requests.filter(x => x.pay_ref === a.p_ref); return l.some(x => x.pay_status === 'paid') ? 'paid' : l.length ? 'pending' : 'none'; }
      if (n === 'public_classes') return { studio: studioPub(), pass: passPay(), closed: (() => { const cl = ((D.settings.find(s => s.key === 'closures') || {}).value || []), out = []; for (let i = 0; i <= 126; i++) { const x = new Date(); x.setDate(x.getDate() + i); const d = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); if (cl.some(c => d >= c.from && d <= c.to)) out.push(d); } return out; })(), classes: D.classes.filter(c => c.active && c.age_group !== 'star').sort((a, b) => a.day - b.day || a.start_time.localeCompare(b.start_time)).map(c => { const g = D.age_groups.find(x => x.id === c.age_group) || {}, p = D.programs.find(x => x.id === c.program_id) || {}; return { id: c.id, name: c.name, day: c.day, start: hm(c.start_time), end: hm(c.end_time), age_group: c.age_group, group: g.name, label: g.label, style: p.discipline, full: regulars(c.id) >= c.capacity }; }) };
      const trialDays = () => { const cl = ((D.settings.find(s => s.key === 'closures') || {}).value || []), out = [], ymd = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); for (let i = 0; i <= 62 && out.length < 28; i++) { const x = new Date(); x.setDate(x.getDate() + i); const d = ymd(x); if (!cl.some(c => d >= c.from && d <= c.to)) out.push(d); } return out; };
      const trialFull = (c, d) => c.capacity - regulars(c.id) - D.trials.filter(t => t.first_class_id === c.id && t.pass_start === d && t.status !== 'not_joining').length - D.pass_requests.filter(r => r.kind === 'one' && r.status === 'new' && r.class_id === c.id && r.start_date === d).length - (D.pass_picks || []).filter(p => p.class_id === c.id && p.date === d).length < 1;
      if (n === 'trial_times') { const days = trialDays(), soon = Date.now() + 72e5; return { studio: studioPub(), back: days[0] === today() ? null : days[0], classes: D.classes.filter(c => c.active && c.age_group !== 'star').map(c => ({ id: c.id, name: c.name, start: hm(c.start_time), end: hm(c.end_time), age_group: c.age_group, days: days.filter(d => (new Date(d + 'T12:00:00').getDay() + 6) % 7 === c.day && new Date(d + 'T' + hm(c.start_time)).getTime() > soon).map(d => ({ d, full: trialFull(c, d) })) })) }; }
      if (n === 'trial_request') {
        const p = a.p || {}; if (p.website) return { ok: true };
        const ref = p.ref ? D.families.find(f => f.referral_code === String(p.ref).toUpperCase()) : null;
        p.kids.forEach(k => { const c = D.classes.find(x => x.id === k.class_id); if (!c || trialFull(c, k.date)) throw new Error((c ? c.name : 'That class') + ' has just filled up. Please choose another time.'); });
        const by = p.friend && D.pass_requests.find(r => r.friend_code === p.friend), rows = [];
        p.kids.forEach(k => rows.push({ id: uid(), friend_code: passTok(), friend_of: by ? by.id : null, kind: 'one', parent_first: p.parent_first.trim(), parent_last: p.parent_last.trim(), mobile: p.mobile.trim(), email: p.email || null, child_first: k.first.trim(), child_last: (k.last || '').trim() || null, school_year: k.year, consent_at: now(), consent_v: p.consent_v || null, medical: k.medical || null, class_id: k.class_id, start_date: k.date, source: p.source || null, utm: p.utm ? ['source', 'medium', 'campaign', 'content'].map(x => p.utm[x]).filter(Boolean).join(' / ') : null, ref_code: p.ref || null, referrer_family_id: ref ? ref.id : null, note: p.note || null, photo_ok: p.photo_ok === 'true', marketing_ok: p.marketing_ok === 'true', status: 'new', family_id: null, created_at: now() }));
        D.pass_requests.push(...rows); save(); const sets = {}; rows.forEach(r => (sets[r.class_id + r.start_date] = sets[r.class_id + r.start_date] || []).push(r));
        return { ok: true, friends: Object.values(sets).map(l => { const c = D.classes.find(x => x.id === l[0].class_id); return { code: l[0].friend_code, kids: l.map(r => r.child_first), name: c.name, date: l[0].start_date, start: hm(c.start_time) }; }) };
      }
      if (n === 'pass_request') {
        const p = a.p || {}, ks = p.kids || [{ first: p.child_first, last: p.child_last, year: p.school_year, medical: p.medical, class_id: p.class_id, date: p.start_date }]; if (p.website) return { ok: true };
        if (!String(p.parent_first || '').trim() || String(p.mobile || '').replace(/\D/g, '').length < 9 || ks.some(k => !String(k.first || '').trim())) throw new Error('Please fill in your name, mobile and your child\'s name.');
        const ref = p.ref ? D.families.find(f => f.referral_code === String(p.ref).toUpperCase()) : null, yn = v => v === 'true' ? true : v === 'false' ? false : null, pp = passPay(), full = ks.some(k => { const c = D.classes.find(x => x.id === k.class_id); return c && regulars(c.id) >= c.capacity; }), pref = pp.price && !full ? 'P' + uid().replace(/-/g, '').slice(0, 11).toUpperCase().padEnd(11, '0') : null, ps = pref ? pp.pay ? 'pending' : 'studio' : null, plan = passTok();
        if (p.price != null && +p.price !== pp.price) throw new Error('The price has changed since you opened this page. Please check it and book again.');
        ks.forEach(k => { const c = D.classes.find(x => x.id === k.class_id);
          D.pass_requests.push({ id: uid(), kind: 'pass', parent_first: p.parent_first.trim(), parent_last: (p.parent_last || '').trim() || null, mobile: p.mobile.trim(), email: p.email || null, child_first: k.first.trim(), child_last: (k.last || '').trim() || null, school_year: k.year || null, consent_at: p.consent ? now() : null, consent_v: p.consent_v || null, medical: k.medical || null, class_id: c ? c.id : null, start_date: k.date || null, source: p.source || null, utm: p.utm ? ['source', 'medium', 'campaign', 'content'].map(x => p.utm[x]).filter(Boolean).join(' / ') : null, ref_code: p.ref || null, referrer_family_id: ref ? ref.id : null, note: p.note || null, photo_ok: yn(p.photo_ok), marketing_ok: yn(p.marketing_ok), pay_ref: pref, booking_key: p.key || null, amount: pref ? pp.price : null, pay_status: ps, wait: full, plan_token: plan, status: 'new', family_id: null, created_at: now() }); });
        save(); return { ok: true, full, ref: pref, total: pref ? pp.price * ks.length : 0, pay: ps === 'pending', plan: full ? null : plan };
      }
      if (n === 'friend_get') { const q = D.pass_requests.find(r => r.friend_code && r.friend_code === a.p_code && ['new', 'booked'].includes(r.status)), t = q && q.trial_id && D.trials.find(x => x.id === q.trial_id), c = q && D.classes.find(x => x.id === (t ? t.first_class_id : q.class_id)); return c ? { first: q.child_first, class_id: c.id, name: c.name, date: t ? t.pass_start : q.start_date, start: hm(c.start_time) } : null; }
      if (n === 'pass_paid_link') return (D.pass_requests.find(r => r.pay_ref === a.p_ref && r.pay_status === 'paid' && !r.wait) || {}).plan_token || null;
      if (n === 'pass_week_get' || n === 'pass_week_set') {
        const groups = y => y === 'Pre' ? ['tiny'] : ['K', '1', '2'].includes(y) ? ['shooting', 'open'] : [...(+y <= 5 ? ['shining'] : +y <= 8 ? ['future', 'futureall'] : ['all', 'futureall']), 'y3to12', 'open'], people = passKids().filter(k => a.p_token && k.token === a.p_token), stamp = new Date(), nowAt = today() + 'T' + String(stamp.getHours()).padStart(2, '0') + ':' + String(stamp.getMinutes()).padStart(2, '0');
        const options = k => { const f = D.classes.find(c => c.id === k.class_id), shut = ((D.settings.find(s => s.key === 'closures') || {}).value || []), out = [], mine = picksOf(k.key), hits = (c, x) => hm(x.start_time) < hm(c.end_time) && hm(x.end_time) > hm(c.start_time);
          for (let i = 0; i < 7; i++) { const d = addD(k.d, i), w = (new Date(d + 'T12:00:00').getDay() + 6) % 7; if (shut.some(c => d >= c.from && d <= c.to)) continue;
            D.classes.filter(c => c.active && c.age_group !== 'star' && c.day === w && (k.yr ? groups(k.yr).includes(c.age_group) : f && c.age_group === f.age_group) && (i || !f || (c.id !== f.id && c.start_time >= f.start_time))).sort((x, y) => x.start_time.localeCompare(y.start_time)).forEach(c => { const on = mine.some(p => p.class_id === c.id && p.date === d), open = d + 'T' + hm(c.start_time) > nowAt, other = on ? null : (!i && f && hits(c, f) ? f : mine.filter(p => p.date === d).map(p => D.classes.find(x => x.id === p.class_id)).find(x => hits(c, x)));
              if (on || open) out.push({ id: c.id, name: c.name, d, start: hm(c.start_time), end: hm(c.end_time), on, open, full: !on && trialFull(c, d), clash: other ? other.name : null }); }); }
          return out; };
        if (n === 'pass_week_set') { const k = people.find(x => x.key === a.p_kid); if (!k || k.state !== 'on') throw new Error('This class pass has finished.'); const o = options(k).find(x => x.id === a.p_class && x.d === a.p_date);
          if (!o || !o.open) throw new Error('That class can\'t be changed any more. Please choose another.');
          if (a.p_on && !o.on) { if (o.clash) throw new Error(`That is at the same time as ${o.clash}. Take that one off first.`); if (o.full) throw new Error(`${o.name} has just filled up. Please choose another.`); D.pass_picks.push({ id: uid(), trial_id: k.trial_id, request_id: k.request_id, class_id: o.id, date: o.d, created_at: now() }); }
          else if (!a.p_on) D.pass_picks = D.pass_picks.filter(p => !((p.trial_id || p.request_id) === k.key && p.class_id === o.id && p.date === o.d)); save(); }
        return !people.length ? null : { studio: studioPub(), kids: people.map(k => { const f = D.classes.find(c => c.id === k.class_id); return { id: k.key, first: k.first, from: k.d, to: addD(k.d, 6), state: k.state, start: f ? { name: f.name, d: k.d, start: hm(f.start_time), end: hm(f.end_time) } : null, classes: k.state === 'on' ? options(k) : [] }; }) };
      }
      if (n === 'portal_get') {
        const f = famByTok(a.p_token); if (!f) return null;
        return { parent: f.parent_first, family: f.parent_first + ' ' + f.parent_last, referral_code: f.referral_code, studio: studioPub(), mobile: f.mobile, email: f.email, today: today(),
          kids: D.students.filter(s => s.family_id === f.id && s.status !== 'past').sort((x, y) => x.first.localeCompare(y.first)).map(s => {
            const mySk = D.student_skills.filter(k => k.student_id === s.id), has = id => mySk.some(k => k.skill_id === id);
            const discs = new Set([...mySk.map(k => (D.skills.find(x => x.id === k.skill_id) || {}).discipline), ...kidClasses(s.id).map(c => { const cl = D.classes.find(x => x.id === c.id); return (D.programs.find(p => p.id === cl.program_id) || {}).discipline; })]);
            const lv = {}; D.skills.filter(k => discs.has(k.discipline) && !k.page_id).forEach(k => { const key = k.discipline + '|' + k.level; const o = lv[key] = lv[key] || { discipline: k.discipline, level: k.level, sort: k.sort, done: 0, total: 0 }; o.total++; if (has(k.id)) o.done++; o.sort = Math.min(o.sort, k.sort); });
            const ms = D.memberships.filter(m => m.student_id === s.id && m.status !== 'ended').sort((x, y) => (y.start_date || '').localeCompare(x.start_date || ''))[0], pl = ms && D.plans.find(p => p.id === ms.plan_id);
            return { id: s.id, first: s.first, last: s.last, school_year: s.school_year, medical: s.medical, media_ok: s.media_ok, status: s.status,
            classes: kidClasses(s.id),
            makeups: D.makeups.filter(m => m.student_id === s.id && ((m.status === 'owed' && m.expires_on >= today()) || (m.status === 'booked' && m.booked_date >= today()))).sort((x, y) => x.expires_on.localeCompare(y.expires_on)).map(m => { const c = D.classes.find(x => x.id === m.booked_class_id), mc = D.classes.find(x => x.id === m.missed_class_id); return { id: m.id, missed: m.missed_date, missed_class: mc ? mc.name : null, expires: m.expires_on, status: m.status, booked: c ? c.name + ' ' + fmtAm(hm(c.start_time)) : null, booked_date: m.booked_date }; }),
            skills: { stars: mySk.length }, levels: Object.values(lv).filter(o => o.done === o.total).map(o => ({ discipline: o.discipline, level: o.level })),
            progress: Object.values(lv).sort((x, y) => x.discipline.localeCompare(y.discipline) || x.sort - y.sort),
            recent_skills: mySk.slice().sort((x, y) => (y.achieved_on || '').localeCompare(x.achieved_on || '')).slice(0, 8).map(k => { const sk = D.skills.find(x => x.id === k.skill_id) || {}; return { name: sk.name, level: sk.level, discipline: sk.discipline, on: k.achieved_on }; }),
            att: D.attendance.filter(x => x.student_id === s.id && x.date <= today() && x.date >= addD(today(), -84)).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 40).map(x => { const c = D.classes.find(y => y.id === x.class_id) || {}; return { d: x.date, n: c.name, t: hm(c.start_time), s: x.status }; }),
            plan: pl ? { name: pl.name, weekly: pl.weekly_price, since: ms.start_date, status: ms.status } : null,
            shows: (D.event_entries || []).filter(e => e.student_id === s.id).map(e => { const ev = D.events.find(x => x.id === e.event_id) || {}, g = D.event_groups.find(x => x.id === e.group_id) || {}; return ev.status === 'done' ? null : { event: ev.name, date: ev.date, venue: ev.venue, kind: ev.kind, group: g.name, costume: g.costume, size: e.size, fee: g.fee, paid: e.paid, result: e.result }; }).filter(Boolean) }; }),
          holds: D.holds.filter(h => h.family_id === f.id && ['sent', 'signed', 'active', 'ended'].includes(h.status) && h.end_date >= today()).map(h => ({ ref: h.ref, start: h.start_date, end: h.end_date })),
          requests: D.tasks.filter(t => t.family_id === f.id && t.title.startsWith('Parent hub:') && Date.parse(t.created_at) > Date.now() - 30 * 864e5).sort((x, y) => y.created_at.localeCompare(x.created_at)).slice(0, 6).map(t => ({ title: t.title, at: t.created_at, done: t.done })) };
      }
      if (n === 'portal_sessions') return sessions(a.p_token, a.p_days);
      if (n === 'portal_away') {
        const f = famByTok(a.p_token), s = f && D.students.find(x => x.id === a.p_student && x.family_id === f.id); if (!s) throw new Error('Link not valid.');
        if (!sessions(a.p_token, 63).some(x => x.kind === 'regular' && x.student_id === a.p_student && x.class_id === a.p_class && x.date === a.p_date && !x.locked)) throw new Error('This class can no longer be changed online. Please call us.');
        const c = D.classes.find(x => x.id === a.p_class), ex = D.attendance.find(x => x.student_id === s.id && x.class_id === c.id && x.date === a.p_date);
        if (ex && ex.status !== 'absent') throw new Error(s.first + ' is already marked in for this class.');
        if (!ex) D.attendance.push({ id: uid(), student_id: s.id, class_id: c.id, date: a.p_date, status: 'absent', source: 'parent', at: now(), by: null });
        let m = D.makeups.find(x => x.student_id === s.id && x.missed_class_id === c.id && x.missed_date === a.p_date);
        if (!m) { m = { id: uid(), student_id: s.id, missed_class_id: c.id, missed_date: a.p_date, booked_class_id: null, booked_date: null, status: 'owed', expires_on: a.p_date.slice(0, 4) + '-12-31', created_at: now() }; D.makeups.push(m); }
        D.notes.push({ id: uid(), family_id: f.id, body: s.first + " can't make " + c.name + ' on ' + a.p_date + ' (parent hub)' + (String(a.p_note || '').trim() ? ': ' + String(a.p_note).trim().slice(0, 200) : '.'), by: null, created_at: now() });
        save(); return { ok: true, makeup: m.id };
      }
      if (n === 'portal_away_undo') {
        const f = famByTok(a.p_token), s = f && D.students.find(x => x.id === a.p_student && x.family_id === f.id); if (!s) throw new Error('Link not valid.');
        const c = D.classes.find(x => x.id === a.p_class);
        if (a.p_date < today() || (a.p_date === today() && hm(c.start_time) <= new Date().toTimeString().slice(0, 5))) throw new Error('This class can no longer be changed online. Please call us.');
        if (D.makeups.some(x => x.student_id === s.id && x.missed_class_id === c.id && x.missed_date === a.p_date && x.status !== 'owed')) throw new Error('The make-up for this class is booked. Cancel that make-up first.');
        const at = D.attendance.find(x => x.student_id === s.id && x.class_id === c.id && x.date === a.p_date && x.status === 'absent' && x.source === 'parent');
        if (!at) throw new Error('The studio changed this one. Please call us.');
        D.attendance = D.attendance.filter(x => x !== at);
        D.makeups = D.makeups.filter(x => !(x.student_id === s.id && x.missed_class_id === c.id && x.missed_date === a.p_date && x.status === 'owed'));
        D.notes.push({ id: uid(), family_id: f.id, body: s.first + ' can make ' + c.name + ' on ' + a.p_date + ' after all (parent hub).', by: null, created_at: now() });
        save(); return { ok: true };
      }
      if (n === 'portal_class_options') {
        const f = famByTok(a.p_token), s = f && D.students.find(x => x.id === a.p_student && x.family_id === f.id); if (!s) return [];
        const cur = kidClasses(s.id), grp = new Set(cur.length ? cur.map(c => D.classes.find(x => x.id === c.id).age_group) : (window.P && P.groupsFor(s.school_year)) || ['open']);
        return D.classes.filter(c => c.active && grp.has(c.age_group) && !cur.some(x => x.id === c.id)).sort((x, y) => x.day - y.day || x.start_time.localeCompare(y.start_time))
          .map(c => ({ id: c.id, day: c.day, start: hm(c.start_time), end: hm(c.end_time), name: c.name, full: regulars(c.id) >= c.capacity }));
      }
      if (n === 'portal_request') {
        const f = famByTok(a.p_token); if (!f) throw new Error('Link not valid.');
        const s = a.p_student && D.students.find(x => x.id === a.p_student && x.family_id === f.id), c = a.p_class && D.classes.find(x => x.id === a.p_class);
        const DY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], cl = x => x.name + ' ' + DY[x.day] + ' ' + fmtAm(hm(x.start_time));
        if (['move', 'add'].includes(a.p_kind) && !c) throw new Error('Please choose a class.');
        const txt = String(a.p_text || '').trim(); if (a.p_kind === 'other' && !txt) throw new Error('Please write a message.');
        const cur = s ? kidClasses(s.id).map(x => cl(D.classes.find(y => y.id === x.id))).join(', ') : '';
        let t = a.p_kind === 'move' ? 'Parent hub: move ' + s.first + ' from ' + (cur || 'their class') + ' to ' + cl(c) : a.p_kind === 'add' ? 'Parent hub: add ' + cl(c) + ' for ' + s.first
          : a.p_kind === 'hold' ? 'Parent hub: ' + (s ? s.first : 'Whole family') + ' needs a break (hold)' : a.p_kind === 'stop' ? 'Parent hub: thinking of stopping' + (s ? ' (' + s.first + ')' : '') + '. Please call them' : 'Parent hub: message';
        if (a.p_from) t += ' from ' + a.p_from; if (txt) t += '. "' + txt.slice(0, 600) + '"';
        task(t, f.id); save(); return { ok: true };
      }
      if (n && n.startsWith('portal_game')) return gameRpc(n, a);
      if (n === 'portal_contact') {
        const f = famByTok(a.p_token); if (!f) throw new Error('Link not valid.');
        if (String(a.p_mobile || '').replace(/\D/g, '').length < 9) throw new Error('Please check the mobile number.');
        if (a.p_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.p_email)) throw new Error('Please check the email address.');
        D.notes.push({ id: uid(), family_id: f.id, body: 'Parent updated their contact details in the parent hub (was ' + (f.mobile || '-') + ', ' + (f.email || '-') + ').', by: null, created_at: now() });
        f.mobile = a.p_mobile.trim(); f.email = (a.p_email || '').trim() || null; save(); return { ok: true };
      }
      if (n === 'portal_makeup_options') return makeupOptions(a.p_token, a.p_makeup);
      if (n === 'portal_makeup_book') {
        if (!makeupOptions(a.p_token, a.p_makeup).some(o => o.class_id === a.p_class && o.date === a.p_date)) throw new Error('That class is no longer available. Please pick another.');
        Object.assign(D.makeups.find(m => m.id === a.p_makeup), { status: 'booked', booked_class_id: a.p_class, booked_date: a.p_date }); save(); return { ok: true };
      }
      if (n === 'portal_makeup_cancel') {
        const f = famByTok(a.p_token), m = D.makeups.find(x => x.id === a.p_makeup && x.status === 'booked' && x.booked_date > today());
        const s = m && D.students.find(x => x.id === m.student_id);
        if (!f || !s || s.family_id !== f.id) throw new Error('This make-up can no longer be changed online. Please call us.');
        Object.assign(m, { status: 'owed', booked_class_id: null, booked_date: null }); save(); return { ok: true };
      }
      if (n === 'portal_update') {
        const f = famByTok(a.p_token), s = f && D.students.find(x => x.id === a.p_student && x.family_id === f.id); if (!s) throw new Error('Link not valid.');
        s.medical = String(a.p_medical || '').trim() || null; if (a.p_media_ok != null) s.media_ok = a.p_media_ok; if (a.p_consent) f.consent_at = now();
        D.notes.push({ id: uid(), family_id: f.id, body: 'Parent updated medical / photo details in the parent app.', by: null, created_at: now() }); save(); return { ok: true };
      }
      if (n === 'portal_photo') { const f = famByTok(a.p_token), s = f && D.students.find(x => x.id === a.p_student && x.family_id === f.id); if (!s) throw new Error('Link not valid.'); s.media_ok = !!a.p_ok; save(); return { ok: true }; }
      const m9 = v => String(v || '').replace(/\D/g, '').slice(-9), low = v => String(v || '').trim().toLowerCase();
      const priv = f => { const q = (D.privacy_requests || []).find(x => x.family_id === f.id && x.status === 'open'); return { texts_off: (D.text_suppress || []).some(x => x.mobile9 === m9(f.mobile)), emails_off: (D.mail_suppress || []).some(x => x.email === low(f.email)), request: q ? { ref: q.ref, at: q.created_at } : null }; };
      const ask = (f, o) => { D.privacy_requests = D.privacy_requests || []; const q = Object.assign({ id: uid(), ref: 'PR-' + code() + 'X2', family_id: f ? f.id : null, status: 'open', steps: {}, kept: null, erased_at: null, created_at: now(), done_at: null }, o); D.privacy_requests.push(q); task('Privacy: ' + q.name + ' asked us to delete their data (' + q.ref + '). An owner or admin does this in Settings, Privacy.', f ? f.id : null); save(); return q; };
      if (n === 'portal_privacy' || n === 'portal_prefs' || n === 'portal_delete_request') {
        const f = famByTok(a.p_token); if (!f) throw new Error('Link not valid.');
        if (n === 'portal_prefs') {
          D.text_suppress = (D.text_suppress || []).filter(x => a.p_texts !== true || x.mobile9 !== m9(f.mobile)); D.mail_suppress = (D.mail_suppress || []).filter(x => a.p_emails !== true || x.email !== low(f.email));
          if (a.p_texts === false && !priv(f).texts_off) D.text_suppress.push({ mobile9: m9(f.mobile), family_id: f.id, why: 'Parent app', at: now() }); if (a.p_emails === false && !priv(f).emails_off) D.mail_suppress.push({ email: low(f.email), family_id: f.id, why: 'Parent app', at: now() }); save();
        }
        if (n === 'portal_delete_request') { const q = priv(f).request || ask(f, { name: f.parent_first + ' ' + f.parent_last, email: f.email, mobile: f.mobile, note: a.p_note || null, source: 'app' }); return { ok: true, ref: q.ref }; }
        return priv(f);
      }
      if (n === 'privacy_request') { const p = a.p || {}, f = D.families.find(x => (m9(p.mobile).length === 9 && m9(x.mobile) === m9(p.mobile)) || (p.email && low(x.email) === low(p.email))); if (!p.website) ask(f, { name: p.name, email: p.email || null, mobile: p.mobile || null, note: p.note || null, source: 'web' }); return { ok: true }; }
      if (n === 'portal_message') {
        const f = famByTok(a.p_token); if (!f) throw new Error('Link not valid.');
        if (String(a.p_text || '').trim().length < 2) throw new Error('Please write a message.');
        task('Message from the parent app: ' + a.p_text.trim(), f.id); save(); return { ok: true };
      }
      if (n === 'spot_get') {
        const w = a.p_token && D.waitlist.find(x => x.token === a.p_token); if (!w) return null;
        const c = D.classes.find(x => x.id === w.class_id), s = D.students.find(x => x.id === w.student_id);
        return { name: s ? s.first : w.name, class: c.name, day: c.day, start: hm(c.start_time), status: w.status, expired: w.status === 'offered' && Date.parse(w.offered_at) < Date.now() - 48 * 36e5, studio: studioPub() };
      }
      if (n === 'spot_answer') {
        const w = D.waitlist.find(x => x.token === a.p_token && x.status === 'offered' && Date.parse(x.offered_at) > Date.now() - 48 * 36e5);
        if (!w) throw new Error('This offer has expired. Please call us and we will check for another spot.');
        const c = D.classes.find(x => x.id === w.class_id); w.status = a.p_yes ? 'accepted' : 'declined';
        task('Waitlist: ' + (w.name || 'family') + (a.p_yes ? ' accepted a spot in ' : ' said no to ') + c.name + ' ' + fmtAm(hm(c.start_time)) + (a.p_yes ? '. Enrol them.' : '. Offer the next person.'), w.family_id);
        save(); return { ok: true };
      }
      return undefined;
    }
    const unreadT = t => t.seen_at === '1970-01-01T00:00:00Z' || (t.last_in && (t.seen_at ? t.seen_at < t.last_at : t.unread > 0));
    const DEF = { events: { status: 'upcoming', kind: 'concert' }, event_groups: { fee: 0, sort: 0 }, event_entries: { costume_status: 'to_order', paid: false }, incidents: { status: 'open', severity: 'minor', kind: 'injury', parent_told: false }, families: { status: 'lead' }, students: { status: 'trial' }, memberships: { status: 'active' }, trials: { status: 'booked' },
      holds: { status: 'sent', cert_needed: false }, cancellations: { status: 'sent' }, changes: { status: 'sent' }, makeups: { status: 'owed' }, tasks: { done: false },
      staff: { active: true, role: 'teacher' }, mail_jobs: { status: 'draft', design: {}, audience: {}, links: [], total: 0, html: '' }, classes: { active: true, capacity: 12 }, plans: { active: true, sort: 0 }, automations: { mode: 'record', marketing: true }, reenrol: { status: 'sent', round: '2027' }, problems: { status: 'new' }, private_types: { active: true, sort: 0 }, private_bookings: { status: 'booked', paid: false }, waitlist: { status: 'waiting' }, pass_requests: { status: 'new', kind: 'pass' }, referrals: { status: 'pending' }, parties: { status: 'enquiry', deposit_paid: false, paid: false }, products: { stock: 0, low_at: 2, active: true, category: 'Uniform' } };
    function defaults(t, r) {
      r = Object.assign({}, DEF[t] || {}, r);
      if (!keys[t] && !r.id) r.id = uid();
      if (!r.created_at && t !== 'settings') r.created_at = now();
      D.seq = D.seq || { hold: 0, cancel: 0, change: 0 };
      if (t === 'holds' && !r.ref) r.ref = 'HLD-' + pad(++D.seq.hold);
      if (t === 'cancellations' && !r.ref) r.ref = 'CX-' + pad(++D.seq.cancel);
      if (t === 'changes' && !r.ref) r.ref = 'MC-' + pad(++D.seq.change);
      if (['waitlist'].includes(t) && !r.token) r.token = tok();
      if (t === 'stock_moves') { const p = (D.products || []).find(x => x.id === r.product_id); if (p) p.stock += Number(r.change) || 0; r.at = r.at || now(); }
      if (t === 'time_entries') r.clock_in = r.clock_in || now();
      if (t === 'joins') { const v = ((D.settings.find(x => x.key === 'join_terms') || {}).value || {}).live; if (!v) throw new Error('An owner needs to publish the joining terms first, in Settings, Joining terms.'); Object.assign(r, { ref: 'JF-' + pad(D.joins.length + 1), token: tok(), status: 'open', step: 0, terms: v.list, terms_v: v.v, created_by: D.staff[0].id }); }
      if (t === 'level_moves') Object.assign(r, { status: r.status || 'ready', by: r.by || D.staff[0].id });
      if (t === 'families') { r.portal_token = r.portal_token || tok(); r.referral_code = r.referral_code || code(); }
      if (t === 'sign_requests') { r.token = r.token || (uid() + uid()).replace(/-/g, '').slice(0, 36); r.status = r.status || 'open'; }
      if (t === 'trials' && r.pass_end > r.pass_start && !r.plan_token) r.plan_token = (D.trials.find(x => x.family_id === r.family_id && x.plan_token && x.pass_end >= today() && x.status !== 'not_joining') || {}).plan_token || passTok();
      if (t === 'outbox' && r.related && D.outbox.some(o => o.related === r.related)) throw new Error('duplicate key value violates unique constraint "outbox_related_once"');
      if (t === 'attendance' && D.attendance.some(a => a.student_id === r.student_id && a.class_id === r.class_id && a.date === r.date)) throw new Error('duplicate key value (attendance)');
      if (t === 'enrolments' && !r.start_date) r.start_date = today();
      return r;
    }
    const matches = (x, m) => typeof m === 'string' ? x.id === m : Object.entries(m).every(([k, v]) => x[k] === v);
    return {
      demo: true,
      async all(t, o) { await ready(); demoExtra(); demoParents(); demoEfc(); if (t.startsWith('learn_')) demoLearn(); if (t === 'calendar_items') demoCal(); if (t === 'grading_todos') demoGrade(); if (t === 'ideas') demoIdeas(); return applyOpts(D[t] || [], o); },
      async insert(t, row) { await ready(); if (t === 'calendar_items') demoCal(); D[t] = D[t] || []; const rows = (Array.isArray(row) ? row : [row]).map(r => defaults(t, r)); D[t].push(...rows); save(); return Array.isArray(row) ? rows : rows[0]; },
      async update(t, m, patch) { await ready(); const out = []; (D[t] || []).forEach(x => { if (matches(x, m)) { Object.assign(x, patch); out.push(x); } }); if (t === 'trials' || t === 'pass_requests') passFollow(t, out, patch); if (t === 'events' && ['none', 'live'].includes(patch.pack)) (D.ideas || []).filter(i => i.kind === 'event' && ['sent', 'question'].includes(i.status) && out.some(e => e.id === i.event_id)).forEach(i => ideaYes(i)); if (t === 'events' && patch.pack && patch.pack !== 'draft') out.forEach(e => { e.back_note = null; }); save(); return out; },
      async upsert(t, row, onConflict) {
        await ready(); const cols = (onConflict || 'id').split(',');
        const ex = (D[t] || []).find(x => cols.every(c => x[c] === row[c]));
        if (ex) { Object.assign(ex, row); save(); return [ex]; }
        return [await this.insert(t, row)];
      },
      async del(t, m) { await ready(); D[t] = (D[t] || []).filter(x => !matches(x, m)); save(); return []; },
      async artUp(path, blob) { return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }); },
      async artDel() {},
      async photoUp(path, blob) { const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }); const ph = JSON.parse(localStorage.getItem('demo-photos') || '{}'); ph[path] = url; localStorage.setItem('demo-photos', JSON.stringify(ph)); },
      async photoUrls(paths) { const ph = JSON.parse(localStorage.getItem('demo-photos') || '{}'); const o = {}; paths.forEach(p => { if (ph[p]) o[p] = ph[p]; }); return o; },
      async lessonPics() { return {}; },
      async gradeUp(path, file) { vids[path] = URL.createObjectURL(file); }, async gradeUrl(path) { if (!vids[path]) throw new Error('The demo keeps videos only until the page is closed'); return vids[path]; }, async gradeDel(path) { delete vids[path]; },
      async photoDel(path) { const ph = JSON.parse(localStorage.getItem('demo-photos') || '{}'); delete ph[path]; localStorage.setItem('demo-photos', JSON.stringify(ph)); },
      async rpc(n, a) {
        await ready();
        demoExtra(); demoParents(); demoEfc();
        const key = a && (a.p_key || (['pass_request', 'trial_request'].includes(n) && a.p && a.p.key)); if (key) { D.sent_keys = D.sent_keys || []; if (D.sent_keys.includes(n + key)) { const l = D.pass_requests.filter(x => x.pay_ref && x.booking_key === key); return { ok: true, again: true, plan: ((D.pass_requests || []).find(x => x.booking_key === key && !x.wait) || {}).plan_token, ...(l.length ? { ref: l[0].pay_ref, total: l[0].amount * l.length, pay: l[0].pay_status === 'pending', paid: l[0].pay_status === 'paid' } : {}) }; } }
        const pr = parentRpc(n, a || {}); if (key && pr !== undefined) { D.sent_keys.push(n + key); save(); }
        if (pr !== undefined) return pr;
        if (n.startsWith('event_')) return eventRpc(n, a);
        if (n.startsWith('idea_')) return ideaRpc(n, a);
        if (n === 'calendar_public') { demoCal(); return calPublic(a.p_rev); }
        if (n === 'link_me') return D.staff[0];
        if (n === 'private_book') { const ty = D.private_types.find(x => x.id === a.p_type), [h, m] = a.p_start.split(':').map(Number), e = h * 60 + m + ty.mins; const r = defaults('private_bookings', { staff_id: a.p_staff, student_id: a.p_student, type_name: ty.name, date: a.p_date, start_time: a.p_start + ':00', end_time: String(Math.floor(e / 60)).padStart(2, '0') + ':' + String(e % 60).padStart(2, '0') + ':00', price: ty.price, notes: a.p_notes, booked_by: D.staff[0].id }); D.private_bookings.push(r); save(); return r.id; }
        if (/^clock_/.test(n)) { // the same answers as 0087_staff_clock.sql, simpler. Any PIN works here except 0000
          const T = Date.now(), I = v => new Date(v).toISOString(), at = (x, k) => new Date(`${x.date}T${x[k].slice(0, 5)}`).getTime(), hm = v => { const d = new Date(v), h = d.getHours(); return `${h % 12 || 12}:${pad(d.getMinutes()).slice(-2)}${h > 11 ? 'pm' : 'am'}`; }, me = D.staff[0].id;
          const live = D.shifts.filter(x => x.date === today() && (!x.status || x.status === 'published')), done = x => D.time_entries.some(e => e.shift_id === x.id);
          const of = id => { const e = D.time_entries.find(x => x.staff_id === id && !x.clock_out && T - Date.parse(x.clock_in) < 576e5);
            if (e) { const x = live.find(y => y.id === e.shift_id), over = x && T > at(x, 'end_time') + 6e5 ? Math.round((T - at(x, 'end_time')) / 6e4) : 0; return { can: 'out', entry: e.id, since: e.clock_in, shift: x && x.id, a: x && I(at(x, 'start_time')), b: x && I(at(x, 'end_time')), rostered: !!x, over, asked: e.flag === 'asked' }; }
            const x = live.filter(y => y.staff_id === id && at(y, 'end_time') > T && !done(y)).sort((p, q) => p.start_time.localeCompare(q.start_time))[0]; return { can: 'in', shift: x && x.id, a: x && I(at(x, 'start_time')), b: x && I(at(x, 'end_time')), rostered: !!x, late: !!x && at(x, 'start_time') < T, early: !!x && at(x, 'start_time') > T + 108e5 }; };
          const end = (c, why, by) => { const e = D.time_entries.find(x => x.id === c.entry), f = c.over && why === 'forgot'; Object.assign(e, { clock_out: f ? c.b : I(T), by: by || e.by || null, flag: c.over && !f && !by ? 'over' : e.flag || null }); return f ? 'Clocked out at your rostered finish, ' + hm(c.b) + '.' : 'Clocked out at ' + hm(T) + '.'; };
          const add = o => D.time_entries.push(Object.assign({ id: uid(), clock_in: I(T), clock_out: null, note: null, flag: null, by: null, shift_id: null, created_at: now() }, o));
          const cover = live.filter(x => at(x, 'end_time') > T && !done(x) && of(x.staff_id).can === 'in').map(x => ({ shift: x.id, staff: x.staff_id, name: D.staff.find(p => p.id === x.staff_id).name, a: I(at(x, 'start_time')), b: I(at(x, 'end_time')), note: x.note }));
          if (n === 'clock_day') return { me: of(me), team: live.filter(x => x.staff_id !== me).map(x => { const e = D.time_entries.find(y => y.shift_id === x.id); return Object.assign({ shift: x.id, in: !!e && !e.clock_out }, e ? { arrived: e.clock_in } : {}); }), asks: D.time_entries.filter(e => e.flag === 'asked').map(e => ({ id: e.id, name: (D.staff.find(y => y.id === e.staff_id) || {}).name, in: e.clock_in, out: e.clock_out, ends: e.ends })), extras: D.time_entries.filter(e => e.extra && !e.flag && !e.clock_out).map(e => { const x = D.shifts.find(y => y.id === e.shift_id); return { id: e.id, name: (D.staff.find(y => y.id === e.staff_id) || {}).name, in: e.clock_in, ends: x ? I(at(x, 'end_time')) : null }; }) };
          const extra = (who, a, b) => { const h = v => { const d = new Date(v); return `${pad(d.getHours()).slice(-2)}:${pad(d.getMinutes()).slice(-2)}:00`; }, id = uid(); D.shifts.push({ id, staff_id: who, date: today(), start_time: h(a), end_time: h(b), note: 'Extra shift', status: 'published', class_ids: [], created_at: now() }); return id; };
          if (n === 'clock_decide') { const e = D.time_entries.find(x => x.id === a.p_entry); if (!a.p_ok) Object.assign(e, { flag: 'declined', by: me, clock_out: e.clock_out || I(T) }); else { const f = e.clock_out || (a.p_until === 'infinity' ? null : a.p_until || e.ends); Object.assign(e, { flag: null, by: me, shift_id: f ? extra(e.staff_id, e.clock_in, f) : null }); } save(); return { ok: true, msg: a.p_ok ? 'Approved.' : 'Declined.' }; }
          if (n === 'clock_finish') { const e = D.time_entries.find(x => x.id === a.p_entry), d = new Date(a.p_until); if (e.shift_id) D.shifts.find(x => x.id === e.shift_id).end_time = `${pad(d.getHours()).slice(-2)}:${pad(d.getMinutes()).slice(-2)}:00`; else e.shift_id = extra(e.staff_id, e.clock_in, a.p_until); save(); return { ok: true, msg: 'Now finishes at ' + hm(a.p_until) + '.' }; }
          if (n === 'clock_board') return { ok: true, cover, people: D.staff.filter(p => p.active).map(p => Object.assign({ id: p.id, name: p.name, pin: true }, of(p.id))), managers: D.staff.filter(p => p.active && ['owner', 'admin'].includes(p.role)).map(p => ({ id: p.id, name: p.name })) };
          const own = n === 'clock_me', p = own ? { staff: me, op: a.p_op, why: a.p_why } : a.p, c = of(p.staff), out = r => { save(); return r; };
          if (!own && p.pin === '0000') return { ok: false, pin: 'That PIN isn\'t right.' }; if (p.check) return { ok: true };
          if (p.op === 'out') { if (c.can !== 'out') return { ok: false, error: 'Not clocked in.' }; if (c.over && !p.why) return own ? { ok: false, ask: true, end: hm(c.b), over: c.over } : { ok: false, error: 'The shift has finished.' };
            if (c.over && p.why === 'extended' && p.mgr) { const d = new Date(T); D.shifts.find(x => x.id === c.shift).end_time = `${pad(d.getHours()).slice(-2)}:${pad(d.getMinutes()).slice(-2)}:00`; } return out({ ok: true, msg: end(c, p.why, p.mgr) }); }
          if (c.can === 'out') return { ok: true, msg: 'Already clocked in.' };
          let sid = own || !c.early ? c.shift || null : null, was = '', st = p.start || I(T); if (own && sid && Date.parse(c.a) > T + 18e5) return { ok: false, error: `Your shift starts at ${hm(c.a)}. You can clock in from ${hm(Date.parse(c.a) - 18e5)}.` };
          if (p.cover) { const x = D.shifts.find(y => y.id === p.cover); was = D.staff.find(y => y.id === x.staff_id).name; x.staff_id = p.staff; sid = x.id; }
          if (!sid && !own && p.ask) { add({ staff_id: p.staff, flag: 'asked', extra: true, ends: p.until || null }); return out({ ok: true, asked: true, msg: `Your time starts at ${hm(T)} and counts once a manager approves it. Clock out here when you finish.` }); }
          if (!sid && !own && !p.mgr) return { ok: false, error: 'A manager needs to clock you in.' };
          if (!sid && p.until) sid = extra(p.staff, st, p.until);
          add({ staff_id: p.staff, clock_in: st, extra: !was && !(own || !c.early ? c.shift : null), shift_id: sid, by: p.mgr || null, flag: own && !sid ? 'asked' : null, note: was ? 'Covering ' + was : null });
          return out({ ok: true, msg: `Clocked in at ${hm(st)}${was ? ', covering ' + was : ''}.` });
        }
        if (n === 'staff_access') { const P = D.pins || {}; return Object.fromEntries(D.staff.map(x => [x.id, Object.assign({ pin: false, link: null, mine: true }, P[x.id])])); } // the demo keeps that there is a PIN, never the PIN
        if (n === 'pin_set') { D.pins = Object.assign({}, D.pins, { [a.p_staff]: { pin: true, set_at: now() } }); save(); return null; }
        if (n === 'pin_link') { D.pins = Object.assign({}, D.pins, { [a.p_staff]: Object.assign({}, (D.pins || {})[a.p_staff], { link: new Date(Date.now() + 3 * 864e5).toISOString() }) }); save(); return 'demo'.repeat(12); }
        if (n.startsWith('roster_')) { // the same steps as 0072_roster.sql
          D.roster_weeks = D.roster_weeks || []; const me = D.staff[0].id, wk = a.p_week, end = wk && new Date(Date.parse(wk + 'T12:00:00Z') + 6 * 864e5).toISOString().slice(0, 10), st = x => x.status || 'published', move = (from, to) => { const l = D.shifts.filter(x => st(x) === from && x.date >= wk && x.date <= end); if (!l.length) throw new Error('There is nothing to do for this week.'); l.forEach(x => { x.status = to; }); return l.length; }, note = o => { let w = D.roster_weeks.find(x => x.week === wk); if (!w) D.roster_weeks.push(w = { week: wk }); Object.assign(w, o); }; let k = 0;
          if (n === 'roster_submit') { k = move('draft', 'review'); note({ note: a.p_note, submitted_by: me, submitted_at: now(), decision: null, decision_note: null }); }
          if (n === 'roster_back') { k = move('review', 'draft'); if (a.p_note) note({ decision: 'back', decision_note: a.p_note, decided_by: me, decided_at: now() }); }
          if (n === 'roster_approve') { k = move('review', 'approved'); note({ decision: 'approved', decided_by: me, decided_at: now() }); }
          if (n === 'roster_publish') D.shifts.filter(x => a.p_ids.includes(x.id) && x.status === 'approved').forEach(x => { k++; const o = x.replaces && D.shifts.find(y => y.id === x.replaces); if (o && !x.removing) ['staff_id', 'date', 'start_time', 'end_time', 'note', 'class_ids', 'break_min'].forEach(f => { o[f] = x[f]; }); if (o) D.shifts = D.shifts.filter(y => y !== x && !(x.removing && y === o)); else x.status = 'published'; });
          save(); return k; }
        if (n === 'pin_choose') return { ok: true, name: 'Sam' };
        if (n === 'family_erase') { // the real one keeps signed records with names only; the demo clears the rest the same way
          const q = D.privacy_requests.find(x => x.id === a.p_request), fid = q.family_id, f = D.families.find(x => x.id === fid), ks = D.students.filter(x => x.family_id === fid).map(x => x.id);
          if (D.memberships.some(m => ks.includes(m.student_id) && m.status !== 'ended')) throw new Error('They still have a membership in the hub. Finish that first.');
          const agr = ['holds', 'cancellations', 'changes'].reduce((t, k) => t + (D[k] || []).filter(x => x.family_id === fid).length, 0) + D.memberships.filter(m => ks.includes(m.student_id)).length, inc = (D.incidents || []).filter(x => x.family_id === fid).length;
          ['notes', 'tasks', 'outbox', 'checkins', 'trials', 'waitlist'].forEach(k => D[k] = (D[k] || []).filter(x => x.family_id !== fid)); ['enrolments', 'attendance', 'makeups', 'student_skills', 'event_entries', 'report_cards', 'private_bookings', 'grading_videos'].forEach(k => D[k] = (D[k] || []).filter(x => !ks.includes(x.student_id)));
          if (f && (agr || inc)) { Object.assign(f, { email: null, mobile: null, mobile2: null, suburb: null, source: null, notes: null, status: 'past', portal_token: uid() + uid(), erased_at: now() }); D.students.filter(s => s.family_id === fid).forEach(s => Object.assign(s, { dob: null, school_year: null, medical: null, media_ok: false, photo: null, status: 'past' })); }
          else { D.students = D.students.filter(s => s.family_id !== fid); D.families = D.families.filter(x => x !== f); }
          q.kept = Object.assign({}, agr ? { agreements: agr } : {}, inc ? { incidents: inc } : {}); q.erased_at = now(); q.note = null; q.steps = Object.assign({}, q.steps, { hub: now() }); save(); return { ok: true, kept: q.kept, photos: [] };
        }
        if (n === 'privacy_finish') { const q = D.privacy_requests.find(x => x.id === a.p_request); Object.assign(q, { status: 'done', done_at: now(), email: null, mobile: null, note: null }); D.tasks = D.tasks.filter(t => !t.title.includes('(' + q.ref + ')')); save(); return { ok: true }; }
        if (n === 'inbox_list' || n === 'inbox_counts') {
          demoInbox(); const me = D.staff[0].id, q = (a.p_q || '').toLowerCase();
          const base = D.msg_threads.filter(t => !a.p_chan || t.channels.includes(a.p_chan));
          const box = { open: t => t.status === 'open', unread: unreadT, reply: t => t.status === 'open' && t.last_in, mine: t => t.status === 'open' && t.handler === me, done: t => t.status === 'done', all: () => true };
          if (n === 'inbox_counts') return Object.fromEntries(Object.entries(box).map(([k, f]) => [k, base.filter(f).length]));
          return base.filter(box[a.p_box] || box.all).filter(t => !q || [t.name, t.phone, t.email].join(' ').toLowerCase().includes(q) || D.msg_messages.some(m => m.conv_id === t.id && m.body.toLowerCase().includes(q)))
            .sort((x, y) => y.last_at.localeCompare(x.last_at)).slice(0, a.p_limit || 50).map(t => Object.assign({}, t, { unread: unreadT(t) }));
        }
        if (n === 'mail_stats') return [];
        if (n === 'usage_today') return { limits: { text_person: 40, text_total: 100, text_same: 5, email_total: 500, family_email_total: 1000, claude_person: 30, claude_total: 100, claude_at_once: 2, claude_usd: 3 }, text: 12, email: 34, family_email: 180, claude: 9, claude_usd: 0.21, people: [{ name: D.staff[0].name, texts: 8, claude: 9 }, { name: 'Automatic', texts: 4, claude: 0 }] };
        if (n === 'sign_get') {
          const r = D.sign_requests.find(x => x.token === a.p_token); if (!r) return null;
          const f = D.families.find(x => x.id === r.family_id);
          const rec = (D.holds.concat(D.cancellations, D.changes)).find(x => x.id === r.record_id) || {};
          return { title: r.title, lines: r.lines, terms: r.terms, status: r.status, kind: r.kind, rstatus: rec.status, cert: r.kind === 'hold' && rec.reason === 'medical' ? (rec.cert || 'received') : null, signed_name: r.signed_name, signed_at: r.signed_at, ref: rec.ref, parent: f.parent_first + ' ' + f.parent_last, first: f.parent_first, studio: (D.settings.find(s => s.key === 'studio') || {}).value };
        }
        if (n === 'sign_cert') {
          const r = D.sign_requests.find(x => x.token === a.p_token && x.kind === 'hold'); if (!r) throw new Error('this link is not working');
          const h = D.holds.find(x => x.id === r.record_id); if (h) Object.assign(h, { cert_file: a.p_file, cert: 'received' }); save(); return { ok: true };
        }
        if (n === 'sign_submit') {
          const r = D.sign_requests.find(x => x.token === a.p_token && x.status === 'open');
          if (!r) throw new Error('this link has already been used or is no longer valid');
          const rec0 = (D.holds.concat(D.cancellations, D.changes)).find(x => x.id === r.record_id) || {};
          if (r.kind === 'hold' && rec0.status === 'waiting') throw new Error('This hold is still being approved. We will email you as soon as it is ready to sign.');
          if (r.kind === 'cancel' && rec0.status === 'waiting') { const nd = Number(((D.settings.find(s => s.key === 'studio') || {}).value || {}).notice_days) || 30, d0 = today(), e = new Date(d0 + 'T00:00:00'); e.setDate(e.getDate() + nd); const ee = e.getFullYear() + '-' + String(e.getMonth() + 1).padStart(2, '0') + '-' + String(e.getDate()).padStart(2, '0'); Object.assign(rec0, { status: rec0.short_notice === 'asked' && rec0.wanted_last && rec0.wanted_last < ee ? 'awaiting' : 'sent', notice_start: d0, last_payment: ee, last_class: rec0.wanted_last && rec0.wanted_last > ee ? rec0.wanted_last : ee }); }
          Object.assign(r, { status: 'signed', signed_name: a.p_name.trim(), signature: a.p_signature, signed_at: now() });
          const tbl = { hold: 'holds', cancel: 'cancellations', change: 'changes' }[r.kind];
          const rec = D[tbl].find(x => x.id === r.record_id); if (rec && rec.status === 'sent') rec.status = 'signed';
          save(); return { ok: true, signed_at: r.signed_at };
        }
        throw new Error('unknown rpc ' + n);
      },
      async fn(name, body) {
        await ready();
        if (name === 'pay' && body && body.act === 'checkout' && String(body.ref).startsWith('P')) { D.pass_requests.filter(x => x.pay_ref === body.ref).forEach(x => { x.pay_status = 'paid'; x.paid_at = now(); });
          const l = D.pass_requests.filter(x => x.pay_ref === body.ref), r = l[0], au = D.automations.find(x => x.key === 'pass_pick'), ks = l.map(x => x.child_first); if (r && !r.wait && au && au.mode !== 'off' && !D.outbox.some(o => o.related === 'pass_pick:' + r.plan_token)) D.outbox.push({ id: uid(), automation: 'pass_pick', family_id: r.family_id || null, channel: 'sms', to_name: `${r.parent_first} ${r.parent_last || ''}`.trim(), to_addr: r.mobile, subject: null, status: 'recorded', related: 'pass_pick:' + r.plan_token, created_at: now(), body: au.body.replace('{parent}', r.parent_first).replace('{students}', ks.length > 1 ? ks.slice(0, -1).join(', ') + ' and ' + ks[ks.length - 1] : ks[0]).replace('{pass_link}', new URL(`../pass/?t=${r.plan_token}&demo=1`, location.href).href) }); save(); return { ok: true, url: '../book/?demo=1&paid=' + body.ref }; } // the demo pays by itself
        if (name === 'ghl' && body && body.act === 'calendars') return { ok: true, list: ['Tiny', 'Shooting', 'Shining', 'Future', 'All'].map((n, i) => ({ id: 'demo-cal-' + (i + 1), name: n + ' Stars Trial Class' })) };
        if (name === 'ai' && body && body.act === 'event_draft') { // a sample answer, and the screen says so: the demo never asks Claude
          const n = body.now, d0 = new Date(today() + 'T12:00:00'), day = i => { const x = new Date(d0); x.setDate(x.getDate() + (8 - x.getDay()) % 7 + 14 + i); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }, ds = n && n.days.length ? n.days : [0, 1, 2].map(day);
          const T = [['Aerials day', 'Climbs and first shapes on the silks and hoop, with a mat under every turn.'], ['Acro day', 'Balances in pairs and small groups, then building a short routine.'], ['Show day', 'Practice in the morning, then a show for parents at the end of the day.']], pick = i => i === ds.length - 1 ? T[2] : T[i % 2], by = k => ds.length > 1 ? Object.fromEntries(ds.map((d, i) => [d, pick(i)[k]])) : {};
          const a = Object.assign({ kind: 'camp', name: 'Circus Camp', start: '09:00', end: '15:00', ages: '5 to 12', cap: 24, online: true, includes: 'Aerials, acro and juggling\nCraft and games\nA show for parents on the last day', bring: 'Lunch, snacks, a water bottle and comfy clothes', about: 'Three days of circus at the studio. Children try aerials, acro and juggling with our teachers, and put on a short show for their parents at the end.', members: '', notes: '' }, body.see ? { fee: 80 } : {}, n || {}, { days: ds, themes: by(0), day_notes: by(1) });
          return { ok: true, sample: true, a, guessed: n ? [] : ['days', 'cap', 'themes'], questions: n ? [] : ['Is it for students only, or can friends come too?'] }; }
        if (name === 'ai' && body && body.act === 'event_change') { const now = body.now || {}, short = t => (String(t).match(/^[^.!?\n]+[.!?]?/) || [t])[0], ch = {}; Object.entries(now).forEach(([k, t]) => { ch[k] = k.startsWith('sms_') ? String(t).replace(/^Hi \{parent\}, /, 'Hi {parent}, a quick note: ') : k === 'about' ? 'Come for the day. We warm up together, learn something new, and finish by showing it off.' : short(t); }); return { ok: true, sample: true, note: '', skipped: [], changes: Object.fromEntries(Object.entries(ch).filter(([k, t]) => t !== now[k])) }; }
        if (name === 'paylink' && body && body.act === 'packages') return { ok: true, packages: [{ id: 'de000000-0000-4000-8000-000000000001', name: 'Sample membership' }, { id: 'de000000-0000-4000-8000-000000000002', name: 'Sample: 10 classes' }] };
        if (name === 'deputy') return { ok: true, connected: false };
        if (name === 'staff-pin') return { ok: false, error: 'The demo never sends texts.' };
        if (name === 'ghl' && body && body.act === 'reply') { // the demo never sends: it only adds the reply to this browser's sample
          const t = D.msg_threads.find(x => x.id === body.conv); if (!t) return { ok: false, error: 'Conversation not found.' };
          D.msg_messages.push({ id: uid(), conv_id: t.id, dir: 'out', channel: body.channel, subject: body.channel === 'email' ? (body.subject || 'Re: your email') : null, body: body.text, at: now(), auto: false, by_name: D.staff[0].name, status: 'demo' });
          Object.assign(t, { n: t.n + 1, last_at: now(), last_in: false, last_body: body.text, last_auto: false, handler: t.handler || D.staff[0].id }); save(); return { ok: true };
        }
        if (name === 'staff') { const p = D.staff.find(x => x.id === body.id); D.ghl_contacts = D.ghl_contacts || []; let c = D.ghl_contacts.find(x => x.email === p.email); const had = !!c && c.tags.includes('ada staff full access'); if (!c) D.ghl_contacts.push(c = { id: uid(), name: p.name, email: p.email, tags: [] }); if (!had) c.tags = c.tags.concat('ada staff full access'); save(); return { ok: true, had }; }
        const pics = name === 'observations' && body instanceof FormData ? body.getAll('photo') : []; if (pics.length) body = { ...Object.fromEntries(body), share: body.get('share') === 'true' };
        if (name === 'observations') { const s = D.students.find(x => x.id === body.id), at = n => new Date(Date.now() - n * 864e5).toISOString(), by = 'Sample Teacher'; if (!s) return { ok: false, error: 'Student not found.' };
          D.obs = D.obs || {}; const mine = D.obs[s.id] = D.obs[s.id] || []; if (body.act === 'add') { const item = { id: body.key, text: body.text.trim(), at: now(), shared: !!body.share, group: false, by: D.staff[0].name, family: false, media: [] }; mine.unshift(item); save(); return { ok: true, item: { ...item, media: pics.map(x => { const url = URL.createObjectURL(x); return { kind: 'image', url, thumb: url }; }) }, auto: false }; } // the demo keeps the words, not the photos
          return { ok: true, linked: true, list: mine.concat([[6, 'Held a steady handstand against the wall for ten seconds. Next: kicking up with one leg at a time.', 1], [20, 'Lovely listening in warm-up today, and helped a new student find a spot.', 1, 1], [34, 'Needs a little more time on forward rolls: tuck the chin and push evenly.', 0], [62, 'First class back after the break and straight into it.', 1]].map(([n, t, shared, group], i) => ({ id: s.id + i, text: s.first + ': ' + t, at: at(n), shared: !!shared, group: !!group, by, family: false, media: [] }))) }; }
        throw new Error('EFC and GHL are only available in the live hub, not the demo.');
      },
      reset() { localStorage.removeItem(KEY); D = null; },
      auth: { async session() { return { user: { email: 'demo@ascendance.local' } }; }, async password() {}, async link() {}, async out() {}, on() {} }
    };
  }

  window.DEMO = local();
})();
