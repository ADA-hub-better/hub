// Ascendance Hub: staff app. One file, no build step.
(() => {
'use strict';
// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const parse = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const makeupEnd = missed => missed.slice(0, 4) + '-12-31'; // the joining terms: make-ups run out at the end of the calendar year. portal_away() in the database does the same
const addMonths = (s, n) => { const d = parse(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
const dow = s => (parse(s).getDay() + 6) % 7; // Monday = 0
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtD = s => s ? `${DAYS[dow(s)].slice(0, 3)} ${parse(s).getDate()} ${MONTHS[parse(s).getMonth()].slice(0, 3)}` : '';
const fmtLong = s => s ? `${DAYS[dow(s)]} ${parse(s).getDate()} ${MONTHS[parse(s).getMonth()]} ${parse(s).getFullYear()}` : '';
const fmtT = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${p2(m)}${ap}`; };
const fmtTS = ts => { if (!ts) return ''; const d = new Date(ts); return `${fmtD(iso(d))}, ${fmtT(p2(d.getHours()) + ':' + p2(d.getMinutes()))}`; };
const nowHM = () => { const d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const money = n => '$' + Number(n || 0).toLocaleString('en-AU', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const initials = s => (s.first[0] + (s.last[0] || '')).toUpperCase();
const listNames = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const uniq = a => [...new Set(a)];
const ICON = {
  trial: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M12 12v6M9 15h6"/>',
  today: '<path d="M4 6h16M4 12h16M4 18h10"/>', timetable: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  families: '<circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M14.5 20c0-2.6 1.1-4.7 3.5-4.7S21 17.4 21 20"/>',
  passes: '<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 6v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-6z"/><path d="M14 5v14" stroke-dasharray="2 2"/>',
  memberships: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>',
  progress: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6L12 16.5 6.6 19.4l1.2-6L3.3 9.3l6.1-.7z"/>',
  messages: '<path d="M4 5h16v11H8l-4 4z"/>', inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', automations: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  events: '<path d="M12 3v12.5a3 3 0 1 1-2-2.8V6l8-2v9.5a3 3 0 1 1-2-2.8V5"/>', incidents: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M12 9v7M8.5 12.5h7M9 5V3h6v2"/>', dashboard: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  care: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  learn: '<path d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14"/>',
  calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7.5 13h2M14.5 13h2M7.5 17h2M14.5 17h2"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
  swap: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>', text: '<path d="M4 5h16v11H8l-4 4z"/><path d="M8 10h8"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="M5 12l5 5 9-10"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>', sign: '<path d="M4 20h16M6 16l9-9 3 3-9 9H6z"/>',
  roster: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><circle cx="12" cy="15" r="3"/><path d="M12 13.5V15l1 1"/>', parties: '<path d="M4 20l4-12 8 8z"/><path d="M13 3c1 2-1 3 0 5M18 6c-2 1-1 3-3 3M20 12c-2 0-2 2-4 1"/>', shop: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>', tv: '<rect x="2" y="5" width="20" height="13" rx="2"/><path d="M8 21h8M12 18v3"/>',
  recommend: '<path d="M7 11v9H4v-9zM7 11l4-8a2.5 2.5 0 0 1 2.5 2.5V9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', gift: '<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M3 12h18M12 8v13M12 8S10.5 3 7.5 4 9 8 12 8zM12 8s1.5-5 4.5-4S15 8 12 8z"/>', web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>', kiosk: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M10 18h4"/>'
};
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ''}</svg>`;
const STAR = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 17l-5.8 3.3 1.4-6.4L2.7 9.5l6.5-.7z"/></svg>';

// ---------- state ----------
const S = { me: null };
const TABLES = ['staff', 'settings', 'age_groups', 'programs', 'classes', 'plans', 'families', 'students', 'memberships', 'enrolments',
  'trials', 'holds', 'cancellations', 'changes', 'sign_requests', 'skills', 'student_skills', 'automations', 'makeups', 'tasks', 'notes', 'efc_members', 'ghl_contacts', 'checkins', 'level_pages', 'level_moves', 'joins', 'events', 'event_groups', 'event_entries', 'incidents', 'pass_requests', 'pass_picks', 'waitlist', 'referrals', 'checklist_ticks', 'shifts', 'parties', 'products', 'stock_moves', 'time_entries', 'workflows', 'print_requests', 'report_cards', 'event_bookings', 'privacy_requests', 'text_suppress', 'mail_suppress'];
const APART = ['problems', 'staff_certs', 'private_types', 'private_times', 'private_bookings'];
async function load(list) {
  // opening the hub: one request (hub_load in the database); table by table if the database doesn't have it yet
  // hub_load is full (Postgres takes 50 tables in one go), so the ones in APART come beside it, in one request too (hub_more). Not in the database yet: empty.
  const since = { private_times: 0, private_bookings: -92 };
  const apart = t => DB.all(t, t in since ? { gte: { date: addDays(today(), since[t]) } } : undefined).catch(e => { if (/could not find the table|does not exist/i.test(e.message)) return []; throw e; }).then(x => { S[t] = x; });
  if (!list && DB.load) { const [d] = await Promise.all([DB.load(today()).catch(e => { if (/hub_load/.test(e.message)) return null; throw e; }), DB.rpc('hub_more', { p_today: today() }).then(x => Object.assign(S, x), e => { if (/hub_more/.test(e.message)) return Promise.all(APART.map(apart)); throw e; })]); if (d) { Object.assign(S, d); index(); return; } }
  list = list || TABLES.concat(APART, ['attendance', 'outbox']);
  await Promise.all(list.map(async t => {
    if (t === 'attendance') S.attendance = await DB.all('attendance', { gte: { date: addDays(today(), -120) } });
    else if (t === 'time_entries') S.time_entries = await DB.all('time_entries', { gte: { clock_in: addDays(today(), -42) } });
    else if (t === 'stock_moves') S.stock_moves = await DB.all('stock_moves', { gte: { at: addDays(today(), -120) } });
    else if (t === 'shifts') S.shifts = await DB.all('shifts', { gte: { date: addDays(today(), -42) } });
    else if (t === 'checklist_ticks') S.checklist_ticks = await DB.all('checklist_ticks', { gte: { date: addDays(today(), -1) } });
    else if (APART.includes(t)) await apart(t);
    else if (t === 'outbox') S.outbox = await DB.all('outbox', { order: 'created_at.desc', limit: 500 });
    else S[t] = await DB.all(t);
  }));
  index();
}
function index() {
  const by = t => Object.fromEntries((S[t] || []).map(r => [r.id, r]));
  ['staff', 'programs', 'classes', 'plans', 'families', 'students'].forEach(t => S['_' + t] = by(t));
  S._age = Object.fromEntries((S.age_groups || []).map(a => [a.id, a]));
  S._auto = Object.fromEntries((S.automations || []).map(a => [a.key, a]));
  S.efc = ((S.settings || []).find(s => s.key === 'efc') || {}).value || null;
  S.ghl = ((S.settings || []).find(s => s.key === 'ghl') || {}).value || null;
  S._ghl9 = {}; (S.ghl_contacts || []).forEach(c => { if (c.mobile9) (S._ghl9[c.mobile9] = S._ghl9[c.mobile9] || []).push(c); });
  S._efc9 = {}; (S.efc_members || []).forEach(m => { if (m.mobile9) (S._efc9[m.mobile9] = S._efc9[m.mobile9] || []).push(m); });
  S.studio = Object.assign({ name: 'Ascendance Academy', phone: '', email: '' }, ((S.settings || []).find(s => s.key === 'studio') || {}).value);
  { const fee = ((S.settings || []).find(s => s.key === 'fees') || {}).value; if (fee) S.studio.joining_fee = fee.joining_fee; } // kept apart: only people who can see prices get it
  S.classes.sort((a, b) => a.day - b.day || a.start_time.localeCompare(b.start_time) || a.name.localeCompare(b.name));
  S.plans.sort((a, b) => a.sort - b.sort || a.weekly_price - b.weekly_price);
  S.skills.sort((a, b) => a.sort - b.sort);
  S.automations.sort((a, b) => a.sort - b.sort);
}
// ---------- Permissions (29 Dec 2026): every action has its own Read and Write for each role. Owners change them in Settings → Staff access ----------
// One line per action: key, what it's called, which switches it has (rw, r or w), then what Managers, Front desk and Teachers start with
// (w = read and write, r = read only, - = neither). Write always includes Read. Owners always have everything.
// The database enforces the same list (perm_defaults and can_do); a test checks the two match.
const PERMS = [
  ['money', 'Money', [
    ['prices', 'See prices: memberships, shop, events, class pass and joining fee', 'r', 'rr-'], ['paid', 'See what families pay and owe: overdue amounts, bookings and parties', 'r', 'rr-'], ['business', 'See business money: weekly earnings, takings, totals and costs', 'r', '---']]],
  ['today', 'My Day', [
    ['tasks', 'To-dos', 'rw', 'www'], ['checklist', 'Opening and closing checklists', 'rw', 'www']]],
  ['inbox', 'Inbox', [
    ['chats', 'Conversations: read, take, mark done, add notes', 'rw', 'ww-'], ['send', 'Send texts and emails to a family', 'w', 'ww-']]],
  ['care', 'Keep in touch', [
    ['missing', 'Missing classes list', 'rw', 'ww-'], ['fresh', 'New family check-ins', 'rw', 'ww-'], ['overdue', 'Overdue payments list', 'rw', 'ww-']]],
  ['families', 'Families', [
    ['list', 'Families and their contact details', 'rw', 'wwr'], ['children', 'Children: details, medical and photo permission', 'rw', 'wwr'], ['photos', 'Children\'s profile photos', 'rw', 'wwr'],
    ['notes', 'Family notes', 'rw', 'wwr'], ['membership', 'Memberships', 'rw', 'wwr'], ['classes', 'Which classes a child is in', 'rw', 'wwr'],
    ['app', 'Parent app link', 'rw', 'wwr'], ['efc', 'EFC details and billing', 'r', 'rrr'], ['observations', 'Observations: read them, and add new ones to EFC', 'rw', 'www'], ['sharing', 'Share a new observation with parents', 'w', 'ww-']]],
  ['timetable', 'Timetable and rolls', [
    ['view', 'Timetable', 'r', 'rrr'], ['roll', 'Class rolls and make-ups', 'rw', 'www'], ['waitlist', 'Class waitlists', 'rw', 'www'], ['classes', 'Add and change classes', 'w', 'w--'], ['kiosk', 'Check-in kiosk', 'w', 'www'], ['tv', 'Foyer TV', 'r', 'rr-']]],
  ['calendar', 'Yearly calendar', [['dates', 'Dates on the calendar', 'rw', 'wwr'], ['public', 'Put dates on the public page, change them or take them off', 'w', 'w--']]],
  ['passes', 'Class passes', [
    ['list', 'Class passes and booking one', 'rw', 'ww-'], ['outcome', 'Join a child up, or mark not joining', 'w', 'ww-'], ['joining', 'Joining forms', 'rw', 'ww-'], ['web', 'Website bookings', 'rw', 'ww-'], ['referrals', 'Friend referrals and rewards', 'rw', 'ww-']]],
  ['memberships', 'Holds and cancellations', [
    ['holds', 'Holds', 'rw', 'ww-'], ['holds_approve', 'Approve or decline a hold', 'w', '---'], ['cancels', 'Cancellations', 'rw', 'ww-'], ['inperson', 'Take notice in person', 'w', 'w--'],
    ['lastpay', 'Change a last payment date', 'w', 'w--'], ['cancels_approve', 'Approve an early stop', 'w', '---'], ['changes', 'Plan changes', 'rw', 'ww-']]],
  ['recommend', 'Recommendations', [['plans', 'Recommend a membership', 'rw', 'ww-']]],
  ['progress', 'Progress', [['stars', 'Skill stars', 'rw', 'wrw'], ['levels', 'Level pages and their skills', 'rw', 'wrr'], ['ready', 'Ready to move up a level', 'rw', 'www'], ['moves_approve', 'Approve moving up', 'w', '---'], ['skills', 'The star chart\'s list of skills', 'rw', 'w--']]],
  ['learn', 'Instructor hub', [['lessons', 'Lessons, routines and documents', 'rw', 'wrr'], ['delete', 'Delete a lesson or section', 'w', 'w--']]],
  ['grading', 'Gradings', [['prep', 'To-do list for each grading', 'rw', 'www'], ['videos', 'Grading videos: watch them and send them in', 'rw', 'w-w'], ['mark', 'Mark and delete grading videos', 'w', 'w-w']]],
  ['events', 'Events, shows and exams', [
    ['list', 'Events, routines and levels', 'rw', 'www'], ['students', 'Who is in, and costumes', 'rw', 'www'], ['fees', 'Mark fees paid', 'w', 'www'], ['bookings', 'Online bookings', 'r', 'rrr'],
    ['build', 'Plan and change events', 'w', 'www'], ['approve', 'Open and close an event\'s bookings, and put it on the public calendar', 'w', '---'], ['cards', 'Report cards', 'rw', 'www'], ['cards_approve', 'Approve and share report cards', 'w', '---'], ['delete', 'Delete an event', 'w', 'w--']]],
  ['ideas', 'Ideas from teachers', [['ask', 'Ask to run an event or teach a new routine', 'w', 'www'], ['approve', 'See every request, and approve or say no', 'w', '---']]],
  ['automations', 'Texts and emails', [
    ['wording', 'Wording and timing', 'rw', 'wr-'], ['approve', 'Approve messages and switch them on', 'w', '---'], ['sending', 'The master sending switch', 'w', '---'], ['queue', 'Automatic messages: the queue', 'rw', 'ww-']]],
  ['workflows', 'Workflows', [['list', 'Workflows and their steps', 'rw', 'wr-']]],
  ['mail', 'Family emails', [['drafts', 'Emails and drafts', 'rw', 'w--'], ['send', 'Send to families', 'w', 'w--'], ['optouts', 'Opt-out list', 'rw', 'ww-']]],
  ['claude', 'Claude', [['use', 'Ask Claude for wording and ideas', 'w', 'w--']]],
  ['dashboard', 'Dashboard', [['numbers', 'Numbers', 'r', 'r--']]],
  ['incidents', 'Incidents', [['reports', 'Incident reports', 'rw', 'www'], ['delete', 'Delete a report', 'w', 'w--']]],
  ['roster', 'Roster and hours', [['shifts', 'Roster', 'rw', 'wrr'], ['clock', 'Clock in and out', 'w', 'www'], ['clockfor', 'Clock other staff in and out, and approve extra shifts', 'w', 'w--'], ['hours', 'Everyone\'s hours', 'rw', 'w--'], ['submit', 'Submit the roster for review', 'w', 'w--'], ['review', 'Review the roster, put it in Deputy and publish it', 'w', '---'], ['money', 'See pay rates and roster cost', 'rw', '---']]],
  ['parties', 'Birthday parties', [['list', 'Parties', 'rw', 'ww-']]],
  ['shop', 'Shop and stock', [['stock', 'Sell and restock', 'rw', 'ww-'], ['products', 'Products and prices', 'w', 'w--']]],
  ['prints', 'Print requests', [['requests', 'Print requests', 'rw', 'wr-'], ['approve', 'Approve or decline', 'w', '---'], ['order', 'Mark ordered and received', 'w', 'w--']]],
  ['privates', 'Private lessons', [['book', 'Everyone\'s lessons, free times and prices: book, cancel, mark paid', 'rw', 'ww-'], ['mine', 'Their own lessons and free times', 'w', 'www'], ['types', 'Lesson lengths and prices', 'w', 'w--']]],
  ['problems', 'Report a problem', [['report', 'Report a problem or an idea', 'w', 'www'], ['handle', 'Everyone\'s reports: read and reply', 'rw', 'w--']]],
  ['leave', 'Leave', [['request', 'Ask for leave or mark dates unavailable, and see their own balance and requests', 'w', 'www'], ['manage', 'Staff agreed days, employment details and everyone\'s balances', 'rw', '---']]],
  ['settings', 'Settings', [
    ['studio', 'Studio details and daily email', 'rw', 'w--'], ['closures', 'Studio closures', 'rw', 'w--'], ['staff', 'Staff logins', 'rw', 'w--'], ['plans', 'Membership plans and prices', 'rw', 'w--'],
    ['scripts', 'Call scripts', 'rw', 'w--'], ['checklists', 'Checklists', 'rw', 'w--'], ['efc', 'EFC connection', 'rw', 'w--'], ['ghl', 'GHL connection', 'rw', 'w--'], ['privacy', 'Privacy requests', 'rw', 'w--'], ['certs', 'Staff certificates', 'rw', 'w--']]],
];
// PERMS end
const PERM = {}; PERMS.forEach(([a, , xs]) => xs.forEach(([k, l, boxes, d]) => { PERM[a + '.' + k] = { l, boxes, d: { admin: d[0], desk: d[1], teacher: d[2] } }; }));
const ROLE_NAMES = { admin: 'Manager', desk: 'Front desk', teacher: 'Teacher' };
// each of these shows or sets a price, so it needs See prices too (perm_needs_prices in the database is the same list)
const NEEDS_PRICES = ['memberships.changes', 'passes.joining', 'recommend.plans', 'settings.plans', 'shop.products', 'events.build'];
const PERM_WORD = { w: 'write', r: 'read', '-': 'none' };
const accessSaved = () => ((S.settings || []).find(x => x.key === 'access') || {}).value || {};
/** Someone who starts with nothing: only what is switched on for them, whatever their role has, new features too. Saved under '*'. */
const fromNothing = who => !!who.id && (accessSaved()['*'] || {})[who.id] === 'none';
/** How one action's switch is set: 'write' (and read), 'read' or 'none'. who = a role, or a person: their own setting, then nothing or their role's. staff_may in the database does the same. */
function permSet(k, who) {
  const role = who.role || who; if (role === 'owner') return 'write';
  const p = PERM[k]; if (!p) return 'none';
  const saved = accessSaved()[k] || {};
  return (who.id && saved[who.id]) || (fromNothing(who) && 'none') || saved[role] || PERM_WORD[p.d[role]] || 'none';
}
/** What someone can really do: the switch, and See prices where that's needed too. */
const permLevel = (k, who) => NEEDS_PRICES.includes(k) && permSet('money.prices', who) === 'none' ? 'none' : permSet(k, who);
/** may('families.notes') = can write. ':read' asks for read. '|' = either is enough, '+' = needs both. */
const may = need => !!S.me && need.split('|').some(x => x.split('+').every(y => { const [k, lv] = y.split(':'), l = permLevel(k, S.me); return lv === 'read' ? l !== 'none' : l === 'write'; }));
// what opens each screen, and each tab in Settings
const SETTINGS_TABS = [['studio', 'Studio', 'settings.studio:read|settings.closures:read'], ['staff', 'Staff access', 'settings.staff:read'], ['certs', 'Certificates', 'settings.certs:read'], ['plans', 'Membership plans', 'settings.plans:read'], ['classes', 'Classes', 'timetable.classes'], ['skills', 'Skills', 'progress.skills:read'],
  ['scripts', 'Call scripts', 'settings.scripts:read'], ['checks', 'Checklists', 'settings.checklists:read'], ['efc', 'EFC', 'settings.efc:read'], ['ghl', 'GHL', 'settings.ghl:read'], ['privacy', 'Privacy', 'settings.privacy:read|mail.optouts:read']];
const SET_GROUPS = [['General', ['studio', 'classes', 'skills', 'checks', 'scripts']], ['Staff', ['staff', 'certs']], ['Memberships', ['plans', 'jterms', 'payments']], ['Connections', ['efc', 'ghl', 'limits', 'privacy']]];
const APPROVALS = 'roster.review|memberships.holds_approve|memberships.cancels_approve|events.approve|events.cards_approve|prints.approve|progress.moves_approve|ideas.approve';
const SCREEN_NEED = {
  approvals: APPROVALS, inbox: 'inbox.chats:read', care: 'care.missing:read|care.fresh:read|care.overdue:read', families: 'families.list:read', family: 'families.list:read',
  timetable: 'timetable.view:read', calendar: 'calendar.dates:read', class: 'timetable.roll:read|timetable.waitlist:read', kiosk: 'timetable.kiosk', tv: 'timetable.tv:read', trial: 'passes.list', passes: 'passes.list:read|passes.joining:read|passes.web:read|passes.referrals:read',
  memberships: 'memberships.holds:read|memberships.cancels:read|memberships.changes:read|memberships.holds_approve|memberships.cancels_approve', recommend: 'recommend.plans:read', progress: 'progress.stars:read|progress.levels:read|progress.ready:read|progress.moves_approve',
  learn: 'learn.lessons:read', grading: 'grading.prep:read|grading.videos:read|grading.mark', events: 'events.list:read', ideas: 'ideas.ask|ideas.approve', build: 'events.build', eventpack: 'events.list:read+money.prices:read|events.approve+money.prices:read', automations: 'automations.wording:read|automations.approve|automations.sending', messages: 'automations.queue:read', workflows: 'workflows.list:read',
  member: 'families.app:read', mail: 'mail.drafts:read|mail.send', dashboard: 'dashboard.numbers:read', incidents: 'incidents.reports:read', roster: 'roster.shifts:read|roster.hours:read|roster.clock|roster.submit|roster.review|roster.money:read', parties: 'parties.list:read', shop: 'shop.stock:read|shop.products',
  prints: 'prints.requests:read|prints.approve|prints.order', problems: 'problems.report|problems.handle:read', privates: 'privates.book:read|privates.mine|privates.types', settings: SETTINGS_TABS.map(x => x[2]).join('|') };
/** Money: say it only to people allowed to see it. */
const seePrices = () => may('money.prices:read'), seePaid = () => may('money.paid:read'), seeBiz = () => may('money.business:read'); // seeBiz: totals and what the studio earns or spends, not one family's amount
// yes or no, without the amount (has_fee, owes and has_deposit come from the database; the demo has only the amounts)
const hasFee = g => g.has_fee ?? Number(g.fee) > 0, owes = m => m.owes ?? Number(m.overdue) > 0, hasDeposit = x => x.has_deposit ?? Number(x.deposit) > 0;
const canOpen = name => !SCREEN_NEED[name] || may(SCREEN_NEED[name]);
// Which permission each button and form needs. 'name@k=v' is for a button that does different things. Anything not here only opens, copies or
// filters something, or checks for itself; tests/features/permissions.test.mjs keeps this list complete.
const NEED = {
  'task-new': 'today.tasks', 'task-done': 'today.tasks', 'ck-tick': 'today.checklist',
  'in-take': 'inbox.chats', 'in-done': 'inbox.chats', 'in-unread': 'inbox.chats', 'in-send': 'inbox.send', 'text-family': 'inbox.send', 'email-family': 'inbox.send', 'portal-text': 'inbox.send', 're-text': 'inbox.send',
  'care-log@k=missing': 'care.missing', 'care-log@k=new': 'care.fresh', 'care-log@k=overdue': 'care.overdue',
  'family-new': 'families.list', 'family-edit': 'families.list', 'student-new': 'families.children', 'student-edit': 'families.children', 'photo-pick@k=students': 'families.photos', 'photo-del@k=students': 'families.photos',
  'obs-add': 'families.observations', 'obs-pic': 'families.observations', 'enrol-add': 'families.classes', 'enrol-end': 'families.classes', 'portal-copy': 'families.app:read', 'portal-new': 'families.app', 'efc-import-all': 'families.list+families.children',
  roll: 'timetable.roll', 'roll-all': 'timetable.roll', 'roll-add': 'timetable.roll', 'roll-pick': 'timetable.roll', 'class-new': 'timetable.classes', 'class-edit': 'timetable.classes',
  'wl-add': 'timetable.waitlist', 'wl-offer': 'timetable.waitlist', 'wl-enrol': 'timetable.waitlist', 'wl-del': 'timetable.waitlist',
  'cal-new': 'calendar.dates', 'cal-edit': 'calendar.dates', 'cal-off': 'calendar.dates', 'cal-del': 'calendar.dates', 'cal-pub': 'calendar.dates+calendar.public', 'cal-hols': 'calendar.dates+calendar.public', 'cal-shift': 'calendar.dates', 'cal-dup': 'calendar.dates', 'cal-themes': 'calendar.dates+calendar.public', 'cal-ev-pub': 'events.approve', 'cal-cl-pub': 'settings.closures+calendar.public',
  'pass-new': 'passes.list', 'bk-again': 'passes.list', 'bk-fam': 'passes.list', 'bk-kid': 'passes.list', 'bk-prog': 'passes.list', 'bk-day': 'passes.list', 'bk-time': 'passes.list', 'bk-same': 'passes.list', 'bk-move': 'passes.list', 'ghl-pass': 'passes.list', 'web-book': 'passes.list+passes.web', 'pass-week': 'passes.list:read', 'pass-week-set': 'passes.list', join: 'passes.outcome|families.membership+families.classes+families.children+families.list', 'pass-no': 'passes.outcome', 'web-wait': 'passes.web', 'web-no': 'passes.web', 'ref-given': 'passes.referrals',
  'jf-new': 'passes.joining', 'jf-void': 'passes.joining|recommend.plans', 'jf-done': 'passes.joining|recommend.plans', 'jf-text': 'passes.joining+inbox.send|recommend.plans+inbox.send', 'jf-copy': 'passes.joining:read|recommend.plans:read', 'jf-view': 'passes.joining:read',
  'hold-new': 'memberships.holds', 'hf-new@k=hold': 'memberships.holds', 'hf-new@k=cx': 'memberships.cancels', 'hf-save': 'memberships.holds|memberships.cancels', 'hf-tohold': 'memberships.holds', 'hold-endnow': 'memberships.holds',
  'hl-open': 'memberships.holds', 'hl-open@m=dates': 'memberships.holds_approve', 'hl-approve': 'memberships.holds_approve', 'hl-decline': 'memberships.holds_approve', 'hl-resend': 'memberships.holds', 'hl-paper': 'memberships.holds', 'hl-efc': 'memberships.holds', 'hl-cert': 'memberships.holds',
  'hl-resume': 'memberships.holds', 'hl-cancelling': 'memberships.holds', 'hl-edit': 'memberships.holds', 'hl-extend': 'memberships.holds', 'rec-open@k=hold': 'memberships.holds', 'rec-open@k=cancel': 'memberships.cancels',
  'cancel-new': 'memberships.cancels', 'cancel-save': 'memberships.cancels', 'cancel-reason': 'memberships.cancels', 'cancel-saved': 'memberships.cancels', 'cancel-anyway': 'memberships.cancels', 'cx-a': 'memberships.cancels', 'cx-a@a=lastpay': 'memberships.cancels+memberships.lastpay', 'cx-early': 'memberships.cancels_approve',
  'change-new': 'memberships.changes', 'change-apply': 'memberships.changes',
  'paper-signed@k=hold': 'memberships.holds', 'paper-signed@k=cancel': 'memberships.cancels', 'paper-signed@k=change': 'memberships.changes', 'withdraw@k=hold': 'memberships.holds', 'withdraw@k=cancel': 'memberships.cancels', 'withdraw@k=change': 'memberships.changes',
  'rm-new': 'recommend.plans', 'rm-blank': 'recommend.plans', 'rm-change': 'recommend.plans', 'rp-fold': 'recommend.plans', 'rp-who': 'recommend.plans', 'rp-all': 'recommend.plans', 'rp-plan': 'recommend.plans', 'rp-kid': 'recommend.plans', 'rp-prog': 'recommend.plans', 'rp-time': 'recommend.plans', 'rp-show': 'recommend.plans', 'rp-send': 'recommend.plans', 'pick-family@then=rm-new': 'recommend.plans', skill: 'progress.stars', 'skill-del': 'progress.skills|progress.levels', 'lv-order': 'progress.levels', 'lv-move': 'progress.levels', 'lv-add': 'progress.levels', 'lv-edit': 'progress.levels', 'lv-pub': 'progress.levels', 'lv-paste': 'progress.levels', 'lk-edit': 'progress.levels',
  'mv-new': 'progress.ready', 'mv-set': 'progress.moves_approve', 'mv-set@v=given': 'progress.ready', 'mv-all': 'progress.moves_approve', 'mv-del': 'progress.ready',
  'ln-edit': 'learn.lessons', 'ln-sec': 'learn.lessons', 'ln-show': 'learn.lessons', 'ln-move': 'learn.lessons', 'ln-todo': 'learn.lessons', 'ln-del': 'learn.lessons+learn.delete',
  'gt-tick': 'grading.prep', 'gt-del': 'grading.prep', 'gt-copy': 'grading.prep', 'gd-ready': 'events.students', 'gv-new': 'grading.videos', 'gv-ai': 'grading.mark', 'gv-del': 'grading.videos|grading.mark',
  'ev-new': 'events.build', 'ev-edit': 'events.build', 'ev-again': 'events.build', 'ev-day-edit': 'events.list', 'evt-done': 'events.list', 'evt-del': 'events.list', 'ev-public': 'events.approve', 'ev-in': 'events.students', 'ev-out': 'events.students', 'ev-undo': 'events.students', 'ev-kid': 'events.students:read', 'ev-roll': 'events.students:read', 'ev-pend-off': 'events.students', 'ev-status': 'events.list', 'ev-group-new': 'events.list', 'ev-group-edit': 'events.list', 'ev-group-del': 'events.list', 'ev-move': 'events.list', 'ev-del': 'events.delete',
  'ev-fill': 'events.students', 'ev-add-kid': 'events.students', 'ev-kid-pick': 'events.students', 'ev-entry-del': 'events.students', 'ev-enter-exam': 'events.students', 'ev-enter-go': 'events.students', 'ws-guest': 'events.students', 'ev-paid': 'events.fees',
  'evb-open': 'events.build', 'evb-build': 'events.build', 'evb-write': 'claude.use+events.build', 'evb-ask': 'claude.use+events.build', 'evb-ideas': 'claude.use+events.build', 'evp-send': 'events.build', 'evp-back': 'events.approve', 'evp-edit': 'events.build', 'art-add': 'events.build', 'art-cover': 'events.build', 'art-del': 'events.build', 'evp-approve': 'events.approve+money.prices:read', 'evp-close': 'events.approve', 'evp-print-req': 'prints.requests|events.build',
  'rc-open': 'events.cards:read|events.cards_approve', 'rc-ai': 'claude.use', 'rc-bulk': 'events.cards_approve',
  'idea-new': 'ideas.ask', 'idea-edit': 'ideas.ask', 'idea-withdraw': 'ideas.ask', 'idea-say': 'ideas.approve', 'idea-setup': 'ideas.approve+events.build', 'idea-show': 'events.list',
  'auto-approve': 'automations.approve', 'auto-mode': 'automations.approve|automations.wording', 'auto-mode@v=send': 'automations.approve', 'ap-sw': 'automations.approve|automations.wording', 'ghl-send-on': 'automations.sending', 'msg-set': 'automations.queue', 'msg-ghl': 'automations.queue',
  'wf-new': 'workflows.list', 'wf-edit': 'workflows.list', 'wf-step': 'workflows.list', 'wf-del': 'workflows.list', 'wf-step-del': 'workflows.list', 'ai-wording': 'claude.use+automations.wording', 'ai-use': 'automations.wording', 'ai-wf': 'claude.use+workflows.list', 'ai-wf-add': 'workflows.list',
  'mail-new': 'mail.drafts', 'mail-start-from': 'mail.drafts', 'mail-copy': 'mail.drafts', 'mail-save': 'mail.drafts', 'mail-del': 'mail.drafts', 'mail-test': 'mail.drafts', 'mail-send': 'mail.send', 'mail-stop': 'mail.send', 'mail-resend': 'mail.send', 'opt-del': 'mail.optouts', 'sup-del': 'mail.optouts',
  'inc-new': 'incidents.reports', 'inc-told': 'incidents.reports', 'inc-close': 'incidents.reports', 'inc-del': 'incidents.delete',
  'clock-in': 'roster.clock', 'clock-out': 'roster.clock', 'shift-new': 'roster.shifts|roster.review', 'shift-edit': 'roster.shifts|roster.review', 'shift-del': 'roster.shifts|roster.review', 'shift-undo': 'roster.shifts|roster.review', 'ro-add': 'roster.shifts|roster.review', 'ro-put': 'roster.shifts|roster.review', 'ro-all': 'roster.shifts|roster.review', 'ro-off': 'roster.shifts|roster.review', 'r-copy': 'roster.shifts', 'ro-submit': 'roster.submit', 'ro-take': 'roster.submit', 'ro-back': 'roster.review', 'ro-approve': 'roster.review', 'ro-push': 'roster.review', 'ro-publish': 'roster.review', 'ro-publish-go': 'roster.review', 'ro-sync': 'roster.review', 'ro-again': 'roster.review', 'te-edit': 'roster.hours', 'te-ok': 'roster.hours', 'ask-ok': 'roster.clockfor', 'ask-end': 'roster.clockfor', 'ck-key': 'timetable.kiosk', 'ck-pick': 'timetable.kiosk', 'ck-in': 'timetable.kiosk', 'ck-clock': 'timetable.kiosk', 'ck-set': 'timetable.kiosk', 'ck-pad': 'timetable.kiosk', 'ck-send': 'timetable.kiosk', 'ck-staff': 'timetable.kiosk', 'ck-more': 'timetable.kiosk', 'ck-home': 'timetable.kiosk',
  'party-new': 'parties.list', 'party-edit': 'parties.list', 'party-st': 'parties.list', 'party-del': 'parties.list', 'prod-new': 'shop.products', 'prod-edit': 'shop.products', 'prod-del': 'shop.products', stock: 'shop.stock',
  'pr-new': 'prints.requests', 'pr-cancel': 'prints.requests|prints.approve', 'pr-decide': 'prints.approve', 'pr-ordered': 'prints.order', 'pr-recv': 'prints.order',
  'daily-test': 'settings.studio', 'daily-preview': 'settings.studio', 'cl-new': 'settings.closures', 'cl-del': 'settings.closures', 'staff-active': 'settings.staff', 'staff-roster': 'settings.staff', 'staff-add': 'settings.staff', 'staff-course': 'settings.staff', 'staff-edit': 'settings.staff', 'pin-new': 'settings.staff', 'pin-text': 'settings.staff', 'photo-pick@k=staff': 'settings.staff', 'photo-del@k=staff': 'settings.staff',
  'efc-check': 'settings.efc:read', 'efc-pull': 'settings.efc', 'efc-levels': 'settings.efc', 'efc-sync': 'settings.efc', 'efc-writecheck': 'settings.efc', 'efc-push': 'settings.efc', 'efc-packages': 'settings.efc:read', 'efc-pay-mode': 'settings.efc', 'ghl-check': 'settings.ghl:read', 'ghl-pull': 'settings.ghl',
  'pr-open': 'settings.privacy:read', 'priv-new': 'settings.privacy', 'pr-step': 'settings.privacy', 'pr-erase': 'settings.privacy', 'pr-done': 'settings.privacy', 'pr-no': 'settings.privacy',
  'pb-new': 'problems.report', 'pb-open': 'problems.handle', 'cert-edit': 'settings.certs',
  'pv-slot': 'privates.book', 'pv-cancel': 'privates.book', 'pv-paid': 'privates.book', 'pv-mark': 'privates.book|privates.mine', 'pv-time-new': 'privates.book|privates.mine', 'pv-time-del': 'privates.book|privates.mine', 'pv-type-edit': 'privates.types'
};
const FORM_NEED = {
  obs: 'families.observations',
  task: 'today.tasks', checks: 'settings.checklists', script: 'settings.scripts', 'text-family': 'inbox.send', 'email-family': 'inbox.send', 'in-note': 'inbox.chats', 'care-log@k=missing': 'care.missing', 'care-log@k=new': 'care.fresh', 'care-log@k=overdue': 'care.overdue',
  family: 'families.list', student: 'families.children', note: 'families.notes', enrol: 'families.classes', class: 'timetable.classes', 'wl-add': 'timetable.waitlist', pass: 'passes.list', trial: 'passes.list', 'pass-no': 'passes.outcome', join: NEED.join,
  calitem: 'calendar.dates', caltheme: 'calendar.dates+calendar.public', hold: 'memberships.holds', cancel: 'memberships.cancels', change: 'memberships.changes', 'rec@k=hold': 'memberships.holds', 'rec@k=cancel': 'memberships.cancels', skill: 'progress.skills', level: 'progress.levels', levelskill: 'progress.levels', lvpaste: 'progress.levels', move: 'progress.ready', lesson: 'learn.lessons', lsection: 'learn.lessons', joinform: 'passes.joining',
  gtodo: 'grading.prep', gvideo: 'grading.videos', gmark: 'grading.mark',
  idea: 'ideas.ask', 'evp-back': 'events.approve', 'idea-answer': 'ideas.ask', 'idea-say': 'ideas.approve', evt: 'events.list', 'ev-out': 'events.students', 'ev-move': 'events.students', 'ev-day': 'events.list', 'ev-group': 'events.list', 'ws-guest': 'events.students', rc: 'events.cards|events.cards_approve', 'evp-edit': 'events.build', 'evp-ask': 'claude.use+events.build', 'evp-keep': 'events.build', auto: 'automations.wording', wf: 'workflows.list', 'wf-step': 'workflows.list', 'ai-wf': 'claude.use+workflows.list',
  'opt-add': 'mail.optouts', 'sup-add': 'mail.optouts', inc: 'incidents.reports', shift: 'roster.shifts|roster.review', 'ro-add': 'roster.shifts|roster.review', 'ro-put': 'roster.shifts|roster.review', 'ro-all': 'roster.shifts|roster.review', 'ro-submit': 'roster.submit', 'ro-back': 'roster.review', 'ro-set': 'roster.review', 'ro-pay': 'roster.money', te: 'roster.hours', party: 'parties.list', product: 'shop.products', stock: 'shop.stock', 'pr-new': 'prints.requests', 'pr-ordered': 'prints.order',
  studio: 'settings.studio', staff: 'settings.staff', staffedit: 'settings.staff', plan: 'settings.plans', 'ghl-loc': 'settings.ghl', 'ghl-cals': 'settings.ghl', 'cl-new': 'settings.closures',
  'pb-new': 'problems.report', 'pb-reply': 'problems.handle', cert: 'settings.certs',
  'pv-book': 'privates.book', 'pv-time': 'privates.book|privates.mine', 'pv-type': 'privates.types'
};
/** The permission a button or form needs, given its data attributes. */
const needOf = (map, k, d) => { const s = Object.keys(map).find(x => { const [n, c] = x.split('@'); return c && n === k && d[c.split('=')[0]] === c.split('=')[1]; }); return map[s || k]; };
const allowed = (map, k, d) => { const n = needOf(map, k, d || {}); return !n || may(n); };
const NO_PERM = 'Your permissions don\'t include this. An owner can change them in Settings, Staff access.';
/** Hides the buttons, links and Save buttons this person can't use. Read only forms stay readable. */
function permCss() {
  const sel = (attr, k) => { const [n, c] = k.split('@'); return `[${attr}="${n}"]` + (c ? `[data-${c.split('=')[0]}="${c.split('=')[1]}"]` : ''); }, no = m => Object.keys(m).filter(k => !may(m[k])), out = [];
  no(NEED).forEach(k => { const s = sel('data-act', k); out.push(`${s}:not(input):not(.star){display:none!important}input${s},.star${s}{pointer-events:none;opacity:.75}`); });
  no(FORM_NEED).forEach(k => { const s = sel('data-form', k); out.push(`${s} button:not([type=button]){display:none!important}${s} :is(input,select,textarea){pointer-events:none;background:transparent}`); });
  Object.keys(SCREEN_NEED).filter(k => !canOpen(k)).forEach(k => { const s = `:is(a[href="#/${k}"],a[href^="#/${k}/"])`; out.push(`${s}:is(.btn,.see-all){display:none!important}${s}{pointer-events:none}`); });
  let el = document.getElementById('permCss'); if (!el) { el = document.createElement('style'); el.id = 'permCss'; document.head.appendChild(el); }
  const css = out.join('\n'); if (el.textContent !== css) el.textContent = css;
}

const fam = id => S._families[id] || {};
const kids = fid => S.students.filter(s => s.family_id === fid).sort((a, b) => a.first.localeCompare(b.first));
const sname = s => s ? `${s.first} ${s.last}` : '';
const fname = f => f ? `${f.parent_first} ${f.parent_last}` : '';
const cls = id => S._classes[id];
const progOf = c => S._programs[c && c.program_id] || {};
const classLabel = c => c ? `${c.name} · ${DAYS[c.day].slice(0, 3)} ${fmtT(c.start_time)} · ${(S._age[c.age_group] || {}).name || ''}` : '';
const activeEnrol = (sid, d = today()) => S.enrolments.filter(e => e.student_id === sid && e.start_date <= d && (!e.end_date || e.end_date >= d));
const membership = sid => S.memberships.filter(m => m.student_id === sid && m.status !== 'ended').sort((a, b) => b.start_date.localeCompare(a.start_date))[0];
const holdOn = (sid, d) => S.holds.find(h => h.student_ids.includes(sid) && ['signed', 'active', 'sent'].includes(h.status) && h.start_date <= d && h.end_date > d);
const YEARS = ['Pre', 'K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const yearLabel = y => y === 'Pre' ? 'Preschool' : y === 'K' ? 'Kindergarten' : y ? 'Year ' + y : '';
function groupsFor(y) {
  if (!y) return null;
  if (y === 'Pre') return ['tiny'];
  if (['K', '1', '2'].includes(y)) return ['shooting', 'open'];
  const n = Number(y);
  if (n <= 5) return ['shining', 'y3to12', 'open'];
  if (n <= 8) return ['future', 'futureall', 'y3to12', 'open'];
  return ['all', 'futureall', 'y3to12', 'open'];
}
/** A date of birth that can't be right, in words. Every form that asks for one uses this, and the database refuses them too (0089). */
const dobBad = d => !d ? '' : d > today() ? 'That date of birth is in the future.' : d < addDays(today(), -36525) ? 'Check the year in the date of birth.' : '';
/** The school years a child with this birthday could be in on a day, by the NSW rule (turning 5 by 31 July can start, everyone starts by 6). Under 3 and a half, or finished school: none. */
function yearsFor(dob, on = today()) {
  const g = +addDays(on, 14).slice(0, 4) - +dob.slice(0, 4) - 5, half = new Date(+dob.slice(0, 4) + 3, +dob.slice(5, 7) + 5, +dob.slice(8, 10)).toLocaleDateString('en-CA'); // late December counts as the new school year
  return (dob.slice(5) <= '07-31' ? [g, g - 1] : [g - 1]).filter(n => n <= 12 && (n >= 0 || half <= on)).map(n => n < 0 ? 'Pre' : n ? String(n) : 'K');
}
const starGroup = y => { const g = groupsFor(y); return g ? S._age[g[0]] : null; };
const eligible = (s, c) => { const g = groupsFor(s.school_year); return !g || g.includes(c.age_group) || c.age_group === 'star'; };
function roster(cid, d) {
  const c = cls(cid); const out = new Map();
  S.enrolments.filter(e => e.class_id === cid && e.start_date <= d && (!e.end_date || e.end_date >= d)).forEach(e => {
    const s = S._students[e.student_id]; if (s && ['active', 'cancelling', 'hold'].includes(s.status) && !holdOn(s.id, d)) out.set(s.id, { s, kind: 'regular' });
  });
  S.trials.filter(t => t.first_class_id === cid && t.pass_start === d && !['not_joining'].includes(t.status)).forEach(t => { const s = S._students[t.student_id]; if (s && !out.has(s.id)) out.set(s.id, { s, kind: 'pass' }); });
  (S.pass_picks || []).filter(p => p.class_id === cid && p.date === d && p.trial_id).forEach(p => { const t = S.trials.find(x => x.id === p.trial_id), s = t && t.status !== 'not_joining' && S._students[t.student_id]; if (s && !out.has(s.id)) out.set(s.id, { s, kind: 'pass' }); });
  (S.makeups || []).filter(m => m.status === 'booked' && m.booked_class_id === cid && m.booked_date === d).forEach(m => { const s = S._students[m.student_id]; if (s && !out.has(s.id)) out.set(s.id, { s, kind: 'makeup', booked: true }); });
  S.attendance.filter(a => a.class_id === cid && a.date === d).forEach(a => { const s = S._students[a.student_id]; if (s && !out.has(s.id)) out.set(s.id, { s, kind: a.status === 'trial' ? 'pass' : 'makeup' }); });
  return [...out.values()].sort((a, b) => a.s.first.localeCompare(b.s.first));
}
// a free trial is one class: it starts and ends the same day. Anything longer is the 7-day class pass.
const oneClass = t => t.pass_end === t.pass_start, passUrl = tok => DB.demo ? pageUrl('pass', tok) : `${hubBase()}/p/${tok}`, passLink = t => t.plan_token ? passUrl(t.plan_token) : ''; // the short link: site/_redirects
const passChip = (sid, d) => chip(S.trials.some(t => t.student_id === sid && oneClass(t) && t.pass_start === d) ? 'Free trial' : 'Class pass', 'brand');
const regularCount = cid => S.enrolments.filter(e => e.class_id === cid && (!e.end_date || e.end_date >= today())).filter(e => { const s = S._students[e.student_id]; return s && s.status !== 'past'; }).length;
const nextDate = (day, from = today()) => { let d = from; while (dow(d) !== day) d = addDays(d, 1); return d; };

const m9 = v => String(v || '').replace(/\D/g, '').slice(-9);
const efcFor = f => uniq([m9(f.mobile), m9(f.mobile2)].filter(Boolean)).flatMap(k => S._efc9[k] || []);
// 22 Dec 2026: a student's EFC row (same family mobile, then the name), and their levels from EFC
const nm = x => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
function efcStudent(s) { const rows = efcFor(fam(s.family_id)); return rows.find(m => nm(m.student) === nm(s.first + s.last)) || rows.find(m => nm(m.student).startsWith(nm(s.first)) && rows.filter(r => nm(r.student).startsWith(nm(s.first))).length === 1) || null; }
const efcLevels = s => { const m = efcStudent(s); return m && Array.isArray(m.levels) ? m.levels.filter(x => x.g) : []; };
const levelChips = s => stuLevels(s).map(x => UX.level(x.g, x.p)).join(' ');
const ghlOn = () => !DB.demo && !!(S.ghl && S.ghl.location_id);
const ghlSends = () => ghlOn() && !!S.ghl.send_on;
const ghlFor = f => uniq([m9(f.mobile), m9(f.mobile2)].filter(Boolean)).flatMap(k => S._ghl9[k] || []);
// photos: only a parent's "yes" is a yes. Not asked yet counts as no.
const photoChip = s => s.media_ok === true ? '' : s.media_ok === false ? chip('No photos', 'warn') : chip('Photos not asked');
const optedOut = (ch, to) => ch === 'sms' ? (S.text_suppress || []).some(x => x.mobile9 === m9(to)) : !!to && (S.mail_suppress || []).some(x => x.email.toLowerCase() === String(to).trim().toLowerCase());
// the way out that goes on every marketing message (GHL adds it by itself; this is for ones sent from the studio phone or mail app)
const withOptOut = o => { const a = S._auto[o.automation]; if (!a || a.audience === 'staff' || a.marketing === false) return o.body; return o.channel === 'sms' ? (/reply stop/i.test(o.body) ? o.body : o.body + '\nReply STOP to opt out') : o.body + (o.unsub_token ? '\n\nUnsubscribe: ' + pageUrl('unsub', o.unsub_token) : ''); };
const famBy9 = k => S.families.find(f => [m9(f.mobile), m9(f.mobile2)].includes(k));
function efcFlags(m) {
  const t = today(), days = m.last_attended ? Math.round((parse(t) - parse(m.last_attended)) / 864e5) : null, out = [];
  const fm = S.families.find(f => [m9(f.mobile), m9(f.mobile2)].includes(m.mobile9));
  const onHold = fm && kids(fm.id).some(s => holdOn(s.id, t));
  if (!m.next_invoice && (days === null || days > 60) && !onHold) out.push(['Possible ghost', 'warn']);
  if (m.next_invoice && days !== null && days > 30 && !onHold) out.push(['Billing, not training', 'err']);
  if (owes(m) && may('money.paid:read|care.overdue:read')) out.push([seePaid() ? 'Overdue ' + money(m.overdue) : 'Overdue', 'err']);
  if (!fm) out.push(['Not in the hub', '']);
  return { days, flags: out, fm };
}

// ---------- UI primitives ----------
function toast(t) { const el = document.createElement('div'); el.className = 'toast'; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 2600); }
function modal(title, html, opts = {}) {
  closeModal();
  if (KEPT && KEPT.auto && KEPT.title === title && KEPT.html === html && KEPT.hash === location.hash) return keptOpen();
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = `<div class="box ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="top"><h2 style="margin:0">${esc(title)}</h2><button class="x" data-act="close" aria-label="Close">×</button></div>${html}</div>`;
  m.addEventListener('mousedown', e => { if (e.target === m) closeModal('kept'); });
  m._from = { title, html, hash: location.hash };
  document.body.appendChild(m);
  const f = m.querySelector('input:not([type=hidden]),select,textarea'); if (f && !opts.nofocus) f.focus();
}
// Closing a pop-up with a half-filled form keeps it: 'kept' (back, a tap outside, another screen) opens it again as it was left, x only offers to.
let KEPT = null;
function closeModal(how) {
  const m = $('#modal'); if (!m) return; m.remove();
  if (!how || !m._from || !m._typed || !m.querySelector('[data-form]')) return;
  KEPT = Object.assign({ node: m, auto: how === 'kept' }, m._from);
  const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = 'We kept what you typed. <button class="link" data-act="kept-open">Open it again</button>';
  document.querySelectorAll('.toast .link').forEach(x => x.parentNode.remove()); document.body.appendChild(el); setTimeout(() => el.remove(), 8000);
}
function keptOpen() { const k = KEPT; KEPT = null; if (!k) return; closeModal(); document.querySelectorAll('.toast .link').forEach(x => x.parentNode.remove()); document.body.appendChild(k.node); toast('Picked up where you left off'); }
document.addEventListener('input', e => { const m = e.target.closest && e.target.closest('#modal'); if (m && e.target.closest('[data-form]')) m._typed = true; }, true);

// ---------- getting around ----------
// Each screen's place in the history is numbered (state.i), so lists come back at the same scroll and "Back" knows if there is anywhere to go.
const TRAIL = { i: 0, y: {}, h: {} };
const goTo = h => Back.go(h);
/** Change screen without adding a step: the next conversation, another date, after deleting what was on screen. */
function swapTo(h) { if (Back.at()) return Back.clear(() => swapTo(h)); if (TRAIL.i > 0 && TRAIL.h[TRAIL.i - 1] === h) return history.back(); history.replaceState({ i: TRAIL.i }, '', h); onScreen(); }
const PARENT = { family: 'families', class: 'timetable', eventpack: 'events', build: 'events', grading: 'learn' };
const parentOf = r => '#/' + (PARENT[r.name] || (r.args.length ? r.name : 'today'));
const backBtn = () => `<button class="btn" data-act="nav-back" aria-label="Back">‹ Back</button>`;
const gone = (what, hash, label) => head(what + ' not found', '') + `<div class="card"><p style="margin:0 0 12px">It may have been deleted, or the link is old.</p><a class="btn pri" href="${hash}">${label}</a></div>`;
const locked = () => sessionStorage.getItem('kiosk-lock') === '1' ? 'kiosk' : sessionStorage.getItem('tv-lock') === '1' ? 'tv' : '';
function onScreen() {
  if (!S.me || !S.me.id) return; // not signed in yet
  if (locked() && route().name !== locked()) history.replaceState({ i: TRAIL.i }, '', '#/' + locked());
  TRAIL.h[TRAIL.i] = location.hash; closeModal('kept'); if ($('#qs')) qsClose(); ckReset(true);
  draw();
}
window.addEventListener('hashchange', () => {
  if (!S.me || !S.me.id) return;
  TRAIL.y[TRAIL.i] = window.scrollY;
  const st = history.state, seen = !!st && st.i != null;
  if (seen) TRAIL.i = st.i; else { TRAIL.i++; history.replaceState({ i: TRAIL.i }, ''); }
  const y = seen ? TRAIL.y[TRAIL.i] || 0 : 0; onScreen(); window.scrollTo(0, y);
});
/** Opened from a link or an alert: put the screens it belongs to underneath, so back goes there and not out of the hub. */
function navStart() {
  history.scrollRestoration = 'manual';
  try { if (localStorage.getItem('kiosk-lock') === '1' && (navigator.standalone || matchMedia('(display-mode: standalone)').matches)) sessionStorage.setItem('kiosk-lock', '1'); } catch (e) {}
  const st = history.state;
  if (st && st.i != null) { TRAIL.i = st.i; try { Object.assign(TRAIL, JSON.parse(sessionStorage.getItem('nav') || '{}'), { i: st.i }); } catch (e) {} }
  else {
    const r = route(), here = location.hash, up = here ? parentOf(r) : '#/today', chain = r.name === 'today' || locked() || ['kiosk', 'tv'].includes(r.name) ? [] : up === '#/today' ? [up] : ['#/today', up];
    chain.concat(here || '#/today').forEach((h, i) => { TRAIL.i = i; history[i ? 'pushState' : 'replaceState']({ i }, '', h); TRAIL.h[i] = h; });
  }
  Back.start({
    depth: () => (route().name === 'build' && UI.evb && UI.evb.picked && UI.evb.a.kind ? 1 : 0) + ($('#modal') || $('#qs') ? 1 : 0),
    close: n => {
      if ($('#qs')) qsClose(); else if ($('#modal')) closeModal('kept');
      else if (route().name === 'build' && UI.evb) { UI.evb.kind = UI.evb.a.kind; UI.evb.a.kind = ''; window.scrollTo(0, 0); draw(); }
    },
    forward: () => { if (route().name === 'build' && UI.evb && UI.evb.kind) { UI.evb.a.kind = UI.evb.kind; draw(); } },
    unsaved: () => { const m = $('#modal'); return !!m && !!m._typed; }
  });
  new MutationObserver(Back.sync).observe(document.body, { childList: true });
  if (locked()) onScreen();
}
window.addEventListener('pagehide', () => { TRAIL.y[TRAIL.i] = window.scrollY; try { sessionStorage.setItem('nav', JSON.stringify({ y: TRAIL.y, h: TRAIL.h })); } catch (e) {} });
// back to a page the browser had kept: if they signed out meanwhile, don't show it
window.addEventListener('pageshow', async e => { if (e.persisted && S.me && !DB.demo && !(await DB.auth.session().catch(() => null))) { $('#app').innerHTML = ''; location.reload(); } });
// links: close what is open first, and data-swap links don't add a step
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
  if ('swap' in a.dataset) { e.preventDefault(); swapTo(a.getAttribute('href')); } else if (Back.at()) { e.preventDefault(); if (location.hash === a.getAttribute('href')) closeModal('kept'); else goTo(a.getAttribute('href')); }
});
const chip = (t, k = '') => `<span class="chip ${k}">${esc(t)}</span>`;
const STATUS = { waiting: 'warn', awaiting: 'warn', declined: '', makeups: '', saved: 'ok', failed: 'err', active: 'ok', trial: 'brand', lead: '', hold: 'warn', cancelling: 'err', past: '', sent: 'warn', signed: 'brand', done: 'ok', ended: '', withdrawn: '', booked: 'brand', attended: 'ok', no_show: 'err', joined: 'ok', not_joining: '', recorded: '', queued: 'warn', skipped: '' };
const LABEL = { waiting: 'Waiting on the owner', awaiting: 'Needs the owner', makeups: 'No hold needed: make-ups', cancelling: 'Cancelling', saved: 'Saved: staying', done: 'Done', failed: 'Failed', sent: 'Waiting to sign', signed: 'Signed', no_show: 'No show', not_joining: 'Not joining', queued: 'Ready to send', recorded: 'Record only', booked: 'Pass booked' };
const st = s => chip(LABEL[s] || (s[0].toUpperCase() + s.slice(1)), STATUS[s] || '');
const opt = (v, t, sel) => `<option value="${esc(v)}" ${String(sel) === String(v) ? 'selected' : ''}>${esc(t)}</option>`;
const field = (label, input, cls = '') => `<label class="f ${cls}">${esc(label)}${input}</label>`;
const inp = (name, val = '', type = 'text', extra = '') => `<input name="${name}" type="${type}" value="${esc(val)}" ${extra}>`;
function classOptions(sel, filter = () => true) {
  return DAYS.slice(0, 6).map((d, i) => {
    const cs = S.classes.filter(c => c.active && c.day === i && filter(c));
    return cs.length ? `<optgroup label="${d}">${cs.map(c => opt(c.id, `${fmtT(c.start_time)} ${c.name} (${(S._age[c.age_group] || {}).name})`, sel)).join('')}</optgroup>` : '';
  }).join('');
}
function audit(action, detail) { DB.insert('audit', { action, detail }).catch(() => {}); }
async function guard(fn, okMsg) {
  try { await fn(); if (okMsg) toast(okMsg); } catch (e) { console.error(e); toast('Something went wrong: ' + e.message); }
}

// ---------- automations ----------
const SAMPLE = { parent: 'Jane', students: 'Leo', studio: 'Ascendance Academy', phone: '0432 997 949', ref: 'HLD-0123', link: 'https://hub.example/sign/?t=abc123',
  start: 'Monday 11 January 2027', end: 'Monday 8 February 2027', back: 'Monday 8 February 2027', notice_start: 'Monday 4 January 2027',
  last_payment: 'Wednesday 3 February 2027', last_class: 'Wednesday 3 February 2027', plan: '1 class a week', effective: 'Monday 11 January 2027',
  pass_start: 'Mon 11 Jan', pass_end: 'Sun 17 Jan', first_class: 'Acro, Mon 11 Jan at 4:40pm', time: '4:40pm', day_name: 'Monday', address: '9A Resolution Drive, Caringbah NSW 2229', friend_link: 'https://hub.ascendance-online.com/f/k7hm2pqx9rvt', pass_link: 'https://hub.ascendance-online.com/p/k7hm2pqx9rvt', reason: 'Timing', staff: 'Sarah', class: 'Acro Mondays at 4:40pm', round: '2027', app: 'https://hub.ascendance-online.com/me/?t=abc123', level: 'Level 1', discipline: 'acro' };
const render = (tpl, v) => String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m);
const hasEmoji = s => /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u.test(s);
function vars(f, studs, extra) {
  return Object.assign({ parent: f.parent_first, students: listNames(studs.map(s => s.first)), studio: S.studio.name, phone: S.studio.phone, staff: (S.me && S.me.name || '').split(' ')[0], app: f.portal_token ? pageUrl('me', f.portal_token) : '' }, extra || {});
}
async function queue(key, f, v, related) {
  const a = S._auto[key]; if (!a || a.mode === 'off') return null;
  let to_name, to_addr;
  if (a.audience === 'staff') { const o = S.staff.find(s => s.role === 'owner' && s.active) || {}; to_name = o.name; to_addr = a.channel === 'sms' ? o.mobile : o.email; }
  else { to_name = fname(f); to_addr = a.channel === 'sms' ? f.mobile : f.email; }
  const row = { automation: key, family_id: a.audience === 'family' ? f.id : null, channel: a.channel, to_name, to_addr: to_addr || null,
    subject: a.subject ? render(a.subject, v) : null, body: render(a.body, v), status: a.mode === 'send' ? 'queued' : 'recorded', related: related || null };
  try { return await DB.insert('outbox', row); } catch (e) { if (/outbox_related_once|duplicate/i.test(e.message)) return null; throw e; }
}
// the text with their link to book in the rest of the pass; it has already gone if they paid online (one per link)
const passPickText = (f, studs, tok) => tok ? queue('pass_pick', f, vars(f, studs, { pass_link: passUrl(tok) }), 'pass_pick:' + tok) : null;
function signUrl(token) {
  const base = S.studio.sign_base || new URL('sign/', location.href.split('#')[0].split('?')[0]).href;
  return base + (base.includes('?') ? '&' : '?') + 't=' + token + (DB.demo ? '&demo=1' : '');
}

// ---------- daily sweep: status changes and timed messages (idempotent; safe from any device) ----------
let sweeping = false;
async function sweep() {
  if (sweeping) return; sweeping = true;
  const t = today(); const recent = d => d >= addDays(t, -3); let dirty = false;
  try {
    // each part runs on the devices of people who may change those records
    if (may('memberships.holds+memberships.cancels')) await holdCxTick();
    for (const r of S.sign_requests.filter(r => r.status === 'signed')) {
      const rec = (r.kind === 'hold' ? S.holds : r.kind === 'cancel' ? S.cancellations : S.changes).find(x => x.id === r.record_id); if (!rec) continue;
      const f = fam(r.family_id), ss = (rec.student_ids || [rec.student_id]).map(id => S._students[id]).filter(Boolean);
      const v = vars(f, ss, { ref: rec.ref, start: fmtLong(rec.start_date), back: fmtLong(rec.end_date), notice_start: fmtLong(rec.notice_start), last_payment: fmtLong(rec.last_payment), last_class: fmtLong(rec.last_class) });
      if (S._auto[r.kind + '_signed']) await queue(r.kind + '_signed', f, v, r.kind + '_signed:' + rec.id);
    }
    if (may('memberships.cancels')) for (const c of S.cancellations) {
      const f = fam(c.family_id), ss = c.student_ids.map(id => S._students[id]).filter(Boolean);
      const v = vars(f, ss, { ref: c.ref, last_class: fmtLong(c.last_class), reason: c.reason });
      if (['sent', 'signed'].includes(c.status) && c.last_class && addDays(c.last_class, -2) <= t && c.last_class >= t) await queue('cancel_sendoff', f, v, 'cancel_sendoff:' + c.id);
      // an early stop nobody decided on finishes at the full notice (only an approver's device may close it)
      if ((['sent', 'signed'].includes(c.status) || (c.status === 'awaiting' && may('memberships.cancels_approve'))) && c.last_class && c.last_class < t) {
        await DB.update('cancellations', c.id, { status: 'done' });
        for (const s of ss) {
          await DB.update('students', s.id, { status: 'past' });
          for (const e of activeEnrol(s.id)) await DB.update('enrolments', e.id, { end_date: c.last_class });
          const m = membership(s.id); if (m) await DB.update('memberships', m.id, { status: 'ended', end_date: c.last_payment });
        }
        if (kids(f.id).every(s => s.status === 'past' || ss.includes(s))) await DB.update('families', f.id, { status: 'past' });
        // they have left, so nobody should be asked to restart billing for a hold they still had
        const gone = id => ss.some(s => s.id === id) || (S._students[id] || {}).status === 'past';
        if (may('memberships.holds')) for (const h of S.holds.filter(h => HOLD_OPEN.includes(h.status) && h.student_ids.some(id => ss.some(s => s.id === id)) && h.student_ids.every(gone))) {
          await DB.update('holds', h.id, { status: 'cancelling', staff_note: addNote(h.staff_note, `Closed: they finished with ${c.ref}.`) });
          for (const sr of S.sign_requests.filter(x => x.record_id === h.id && x.status === 'open')) await DB.update('sign_requests', sr.id, { status: 'void' });
        }
        dirty = true;
      }
      if (['sent', 'signed', 'done'].includes(c.status) && c.last_class && c.last_class < t && recent(addDays(c.last_class, 1))) await queue('cancel_survey', f, v, 'cancel_survey:' + c.id);
    }
    if (may('passes.list')) for (const tr of S.trials) {
      const f = fam(tr.family_id), s = S._students[tr.student_id]; if (!s) continue;
      const v = vars(f, [s], { pass_start: fmtD(tr.pass_start), pass_end: fmtD(tr.pass_end), pass_link: passLink(tr) });
      const visits = S.attendance.filter(a => a.student_id === s.id && a.date >= tr.pass_start && a.date <= tr.pass_end);
      if (tr.status === 'booked' && visits.length) { await DB.update('trials', tr.id, { status: 'attended' }); dirty = true; }
      if (tr.status === 'booked' && !visits.length && tr.pass_end < t) { await DB.update('trials', tr.id, { status: 'no_show' }); dirty = true; }
      if (['booked', 'attended'].includes(tr.status) && addDays(tr.pass_start, 3) <= t && tr.pass_end >= t) await queue('pass_midway', f, v, 'pass_midway:' + tr.id);
      if (!oneClass(tr) && tr.status === 'attended' && tr.pass_end < t && recent(addDays(tr.pass_end, 1))) await queue('pass_end', f, v, 'pass_end:' + tr.id); // the rest of the follow-up runs in the database: trial_follow_up()
    }
    if (may('timetable.roll')) for (const m of S.makeups) {
      if (m.status === 'booked' && m.booked_date < t && !S.attendance.some(a => a.student_id === m.student_id && a.class_id === m.booked_class_id && a.date === m.booked_date && a.status !== 'absent')) { await DB.update('makeups', m.id, m.expires_on < t ? { status: 'expired' } : { status: 'owed', booked_class_id: null, booked_date: null }); dirty = true; }
      if (m.status === 'owed' && m.expires_on < t) { await DB.update('makeups', m.id, { status: 'expired' }); dirty = true; }
      if (m.status === 'owed' && m.source !== 'sunday' && m.missed_date === addDays(t, -1) && !S.attendance.some(a => a.student_id === m.student_id && a.class_id === m.missed_class_id && a.date === m.missed_date && a.source === 'parent')) { const s = S._students[m.student_id]; if (s) await queue('makeup_owed', fam(s.family_id), vars(fam(s.family_id), [s]), 'makeup_owed:' + m.student_id + ':' + m.missed_date); }
    }
    // keep-in-touch texts: each one once per family (or per absence / birthday)
    const once = async (key, f, v, rel) => { if (!S._auto[key] || S._auto[key].mode === 'off' || S.outbox.some(o => o.related === rel)) return; await queue(key, f, v, rel); };
    if (may('automations.queue')) try {
      for (const { s, f, last, days } of careLists(true).missing) if (days <= 21) await once('miss_you', f, vars(f, [s]), 'miss_you:' + s.id + ':' + last);
      for (const f of S.families.filter(f => f.status === 'active')) {
        const start = kids(f.id).map(s => (membership(s.id) || {}).start_date).filter(Boolean).sort()[0]; if (!start) continue;
        const day = Math.round((parse(t) - parse(start)) / 864e5), ks = kids(f.id).filter(s => s.status === 'active');
        if (day >= 7 && day <= 10) await once('new_week1', f, vars(f, ks), 'new_week1:' + f.id);
        if (day >= 28 && day <= 31) await once('new_week4', f, vars(f, ks), 'new_week4:' + f.id);
      }
      for (const s of S.students.filter(s => s.dob && ['active', 'hold', 'trial'].includes(s.status) && s.dob.slice(5) === t.slice(5))) await once('birthday', fam(s.family_id), vars(fam(s.family_id), [s]), 'birthday:' + s.id + ':' + t.slice(0, 4));
    } catch (e) { console.error('care texts', e); }
    try { await customSweep(t); } catch (e) { console.error('workflows', e); }
    await load(dirty ? undefined : ['outbox']);
  } catch (e) { console.error('sweep', e); }
  sweeping = false;
}

// ---------- shell & router ----------
// Headings fold away in the admin hub's menu (navFold). An empty heading starts the ones that always show at the bottom.
const NAV = [['today', 'My Day', 'Today'], ['approvals', 'Approvals', 'Approvals'], ['inbox', 'Inbox', 'Inbox'], ['care', 'Keep in touch', 'Keep in touch'],
  ['hd', 'Students'], ['families', 'Families', 'Families'], ['timetable', 'Timetable', 'Classes'], ['memberships', 'Holds & cancels', 'Holds'], ['privates', 'Private lessons', 'Privates'], ['progress', 'Progress', 'Progress'], ['learn', 'Lessons', 'Lessons'],
  ['hd', 'New families'], ['trial', 'Book a trial', 'Trial'], ['passes', 'Class passes', 'Passes'], ['recommend', 'Recommendations', 'Recommend'],
  ['hd', 'Events'], ['calendar', 'Yearly calendar', 'Calendar'], ['events', 'Events', 'Events'], ['ideas', 'Ideas', 'Ideas'], ['parties', 'Birthday parties', 'Parties'],
  ['hd', 'Messages'], ['automations', 'Texts & emails', 'Texts & emails'], ['workflows', 'Workflows', 'Workflows'], ['mail', 'Family emails', 'Emails'], ['messages', 'Automatic messages', 'Auto texts'],
  ['hd', 'Studio'], ['roster', 'Roster & hours', 'Roster'], ['incidents', 'Incidents', 'Incidents'], ['shop', 'Shop & stock', 'Shop'], ['prints', 'Print requests', 'Prints'], ['kiosk', 'Check-in kiosk', 'Check-in'], ['tv', 'Foyer TV', 'Foyer TV'],
  ['hd', ''], ['dashboard', 'Dashboard', 'Dashboard'], ['problems', 'Report a problem', 'Problems'], ['settings', 'Settings', 'Settings']];
const MOBILE_NAV = ['today', 'timetable', 'families', 'inbox'];
function route() { const h = location.hash.replace(/^#\/?/, '').split('/'); return { name: h[0] || 'today', args: h.slice(1).map(decodeURIComponent) }; }
function counts() {
  const t = today();
  return {
    passes: S.trials.filter(x => ['booked', 'attended', 'no_show'].includes(x.status) && x.pass_end < t).length + webNew().length + joinsOpen().filter(j => j.status === 'signed' && !j.why).length,
    recommend: joinsOpen().filter(j => j.status === 'signed' && j.why).length,
    memberships: S.holds.filter(h => { const g = holdStage(h); return g && g !== 'onhold'; }).length + S.cancellations.filter(c => cxStage(c)).length + S.changes.filter(c => c.status === 'signed').length,
    messages: S.outbox.filter(o => o.status === 'queued').length,
    inbox: (typeof IN !== 'undefined' && IN.counts.unread) || 0,
    incidents: (S.incidents || []).filter(i => i.status === 'open').length,
    shop: (S.products || []).filter(x => x.active && x.stock <= x.low_at).length,
    parties: (S.parties || []).filter(x => x.status === 'enquiry').length,
    ideas: (S.ideas || []).filter(i => may('ideas.approve') ? i.status === 'sent' && !i.event_id : i.status === 'question').length,
    approvals: (() => { try { return approvalItems().length; } catch (e) { return 0; } })(),
    prints: may('prints.approve') ? (S.print_requests || []).filter(x => x.status === 'requested').length : (S.print_requests || []).filter(x => x.status === 'approved').length,
    privates: pvToFinish().length,
    problems: may('problems.handle') ? (S.problems || []).filter(x => x.status === 'new').length : 0,
    events: (S.events || []).filter(e => e.status !== 'done').reduce((a, e) => a + evStats(e.id).toOrder, 0),
    care: (() => { try { const c = careLists(); return c.missing.length + c.fresh.length + c.overdue.length; } catch (e) { return 0; } })()
  };
}
function shell(inner) {
  ideaAsk();
  const r = route(), n = counts();
  return `${DB.demo ? `<div class="demo">Demo: sample families stored in this browser only. Nothing is sent. <button data-act="demo-reset">Reset demo</button></div>` : ''}
  <header class="topbar"><img src="img/logo.png" alt="Ascendance Academy">${hubSwitch()}<button class="qs-btn" data-act="qs-open">${icon('search')}<span>Search families, classes…</span></button></header>
  <div class="shell"><aside class="side"><div class="logo"><img src="img/logo.png" alt="Ascendance Academy"></div>${hubSwitch()}<button class="qs-btn" data-act="qs-open" title="Search (Ctrl K)">${icon('search')}<span>Search</span><kbd>${/Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button><nav class="nav">
  ${navGroups().map(([g, items]) => { const shut = navShut(g) && !items.some(x => navOn(r, x[0])), sum = shut ? items.reduce((a, x) => a + (n[x[0]] || 0), 0) : 0;
    return (g === null ? '' : !g ? '<div class="sep"></div>' : navFolds() ? `<button type="button" class="nav-hd" data-act="nav-fold" data-g="${g}" aria-expanded="${!shut}">${g}${sum ? `<span class="count">${sum > 99 ? '99+' : sum}</span>` : ''}${icon('chev')}</button>` : `<div class="nav-hd">${g}</div>`) + items.map(([k, t, sh]) =>
    `<a href="#/${k}" class="${navOn(r, k) ? 'on' : ''} ${mobNav().includes(k) ? '' : 'mob-hide'} ${shut ? 'shut' : ''}">${icon(k)}<span class="l">${t}</span><span class="sh">${sh}</span>${n[k] ? `<span class="count">${n[k] > 99 ? '99+' : n[k]}</span>` : ''}</a>`).join(''); }).join('')}
  <a href="javascript:void 0" class="more ${mobNav().includes(r.name) || ['family', 'class'].includes(r.name) ? '' : 'on'}" data-act="more-open">${icon('more')}<span class="sh">More</span>${navList().filter(x => x[0] !== 'hd' && !mobNav().includes(x[0])).some(x => n[x[0]]) ? '<span class="count">•</span>' : ''}</a>
  </nav><div class="me"><div class="b">${esc(S.me.name)}</div><div class="muted tiny">${esc(S.me.role)}</div><div class="row" style="gap:6px;margin-top:8px"><button class="btn sm" data-act="push-open">Phone alerts</button>${DB.demo || !window.PublicKeyCredential ? '' : '<button class="btn sm" data-act="pk-open">Passkeys</button>'}<button class="btn sm" data-act="pin-mine">My PIN</button>${DB.demo ? '' : '<button class="btn sm" data-act="signout">Sign out</button>'}</div>${installBtn()}${UX.look()}</div></aside>
  <main class="main" id="main">${inner}</main></div>`;
}
const navOn = (r, k) => r.name === k || (k === 'families' && r.name === 'family') || (k === 'timetable' && r.name === 'class') || (k === 'events' && ['build', 'eventpack'].includes(r.name)) || (k === 'learn' && r.name === 'grading');
function head(title, sub, right = '') { return `<div class="head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="row">${right}</div></div>`; }
const UI = { tab: {} };
// the side menu stays where it was scrolled to; it only moves when the page you're on can't be seen in it
function sideKeep(at) {
  const m = $('.side'), on = m && m.querySelector('.nav a.on'); if (!m) return; if (at) m.scrollTop = at;
  if (!on || !on.offsetWidth) return; const a = on.getBoundingClientRect(), b = m.getBoundingClientRect();
  if (a.bottom <= b.top || a.top >= b.bottom) m.scrollTop += a.top - b.top - (b.height - a.height) / 2;
}
// the same for a row of tabs that scrolls sideways: the chosen tab is always fully in view
function tabsKeep(was) {
  document.querySelectorAll('#main .tabs').forEach((t, i) => { if (t.scrollWidth <= t.clientWidth) return; t.scrollLeft = was[i] || 0;
    const on = t.querySelector('.on'); if (!on) return; const a = on.getBoundingClientRect(), b = t.getBoundingClientRect(); if (a.left < b.left) t.scrollLeft -= b.left - a.left + 24; else if (a.right > b.right) t.scrollLeft += a.right - b.right + 24; });
}
function draw() {
  const r = route();
  permCss();
  if (r.name === 'kiosk' && canOpen('kiosk')) { sessionStorage.setItem('kiosk-lock', '1'); try { localStorage.setItem('kiosk-lock', '1'); } catch (e) {} qsClose(); $('#app').innerHTML = kiosk(); return; }
  if (r.name === 'tv' && canOpen('tv')) { sessionStorage.setItem('tv-lock', '1'); qsClose(); tvStart(); return; }
  tvStop();
  if (r.name === 'hubs' && hubsFor().length > 1) return barePage(hubsPage());
  if (r.name === 'member' && canOpen('member')) return barePage(memberPage());
  // a link or a search result that lives in the admin hub takes them there, if they can use it
  if (!inHub(r.name, hubNow()) && canOpen(r.name) && hubsFor().includes('admin')) hubSet('admin');
  const known = SCREENS[r.name] || ['kiosk', 'tv'].includes(r.name);
  const fn = !known ? SCREENS.today : canOpen(r.name) ? SCREENS[r.name] : () => head('No access', '') + `<div class="card"><p class="muted" style="margin:0">${NO_PERM}</p></div>`;
  let html; try { html = fn(...r.args); } catch (e) { console.error(e); html = `<div class="card">This screen hit a problem: ${esc(e.message)}</div>`; }
  const y = window.scrollY, focus = document.activeElement && document.activeElement.id, was = $('.side'), at = was && was.scrollTop, tabs = [...document.querySelectorAll('#main .tabs')].map(t => t.scrollLeft);
  $('#app').innerHTML = shell(html); sideKeep(at); tabsKeep(tabs);
  if (UI.keepScroll) window.scrollTo(0, y); UI.keepScroll = false;
  afterDrawInbox(); pwaBadge(); pwaBar();
  if (r.name === 'today' && installBtn() && !localStorage.getItem('pwa-hide') && $('#main')) $('#main').insertAdjacentHTML('afterbegin', `<div class="card pwa-card row between"><div class="row"><img src="img/icon-192.png" alt="" width="40" height="40" style="border-radius:10px"><div><b>Install the hub</b><div class="muted small">Its own icon, full screen, opens instantly.</div></div></div><div class="row">${installBtn().replace(/style="[^"]*"/, '')}<button class="btn sm" data-act="pwa-hide">Not now</button></div></div>`);
  Back.sync();
  if (focus === 'main') UX.toMain(); else if (focus && document.getElementById(focus)) { const el = document.getElementById(focus); el.focus(); if (el.setSelectionRange && el.value && (el.localName === 'textarea' || /^(text|search|tel|url)$/.test(el.type))) el.setSelectionRange(el.value.length, el.value.length); }
}
async function refresh(tables) { await load(tables); UI.keepScroll = true; draw(); }
const SCREENS = {};


// ---------- Studio closures (22 Dec 2026, Mark): breaks and holidays. Settings → Studio. Kept in settings 'closures'. ----------
// On closed days: no classes on My Day, the kiosk or the TV; rolls say closed; the break doesn't count as kids missing class;
// the parent app shows no classes and make-ups can't be booked into it (the database checks that).
const closures = () => { const v = ((S.settings || []).find(x => x.key === 'closures') || {}).value; return (Array.isArray(v) ? v : []).filter(c => c && c.from && c.to).sort((a, b) => a.from.localeCompare(b.from)); };
const closedOn = d => closures().find(c => d >= c.from && d <= c.to) || null;
const closedDays = (a, b) => { let n = 0; closures().forEach(c => { const lo = a > c.from ? a : c.from, hi = b < c.to ? b : c.to; if (hi >= lo) n += Math.round((parse(hi) - parse(lo)) / 864e5) + 1; }); return n; };
// days between two dates, not counting days the studio was closed
const openDays = (a, b) => Math.max(0, Math.round((parse(b) - parse(a)) / 864e5) - closedDays(addDays(a, 1), b));
const closedNote = c => `${esc(c.name || 'Studio closed')}: closed ${fmtD(c.from)} to ${fmtD(c.to)}, back ${fmtLong(addDays(c.to, 1))}`;
function nextOpen(day) { let d = nextDate(day); for (let i = 0; i < 20 && closedOn(d); i++) d = addDays(d, 7); return d; }

// ---------- My Day ----------
SCREENS.today = () => {
  if (hubNow() === 'instructor') return teacherDay();
  const t = today(), d = dow(t), wk = addDays(t, 7);
  const shut = closedOn(t), todays = d < 6 && !shut ? S.classes.filter(c => c.active && c.day === d) : [];
  const studentsActive = S.students.filter(s => ['active', 'cancelling', 'hold'].includes(s.status)).length;
  const running = S.trials.filter(x => ['booked', 'attended'].includes(x.status) && x.pass_start <= t && x.pass_end >= t);
  const followUp = S.trials.filter(x => ['booked', 'attended', 'no_show'].includes(x.status) && x.pass_end < t);
  const monthStart = t.slice(0, 8) + '01';
  const joined = S.trials.filter(x => x.status === 'joined' && (x.created_at || '').slice(0, 10) >= addDays(monthStart, -7)).length;
  const holdsSoon = S.holds.filter(h => ['sent', 'signed', 'active'].includes(h.status) && ((h.start_date >= t && h.start_date <= wk) || (h.end_date >= t && h.end_date <= wk)));
  const lastClasses = S.cancellations.filter(c => ['sent', 'signed'].includes(c.status) && c.last_class >= t && c.last_class <= wk);
  const chase = S.sign_requests.filter(r => r.status === 'open' && (r.created_at || '').slice(0, 10) <= addDays(t, -2));
  const tasks = S.tasks.filter(x => !x.done && x.due <= wk).sort((a, b) => a.due.localeCompare(b.due));
  const bdays = S.students.filter(s => s.dob && s.status !== 'past' && [0, 1, 2, 3, 4, 5, 6].some(i => addDays(t, i).slice(5) === s.dob.slice(5)));
  const now = nowHM();
  const greet = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const care = careLists(), inb = (typeof IN !== 'undefined' && IN.counts) || {};
  const changesToApply = S.changes.filter(c => c.status === 'signed').length, failed = S.outbox.filter(o => o.status === 'failed').length, queued = S.outbox.filter(o => o.status === 'queued').length;
  const dueTasks = tasks.filter(x => x.due <= t).length, pbNew = may('problems.handle') ? (S.problems || []).filter(x => x.status === 'new').length : 0, certDue = may('settings.certs:read') ? certsDue().length : 0;
  const need = [
    [inb.reply, 'inbox', 'repl' + (inb.reply === 1 ? 'y' : 'ies') + ' needed in the Inbox', '#/inbox', '', ''],
    [webNew().length, 'web', 'booking' + (webNew().length === 1 ? '' : 's') + ' from the website', '#/passes', 'passTab', 'web'],
    [wlAccepted().length, 'check', 'waitlist spot' + (wlAccepted().length === 1 ? '' : 's') + ' accepted: enrol them', wlAccepted()[0] ? '#/class/' + wlAccepted()[0].class_id : '#/timetable', '', ''],
    [openSpots().length, 'timetable', 'class' + (openSpots().length === 1 ? ' has a spot' : 'es have spots') + ' for the waitlist', openSpots()[0] ? '#/class/' + openSpots()[0].id : '#/timetable', '', ''],
    [rewardsDue().length, 'gift', 'referral reward' + (rewardsDue().length === 1 ? '' : 's') + ' to give', '#/passes', 'passTab', 'refer'],
    [followUp.length, 'passes', (followUp.length === 1 ? 'trial or class pass' : 'trials and class passes') + ' finished: did they join?', '#/passes', 'passTab', 'follow'],
    [care.missing.length, 'care', (care.missing.length === 1 ? 'student has' : 'students have') + ' missed 2+ weeks of class', '#/care', 'careTab', 'missing'],
    [care.fresh.length, 'care', 'new famil' + (care.fresh.length === 1 ? 'y is' : 'ies are') + ' due a check-in', '#/care', 'careTab', 'fresh'],
    [care.overdue.length, 'money', 'overdue payment' + (care.overdue.length === 1 ? '' : 's') + ' to chase', '#/care', 'careTab', 'overdue'],
    [chase.length, 'sign', 'form' + (chase.length === 1 ? '' : 's') + ' not signed after 2 days', '#/memberships', '', ''],
    [changesToApply, 'memberships', 'signed plan change' + (changesToApply === 1 ? '' : 's') + ' to apply', '#/memberships', 'memTab', 'changes'],
    [failed, 'messages', 'message' + (failed === 1 ? '' : 's') + ' failed to send', '#/messages', 'msgTab', 'failed'],
    [queued, 'messages', 'message' + (queued === 1 ? '' : 's') + ' ready to send', '#/messages', 'msgTab', 'queued'],
    [pvToFinish().length, 'privates', 'private lesson' + (pvToFinish().length === 1 ? '' : 's') + ' to mark done or paid', '#/privates', 'pvTab', 'list'],
    [pbNew, 'problems', 'new report' + (pbNew === 1 ? '' : 's') + ' from staff', '#/problems', '', ''],
    [certDue, 'certs', 'staff certificate' + (certDue === 1 ? '' : 's') + ' expired or running out', '#/settings', 'setTab', 'certs'],
    [may('roster.hours') ? teCheck().length : 0, 'clock', (teCheck().length === 1 ? 'clock-in' : 'clock-ins') + ' to check', '#/roster', 'rTab', 'hours'],
    [roMine() ? roWaiting().length : 0, 'roster', 'week' + (roWaiting().length === 1 ? '' : 's') + ' of the roster to review', '#/roster/' + (roWaiting()[0] || ''), '', ''],
    [dueTasks, 'check', 'to-do' + (dueTasks === 1 ? '' : 's') + ' due today', '#todo', '', '']
  ].filter(x => x[0] > 0 && (x[3] === '#todo' ? may('today.tasks:read') : canOpen(x[3].slice(2).split('/')[0])));
  const kpi = (n, label, href, k, v) => `<a class="kpi ${n ? '' : 'zero'}" href="${href}" ${k ? `data-act="go" data-k="${k}" data-v="${v}" data-h="${href}"` : ''}><b>${n}</b><span>${label}</span></a>`;
  return (shut ? `<div class="card" style="margin-bottom:12px;background:var(--star-soft, #fff6e0)"><b>The studio is closed today.</b> ${closedNote(shut)}. No classes, and the break doesn't count as anyone missing class.</div>` : '') + head(`${greet}, ${esc(S.me.name.split(' ')[0])}`, fmtLong(t), `<a class="btn" href="#/kiosk">${icon('kiosk')} Check-in kiosk</a><button class="btn pri" data-act="pass-new">${icon('plus')} Book a trial</button>`) +
  shiftCard() + askCard() + `<section class="card need" style="margin-bottom:14px"><div class="sec-title"><h2>${need.length ? 'Needs you now' : 'All clear'}</h2>${need.length ? `<span class="muted small">${need.reduce((a, x) => a + x[0], 0)} things waiting</span>` : ''}</div>
    ${need.length ? `<div class="need-list">${need.map(([n, ic, l, h, k, v]) => `<a class="need-row" href="${h}" ${k ? `data-act="go" data-k="${k}" data-v="${v}" data-h="${h}"` : h === '#todo' ? 'data-act="go-todo"' : ''}><span class="ic">${icon(ic)}</span><b>${n}</b><span class="grow">${l}</span><span class="muted">›</span></a>`).join('')}</div>` : `<p class="muted" style="margin:0">Nothing is waiting on you. Replies, follow-ups and forms will show up here.</p>`}</section>
  ${myCertCard()}${myPrivatesCard()}${checkCard()}<div class="kpis">
    ${kpi(studentsActive, 'students training', '#/families', 'famTab', 'current')}
    ${kpi(running.length, 'class passes running', '#/passes', 'passTab', 'running')}
    ${kpi(joined, 'joined from a pass this month', '#/passes', 'passTab', 'joined')}
    ${kpi(S.students.filter(s => s.status === 'hold').length, 'on hold', '#/memberships', 'memTab', 'holds')}
    ${kpi(S.students.filter(s => s.status === 'cancelling').length, 'finishing up', '#/memberships', 'memTab', 'cancels')}
  </div>
  <div class="grid two">
    <section class="card"><div class="sec-title"><h2>Today's classes</h2>${todays.filter(c => c.end_time.slice(0, 5) <= now).length && !UI.showPast ? `<button class="btn sm" data-act="show-past">Show ${todays.filter(c => c.end_time.slice(0, 5) <= now).length} finished</button>` : ''}</div>${todays.length ? `<div class="list">${todays.filter(c => UI.showPast || c.end_time.slice(0, 5) > now).map(c => {
      const n = roster(c.id, t).length, done = S.attendance.filter(a => a.class_id === c.id && a.date === t).length, live = c.start_time.slice(0, 5) <= now && c.end_time.slice(0, 5) > now;
      return `<a class="item" style="text-decoration:none;color:inherit" href="#/class/${c.id}/${t}"><span class="bar" style="background:${esc(progOf(c).colour)}"></span><div class="grow"><div class="t">${fmtT(c.start_time)} ${esc(c.name)} ${live ? chip('On now', 'ok') : ''}</div><div class="s">${esc((S._age[c.age_group] || {}).name)} · ${n} expected${done ? ` · ${done} marked` : ''}</div></div><span class="muted small">${done >= n && n ? 'Roll done' : 'Roll'}</span></a>`;
    }).join('') || '<p class="empty">All of today\'s classes are finished.</p>'}</div>` : `<p class="empty">No classes today. The studio runs Monday to Saturday.</p>`}</section>
    ${canOpen('passes') ? `<section class="card"><div class="sec-title"><h2>Class passes</h2><a class="see-all" href="#/passes">See all ›</a></div>${followUp.length ? `<h3 style="margin-bottom:4px">Finished: did they join?</h3><div class="list">${followUp.slice(0, 6).map(x => passItem(x)).join('')}</div>${followUp.length > 6 ? `<a class="see-all" href="#/passes" data-act="go" data-k="passTab" data-v="follow" data-h="#/passes">All ${followUp.length} ›</a>` : ''}` : (running.length ? '' : '<p class="empty">No class passes running or waiting.</p>')}
      ${running.length ? `<h3 style="margin:${followUp.length ? '14px' : '0'} 0 4px">Running now</h3><div class="list">${running.map(x => passItem(x)).join('')}</div>` : ''}</section>` : ''}
    ${canOpen('memberships') ? `<section class="card"><h2>Coming up this week</h2>${holdsSoon.length + lastClasses.length + chase.length ? `<div class="list">
      ${holdsSoon.map(h => `<div class="item"><div class="grow"><div class="t">${esc(listNames(h.student_ids.map(id => (S._students[id] || {}).first)))} ${h.start_date >= t ? 'starts a hold' : 'is back'} ${fmtD(h.start_date >= t ? h.start_date : h.end_date)}</div><div class="s">${esc(h.ref)} · ${esc(fname(fam(h.family_id)))}</div></div><a class="btn sm" href="#/family/${h.family_id}">Family</a></div>`).join('')}
      ${lastClasses.map(c => `<div class="item"><div class="grow"><div class="t">${esc(listNames(c.student_ids.map(id => (S._students[id] || {}).first)))}: last class ${fmtD(c.last_class)}</div><div class="s">${esc(c.ref)} · give them a send-off</div></div><a class="btn sm" href="#/family/${c.family_id}">Family</a></div>`).join('')}
      ${chase.map(r => `<div class="item"><div class="grow"><div class="t">Not signed yet: ${esc(r.title)}</div><div class="s">${esc(fname(fam(r.family_id)))} · sent ${fmtD(r.created_at.slice(0, 10))}</div></div><button class="btn sm" data-act="copy-link" data-token="${r.token}">Copy link</button></div>`).join('')}
    </div>` : '<p class="empty">Nothing starting or ending in the next 7 days.</p>'}</section>` : ''}
    <section class="card" id="todo">${may('today.tasks:read') ? `<div class="sec-title"><h2>To do</h2><button class="btn sm" data-act="task-new">${icon('plus')} Add</button></div>${tasks.length ? `<div class="list">${tasks.map(x => taskItem(x)).join('')}</div>` : '<p class="empty">Nothing due this week.</p>'}` : ''}
      ${bdays.length ? `<h3 style="margin-top:14px">Birthdays this week</h3><div class="list">${bdays.map(s => `<a class="item" style="text-decoration:none;color:inherit" href="#/family/${s.family_id}">${avS(s)}<div class="grow"><div class="t">${esc(sname(s))}</div><div class="s">turns ${parse(today()).getFullYear() - parse(s.dob).getFullYear() + (s.dob.slice(5) < today().slice(5) ? 1 : 0)} on ${fmtD(today().slice(0, 4) + s.dob.slice(4))}</div></div></a>`).join('')}</div>` : ''}</section>
  </div>`;
};
function taskItem(x) {
  const f = x.family_id && fam(x.family_id);
  return `<div class="item"><input type="checkbox" style="width:auto" data-act="task-done" data-id="${x.id}" ${x.done ? 'checked' : ''} aria-label="Done"><div class="grow"><div class="t">${esc(x.title)}</div><div class="s">${x.due < today() ? chip('Overdue', 'err') + ' ' : ''}${fmtD(x.due)}${f ? ` · <a href="#/family/${f.id}">${esc(fname(f))}</a>` : ''}${x.assigned_to ? ' · ' + esc((S._staff[x.assigned_to] || {}).name) : ''}</div></div></div>`;
}

// ---------- Timetable: one real week at a time, each class on its date ----------
const ttNow = () => dow(today()) === 6 ? addDays(today(), 1) : monday(today()); // on a Sunday, the week about to start
function ttClass(c, d, shut) {
  const reg = regularCount(c.id), n = shut ? 0 : roster(c.id, d).length, cap = c.capacity || 1;
  const marks = shut || d > today() ? [] : S.attendance.filter(a => a.class_id === c.id && a.date === d), here = marks.filter(a => a.status !== 'absent').length;
  const nums = shut ? 'Closed' : `${n}/${c.capacity} booked${n !== reg ? ` · ${reg} regular${reg === 1 ? '' : 's'}` : ''}${marks.length ? ` · ${here} here` : ''}`;
  return `<button class="cls ${shut ? 'shut' : ''}" style="--c:${esc(progOf(c).colour)}" data-act="class-open" data-id="${c.id}" data-d="${d}"><div class="n">${esc(c.name)}</div><div class="m">${fmtT(c.start_time)}–${fmtT(c.end_time)} · ${esc((S._age[c.age_group] || {}).name)}</div><div class="m">${nums}${takes(c, d) ? ' · ' + esc(takes(c, d)) : ''}</div>${shut ? '' : `<div class="fill ${n >= c.capacity ? 'full' : ''}"><i style="width:${Math.min(100, Math.round(100 * n / cap))}%"></i></div>`}</button>`;
}
SCREENS.timetable = () => {
  const ag = UI.ttAge || 'all-groups', ds = UI.ttDisc || 'all';
  const groups = [['all-groups', 'All'], ['tiny', 'Tiny Stars'], ['shooting', 'Shooting Stars'], ['shining', 'Shining Stars'], ['future', 'Future Stars'], ['all', 'All Stars']];
  const show = c => c.active && (ag === 'all-groups' || (groupsFor(ag === 'tiny' ? 'Pre' : ag === 'shooting' ? '1' : ag === 'shining' ? '4' : ag === 'future' ? '7' : '10') || []).includes(c.age_group) || (c.age_group === 'star' && ag !== 'tiny')) && (ds === 'all' || progOf(c).discipline === ds);
  const now = ttNow(), wk = UI.ttWeek || now, days = [0, 1, 2, 3, 4, 5].map(i => addDays(wk, i)), td = dow(today()), pick = UI.ttDay ?? (td < 6 ? td : 0);
  const nav = `<div class="row tt-nav"><button class="btn" data-act="tt-week" data-v="${addDays(wk, -7)}" aria-label="Week before">‹</button><span class="b">${fmtD(wk)} – ${fmtD(days[5])}</span><button class="btn" data-act="tt-week" data-v="${addDays(wk, 7)}" aria-label="Week after">›</button>${wk === now ? '' : `<button class="btn" data-act="tt-week" data-v="${now}">This week</button>`}</div>`;
  const tc = closedOn(today()) || closures().find(c => c.from > today() && c.from <= addDays(today(), 14));
  return (tc ? `<div class="card" style="margin-bottom:12px"><b>${closedOn(today()) ? 'Closed now.' : 'Closing soon.'}</b> ${closedNote(tc)}.</div>` : '') + head('Timetable', `${S.classes.filter(c => c.active).length} classes a week. Tap a class to open its roll for that day.`, nav + '<button class="btn" data-act="class-new">Add class</button>') +
    `<div class="row" style="margin-bottom:14px"><div class="seg">${groups.map(([k, t]) => `<button data-act="tt-age" data-v="${k}" class="${ag === k ? 'on' : ''}">${t}</button>`).join('')}</div>
     <div class="seg">${[['all', 'Everything'], ['dance', 'Dance'], ['acro', 'Acro'], ['circus', 'Circus'], ['mixed', 'Tiny & Star']].map(([k, t]) => `<button data-act="tt-disc" data-v="${k}" class="${ds === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    ${wlSummary()}<div class="seg tt-days">${days.map((d, i) => `<button data-act="tt-day" data-v="${i}" class="${pick === i ? 'on' : ''}">${DAYS[i].slice(0, 3)}<br>${parse(d).getDate()}${d === today() ? ' •' : ''}</button>`).join('')}</div>
    <div class="tt">${days.map((d, i) => { const shut = closedOn(d);
      return `<div class="day ${pick === i ? 'pick' : ''}"><h3 class="${d === today() ? 'today' : ''}">${fmtD(d)}${d === today() ? ' · today' : ''}</h3>${shut ? `<p class="muted small">Closed: ${esc(shut.name || 'no classes')}</p>` : ''}${S.classes.filter(c => c.day === i && show(c)).map(c => ttClass(c, d, shut)).join('') || '<p class="muted small">No classes</p>'}</div>`; }).join('')}</div>`;
};

// ---------- Class roll ----------
SCREENS.class = (id, d) => {
  const c = cls(id); if (!c) return gone('Class', '#/timetable', 'See all classes');
  d = d || nextOpen(c.day);
  const shutC = closedOn(d);
  const rs = roster(c.id, d), att = Object.fromEntries(S.attendance.filter(a => a.class_id === c.id && a.date === d).map(a => [a.student_id, a]));
  const present = rs.filter(r => att[r.s.id] && att[r.s.id].status !== 'absent').length;
  const onHold = S.enrolments.filter(e => e.class_id === c.id && (!e.end_date || e.end_date >= d)).map(e => S._students[e.student_id]).filter(s => s && holdOn(s.id, d));
  return head(esc(c.name), `${DAYS[c.day]} ${fmtT(c.start_time)}–${fmtT(c.end_time)} · ${esc((S._age[c.age_group] || {}).name)} (${esc((S._age[c.age_group] || {}).label)})${takes(c, d) ? ' · ' + esc(takes(c, d)) : ''}`,
    `${backBtn()}<a class="btn" data-swap href="#/class/${c.id}/${addDays(d, -7)}">‹ ${fmtD(addDays(d, -7))}</a><span class="b">${fmtLong(d)}</span><a class="btn" data-swap href="#/class/${c.id}/${addDays(d, 7)}">${fmtD(addDays(d, 7))} ›</a>`) +
    (shutC ? `<div class="card" style="margin-bottom:12px"><b>No class this day.</b> ${closedNote(shutC)}.</div>` : '') +
  `<div class="grid two"><section class="card roll"><div class="row between"><h2>Roll · ${present} of ${rs.length} here</h2><div class="row"><button class="btn sm" data-act="roll-all" data-id="${c.id}" data-d="${d}">Mark the rest here</button>${may('progress.stars') && rs.length ? `<a class="btn sm" href="#/progress/t/${c.id}">${icon('progress')} Tick off skills</a>` : ''}${canOpen('learn') ? `<a class="btn sm" href="#/learn/c/${c.id}">${icon('learn')} Lesson plans</a>` : ''}<button class="btn sm" data-act="roll-add" data-id="${c.id}" data-d="${d}">Add a student</button><button class="btn sm" data-act="inc-new" data-c="${c.id}">${icon('incidents')} Incident</button></div></div>
    ${rs.length ? `<div class="list">${rs.map(({ s, kind }) => {
      const a = att[s.id], m = membership(s.id), f = fam(s.family_id);
      return `<div class="item">${avS(s)}<div class="grow"><div class="t"><a href="#/family/${s.family_id}" style="color:inherit">${esc(sname(s))}</a> ${kind === 'pass' ? passChip(s.id, d) : kind === 'makeup' ? chip('Make-up', 'warn') : ''} ${s.status === 'cancelling' ? chip('Finishing up', 'err') : ''} ${a && a.source === 'parent' && a.status === 'absent' ? chip('Parent told us', 'warn') : ''} ${!a && S.makeups.some(m => m.student_id === s.id && m.missed_class_id === c.id && m.missed_date === d) ? chip('Missed: make-up given', 'warn') : ''} ${a && a.source === 'efc' ? chip('Checked in on EFC', 'ok') : a && a.efc_result && a.status !== 'absent' ? `<span class="tiny muted">EFC: ${esc(a.efc_result)}</span>` : ''}</div>
        <div class="s">${esc(yearLabel(s.school_year))}${efcLevels(s).length ? ' · ' + levelChips(s) : ''}${s.medical ? ' · ' + chip('Medical: ' + s.medical, 'err') : ''}${s.media_ok ? '' : ' · ' + photoChip(s)}${f.mobile ? ' · ' + esc(f.mobile) : ''}${m ? '' : ''}</div></div>
        <div class="mark"><button class="p ${a && a.status !== 'absent' ? 'on' : ''}" data-act="roll" data-v="present" data-s="${s.id}" data-id="${c.id}" data-d="${d}" data-k="${kind}">Here</button><button class="a ${a && a.status === 'absent' ? 'on' : ''}" data-act="roll" data-v="absent" data-s="${s.id}" data-id="${c.id}" data-d="${d}" data-k="${kind}">Away</button></div></div>`;
    }).join('')}</div>` : '<p class="empty">Nobody booked in yet. Use "Add a student" for make-ups and class passes.</p>'}
    ${onHold.length ? `<p class="muted small">On hold: ${esc(listNames(onHold.map(sname)))}</p>` : ''}
    <p class="muted small">Marking someone Away gives them a free make-up to use by 31 December. Anyone not marked in gets theirs on Sunday evening, as long as someone in the class was.</p></section>
    <section class="card"><h2>Class details</h2><div class="list">
      <div class="item"><div class="grow">Regular students</div><b>${regularCount(c.id)} of ${c.capacity}</b></div>
      <div class="item"><div class="grow">Program</div><span>${chip(progOf(c).name || '', 'brand')}</span></div>
      <div class="item"><div class="grow">Room</div><span>${esc(c.room || '—')}</span></div></div>
      <button class="btn" style="margin-top:12px" data-act="class-edit" data-id="${c.id}">Edit class</button>
      <h3 style="margin-top:16px">Progress</h3><p class="muted small">Tick off skills for this class on the <a href="#/progress/${c.id}">Progress</a> screen.</p></section>
    ${waitCard(c)}</div>`;
};

// ---------- Families ----------
SCREENS.families = () => {
  const q = (UI.famQ || '').toLowerCase().trim(), tab = UI.famTab || 'current';
  let fs = S.families.slice();
  if (tab === 'current') fs = fs.filter(f => ['active', 'trial'].includes(f.status)); else if (tab !== 'everyone') fs = fs.filter(f => f.status === tab);
  if (q) fs = S.families.filter(f => [fname(f), f.email, f.mobile, ...kids(f.id).map(sname)].join(' ').toLowerCase().includes(q) || (f.mobile || '').replace(/\D/g, '').includes(q.replace(/\D/g, '') || '§'));
  fs.sort((a, b) => a.parent_last.localeCompare(b.parent_last) || a.parent_first.localeCompare(b.parent_first));
  return head('Families', `${S.families.filter(f => f.status === 'active').length} active families · ${S.students.filter(s => s.status !== 'past').length} students`, '<button class="btn pri" data-act="family-new">Add family</button>') +
    efcNotice() + `<div class="row" style="margin-bottom:12px"><input id="famQ" class="search" placeholder="Search parent, child, phone or email" value="${esc(UI.famQ || '')}" data-input="famQ" aria-label="Search families">
     <div class="tabs" style="margin:0;border:0">${[['current', 'Current'], ['lead', 'Leads'], ['past', 'Past'], ['everyone', 'Everyone']].map(([k, t]) => `<button data-act="fam-tab" data-v="${k}" class="${tab === k && !q ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="card"><div class="list">${fs.slice(0, 300).map(f => {
      const ks = kids(f.id);
      return `<a class="item" href="#/family/${f.id}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(fname(f))}</div><div class="s">${ks.map(s => esc(s.first) + (s.school_year ? ` (${esc(s.school_year === 'Pre' ? 'Pre' : s.school_year === 'K' ? 'K' : 'Y' + s.school_year)})` : '')).join(', ') || 'No students yet'} · ${esc(f.mobile || f.email || '')}</div></div>${uniq(ks.map(s => s.status)).filter(x => x !== 'active' && x !== f.status).map(st).join(' ')} ${f.status === 'active' ? '' : st(f.status)}<span class="muted" aria-hidden="true">›</span></a>`;
    }).join('') || '<p class="empty">No families match.</p>'}</div></div>`;
};

SCREENS.family = (id) => {
  const f = S._families[id]; if (!f) return gone('Family', '#/families', 'See all families');
  const ks = kids(f.id);
  const recs = [...(may('memberships.holds:read|memberships.holds_approve') ? S.holds : []).filter(h => h.family_id === id).map(r => ({ r, k: 'hold' })), ...S.cancellations.filter(c => c.family_id === id).map(r => ({ r, k: 'cancel' })), ...S.changes.filter(c => c.family_id === id).map(r => ({ r, k: 'change' }))].sort((a, b) => (b.r.created_at || '').localeCompare(a.r.created_at || ''));
  const msgs = S.outbox.filter(o => o.family_id === id);
  const seeNotes = may('families.notes:read'), notes = S.notes.filter(n => n.family_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const tasks = S.tasks.filter(x => x.family_id === id && !x.done);
  const passes = S.trials.filter(x => x.family_id === id);
  const sec = (UI.famSec || {})[id] || 'kids', kid = ks.find(s => s.id === (UI.famKid || {})[id]) || ks.find(s => s.status !== 'past') || ks[0], todo = tasks.length;
  const SECS = [['kids', ks.length === 1 ? esc(ks[0].first) : 'Children', 0], ['notes', 'Notes', todo], ['fam', 'Family', 0]];
  return `<div class="fam-back">${backBtn().replace('"btn"', '"btn sm"')}</div><div class="head fam-h"><div class="grow"><div class="fam-n"><h1>${esc(fname(f))}</h1>${st(f.status)}${f.erased_at ? ' ' + chip('Details deleted ' + fmtD(f.erased_at.slice(0, 10))) : ''}${optedOut('sms', f.mobile) ? chip('No marketing texts') : ''}${optedOut('email', f.email) ? chip('No marketing emails') : ''}</div>
      <p class="fam-c">${f.mobile ? `<a href="tel:${esc(f.mobile)}">${esc(f.mobile)}</a>` : ''}${f.email ? `<a href="mailto:${esc(f.email)}">${esc(f.email)}</a>` : ''}${f.erased_at ? '' : `<span>${f.consent_at ? 'Parent agreed to the privacy page ' + fmtD(f.consent_at.slice(0, 10)) : 'Parent\'s OK to keep details: not recorded'}</span>`}</p></div>
    <div class="fam-r"><div class="fam-go">${f.mobile ? `<a class="btn" href="tel:${esc(f.mobile)}">${icon('phone')} Call</a>` : ''}${ghlOn() && may('inbox.send') && f.mobile ? `<button class="btn pri" data-act="text-family" data-id="${id}">${icon('text')} Text</button>` : ''}${ghlOn() && may('inbox.send') && f.email ? `<button class="btn" data-act="email-family" data-id="${id}">${icon('mail')} Email</button>` : ''}</div>
    <div class="fam-do"><button class="btn sm" data-act="family-edit" data-id="${id}">Edit details</button><button class="btn sm" data-act="student-new" data-id="${id}">Add child</button><button class="btn sm" data-act="pass-new" data-f="${id}">Book a trial</button></div></div></div>
  <div class="fam-tabs" role="group" aria-label="Parts of this page">${SECS.map(([k, t, n]) => `<button data-act="fam-sec" data-id="${id}" data-v="${k}" aria-pressed="${sec === k}">${t}${n ? ` <span class="fam-ct">${n}</span>` : ''}</button>`).join('')}</div>
<div class="fam" data-sec="${sec}"><div class="stack fam-kids">${ks.length > 1 ? `<div class="fam-ks" role="group" aria-label="Children">${ks.map(s => `<button data-act="fam-kid" data-f="${id}" data-id="${s.id}" aria-pressed="${s === kid}">${avS(s)}<span>${esc(s.first)}</span>${s.medical && may('families.children:read') ? chip('Medical', 'err') : ''}${s.status === 'active' ? '' : st(s.status)}</button>`).join('')}</div>` : ''}${ks.map(s => studentCard(s, s !== kid)).join('') || '<div class="card"><p class="empty">No children yet.</p></div>'}
    ${passes.length ? `<section class="card"><h2>Class passes</h2><div class="list">${passes.map(x => passItem(x, true)).join('')}</div></section>` : ''}</div>
  <aside class="stack"><div class="stack fam-notes">
    <section class="card">${seeNotes ? `<div class="row between"><h2>Notes</h2></div>
      ${may('families.notes') ? `<form data-form="note" data-f="${id}" class="row" style="margin-bottom:6px"><input name="body" class="grow" placeholder="Add a note or call log" required aria-label="Note"><button class="btn sm pri">Save</button></form>` : ''}
      ${f.notes ? `<p class="small" style="white-space:pre-wrap">${esc(f.notes)}</p>` : ''}
      <div class="list">${notes.map(n => `<div class="item"><div class="grow"><div style="white-space:pre-wrap">${esc(n.body)}</div><div class="s">${esc((S._staff[n.by] || {}).name || '')} · ${fmtTS(n.created_at)}</div></div></div>`).join('') || (may('families.notes') ? '' : '<p class="empty">No notes yet.</p>')}</div>` : '<h2>To do</h2>'}
      ${tasks.length ? `<h3 style="margin-top:10px">To do</h3><div class="list">${tasks.map(taskItem).join('')}</div>` : ''}
      <button class="btn sm" style="margin-top:8px" data-act="task-new" data-f="${id}">Add a to-do</button></section>
    ${ghlOn() && may('inbox.chats:read') ? `<section class="card"><h2>Texts and emails</h2><div data-fam-msgs="${id}"><p class="muted small">Loading…</p></div></section>` : ''}
    ${msgs.length ? `<section class="card"><h2>Automatic messages</h2>${msgs.length ? `<div class="list">${msgs.slice(0, 12).map(o => `<div class="item"><div class="grow"><div class="t">${esc((S._auto[o.automation] || {}).name || o.subject || 'Message')}</div><div class="s">${o.channel === 'sms' ? 'Text' : 'Email'} · ${fmtTS(o.created_at)}</div></div>${st(o.status)}</div>`).join('')}</div>` : '<p class="empty">None sent yet.</p>'}</section>` : ''}
  </div><div class="stack fam-more">
    ${canOpen('memberships') ? `<section class="card"><div class="row between"><h2>Membership changes</h2></div><div class="row"><button class="btn sm" data-act="hold-new" data-f="${id}">Put on hold</button><button class="btn sm" data-act="cancel-save" data-f="${id}">Cancel membership</button><button class="btn sm" data-act="change-new" data-f="${id}">Change plan</button></div>
      ${recs.length ? `<div class="hcx">${recs.filter(x => x.k !== 'change').map(({ r, k }) => k === 'hold' ? hlCard(r) : cxCard(r)).join('')}</div>${recs.some(x => x.k === 'change') ? `<div class="list">${recs.filter(x => x.k === 'change').map(({ r, k }) => recordItem(r, k)).join('')}</div>` : ''}` : ''}</section>` : ''}
    ${famJoin(f)}${famParent(f)}${famEvents(id)}${famIncidents(id)}
    ${may('families.efc:read') && efcFor(f).length ? `<section class="card"><h2>In EFC</h2><div class="list">${efcFor(f).map(m => { const x = efcFlags(m); return `<div class="item"><div class="grow"><div class="t">${esc(m.student || '')} ${x.flags.filter(g => g[0] !== 'Not in the hub').map(g => chip(g[0], g[1])).join(' ')}</div><div class="s">${esc(m.groups || 'No group')} · last in class ${m.last_attended ? fmtD(m.last_attended) : 'never'}${m.month_classes != null ? ' · ' + m.month_classes + ' this month' : ''}${m.next_invoice ? ` · next invoice ${seePaid() ? money(m.next_amount) + ' ' : ''}on ${fmtD(m.next_invoice)}` : ' · no invoice scheduled'}</div></div></div>`; }).join('')}</div><p class="muted tiny">From EFC${S.efc ? ', pulled ' + fmtTS(S.efc.last_pull) : ''}. Matched on the parent's mobile.</p></section>` : ''}
    ${ghlFor(f).length ? `<section class="card"><h2>In GHL</h2><div class="list">${ghlFor(f).map(c => `<div class="item"><div class="grow"><div class="t">${esc(c.name || '')} ${(c.tags || []).map(t => chip(t)).join(' ')}</div><div class="s">${c.source ? esc(c.source) + ' · ' : ''}added ${c.added_at ? fmtD(c.added_at.slice(0, 10)) : 'unknown'}</div></div></div>`).join('')}</div><p class="muted tiny">From GoHighLevel${S.ghl && S.ghl.last_pull ? ', pulled ' + fmtTS(S.ghl.last_pull) : ''}. Matched on the parent's mobile.</p></section>` : ''}
  </div></aside></div>`;
};
const famOn = b => b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
function famEvents(fid) {
  const ks = new Set(kids(fid).map(s => s.id)), es = (S.event_entries || []).filter(e => ks.has(e.student_id)).map(e => ({ e, ev: (S.events || []).find(x => x.id === e.event_id), g: (S.event_groups || []).find(x => x.id === e.group_id) })).filter(x => x.ev && x.g && x.ev.status !== 'done');
  return es.length && canOpen('events') && may('events.students:read') ? `<section class="card"><h2>Events</h2><div class="list">${es.map(({ e, ev, g }) => `<a class="item" href="#/events/${ev.id}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc((S._students[e.student_id] || {}).first)} · ${esc(g.name)}</div><div class="s">${esc(ev.name)}${ev.date ? ' · ' + fmtD(ev.date) : ''}${g.costume ? ' · ' + esc(g.costume) + (e.size ? ' (' + esc(e.size) + ')' : ' (no size yet)') : ''}${e.result ? ' · ' + esc(e.result) : ''}</div></div>${hasFee(g) && !e.paid ? chip(seePrices() ? money(g.fee) + ' to pay' : 'Not paid', 'err') : hasFee(g) ? chip('Paid', 'ok') : ''} ${ev.kind !== 'exam' && e.costume_status !== 'none' ? chip((COSTUME.find(c => c[0] === e.costume_status) || [])[1] || '', e.costume_status === 'handed_out' ? 'ok' : '') : ''}</a>`).join('')}</div></section>` : '';
}
function famIncidents(fid) { const is = (canOpen('incidents') ? S.incidents || [] : []).filter(i => i.family_id === fid).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)); return is.length ? `<section class="card"><h2>Incidents</h2><div class="list">${is.slice(0, 5).map(incItem).join('')}</div></section>` : ''; }
// ---------- Observations (29 Dec 2026): what teachers wrote about this child in EFC, read from EFC when the profile opens ----------
const OBS = {};
const obsBox = s => may('families.observations:read') ? `<div class="obs" data-obs="${s.id}">${obsHtml(s.id)}</div>` : '';
const obsCard = s => may('families.observations:read') ? `<section class="card" style="margin-top:14px">${obsBox(s)}</section>` : '';
function obsHtml(id) {
  const o = OBS[id], all = o && o.open, L = (o && o.list) || [];
  const item = x => `<article class="obs-i"><div class="obs-h"><b>${esc(x.by || 'EFC')}</b><span>${x.at ? `${fmtD(iso(new Date(x.at)))} ${new Date(x.at).getFullYear()}` : ''}${x.group ? ' · for the class' : ''}${x.family ? ' · from the family' : ''}</span>${x.shared ? '' : chip('Not shared with parents')}</div>${x.text ? `<p>${esc(x.text)}</p>` : ''}${x.media.length ? `<div class="obs-m">${x.media.map(m => `<a href="${esc(m.url)}" target="_blank" rel="noopener" aria-label="Open the ${m.kind === 'video' ? 'video' : 'photo'}">${m.thumb ? `<img src="${esc(m.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${m.kind === 'video' ? '<span>Video</span>' : ''}</a>`).join('')}</div>` : ''}</article>`;
  return `<div class="row between"><h3>Observations${L.length ? ` <span class="muted small">${L.length}${o.capped ? '+' : ''}</span>` : ''}</h3><div class="row">${may('families.observations') && o && o.list && o.linked !== false ? `<button class="btn sm" data-act="obs-add" data-id="${id}">${icon('plus')} Add observation</button>` : ''}</div></div>` +
    (!o || o.busy ? '<p class="muted small" role="status">Getting them from EFC…</p>' : o.error ? `<p class="muted small" role="status">${esc(o.error)}</p><button class="btn sm" data-act="obs-retry" data-id="${id}">Try again</button>`
      : L.length ? (all ? L : L.slice(0, 3)).map(item).join('') + (L.length > 3 ? `<button class="btn sm obs-more" data-act="obs-all" data-id="${id}" aria-expanded="${!!all}">${all ? 'Show fewer' : `Show all ${L.length}${o.capped ? '+' : ''}`}</button>` : '') + (all && o.capped ? '<p class="muted small">These are the latest 200. Older ones are in EFC.</p>' : '') : `<p class="muted small">${o.linked === false ? 'Not linked to EFC yet, so there are none to show.' : 'None written in EFC yet.'}</p>`);
}
const obsShow = id => document.querySelectorAll(`[data-obs="${id}"]`).forEach(e => { e.innerHTML = obsHtml(id); });
async function obsLoad() { // once for each child on screen, and again after five minutes
  for (const id of new Set([...document.querySelectorAll('[data-obs]')].map(e => e.dataset.obs))) {
    const o = OBS[id]; if (o && (o.busy || Date.now() - o.t < 300000)) continue;
    OBS[id] = { ...o, busy: !(o && o.list), t: Date.now() };
    DB.fn('observations', { id }).then(r => { if (!r.ok) throw new Error(r.error); OBS[id] = { ...r, t: Date.now(), open: (OBS[id] || {}).open }; }).catch(e => { console.error('observations', e); OBS[id] = { error: e.message || 'They didn\'t load.', t: Date.now() }; }).then(() => obsShow(id));
  }
}
function studentCard(s, hide) {
  const en = activeEnrol(s.id).map(e => ({ e, c: cls(e.class_id) })).filter(x => x.c).sort((a, b) => a.c.day - b.c.day || a.c.start_time.localeCompare(b.c.start_time));
  const m = membership(s.id), plan = m && S._plans[m.plan_id];
  const owed = S.makeups.filter(x => x.student_id === s.id && x.status === 'owed');
  const done = S.student_skills.filter(x => x.student_id === s.id).length;
  const last = S.attendance.filter(a => a.student_id === s.id && a.status !== 'absent').sort((a, b) => b.date.localeCompare(a.date))[0];
  const g = starGroup(s.school_year);
  const link = `#/progress/s/${s.id}`, booked = S.makeups.filter(x => x.student_id === s.id && x.status === 'booked');
  const klass = (day, time, name, sub, end) => `<div class="kid-c"><span class="kid-d"><b>${day}</b>${time}</span><span class="grow"><b>${esc(name)}</b>${sub}</span>${end}</div>`;
  return `<section class="card kid" data-kid="${s.id}" ${hide ? 'hidden' : ''}><div class="kid-h"><span class="kid-p">${avS(s)}<button class="kid-pb" data-act="photo-pick" data-k="students" data-id="${s.id}" aria-label="${s.photo ? 'Change photo' : 'Add photo'}" title="${s.photo ? 'Change photo' : 'Add photo'}">${icon('pen')}</button></span>
      <div class="grow"><div class="fam-n"><h2>${esc(sname(s))}</h2>${s.status === (S._families[s.family_id] || {}).status ? '' : st(s.status)}</div><div class="muted small">${esc(yearLabel(s.school_year))}${g ? ' · ' + esc(g.name) : ''}${s.dob ? ' · born ' + fmtD(s.dob).replace(/^\w+ /, '') + ' ' + s.dob.slice(0, 4) : ''}</div></div><button class="btn sm" data-act="student-edit" data-id="${s.id}">Edit</button></div>
    ${s.medical && may('families.children:read') ? `<p class="kid-med">${chip('Medical', 'err')} ${esc(s.medical)}</p>` : ''}
    <div class="kid-f">${may('families.membership:read') ? `<div class="wide"><span>Membership</span><b>${plan ? `${esc(plan.name)}</b>${seePrices() ? `<i>${money(plan.weekly_price)} a week</i>` : ''}` : 'None</b>'}${m ? '' : `<button class="btn sm" data-act="join" data-s="${s.id}">Start membership</button>`}</div>` : ''}
      <div><span>Last in class</span><b>${last ? fmtD(last.date) : 'Not yet'}</b></div><a href="${link}"><span>Skills</span><b>${done} achieved</b></a></div>
    ${efcLevels(s).length ? `<div class="kid-l"><a href="${link}">Levels</a> ${levelChips(s)}</div>` : ''}
    ${owed.length ? `<p class="kid-o">${chip(owed.length + ' make-up' + (owed.length > 1 ? 's' : '') + ' owed', 'warn')} <span>Missed ${esc(listNames(owed.slice().sort((a, b) => a.missed_date.localeCompare(b.missed_date)).map(x => `${(cls(x.missed_class_id) || { name: 'class' }).name} ${fmtD(x.missed_date)}`)))}</span></p>` : ''}
    <div class="kid-s"><div class="row between"><h3>Classes</h3><button class="btn sm" data-act="enrol-add" data-s="${s.id}">${icon('plus')} Add class</button></div>
      ${may('families.classes:read') ? en.map(({ e, c }) => klass(DAYS[c.day].slice(0, 3), fmtT(c.start_time), c.name, `<i>${esc((S._age[c.age_group] || {}).name || '')}</i>`, `<button class="btn sm kid-x" data-act="enrol-end" data-id="${e.id}" title="Remove from this class" aria-label="Remove from ${esc(c.name)}">Remove</button>`)).join('') || '<p class="muted small">No regular classes. They can also just check in.</p>' : ''}
      ${booked.map(x => { const c = cls(x.booked_class_id) || {}; return klass(fmtD(x.booked_date).split(' ')[0], c.start_time ? fmtT(c.start_time) : '', c.name || 'Class', `<i>${fmtD(x.booked_date)}</i>`, chip('Make-up booked', 'brand')); }).join('')}</div>${obsBox(s)}</section>`;
}
function recordItem(r, k, showFam) {
  const sr = S.sign_requests.find(x => x.record_id === r.id && x.status !== 'void');
  const who = listNames((r.student_ids || [r.student_id]).map(id => (S._students[id] || {}).first));
  const what = k === 'hold' ? `Hold ${fmtD(r.start_date)} to ${fmtD(r.end_date)} (${r.reason})` : k === 'cancel' ? `Cancelling · last class ${fmtD(r.last_class)} · paying to ${fmtD(r.last_payment)}` : `Change to ${esc((S._plans[r.to_plan] || {}).name)} from ${fmtD(r.effective)}`;
  const open = ['sent', 'signed'].includes(r.status) || (k === 'hold' && r.status === 'active');
  return `<div class="item"><div class="grow"><div class="t">${showFam ? `<a href="#/family/${r.family_id}" style="color:inherit">${esc(fname(fam(r.family_id)))}</a> · ` : ''}${esc(who)} <span class="muted small" style="font-weight:400">${esc(r.ref)}</span></div><div class="s">${what}${sr && sr.signed_at ? ` · signed by ${esc(sr.signed_name)} ${fmtTS(sr.signed_at)}` : ''}</div>
    ${open ? `<div class="row" style="margin-top:6px">${sr && sr.status === 'open' ? `<button class="btn sm" data-act="copy-link" data-token="${sr.token}">Copy sign link</button><button class="btn sm" data-act="paper-signed" data-k="${k}" data-id="${r.id}">Signed on paper</button>` : ''}
      ${k === 'change' && r.status === 'signed' ? `<button class="btn sm pri" data-act="change-apply" data-id="${r.id}">Apply change</button>` : ''}
      ${k === 'hold' && r.status === 'active' ? `<button class="btn sm" data-act="hold-endnow" data-id="${r.id}">Back early</button>` : ''}
      ${r.status !== 'active' ? `<button class="btn sm danger" data-act="withdraw" data-k="${k}" data-id="${r.id}">Withdraw</button>` : ''}</div>` : ''}</div>${st(r.status)}</div>`;
}

// ---------- Class passes ----------
const passPicks = (k, id) => (S.pass_picks || []).filter(p => p[k] === id && cls(p.class_id)).sort((a, b) => a.date.localeCompare(b.date) || cls(a.class_id).start_time.localeCompare(cls(b.class_id).start_time));
const pickText = l => l.map(p => `${esc(cls(p.class_id).name)} ${fmtD(p.date)} ${fmtT(cls(p.class_id).start_time)}`).join(', ');
// how many classes a pass has booked, and how many they've been to
const passVisits = x => S.attendance.filter(a => a.student_id === x.student_id && a.date >= x.pass_start && a.date <= x.pass_end && a.status !== 'absent').length;
const passCount = (n, done) => `<b>${n} class${n === 1 ? '' : 'es'} booked${done == null ? '' : `, ${done} done`}</b>`;
const passLine = (first, l, done) => `<div class="s">${passCount(l.length + (first ? 1 : 0), done)}${l.length ? ' · also ' + pickText(l) : ''}</div>`;
// who shared the free trial link, and who came with it
const palText = r => { if (!r) return ''; const l = (S.pass_requests || []).filter(x => x.id !== r.id && (x.id === r.friend_of || x.friend_of === r.id) && x.status !== 'declined'); return l.length ? `<div class="s">Coming with a friend: <b>${l.map(x => esc(`${x.child_first} ${x.child_last || x.parent_last || ''}`.trim())).join(', ')}</b></div>` : ''; };
function passItem(x, compact) {
  const s = S._students[x.student_id] || {}, f = fam(x.family_id), c = cls(x.first_class_id);
  const visits = S.attendance.filter(a => a.student_id === x.student_id && a.date >= x.pass_start && a.date <= x.pass_end && a.status !== 'absent');
  const open = ['booked', 'attended', 'no_show'].includes(x.status);
  return `<div class="item stack-m"><span class="av">${esc(s.first ? initials(s) : '?')}</span><div class="grow"><div class="t">${compact ? esc(sname(s)) : `<a href="#/family/${f.id}" style="color:inherit">${esc(sname(s))}</a>`} ${st(x.status)}</div>
    <div class="s">${compact ? '' : esc(fname(f)) + (f.mobile ? ` · <a href="tel:${esc(f.mobile)}">${esc(f.mobile)}</a>` : '') + ' · '}${oneClass(x) ? 'Free trial ' + fmtD(x.pass_start) : `${fmtD(x.pass_start)} to ${fmtD(x.pass_end)}`}${oneClass(x) ? ` · ${visits.length} visit${visits.length === 1 ? '' : 's'}` : ''}${c ? (oneClass(x) ? ' · ' : ' · first: ') + esc(c.name) + ' ' + fmtT(c.start_time) : ''}${x.outcome_note ? ' · ' + esc(x.outcome_note) : ''}</div>${oneClass(x) ? palText((S.pass_requests || []).find(r => r.trial_id === x.id)) : passLine(c, passPicks('trial_id', x.id), visits.length)}</div>
    ${open ? `<div class="acts">${!compact && x.pass_end < today() ? `<button class="btn sm" data-act="script" data-k="pass" data-f="${f.id}" title="What to say on the call">${icon('phone')} Script</button>` : ''}${!compact && f.mobile && ghlOn() ? `<button class="btn sm" data-act="text-family" data-id="${f.id}">${icon('text')} Text</button>` : ''}${x.plan_token && !oneClass(x) && x.pass_end >= today() ? `<button class="btn sm" data-act="pass-week" data-t="${esc(x.plan_token)}" data-f="${f.id}">Classes</button>` : ''}${!visits.length && x.status !== 'attended' ? `<button class="btn sm" data-act="bk-move" data-id="${x.id}">Rebook</button>` : ''}${!compact && may('passes.joining|recommend.plans') ? joinBtn(f.id) : ''}<button class="btn sm pri" data-act="join" data-s="${x.student_id}" data-t="${x.id}">Joined</button><button class="btn sm" data-act="pass-no" data-id="${x.id}">Not joining</button></div>` : ''}</div>`;
}
SCREENS.passes = () => {
  const t = today(), seen = passTabsFor(), tab = seen.includes(UI.passTab) ? UI.passTab : seen[0];
  const sets = {
    running: S.trials.filter(x => ['booked', 'attended'].includes(x.status) && x.pass_end >= t),
    follow: S.trials.filter(x => ['booked', 'attended', 'no_show'].includes(x.status) && x.pass_end < t),
    joined: S.trials.filter(x => x.status === 'joined'),
    no: S.trials.filter(x => x.status === 'not_joining')
  };
  const all = S.trials.filter(x => x.pass_start >= addDays(t, -90)), conv = all.filter(x => x.status === 'joined').length, closed = all.filter(x => ['joined', 'not_joining'].includes(x.status)).length;
  const list = (sets[tab] || []).sort((a, b) => tab === 'running' ? a.pass_start.localeCompare(b.pass_start) : b.pass_end.localeCompare(a.pass_end));
  if (tab === 'forms') return joinsScreen(sets);
  if (tab === 'web' || tab === 'refer') return passesExtra(tab, sets, conv, closed);
  return head('Class passes', 'Free trials of one class, and the 7-day Unlimited Class Pass: every class for their age for a week.', '<button class="btn pri" data-act="pass-new">Book a trial</button>') +
    `<div class="kpis"><div class="kpi"><b>${sets.running.length}</b><span>running now</span></div><div class="kpi"><b>${sets.follow.length}</b><span>to follow up</span></div><div class="kpi"><b>${closed ? Math.round(100 * conv / closed) : 0}%</b><span>joined (last 90 days, ${conv} of ${closed})</span></div></div>
    ${passTabs(tab, sets)}
    <div class="card">${list.length ? `<div class="list">${list.map(x => passItem(x)).join('')}</div>` : emptyCard('passes', { running: 'No class passes running', follow: 'Nobody to follow up', joined: 'Nobody yet', no: 'Nobody yet' }[tab], tab === 'running' ? '<button class="btn sm pri" data-act="pass-new" style="margin-top:6px">Book a trial</button>' : '')}</div>`;
};

// ---------- Book a trial (29 Dec 2026): the AMA OS screen, on this hub's own timetable ----------
// Find the family or add them, up to four children, each with a class, day and time, then the fact find. It is a free trial of one class,
// or the 7-day class pass starting with that class. Either way the child is on that roll. The fact find is saved as a family note.
const BK = {};
const bkKid = s => ({ sid: s ? s.id : '', name: s ? sname(s) : '', year: s ? s.school_year || '' : '', dob: s ? s.dob || '' : '', medical: '', prog: '', day: '', cls: '', date: '' });
const bkReset = () => { Object.keys(BK).forEach(k => delete BK[k]); Object.assign(BK, { kind: 'one', v: {}, kids: [bkKid()], fid: '', move: '', q: '', ok: false, done: null }); };
bkReset();
const BK_SOURCES = ['Google', 'Instagram', 'Facebook', 'Friend or family', 'A current member', 'Drove past', 'School flyer', 'Birthday party', 'Website', 'Other'];
// [name, question, choices | 'area' | '' for a short answer]. 'heard' is saved on the family and 'know' on the child; the rest make the note.
const BK_FACTS = [['why', 'Main reason', ['Confidence', 'Fitness and strength', 'Loves to dance or perform', 'Tumbling and flexibility', 'Making friends', 'Exams and competitions', 'Something fun to do', 'Other']], ['score', 'How important is it to them? (10 = very)', ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1']],
  ['words', 'Why: in their words', 'area'], ['now', 'Why now: what has happened that made them look now?', 'area'], ['soon', 'When do they want to see results?', ['4 weeks', '8 weeks', '3 months', '6 months', '12 months', 'No fixed timeframe']], ['before', 'Trained before?', ['No, first time', 'Yes, at another studio', 'Yes, at Ascendance before']],
  ['who', 'Who decides about joining?', ''], ['there', 'Will they be at the trial?', ['Yes', 'No', 'Not sure']], ['times', 'Days and times that suit them', ''], ['heard', 'How did they hear about us?', BK_SOURCES], ['ref', 'Referred by (name)', ''], ['know', 'Anything the instructor should know', '']];
const BK_REC = [['plan', 'First membership', 'plans'], ['plan2', 'Second membership', 'plans'], ['rec', 'Notes for the recommendation (staff only)', 'area']];
const bkNames = k => { if (k.web && k.name === k.web.name) return { first: k.web.first, last: k.web.last }; const w = String(k.name || '').trim().split(/\s+/); return { first: w[0] || '', last: w.slice(1).join(' ') }; };
/** The days this child can come in the next four weeks the studio is open, with the classes on each: right age, right style, studio open, not started yet. */
function bkDays(k) {
  const g = groupsFor(k.year) || [], t = today(), now = nowHM(), out = [];
  for (let i = 0, open = 0; i <= 126; i++) { const d = addDays(t, i); if ((i > 62 || open >= 28) && !(k.far && d <= k.far)) break; if (closedOn(d)) continue; open++; // further ahead when they asked for a later day on the website
    const cs = S.classes.filter(c => c.active && c.day === dow(d) && g.includes(c.age_group) && (!k.prog || c.program_id === k.prog) && (i || c.start_time.slice(0, 5) > now)).sort((a, b) => a.start_time.localeCompare(b.start_time));
    if (cs.length) out.push({ d, cs }); }
  return out;
}
const bkEnd = d => BK.kind === 'one' ? d : addDays(d, 6);
// picks made on the website for a pass staff haven't booked in yet hold their spots too
const bkLeft = (c, d) => c.capacity - roster(c.id, d).length - (S.pass_picks || []).filter(p => p.request_id && p.class_id === c.id && p.date === d && !(S.pass_requests || []).some(r => r.id === p.request_id && r.status !== 'new')).length;
const bkRunning = fid => S.trials.filter(x => x.family_id === fid && x.id !== BK.move && ['booked', 'attended'].includes(x.status) && x.pass_end >= today());
const bkRunText = fid => bkRunning(fid).map(x => { const c = cls(x.first_class_id); return `${(S._students[x.student_id] || {}).first || 'A child'}: ${oneClass(x) ? 'free trial ' + fmtD(x.pass_start) : `class pass ${fmtD(x.pass_start)} to ${fmtD(x.pass_end)}`}${c ? `, ${oneClass(x) ? '' : 'first class '}${c.name} at ${fmtT(c.start_time)}` : ''}`; }).join('; ');
function bkFound() {
  const q = BK.q.toLowerCase().trim(), dg = q.replace(/\D/g, ''); if (q.length < 2) return '';
  const hit = f => { const hay = [fname(f), f.email, ...kids(f.id).map(sname)].join(' ').toLowerCase(); return q.split(/\s+/).every(w => hay.includes(w)) || (dg.length >= 3 && [f.mobile, f.mobile2].some(m => (m || '').replace(/\D/g, '').includes(dg))); };
  return S.families.filter(f => !f.erased_at && hit(f)).slice(0, 8).map(f => { const ts = S.trials.filter(x => x.family_id === f.id), t = today(), nos = ts.filter(x => x.status === 'no_show').length, up = ts.filter(x => ['booked', 'attended'].includes(x.status) && x.pass_end >= t).length, had = ts.length - nos - up;
    return `<button type="button" class="hf-r" data-act="bk-fam" data-f="${f.id}"><b>${esc(fname(f))}</b> ${st(f.status)}<div class="muted small">${esc([f.mobile, kids(f.id).map(s => s.first).join(', '), ts.length ? `Trials: ${[had && had + ' done', up && up + ' booked', nos && nos + ' no-show'].filter(Boolean).join(', ')}` : 'No trials yet'].filter(Boolean).join(' · '))}</div></button>`; }).join('') || '<p class="muted small" style="margin:8px 0 0">Nobody in the hub matches. Fill in their details below.</p>';
}
const bkIn = (id, label, val, type = 'text', extra = '') => `<label class="f">${esc(label)}<input id="bk-${id}" name="${id}" data-bk="${id}" type="${type}" value="${esc(val || '')}" ${extra}></label>`;
const bkSel = (id, label, val, list) => `<label class="f">${esc(label)}<select id="bk-${id}" name="${id}" data-bk="${id}">${opt('', 'Choose…', val)}${list.map(x => Array.isArray(x) ? opt(x[0], x[1], val) : opt(x, x, val)).join('')}</select></label>`;
/** Class, day and time for child i. */
function bkTimes(k, i) {
  if (!k.year) return '<p class="muted small" style="margin:10px 0 0">Choose their school year to see the classes for their age.</p>';
  const all = bkDays(Object.assign({}, k, { prog: '' })), progs = S.programs.filter(p => all.some(x => x.cs.some(c => c.program_id === p.id))), days = k.prog ? bkDays(k) : [], on = days.find(x => x.d === (k.day || k.date)) || days[0], first = BK.kids[0], pick = k.cls && cls(k.cls);
  const same = i && first.cls && !(k.cls === first.cls && k.date === first.date) && (groupsFor(k.year) || []).includes((cls(first.cls) || {}).age_group);
  return `<div class="hf-l">Class${BK.kids.length > 1 ? ' for student ' + (i + 1) : ''}</div><div class="chips" ${k.prog ? '' : `id="bk-t${i}"`}>${progs.map(p => [p.id, p.name]).map(([id, n]) => `<button type="button" class="tg" id="bk-p${i}-${id}" data-act="bk-prog" data-i="${i}" data-v="${id}" aria-pressed="${k.prog === id}">${esc(n)}</button>`).join('')}</div>
    ${same ? `<button type="button" class="btn sm" data-act="bk-same" data-i="${i}">Same class and time as ${esc(bkNames(first).first || 'student 1')}</button>` : ''}
    ${on ? `<div class="hf-l">Day</div><div class="bk-days" data-i="${i}">${days.map(x => `<button type="button" class="bk-day" id="bk-d${i}-${x.d}" data-act="bk-day" data-i="${i}" data-v="${x.d}" aria-pressed="${x.d === on.d}"><span>${DAYS[dow(x.d)].slice(0, 3)}</span><b>${fmtD(x.d).split(' ').slice(1).join(' ')}</b><small>${x.cs.length === 1 ? '1 class' : x.cs.length + ' classes'}</small></button>`).join('')}</div>
    <div class="hf-l">Time</div><div class="hf-pick bk-times" id="bk-t${i}">${on.cs.map(c => { const left = bkLeft(c, on.d), sel = k.cls === c.id && k.date === on.d; return `<button type="button" id="bk-c${i}-${c.id}" data-act="bk-time" data-i="${i}" data-c="${c.id}" data-d="${on.d}" aria-pressed="${sel}" ${left < 1 && !sel ? 'disabled' : ''}>${fmtT(c.start_time)} ${esc(c.name)}<small>${left < 1 ? 'Full' : left + (left === 1 ? ' spot' : ' spots') + ' left'}</small></button>`; }).join('')}</div>` : k.prog || !progs.length ? `<p class="muted small" ${k.prog ? `id="bk-t${i}"` : ''}>No classes for their age coming up.</p>` : ''}
    ${pick ? `<p class="bk-pick"><b>${esc(pick.name)}, ${fmtD(k.date)} at ${fmtT(pick.start_time)}</b><br><span class="small">${BK.kind === 'one' ? 'Free trial: this class only' : `Class pass runs ${fmtD(k.date)} to ${fmtD(bkEnd(k.date))}`}</span></p>` : ''}`;
}
SCREENS.trial = () => {
  const v = BK.v, f = BK.fid && S._families[BK.fid], n = BK.kids.length;
  if (BK.done) return head('Book a trial', '') + `<section class="card" id="bkDone"><h2>${BK.done.moved ? 'Moved' : 'Booked'}</h2><ul class="bk-list">${BK.done.rows.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted small">${esc(BK.done.note)}</p><div class="row"><button class="btn pri" data-act="bk-again">Book another</button><a class="btn" href="#/family/${BK.done.fid}">Open the family</a></div></section>`;
  const part = (t, body) => `<section class="bk-part"><h3>${t}</h3>${body}</section>`, year = (k, i) => `<label class="f">School year<select id="bk-year${i}" name="year${i}" data-bkk="year" data-i="${i}">${opt('', 'Choose…')}${YEARS.map(y => opt(y, yearLabel(y) + (y === 'Pre' ? ' (Tiny Stars)' : ''), k.year)).join('')}</select></label>`;
  if (BK.move) { const k = BK.kids[0];
    return head('Rebook a trial', `${esc(k.name)}: ${BK.kind === 'one' ? 'pick a new class for the trial.' : 'pick a new first class. The 7 days start again from that day.'}`, '<button class="btn" data-act="bk-again">Book someone else</button>') +
      `<form class="card hf bk" data-form="trial" novalidate>${part('New class and time', (k.year ? '' : `<div class="hf-2">${year(k, 0)}</div>`) + bkTimes(k, 0))}<div class="hf-foot"><button class="btn pri">Move the trial</button><p id="bkMsg" class="small" style="margin:8px 0 0"></p></div></form>`; }
  const others = f ? kids(f.id).filter(s => !BK.kids.some(k => k.sid === s.id)) : [], notes = may('families.notes');
  // with one new student, "Anything the instructor should know" is in the fact find; with more, each student has their own
  const know = (k, i) => `<label class="f">Anything the instructor should know<input id="bk-med${i}" name="med${i}" data-bkk="medical" data-i="${i}" value="${esc(k.medical)}" placeholder="medical, shy, learning needs"></label>`;
  const kid = (k, i) => `<div class="bk-kid">
    ${others.length && !k.sid ? `<div class="hf-l">Who is it for?</div><div class="chips">${others.map(s => `<button type="button" class="tg" data-act="bk-kid" data-i="${i}" data-s="${s.id}">${esc(s.first)}${s.status === 'active' ? ' (member)' : ''}</button>`).join('')}</div>` : ''}
    <div class="hf-2">${k.sid ? `<div class="f">${n > 1 ? 'Student ' + (i + 1) : 'Student'}<p class="bk-who"><b>${esc(k.name)}</b> <button type="button" class="btn sm" data-act="bk-kid" data-i="${i}" data-s="">Someone else</button></p></div>` :
      `<label class="f">${n > 1 ? 'Student ' + (i + 1) : 'Student name'}<input id="bk-name${i}" name="name${i}" data-bkk="name" data-i="${i}" value="${esc(k.name)}" autocomplete="off"></label><label class="f">Date of birth<input id="bk-dob${i}" name="dob${i}" type="date" max="${today()}" data-bkk="dob" data-i="${i}" value="${esc(k.dob)}"></label>`}${year(k, i)}${n > 1 && !k.sid ? know(k, i) : ''}</div>${bkTimes(k, i)}</div>`;
  const plans = S.plans.filter(p => p.active).map(p => p.name), ask = xs => xs.map(([id, l, t]) => id === 'know' ? (n > 1 || (BK.kids[0].sid && !notes) ? '' : know(BK.kids[0], 0)) : id === 'heard' ? (f && f.source ? '' : bkSel('source', l, v.source, t)) : !notes ? '' :
    t === 'area' ? `<label class="f bk-wide">${esc(l)}<textarea id="bk-${id}" name="${id}" data-bk="${id}" rows="2">${esc(v[id] || '')}</textarea></label>` : t === '' ? bkIn(id, l, v[id]) : bkSel(id, l, v[id], t === 'plans' ? plans : t)).join('');
  const run = f && bkRunText(f.id), pickN = (id, l, val, list) => `<label class="f">${l}<select id="${id}" data-bkpick="${id}">${list.map(([k, t]) => opt(k, t, val)).join('')}</select></label>`;
  return head('Book a trial', '', '<button class="btn" data-act="bk-again">Start again</button>') +
    `<section class="card bk bk-find"><label class="f">Find a family<input id="bk-q" type="search" data-bk="q" autocomplete="off" placeholder="Name, mobile or email: see their trials" value="${esc(BK.q)}"></label><div id="bkFound">${bkFound()}</div></section>
    ${BK.web ? `<p class="hf-warn" id="bkWeb" style="margin:0 0 12px"><b>Booked on the website ${fmtTS(BK.web.created_at)}.</b> Check it, then tap Book the trial.${BK.kids.some(k => k.pay) ? ' ' + BK.kids.filter(k => k.pay).map(k => `${esc(k.web.first)}: ${k.pay}`).join(' ') : ''}${BK.web.note ? ` They wrote: "${esc(BK.web.note)}"` : ''}</p>` : ''}
    <form class="card hf bk" data-form="trial" novalidate>
    ${part('Parent', f ? `<div class="hf-fam"><div class="hf-fh"><b>${esc(fname(f))}</b><button type="button" class="btn sm" data-act="bk-fam" data-f="">Someone new instead</button></div><div class="muted small">${esc([f.mobile, f.email].filter(Boolean).join(' · '))}</div>${run ? `<p class="hf-warn">Already booked. ${esc(run)}</p>` : ''}</div>` :
      `<div class="hf-2">${bkIn('parent_first', 'Parent first name', v.parent_first, 'text', 'autocomplete="off"')}${bkIn('parent_last', 'Parent last name', v.parent_last, 'text', 'autocomplete="off"')}${bkIn('mobile', 'Mobile', v.mobile, 'tel', 'autocomplete="off" placeholder="04xx xxx xxx"')}${bkIn('email', 'Email', v.email, 'email', 'autocomplete="off"')}</div>
      <label class="check" style="margin-top:10px"><input type="checkbox" id="bk-consent" data-bk="consent" ${v.consent ? 'checked' : ''}> The parent or guardian is happy for us to keep these details (tell them about the privacy page)</label>`)}
    ${part('Students and trial times', `<div class="hf-2">${pickN('bkCount', 'How many students?', n, [1, 2, 3, 4].map(x => [x, x]))}${pickN('bkKind', 'Trial type', BK.kind, [['one', 'Standard trial (1 class)'], ['pass', '7-day class pass']])}</div>${BK.kids.map(kid).join('')}`)}
    ${part('Fact find', `<div class="hf-2">${ask(BK_FACTS)}</div>${notes ? `<details class="bk-rec" ${BK_REC.some(([id]) => v[id]) ? 'open' : ''}><summary>Add a recommendation now (optional)</summary><div class="hf-2">${ask(BK_REC)}</div></details>` : ''}`)}
    <div class="hf-foot"><button class="btn pri" id="bkGo">${BK.ask ? 'Book anyway' : 'Book the trial'}</button><p id="bkMsg" class="small ${BK.ask ? 'hf-warn' : ''}" style="margin:8px 0 0" role="status">${esc(BK.ask || '')}</p></div></form>`;
};
function bkDraw() { const at = [...document.querySelectorAll('.bk-days')].map(x => x.scrollLeft); UI.keepScroll = true; draw(); document.querySelectorAll('.bk-days').forEach((x, i) => { x.scrollLeft = at[i] || 0; const on = x.querySelector('[aria-pressed=true]'); if (!on) return; const p = on.getBoundingClientRect(), q = x.getBoundingClientRect(); if (p.left < q.left || p.right > q.right) x.scrollLeft += p.left - q.left - 8; }); }
/** A free trial or class pass booked on the website: the same screen, filled in. Children sent by the same parent come together. */
function bkWeb(id) {
  const one = S.pass_requests.find(x => x.id === id), rs = webNew().filter(r => (r.kind === 'one') === (one.kind === 'one') && m9(r.mobile) === m9(one.mobile)).sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(0, 4), r = rs[0], f = famBy9(m9(r.mobile));
  bkReset(); BK.fid = f ? f.id : ''; BK.web = r; BK.kind = one.kind === 'one' ? 'one' : 'pass'; BK.v = { parent_first: r.parent_first, parent_last: r.parent_last || '', mobile: r.mobile, email: r.email || '', consent: !!r.consent_at, source: r.referrer_family_id ? 'Friend or family' : r.source || 'Website' };
  BK.kids = rs.map(r => { const last = r.child_last || (f ? f.parent_last : r.parent_last) || '', name = (r.child_first + ' ' + last).trim(), s = f && kids(f.id).find(x => sname(x).toLowerCase() === name.toLowerCase()), k = bkKid(s), c = cls(r.class_id);
    Object.assign(k, { req: r.id, photo: r.photo_ok, pay: webPay(r), web: { first: r.child_first, last, name }, year: r.school_year || k.year, medical: r.medical || '', far: r.start_date || '', prog: c ? c.program_id : '', day: r.start_date || '' }); if (!s) k.name = name;
    if (c && bkDays(k).some(x => x.d === r.start_date && x.cs.some(y => y.id === c.id))) Object.assign(k, { cls: c.id, date: r.start_date }); return k; });
  goTo('#/trial');
}
const bkKeep = (was, k) => was && was.req ? Object.assign(k, { req: was.req, photo: was.photo, pay: was.pay, far: was.far, web: was.web, name: k.name || was.web.name, year: k.year || was.year, medical: was.medical, prog: was.prog, day: was.day, cls: was.cls, date: was.date }) : k;
function bkOpen(fid) {
  const f = fid && S._families[fid];
  if (f || BK.done || BK.move || BK.web) bkReset();
  if (f) { BK.fid = f.id; const ks = kids(f.id).filter(s => s.status !== 'active'); if (ks.length === 1) BK.kids = [bkKid(ks[0])]; }
  if (route().name === 'trial') bkDraw(); else goTo('#/trial');
}
document.addEventListener('input', e => { const el = e.target, d = el.dataset; if (!d) return;
  if (d.bkpick) { BK.ask = ''; if (d.bkpick === 'bkKind') BK.kind = el.value; else { while (BK.kids.length < +el.value) BK.kids.push(bkKid()); BK.kids.length = +el.value; } bkDraw(); return; }
  if (d.bk === 'q') { BK.q = el.value; $('#bkFound').innerHTML = bkFound(); } else if (d.bk) BK.v[d.bk] = el.type === 'checkbox' ? el.checked : el.value; else if (d.bkk && BK.kids[d.i]) BK.kids[d.i][d.bkk] = el.value; else return;
  BK.ask = '';
  if (d.bkk === 'year') { Object.assign(BK.kids[d.i], { prog: '', day: '', cls: '', date: '' }); bkDraw(); } });

// ---------- Holds & cancellations ----------
// ---------- Progress ----------
SCREENS.progress = (a, b) => {
  const seen = progTabsFor(), pt = seen.includes(UI.progTab) ? UI.progTab : seen[0];
  if (a === 'l' && seen.includes('levels')) return levelPage(b);
  if (a === 't' ? seen.includes('tick') : !a && pt === 'tick') return tickScreen(b);
  if (a ? a !== 's' && !seen.includes('stars') : pt !== 'stars') return pt === 'moves' ? movesScreen() : levelsScreen();
  if (a === 's' && !seen.includes('stars')) return head('Progress', '') + S.students.filter(s => s.id === b).map(s => stuLevelCards(s) + obsCard(s)).join('');
  let studs, title, disc = UI.progDisc;
  if (a === 's') { const s = S._students[b]; studs = s ? [s] : []; title = s ? sname(s) : ''; disc = disc || 'acro'; }
  else {
    const c = cls(a) || S.classes.find(c => c.active && c.day === dow(today())) || S.classes[0];
    UI.progClass = c && c.id; studs = c ? roster(c.id, nextDate(c.day)).map(r => r.s) : []; title = c ? classLabel(c) : '';
    disc = disc || (c && (c.age_group === 'tiny' ? 'tiny' : ['acro', 'circus', 'dance'].includes(progOf(c).discipline) ? progOf(c).discipline : 'dance'));
  }
  const sk = S.skills.filter(x => x.discipline === disc && !x.page_id);
  const levels = uniq(sk.map(x => x.level));
  const has = new Set(S.student_skills.map(x => x.student_id + ':' + x.skill_id));
  return head('Progress', a === 's' ? 'Tap a star when they show the skill.' : 'Level pathway: tap a star when a student shows the skill. Informal gradings move them up when they are ready.',
    a === 's' ? `<a class="btn" href="#/family/${(studs[0] || {}).family_id}">Back to family</a>` : `<select data-input="progClass" id="progClass" aria-label="Class" style="max-width:340px">${classOptions(UI.progClass)}</select>`) +
    (a === 's' ? studs.map(s => stuLevelCards(s) + obsCard(s)).join('') + '<h2 style="margin:18px 0 8px">Star chart</h2>' : progTabs('stars')) +
    `<div class="row between" style="margin-bottom:12px"><h2 style="margin:0">${esc(title)}</h2><div class="seg">${[['dance', 'Dance'], ['acro', 'Acro'], ['circus', 'Circus'], ['tiny', 'Tiny Stars']].map(([k, l]) => `<button data-act="prog-disc" data-v="${k}" class="${disc === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    ${!studs.length ? '<div class="card"><p class="empty">No students in this class yet.</p></div>' : `<div class="matrix"><table><thead><tr><th>Student</th>${levels.map(l => sk.filter(x => x.level === l).map((x, i) => `<th class="sk" title="${esc(l)}">${i === 0 ? `<b>${esc(l)}</b> · ` : ''}${esc(x.name)}</th>`).join('')).join('')}<th>Level</th></tr></thead><tbody>
    ${studs.map(s => {
      const lvl = levels.filter(l => sk.filter(x => x.level === l).every(x => has.has(s.id + ':' + x.id))).pop();
      return `<tr><td><a href="#/progress/s/${s.id}" style="color:inherit"><b>${esc(sname(s))}</b></a></td>${sk.map(x => `<td><button class="star ${has.has(s.id + ':' + x.id) ? 'on' : ''}" data-act="skill" data-s="${s.id}" data-k="${x.id}" aria-label="${esc(x.name)} for ${esc(s.first)}" aria-pressed="${has.has(s.id + ':' + x.id)}">${STAR}</button></td>`).join('')}<td>${lvl ? chip(lvl + ' complete', 'warn') : '<span class="muted small">—</span>'}</td></tr>`;
    }).join('')}</tbody></table></div>`}
    ${may('progress.skills') ? '<p class="muted small">Edit the skills list in Settings → Skills.</p>' : ''}`;
};

// ---------- Messages ----------
SCREENS.messages = () => {
  const tab = UI.msgTab || 'queued';
  const rows = S.outbox.filter(o => o.status === tab);
  const n = k => S.outbox.filter(o => o.status === k).length;
  return head('Automatic messages', 'Every text and email the hub prepares. Nothing reaches a family until it is switched on in Texts & emails.') +
    `<div class="tabs">${[['queued', 'Ready to send'], ['recorded', 'Record only'], ['sent', 'Sent'], ['failed', 'Failed'], ['skipped', 'Skipped']].map(([k, l]) => `<button data-act="msg-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l} (${n(k)})</button>`).join('')}</div>
    ${tab === 'recorded' ? '<p class="muted small">Record only: what the hub would have sent while a flow is being checked. Compare these with what actually went out before switching the flow on.</p>' : ''}
    ${tab === 'queued' ? `<p class="muted small">${ghlSends() ? 'Sending through GHL is on: approved flows go out by themselves between 8am and 8pm. You can also send one now.' : 'Send each one through GHL, or open it on the studio phone or email and tap "Mark sent". Switch on automatic sending in Settings → GHL.'}</p>` : ''}
    ${tab === 'failed' ? '<p class="muted small">GHL could not send these. Fix the cause (usually the number), then send again.</p>' : ''}
    <div class="grid">${rows.map(o => {
      const f = o.family_id && fam(o.family_id);
      const sms = o.to_addr ? `sms:${encodeURIComponent(o.to_addr.replace(/\s/g, ''))}?&body=${encodeURIComponent(withOptOut(o))}` : '';
      const mail = o.to_addr ? `mailto:${encodeURIComponent(o.to_addr)}?subject=${encodeURIComponent(o.subject || '')}&body=${encodeURIComponent(withOptOut(o))}` : '';
      return `<article class="card msg ${o.status}"><div class="row between"><span class="chip ${o.channel === 'sms' ? 'brand' : ''}">${o.channel === 'sms' ? 'Text' : 'Email'}</span><span class="muted tiny">${fmtTS(o.created_at)}</span></div>
        <h3 style="margin-top:8px">${esc((S._auto[o.automation] || {}).name || 'Message')}</h3>
        <div class="small muted">To ${esc(o.to_name || '')} ${o.to_addr ? '· ' + esc(o.to_addr) : chip('No ' + (o.channel === 'sms' ? 'mobile' : 'email') + ' on file', 'err')}${f ? ` · <a href="#/family/${f.id}">family</a>` : ''}</div>
        ${o.subject ? `<div class="subj"><b>Subject:</b> ${esc(o.subject)}</div>` : ''}<pre>${esc(o.body)}</pre>
        ${o.error ? `<p class="small" style="color:var(--err)">${esc(o.error)}</p>` : ''}
        ${o.status === 'failed' ? `<div class="row" style="margin-top:10px">${ghlOn() ? `<button class="btn sm pri" data-act="msg-ghl" data-id="${o.id}">Send again through GHL</button>` : ''}<button class="btn sm" data-act="msg-set" data-v="queued" data-id="${o.id}">Back to Ready</button><button class="btn sm" data-act="msg-set" data-v="skipped" data-id="${o.id}">Skip</button></div>` : ''}
        ${o.status === 'queued' ? `<div class="row" style="margin-top:10px">${ghlOn() && o.to_addr ? `<button class="btn sm pri" data-act="msg-ghl" data-id="${o.id}">Send through GHL</button>` : ''}${o.to_addr ? `<a class="btn sm" href="${o.channel === 'sms' ? sms : mail}">Open in ${o.channel === 'sms' ? 'Messages' : 'Mail'}</a>` : ''}<button class="btn sm" data-act="msg-copy" data-id="${o.id}">Copy</button><button class="btn sm" data-act="msg-set" data-v="sent" data-id="${o.id}">Mark sent</button><button class="btn sm" data-act="msg-set" data-v="skipped" data-id="${o.id}">Skip</button></div>` : ''}
        ${o.sent_at ? `<p class="muted tiny">Sent ${fmtTS(o.sent_at)}${o.sent_by ? ' by ' + esc((S._staff[o.sent_by] || {}).name) : ' automatically'}${o.ghl_id ? ' through GHL' : ''}</p>` : ''}</article>`;
    }).join('') || `<div class="card" style="grid-column:1/-1">${emptyCard('messages', 'Nothing here', tab === 'queued' ? 'Automatic texts and emails that are ready to go show up here.' : '')}</div>`}</div>`;
};

// ---------- Settings ----------
SCREENS.settings = () => {
  const mine = SETTINGS_TABS.filter(x => may(x[2])).map(x => x.slice(0, 2)).concat(isOwner() ? [['payments', 'Payments'], ['limits', 'Daily limits'], ['jterms', 'Joining terms']] : []);
  const tab = mine.some(x => x[0] === UI.setTab) ? UI.setTab : (mine[0] || [''])[0];
  const groups = SET_GROUPS.map(([g, ks]) => [g, mine.filter(x => ks.includes(x[0]))]).filter(x => x[1].length), other = mine.filter(x => !SET_GROUPS.some(g => g[1].includes(x[0]))); if (other.length) groups.push(['Other', other]);
  const tabs = `<div class="tabs">${groups.map(([g, l]) => `<h2>${g}</h2>${l.map(([k, l]) => `<button data-act="set-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}${k === 'privacy' && openPriv().length ? ` (${openPriv().length})` : ''}</button>`).join('')}`).join('')}</div>`;
  let body = '';
  if (tab === 'studio') {
    const s = S.studio;
    if (may('settings.studio:read')) body = `<form class="card form" data-form="studio">${field('Studio name', inp('name', s.name))}${field('Phone', inp('phone', s.phone))}${field('Email', inp('email', s.email, 'email'))}${field('Address', inp('address', s.address), 'full')}${field('Check-in kiosk staff PIN (stops children leaving the kiosk)', inp('kiosk_pin', s.kiosk_pin, 'text', 'inputmode="numeric" maxlength="8" autocomplete="off" placeholder="e.g. 2468"'))}
      ${field('Referral reward (shown to parents)', inp('referral_reward', s.referral_reward, 'text', 'placeholder="e.g. a free week of classes"'))}${seePrices() ? field('Joining fee ($, filled in on new joining forms)', inp('joining_fee', s.joining_fee || '', 'number', 'min="0" max="20000" step="0.01"')) : ''}
      ${field('Foyer TV message', inp('tv_message', s.tv_message, 'text', 'placeholder="e.g. Concert tickets on sale now!"'), 'full')}
      ${field('Notice to cancel (days)', inp('notice_days', s.notice_days || 30, 'number', 'min="0" max="120"'))}${field('Medical holds inside the terms: up to (weeks)', inp('hold_max_weeks', s.hold_max_weeks || 6, 'number', 'min="1" max="26"'))}
      ${field('Signing page address (leave blank to use this site)', inp('sign_base', s.sign_base, 'url', 'placeholder="https://hub.ascendance-online.com/sign/"'), 'full')}
      <div class="full" style="border-top:1px solid var(--line);padding-top:14px"><h3 style="margin:0 0 4px">Daily email</h3><p class="small muted" style="margin:0 0 10px">A summary at 7am each morning: what needs you today, yesterday's numbers, today's classes and parties. Sent through GHL, so sending must be on in Settings, GHL.</p>
        <label class="check"><input type="checkbox" name="daily_email" ${s.daily_email ? 'checked' : ''}> Send the daily email</label></div>
      ${field('Send it to (leave blank for the owners on the Staff tab; separate several with commas)', inp('daily_to', s.daily_to, 'text', 'placeholder="owner@example.com"'), 'full')}
      <div class="full row"><button class="btn pri">Save</button>${DB.demo ? '' : '<button type="button" class="btn" data-act="daily-preview">Preview the email</button><button type="button" class="btn" data-act="daily-test">Send a test now</button>'}<span class="small muted" id="dailyMsg"></span></div></form>`;
    if (may('settings.closures:read')) body += closuresCard();
  } else if (tab === 'payments' && isOwner()) {
    body = paymentsCard();
  } else if (tab === 'limits' && isOwner()) {
    body = limitsCard();
  } else if (tab === 'staff') {
    body = accessPage();
  } else if (tab === 'certs') {
    body = certsPage();
  } else if (tab === 'plans') {
    body = `<div class="card"><p class="muted small">All-inclusive weekly memberships. Changing a price here does not change what families already pay.</p><div class="list">${S.plans.map(p => `<form class="item" data-form="plan" data-id="${p.id}"><input name="name" value="${esc(p.name)}" aria-label="Plan name" class="grow"><input name="classes_per_week" type="number" min="1" value="${esc(p.classes_per_week ?? '')}" placeholder="Unlimited" style="width:110px" aria-label="Classes a week"><input name="weekly_price" type="number" step="0.01" value="${esc(p.weekly_price)}" style="width:100px" aria-label="Price a week"><label class="check"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> On sale</label><button class="btn sm">Save</button></form>`).join('')}</div>
      <form class="form" data-form="plan" style="margin-top:14px">${field('New plan name', inp('name', '', 'text', 'required placeholder="2 classes a week"'))}${field('Classes a week (blank = unlimited)', inp('classes_per_week', '', 'number', 'min="1"'))}${field('Price a week ($)', inp('weekly_price', '', 'number', 'step="0.01" required'))}<div class="full"><button class="btn pri">Add plan</button></div></form></div>`;
  } else if (tab === 'classes') {
    body = `<div class="card"><div class="row between"><p class="muted small" style="margin:0">${S.classes.length} classes. Turned-off classes are hidden from the timetable and keep their history.</p><button class="btn" data-act="class-new">Add class</button></div><div class="list">${S.classes.map(c => `<div class="item"><span class="bar" style="background:${esc(progOf(c).colour)}"></span><div class="grow"><div class="t">${DAYS[c.day].slice(0, 3)} ${fmtT(c.start_time)} · ${esc(c.name)} ${c.active ? '' : chip('Off')}</div><div class="s">${esc((S._age[c.age_group] || {}).name)} · capacity ${c.capacity}${c.teacher_id ? ' · ' + esc((S._staff[c.teacher_id] || {}).name) : ''}${c.room ? ' · ' + esc(c.room) : ''}</div></div><button class="btn sm" data-act="class-edit" data-id="${c.id}">Edit</button></div>`).join('')}</div></div>`;
  } else if (tab === 'efc') {
    const rows = (S.efc_members || []).map(m => Object.assign({ m }, efcFlags(m)));
    const flt = UI.efcF || 'flags', shown = rows.filter(r => flt === 'all' ? true : flt === 'flags' ? r.flags.some(g => g[0] !== 'Not in the hub') : r.flags.some(g => g[0] === 'Not in the hub'))
      .sort((a, b) => (b.days ?? 9999) - (a.days ?? 9999));
    const cnt = k => rows.filter(r => r.flags.some(g => g[0].startsWith(k))).length;
    body = `<div class="card"><div class="row between"><div><h2 style="margin:0">EFC Aquila</h2><p class="muted small" style="margin:4px 0 0">${S.efc ? `Location: <b>${esc(S.efc.location)}</b> · ${S.efc.members} enrolled members · pulled ${fmtTS(S.efc.last_pull)}` : 'Not pulled yet. Add the EFC_KEY secret in Supabase (Edge Functions → Secrets), then check the connection.'}</p></div>
      <div class="row"><button class="btn" data-act="efc-check">Check connection</button><button class="btn pri" data-act="efc-pull">Pull members from EFC</button><button class="btn" data-act="efc-levels">Pull levels</button></div></div><p id="efcMsg" class="small"></p>
      <p class="muted small" style="margin:0">Levels: each student's programmes and current level from EFC, shown on their card and the class roll. ${S.efc && S.efc.last_levels ? 'Last pulled ' + fmtTS(S.efc.last_levels) + '. ' : ''}Refreshed by itself once a day.</p>
      <p class="muted small">The hub reads members and class bookings from EFC. It only writes check-ins, and only if you switch that on below. The key stays in Supabase and is never shown here.</p></div>
      ${efcSyncCard()}${payLinkCard()}
      ${rows.length ? `<div class="kpis" style="margin-top:14px"><div class="kpi"><b>${cnt('Billing, not training')}</b><span>billing, not training (30+ days)</span></div><div class="kpi"><b>${cnt('Possible ghost')}</b><span>possible ghosts (no invoice, 60+ days)</span></div><div class="kpi"><b>${cnt('Overdue')}</b><span>overdue</span></div><div class="kpi"><b>${cnt('Not in the hub')}</b><span>in EFC, not in the hub</span></div></div>
      <div class="row" style="margin-bottom:10px"><div class="seg">${[['flags', 'Needs a look'], ['missing', 'Not in the hub'], ['all', 'Everyone']].map(([k, l]) => `<button data-act="efc-f" data-v="${k}" class="${flt === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="card"><div class="list">${shown.slice(0, 400).map(({ m, days, flags, fm }) => `<div class="item"><div class="grow"><div class="t">${esc(m.student || '')} ${flags.map(g => chip(g[0], g[1])).join(' ')}</div><div class="s">${esc(m.parent || '')}${m.mobile ? ' · ' + esc(m.mobile) : ''} · ${esc(m.groups || 'No group')} · last in class ${m.last_attended ? fmtD(m.last_attended) + ` (${days} days)` : 'never'}${m.next_invoice ? ` · next ${seePaid() ? money(m.next_amount) : 'invoice'} ${fmtD(m.next_invoice)}` : ''}</div></div>${fm ? `<a class="btn sm" href="#/family/${fm.id}">Family</a>` : ''}</div>`).join('') || '<p class="empty">Nothing here.</p>'}</div></div>` : ''}`;
  } else if (tab === 'ghl') {
    const t = today(), since = UI.ghlF === 'all' ? '' : addDays(t, -(Number(UI.ghlF) || 30));
    const leads = (S.ghl_contacts || []).filter(c => !(c.mobile9 && famBy9(c.mobile9)) && (!since || (c.added_at || '') >= since)).sort((a, b) => (b.added_at || '').localeCompare(a.added_at || ''));
    body = `<div class="card"><div class="row between"><div><h2 style="margin:0">GoHighLevel</h2><p class="muted small" style="margin:4px 0 0">${S.ghl && S.ghl.last_pull ? `${S.ghl.contacts} contacts · pulled ${fmtTS(S.ghl.last_pull)}` : 'Not pulled yet. Add the GHL_TOKEN secret in Supabase (Edge Functions → Secrets) and the location ID below, then check the connection.'}</p></div>
      <div class="row"><button class="btn" data-act="ghl-check">Check connection</button><button class="btn pri" data-act="ghl-pull">Pull contacts from GHL</button></div></div><p id="ghlMsg" class="small"></p>
      <div class="item" style="margin:10px 0"><div class="grow"><div class="t">Send messages through GHL ${S.ghl && S.ghl.send_on ? chip('On', 'ok') : chip('Off')}</div><div class="s">When on, messages from flows set to Send (and approved in Automations) go out by themselves from GHL, 8am to 8pm. Record-only flows never send.</div></div>${may('automations.sending') ? `<button class="btn sm ${S.ghl && S.ghl.send_on ? 'danger' : 'pri'}" data-act="ghl-send-on" data-v="${S.ghl && S.ghl.send_on ? '' : '1'}">${S.ghl && S.ghl.send_on ? 'Turn off' : 'Turn on'}</button>` : ''}</div>
      <form class="form" data-form="ghl-loc">${field('GHL location ID', inp('location_id', (S.ghl || {}).location_id || '', 'text', 'required'))}<div class="full"><button class="btn">Save location ID</button></div></form>
      ${ghlCals()}
      ${(() => { const y = ((S.settings || []).find(x => x.key === 'ghl_sync') || {}).value; return y && y.last ? `<p class="small">Inbox: last synced ${fmtTS(y.last)}${y.left ? `, ${y.left} conversations still importing` : ''}${y.hist_done ? ', full history in' : ', history still importing'}.</p>` : '<p class="small muted">Inbox: the first import starts within 2 minutes of the token working.</p>'; })()}
      <p class="muted small">The private integration in GHL needs these scopes: View Contacts, Edit Contacts, View Conversations, View Conversation Messages, Edit Conversation Messages, View Users, View Calendars, View Calendar Events, Edit Calendar Events. The token stays in Supabase and is never shown here.</p></div>
      ${(S.ghl_contacts || []).length ? `<h3 style="margin:16px 0 8px">Enquiries not in the hub yet</h3><div class="row" style="margin-bottom:10px"><div class="seg">${[['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All']].map(([k, l]) => `<button data-act="ghl-f" data-v="${k}" class="${(UI.ghlF || '30') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="card">${leads.length ? `<div class="list">${leads.slice(0, 400).map(c => `<div class="item"><div class="grow"><div class="t">${esc(c.name || 'No name')} ${(c.tags || []).map(x => chip(x)).join(' ')}</div><div class="s">${c.phone ? esc(c.phone) : 'no mobile'}${c.email ? ' · ' + esc(c.email) : ''}${c.source ? ' · ' + esc(c.source) : ''} · added ${c.added_at ? fmtD(c.added_at.slice(0, 10)) : 'unknown'}</div></div>${c.phone ? `<button class="btn sm" data-act="ghl-pass" data-id="${esc(c.id)}">Book pass</button>` : ''}</div>`).join('')}</div>` : '<p class="muted small">Everyone in this range is already in the hub.</p>'}</div>${S.ghl && S.ghl.contacts > S.ghl_contacts.length ? `<p class="muted small">${S.ghl.contacts - S.ghl_contacts.length} contacts are hidden here because we've had nothing to do with them for 12 months. They're still in GHL.</p>` : ''}` : ''}`;
  } else {
    body = `<div class="card"><p class="muted small">These skills drive the star chart. Skills for a colour level are on its own page, in Progress. The starter list is a placeholder: replace it with the studio's own level pathway.</p>
      ${uniq(S.skills.filter(x => !x.page_id).map(x => x.discipline)).map(d => `<h3 style="margin-top:12px;text-transform:capitalize">${esc(d)}</h3><div class="list">${S.skills.filter(x => x.discipline === d && !x.page_id).map(x => `<div class="item"><div class="grow">${esc(x.level)} · ${esc(x.name)}</div><button class="btn sm danger" data-act="skill-del" data-id="${x.id}">Remove</button></div>`).join('')}</div>`).join('')}
      <form class="form" data-form="skill" style="margin-top:14px">${field('Program', `<select name="discipline">${['dance', 'acro', 'circus', 'tiny'].map(d => opt(d, d)).join('')}</select>`)}${field('Level', inp('level', 'Level 1', 'text', 'required'))}${field('Skill', inp('name', '', 'text', 'required'), 'full')}<div class="full"><button class="btn pri">Add skill</button></div></form></div>`;
  }
  if (tab === 'jterms' && isOwner()) body = joinTermsSettings();
  if (tab === 'scripts') body = scriptsSettings();
  if (tab === 'checks') body = checksSettings();
  if (tab === 'privacy') body = privacySettings();
  if (!tab) return head('No access', '') + `<div class="card"><p class="muted" style="margin:0">${NO_PERM}</p></div>`;
  return head('Settings', '') + `<div class="set">${tabs}<div class="set-b">${body}</div></div>`;
};

// ---------- Check-in tablet ----------
// Like AMA OS: type your name, then check in to your class, or (staff) clock in and out with your own PIN.
// The database checks every PIN and does the clocking (clock_board and clock_tablet in 0087).
const K = { view: 'idle', typed: '', board: null, at: 0 };
const ckClean = () => ({ view: 'idle', typed: '', kid: null, all: false, staff: null, pin: '', err: '', busy: false, boss: false, mgr: null, pick: '', cover: null, why: '', how: '', step: '', start: '', until: '', msg: '', sub: '' });
Object.assign(K, ckClean());
let ckTimer = 0, ckLoading = null;
const ckWait = sec => { clearTimeout(ckTimer); ckTimer = setTimeout(() => { if (route().name === 'kiosk') ckReset(); }, sec * 1000); };
function ckReset(quiet) { clearTimeout(ckTimer); Object.assign(K, ckClean()); if (!quiet && route().name === 'kiosk') draw(); }
const ckGo = o => { Object.assign(K, o); ckWait(K.view === 'done' ? 8 : K.view === 'staff' ? 120 : K.view === 'thanks' ? 15 : 60); draw(); };
/** Staff, their shifts today and who can clock others in. Asked for again when it's a minute old. */
function ckBoard(force) {
  if (!ckLoading && (force || Date.now() - K.at > 6e4)) ckLoading = DB.rpc('clock_board', {}).then(r => { if (r && r.ok) K.board = r; }, e => console.error(e)).then(() => { ckLoading = null; K.at = Date.now(); if (['people', 'staff'].includes(K.view)) ckPaint(); });
  return ckLoading;
}
const ckWords = (name, q) => { const n = String(name).toLowerCase().split(/[\s-]+/); return q.toLowerCase().trim().split(/\s+/).every(w => n.some(x => x.startsWith(w))); };
const ckMe = () => ((K.board || {}).people || []).find(p => p.id === K.staff);
const ckFirst = n => String(n || '').trim().split(' ')[0];
const ckSpan = c => c.a ? tOf(c.a) + ' to ' + tOf(c.b) : '';
const ckNow = () => { const t = today(); return dow(t) < 6 && !closedOn(t) ? S.classes.filter(c => c.active && c.day === dow(t)) : []; };
const ckHere = (sid, cid) => S.attendance.some(a => a.student_id === sid && a.class_id === cid && a.date === today() && a.status !== 'absent');
/** The classes a child is in today that haven't finished, or (all) any for their age. */
const ckClasses = s => ckNow().filter(c => c.end_time.slice(0, 5) >= nowHM() && (roster(c.id, today()).some(r => r.s.id === s.id) || (K.all && eligible(s, c))));
const ckName = s => `${esc(s.first)} ${esc((s.last || '')[0] || '')}.`;

function kiosk() {
  ckBoard(); const keys = ['idle', 'people'].includes(K.view);
  return `<div class="kio"><header><img src="img/logo.png" alt="Ascendance Academy"><span>${fmtLong(today())}</span><button class="btn" data-act="ck-staff">Staff</button></header>
    <main>${keys ? `<input id="kname" data-input="kname" inputmode="none" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="40" placeholder="Type your name" aria-label="Type your name" value="${esc(K.typed)}">` : ''}<div id="ckc">${ckBody()}</div></main>
    ${keys ? `<div class="ck-kb">${['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((r, i) => `<div>${[...r].map(k => `<button data-act="ck-key" data-k="${k}">${k.toUpperCase()}</button>`).join('')}${i === 2 ? '<button class="w" data-act="ck-key" data-k="del" aria-label="Delete">⌫</button>' : ''}</div>`).join('')}<div><button class="sp" data-act="ck-key" data-k=" ">Space</button><button class="w" data-act="ck-key" data-k="clear">Clear</button></div></div>` : ''}</div>`;
}
/** Only the part under the name box, so typing never loses its place. */
function ckPaint() { const el = $('#ckc'); if (el) el.innerHTML = ckBody(); }
function ckTyped() { const v = K.typed.replace(/\s/g, '').length > 1 ? 'people' : 'idle'; K.view = v; if (v === 'people') ckBoard(); ckPaint(); ckWait(45); }
function ckBody() {
  if (K.view === 'idle') return `<p class="ck-none">${closedOn(today()) ? 'The studio is closed today.' : 'Students check in to class. Staff clock in and out.'}</p>`;
  if (K.view === 'people') {
    const staff = ckFirst(K.typed).length > 2 ? ((K.board || {}).people || []).filter(p => ckWords(p.name, K.typed)).slice(0, 4) : [], ks = S.students.filter(s => s.status !== 'past' && ckWords(sname(s), K.typed)).sort((a, b) => sname(a).localeCompare(sname(b))).slice(0, 12);
    return staff.map(p => `<button class="ck-row" data-act="ck-clock" data-id="${p.id}"><span class="av">${icon('clock')}</span><span class="grow"><b>${esc(p.name)} <em>Staff</em></b><small>${esc(p.can === 'out' ? 'Clocked in' + (p.since ? ' since ' + tOf(p.since) : '') + (p.asked ? ', waiting for a manager' : '') : p.rostered ? 'Your shift: ' + ckSpan(p) : 'No shift now')}</small></span><span class="btn ${p.can === 'out' ? '' : 'pri'}">Clock ${p.can}</span></button>`).join('') +
      ks.map(s => `<button class="ck-row" data-act="ck-pick" data-id="${s.id}">${avS(s)}<span class="grow"><b>${ckName(s)}</b><small>${esc(yearLabel(s.school_year))}</small></span></button>`).join('') || `<p class="ck-none">${ckLoading && !K.board ? 'Looking…' : 'We couldn\'t find that name. Check the spelling, or ask a teacher.'}</p>`;
  }
  if (K.view === 'kid' || K.view === 'thanks') {
    const s = S._students[K.kid], L = ckClasses(s), left = L.some(x => !ckHere(s.id, x.id));
    return `${K.view === 'thanks' ? `<div class="ck-big"><h1>Thank you, ${esc(s.first)}</h1><p>${esc(K.msg)}</p></div>${left ? '<h2>Staying for another class?</h2>' : ''}` : `<h1>Hi ${esc(s.first)}</h1>`}${K.view === 'thanks' && !left ? '' : L.map(x => `<div class="ck-row"><span class="grow"><b>${esc(x.name)}</b><small>${fmtT(x.start_time)} to ${fmtT(x.end_time)}</small></span>${ckHere(s.id, x.id) ? chip('Checked in', 'ok') : `<button class="btn pri" data-act="ck-in" data-c="${x.id}">Check in</button>`}</div>`).join('') || `<p class="ck-none">You're not booked in to a class that's still to come today.</p>`}
      <div class="row ck-foot">${K.view === 'kid' && !K.all ? '<button class="btn" data-act="ck-more">I\'m here for a different class</button>' : ''}<button class="btn" data-act="ck-home">${K.view === 'thanks' ? 'I\'m done' : 'Not me'}</button></div>`;
  }
  if (K.view === 'done' || K.view === 'stop') return `<div class="ck-big ${K.view}"><h1>${esc(K.msg)}</h1><p>${esc(K.sub)}</p><button class="btn" data-act="ck-home">OK</button></div>`;
  if (K.view === 'gate') return `<div class="ck-pad"><h1>Staff</h1><p>Enter the tablet's staff PIN.</p>${ckPad()}</div>`;
  if (K.view === 'staff') {
    const P = (K.board || {}).people || [], now = P.filter(p => p.can === 'out' || p.rostered), row = p => `<div class="ck-row"><span class="grow"><b>${esc(p.name)}</b><small>${p.can === 'out' ? 'Clocked in' + (p.since ? ' since ' + tOf(p.since) : '') : p.rostered ? ckSpan(p) : 'No shift now'}</small></span><button class="btn ${p.can === 'out' ? '' : 'pri'}" data-act="ck-clock" data-id="${p.id}" data-boss="1">${p.can === 'out' ? 'Clock out' : 'Clock in'}</button></div>`;
    return `<div class="row between"><h1>Staff</h1><div class="row"><button class="btn" data-act="ck-home">Back to check-in</button><button class="btn" data-act="kiosk-exit">Leave the tablet screen</button></div></div>${K.board ? `<h2>Clock staff in or out</h2><p class="muted">A manager enters their own PIN. Every change is kept with their name.</p>${now.map(row).join('') || '<p class="ck-none">Nobody is on the roster now.</p>'}<details><summary>Someone else</summary>${P.filter(p => !now.includes(p)).map(row).join('')}</details>` : '<p class="ck-none">Loading…</p>'}`;
  }
  return ckClock();
}
const ckPad = () => `<div class="ck-dots" aria-label="${K.pin.length} digits entered">${Array.from({ length: Math.max(4, K.pin.length) }, (_, i) => `<i class="${i < K.pin.length ? 'f' : ''}"></i>`).join('')}</div><p class="err-t" role="alert">${esc(K.err)}</p><div class="ck-nums">${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(k => `<button data-act="ck-pad" data-k="${k}" ${K.busy ? 'disabled' : ''} class="${k === 'ok' ? 'pri' : ''}" ${k === 'del' ? 'aria-label="Delete"' : ''}>${k === 'del' ? '⌫' : k === 'ok' ? 'OK' : k}</button>`).join('')}</div><button class="btn" data-act="ck-home">Cancel</button>`;
/** The clock steps, in AMA OS's order: which shift or what happened, then who is doing it, then the PIN, then (a manager) the times. */
function ckClock() {
  const p = ckMe(); if (!p) return '<p class="ck-none">Loading…</p>';
  const me = esc(ckFirst(p.name)), here = ckOn(p), cover = ((K.board || {}).cover || []).filter(x => x.staff !== p.id), pick = (k, v, b, small) => `<button class="ck-row" data-act="ck-set" data-k="${k}" data-v="${esc(v)}"><span class="grow"><b>${b}</b><small>${small}</small></span></button>`, box = (h, sub, body) => `<div class="ck-pad"><h1>${h}</h1><p>${sub}</p>${body}</div>`, cancel = '<button class="btn" data-act="ck-home">Cancel</button>';
  if (p.can === 'in' && K.pick === 'cover' && !K.cover) return box(`Who are you covering, ${me}?`, cover.length ? 'People on today who haven\'t clocked in.' : 'Everyone on today has already clocked in.', cover.map(x => pick('cover', x.shift, esc(x.name), esc(ckSpan(x) + (x.note ? ', ' + x.note : '')))).join('') + cancel);
  if (p.can === 'in' && !here && !K.pick) return box(`Clock in, ${me}?`, p.rostered ? `Your shift isn't until ${tOf(p.a)}. What are you here for now?` : 'You don\'t have a shift on the roster now. What are you here for?', pick('pick', 'cover', 'I\'m covering someone', 'Pick who. Their shift becomes yours.') + pick('pick', 'extra', 'This is an extra shift', 'A manager needs to approve it.') + cancel);
  if (K.pick === 'extra' && !K.how && !K.boss && p.pin) return box('A manager needs to approve it', 'Is a manager here with you?', pick('how', 'pin', 'Yes, they\'ll enter their PIN', 'You\'re clocked in straight away.') + pick('how', 'send', 'No, send it to a manager', 'They get an alert and approve it in the hub.') + cancel);
  if (p.can === 'out' && p.over && !K.why) return box(`Clock out, ${me}?`, `Your shift finished at ${tOf(p.b)}, ${shDur(p.over * 6e4)} ago. What happened?`, pick('why', 'forgot', 'I forgot to clock out', `You finished at ${tOf(p.b)}. Your own PIN.`) + pick('why', 'extended', 'My hours were extended', 'You finish now. A manager enters their PIN.') + cancel);
  const send = ckAsk(p), boss = ckBoss(p), mgrs = (K.board || {}).managers || [], x = K.cover && cover.find(y => y.shift === K.cover);
  if (K.step === 'time') {
    const q = 9e5, now = Date.now(), o = (v, l) => `<option value="${v}">${l}</option>`, back = Array.from({ length: 24 }, (_, i) => Math.floor(now / q) * q - i * q).filter(v => v < now - 6e4 && iso(new Date(v)) === today()), on = Array.from({ length: 48 }, (_, i) => Math.ceil((now + q) / q) * q + i * q).filter(v => iso(new Date(v)) === today());
    const until = `<label class="f">Finishes<select id="ckUntil">${o('', 'Not sure yet')}${on.map(v => o(new Date(v).toISOString(), tOf(v))).join('')}</select></label>`;
    if (send) return box(`When do you finish, ${me}?`, 'Your time starts now. A manager gets an alert and approves it in the hub.', `${until}<p class="err-t" role="alert">${esc(K.err)}</p><button class="btn pri" data-act="ck-send" ${K.busy ? 'disabled' : ''}>Send to a manager</button>${cancel}`);
    return box(`Clock in ${esc(p.name)}`, `When did ${me} start${here ? '' : ', and when do they finish'}?`, `<label class="f">Started<select id="ckStart">${o('', 'Now')}${p.late ? o(p.a, 'When the shift started, ' + tOf(p.a)) : ''}${back.map(v => o(new Date(v).toISOString(), tOf(v))).join('')}</select></label>${here ? '' : until}<p class="err-t" role="alert">${esc(K.err)}</p><button class="btn pri" data-act="ck-send" ${K.busy ? 'disabled' : ''}>Clock in</button>${cancel}`);
  }
  const what = x ? `Covering ${esc(x.name)}, ${ckSpan(x)}.` : p.can === 'out' ? (K.why === 'forgot' ? `You finished at ${tOf(p.b)}.` : K.why === 'extended' ? 'The shift is extended to now.' : p.since ? `Clocked in at ${tOf(p.since)}.` : '') : here ? `Shift: ${ckSpan(p)}.` : 'Extra shift.';
  if (boss) return box(`Clock ${p.can} ${esc(p.name)}?`, `${what} ${p.pin ? '' : me + ' doesn\'t have a PIN. '}${mgrs.length ? K.mgr ? 'Manager, enter your own PIN, then OK.' : 'Manager, pick your name.' : 'No manager has a PIN yet. An owner can set one in Settings, Staff access.'}`, `<div class="row ck-chips">${mgrs.map(m => `<button class="btn ${m.id === K.mgr ? 'pri' : ''}" data-act="ck-set" data-k="mgr" data-v="${m.id}" aria-pressed="${m.id === K.mgr}">${esc(m.name)}</button>`).join('')}</div>${K.mgr ? ckPad() : cancel}`);
  return box(`Clock ${p.can}, ${me}?`, `${what} Enter your own PIN, then OK.`, ckPad() + (p.can === 'in' && here && !x && cover.length ? '<button class="btn" data-act="ck-set" data-k="pick" data-v="cover">I\'m covering someone instead</button>' : '') + (mgrs.length && !send ? '<button class="btn" data-act="ck-set" data-k="boss" data-v="1">I\'m a manager, clocking them ' + p.can + '</button>' : ''));
}
/** A shift to clock in to now, not one that's hours away. */
const ckOn = p => p.rostered && !p.early;
const ckAsk = p => p.can === 'in' && K.pick === 'extra' && K.how === 'send' && !K.boss && p.pin;
const ckBoss = p => !ckAsk(p) && (K.boss || !p.pin || K.pick === 'extra' || K.why === 'extended');
async function ckSend() {
  const p = ckMe(); if (!p || K.busy) return;
  const boss = ckBoss(p), ask = ckAsk(p), check = (boss || ask) && p.can === 'in' && !K.cover && K.step !== 'time', val = id => ($(id) || {}).value || null;
  if (boss && !K.mgr) return ckGo({ err: 'Pick your name first.' });
  const body = { staff: p.id, op: p.can, pin: K.pin, why: K.why || null, cover: K.cover, mgr: boss ? K.mgr : null, ask, check, start: val('#ckStart'), until: val('#ckUntil') };
  ckGo({ busy: true, err: check ? 'Checking…' : ask ? 'Sending…' : p.can === 'in' ? 'Clocking in…' : 'Clocking out…' });
  let r; try { r = await DB.rpc('clock_tablet', { p: body }); } catch (e) { console.error(e); r = { net: true }; }
  if (K.staff !== p.id) return; // they walked away and the screen went back to the start
  if (r.net) return ckGo({ busy: false, err: 'That didn\'t go through. Check the internet and try again.' });
  if (r.pin) return ckGo({ busy: false, err: r.pin, pin: '', step: '' });
  if (r.ok && check) return ckGo({ busy: false, err: '', step: 'time' });
  if (!r.ok && K.step === 'time') return ckGo({ busy: false, err: r.error });
  ckBoard(true); ckGo({ ...ckClean(), view: r.ok ? 'done' : 'stop', msg: r.ok ? (r.asked ? 'Sent to a manager' : p.can === 'in' ? 'Clocked in' : 'Clocked out') : p.can === 'in' ? 'Not clocked in' : 'Not clocked out', sub: r.msg || r.error || '' });
}
const ckGate = () => { const pin = String(S.studio.kiosk_pin || '').trim(); if (K.pin === pin) { ckBoard(true); ckGo({ ...ckClean(), view: 'staff' }); } else ckGo({ pin: '', err: 'That PIN isn\'t right.' }); };
const ckDigit = k => { if (K.busy) return; if (k === 'ok') { if (K.pin.length > 3) K.view === 'gate' ? ckGate() : ckSend(); return; } ckGo({ err: '', pin: k === 'del' ? K.pin.slice(0, -1) : (K.pin + k).slice(0, 8) }); };
document.addEventListener('keydown', e => { if (route().name !== 'kiosk' || !$('.ck-nums')) return; const k = /^\d$/.test(e.key) ? e.key : { Backspace: 'del', Enter: 'ok' }[e.key]; if (k && !(k === 'ok' && e.target.closest('button'))) { e.preventDefault(); ckDigit(k); } });
function addMin(hm, n) { const [h, m] = hm.split(':').map(Number); const x = Math.min(23 * 60 + 59, h * 60 + m + n); return p2(Math.floor(x / 60)) + ':' + p2(x % 60); }

// ---------- writes ----------
async function markAttendance(sid, cid, d, v, kind) {
  const s = S._students[sid]; const ex = S.attendance.find(a => a.student_id === sid && a.class_id === cid && a.date === d);
  const status = v === 'absent' ? 'absent' : kind === 'pass' || s.status === 'trial' ? 'trial' : kind === 'makeup' ? 'makeup' : 'present';
  const owedHere = S.makeups.find(m => m.student_id === sid && m.missed_class_id === cid && m.missed_date === d);
  if (ex && ex.status === status) { // tap again = undo
    await DB.del('attendance', ex.id);
    if (status === 'absent' && owedHere && owedHere.status === 'owed') await DB.del('makeups', owedHere.id);
    if (status === 'makeup') { const used = S.makeups.find(m => m.student_id === sid && m.booked_class_id === cid && m.booked_date === d); if (used) await DB.update('makeups', used.id, used.booked_date >= today() ? { status: 'booked' } : { status: 'owed', booked_class_id: null, booked_date: null }); }
    return;
  }
  if (ex) await DB.update('attendance', ex.id, Object.assign({ status, at: new Date().toISOString(), by: S.me.id }, ex.source === 'parent' ? { source: 'hub' } : {}));
  else await DB.insert('attendance', { student_id: sid, class_id: cid, date: d, status, by: S.me.id });
  if (status === 'absent' && kind === 'regular' && !owedHere) await DB.insert('makeups', { student_id: sid, missed_class_id: cid, missed_date: d, expires_on: makeupEnd(d), status: 'owed' });
  if (status !== 'absent' && owedHere && owedHere.status === 'owed') await DB.del('makeups', owedHere.id);
  if (status === 'makeup') { const m = S.makeups.find(m => m.student_id === sid && m.status === 'booked' && m.booked_class_id === cid && m.booked_date === d) || S.makeups.filter(m => m.student_id === sid && m.status === 'owed').sort((a, b) => a.missed_date.localeCompare(b.missed_date))[0]; if (m) await DB.update('makeups', m.id, { status: 'used', booked_class_id: cid, booked_date: d }); }
}
async function createRecord(kind, f, rec, lines, terms, autoKey, extraVars) {
  const tbl = { hold: 'holds', cancel: 'cancellations', change: 'changes' }[kind];
  const r = await DB.insert(tbl, Object.assign({ family_id: f.id, taken_by: S.me.id, status: 'sent' }, rec));
  const ss = (r.student_ids || [r.student_id]).map(id => S._students[id]);
  const title = { hold: 'Membership hold', cancel: 'Membership cancellation', change: 'Membership change' }[kind] + ' (' + r.ref + ')';
  const sr = await DB.insert('sign_requests', { kind, record_id: r.id, family_id: f.id, title, lines, terms });
  const v = vars(f, ss, Object.assign({ ref: r.ref, link: signUrl(sr.token) }, extraVars));
  await queue(autoKey, f, v, autoKey + ':' + r.id);
  if (kind === 'cancel') await queue('cancel_staff', f, v, 'cancel_staff:' + r.id);
  audit(kind + '_taken', { ref: r.ref, family: f.id });
  return { r, sr };
}
function signedModal(sr) {
  const url = signUrl(sr.token);
  modal('Sent for signing', `<p>The parent signs at this link. ${S._auto[{ hold: 'hold_sign', cancel: 'cancel_sign', change: 'change_sign' }[sr.kind]] ? 'The message with the link is in Messages.' : ''}</p><input readonly value="${esc(url)}" onclick="this.select()" aria-label="Sign link"><div class="row" style="margin-top:12px"><button class="btn pri" data-act="copy-link" data-token="${sr.token}">Copy link</button><a class="btn" target="_blank" rel="noopener" href="${esc(url)}">Preview signing page</a></div>`);
}
function studentChecks(f, filter = s => ['active', 'cancelling', 'hold'].includes(s.status)) {
  const ks = kids(f.id).filter(filter);
  return ks.length ? ks.map((s, i) => `<label class="check"><input type="checkbox" name="sid" value="${s.id}" ${i === 0 ? 'checked' : ''}> ${esc(sname(s))}</label>`).join('') : '<p class="muted">No students with an active membership.</p>';
}
const FORMS = {};
const ACT = {
  close: () => closeModal('x'),
  'kept-open': () => keptOpen(),
  'nav-back': () => { if (TRAIL.i > 0) history.back(); else swapTo(parentOf(route())); },
  signout: async () => { hubSet(''); await DB.auth.out(); location.reload(); },
  'demo-reset': async () => { DB.reset(); await load(); await sweep(); draw(); toast('Demo reset'); },
  'tt-age': d => { UI.ttAge = d.v; draw(); }, 'tt-disc': d => { UI.ttDisc = d.v; draw(); },
  // tabs on a family: shown and hidden in place, so a half-written note stays
  'fam-sec': (d, b) => { (UI.famSec = UI.famSec || {})[d.id] = d.v; $('.fam').dataset.sec = d.v; famOn(b); },
  'fam-kid': (d, b) => { (UI.famKid = UI.famKid || {})[d.f] = d.id; document.querySelectorAll('.kid').forEach(e => { e.hidden = e.dataset.kid !== d.id; }); famOn(b); },
  'fam-tab': d => { UI.famTab = d.v; UI.famQ = ''; draw(); }, 'pass-tab': d => { UI.passTab = d.v; draw(); },
  'mem-tab': d => { UI.memTab = d.v; draw(); }, 'mem-hist': d => { UI.memHist = d.v; draw(); },
  'msg-tab': d => { UI.msgTab = d.v; draw(); }, 'set-tab': d => { UI.setTab = d.v; UI.useT = null; draw(); }, 'prog-tab': d => { UI.progTab = d.v; if (/^#\/progress\/./.test(location.hash)) swapTo('#/progress'); draw(); }, 'prog-disc': d => { UI.progDisc = d.v; draw(); },
  'tt-week': d => { UI.ttWeek = d.v === ttNow() ? null : d.v; UI.keepScroll = true; draw(); },
  'tt-day': d => { UI.ttDay = +d.v; draw(); },
  'class-open': d => { const c = cls(d.id); goTo(`#/class/${c.id}/${d.d || nextDate(c.day)}`); },
  roll: d => guard(async () => { await markAttendance(d.s, d.id, d.d, d.v, d.k); await refresh(['attendance', 'makeups']); }),
  'roll-all': d => guard(async () => { for (const { s, kind } of roster(d.id, d.d)) if (!S.attendance.find(a => a.student_id === s.id && a.class_id === d.id && a.date === d.d)) await markAttendance(s.id, d.id, d.d, 'present', kind); await refresh(['attendance', 'makeups']); }),
  'roll-add': d => {
    UI.rollAdd = { cid: d.id, date: d.d };
    modal('Add a student to this class', `<input id="rollq" data-input="rollq" placeholder="Type a name" aria-label="Student name"><div id="rollres" class="list" style="margin-top:8px"></div>`);
  },
  'roll-pick': d => guard(async () => { const s = S._students[d.s]; await markAttendance(d.s, UI.rollAdd.cid, UI.rollAdd.date, 'present', s.status === 'trial' ? 'pass' : 'makeup'); closeModal(); await refresh(['attendance', 'makeups']); }, 'Added'),
  'copy-link': d => { navigator.clipboard.writeText(signUrl(d.token)).then(() => toast('Link copied'), () => prompt('Copy this link', signUrl(d.token))); },
  'task-new': d => modal('Add a to-do', `<form class="form" data-form="task" data-f="${d.f || ''}">${field('What needs doing', inp('title', '', 'text', 'required'), 'full')}${field('Due', inp('due', today(), 'date'))}${field('For', `<select name="assigned_to">${opt('', 'Anyone')}${S.staff.filter(s => s.active).map(s => opt(s.id, s.name)).join('')}</select>`)}<div class="full"><button class="btn pri">Add</button></div></form>`),
  'task-done': (d, el) => guard(async () => { await DB.update('tasks', d.id, { done: el.checked, done_at: el.checked ? new Date().toISOString() : null }); await refresh(['tasks']); }),
  'family-new': () => familyForm(),
  'family-edit': d => familyForm(fam(d.id)), 'priv-new': d => prNew(d.f),
  'student-new': d => studentForm({ family_id: d.id, last: fam(d.id).parent_last }),
  'student-edit': d => studentForm(S._students[d.id]),
  'pass-new': d => bkOpen(d.f),
  'bk-again': () => { bkReset(); draw(); window.scrollTo(0, 0); },
  'bk-fam': d => { BK.ask = ''; BK.fid = d.f; BK.q = ''; if (BK.web) { BK.kids = BK.kids.map(k => bkKeep(k, bkKid())); return bkDraw(); } BK.kids = d.f ? [bkKid(kids(d.f).filter(s => s.status !== 'active').length === 1 ? kids(d.f).find(s => s.status !== 'active') : null)] : [bkKid()]; bkDraw(); },
  'bk-kid': d => { BK.kids[d.i] = bkKeep(BK.kids[d.i], bkKid(d.s && S._students[d.s])); bkDraw(); },
  'bk-prog': d => { const k = BK.kids[d.i]; k.prog = d.v; if (k.cls && cls(k.cls).program_id !== d.v) k.cls = k.date = ''; bkDraw(); },
  'bk-day': d => { BK.kids[d.i].day = d.v; bkDraw(); },
  'bk-time': d => { Object.assign(BK.kids[d.i], { cls: d.c, date: d.d, day: d.d }); bkDraw(); },
  'bk-same': d => { const a = BK.kids[0]; Object.assign(BK.kids[d.i], { prog: a.prog, cls: a.cls, date: a.date, day: a.date }); bkDraw(); },
  'bk-move': d => { const t = S.trials.find(x => x.id === d.id); bkReset(); BK.move = t.id; BK.kind = oneClass(t) ? 'one' : 'pass'; BK.kids = [bkKid(S._students[t.student_id])]; goTo('#/trial'); },
  'pass-no': d => modal('Not joining', `<form class="form" data-form="pass-no" data-id="${d.id}">${field('Why not? (helps us improve)', `<select name="why">${['Cancelled before the class', 'Timing does not suit', 'Cost', 'Child not keen', 'Chose another activity', 'No reply after 3 tries', 'Other'].map(x => opt(x, x)).join('')}</select>`, 'full')}${field('Note', inp('note'), 'full')}<div class="full"><button class="btn pri">Save</button></div></form>`),
  join: d => joinForm(d.s, d.t),
  'enrol-add': d => { const s = S._students[d.s]; modal('Add a regular class for ' + s.first, `<form class="form" data-form="enrol" data-s="${s.id}">${field('Class', `<select name="class_id" required>${classOptions('', c => eligible(s, c))}</select>`, 'full')}${field('From', inp('start_date', today(), 'date'))}<div class="full"><button class="btn pri">Add</button></div></form>`); },
  'enrol-end': d => guard(async () => { await DB.update('enrolments', d.id, { end_date: addDays(today(), -1) }); await refresh(['enrolments']); }, 'Removed from class'),
  'pick-family': d => { UI.pickThen = d.then; modal('Which family?', `${d.then === 'rm-new' ? '<button type="button" class="hf-r" data-act="rm-blank" style="margin:0 0 12px"><b>Start a blank recommendation</b><div class="muted small">For a family who isn\'t in the hub yet</div></button>' : ''}<input id="pickq" data-input="pickq" placeholder="Search parent or child" aria-label="Search families"><div id="pickres" class="list" style="margin-top:8px"></div>`); },
  'pick-go': d => { closeModal(); ACT[UI.pickThen]({ f: d.f }); },
  'hold-new': d => { const f = fam(d.f); modal('Hold: ' + fname(f), `<form class="form" data-form="hold" data-f="${f.id}"><div class="full">${studentChecks(f)}</div>
      ${field('Reason', `<select name="reason">${opt('travel', 'Going away')}${opt('medical', 'Injury or illness')}${opt('other', 'Other')}</select>`)}${field('Hold starts', inp('start_date', today(), 'date', 'required'))}${field('Back, and billing restarts', inp('end_date', addDays(today(), 28), 'date', 'required'))}
      <label class="check full"><input type="checkbox" name="cert_needed"> Medical certificate to follow</label>${field('Note', inp('reason_note'), 'full')}<div class="full"><button class="btn pri">Send for signing</button></div></form>`); },
  'cancel-new': d => { const f = fam(d.f), t = today(); modal('Cancellation: ' + fname(f), `<p class="muted small">Before you finish: could a hold, fewer classes a week, or a different class time solve it?</p><form class="form" data-form="cancel" data-f="${f.id}"><div class="full">${studentChecks(f)}</div>
      ${field('Reason', `<select name="reason">${['Timing', 'Cost / money', 'Moved / too far', 'Injury or illness', 'Lost interest', 'Going away', 'Other'].map(x => opt(x, x)).join('')}</select>`)}${field('Notice given on', inp('notice_start', t, 'date', 'required data-notice'))}${field('Payments continue until', inp('last_payment', addDays(addMonths(t, 1), -1), 'date', 'required'))}${field('Last class', inp('last_class', addDays(addMonths(t, 1), -1), 'date', 'required'))}
      ${field('What they said', inp('reason_note'), 'full')}<div class="full"><button class="btn pri">Send for signing</button></div></form>`); },
  'change-new': d => { const f = fam(d.f); const ks = kids(f.id).filter(s => ['active', 'cancelling', 'hold'].includes(s.status)); modal('Plan change: ' + fname(f), ks.length ? `<form class="form" data-form="change" data-f="${f.id}">${field('Student', `<select name="student_id">${ks.map(s => opt(s.id, sname(s) + ' (now ' + ((S._plans[(membership(s.id) || {}).plan_id] || {}).name || 'no plan') + ')')).join('')}</select>`, 'full')}${field('New plan', `<select name="to_plan">${S.plans.filter(p => p.active).map(p => opt(p.id, `${p.name} · ${money(p.weekly_price)}/wk`)).join('')}</select>`)}${field('From', inp('effective', nextDate(0, addDays(today(), 1)), 'date', 'required'))}<div class="full"><button class="btn pri">Send for signing</button></div></form>` : '<p>No students with a membership.</p>'); },
  'paper-signed': d => guard(async () => {
    const tbl = { hold: 'holds', cancel: 'cancellations', change: 'changes' }[d.k];
    await DB.update(tbl, d.id, { status: 'signed' });
    const sr = S.sign_requests.find(x => x.record_id === d.id && x.status === 'open'); if (sr) await DB.update('sign_requests', sr.id, { status: 'signed', signed_name: 'Paper form (' + S.me.name + ')', signed_at: new Date().toISOString() });
    audit('paper_signed', { kind: d.k, id: d.id }); await load(); await sweep(); draw();
  }, 'Marked as signed'),
  withdraw: d => { if (!confirm('Withdraw this? The sign link stops working.')) return; guard(async () => {
    const tbl = { hold: 'holds', cancel: 'cancellations', change: 'changes' }[d.k];
    const r = S[tbl].find(x => x.id === d.id);
    await DB.update(tbl, d.id, { status: 'withdrawn' });
    for (const sr of S.sign_requests.filter(x => x.record_id === d.id && x.status === 'open')) await DB.update('sign_requests', sr.id, { status: 'void' });
    if (d.k === 'cancel') for (const id of r.student_ids) if ((S._students[id] || {}).status === 'cancelling') { const back = holdOn(id, today()) ? 'hold' : 'active'; await DB.update('students', id, { status: back }); const m = membership(id); if (m) await DB.update('memberships', m.id, { status: back }); }
    audit('withdrawn', { kind: d.k, ref: r.ref }); await refresh();
  }, 'Withdrawn'); },
  'hold-endnow': d => guard(async () => { await DB.update('holds', d.id, { end_date: today() }); await load(); await sweep(); draw(); }, 'Welcome back'),
  'change-apply': d => guard(async () => {
    const c = S.changes.find(x => x.id === d.id), m = membership(c.student_id);
    if (m) await DB.update('memberships', m.id, { plan_id: c.to_plan }); else await DB.insert('memberships', { student_id: c.student_id, plan_id: c.to_plan, start_date: c.effective });
    await DB.update('changes', c.id, { status: 'done' }); audit('change_applied', { ref: c.ref }); await refresh();
  }, 'Plan changed'),
  skill: d => guard(async () => {
    // shows straight away and saves behind; put back if the save fails
    const key = d.s + ':' + d.k, same = x => x.student_id === d.s && x.skill_id === d.k, ex = S.student_skills.find(same), row = { student_id: d.s, skill_id: d.k, by: S.me.id, achieved_on: today() };
    if (SKILL_BUSY.has(key)) return; SKILL_BUSY.add(key);
    const show = on => { S.student_skills = S.student_skills.filter(x => !same(x)).concat(on ? [ex || row] : []); UI.keepScroll = true; draw(); };
    show(!ex);
    try { if (ex) await DB.del('student_skills', { student_id: d.s, skill_id: d.k }); else await DB.insert('student_skills', row); } catch (e) { show(!!ex); throw e; } finally { SKILL_BUSY.delete(key); }
    if (!ex) await levelDone(d.s, d.k);
  }),
  'skill-del': d => { if (confirm('Remove this skill? Stars already given for it are removed too.')) guard(async () => { await DB.del('skills', d.id); closeModal(); await refresh(['skills', 'student_skills']); }); },
  'class-new': () => classForm({ day: 0, start_time: '16:00', end_time: '16:40', capacity: 14, active: true }),
  'class-edit': d => classForm(cls(d.id)),
  'msg-copy': d => { const o = S.outbox.find(x => x.id === d.id); navigator.clipboard.writeText((o.subject ? o.subject + "\n\n" : "") + withOptOut(o)).then(() => toast('Copied')); },
  'msg-set': d => guard(async () => { await DB.update('outbox', d.id, d.v === 'sent' ? { status: 'sent', sent_at: new Date().toISOString(), sent_by: S.me.id } : { status: d.v }); await refresh(['outbox']); }),
  'auto-mode': d => guard(async () => {
    const a = S._auto[d.k];
    if (d.v === 'send' && !a.approved_at) { toast('Approve the wording first (Edit wording)'); return; }
    await DB.update('automations', { key: d.k }, { mode: d.v }); audit('automation_mode', { key: d.k, mode: d.v }); await refresh(['automations']);
  }),
  'auto-edit': d => autoForm(S._auto[d.k]),
  'efc-f': d => { UI.efcF = d.v; draw(); },
  'ghl-f': d => { UI.ghlF = d.v; draw(); },
  'ghl-send-on': d => guard(async () => { if (d.v && !confirm('Turn on sending? Approved flows will start texting and emailing families from GHL.')) return; await DB.upsert('settings', { key: 'ghl', value: Object.assign({}, S.ghl, { send_on: !!d.v }) }, 'key'); await refresh(['settings']); toast(d.v ? 'Sending through GHL is on' : 'Sending through GHL is off'); }),
  'msg-ghl': (d, b) => guard(async () => { b.disabled = true; const r = await DB.fn('ghl', { act: 'send-one', id: d.id }); await refresh(['outbox']); toast(r.ok ? 'Sent through GHL' : 'Not sent: ' + r.error); }),
  'email-family': d => { const f = S._families[d.id]; modal('Email ' + fname(f), `<form class="form" data-form="email-family" data-id="${d.id}"><p class="muted small full">To ${esc(f.email)}, from GHL.</p>${field('Subject', inp('subject', '', 'text', 'required maxlength="150"'), 'full')}${field('Message', `<textarea name="text" rows="8" required></textarea>`, 'full')}<div class="full"><button class="btn pri">Send email</button></div></form>`, { wide: true }); },
  'text-family': d => { const f = S._families[d.id]; modal('Text ' + esc(fname(f)), `<form class="form" data-form="text-family" data-id="${d.id}"><p class="muted small full">To ${esc(f.mobile)}, from the studio's GHL number. No emoji.</p>${field('Message', `<textarea name="text" rows="5" maxlength="640" required>${esc(d.text || '')}</textarea>`, 'full')}<div class="full"><button class="btn pri">Send text</button></div></form>`); },
  'ghl-pass': d => { const c = (S.ghl_contacts || []).find(x => x.id === d.id) || {}, n = String(c.name || '').trim().split(/\s+/); passForm({ parent_first: n[0] || '', parent_last: n.slice(1).join(' '), mobile: c.phone || '', email: c.email || '' }); },
  'ghl-check': () => guard(async () => { const m = $('#ghlMsg'); m.textContent = 'Checking…'; const r = await DB.fn('ghl', { act: 'check' }); m.textContent = r.ok ? `Connected to GHL: ${r.contacts} contacts in this location.` : r.error; }),
  'ghl-pull': (d, b) => guard(async () => {
    const m = $('#ghlMsg'); b.disabled = true; let r = { more: true }, got = 0, args = { act: 'pull' };
    while (r.more) { m.textContent = `Pulling contacts from GHL… ${got ? got + ' so far' : ''}`; r = await DB.fn('ghl', args); if (!r.ok) { m.textContent = r.error; b.disabled = false; return; } got += r.got || 0; args = { act: 'pull', page: r.page, started: r.started }; }
    await refresh(['ghl_contacts', 'settings']); toast(`${r.contacts} contacts pulled from GHL`);
  }),
  'efc-check': () => guard(async () => { const m = $('#efcMsg'); m.textContent = 'Checking…'; const r = await DB.fn('efc', { act: 'check' }); m.textContent = r.ok ? `Connected to EFC: ${r.location}${r.locations > 1 ? ` (the key can see ${r.locations} locations; the first is used)` : ''}.` : r.error; }),
  'efc-pull': (d, b) => guard(async () => {
    const m = $('#efcMsg'); b.disabled = true; let r = { more: true }, got = 0, args = { act: 'pull' };
    while (r.more) { m.textContent = `Pulling members from EFC… ${got ? got + ' so far' : ''}`; r = await DB.fn('efc', args); if (!r.ok) { m.textContent = r.error; b.disabled = false; return; } got += r.got || 0; args = { act: 'pull', cursor: r.cursor, started: r.started }; }
    await refresh(['efc_members', 'settings']); toast(`${r.members} enrolled members pulled from EFC`);
  }),
  'auto-approve': d => guard(async () => { await DB.update('automations', { key: d.k }, { approved_by: S.me.id, approved_at: new Date().toISOString() }); audit('automation_approved', { key: d.k }); closeModal(); await refresh(['automations']); }, 'Approved')
};

// ---------- form builders ----------
const yearSelect = (v, name = 'school_year') => `<select name="${name}">${opt('', 'Not set')}${YEARS.map(y => opt(y, yearLabel(y) + (y === 'Pre' ? ' (Tiny Stars)' : ''), v)).join('')}</select>`;
// ---------- privacy: requests to delete data, and who has opted out ----------
const openPriv = () => (S.privacy_requests || []).filter(r => r.status === 'open');
const PR_STEPS = [
  ['identity', 'Check it\'s really them', () => 'Call or text the number we already had, not one they gave in the request.'],
  ['billing', 'Their membership and payments are finished', () => 'Finish any membership, hold or cancellation first, and stop billing in EFC.'],
  ['hub', 'Delete from the hub', r => r.family_id || r.erased_at ? 'Removes their details, messages, photos and kids\' records here. Signed agreements, payments and incident reports stay, with names only.' : 'No matching family here. This removes their messages, enquiries and contact card.'],
  ['efc', 'Delete in EFC', () => 'Archive or delete each child\'s member record. Ask EFC support if you can\'t.'],
  ['ghl', 'Delete in GHL', () => 'Contacts, open the contact, Delete. This removes its messages too.'],
  ['stripe', 'Delete in Stripe', () => 'Customers, search their email, Delete customer. Stripe keeps the payment itself.'],
  ['gmail', 'Delete emails in Gmail', () => 'Search their address, delete the emails, then empty the bin. Keep any that prove an agreement or payment.'],
  ['told', 'Tell the family it\'s done', r => 'Say what was deleted' + (keptText(r) ? ', and that we keep ' + keptText(r) + ' because the law asks us to' : '') + '.']];
const keptText = r => { const k = r.kept || {}, n = (c, one, many) => c ? c + ' ' + (c === 1 ? one : many) : ''; return listNames([n(k.agreements, 'agreement or membership record', 'agreement and membership records'), n(k.payments, 'payment record', 'payment records'), n(k.incidents, 'incident report', 'incident reports')].filter(Boolean)); };
function privacySettings() {
  const all = (S.privacy_requests || []).slice().sort((a, b) => b.created_at.localeCompare(a.created_at)), done = all.filter(r => r.status !== 'open'), SRC = { app: 'Parent app', web: 'Privacy page', staff: 'Added by staff' };
  const opts = [...(S.text_suppress || []).map(x => ({ k: 'text', id: x.mobile9, show: '0' + x.mobile9, x })), ...(S.mail_suppress || []).map(x => ({ k: 'mail', id: x.email, show: x.email, x }))].sort((a, b) => b.x.at.localeCompare(a.x.at));
  return `${may('settings.privacy:read') ? `<div class="card"><div class="row between"><h2 style="margin:0">Requests to delete data</h2><a class="btn sm" href="privacy/${DB.demo ? '?demo=1' : ''}" target="_blank" rel="noopener">Privacy page</a></div>
      <p class="muted small">Aim to finish within 30 days. To start one yourself, open the family, tap Edit details, then Delete this family's data.</p>
      ${openPriv().length ? `<div class="list">${openPriv().sort((a, b) => a.created_at.localeCompare(b.created_at)).map(r => { const n = PR_STEPS.filter(([k]) => r.steps[k]).length, left = 30 - Math.floor((Date.now() - new Date(r.created_at)) / 864e5);
        return `<div class="item"><div class="grow"><div class="t">${esc(r.name)} ${left < 0 ? chip('Overdue', 'err') : chip(left + ' days left', left < 8 ? 'warn' : '')}</div><div class="s">${esc(r.ref)} · ${SRC[r.source]} · asked ${fmtTS(r.created_at)} · ${n} of ${PR_STEPS.length} steps done</div></div><button class="btn sm pri" data-act="pr-open" data-id="${r.id}">Open</button></div>`; }).join('')}</div>` : '<p class="empty">No open requests.</p>'}
      ${done.length ? `<h3 style="margin:14px 0 4px">Finished</h3><div class="list">${done.slice(0, 30).map(r => `<div class="item"><div class="grow"><div class="t">${esc(r.name)} ${chip(r.status === 'done' ? 'Deleted' : 'Not needed', r.status === 'done' ? 'ok' : '')}</div><div class="s">${esc(r.ref)} · ${r.done_at ? fmtTS(r.done_at) : ''}${keptText(r) ? ' · we still keep ' + esc(keptText(r)) : ''}</div></div></div>`).join('')}</div>` : ''}</div>` : ''}
    ${may('mail.optouts:read') ? `<div class="card" style="margin-top:14px"><h2 style="margin-top:0">Who has opted out of marketing</h2><p class="muted small">Families add themselves by replying STOP, using the unsubscribe link, or in the parent app. They still get messages about their own classes and bookings.</p>
      <form class="form" data-form="opt-add">${field('Mobile or email', inp('to', '', 'text', 'required'))}${field('Why', inp('why', 'Asked us'))}<div class="full"><button class="btn">Add</button></div></form>
      ${opts.length ? `<div class="list" style="margin-top:10px">${opts.map(o => `<div class="item"><div class="grow"><div class="t">${esc(o.show)}</div><div class="s">${o.k === 'text' ? 'Texts' : 'Emails'} · ${esc(o.x.why || '')} · ${fmtTS(o.x.at)}</div></div><button class="btn sm" data-act="opt-del" data-k="${o.k}" data-v="${esc(o.id)}">Remove</button></div>`).join('')}</div>` : '<p class="empty">Nobody yet.</p>'}</div>` : ''}
    <div class="card" style="margin-top:14px"><h2 style="margin-top:0">What clears itself</h2><ul class="small" style="margin:0;padding-left:18px;line-height:1.7"><li>Medical certificates: 12 months after the hold ends.</li><li>Inbox messages in the hub: after 12 months. The originals stay in GHL.</li><li>GHL contacts we've had nothing to do with for 12 months are hidden here.</li></ul>
      <h3 style="margin:14px 0 4px">What we have to keep</h3><ul class="small" style="margin:0;padding-left:18px;line-height:1.7"><li>Signed agreements and payment records: 7 years. Nothing here deletes them by itself.</li><li>Injury and child safety records: check with your insurer or lawyer before deleting any.</li></ul></div>`;
}
function prOpen(id) {
  const r = (S.privacy_requests || []).find(x => x.id === id); if (!r) return; const f = r.family_id && S._families[r.family_id], ed = may('settings.privacy'), ready = r.steps.identity && r.steps.billing;
  modal('Delete data: ' + r.name, `<p class="small" style="margin-top:0">${esc(r.ref)} · asked ${fmtTS(r.created_at)}${r.mobile ? ' · ' + esc(r.mobile) : ''}${r.email ? ' · ' + esc(r.email) : ''}</p>${r.note ? `<p class="small">"${esc(r.note)}"</p>` : ''}
    ${r.source === 'web' && !r.erased_at ? `<label class="f">Which family is this? Anyone can fill in that form, so check.<select data-input="pr-fam" data-id="${r.id}">${opt('', 'Not in the hub', r.family_id || '')}${S.families.filter(x => !x.erased_at).sort((a, b) => fname(a).localeCompare(fname(b))).map(x => opt(x.id, fname(x) + (x.mobile ? ' · ' + x.mobile : ''), r.family_id || '')).join('')}</select></label>` : f ? `<p class="small"><a href="#/family/${f.id}">Open the family</a></p>` : ''}
    <div class="list">${PR_STEPS.map(([k, t, why], i) => { const on = r.steps[k];
      const act = !ed ? '' : k === 'hub' ? (r.erased_at ? '' : `<button class="btn sm danger" data-act="pr-erase" data-id="${r.id}" ${ready ? '' : 'disabled'}>Delete</button>`) : `<button class="btn sm" data-act="pr-step" data-id="${r.id}" data-k="${k}" ${r.erased_at && (k === 'identity' || k === 'billing') ? 'disabled' : ''}>${on ? 'Undo' : 'Done'}</button>`;
      return `<div class="item"><span class="av" style="${on ? 'background:var(--ok-soft);color:var(--ok)' : ''}">${on ? '✓' : i + 1}</span><div class="grow"><div class="t">${esc(t)}</div><div class="s">${esc(why(r))}${on ? ' · done ' + fmtTS(on) : ''}</div></div>${act}</div>`; }).join('')}</div>
    ${r.erased_at ? `<p class="small muted">Backups clear themselves by ${fmtD(addDays(r.erased_at.slice(0, 10), 8))}.</p>` : ''}
    ${ed ? `<div class="row" style="gap:8px;margin-top:12px"><button class="btn pri" data-act="pr-done" data-id="${r.id}" ${PR_STEPS.every(([k]) => r.steps[k]) ? '' : 'disabled'}>Finish</button>${r.erased_at ? '' : `<button class="btn" data-act="pr-no" data-id="${r.id}">They changed their mind</button>`}</div>` : '<p class="small muted">An owner or admin does these steps.</p>'}`, { wide: true, nofocus: true });
}
async function prNew(fid) {
  const f = fam(fid), had = openPriv().find(r => r.family_id === fid); if (had) return prOpen(had.id);
  if (!confirm(`Start deleting ${fname(f)}'s data? Nothing is deleted yet: you get a checklist first.`)) return;
  guard(async () => { const r = [].concat(await DB.insert('privacy_requests', { family_id: fid, name: fname(f), email: f.email, mobile: f.mobile, source: 'staff' }))[0]; await refresh(['privacy_requests']); prOpen(r.id); });
}
Object.assign(ACT, {
  'pr-open': d => prOpen(d.id),
  'pr-step': d => guard(async () => { const r = S.privacy_requests.find(x => x.id === d.id), s = Object.assign({}, r.steps); if (s[d.k]) delete s[d.k]; else s[d.k] = new Date().toISOString(); await DB.update('privacy_requests', r.id, { steps: s }); await refresh(['privacy_requests']); prOpen(r.id); }),
  'pr-erase': d => { const r = S.privacy_requests.find(x => x.id === d.id); if (!confirm(`Delete ${r.name}'s details from the hub for good? This can't be undone.`)) return;
    guard(async () => { const out = await DB.rpc('family_erase', { p_request: r.id }); let left = 0; for (const p of out.photos || []) await DB.photoDel(p).catch(() => left++); for (const p of out.videos || []) await DB.gradeDel(p).catch(() => left++); await refresh(); prOpen(r.id); toast(left ? 'Deleted, but ' + left + ' photo(s) could not be removed. Tell whoever looks after the hub.' : out.shared ? 'Deleted. Messages on a mobile that another family also uses were left for that family.' : 'Deleted from the hub'); }); },
  'pr-done': d => guard(async () => { await DB.rpc('privacy_finish', { p_request: d.id }); closeModal(); await refresh(['privacy_requests', 'tasks']); }, 'Finished'),
  'pr-no': d => { if (!confirm('Close this request without deleting anything?')) return; guard(async () => { await DB.update('privacy_requests', d.id, { status: 'refused', done_at: new Date().toISOString(), note: 'They changed their mind' }); closeModal(); await refresh(['privacy_requests']); }, 'Closed'); },
  'opt-del': d => { if (!confirm('Only do this if they asked to hear from us again. Remove?')) return; guard(async () => { if (d.k === 'text') await DB.del('text_suppress', { mobile9: d.v }); else await DB.del('mail_suppress', { email: d.v }); await refresh(['text_suppress', 'mail_suppress']); }, 'Removed'); }
});
FORMS['opt-add'] = async (f, v) => {
  const to = v.to.trim(), mail = to.includes('@'); if (!mail && m9(to).length < 9) { toast('Add a full mobile number or an email'); return; }
  const has = optedOut(mail ? 'email' : 'sms', to), fm = mail ? S.families.find(x => (x.email || '').trim().toLowerCase() === to.toLowerCase()) : famBy9(m9(to));
  if (!has) await DB.insert(mail ? 'mail_suppress' : 'text_suppress', Object.assign(mail ? { email: to.toLowerCase() } : { mobile9: m9(to) }, { why: v.why || 'Asked us', family_id: fm ? fm.id : null }));
  f.reset(); await refresh(['text_suppress', 'mail_suppress']); toast(has ? 'Already on the list' : 'Added');
};
function familyForm(f = {}) {
  modal(f.id ? 'Edit family' : 'Add family', `<form class="form" data-form="family" data-id="${f.id || ''}">${field('Parent first name', inp('parent_first', f.parent_first, 'text', 'required'))}${field('Parent last name', inp('parent_last', f.parent_last, 'text', 'required'))}
    ${field('Mobile', inp('mobile', f.mobile, 'tel'))}${field('Email', inp('email', f.email, 'email'))}
    ${field('How did they hear about us?', inp('source', f.source))}${f.id ? field('Status', `<select name="status">${['lead', 'trial', 'active', 'past'].map(s => opt(s, s, f.status)).join('')}</select>`) + field('Emergency contact', inp('emergency_name', f.emergency_name)) + field('Emergency contact\'s phone', inp('emergency_phone', f.emergency_phone, 'tel')) : ''}${field('Family notes', `<textarea name="notes">${esc(f.notes || '')}</textarea>`, 'full')}${consentTick(f.consent_at)}<div class="full row between"><button class="btn pri">Save</button>${f.id && may('settings.privacy') && !f.erased_at ? `<button type="button" class="btn sm" data-act="priv-new" data-f="${f.id}">Delete this family's data</button>` : ''}</div></form>`);
}
const consentTick = on => on ? '' : '<label class="check full"><input type="checkbox" name="consent"> The parent or guardian is happy for us to keep these details (tell them about the privacy page)</label>';
function studentForm(s) {
  modal(s.id ? 'Edit ' + s.first : 'Add a child', `<form class="form" data-form="student" data-id="${s.id || ''}" data-f="${s.family_id}">${field('First name', inp('first', s.first, 'text', 'required'))}${field('Last name', inp('last', s.last, 'text', 'required'))}
    ${field('School year', yearSelect(s.school_year))}${field('Date of birth', inp('dob', s.dob, 'date', `max="${today()}"`))}${s.id ? field('Status', `<select name="status">${['trial', 'active', 'hold', 'cancelling', 'past'].map(x => opt(x, x, s.status)).join('')}</select>`) : ''}
    ${field('Medical or allergies', inp('medical', s.medical), 'full')}${field('Photos and videos (only what the parent told you)', `<select name="media_ok">${opt('', 'Not asked yet', s.media_ok == null ? '' : '-')}${opt('true', 'Parent said yes', s.media_ok)}${opt('false', 'Parent said no', s.media_ok)}</select>`, 'full')}<div class="full"><button class="btn pri">Save</button></div></form>`);
}
function passForm(p = {}) {
  modal('Book a 7-day Unlimited Class Pass', `<form class="form" data-form="pass" data-req="${esc(p.req || '')}"><h3 class="full">Parent</h3>${field('First name', inp('parent_first', p.parent_first || '', 'text', 'required'))}${field('Last name', inp('parent_last', p.parent_last || '', 'text', 'required'))}${field('Mobile', inp('mobile', p.mobile || '', 'tel', 'required'))}${field('Email', inp('email', p.email || '', 'email'))}${field('How did they hear about us?', `<select name="source">${['Google', 'Instagram', 'Facebook', 'Friend or family', 'Drove past', 'School flyer', 'Birthday party', 'Website', 'Other'].map(x => opt(x, x, p.source)).join('')}</select>`)}
    <h3 class="full" style="margin-top:6px">Child</h3>${field('First name', inp('first', p.first || '', 'text', 'required'))}${field('Last name', inp('last', p.last || '', 'text', 'placeholder="Same as parent"'))}${field('School year', yearSelect(p.school_year || '', 'school_year').replace('<select', '<select required data-pass-year'))}${field('Medical or allergies', inp('medical', p.medical || ''), 'full')}
    <h3 class="full" style="margin-top:6px">Pass</h3>${field('Pass starts', inp('pass_start', p.pass_start && p.pass_start >= today() ? p.pass_start : today(), 'date', 'required'))}${field('First class', `<select name="first_class_id" id="passClass">${opt('', 'Pick a school year first')}</select>`)}
    <p class="muted small full">The pass covers every age-appropriate class for 7 days. If this mobile is already on file, the child is added to that family.</p>${consentTick(p.consent)}<div class="full"><button class="btn pri">Book pass</button></div></form>`);
  if (p.school_year) { const y = $('[data-pass-year]'); y.dispatchEvent(new Event('change', { bubbles: true })); if (p.first_class_id && cls(p.first_class_id) && !cls(p.first_class_id).full) $('#passClass').value = p.first_class_id; }
}
function joinForm(sid, tid) {
  const s = S._students[sid];
  modal('Start membership: ' + sname(s), `<form class="form" data-form="join" data-s="${sid}" data-t="${tid || ''}">${field('Plan', `<select name="plan_id" required>${S.plans.filter(p => p.active).map(p => opt(p.id, p.name + (seePrices() ? ` · ${money(p.weekly_price)}/wk` : ''), joinPlan(s))).join('')}</select>`)}${field('Starts', inp('start_date', today(), 'date', 'required'))}
    <div class="full"><div class="f" style="font-size:13px;font-weight:500;color:var(--ink-2)">Regular classes (optional: members can change times and days whenever they like)</div><div style="max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px;margin-top:4px">
    ${S.classes.filter(c => c.active && eligible(s, c) && c.age_group !== 'star').map(c => `<label class="check"><input type="checkbox" name="class_id" value="${c.id}" ${joinCls(s).includes(c.id) || S.enrolments.some(e => e.student_id === s.id && e.class_id === c.id && (!e.end_date || e.end_date >= today())) ? 'checked' : ''}> ${DAYS[c.day].slice(0, 3)} ${fmtT(c.start_time)} · ${esc(c.name)} <span class="muted small">${regularCount(c.id)}/${c.capacity}</span></label>`).join('')}</div></div>
    <div class="full"><button class="btn pri">Start membership</button></div></form>`);
}
function classForm(c) {
  modal(c.id ? 'Edit class' : 'Add class', `<form class="form" data-form="class" data-id="${c.id || ''}">${field('Name', inp('name', c.name, 'text', 'required'))}${field('Program', `<select name="program_id">${S.programs.map(p => opt(p.id, p.name, c.program_id)).join('')}</select>`)}
    ${field('Age group', `<select name="age_group">${S.age_groups.map(a => opt(a.id, a.name + ' (' + a.label + ')', c.age_group)).join('')}</select>`)}${field('Day', `<select name="day">${DAYS.slice(0, 6).map((d, i) => opt(i, d, c.day)).join('')}</select>`)}
    ${field('Starts', inp('start_time', (c.start_time || '').slice(0, 5), 'time', 'required'))}${field('Ends', inp('end_time', (c.end_time || '').slice(0, 5), 'time', 'required'))}${field('Capacity', inp('capacity', c.capacity, 'number', 'min="1"'))}${field('Room', inp('room', c.room))}
    ${field('Teacher', `<select name="teacher_id">${opt('', 'Not set')}${S.staff.filter(s => s.active).map(s => opt(s.id, s.name, c.teacher_id)).join('')}</select>`)}<label class="check"><input type="checkbox" name="active" ${c.active !== false ? 'checked' : ''}> On the timetable</label><div class="full"><button class="btn pri">Save</button></div></form>`);
}
function autoPreview() {
  const f = document.querySelector('[data-form=auto]'); if (!f) return;
  const a = S._auto[f.dataset.k], subj = f.subject ? f.subject.value : '', body = f.body.value;
  const mk = a.audience !== 'staff' && (f.marketing ? f.marketing.checked : a.marketing !== false), out = render(body, SAMPLE) + (!mk ? '' : a.channel === 'sms' ? (/reply stop/i.test(body) ? '' : '\nReply STOP to opt out') : '\n\nYou are getting this because your family has been to Ascendance Academy. Unsubscribe from these emails'), warn = a.channel === 'sms' && hasEmoji(body) ? '<p class="small" style="color:var(--err)">Texts must not contain emoji.</p>' : '';
  $('#autoPrev').innerHTML = `${subj ? `<div class="subj"><b>Subject:</b> ${esc(render(subj, SAMPLE))}</div>` : ''}<pre>${esc(out)}</pre>${a.channel === 'sms' ? `<p class="muted tiny">${out.length} characters · ${Math.ceil(out.length / 153)} SMS part${out.length > 160 ? 's' : ''}</p>` : ''}${warn}`;
}

// ---------- form submits ----------
const data = form => { const o = {}; new FormData(form).forEach((v, k) => { if (o[k] !== undefined) o[k] = [].concat(o[k], v); else o[k] = v; }); return o; };
const blank = v => v === '' || v === undefined ? null : v;
FORMS['text-family'] = async (f, v) => { if (/\p{Extended_Pictographic}/u.test(v.text)) throw new Error('Texts can\'t contain emoji.'); const r = await DB.fn('ghl', { act: 'text', family_id: f.dataset.id, text: v.text }); await refresh(['outbox']); if (!r.ok) throw new Error(r.error); closeModal(); toast('Text sent'); };
FORMS['email-family'] = async (f, v) => { const r = await DB.fn('ghl', { act: 'email', family_id: f.dataset.id, subject: v.subject, text: v.text }); await refresh(['outbox']); if (!r.ok) throw new Error(r.error); closeModal(); toast('Email sent'); };
// each program's GHL calendar, for free trials and class passes (the 2-minute timer books them: 0061_ghl_calendar_programs.sql)
const CAL_PROGS = [['tiny', 'Tiny Stars'], ['shooting', 'Shooting Stars'], ['shining', 'Shining Stars'], ['future', 'Future Stars'], ['all', 'All Stars']];
async function calLoad() { UI.calsT = {}; try { UI.calsT = await DB.fn('ghl', { act: 'calendars' }); } catch (e) { UI.calsT = { error: e.message }; } if (route().name === 'settings' && UI.setTab === 'ghl') { UI.keepScroll = true; draw(); } }
function ghlCals() {
  const g = S.ghl || {}, r = UI.calsT; if (!r) calLoad(); const list = (r && r.list) || [];
  const pick = ([k, l]) => { const v = (g.cals || {})[k] || ''; return field(l, `<select name="cal_${k}">${opt('', 'Don\'t add them', v)}${v && !list.some(c => c.id === v) ? opt(v, (g.cal_names || {})[k] || 'The one chosen before', v) : ''}${list.map(c => opt(c.id, c.name, v)).join('')}</select>`); };
  return `<form class="form" data-form="ghl-cals" style="margin:16px 0"><div class="full"><h3 style="margin:0">Calendars</h3><p class="muted small" style="margin:4px 0 0">Free trials and class passes go into their program's GHL calendar within a few minutes, and move or cancel there when they change here. In a class for several programs, the child's school year decides. Class passes paid online go in once they're paid. GHL sends the family nothing when they're added.</p></div>
    ${CAL_PROGS.map(pick).join('')}${r && r.error ? `<p class="full small err-t" style="margin:0">${esc(r.error)}</p>` : ''}<div class="full"><button class="btn" ${list.length ? '' : 'disabled'}>${r && (r.list || r.error) ? 'Save calendars' : 'Loading calendars…'}</button></div></form>`;
}
FORMS['ghl-cals'] = async (f, v) => { const cals = {}, cal_names = {}; for (const [k] of CAL_PROGS) { const id = v['cal_' + k]; if (id) { cals[k] = id; cal_names[k] = ((UI.calsT.list || []).find(c => c.id === id) || {}).name || (S.ghl.cal_names || {})[k] || ''; } } await DB.upsert('settings', { key: 'ghl', value: Object.assign({}, S.ghl, { cals, cal_names }) }, 'key'); await refresh(['settings']); toast('Calendars saved'); };
FORMS['ghl-loc'] = async (f, v) => { await DB.upsert('settings', { key: 'ghl', value: Object.assign({}, S.ghl, { location_id: v.location_id.trim() }) }, 'key'); await refresh(['settings']); toast('Saved'); };
FORMS.studio = async (f, v) => { const { joining_fee: fee, ...rest } = v, { joining_fee: _fee, ...was } = S.studio; await DB.upsert('settings', { key: 'studio', value: Object.assign({}, was, rest, { notice_days: Number(v.notice_days) || 30, notice: (Number(v.notice_days) || 30) + ' days', hold_max_weeks: Number(v.hold_max_weeks) || 6, daily_email: !!v.daily_email, daily_to: (v.daily_to || '').trim() }) }, 'key'); if (seePrices()) await DB.upsert('settings', { key: 'fees', value: Number(fee) ? { joining_fee: Number(fee) } : {} }, 'key'); await refresh(['settings']); toast('Saved'); };
FORMS.plan = async (f, v) => { const row = { name: v.name, classes_per_week: v.classes_per_week ? Number(v.classes_per_week) : null, weekly_price: Number(v.weekly_price) }; if (f.dataset.id) await DB.update('plans', f.dataset.id, Object.assign(row, { active: !!v.active })); else await DB.insert('plans', Object.assign(row, { sort: S.plans.length + 1 })); await refresh(['plans']); toast('Saved'); };
FORMS.skill = async (f, v) => { await DB.insert('skills', { discipline: v.discipline, level: v.level, name: v.name, sort: S.skills.length + 1 }); await refresh(['skills']); toast('Added'); };
FORMS.task = async (f, v) => { await DB.insert('tasks', { title: v.title, due: v.due || today(), assigned_to: blank(v.assigned_to), family_id: blank(f.dataset.f), created_by: S.me.id }); closeModal(); await refresh(['tasks']); };
FORMS.note = async (f, v) => { await DB.insert('notes', { family_id: f.dataset.f, body: v.body, by: S.me.id }); await refresh(['notes']); };
FORMS.family = async (f, v) => {
  const row = { parent_first: v.parent_first.trim(), parent_last: v.parent_last.trim(), mobile: blank(v.mobile), email: blank(v.email), source: blank(v.source), notes: blank(v.notes) };
  if (v.consent) Object.assign(row, { consent_at: new Date().toISOString(), consent_v: 'staff' });
  if (v.status) row.status = v.status;
  if ('emergency_name' in v) Object.assign(row, { emergency_name: blank(v.emergency_name.trim()), emergency_phone: blank(v.emergency_phone.trim()) });
  let id = f.dataset.id; if (id) await DB.update('families', id, row); else id = (await DB.insert('families', row)).id;
  closeModal(); await refresh(['families']); goTo('#/family/' + id);
};
FORMS.student = async (f, v) => {
  if (dobBad(v.dob)) throw new Error(dobBad(v.dob));
  const row = { first: v.first.trim(), last: v.last.trim(), school_year: blank(v.school_year), dob: blank(v.dob), medical: blank(v.medical), media_ok: v.media_ok === 'true' ? true : v.media_ok === 'false' ? false : null };
  if (v.status) row.status = v.status;
  if (f.dataset.id) await DB.update('students', f.dataset.id, row); else await DB.insert('students', Object.assign(row, { family_id: f.dataset.f, status: 'trial' }));
  closeModal(); await refresh(['students']);
};
// a friend's code on a website booking: remember who sent them, so the reward can be given when they join
async function webReferral(req, fm) {
  if (!req.referrer_family_id || req.referrer_family_id === fm.id || fm.referred_by) return;
  await DB.update('families', fm.id, { referred_by: req.referrer_family_id });
  if (!(S.referrals || []).some(x => x.new_family_id === fm.id)) await DB.insert('referrals', { referrer_family_id: req.referrer_family_id, new_family_id: fm.id, status: 'pending' });
}
FORMS.pass = async (f, v) => {
  const mob = (v.mobile || '').replace(/\D/g, '');
  let fm = mob && S.families.find(x => (x.mobile || '').replace(/\D/g, '') === mob);
  if (!fm) fm = await DB.insert('families', { parent_first: v.parent_first.trim(), parent_last: v.parent_last.trim(), mobile: v.mobile, email: blank(v.email), source: v.source, status: 'trial' });
  else if (fm.status !== 'active') await DB.update('families', fm.id, { status: 'trial' });
  const s = await DB.insert('students', { family_id: fm.id, first: v.first.trim(), last: (v.last || v.parent_last).trim(), school_year: v.school_year, medical: blank(v.medical), status: 'trial' });
  const webReq = f.dataset.req && (S.pass_requests || []).find(x => x.id === f.dataset.req);
  if (!fm.consent_at && (v.consent || (webReq && webReq.consent_at))) await DB.update('families', fm.id, webReq && webReq.consent_at ? { consent_at: webReq.consent_at, consent_v: webReq.consent_v } : { consent_at: new Date().toISOString(), consent_v: 'staff' });
  const tr = await DB.insert('trials', { family_id: fm.id, student_id: s.id, first_class_id: blank(v.first_class_id), pass_start: v.pass_start, pass_end: addDays(v.pass_start, 6), created_by: S.me.id });
  await load();
  const c = cls(tr.first_class_id);
  await queue('pass_welcome', fm, vars(fm, [s], { pass_start: fmtD(tr.pass_start), pass_end: fmtD(tr.pass_end), first_class: c ? `${c.name}, ${fmtD(nextDate(c.day, tr.pass_start))} at ${fmtT(c.start_time)}` : 'any class that suits', pass_link: passLink({ plan_token: (webReq && webReq.plan_token) || tr.plan_token }) }), 'pass_welcome:' + tr.id);
  await passPickText(fm, [s], (webReq && webReq.plan_token) || tr.plan_token);
  const req = f.dataset.req && (S.pass_requests || []).find(x => x.id === f.dataset.req);
  if (req) {
    await DB.update('pass_requests', req.id, { status: 'booked', family_id: fm.id, trial_id: tr.id });
    await webReferral(req, fm);
  }
  audit('pass_booked', { trial: tr.id }); closeModal(); await refresh(); toast('Class pass booked for ' + s.first);
};
// Book a trial (the screen is SCREENS.trial)
FORMS.trial = async f => {
  const msg = $('#bkMsg'), v = BK.v, bad = [], el = id => document.getElementById('bk-' + id), txt = x => String(x || '').trim(); let fm = BK.fid && S._families[BK.fid];
  if (!fm && !BK.move) { if (!txt(v.parent_first)) bad.push([el('parent_first'), 'Add the parent\'s first name.']); if (!txt(v.parent_last)) bad.push([el('parent_last'), 'Add the parent\'s last name.']); if (m9(v.mobile).length < 9) bad.push([el('mobile'), 'Add a mobile number.']); if (txt(v.email) && !/^\S+@\S+\.\S+$/.test(txt(v.email))) bad.push([el('email'), 'Check this email address.']); }
  BK.kids.forEach((k, i) => { if (!k.sid && !txt(k.name)) bad.push([el('name' + i), 'Add the student\'s name.']); if (!k.sid && dobBad(k.dob)) bad.push([el('dob' + i), dobBad(k.dob)]); if (!k.year) bad.push([el('year' + i), 'Choose their school year.']); else if (!k.cls) bad.push([el('t' + i), k.prog ? 'Choose a time.' : 'Choose a class.']); });
  if (UX.bad(f, bad, msg)) return;
  // checked again now: someone else may have taken the spot while this was being filled in
  await load(['trials', 'families', 'students', 'classes', 'enrolments']);
  for (const k of BK.kids) { const c = cls(k.cls), n = BK.kids.filter(x => x.cls === k.cls && x.date === k.date).length, l = c && c.active ? bkLeft(c, k.date) + (BK.move && S.trials.some(x => x.id === BK.move && x.first_class_id === k.cls && x.pass_start === k.date) ? 1 : 0) : 0;
    if (l < n) { const w = `${c ? c.name : 'That class'} on ${fmtD(k.date)} has ${l > 0 ? 'only ' + l + ' spot left' : 'just filled up'}. Pick another time.`; Object.assign(k, { cls: '', date: '' }); bkDraw(); $('#bkMsg').textContent = w; return; } }
  const line = k => { const c = cls(k.cls); return `${bkNames(k).first}: ${c.name}, ${fmtD(k.date)} at ${fmtT(c.start_time)}`; };
  // one message for children starting in the same class together, otherwise one each
  const key = BK.kind === 'one' ? 'trial_welcome' : 'pass_welcome', tell = async (rows, tag) => { const sets = {}; rows.forEach(x => (sets[x.t.first_class_id + x.t.pass_start] = sets[x.t.first_class_id + x.t.pass_start] || []).push(x)); let sent = 0;
    for (const g of Object.values(sets)) { const t = g[0].t, c = cls(t.first_class_id); if (await queue(key, fm, vars(fm, g.map(x => x.s), { pass_start: fmtD(t.pass_start), pass_end: fmtD(t.pass_end), first_class: `${c.name}, ${fmtD(t.pass_start)} at ${fmtT(c.start_time)}`, pass_link: passLink(t) }), key + ':' + t.id + tag)) sent++; }
    const a = S._auto[key]; return !sent ? 'No message was made: tell the family the class and time yourself.' : a.mode === 'send' ? 'Their confirmation is lined up to send.' : 'Their confirmation is in Automatic messages as Record only, so tell them the class and time yourself.'; };
  if (BK.move) {
    const k = BK.kids[0], t = S.trials.find(x => x.id === BK.move); fm = fam(t.family_id); const row = { first_class_id: k.cls, pass_start: k.date, pass_end: bkEnd(k.date), status: 'booked' };
    await DB.update('trials', t.id, row); const note = await tell([{ t: Object.assign({}, t, row), s: S._students[t.student_id] }], ':' + k.date);
    audit('trial_rebooked', { trial: t.id }); const rows = [line(k)]; bkReset(); BK.done = { moved: true, rows, fid: fm.id, note }; await refresh(); window.scrollTo(0, 0); return;
  }
  fm = fm || S.families.find(x => !x.erased_at && [x.mobile, x.mobile2].some(m => m9(m) === m9(v.mobile)));
  if (fm && !BK.ask && bkRunning(fm.id).length) { BK.ask = `${fname(fm)} already has one booked. ${bkRunText(fm.id)}. Book anyway if this is another child or an extra one.`; bkDraw(); return; }
  const web = BK.web, agreed = web && web.consent_at ? { consent_at: web.consent_at, consent_v: web.consent_v } : { consent_at: new Date().toISOString(), consent_v: 'staff' };
  try {
    if (!fm) fm = await DB.insert('families', Object.assign({ parent_first: txt(v.parent_first), parent_last: txt(v.parent_last), mobile: txt(v.mobile), email: blank(txt(v.email)), source: blank(v.source), status: 'trial' }, v.consent ? agreed : {}));
    else await (async () => { const up = {}; if (fm.status !== 'active') up.status = 'trial'; if (!fm.source && v.source) up.source = v.source; if (v.consent && !fm.consent_at) Object.assign(up, agreed); if (Object.keys(up).length) await DB.update('families', fm.id, up); })();
    const made = [];
    for (const k of BK.kids) {
      const nm = bkNames(k), last = nm.last || fm.parent_last, was = k.sid ? S._students[k.sid] : S.students.find(s => s.family_id === fm.id && sname(s).toLowerCase() === (nm.first + ' ' + last).toLowerCase());
      const s = was || await DB.insert('students', { family_id: fm.id, first: nm.first, last, school_year: k.year, dob: blank(k.dob), medical: blank(txt(k.medical)), status: 'trial', ...(typeof k.photo === 'boolean' ? { media_ok: k.photo } : {}) });
      if (was && typeof k.photo === 'boolean' && was.media_ok !== k.photo && (was.media_ok == null || !k.photo)) await DB.update('students', was.id, { media_ok: k.photo });
      if (was && ['past', 'trial'].includes(was.status)) await DB.update('students', was.id, { status: 'trial', school_year: k.year });
      made.push({ s, was, t: await DB.insert('trials', { family_id: fm.id, student_id: s.id, first_class_id: k.cls, pass_start: k.date, pass_end: bkEnd(k.date), created_by: S.me.id }) });
      if (k.req) { await DB.update('pass_requests', k.req, { status: 'booked', family_id: fm.id, trial_id: made[made.length - 1].t.id }); Object.assign(made[made.length - 1].t, { plan_token: (S.pass_requests.find(x => x.id === k.req) || {}).plan_token || made[made.length - 1].t.plan_token }); }
    }
    if (web) await webReferral(web, fm);
    const facts = !may('families.notes') ? [] : [...BK_FACTS, ...BK_REC].filter(([id]) => txt(v[id])).map(([id, l]) => { const q = l.replace(/ \(.*\)$/, ''); return `${q}${q.endsWith('?') ? '' : ':'} ${txt(v[id])}`; })
      .concat(BK.kids.filter((k, i) => txt(k.medical) && made[i].was).map(k => `Instructor should know about ${bkNames(k).first}: ${txt(k.medical)}`)).concat(web && web.note ? 'They wrote on the website: ' + web.note : []); // a new child's goes on their own record
    if (facts.length) await DB.insert('notes', { family_id: fm.id, body: 'Trial fact find\n' + facts.join('\n'), by: S.me.id });
    const note = await tell(made, ''); if (BK.kind !== 'one') for (const tk of new Set(made.map(x => x.t.plan_token))) await passPickText(fm, made.filter(x => x.t.plan_token === tk).map(x => x.s), tk);
    made.forEach(x => audit(key === 'trial_welcome' ? 'trial_booked' : 'pass_booked', { trial: x.t.id }));
    const rows = BK.kids.map(line); bkReset(); BK.done = { rows, fid: fm.id, note }; await refresh(); window.scrollTo(0, 0);
  } catch (e) { await load().catch(() => {}); throw e; } // what was saved shows up, so trying again warns instead of booking twice
};
FORMS['pass-no'] = async (f, v) => { await DB.update('trials', f.dataset.id, { status: 'not_joining', outcome_note: v.why + (v.note ? ': ' + v.note : '') }); const tr = S.trials.find(x => x.id === f.dataset.id); await DB.update('students', tr.student_id, { status: 'past' }); if (kids(tr.family_id).every(s => s.id === tr.student_id || s.status === 'past')) await DB.update('families', tr.family_id, { status: 'lead' }); closeModal(); await refresh(); };
FORMS.join = async (f, v) => {
  const s = S._students[f.dataset.s];
  await DB.insert('memberships', { student_id: s.id, plan_id: v.plan_id, start_date: v.start_date });
  const ids = [].concat(v.class_id || []).filter(id => !S.enrolments.some(e => e.student_id === s.id && e.class_id === id && (!e.end_date || e.end_date >= today()))); if (ids.length) await DB.insert('enrolments', ids.map(id => ({ student_id: s.id, class_id: id, start_date: v.start_date })));
  await DB.update('students', s.id, { status: 'active' }); await DB.update('families', s.family_id, { status: 'active' });
  for (const t of S.trials.filter(x => x.student_id === s.id && ['booked', 'attended', 'no_show'].includes(x.status))) await DB.update('trials', t.id, { status: 'joined' });
  const rf = (S.referrals || []).find(x => x.new_family_id === s.family_id && x.status === 'pending');
  if (rf) await DB.update('referrals', rf.id, { status: 'earned', reward: S.studio.referral_reward || 'Thank-you reward' });
  audit('joined', { student: s.id, plan: v.plan_id }); closeModal(); await refresh(); toast(s.first + ' is a member. Welcome to Ascendance!' + (rf ? ' Referral reward earned by ' + fname(fam(rf.referrer_family_id)) + '.' : ''));
};
FORMS.enrol = async (f, v) => { await DB.insert('enrolments', { student_id: f.dataset.s, class_id: v.class_id, start_date: v.start_date || today() }); closeModal(); await refresh(['enrolments']); };
FORMS.class = async (f, v) => {
  const row = { name: v.name, program_id: v.program_id, age_group: v.age_group, day: Number(v.day), start_time: v.start_time, end_time: v.end_time, capacity: Number(v.capacity) || 12, room: blank(v.room), teacher_id: blank(v.teacher_id), active: !!v.active };
  if (f.dataset.id) await DB.update('classes', f.dataset.id, row); else await DB.insert('classes', row);
  closeModal(); await refresh(['classes']); toast('Saved');
};
FORMS.auto = async (f, v) => { if (S._auto[f.dataset.k].channel === 'sms' && hasEmoji(v.body)) { toast('Remove the emoji first'); return; } await DB.update('automations', { key: f.dataset.k }, { subject: blank(v.subject), body: v.body, approved_at: null, approved_by: null, mode: S._auto[f.dataset.k].mode === 'send' ? 'record' : S._auto[f.dataset.k].mode }); closeModal(); await refresh(['automations']); toast('Saved. Approve it before switching to Send.'); };
const SIG = {
  hold: 'I ask Ascendance Academy to pause the membership above for the dates shown. Billing pauses from the start date and restarts automatically on the end date. The student\'s place is kept while they are away.',
  cancel: 'I give Ascendance Academy notice to cancel the membership above, as per the terms and conditions. Payments continue during the notice period, until the date shown. The student is welcome in class until the last class date.',
  change: 'I agree to change the membership above to the new plan from the date shown. The new weekly amount applies from that date.'
};
FORMS.hold = async (f, v) => {
  const fm = fam(f.dataset.f), sids = [].concat(v.sid || []); if (!sids.length) { toast('Pick at least one student'); return; }
  if (v.end_date <= v.start_date) { toast('The back date must be after the start date'); return; }
  const ss = sids.map(id => S._students[id]);
  const { sr } = await createRecord('hold', fm, { student_ids: sids, reason: v.reason, reason_note: blank(v.reason_note), start_date: v.start_date, end_date: v.end_date, cert_needed: !!v.cert_needed },
    [['Student' + (ss.length > 1 ? 's' : ''), listNames(ss.map(sname))], ['Hold starts', fmtLong(v.start_date)], ['Back, and billing restarts', fmtLong(v.end_date)], ['Reason', { travel: 'Going away', medical: 'Injury or illness', other: 'Other' }[v.reason]]].concat(v.cert_needed ? [['Medical certificate', 'To be sent before the hold starts']] : []),
    SIG.hold, 'hold_sign', { start: fmtLong(v.start_date), back: fmtLong(v.end_date), end: fmtLong(v.end_date) });
  await refresh(); signedModal(sr);
};
FORMS.cancel = async (f, v) => {
  const fm = fam(f.dataset.f), sids = [].concat(v.sid || []); if (!sids.length) { toast('Pick at least one student'); return; }
  const ss = sids.map(id => S._students[id]);
  const { sr } = await createRecord('cancel', fm, { student_ids: sids, reason: v.reason, reason_note: blank(v.reason_note), notice_start: v.notice_start, last_payment: v.last_payment, last_class: v.last_class },
    [['Student' + (ss.length > 1 ? 's' : ''), listNames(ss.map(sname))], ['Notice given', fmtLong(v.notice_start)], ['Payments continue until', fmtLong(v.last_payment)], ['Last class', fmtLong(v.last_class)]],
    SIG.cancel, 'cancel_sign', { notice_start: fmtLong(v.notice_start), last_payment: fmtLong(v.last_payment), last_class: fmtLong(v.last_class), reason: v.reason + (v.reason_note ? ': "' + v.reason_note + '"' : '') });
  for (const s of ss) { await DB.update('students', s.id, { status: 'cancelling' }); const m = membership(s.id); if (m) await DB.update('memberships', m.id, { status: 'cancelling' }); }
  await refresh(); signedModal(sr);
};
FORMS.change = async (f, v) => {
  const fm = fam(f.dataset.f), s = S._students[v.student_id], m = membership(s.id), from = m && S._plans[m.plan_id], to = S._plans[v.to_plan];
  const { sr } = await createRecord('change', fm, { student_id: s.id, from_plan: from ? from.id : null, to_plan: to.id, effective: v.effective },
    [['Student', sname(s)], ['Current plan', from ? `${from.name} (${money(from.weekly_price)} a week)` : 'None'], ['New plan', `${to.name} (${money(to.weekly_price)} a week)`], ['From', fmtLong(v.effective)]],
    SIG.change, 'change_sign', { plan: to.name.toLowerCase(), effective: fmtD(v.effective) });
  await refresh(); signedModal(sr);
};

// ---------- events ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const fn = ACT[b.dataset.act]; if (!fn) return;
  if (!allowed(NEED, b.dataset.act, b.dataset)) { e.preventDefault(); toast(NO_PERM); return; }
  if (b.tagName !== 'INPUT') e.preventDefault();
  fn(b.dataset, b, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
  const fn = FORMS[f.dataset.form]; if (!fn) return;
  if (!allowed(FORM_NEED, f.dataset.form, f.dataset)) { toast(NO_PERM); return; }
  const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
  const m = f.closest('#modal'); if (m) m._typed = false; // being saved: pressing back now must not offer to send it again
  guard(() => fn(f, data(f))).finally(() => { if (btn && document.body.contains(btn)) btn.disabled = false; if (m && document.body.contains(m)) m._typed = true; });
});
const pickList = (q, act, attr) => {
  q = q.toLowerCase().trim(); if (q.length < 2) return '';
  if (act === 'pick-go') {
    const dg = q.replace(/\D/g, '');
    const hub = S.families.filter(f => [fname(f), f.email, ...kids(f.id).map(sname)].join(' ').toLowerCase().includes(q) || (dg.length >= 3 && [f.mobile, f.mobile2].join(' ').replace(/\D/g, '').includes(dg))).slice(0, 12).map(f => `<button class="item btn" style="justify-content:flex-start" data-act="pick-go" data-f="${f.id}"><b>${esc(fname(f))}</b>&nbsp;<span class="muted small">${esc(kids(f.id).map(s => s.first).join(', '))}</span></button>`).join('');
    return (hub + efcPickList(q)) || '<p class="empty">No match in the hub or EFC. Add them with Families, Add family.</p>';
  }
  return S.students.filter(s => s.status !== 'past' && sname(s).toLowerCase().includes(q)).slice(0, 12).map(s => `<button class="item btn" style="justify-content:flex-start" data-act="roll-pick" data-s="${s.id}"><b>${esc(sname(s))}</b>&nbsp;<span class="muted small">${esc(yearLabel(s.school_year))} · ${s.status === 'trial' ? 'class pass' : 'make-up'}${S.makeups.some(m => m.student_id === s.id && m.status === 'owed') ? ' (has one owed)' : ''}</span></button>`).join('') || '<p class="empty">No match.</p>';
};
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset && el.dataset.input;
  if (el.hasAttribute('data-preview')) autoPreview();
  if (el.hasAttribute('data-notice')) { const f = el.form; f.last_payment.value = addDays(addMonths(el.value, 1), -1); f.last_class.value = f.last_payment.value; }
  if (!k) return;
  if (k === 'famQ') { UI.famQ = el.value; draw(); }
  if (k === 'lnQ') { UI.lnQ = el.value; draw(); }
  if (k === 'kname') { K.typed = el.value; ckTyped(); }
  if (k === 'hubQ') { UI.hubQ = el.value; draw(); }
  if (k === 'rollq') $('#rollres').innerHTML = pickList(el.value, 'roll-pick');
  if (k === 'pickq') $('#pickres').innerHTML = pickList(el.value, 'pick-go');
});
document.addEventListener('change', e => {
  const el = e.target, k = el.dataset && el.dataset.input;
  if (el.hasAttribute('data-pass-year')) {
    const g = groupsFor(el.value) || [], sel = $('#passClass'), start = el.form.pass_start.value || today();
    sel.innerHTML = opt('', 'Any class that suits') + classOptions('', c => g.includes(c.age_group));
    const first = S.classes.filter(c => c.active && g.includes(c.age_group)).map(c => ({ c, d: nextDate(c.day, start) })).sort((a, b) => a.d.localeCompare(b.d) || a.c.start_time.localeCompare(b.c.start_time))[0];
    if (first) sel.value = first.c.id;
  }
  if (k === 'efc-pk-all') { if (!may('settings.plans')) return toast(NO_PERM); guard(async () => { for (const p of S.plans.filter(p => p.active && (p.efc_package || '') !== el.value)) await DB.update('plans', p.id, { efc_package: el.value || null }); UI.keepScroll = true; await refresh(['plans']); }, 'Saved'); return; }
  if (k === 'efc-pk') { UI.efcPkOpen = true; if (!may('settings.plans')) return toast(NO_PERM); guard(async () => { await DB.update('plans', el.dataset.id, { efc_package: el.value || null }); await refresh(['plans']); }, 'Saved'); }
  if (k === 'progClass') swapTo('#/progress/' + el.value);
  if (k === 'tkClass') swapTo('#/progress/t/' + el.value);
  if (k === 'pr-fam') { if (!may('settings.privacy')) return toast(NO_PERM); guard(async () => { await DB.update('privacy_requests', el.dataset.id, { family_id: el.value || null }); await refresh(['privacy_requests']); prOpen(el.dataset.id); }); }
  if (k === 'staff-role') { if (!isOwner()) { toast('Only an owner can change roles'); draw(); return; } startWith(S._staff[el.dataset.id], el.value); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal('kept'); });

// ---------- Inbox (ported from AMA OS Texts): every GHL conversation, texts, emails, Facebook, Instagram, calls ----------
const IN = { box: 'open', chan: '', q: '', list: [], counts: {}, sel: null, thread: null, msgs: [], notes: [], limit: 50, last: 0, loading: false, draft: {}, subj: {}, pend: null, synced: 0, bottom: false };
const CHAN = { sms: 'Text', email: 'Email', fb: 'Facebook', ig: 'Instagram', call: 'Call' };
const BOXES = [['open', 'Open'], ['unread', 'Unread'], ['reply', 'Reply needed'], ['mine', 'Mine'], ['done', 'Done'], ['all', 'All']];
const avatarCol = n => { let h = 0; for (const c of String(n || '?')) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 45% 32%)`; };
const ini = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
const ago = ts => { if (!ts) return ''; const m = Math.round((Date.now() - Date.parse(ts)) / 6e4); if (m < 1) return 'now'; if (m < 60) return m + 'm'; const h = Math.round(m / 60); if (h < 24) return h + 'h'; const d = Math.round(h / 24); return d < 7 ? d + 'd' : fmtD(iso(new Date(ts))); };
const famForThread = t => t ? (S.families.find(f => t.mobile9 && [m9(f.mobile), m9(f.mobile2)].includes(t.mobile9)) || S.families.find(f => t.email && f.email && f.email.toLowerCase() === t.email)) : null;
const smsPlain = t => t.replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-').replace(/\u2026/g, '...');
const HAS_EMOJI = /\p{Extended_Pictographic}/u;
function segs(t) {
  const gsm = /^[\n\r @£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/.test(t);
  const one = gsm ? 160 : 70, many = gsm ? 153 : 67, n = t.length;
  return { n, parts: n <= one ? (n ? 1 : 0) : Math.ceil(n / many), gsm };
}
async function inLoad() {
  IN.loading = true;
  try {
    const [list, counts] = await Promise.all([DB.rpc('inbox_list', { p_box: IN.box, p_chan: IN.chan, p_q: IN.q, p_limit: IN.limit, p_offset: 0 }), DB.rpc('inbox_counts', { p_chan: IN.chan })]);
    IN.list = list || []; IN.counts = counts || {}; IN.last = Date.now();
    if (IN.sel) await inThread(IN.sel, true);
  } catch (e) { console.error('inbox', e); IN.err = e.message; }
  IN.loading = false;
}
async function inThread(id, peek) {
  const [msgs, notes, t] = await Promise.all([DB.all('msg_messages', { eq: { conv_id: id }, order: 'at.asc' }), DB.all('msg_notes', { eq: { conv_id: id }, order: 'created_at.asc' }), DB.all('msg_threads', { eq: { id } })]);
  const grew = !IN.thread || IN.thread.id !== id || msgs.length !== IN.msgs.length;
  IN.msgs = msgs; IN.notes = notes; IN.thread = t[0] || null; if (grew) IN.bottom = true;
  if (!peek && IN.thread) { await DB.update('msg_threads', id, { seen_at: new Date().toISOString(), seen_by: S.me.id }); const r = IN.list.find(x => x.id === id); if (r) r.unread = false; }
}
function inSync(force) {
  if (DB.demo || !ghlOn() || (!force && Date.now() - IN.synced < 120000)) return;
  IN.synced = Date.now();
  DB.fn('ghl', { act: 'sync' }).then(() => inLoad()).then(() => { if (route().name === 'inbox' && !inTyping()) { UI.keepScroll = true; draw(); } }).catch(e => console.error('sync', e));
}
const inTyping = () => { const a = document.activeElement; return a && ['inMsg', 'inSubj', 'inNote', 'inQ'].includes(a.id); };
SCREENS.inbox = (sel) => {
  if (!DB.demo && !ghlOn()) return head('Inbox', '') + '<div class="card"><p class="muted">Connect GHL first: Settings → GHL.</p></div>';
  if (sel !== IN.sel) { IN.sel = sel || null; IN.thread = null; IN.msgs = []; IN.notes = []; if (sel) inThread(sel, false).then(() => { UI.keepScroll = true; draw(); }); }
  if (!IN.last && !IN.loading) { inLoad().then(() => { UI.keepScroll = true; draw(); }); inSync(); }
  const syncSt = ((S.settings || []).find(x => x.key === 'ghl_sync') || {}).value || {};
  const boxes = `<div class="inbox-boxes">${BOXES.map(([k, l]) => `<button class="${IN.box === k ? 'on' : ''}" data-act="in-box" data-v="${k}">${l}<span>${IN.counts[k] ?? ''}</span></button>`).join('')}
    <div class="sep"></div>${[['', 'All channels'], ['sms', 'Texts'], ['email', 'Email'], ['fb', 'Facebook'], ['ig', 'Instagram'], ['call', 'Calls']].map(([k, l]) => `<button class="${IN.chan === k ? 'on' : ''}" data-act="in-chan" data-v="${k}">${l}</button>`).join('')}
    <p class="muted tiny" style="margin-top:12px">${syncSt.last ? `Synced ${ago(syncSt.last)} ago${syncSt.left ? ` · ${syncSt.left} still importing` : ''}` : 'First import starts within 2 minutes.'} New messages every 2 minutes.</p></div>`;
  const rows = IN.list.map((t, i) => { const h = t.handler && S._staff[t.handler];
    return `<a class="inbox-row ${t.unread ? 'unread' : ''} ${IN.sel === t.id ? 'on' : ''}" href="#/inbox/${encodeURIComponent(t.id)}" data-i="${i}">
      <span class="av" style="background:${avatarCol(t.name)}">${esc(ini(t.name))}</span>
      <span class="grow"><span class="row between"><b class="nm">${esc(t.name || t.phone || t.email || 'Unknown')}</b><span class="muted tiny">${ago(t.last_at)}</span></span>
      <span class="snip">${t.last_in ? '' : t.last_auto ? '<i>Auto:</i> ' : '<i>You:</i> '}${esc(t.last_body || '')}</span>
      <span class="tags">${t.last_channel && t.last_channel !== 'sms' ? chip(CHAN[t.last_channel] || t.last_channel) : ''}${t.status === 'open' && t.last_in ? chip('Reply needed', 'warn') : ''}${h ? chip(h.name.split(' ')[0], 'brand') : ''}${t.status === 'done' ? chip('Done', 'ok') : ''}</span></span>${t.unread ? '<span class="dot"></span>' : ''}</a>`; }).join('');
  const list = `<div class="inbox-list"><input id="inQ" class="search" placeholder="Search name, mobile or words" value="${esc(IN.q)}" data-in-q>
    <div class="rows">${rows || `<p class="empty">${IN.loading ? 'Loading…' : 'Nothing here.'}</p>`}${IN.list.length >= IN.limit ? '<button class="btn sm" style="margin:10px" data-act="in-more">Show more</button>' : ''}</div></div>`;
  return `<div class="inbox ${IN.sel ? 'has-sel' : ''}">${boxes}${list}${IN.sel ? inThreadView() : '<div class="inbox-thread empty-thread"><p class="muted">Pick a conversation.<br><span class="tiny">j / k to move, Enter to open, e done, u unread, r reply, / search</span></p></div>'}</div>`;
};
function inThreadView() {
  const t = IN.thread; if (!t) return '<div class="inbox-thread"><p class="muted" style="padding:20px">Loading…</p></div>';
  const f = famForThread(t), loc = (S.ghl || {}).location_id, mine = t.handler === S.me.id;
  const items = IN.msgs.map(m => ({ k: 'm', at: m.at, m })).concat(IN.notes.map(n => ({ k: 'n', at: n.created_at, n }))).sort((a, b) => a.at.localeCompare(b.at));
  let lastDay = '', lastAt = 0, lastDir = '';
  const body = items.map(x => {
    const d = new Date(x.at), day = iso(d), out = [];
    if (day !== lastDay) { out.push(`<div class="day">${day === today() ? 'Today' : day === addDays(today(), -1) ? 'Yesterday' : fmtLong(day)}</div>`); lastDay = day; lastAt = 0; }
    if (x.k === 'n') { out.push(`<div class="note"><b>${esc((S._staff[x.n.by] || {}).name || 'Staff')}</b> · ${fmtT(p2(d.getHours()) + ':' + p2(d.getMinutes()))}<br>${esc(x.n.body)}</div>`); return out.join(''); }
    const m = x.m;
    if (m.channel === 'call') { out.push(`<div class="call">${esc(m.body)} · ${fmtT(p2(d.getHours()) + ':' + p2(d.getMinutes()))}</div>`); return out.join(''); }
    const gap = d.getTime() - lastAt > 6e5 || lastDir !== m.dir; lastAt = d.getTime(); lastDir = m.dir;
    const who = m.dir === 'in' ? '' : m.by_name ? m.by_name.split(' ')[0] : m.auto ? (/bulk|campaign/i.test(m.source || '') ? 'Bulk' : /workflow/i.test(m.source || '') ? 'GHL workflow' : 'Automatic') : 'Staff';
    out.push(`<div class="bub ${m.dir} ${m.auto ? 'auto' : ''} ${gap ? 'gap' : ''}">${m.subject ? `<div class="subj">${esc(m.subject)}</div>` : ''}${esc(m.body || (m.channel === 'email' ? '(email loading)' : ''))}
      <div class="meta">${fmtT(p2(d.getHours()) + ':' + p2(d.getMinutes()))}${m.channel !== 'sms' ? ' · ' + (CHAN[m.channel] || m.channel) : ''}${who ? ' · ' + esc(who) : ''}${/fail|undeliver/i.test(m.status || '') ? ' · <b>Not delivered</b>' : ''}</div></div>`);
    return out.join('');
  }).join('');
  const canSms = (t.phone || '').replace(/\D/g, '').length >= 9, canEmail = !!t.email;
  const ch = IN.draftCh || (t.last_channel === 'email' && canEmail ? 'email' : canSms ? 'sms' : canEmail ? 'email' : '');
  const draft = IN.draft[t.id] || '', sg = segs(draft);
  const composer = !ch ? '<p class="muted small" style="padding:12px">No mobile or email for this conversation. Reply in GHL.</p>' :
    `<div class="composer">${IN.pend && IN.pend.conv === t.id ? `<div class="undo" id="inUndo">Sending in ${IN.pend.left}… <button class="btn sm" data-act="in-undo">Undo</button></div>` : ''}
      <div class="row" style="margin-bottom:6px"><div class="seg">${canSms ? `<button class="${ch === 'sms' ? 'on' : ''}" data-act="in-ch" data-v="sms">Text</button>` : ''}${canEmail ? `<button class="${ch === 'email' ? 'on' : ''}" data-act="in-ch" data-v="email">Email</button>` : ''}</div>
      ${ch === 'sms' ? `<span class="muted tiny" id="inCount">${sg.n} characters · ${sg.parts} part${sg.parts === 1 ? '' : 's'}${sg.parts > 3 ? ' · long, costs more' : ''}${HAS_EMOJI.test(draft) ? ' · <b style="color:var(--err)">remove the emoji</b>' : ''}</span>` : `<span class="muted tiny">To ${esc(t.email)}</span>`}</div>
      ${ch === 'email' ? `<input id="inSubj" placeholder="Subject (leave blank to reply to the last one)" value="${esc(IN.subj[t.id] || '')}" data-in-subj>` : ''}
      <textarea id="inMsg" rows="3" placeholder="${ch === 'sms' ? 'Write a text. Enter sends, Shift+Enter for a new line.' : 'Write an email.'}" data-in-msg>${esc(draft)}</textarea>
      <div class="row between"><span class="muted tiny">${ch === 'sms' ? 'No emoji. Sent from the studio\'s GHL number as you.' : 'Sent from GHL, in the same email thread.'}</span><button class="btn pri" data-act="in-send" data-ch="${ch}" ${!draft.trim() || (ch === 'sms' && HAS_EMOJI.test(draft)) ? 'disabled' : ''}>Send</button></div></div>`;
  const side = `<aside class="inbox-side">
    ${f ? `<div class="card"><h3 style="margin:0 0 6px"><a href="#/family/${f.id}">${esc(fname(f))}</a> ${st(f.status)}</h3>${kids(f.id).map(s => `<div class="small">${esc(sname(s))} ${st(s.status)}<span class="muted tiny"> ${esc(enrolText(s))}</span></div>`).join('') || '<p class="muted small">No children yet.</p>'}
      ${openThings(f).map(x => `<div class="small" style="margin-top:6px">${x}</div>`).join('')}</div>`
      : `<div class="card"><p class="muted small" style="margin:0">Not matched to a family in the hub${t.phone ? ` (${esc(t.phone)})` : ''}.</p></div>`}
    <div class="card"><h3 style="margin:0 0 6px">Team notes</h3><p class="muted tiny" style="margin:0 0 6px">Only staff see these.</p>
      <form data-form="in-note" class="stack"><textarea id="inNote" name="body" rows="2" placeholder="Add a note"></textarea><button class="btn sm">Add note</button></form></div>
    ${loc ? `<a class="btn sm" target="_blank" rel="noopener" href="https://app.gohighlevel.com/v2/location/${esc(loc)}/conversations/conversations/${esc(t.id)}">Open in GHL</a>` : ''}</aside>`;
  return `<div class="inbox-thread"><div class="th-head"><a class="btn sm back" data-swap href="#/inbox">←</a><div class="grow"><b>${esc(t.name || t.phone || t.email)}</b>${optedOut('sms', t.phone) ? ' ' + chip('No marketing texts') : ''}${optedOut('email', t.email) ? ' ' + chip('No marketing emails') : ''}<div class="muted tiny">${esc([t.phone, t.email].filter(Boolean).join(' · '))}</div></div>
      <button class="btn sm" data-act="in-unread">Mark unread</button><button class="btn sm" data-act="in-take">${mine ? 'Let go' : 'Assign to me'}</button><button class="btn sm ${t.status === 'done' ? '' : 'pri'}" data-act="in-done">${t.status === 'done' ? 'Reopen' : 'Done'}</button></div>
    <div class="th-body"><div class="msgs" id="inMsgs">${body || '<p class="muted small">No messages yet.</p>'}</div>${composer}</div>${side}</div>`;
}
function enrolText(s) { const cs = S.enrolments.filter(e => e.student_id === s.id && (!e.end_date || e.end_date >= today())).map(e => S._classes[e.class_id]).filter(Boolean); return cs.map(c => DAYS[c.day].slice(0, 3) + ' ' + fmtT(c.start_time) + ' ' + c.name).join(', '); }
function openThings(f) {
  const out = [];
  S.holds.filter(h => h.family_id === f.id && ['sent', 'signed', 'active'].includes(h.status)).forEach(h => out.push(`${chip('Hold', 'warn')} ${fmtD(h.start_date)} to ${fmtD(h.end_date)}`));
  S.cancellations.filter(c => c.family_id === f.id && ['sent', 'signed'].includes(c.status)).forEach(c => out.push(`${chip('Cancelling', 'err')} last class ${fmtD(c.last_class)}`));
  S.trials.filter(x => x.family_id === f.id && ['booked', 'attended'].includes(x.status)).forEach(x => out.push(oneClass(x) ? `${chip('Free trial', 'brand')} ${fmtD(x.pass_start)}` : `${chip('Class pass', 'brand')} ${fmtD(x.pass_start)} to ${fmtD(x.pass_end)}`));
  return out;
}
Object.assign(ACT, {
  'in-box': d => { IN.box = d.v; IN.limit = 50; inLoad().then(draw); },
  'in-chan': d => { IN.chan = d.v; IN.limit = 50; inLoad().then(draw); },
  'in-more': () => { IN.limit += 50; inLoad().then(() => { UI.keepScroll = true; draw(); }); },
  'in-ch': d => { IN.draftCh = d.v; UI.keepScroll = true; draw(); },
  'in-unread': () => guard(async () => { await DB.update('msg_threads', IN.sel, { seen_at: '1970-01-01T00:00:00Z' }); IN.sel = null; swapTo('#/inbox'); await inLoad(); draw(); }),
  'in-take': () => guard(async () => { const t = IN.thread; await DB.update('msg_threads', t.id, { handler: t.handler === S.me.id ? null : S.me.id }); await inLoad(); UI.keepScroll = true; draw(); }),
  'in-done': () => guard(async () => { const t = IN.thread, done = t.status !== 'done';
    await DB.update('msg_threads', t.id, done ? { status: 'done', done_by: S.me.id, done_at: new Date().toISOString() } : { status: 'open' });
    if (done) { const i = IN.list.findIndex(x => x.id === t.id), nx = IN.list[i + 1] || IN.list[i - 1]; await inLoad(); swapTo(nx && IN.box !== 'all' ? '#/inbox/' + encodeURIComponent(nx.id) : '#/inbox'); }
    else { await inLoad(); UI.keepScroll = true; draw(); } }),
  'in-send': d => inQueueSend(d.ch),
  'in-undo': () => { if (IN.pend) { clearInterval(IN.pend.timer); IN.pend = null; toast('Not sent'); UI.keepScroll = true; draw(); } },
});
function inQueueSend(ch) {
  const t = IN.thread; if (!t) return; const text = (IN.draft[t.id] || '').trim(); if (!text || IN.pend) return;
  if (ch === 'sms' && HAS_EMOJI.test(text)) return toast('Texts can\'t contain emoji.');
  if (ch === 'sms' && text.length > 640) return toast(`Keep texts under 640 characters. This one is ${text.length}.`);
  IN.pend = { conv: t.id, ch, text, subject: IN.subj[t.id] || '', left: 5 };
  IN.pend.timer = setInterval(async () => {
    const p = IN.pend; if (!p) return; p.left--;
    const el = $('#inUndo'); if (el) el.firstChild.textContent = `Sending in ${p.left}… `;
    if (p.left > 0) return;
    clearInterval(p.timer); IN.pend = null;
    try {
      const r = await DB.fn('ghl', { act: 'reply', conv: p.conv, channel: p.ch, text: p.text, subject: p.subject });
      if (!r.ok) throw new Error(r.error);
      delete IN.draft[p.conv]; delete IN.subj[p.conv]; toast('Sent'); await inThread(p.conv, true); await inLoad();
    } catch (e) { toast('Not sent: ' + e.message); }
    UI.keepScroll = true; draw();
  }, 1000);
  UI.keepScroll = true; draw();
}
FORMS['in-note'] = async (f, v) => { if (!v.body.trim()) return; await DB.insert('msg_notes', { conv_id: IN.sel, body: v.body.trim() }); await inThread(IN.sel, true); UI.keepScroll = true; draw(); };
document.addEventListener('input', e => {
  if (e.target.matches('[data-in-msg]') && IN.thread) {
    const ch = (document.querySelector('[data-act=in-send]') || {}).dataset || {};
    let v = e.target.value; if (ch.ch === 'sms') { const p = smsPlain(v); if (p !== v) { const pos = e.target.selectionStart; e.target.value = v = p; e.target.setSelectionRange(pos, pos); } }
    IN.draft[IN.thread.id] = v;
    const sg = segs(v), c = $('#inCount'); if (c) c.innerHTML = `${sg.n} characters · ${sg.parts} part${sg.parts === 1 ? '' : 's'}${sg.parts > 3 ? ' · long, costs more' : ''}${HAS_EMOJI.test(v) ? ' · <b style="color:var(--err)">remove the emoji</b>' : ''}`;
    const b = document.querySelector('[data-act=in-send]'); if (b) b.disabled = !v.trim() || (ch.ch === 'sms' && HAS_EMOJI.test(v));
  }
  if (e.target.matches('[data-in-subj]') && IN.thread) IN.subj[IN.thread.id] = e.target.value;
  if (e.target.matches('[data-in-q]')) { IN.q = e.target.value; clearTimeout(IN.qt); IN.qt = setTimeout(() => inLoad().then(() => { UI.keepScroll = true; draw(); }), 350); }
});
document.addEventListener('keydown', e => {
  if (route().name !== 'inbox' || $('#modal')) return;
  if (e.target.id === 'inMsg' && e.key === 'Enter' && !e.shiftKey && (document.querySelector('[data-act=in-send]') || {}).dataset?.ch === 'sms') { e.preventDefault(); inQueueSend('sms'); return; }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) { if (e.key === 'Escape') e.target.blur(); return; }
  const i = IN.list.findIndex(x => x.id === IN.sel), go = n => { const t = IN.list[Math.max(0, Math.min(IN.list.length - 1, n))]; if (t) (IN.sel ? swapTo : goTo)('#/inbox/' + encodeURIComponent(t.id)); };
  if (e.key === 'j' || e.key === 'ArrowDown') { e.preventDefault(); go(i + 1); }
  else if (e.key === 'k' || e.key === 'ArrowUp') { e.preventDefault(); go(i - 1); }
  else if (e.key === 'e' && IN.thread) ACT['in-done']();
  else if (e.key === 'u' && IN.thread) ACT['in-unread']();
  else if (e.key === 'r' && $('#inMsg')) { e.preventDefault(); $('#inMsg').focus(); }
  else if (e.key === '/') { e.preventDefault(); $('#inQ').focus(); }
  else if (e.key === 'Escape' && IN.sel) swapTo('#/inbox');
});
setInterval(() => { if (route().name === 'inbox' && !$('#modal') && !inTyping() && !IN.pend && S.me) inLoad().then(() => { if (route().name === 'inbox' && !inTyping()) { UI.keepScroll = true; draw(); } }); }, 20000);
function afterDrawInbox() {
  const m = $('#inMsgs'); if (m && IN.bottom) { m.scrollTop = m.scrollHeight; IN.bottom = false; }
  const fm = $('[data-fam-msgs]'); if (fm && !fm.dataset.done) { fm.dataset.done = 1; famMsgs(fm.dataset.famMsgs).then(h => { fm.innerHTML = h; }); }
}
async function famMsgs(fid) {
  const f = S._families[fid]; if (!f) return '';
  const k9 = uniq([m9(f.mobile), m9(f.mobile2)].filter(Boolean)), em = (f.email || '').toLowerCase();
  let ts = [];
  try { const a = k9.length ? await DB.all('msg_threads', { in: { mobile9: k9 } }) : [], b = em ? await DB.all('msg_threads', { eq: { email: em } }) : []; ts = uniq(a.concat(b).map(t => t.id)).map(id => a.concat(b).find(t => t.id === id)); } catch (e) { return ''; }
  if (!ts.length) return '<p class="muted small">No texts or emails with this family in GHL yet.</p>';
  const msgs = (await DB.all('msg_messages', { in: { conv_id: ts.map(t => t.id) }, order: 'at.desc', limit: 8 })).reverse();
  return `<div class="msgs mini">${msgs.map(m => `<div class="bub ${m.dir} ${m.auto ? 'auto' : ''}">${m.subject ? `<div class="subj">${esc(m.subject)}</div>` : ''}${esc((m.body || '').slice(0, 400))}<div class="meta">${fmtTS(m.at)} · ${CHAN[m.channel] || m.channel}</div></div>`).join('')}</div>
    <a class="btn sm" style="margin-top:8px" href="#/inbox/${encodeURIComponent(ts[0].id)}">Open in Inbox</a>`;
}

// ---------- Family emails (ported from AMA OS Family emails): branded emails to many families, with opens, clicks and unsubscribes ----------
const MAIL = { jobs: null, stats: {}, sup: [], view: 'edit', last: 0 };
async function mailLoad() {
  const [jobs, stats, sup] = await Promise.all([DB.all('mail_jobs', { order: 'created_at.desc' }), DB.demo ? [] : DB.rpc('mail_stats').catch(() => []), DB.all('mail_suppress')]);
  MAIL.jobs = jobs; MAIL.stats = Object.fromEntries((stats || []).map(x => [x.job, x])); MAIL.sup = sup; MAIL.last = Date.now();
}
const logoUrl = () => new URL('img/logo.png', location.href.split('#')[0].split('?')[0]).href;
function mdLite(t) {
  const inline = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#742083">$1</a>');
  return String(t || '').trim().split(/\n\s*\n/).map(p => {
    const lines = p.split('\n');
    if (lines.every(l => /^\s*[-*] /.test(l))) return `<ul style="margin:0 0 16px;padding-left:22px">${lines.map(l => `<li style="margin:0 0 6px">${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`;
    return `<p style="margin:0 0 16px">${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}
// The Ascendance email template: table layout, inline styles, 600px, stacks on phones, safe in Gmail, Apple Mail and Outlook.
// Brand: deep purple #742083 and pink #ee2a7f (from the logo), hub purple #7e54c6, star gold #f5b301.
const EM = { deep: '#742083', pink: '#ee2a7f', purple: '#7e54c6', gold: '#f5b301', ink: '#2b2540', soft: '#6b6380', page: '#f4f0fa', foot: '#3a1450' };
const emailRows = t => String(t || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf('|'); return i < 0 ? [l, ''] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]; });
function buildEmail(d) {
  if (d.mode === 'html') return (d.html || '').replace(/\{\{\s*contact\.first_name\s*\}\}/g, '{{first}}');
  const st = S.studio, F = 'Arial,Helvetica,sans-serif', phone = st.phone || '0432 997 949';
  const btn = (label, url, bg = EM.pink) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 24px"><tr><td align="center" bgcolor="${bg}" style="background:${bg};border-radius:999px;mso-padding-alt:14px 30px">
    <a href="${esc(url)}" target="_blank" style="display:inline-block;padding:14px 30px;font:bold 16px ${F};color:#ffffff;text-decoration:none;border-radius:999px">${esc(label)}</a></td></tr></table>`;
  const sectionTitle = t => `<tr><td class="pad" style="padding:6px 40px 10px"><div style="font:bold 12px ${F};letter-spacing:2px;text-transform:uppercase;color:${EM.pink}">${esc(t)}</div></td></tr>`;
  const highlights = emailRows(d.highlights).slice(0, 6);
  const dates = emailRows(d.dates).slice(0, 10);
  return `<!DOCTYPE html><html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(d.heading || 'Ascendance Academy')}</title>
<!--[if mso]><style>table,td,div,p,a{font-family:Arial,sans-serif!important}</style><![endif]-->
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}a{color:${EM.deep}}img{border:0;line-height:100%;outline:none;text-decoration:none}
@media (max-width:620px){.wrap{width:100%!important}.pad{padding-left:22px!important;padding-right:22px!important}.h1{font-size:30px!important;line-height:1.15!important}.col{display:block!important;width:100%!important}.hide-sm{display:none!important}}</style></head>
<body style="margin:0;padding:0;background:${EM.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(d.preheader || '')}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${EM.page}" style="background:${EM.page}"><tr><td align="center" style="padding:24px 10px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="height:6px;line-height:6px;font-size:0;background:${EM.deep};background-image:linear-gradient(90deg,${EM.deep},${EM.pink})">&nbsp;</td></tr>
<tr><td align="center" style="padding:26px 20px 18px"><a href="https://www.ascendanceacademy.com.au" target="_blank"><img src="${esc(logoUrl())}" width="188" height="80" alt="Ascendance Academy" style="display:block;width:188px;height:auto;max-width:188px"></a></td></tr>
${d.heading ? `<tr><td class="pad" align="center" bgcolor="${EM.deep}" style="background:${EM.deep};background-image:linear-gradient(135deg,${EM.deep} 0%,${EM.purple} 100%);padding:38px 44px 34px;text-align:center">
  ${d.kicker ? `<div style="font:bold 12px ${F};letter-spacing:3px;text-transform:uppercase;color:${EM.gold};margin:0 0 12px">&#9733;&nbsp; ${esc(d.kicker)} &nbsp;&#9733;</div>` : ''}
  <div class="h1" style="font:bold 38px/1.12 ${F};color:#ffffff">${esc(d.heading)}</div>${d.subheading ? `<div style="font:17px/1.5 ${F};color:#f1e6fb;margin-top:12px">${esc(d.subheading)}</div>` : ''}</td></tr>` : ''}
${d.hero_image ? `<tr><td><img src="${esc(d.hero_image)}" width="600" alt="${esc(d.hero_alt || '')}" style="display:block;width:100%;max-width:600px;height:auto"></td></tr>` : ''}
<tr><td class="pad" style="padding:32px 44px 8px;font:16px/1.6 ${F};color:${EM.ink}">
<p style="margin:0 0 16px">Hi {{first}},</p>${mdLite(d.body)}</td></tr>
${highlights.length ? sectionTitle(d.highlights_title || 'Highlights') + `<tr><td class="pad" style="padding:0 40px 14px">${highlights.map(([t, x]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;background:#faf6fe;border:1px solid #eadcf8;border-radius:14px"><tr>
  <td width="46" valign="top" style="padding:16px 0 16px 16px;font:bold 22px ${F};color:${EM.gold}">&#9733;</td><td valign="top" style="padding:16px 18px 16px 6px;font:15px/1.5 ${F};color:${EM.ink}"><div style="font:bold 16px ${F};color:${EM.deep};margin:0 0 3px">${esc(t)}</div>${esc(x)}</td></tr></table>`).join('')}</td></tr>` : ''}
${dates.length ? sectionTitle(d.dates_title || 'Key dates') + `<tr><td class="pad" style="padding:0 40px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">${dates.map(([a, b]) => `<tr>
  <td class="col" width="150" valign="top" style="padding:10px 12px 10px 0;border-bottom:1px solid #eee6f7;font:bold 14px ${F};color:${EM.pink};white-space:nowrap">${esc(a)}</td><td class="col" valign="top" style="padding:10px 0;border-bottom:1px solid #eee6f7;font:15px/1.5 ${F};color:${EM.ink}">${esc(b)}</td></tr>`).join('')}</table></td></tr>` : ''}
${d.callout_title || d.callout ? `<tr><td class="pad" style="padding:4px 40px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#fff4cc" style="background:#fff4cc;border-left:5px solid ${EM.gold};border-radius:12px;padding:18px 20px;font:15px/1.55 ${F};color:#3a2a00">
  ${d.callout_title ? `<div style="font:bold 18px ${F};margin:0 0 6px;color:#2b1d00">${esc(d.callout_title)}</div>` : ''}${mdLite(d.callout).replace(/margin:0 0 16px/g, 'margin:0 0 6px')}</td></tr></table></td></tr>` : ''}
<tr><td class="pad" style="padding:6px 44px 6px;font:16px/1.6 ${F};color:${EM.ink}">${d.btn_label && d.btn_url ? btn(d.btn_label, d.btn_url) : ''}
${d.signoff ? `<p style="margin:0 0 18px">${esc(d.signoff).replace(/\n/g, '<br>')}</p>` : ''}
<p style="margin:0 0 26px;color:${EM.soft};font-size:14px">Questions? Reply to this email or call <a href="tel:${esc(phone.replace(/\s/g, ''))}" style="color:${EM.deep}">${esc(phone)}</a>.</p></td></tr>
<tr><td align="center" bgcolor="${EM.foot}" style="background:${EM.foot};padding:26px 24px 24px;font:13px/1.65 ${F};color:#d9c8ec">
  <div style="color:${EM.gold};font:bold 12px ${F};letter-spacing:3px;text-transform:uppercase;margin:0 0 8px">Dance &middot; Acro &middot; Circus</div>
  <div style="font:bold 15px ${F};color:#ffffff;margin:0 0 4px">Ascendance Academy</div>
  ${esc(st.address || '9A Resolution Drive, Caringbah NSW 2229')}<br>
  <a href="tel:${esc(phone.replace(/\s/g, ''))}" style="color:#d9c8ec;text-decoration:none">${esc(phone)}</a> &middot; <a href="mailto:${esc(st.email || 'info@ascendanceacademy.com.au')}" style="color:#d9c8ec;text-decoration:none">${esc(st.email || 'info@ascendanceacademy.com.au')}</a><br>
  <div style="margin-top:12px"><a href="https://www.ascendanceacademy.com.au" style="color:#ffffff;font-weight:bold;text-decoration:none">Website</a> &nbsp;&middot;&nbsp; <a href="https://www.instagram.com/ascendance_academy" style="color:#ffffff;font-weight:bold;text-decoration:none">Instagram</a> &nbsp;&middot;&nbsp; <a href="https://www.facebook.com/adacronulla.caringbah" style="color:#ffffff;font-weight:bold;text-decoration:none">Facebook</a></div></td></tr>
<tr><td style="height:6px;line-height:6px;font-size:0;background:${EM.pink};background-image:linear-gradient(90deg,${EM.pink},${EM.deep})">&nbsp;</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}
// Ready-made starters. [check: …] marks a fact to fill in: the hub won't send while one is left.
const EMAIL_STARTERS = {
  newsletter: { label: 'Studio news', name: 'Studio news', subject: 'What\'s on at Ascendance this month', d: { kicker: 'Studio news', heading: 'What\'s on this month', subheading: 'Classes, events and a few reminders', preheader: 'The latest from the studio',
    body: 'Here\'s what\'s happening at Ascendance over the next few weeks.\n\n[check: a line or two about the month]',
    highlights_title: 'This month', highlights: '[check: Highlight] | [check: one line about it]\n[check: Highlight] | [check: one line about it]\nFree make-up classes | Missed a class? Book a make-up in any age-appropriate class.',
    dates_title: 'Key dates', dates: '[check: date] | [check: what is on]', btn_label: 'See the timetable', btn_url: 'https://www.ascendanceacademy.com.au', signoff: 'See you in the studio,\nThe Ascendance team' } },
  holidays: { label: 'Holiday workshops', name: 'Holiday workshops', subject: 'Holiday workshops are open for bookings', d: { kicker: 'School holidays', heading: 'Holiday workshops are here', subheading: 'Dance, acro and circus fun for every age', preheader: 'Spots are limited, so book early',
    body: 'Keep the moves going these holidays! Our workshops are a great way to try something new, build skills and have fun with friends.\n\n[check: dates, times and price]',
    highlights_title: 'Workshops', highlights: '[check: Workshop name] | [check: ages, day and time]\n[check: Workshop name] | [check: ages, day and time]',
    callout_title: 'Spots are limited', callout: 'Workshops fill quickly. Book early to save your spot.', btn_label: 'Book a workshop', btn_url: 'https://www.ascendanceacademy.com.au', signoff: 'See you these holidays,\nThe Ascendance team' } },
  showcase: { label: 'Demonstration / showcase', name: 'Demonstration', subject: 'Our demonstration: everything you need to know', d: { kicker: 'Showtime', heading: 'Our demonstration is coming up', subheading: 'A chance to see how far everyone has come', preheader: 'Dates, times and what to bring',
    body: 'We can\'t wait to show you what our students have been working on! Here\'s everything you need to know.',
    dates_title: 'The details', dates: 'Date | [check: date]\nTime | [check: arrival and finish time]\nWhere | [check: venue]\nWhat to wear | [check: costume or uniform]',
    callout_title: 'Please reply by [check: date]', callout: 'Let us know if your child can\'t be there so we can plan the routines.', btn_label: 'Get tickets', btn_url: 'https://www.ascendanceacademy.com.au', signoff: 'With love,\nThe Ascendance team' } },
  welcome: { label: 'Welcome to Ascendance', name: 'Welcome', subject: 'Welcome to Ascendance Academy', d: { kicker: 'Welcome', heading: 'Welcome to the Ascendance family', subheading: 'We\'re so glad you\'re here', preheader: 'Everything you need for your first weeks',
    body: 'Thank you for joining Ascendance Academy. Here are a few things that make life easy as you settle in.',
    highlights_title: 'Good to know', highlights: 'Free make-up classes | Missed a class? Book a make-up in any age-appropriate class.\nFlexible classes | You can change classes when life changes. Just let us know.\nNo terms | We run all year, so there\'s no need to re-enrol each term.\nWhat to wear | Comfy clothes they can move in, hair tied back and a water bottle.',
    btn_label: 'See the timetable', btn_url: 'https://www.ascendanceacademy.com.au', signoff: 'See you in the studio,\nThe Ascendance team' } },
  closure: { label: 'Studio closure', name: 'Studio closure', subject: 'Studio closed on [check: date]', d: { kicker: 'Heads up', heading: 'The studio is closed on [check: date]', preheader: 'Classes are back as normal after that',
    body: 'Just a quick note that the studio will be closed on [check: date] for [check: reason]. Classes are back as normal from [check: date].\n\nMissed a class because of the closure? Book a free make-up in any age-appropriate class.',
    signoff: 'Thank you,\nThe Ascendance team' } },
};
// who: families by status and by the age groups their children are enrolled in
function mailAudience(a) {
  const sup = new Set(MAIL.sup.map(x => x.email.toLowerCase())), seen = new Set(), out = [], skipped = { noemail: 0, unsub: 0, dup: 0 };
  const stats = a.status || [], ages = a.ages || [], only = a.only ? new Set(a.only) : null;
  const famAges = fid => uniq(kids(fid).flatMap(s => S.enrolments.filter(e => e.student_id === s.id && (!e.end_date || e.end_date >= today())).map(e => (S._classes[e.class_id] || {}).age_group)).filter(Boolean));
  for (const f of S.families) {
    if (only ? !only.has(f.id) : (!stats.includes(f.status) || (ages.length && !famAges(f.id).some(g => ages.includes(g))))) continue;
    const em = (f.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { skipped.noemail++; continue; }
    if (sup.has(em)) { skipped.unsub++; continue; }
    if (seen.has(em)) { skipped.dup++; continue; }
    seen.add(em); out.push(f);
  }
  return { fams: out, skipped };
}
const pct = (a, b) => b ? Math.round(a * 100 / b) + '%' : '-';
SCREENS.mail = (id) => {
  if (!MAIL.jobs || Date.now() - MAIL.last > 60000) { if (!MAIL.loading) { MAIL.loading = true; mailLoad().then(() => { MAIL.loading = false; UI.keepScroll = true; draw(); }).catch(e => { MAIL.loading = false; toast(e.message); }); } if (!MAIL.jobs) return head('Family emails', '') + '<p class="muted">Loading…</p>'; }
  if (id === 'unsubscribed') return mailSupView();
  if (id) { const j = MAIL.jobs.find(x => x.id === id); if (!j) return gone('Email', '#/mail', 'See all emails'); return j.status === 'draft' ? mailEditor(j) : mailReport(j); }
  return head('Family emails', 'Branded emails to many families at once, with opens, clicks and unsubscribes. Sent from GHL.', `${may('mail.optouts:read') ? `<a class="btn" href="#/mail/unsubscribed">Unsubscribed (${MAIL.sup.length})</a>` : ''}<button class="btn pri" data-act="mail-new">New email</button>`) +
    `<div class="card"><div class="list">${MAIL.jobs.map(j => { const x = MAIL.stats[j.id] || {};
      return `<a class="item" href="#/mail/${j.id}"><div class="grow"><div class="t">${esc(j.name)} ${st(j.status === 'sending' ? 'sending' : j.status)}</div><div class="s">${esc(j.subject || 'No subject yet')}${j.status === 'draft' ? '' : ` · ${x.sent || 0} of ${j.total} sent · ${pct(x.opened || 0, x.sent)} opened · ${pct(x.clicked || 0, x.sent)} clicked${x.unsubs ? ` · ${x.unsubs} unsubscribed` : ''}`} · ${j.send_at ? (j.status === 'scheduled' ? 'goes ' : 'sent ') + fmtTS(j.send_at) : 'made ' + fmtTS(j.created_at)}</div></div></a>`; }).join('') || '<p class="empty">No family emails yet. Tap <b>New email</b> and start from a ready-made Ascendance template.</p>'}</div></div>`;
};
function mailEditor(j) {
  const d = Object.assign({ mode: 'simple' }, j.design), a = Object.assign({ status: ['active'], ages: [] }, j.audience), aud = mailAudience(a), view = MAIL.view;
  const html = buildEmail(d), canSend = may('mail.send') && !DB.demo && ghlOn();
  const ta = (n, label, rows, ph = '') => field(label, `<textarea name="${n}" rows="${rows}" placeholder="${esc(ph)}" data-mail-f>${esc(d[n] || '')}</textarea>`, 'full');
  const ti = (n, label, ph = '') => field(label, `<input name="${n}" value="${esc(d[n] || '')}" placeholder="${esc(ph)}" data-mail-f>`);
  return head(esc(j.name), may('mail.send') ? 'Draft. Nothing goes until you send it.' : 'Draft. Your permissions don\'t include sending it.', `<a class="btn" data-swap href="#/mail">All emails</a><button class="btn danger" data-act="mail-del" data-id="${j.id}">Delete draft</button>`) +
  `<div class="grid two mail-ed"><div class="stack"><section class="card"><h2>1. The email</h2><form class="form" id="mailForm" data-id="${j.id}">
    ${field('Name (for staff)', `<input name="name" value="${esc(j.name)}" data-mail-f>`)}${field('Subject', `<input name="subject" value="${esc(j.subject)}" placeholder="e.g. Holiday classes are open" data-mail-f>`)}
    <div class="full seg">${[['simple', 'Ascendance template'], ['html', 'My own HTML']].map(([k, l]) => `<button type="button" class="${d.mode === k ? 'on' : ''}" data-act="mail-mode" data-v="${k}">${l}</button>`).join('')}</div>
    ${d.mode === 'html' ? field('Email HTML', `<textarea name="html" rows="14" data-mail-f placeholder="Paste the whole email here. Use {{first}} for the parent's first name.">${esc(d.html || '')}</textarea>`, 'full') :
      `${ti('kicker', 'Small label above the heading', 'e.g. Term news')}${ti('heading', 'Heading', 'e.g. Holiday classes are open')}${ti('subheading', 'Line under the heading')}${ti('preheader', 'Preview text (shows after the subject in the inbox)')}
      ${ti('hero_image', 'Photo under the heading (optional image link)', 'https://')}${ti('hero_alt', 'Photo description', 'e.g. Students on stage')}
      ${ta('body', 'Message (starts with "Hi {first name},". A blank line starts a new paragraph, "- " makes a list, **bold**)', 8)}
      ${ti('highlights_title', 'Highlights heading', 'e.g. This month')}${ta('highlights', 'Highlights, one per line: Title | one line about it (optional)', 4, 'Free make-up classes | Missed a class? Book a make-up.')}
      ${ti('dates_title', 'Dates heading', 'e.g. Key dates')}${ta('dates', 'Dates, one per line: when | what (optional)', 3, 'Sat 6 Dec | End-of-year demonstration')}
      ${ti('callout_title', 'Gold box heading (optional)')}${ta('callout', 'Gold box text (optional)', 2)}${ti('btn_label', 'Button text (optional)', 'e.g. Book now')}${ti('btn_url', 'Button link', 'https://')}${ta('signoff', 'Sign-off', 2, 'See you in the studio,\nThe Ascendance team')}`}
    <p class="muted tiny full">{{first}} becomes each parent's first name. The unsubscribe line goes in at the bottom by itself. No emoji in the subject. Anything in [check: …] must be filled in before it can be sent.</p></form></section>
    <section class="card"><h2>2. Who gets it</h2>${a.only ? `<p>Only the <b>${a.only.length}</b> families chosen when this was made (for example, those who didn't open the first one). <button class="btn sm" data-act="mail-aud-reset">Choose by group instead</button></p>` :
      `<p class="small muted">Families with an email, by family status and by the age groups their children are enrolled in.</p>
      <div class="row wrap">${[['active', 'Members'], ['trial', 'On a class pass'], ['lead', 'Enquiries'], ['past', 'Past families']].map(([k, l]) => `<label class="check"><input type="checkbox" data-mail-aud="status" value="${k}" ${a.status.includes(k) ? 'checked' : ''}> ${l} (${S.families.filter(f => f.status === k).length})</label>`).join('')}</div>
      <div class="row wrap" style="margin-top:8px">${S.age_groups.map(g => `<label class="check"><input type="checkbox" data-mail-aud="ages" value="${g.id}" ${a.ages.includes(g.id) ? 'checked' : ''}> ${esc(g.name)}</label>`).join('')}</div><p class="muted tiny">No age group ticked = every age group.</p>`}
      <div class="kpis" style="margin-top:10px"><div class="kpi"><b>${aud.fams.length}</b><span>families will get it</span></div><div class="kpi"><b>${aud.skipped.noemail}</b><span>no email on file</span></div><div class="kpi"><b>${aud.skipped.unsub}</b><span>unsubscribed</span></div></div></section>
    <section class="card"><h2>3. Check and send</h2><div class="row wrap"><button class="btn" data-act="mail-save" data-id="${j.id}">Save</button><button class="btn" data-act="mail-copy" data-id="${j.id}">Copy HTML for GHL</button>${!DB.demo && ghlOn() ? `<button class="btn" data-act="mail-test" data-id="${j.id}">Send me a test</button>` : ''}</div>
      ${canSend ? `<div class="row wrap" style="margin-top:12px">${field('Send at (blank = now)', `<input type="datetime-local" id="mailAt">`)}<button class="btn pri" data-act="mail-send" data-id="${j.id}" data-n="${aud.fams.length}">Send to ${aud.fams.length} families</button></div>
        <p class="muted tiny">Goes out from GHL in batches every 2 minutes (up to 1,000 a day). You can stop it part way.</p>` : `<p class="muted small" style="margin-top:10px">${DB.demo ? 'The demo never sends.' : !ghlOn() ? 'Connect GHL in Settings first.' : 'Save it and ask the owner to send it.'}</p>`}</section></div>
  <section class="card mail-prev"><div class="row between"><h2 style="margin:0">Preview</h2><div class="seg">${[['desk', 'Computer'], ['phone', 'Phone']].map(([k, l]) => `<button class="${(MAIL.pv || 'desk') === k ? 'on' : ''}" data-act="mail-pv" data-v="${k}">${l}</button>`).join('')}</div></div>
    <div class="muted small" style="margin:8px 0"><b>${esc((j.subject || 'No subject').replace(/\{\{\s*first\s*\}\}/g, 'Jane'))}</b></div>
    <iframe id="mailFrame" sandbox="" style="width:${MAIL.pv === 'phone' ? '375px' : '100%'}" srcdoc="${esc(html.replace(/\{\{\s*first\s*\}\}/g, 'Jane'))}"></iframe></section></div>`;
}
function mailReport(j) {
  if (!MAIL.items || MAIL.items.job !== j.id || Date.now() - MAIL.items.at > 30000) { if (!MAIL.itemsLoading) { MAIL.itemsLoading = true;
    Promise.all([DB.all('mail_items', { eq: { job: j.id } }), DB.all('mail_events', { eq: { job: j.id, kind: 'click' } })]).then(([items, clicks]) => { MAIL.items = { job: j.id, at: Date.now(), items, clicks }; MAIL.itemsLoading = false; UI.keepScroll = true; draw(); }); } }
  const it = (MAIL.items && MAIL.items.job === j.id) ? MAIL.items : { items: [], clicks: [] }, x = MAIL.stats[j.id] || {};
  const links = (j.links || []).map((l, i) => [l, uniq(it.clicks.filter(c => c.link === i).map(c => c.item)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const failed = it.items.filter(i => i.status === 'failed');
  return head(esc(j.name), `${esc(j.subject)} · ${j.status === 'scheduled' ? 'goes ' + fmtTS(j.send_at) : j.status === 'sending' ? 'sending now' : j.status === 'stopped' ? 'stopped' : 'sent ' + fmtTS(j.send_at)}`,
    `<a class="btn" data-swap href="#/mail">All emails</a>${['scheduled', 'sending'].includes(j.status) ? `<button class="btn danger" data-act="mail-stop" data-id="${j.id}">Stop sending</button>` : ''}${j.status === 'done' && x.sent > (x.opened || 0) ? `<button class="btn" data-act="mail-resend" data-id="${j.id}">Resend to ${x.sent - (x.opened || 0)} who didn't open</button>` : ''}`) +
  `<div class="kpis"><div class="kpi"><b>${x.sent || 0} / ${j.total}</b><span>sent</span></div><div class="kpi"><b>${pct(x.opened || 0, x.sent)}</b><span>opened (${x.opened || 0})</span></div><div class="kpi"><b>${pct(x.clicked || 0, x.sent)}</b><span>clicked (${x.clicked || 0})</span></div><div class="kpi"><b>${x.unsubs || 0}</b><span>unsubscribed</span></div><div class="kpi"><b>${x.failed || 0}</b><span>failed</span></div></div>
  <p class="muted tiny">Opens are a guide: some mail apps block the tracking image, and Apple Mail opens everything by itself.</p>
  <div class="grid two"><section class="card"><h2>Top links</h2>${links.length ? `<div class="list">${links.map(([l, n]) => `<div class="item"><div class="grow small" style="word-break:break-all">${esc(l)}</div><b>${n}</b></div>`).join('')}</div>` : '<p class="muted small">No clicks yet.</p>'}</section>
  <section class="card"><h2>Didn't send</h2>${failed.length ? `<div class="list">${failed.slice(0, 100).map(i => `<div class="item"><div class="grow small">${esc(i.email)}<div class="muted tiny">${esc(i.error || '')}</div></div></div>`).join('')}</div>` : '<p class="muted small">None.</p>'}</section></div>
  <section class="card" style="margin-top:14px"><h2>The email</h2><iframe sandbox="" style="width:100%;height:520px" srcdoc="${esc(j.html.replace(/\{\{\s*first\s*\}\}/g, 'Jane'))}"></iframe></section>`;
}
function mailSupView() {
  if (!may('mail.optouts:read')) return head('No access', '') + `<div class="card"><p class="muted" style="margin:0">${NO_PERM}</p></div>`;
  return head('Unsubscribed', 'These emails never get family emails. Families add themselves with the link in every email; staff can add or remove here.', '<a class="btn" data-swap href="#/mail">All emails</a>') +
    `<div class="card"><form class="form" data-form="sup-add">${field('Email', inp('email', '', 'email', 'required'))}${field('Why', inp('why', 'Asked us'))}<div class="full"><button class="btn">Add</button></div></form></div>
    <div class="card" style="margin-top:14px"><div class="list">${MAIL.sup.map(x => `<div class="item"><div class="grow"><div class="t">${esc(x.email)}</div><div class="s">${esc(x.why || '')} · ${fmtTS(x.at)}</div></div><button class="btn sm" data-act="sup-del" data-v="${esc(x.email)}">Remove</button></div>`).join('') || '<p class="empty">Nobody yet.</p>'}</div></div>`;
}
function mailRead() {
  const f = $('#mailForm'); if (!f) return null; const j = MAIL.jobs.find(x => x.id === f.dataset.id), v = data(f);
  const d = Object.assign({}, j.design, { mode: j.design.mode || 'simple' }); ['kicker', 'heading', 'subheading', 'preheader', 'hero_image', 'hero_alt', 'body', 'highlights_title', 'highlights', 'dates_title', 'dates', 'callout_title', 'callout', 'btn_label', 'btn_url', 'signoff', 'html'].forEach(k => { if (k in v) d[k] = v[k]; });
  return { j, name: v.name || j.name, subject: v.subject ?? j.subject, design: d };
}
async function mailSave(quiet) {
  const r = mailRead(); if (!r || !may('mail.drafts|mail.send')) return; const html = buildEmail(r.design);
  if (HAS_EMOJI.test(r.subject)) throw new Error('No emoji in the subject.');
  Object.assign(r.j, { name: r.name, subject: r.subject, design: r.design, html });
  await DB.update('mail_jobs', r.j.id, { name: r.name, subject: r.subject, design: r.design, html, audience: r.j.audience });
  if (!quiet) toast('Saved');
}
Object.assign(ACT, {
  'mail-new': () => modal('New family email', `<p class="muted small">Start from a ready-made Ascendance email, or a blank one. Everything can be changed.</p><div class="list">${[['blank', 'Blank email', 'Just the Ascendance look']].concat(Object.entries(EMAIL_STARTERS).map(([k, x]) => [k, x.label, x.subject])).map(([k, l, sub]) => `<button class="item btn" style="justify-content:flex-start;text-align:left" data-act="mail-start-from" data-v="${k}"><div><b>${esc(l)}</b><div class="muted small">${esc(sub)}</div></div></button>`).join('')}</div>`),
  'mail-start-from': d => guard(async () => { const x = EMAIL_STARTERS[d.v];
    const j = await DB.insert('mail_jobs', { name: (x ? x.name : 'Email') + ' ' + fmtD(today()), subject: x ? x.subject : '', status: 'draft', design: Object.assign({ mode: 'simple', signoff: 'See you in the studio,\nThe Ascendance team' }, x ? x.d : {}), audience: { status: ['active'], ages: [] }, html: '' });
    j.html = buildEmail(j.design); await DB.update('mail_jobs', j.id, { html: j.html }); MAIL.jobs.unshift(j); closeModal(); goTo('#/mail/' + j.id); }),
  'mail-copy': () => guard(async () => { await mailSave(true); const r = mailRead(); const h = buildEmail(r.design).replace(/\{\{\s*first\s*\}\}/g, '{{contact.first_name}}'); await navigator.clipboard.writeText(h); toast('Copied. In GHL: new email, Code editor, paste.'); }),
  'mail-save': () => guard(() => mailSave()),
  'mail-mode': d => guard(async () => { const r = mailRead(); r.j.design = Object.assign(r.design, { mode: d.v }); if (d.v === 'html' && !r.j.design.html) r.j.design.html = buildEmail(Object.assign({}, r.design, { mode: 'simple' })); await mailSave(true); UI.keepScroll = true; draw(); }),
  'mail-pv': d => { MAIL.pv = d.v; UI.keepScroll = true; draw(); },
  'mail-del': d => guard(async () => { if (!confirm('Delete this draft?')) return; await DB.del('mail_jobs', d.id); MAIL.jobs = MAIL.jobs.filter(x => x.id !== d.id); swapTo('#/mail'); }),
  'mail-aud-reset': () => guard(async () => { const r = mailRead(); r.j.audience = { status: ['active'], ages: [] }; await mailSave(true); UI.keepScroll = true; draw(); }),
  'mail-test': (d, b) => guard(async () => { await mailSave(true); b.disabled = true; const r = await DB.fn('ghl', { act: 'mail-test', job: d.id }); b.disabled = false; if (!r.ok) throw new Error(r.error); toast('Test sent to ' + r.to); }),
  'mail-send': (d, b) => guard(async () => {
    await mailSave(true); const j = MAIL.jobs.find(x => x.id === d.id), aud = mailAudience(Object.assign({ status: ['active'], ages: [] }, j.audience)), n = aud.fams.length;
    if (!j.subject.trim()) throw new Error('Add a subject first.');
    const atV = ($('#mailAt') || {}).value, at = atV ? new Date(atV) : null;
    if (!confirm(`Send "${j.subject}" to ${n} families${at ? ' at ' + at.toLocaleString() : ' now'}? This can't be undone once it's gone.`)) return;
    b.disabled = true; const r = await DB.fn('ghl', { act: 'mail-start', job: j.id, families: aud.fams.map(f => f.id), expect: n, send_at: at ? at.toISOString() : null, audience: j.audience });
    b.disabled = false; if (!r.ok) throw new Error(r.error); await mailLoad(); toast(at ? 'Scheduled' : 'Sending: the first batch goes within 2 minutes'); draw();
  }),
  'mail-stop': d => guard(async () => { if (!confirm('Stop sending this email? Families who already got it keep it.')) return; const r = await DB.fn('ghl', { act: 'mail-stop', job: d.id }); if (!r.ok) throw new Error(r.error); await mailLoad(); draw(); }),
  'mail-resend': d => guard(async () => { const sub = prompt('Subject for the resend (leave as is, or try a new one):', (MAIL.jobs.find(x => x.id === d.id) || {}).subject || ''); if (sub === null) return;
    const r = await DB.fn('ghl', { act: 'mail-resend', job: d.id, subject: sub }); if (!r.ok) throw new Error(r.error);
    await DB.update('mail_jobs', r.job, { audience: { only: r.families } }); await mailLoad(); goTo('#/mail/' + r.job); }),
  'sup-del': d => guard(async () => { await DB.del('mail_suppress', { email: d.v }); await mailLoad(); draw(); }),
});
FORMS['sup-add'] = async (f, v) => { await DB.insert('mail_suppress', { email: v.email.trim().toLowerCase(), why: v.why || 'Asked us' }); await mailLoad(); draw(); };
document.addEventListener('input', e => {
  if (e.target.matches('[data-mail-f]')) { clearTimeout(MAIL.pt); MAIL.pt = setTimeout(() => { const r = mailRead(); if (!r) return; const fr = $('#mailFrame'); if (fr) fr.srcdoc = buildEmail(r.design).replace(/\{\{\s*first\s*\}\}/g, 'Jane'); clearTimeout(MAIL.st); MAIL.st = setTimeout(() => mailSave(true).catch(() => {}), 1500); }, 250); }
});
document.addEventListener('change', e => {
  if (e.target.matches('[data-mail-aud]')) { const r = mailRead(); if (!r) return; const k = e.target.dataset.mailAud, a = Object.assign({ status: [], ages: [] }, r.j.audience);
    a[k] = [...document.querySelectorAll(`[data-mail-aud="${k}"]:checked`)].map(x => x.value); r.j.audience = a; mailSave(true).then(() => { UI.keepScroll = true; draw(); }).catch(err => toast(err.message)); }
});

// ---------- installable app (PWA): install button, updates, offline, icon badge ----------
const PWA = { prompt: null, standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, update: null, offline: !navigator.onLine };
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA.prompt = e; if (S.me) { UI.keepScroll = true; draw(); } });
window.addEventListener('appinstalled', () => { PWA.prompt = null; PWA.standalone = true; toast('Ascendance Hub is installed'); if (S.me) draw(); });
window.addEventListener('online', () => { PWA.offline = false; pwaBar(); if (S.me) load().then(draw); });
window.addEventListener('offline', () => { PWA.offline = true; pwaBar(); });
function pwaBar() {
  let el = $('#pwaBar'); const msg = PWA.offline ? 'You\'re offline. Showing what was last loaded; changes need the internet.' : PWA.update ? 'A new version of the hub is ready.' : '';
  if (!msg) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'pwaBar'; el.className = 'pwa-bar'; document.body.appendChild(el); }
  el.innerHTML = esc(msg) + (PWA.update && !PWA.offline ? ' <button class="btn sm pri" data-act="pwa-update">Update now</button>' : '');
}
const installBtn = () => PWA.standalone || DB.demo ? '' : PWA.prompt ? '<button class="btn sm" style="margin-top:8px" data-act="pwa-install">Install app</button>' : isIOS ? '<button class="btn sm" style="margin-top:8px" data-act="pwa-ios">Install app</button>' : '';
Object.assign(ACT, {
  'pwa-install': async () => { if (!PWA.prompt) return; PWA.prompt.prompt(); const r = await PWA.prompt.userChoice; PWA.prompt = null; if (r.outcome !== 'accepted') draw(); },
  'pwa-ios': () => modal('Install on iPhone or iPad', `<ol class="stack" style="padding-left:20px"><li>Open the hub in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><p class="muted small">It opens full screen like an app, with its own icon.</p>`),
  'pwa-hide': () => { localStorage.setItem('pwa-hide', '1'); draw(); },
  'pwa-update': () => { if (PWA.update) PWA.update.postMessage('skip-waiting'); },
});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { PWA.update = w; pwaBar(); } });
    if (reg.waiting && navigator.serviceWorker.controller) { PWA.update = reg.waiting; pwaBar(); }
    reg.addEventListener('updatefound', () => watch(reg.installing));
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
    // a new version took over: load it once. On a first visit there was no old one, so leave what they're typing alone.
    let had = !!navigator.serviceWorker.controller, reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) { had = true; return; } if (!reloaded) { reloaded = true; location.reload(); } });
  }).catch(e => console.warn('service worker', e));
}
// unread Inbox conversations on the app icon (where the device supports it)
function pwaBadge() { if (!('setAppBadge' in navigator)) return; const n = (IN.counts && IN.counts.unread) || 0; (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); }
setInterval(() => { if (S.me && !DB.demo && ghlOn() && route().name !== 'inbox') DB.rpc('inbox_counts', { p_chan: '' }).then(c => { IN.counts = c || {}; pwaBadge(); }).catch(() => {}); }, 120000);

// ---------- Keep in touch: missed classes, first weeks, overdue payments ----------
const CARE_STEPS = [['Week 1', 7], ['Week 4', 28], ['Week 8', 56]];
function lastSeen(s) {
  const hub = S.attendance.filter(a => a.student_id === s.id && a.status !== 'absent').reduce((m, a) => a.date > m ? a.date : m, '');
  const f = fam(s.family_id), first = (s.first || '').toLowerCase();
  const efc = efcFor(f).filter(m => (m.student || '').toLowerCase().split(/\s+/)[0] === first).reduce((m, x) => (x.last_attended || '') > m ? x.last_attended : m, '');
  return hub > efc ? hub : efc;
}
/** The calls to make. Only the lists this person may see, unless the hub itself is asking (all). */
function careLists(all) {
  const t = today(), ck = S.checkins || [];
  const since = (pred, d) => ck.some(c => pred(c) && (c.created_at || '').slice(0, 10) >= d);
  const missing = [];
  S.students.filter(s => s.status === 'active' && !holdOn(s.id, t)).forEach(s => {
    const last = lastSeen(s); if (!last) return;
    const days = openDays(last, t); if (days < 14) return;
    if (since(c => c.kind === 'missing' && c.student_id === s.id, last > addDays(t, -14) ? last : addDays(t, -14))) return;
    missing.push({ s, f: fam(s.family_id), last, days });
  });
  missing.sort((a, b) => a.days - b.days);
  const fresh = [];
  S.families.filter(f => f.status === 'active').forEach(f => {
    const starts = kids(f.id).map(s => (membership(s.id) || {}).start_date).filter(Boolean).sort();
    const start = starts[0]; if (!start || start < addDays(t, -90) || start > t) return;
    const day = Math.round((parse(t) - parse(start)) / 864e5);
    const step = CARE_STEPS.find(([n]) => !ck.some(c => c.kind === 'new' && c.family_id === f.id && c.step === n));
    if (step && day >= step[1]) fresh.push({ f, start, day, step: step[0] });
  });
  fresh.sort((a, b) => b.day - a.day);
  const overdue = [], seen = new Set();
  (S.efc_members || []).filter(owes).forEach(m => {
    const fm = S.families.find(f => [m9(f.mobile), m9(f.mobile2)].includes(m.mobile9));
    const key = fm ? fm.id : m.mobile9 || m.id; if (seen.has(key)) { const o = overdue.find(x => x.key === key); o.amount += Number(m.overdue); o.who.push(m.student); return; }
    if (fm && since(c => c.kind === 'overdue' && c.family_id === fm.id, addDays(t, -7))) return;
    seen.add(key); overdue.push({ key, f: fm, m, amount: Number(m.overdue), who: [m.student] });
  });
  overdue.sort((a, b) => b.amount - a.amount);
  const see = (k, l) => all || may(`care.${k}:read`) ? l : [];
  return { missing: see('missing', missing), fresh: see('fresh', fresh), overdue: see('overdue', overdue) };
}
const contactBtns = (f, extra = '') => !f ? '' : `<div class="acts">${f.mobile ? `<a class="btn sm" href="tel:${esc(f.mobile)}">${icon('phone')} Call</a>` : ''}${ghlOn() && may('inbox.send') && f.mobile ? `<button class="btn sm" data-act="text-family" data-id="${f.id}">${icon('text')} Text</button>` : ''}${extra}</div>`;
SCREENS.care = () => {
  const c = careLists(), first = ['missing', 'fresh', 'overdue'].filter(k => may(`care.${k}:read`)), tab = first.includes(UI.careTab) ? UI.careTab : c[first[0]].length ? first[0] : first.find(k => c[k].length) || first[0];
  const tabs = [['missing', 'Missing classes', c.missing.length], ['fresh', 'New families', c.fresh.length], ['overdue', 'Overdue payments', c.overdue.length]].filter(x => first.includes(x[0]));
  const rows = {
    missing: c.missing.map(({ s, f, last, days }) => `<div class="item stack-m">${avS(s)}<div class="grow"><div class="t"><a href="#/family/${f.id}" style="color:inherit">${esc(sname(s))}</a> ${chip(days + ' days', days >= 28 ? 'err' : 'warn')}</div><div class="s">${esc(fname(f))} · last in class ${fmtD(last)}${activeEnrol(s.id).length ? ' · usually ' + activeEnrol(s.id).map(e => cls(e.class_id)).filter(Boolean).map(x => DAYS[x.day].slice(0, 3) + ' ' + fmtT(x.start_time)).join(', ') : ''}</div></div>${contactBtns(f, `<button class="btn sm pri" data-act="care-log" data-k="missing" data-f="${f.id}" data-s="${s.id}">${icon('check')} Contacted</button>`)}</div>`),
    fresh: c.fresh.map(({ f, start, day, step }) => `<div class="item stack-m"><span class="av">${esc((f.parent_first[0] + (f.parent_last[0] || '')).toUpperCase())}</span><div class="grow"><div class="t"><a href="#/family/${f.id}" style="color:inherit">${esc(fname(f))}</a> ${chip(step + ' check-in', 'brand')}</div><div class="s">${esc(listNames(kids(f.id).map(s => s.first)))} · joined ${fmtD(start)} (${day} days ago)</div></div>${contactBtns(f, `<button class="btn sm pri" data-act="care-log" data-k="new" data-f="${f.id}" data-step="${esc(step)}">${icon('check')} Done</button>`)}</div>`),
    overdue: c.overdue.map(({ f, m, amount, who }) => `<div class="item stack-m"><span class="av" style="background:var(--err-soft);color:var(--err)">$</span><div class="grow"><div class="t">${f ? `<a href="#/family/${f.id}" style="color:inherit">${esc(fname(f))}</a>` : esc(m.parent || m.student || 'Unknown')} ${chip(seePaid() ? money(amount) + ' overdue' : 'Overdue', 'err')} ${f ? '' : chip('Not in the hub')}</div><div class="s">${esc(listNames(uniq(who.filter(Boolean))))}${m.mobile ? ' · ' + esc(m.mobile) : ''}${m.last_attended ? ' · last in class ' + fmtD(m.last_attended) : ''}</div></div>${f ? contactBtns(f, `<button class="btn sm pri" data-act="care-log" data-k="overdue" data-f="${f.id}">${icon('check')} Chased</button>`) : m.mobile ? `<div class="acts"><a class="btn sm" href="tel:${esc(m.mobile)}">${icon('phone')} Call</a></div>` : ''}</div>`)
  }[tab];
  const help = { missing: 'Students who haven\'t been in class for 2 weeks or more (from the roll and EFC). A quick "we miss you" call keeps families. Holds are left out.', fresh: 'New families in their first 90 days. Check in at week 1, week 4 and week 8: how is it going, are the classes right, any questions?', overdue: 'Families EFC shows with an overdue balance. Mark one as chased and it drops off for a week.' }[tab];
  return head('Keep in touch', 'The calls and texts that keep families happy and paying. Work down each list.', `<button class="btn" data-act="script" data-k="${tab}">${icon('phone')} What to say</button>`) +
    `<div class="kpis">${tabs.map(([k, l, n]) => `<a href="javascript:void 0" data-act="care-tab" data-v="${k}" class="kpi ${tab === k ? 'hot' : n ? '' : 'zero'}"><b>${n}</b><span>${l.toLowerCase()}</span></a>`).join('')}</div>
    <div class="tabs">${tabs.map(([k, l, n]) => `<button data-act="care-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l} (${n})</button>`).join('')}</div>
    <p class="muted small" style="margin:-4px 0 12px">${help}</p>
    <div class="card">${rows.length ? `<div class="list">${rows.join('')}</div>` : emptyCard('check', 'All caught up', tab === 'overdue' && !(S.efc_members || []).length ? 'Connect EFC in Settings to see overdue payments here.' : 'Nobody on this list right now.')}</div>`;
};
const emptyCard = (ic, title, sub = '') => `<div class="empty-card">${icon(ic)}<b>${esc(title)}</b>${sub ? `<span class="small">${sub}</span>` : ''}</div>`;
Object.assign(ACT, {
  'go': d => { UI[d.k] = d.v; if (location.hash === d.h) draw(); else goTo(d.h); },
  'show-past': () => { UI.showPast = true; draw(); },
  'go-todo': () => { const el = $('#todo'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  'care-tab': d => { UI.careTab = d.v; draw(); },
  'care-log': d => { const f = fam(d.f), s = d.s && S._students[d.s];
    modal(d.k === 'missing' ? 'Contacted about ' + (s ? s.first : '') : d.k === 'new' ? d.step + ' check-in: ' + fname(f) : 'Payment chased: ' + fname(f),
      `<form class="form" data-form="care-log" data-k="${d.k}" data-f="${d.f}" data-s="${d.s || ''}" data-step="${esc(d.step || '')}">
        ${field('What happened', `<select name="outcome">${(d.k === 'overdue' ? ['Paid or paying now', 'Promised to pay', 'Left a message', 'Texted', 'Needs the owner'] : d.k === 'new' ? ['All going well', 'Has a question or worry', 'Left a message', 'Texted'] : ['Coming back', 'Sick or injured', 'Left a message', 'Texted', 'Wants a hold', 'Might stop']).map(o => opt(o, o)).join('')}</select>`, 'full')}
        ${field('Note (saved on the family)', '<textarea name="note" rows="3" placeholder="Anything to remember"></textarea>', 'full')}
        <div class="full row"><button class="btn pri">Save</button></div></form>`); }
});
FORMS['care-log'] = async (f, v) => {
  const d = f.dataset, label = { missing: 'Missing classes', new: d.step + ' check-in', overdue: 'Overdue payment' }[d.k];
  const row = await DB.insert('checkins', { family_id: d.f, student_id: d.s || null, kind: d.k, step: d.step || null, outcome: v.outcome, note: v.note || null, by: S.me.id });
  S.checkins = (S.checkins || []).concat(row);
  await DB.insert('notes', { family_id: d.f, body: `${label}: ${v.outcome}${v.note ? '. ' + v.note : ''}`, by: S.me.id });
  closeModal(); await refresh(['notes', 'checkins']); toast('Saved');
  if (['Wants a hold', 'Might stop'].includes(v.outcome)) setTimeout(() => ACT[v.outcome === 'Wants a hold' ? 'hold-new' : 'cancel-save'] && confirm(v.outcome === 'Wants a hold' ? 'Set up a hold for them now?' : 'Start a cancellation? (Try a different class time or a hold first.)') && ACT[v.outcome === 'Wants a hold' ? 'hold-new' : 'cancel-save']({ f: d.f }), 300);
};

// ---------- quick search (Ctrl K or /) ----------
const QS = { q: '', i: 0, items: [] };
function qsItems(q) {
  q = q.toLowerCase().trim(); const out = [], dig = q.replace(/\D/g, '');
  const go = (grp, ic, t, s, href, act) => out.push({ grp, ic, t, s, href, act });
  const actions = [['Book a trial', 'trial', null, 'pass-new'], ['Add a family', 'families', null, 'family-new'], ['New hold', 'memberships', null, 'pick-family:hold-new'], ['New cancellation', 'memberships', null, 'pick-family:cancel-save'], ['New plan change', 'memberships', null, 'pick-family:change-new'], ['Add a to-do', 'today', null, 'task-new'], ['Report an incident', 'incidents', null, 'inc-new'], ['Recommend a membership', 'recommend', null, 'pick-family:rm-new'], ['New show or exam', 'events', '#/events', 'ev-new'], ['Ask to run an event', 'ideas', null, 'idea-new:event'], ['Ask to teach a new routine', 'ideas', null, 'idea-new:routine'], ['New family email', 'mail', '#/mail', 'mail-new'], ['Open check-in kiosk', 'kiosk', '#/kiosk']].filter(x => !(x[3] || '').split(':').some(k => NEED[k] && !may(NEED[k])));
  if (!q) {
    actions.slice(0, 6).forEach(([t, ic, h, a]) => go('Quick actions', ic, t, '', h, a));
    NAV.filter(x => x[0] !== 'hd' && canOpen(x[0])).forEach(([k, t]) => go('Go to', k, t, '', '#/' + k));
    return out;
  }
  const words = q.split(/\s+/);
  const famHit = f => { const hay = [fname(f), f.email, ...kids(f.id).map(sname)].join(' ').toLowerCase(); return words.every(w => hay.includes(w)) || (dig.length >= 3 && [f.mobile, f.mobile2].some(m => (m || '').replace(/\D/g, '').includes(dig))); };
  S.families.filter(famHit).sort((a, b) => (a.status === 'past') - (b.status === 'past') || fname(a).localeCompare(fname(b))).slice(0, 8).forEach(f => go('Families', 'families', fname(f), [kids(f.id).map(s => s.first).join(', '), f.mobile, f.status !== 'active' ? f.status : ''].filter(Boolean).join(' · '), '#/family/' + f.id));
  S.classes.filter(c => c.active && words.every(w => [c.name, DAYS[c.day], (S._age[c.age_group] || {}).name, fmtT(c.start_time)].join(' ').toLowerCase().includes(w))).slice(0, 6).forEach(c => go('Classes', 'timetable', `${c.name} · ${DAYS[c.day]} ${fmtT(c.start_time)}`, (S._age[c.age_group] || {}).name || '', `#/class/${c.id}/${nextDate(c.day)}`));
  actions.filter(([t]) => t.toLowerCase().includes(q)).forEach(([t, ic, h, a]) => go('Quick actions', ic, t, '', h, a));
  NAV.filter(x => x[0] !== 'hd' && x[1].toLowerCase().includes(q) && canOpen(x[0])).forEach(([k, t]) => go('Go to', k, t, '', '#/' + k));
  return out;
}
function qsDraw() {
  const box = $('#qs'); if (!box) return; QS.items = qsItems(QS.q); QS.i = Math.min(QS.i, Math.max(0, QS.items.length - 1));
  let g = ''; box.querySelector('.res').innerHTML = QS.items.map((x, i) => (x.grp !== g ? `<div class="grp">${esc(g = x.grp)}</div>` : '') + `<a class="r ${i === QS.i ? 'on' : ''}" data-act="qs-go" data-i="${i}" href="${x.href || 'javascript:void 0'}"><span class="ic">${icon(x.ic)}</span><span class="grow"><div>${esc(x.t)}</div>${x.s ? `<div class="s">${esc(x.s)}</div>` : ''}</span></a>`).join('') || `<p class="muted" style="padding:14px">Nothing matches "${esc(QS.q)}". Try a parent's or child's name, a mobile number or a class.</p>`;
  const on = box.querySelector('.r.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
function qsOpen() {
  if ($('#qs')) return; closeModal(); QS.q = ''; QS.i = 0;
  const m = document.createElement('div'); m.className = 'qs'; m.id = 'qs';
  m.innerHTML = `<div class="box" role="dialog" aria-label="Search"><input id="qsIn" placeholder="Search a family, child, mobile, class or screen…" autocomplete="off" aria-label="Search"><div class="res"></div><div class="foot">↑ ↓ to move · Enter to open · Esc to close</div></div>`;
  m.addEventListener('mousedown', e => { if (e.target === m) qsClose(); });
  document.body.appendChild(m); const inp = $('#qsIn'); inp.focus();
  inp.addEventListener('input', () => { QS.q = inp.value; QS.i = 0; qsDraw(); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); QS.i = Math.min(QS.items.length - 1, QS.i + 1); qsDraw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); QS.i = Math.max(0, QS.i - 1); qsDraw(); }
    else if (e.key === 'Enter') { e.preventDefault(); qsRun(QS.items[QS.i]); }
    else if (e.key === 'Escape') qsClose();
  });
  qsDraw();
}
function qsClose() { const m = $('#qs'); if (m) m.remove(); }
function qsRun(x) {
  if (!x) return; qsClose();
  if (x.href && !x.act) { goTo(x.href); return; }
  if (x.href) goTo(x.href);
  if (x.act) { const [a, then] = x.act.split(':'); setTimeout(() => ACT[a] && ACT[a](then ? { then } : {}), x.href ? 250 : 0); }
}
Object.assign(ACT, {
  'qs-open': () => qsOpen(),
  'qs-go': (d, b, e) => { qsRun(QS.items[+d.i]); },
  'more-open': () => {
    const n = counts(), r = route();
    const m = document.createElement('div'); m.className = 'sheet'; m.id = 'modal';
    m.innerHTML = `<div class="box"><div class="grab"></div><button class="qs-btn" data-act="qs-open" style="margin-bottom:12px">${icon('search')}<span>Search families, classes…</span></button>${navGroups().map(([g, l]) => [g, l.filter(x => !mobNav().includes(x[0]))]).filter(x => x[1].length).map(([g, l]) => `${g ? `<h3 class="more-h">${g}</h3>` : ''}<div class="grid3${g === '' ? ' more-end' : ''}">${l.map(([k, t]) => `<a href="#/${k}" data-act="close-go" data-v="${k}" style="${navOn(r, k) ? 'outline:2px solid var(--brand)' : ''}">${icon(k)}${esc(t)}${n[k] ? `<span class="count">${n[k] > 99 ? '99+' : n[k]}</span>` : ''}</a>`).join('')}</div>`).join('')}
      <div class="row between" style="margin-top:14px"><span class="small muted">${esc(S.me.name)} · ${esc(S.me.role)}</span><span class="row" style="gap:6px"><button class="btn sm" data-act="push-open">Phone alerts</button><button class="btn sm" data-act="pin-mine">My PIN</button>${DB.demo ? '' : '<button class="btn sm" data-act="signout">Sign out</button>'}</span></div><div class="row between" style="margin-top:12px"><span class="small muted">Light or dark</span>${UX.look()}</div></div>`;
    m.addEventListener('mousedown', e => { if (e.target === m) closeModal(); });
    document.body.appendChild(m);
  },
  'close-go': d => { closeModal(); goTo('#/' + d.v); }
});
document.addEventListener('keydown', e => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.target.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (route().name !== 'kiosk') ($('#qs') ? qsClose() : qsOpen()); return; }
  if (e.key === '/' && !typing && !$('#modal') && !$('#qs') && route().name !== 'inbox' && route().name !== 'kiosk') { e.preventDefault(); qsOpen(); }
});

Object.assign(ACT, {
  'ck-key': d => { K.typed = d.k === 'clear' ? '' : d.k === 'del' ? K.typed.slice(0, -1) : (K.typed + d.k).replace(/^\s+/, '').slice(0, 40); const i = $('#kname'); if (i) i.value = K.typed; ckTyped(); },
  'ck-home': () => ckReset(),
  'ck-pick': d => ckGo({ view: 'kid', kid: d.id, all: false }),
  'ck-more': () => ckGo({ all: true }),
  'ck-in': (d, b) => { b.disabled = true; guard(async () => {
    const s = S._students[K.kid], c = cls(d.c), reg = roster(c.id, today()).find(r => r.s.id === s.id);
    if (!ckHere(s.id, c.id)) await markAttendance(s.id, c.id, today(), 'present', reg ? reg.kind : s.status === 'trial' ? 'pass' : 'makeup');
    await load(['attendance', 'makeups']); ckGo({ view: 'thanks', msg: `You're checked in to ${c.name}, ${fmtT(c.start_time)}.` }); }); },
  'ck-clock': d => ckGo({ ...ckClean(), view: 'clock', staff: d.id, boss: !!d.boss, pick: d.boss && !ckOn(K.board.people.find(p => p.id === d.id) || {}) ? 'extra' : '' }),
  'ck-set': d => ckGo({ [d.k]: d.v, pin: '', err: '' }),
  'ck-pad': d => ckDigit(d.k),
  'ck-send': () => ckSend(),
  'ck-staff': () => { const set = String(S.studio.kiosk_pin || '').trim(); if (!set) ckBoard(true); ckGo({ ...ckClean(), view: set ? 'gate' : 'staff' }); }
});

// ---------- kiosk lock: children can't leave the check-in screen ----------
// (the lock itself is in onScreen and navStart: back stays here, and the installed app opens here again until staff leave with the PIN)
Object.assign(ACT, {
  'kiosk-exit': () => {
    const pin = String(S.studio.kiosk_pin || '').trim();
    if (pin && K.view !== 'staff') { const v = prompt('Staff PIN to leave check-in'); if (v === null) return; if (v.trim() !== pin) { toast('Wrong PIN'); return; } }
    else if (!pin && !confirm('Leave the check-in screen? (Set a staff PIN in Settings → Studio so children can\'t.)')) return;
    sessionStorage.removeItem('kiosk-lock'); try { localStorage.removeItem('kiosk-lock'); } catch (e) {} swapTo('#/today');
  }
});

// ---------- Concerts, exams & competitions ----------
const EV_KIND = { concert: 'Concert / showcase', exam: 'Exam', competition: 'Competition', workshop: 'Workshop / holidays', other: 'Other', camp: 'Holiday camp', demo: 'Demo day', party: 'Party', pno: "Parents' Night Out" };
const COSTUME = [['to_order', 'To order'], ['ordered', 'Ordered'], ['arrived', 'Arrived'], ['handed_out', 'Handed out'], ['none', 'No costume']];
const RESULTS = ['', 'Passed', 'Merit', 'Distinction', 'Not yet'];
const passedRes = r => ['Passed', 'Merit', 'Distinction'].includes(r);
const evEntries = id => (S.event_entries || []).filter(x => x.event_id === id);
const evGroups = id => (S.event_groups || []).filter(x => x.event_id === id).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
function evStats(id) {
  const es = evEntries(id), gs = Object.fromEntries(evGroups(id).map(g => [g.id, g]));
  return { kids: uniq(es.map(e => e.student_id)).length, toOrder: es.filter(e => e.costume_status === 'to_order').length, noSize: es.filter(e => e.costume_status !== 'none' && !e.size && (gs[e.group_id] || {}).costume).length,
    unpaid: es.filter(e => !e.paid && hasFee(gs[e.group_id] || {})), owed: !(seeBiz() && seePrices()) ? 0 : es.filter(e => !e.paid).reduce((a, e) => a + Number((gs[e.group_id] || {}).fee || 0), 0) };
}
// students who have every star in a level and no passing exam result for it yet
function examReady() {
  const has = new Set(S.student_skills.map(x => x.student_id + ':' + x.skill_id)), out = [];
  const passed = new Set((S.event_entries || []).filter(e => passedRes(e.result)).map(e => { const g = (S.event_groups || []).find(g => g.id === e.group_id) || {}; return e.student_id + ':' + g.discipline + ':' + g.level; }));
  const entered = new Set((S.event_entries || []).filter(e => !e.result).map(e => { const g = (S.event_groups || []).find(g => g.id === e.group_id) || {}; return e.student_id + ':' + g.discipline + ':' + g.level; }));
  uniq(S.skills.map(k => k.discipline)).forEach(disc => {
    const sk = S.skills.filter(k => k.discipline === disc), levels = uniq(sk.map(k => k.level));
    S.students.filter(s => s.status === 'active').forEach(s => levels.forEach(l => {
      const ks = sk.filter(k => k.level === l); if (!ks.length || !ks.every(k => has.has(s.id + ':' + k.id))) return;
      const key = s.id + ':' + disc + ':' + l; if (passed.has(key)) return;
      out.push({ s, disc, level: l, entered: entered.has(key) });
    }));
  });
  return out;
}
// ---------- the event planner (30 Dec 2026, Tate): the list, and one screen per event ----------
// Amounts need "See prices" (0070). Whether something is paid shows to everyone who works with the event.
const EV_SHOW = ['concert', 'exam', 'competition', 'other']; // these have routines or levels; every other kind has days families book
const isShow = e => EV_SHOW.includes(e.kind);
const evSess = e => evGroups(e.id).filter(g => !isShow(e) || g.date).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.start_time || '').localeCompare(b.start_time || '') || a.sort - b.sort);
const evParts = e => isShow(e) ? evGroups(e.id).filter(g => !g.date) : [];
const evEnd = e => e.end_date || e.date || '';
const evHeld = gid => (S.event_bookings || []).filter(b => b.group_id === gid && b.status === 'pending' && (b.held_until || b.created_at || '') > new Date().toISOString() && !(S.event_entries || []).some(x => x.group_id === gid && x.student_id === b.student_id));
const evIn = gid => (S.event_entries || []).filter(x => x.group_id === gid);
const evTimes = g => g.start_time ? fmtT(g.start_time) + (g.end_time ? ' to ' + fmtT(g.end_time) : '') : '';
const evAgo = d => { const n = Math.round((parse(d) - parse(today())) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n < 0 ? `${-n} days ago` : n < 14 ? `In ${n} days` : `In ${Math.round(n / 7)} weeks`; };
const evDates = e => !e.date ? 'No date yet' : evEnd(e) > e.date ? `${fmtD(e.date)} to ${fmtD(evEnd(e))}` : fmtD(e.date);
const evState = e => e.status === 'done' ? ['Finished', ''] : ({ draft: ['Draft', ''], review: ['Waiting for approval', 'warn'], live: ['Bookings open', 'ok'], closed: ['Bookings closed', ''] })[e.pack] || null;
const stub = (d, cls = '') => d ? `<span class="stub ${cls}" aria-hidden="true"><i>${DAYS[dow(d)].slice(0, 3)}</i><b>${parse(d).getDate()}</b><i>${MONTHS[parse(d).getMonth()].slice(0, 3)}</i></span>` : `<span class="stub none ${cls}" aria-hidden="true"><i>No</i><b>?</b><i>date</i></span>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, kidsN = n => n === 1 ? '1 child' : n + ' children';
const fill = (n, cap) => cap ? `<span class="ev-fill ${n >= cap ? 'full' : n >= cap * .8 ? 'near' : ''}"><i style="width:${Math.min(100, Math.round(100 * n / cap))}%"></i></span>` : '';
// the to-do lists come in when an events screen first opens
let evTodoAsk = 0;
function evTodos(id) {
  if (!S.event_todos && !evTodoAsk) { evTodoAsk = 1; DB.all('event_todos').then(r => { S.event_todos = r; }, () => { S.event_todos = []; }).then(() => { if (['events', 'eventpack'].includes(route().name) && !$('#modal')) { UI.keepScroll = true; draw(); } }); }
  return (S.event_todos || []).filter(t => !id || t.event_id === id).sort((a, b) => !!a.done_at - !!b.done_at || (a.due || '9').localeCompare(b.due || '9') || a.sort - b.sort);
}
function todoRow(t, showEvent) {
  const late = !t.done_at && t.due && t.due < today(), ev = showEvent && (S.events || []).find(e => e.id === t.event_id), ed = may('events.list');
  return `<li class="${t.done_at ? 'done' : ''}"><label class="check"><input type="checkbox" data-act="evt-done" data-id="${t.id}" ${t.done_at ? 'checked' : ''} ${ed ? '' : 'disabled'}><span>${esc(t.title)}${ev ? `<small>${esc(ev.name)}</small>` : ''}</span></label>
    <span class="ev-due ${late ? 'late' : ''}">${t.done_at ? esc(staffNm2(t.done_by)) : [t.who ? esc(staffNm2(t.who)) : '', t.due ? fmtD(t.due) : ''].filter(Boolean).join(', ')}</span>${showEvent || !ed ? '' : `<button class="x" data-act="evt-del" data-id="${t.id}" aria-label="Remove ${esc(t.title)}">×</button>`}</li>`;
}
const EV_FILTER = [['all', 'All', () => true], ['camps', 'Camps and workshops', e => !isShow(e)], ['shows', 'Shows and competitions', e => ['concert', 'competition', 'other'].includes(e.kind)], ['exams', 'Exams', e => e.kind === 'exam']];
SCREENS.events = (id) => {
  if (id) return eventView(id);
  const t = today(), f = EV_FILTER.find(x => x[0] === UI.evF) || EV_FILTER[0], past = e => e.status === 'done' || (evEnd(e) && evEnd(e) < t);
  const all = (S.events || []).slice().sort((a, b) => (a.date || '9').localeCompare(b.date || '9')), evs = all.filter(f[2]), on = evs.filter(e => !past(e)), old = evs.filter(past).reverse();
  const row = e => { const x = evStats(e.id), ses = evSess(e), n = ses.reduce((a, g) => a + evIn(g.id).length + evHeld(g.id).length, 0), cap = ses.length && ses.every(g => g.capacity) ? ses.reduce((a, g) => a + g.capacity, 0) : 0, s = evState(e), need = [];
    if (!past(e)) { if (x.toOrder) need.push(plural(x.toOrder, 'costume') + ' to order'); if (x.unpaid.length) need.push(x.unpaid.length + ' not paid'); }
    return `<a class="ev-row" href="#/events/${e.id}">${stub(e.date)}<span class="ev-main"><b>${esc(e.name)}</b><small>${[EV_KIND[e.kind], evEnd(e) > e.date ? evDates(e) : '', /resolution d/i.test(e.venue || '') ? '' : e.venue].filter(Boolean).map(esc).join(' · ')}</small>${need.length ? `<small class="need">${need.join(', ')}</small>` : ''}</span>
      <span class="ev-side">${cap ? `<span class="ev-n"><b>${n}</b> of ${cap} places</span>${fill(n, cap)}` : `<span class="ev-n"><b>${x.kids}</b> ${x.kids === 1 ? 'child' : 'children'}</span>`}</span>
      <span class="ev-st">${s ? chip(s[0], s[1]) : ''}<small>${!e.date || past(e) ? '' : e.date < t ? 'On now' : evAgo(e.date)}</small></span></a>`; };
  const months = uniq(on.map(e => (e.date || '').slice(0, 7)));
  const wait = may('events.approve') ? all.filter(e => e.pack === 'review') : [], due = evTodos().filter(x => !x.done_at && x.due && x.due <= addDays(t, 14) && all.some(e => e.id === x.event_id && e.status !== 'done')).slice(0, 8);
  const ready = f[0] === 'all' || f[0] === 'exams' ? examReady().filter(r => !r.entered) : [];
  const side = (wait.length ? `<section class="card"><h2>Waiting for your approval</h2><div class="list">${wait.map(e => `<a class="item ev-link" href="#/eventpack/${e.id}"><span class="grow"><span class="t">${esc(e.name)}</span><span class="s">${esc(evDates(e))}</span></span>${icon('chev')}</a>`).join('')}</div></section>` : '') +
    (due.length ? `<section class="card"><h2>To do in the next two weeks</h2><ul class="ev-todo">${due.map(x => todoRow(x, true)).join('')}</ul></section>` : '') +
    (ready.length ? `<section class="card"><h2>Ready for an exam</h2><p class="muted small" style="margin:-6px 0 6px">Every star in the level, not entered yet</p><div class="list">${ready.slice(0, 30).map(r => `<div class="item"><div class="grow"><div class="t"><a href="#/family/${r.s.family_id}" style="color:inherit">${esc(sname(r.s))}</a></div><div class="s">${esc(r.disc[0].toUpperCase() + r.disc.slice(1) + ' ' + r.level)}</div></div><button class="btn sm" data-act="ev-enter-exam" data-s="${r.s.id}" data-d="${esc(r.disc)}" data-l="${esc(r.level)}">Enter</button></div>`).join('')}</div></section>` : '');
  return head('Events', on.length ? `${on.length} coming up` : 'Camps, workshops, shows and exams', `<button class="btn pri" data-act="evb-open">${icon('plus')} New event</button>`) +
    `<div class="seg ev-filter">${EV_FILTER.map(x => `<button data-act="ev-filter" data-v="${x[0]}" class="${x === f ? 'on' : ''}" aria-pressed="${x === f}">${x[1]}</button>`).join('')}</div>
    <div class="ev-cols ${side ? '' : 'one'}"><div>${on.length ? months.map(m => `<h2 class="ev-mon">${m ? MONTHS[Number(m.slice(5)) - 1] + (m.slice(0, 4) !== t.slice(0, 4) ? ' ' + m.slice(0, 4) : '') : 'No date yet'}</h2><div class="ev-list">${on.filter(e => (e.date || '').slice(0, 7) === m).map(row).join('')}</div>`).join('')
      : `<div class="card">${emptyCard('events', all.length ? 'Nothing coming up here' : 'No events yet', 'Tap New event to plan a camp, a show or an exam.')}</div>`}
      ${old.length ? `<details class="ev-old" ${UI.evOld ? 'open' : ''}><summary data-act="ev-old">Finished (${old.length})</summary><div class="ev-list">${old.slice(0, 40).map(row).join('')}</div></details>` : ''}</div>
    ${side ? `<aside>${side}</aside>` : ''}</div>`;
};

// ---- one event
const evDay = (e, ses) => ses.find(g => g.id === UI.evDay) || ses.find(g => g.date === today()) || ses.find(g => (g.date || '') > today()) || ses[0];
function evCal(e, ses, sel) { // only the weeks the event runs in
  const ds = ses.map(g => g.date), weeks = uniq(ds.map(d => addDays(d, -dow(d)))), wkend = ds.some(d => dow(d) > 4), cols = wkend ? 7 : 5; let mon = '';
  return `<div class="ev-cal" style="--cols:${cols}">${DAYS.slice(0, cols).map(d => `<span class="wd">${d.slice(0, 3)}</span>`).join('')}${weeks.map(w => Array.from({ length: cols }, (_, i) => { const d = addDays(w, i), gs = ses.filter(g => g.date === d), nm = parse(d).getDate() + (d.slice(0, 7) !== mon ? ' ' + MONTHS[parse(d).getMonth()].slice(0, 3) : ''); mon = d.slice(0, 7);
    if (!gs.length) return `<span class="off"><i>${nm}</i></span>`;
    return `<span class="cell">${gs.map(g => { const n = evIn(g.id).length + evHeld(g.id).length, th = g.name !== fmtD(g.date) && g.name !== e.name ? g.name : ''; return `<button id="evd-${g.id}" data-act="ev-day" data-g="${g.id}" class="${g === sel ? 'on' : ''} ${d < today() ? 'past' : ''}" aria-pressed="${g === sel}" aria-label="${esc(fmtLong(d))}, ${n} booked"><i>${nm}${d === today() ? '<em>Today</em>' : ''}</i>${th ? `<span>${esc(th)}</span>` : gs.length > 1 ? `<span>${fmtT(g.start_time)}</span>` : ''}<b>${n}${g.capacity ? `<small> of ${g.capacity}</small>` : ''}</b>${fill(n, g.capacity)}</button>`; }).join('')}</span>`; }).join('')).join('')}</div>`;
}
const evKid = (en, g) => { const s = S._students[en.student_id] || {}, f = fam(s.family_id), b = (S.event_bookings || []).find(x => x.group_id === g.id && x.student_id === en.student_id && x.status !== 'cancelled'), med = s.medical || (b && b.medical) || '', day = g.date === today(), ed = may('events.students'), hm = ts => { const d = new Date(ts); return fmtT(p2(d.getHours()) + ':' + p2(d.getMinutes())); };
  return `<div class="ev-kid ${en.out_at ? 'gone' : en.in_at ? 'here' : ''}"><button class="who" data-act="ev-kid" data-id="${en.id}"><b>${esc(sname(s))}</b><small>${[b && b.child_age ? 'Age ' + b.child_age : yearLabel(s.school_year), fname(f)].filter(Boolean).map(esc).join(' · ')}</small>${med ? `<small class="med">${esc(med)}</small>` : ''}</button>
    <span class="tags">${s.media_ok ? '' : photoChip(s)}${!en.paid && hasFee(g) ? chip('Not paid', 'err') : ''}</span>
    ${en.out_at ? `<span class="tm">Left ${hm(en.out_at)}${en.out_to ? `<small>with ${esc(en.out_to)}</small>` : ''}</span>` : en.in_at ? `<span class="tm">In ${hm(en.in_at)}</span>${ed ? `<button class="btn sm" data-act="ev-out" data-id="${en.id}">Sign out</button>` : ''}` : day && ed ? `<button class="btn sm pri" data-act="ev-in" data-id="${en.id}">Sign in</button>` : ''}</div>`; };
function evPanel(e, g, who) {
  if (!g) return '';
  const es = evIn(g.id).sort((a, b) => !!a.out_at - !!b.out_at || sname(S._students[a.student_id]).localeCompare(sname(S._students[b.student_id]))), held = evHeld(g.id), ins = es.filter(x => x.in_at).length, outs = es.filter(x => x.out_at).length, need = Math.max(2, Math.ceil(es.length / 10));
  const sh = g.date && may('roster.shifts:read') ? (S.shifts || []).filter(x => x.date === g.date) : null, canEdit = e.pack !== 'live' || may('events.approve');
  return `<section class="card ev-panel"><div class="ev-ph">${stub(g.date)}<div class="grow"><h2>${esc(g.date && g.name === fmtD(g.date) ? DAYS[dow(g.date)] : g.name)}</h2><p>${[evTimes(g), seePrices() && g.fee != null ? (Number(g.fee) ? money(g.fee) + ' each' : 'Free') : ''].filter(Boolean).join(' · ')}</p></div><button class="btn sm" data-act="ev-day-edit" data-g="${g.id}" ${canEdit ? '' : 'hidden'}>Edit day</button></div>
    <div class="ev-count"><b>${es.length}</b> booked${g.capacity ? ` of ${g.capacity}` : ''}${held.length ? `, ${held.length} paying now` : ''}${g.date === today() || ins ? `<span>${ins - outs} here now, ${outs} gone home</span>` : ''}</div>${fill(es.length + held.length, g.capacity)}
    ${sh ? `<p class="small ev-staff">${sh.length ? `<b>On that day:</b> ${uniq(sh.map(x => esc(staffNm2(x.staff_id)))).join(', ')}` : 'Nobody is rostered that day yet.'}<br><span class="muted">Plan for ${need} staff (1 for every 10 children).</span></p>` : ''}
    <div class="row ev-tools"><button class="btn sm" data-act="ev-add-kid" data-g="${g.id}">${icon('plus')} Add a child</button>${who && es.length ? `<button class="btn sm" data-act="ev-roll" data-g="${g.id}">Print the roll</button>` : ''}</div>
    ${!who ? '' : es.length ? `<div class="ev-kids">${es.map(x => evKid(x, g)).join('')}</div>` : `<p class="empty">Nobody is booked yet.${e.pack === 'live' ? ' Bookings are open.' : ''}</p>`}</section>`;
}
// everyone booked, family by family: which days, and what is still owed
function evFamilies(e, ses) {
  const gs = Object.fromEntries(ses.map(g => [g.id, g])), by = {}, see = seePrices();
  evEntries(e.id).filter(x => gs[x.group_id]).forEach(x => { const s = S._students[x.student_id]; if (s) (by[s.family_id] = by[s.family_id] || []).push(x); });
  const day = g => g.date ? fmtD(g.date) : g.name, rows = Object.entries(by).sort((a, b) => fname(fam(a[0])).localeCompare(fname(fam(b[0]))));
  const pend = (S.event_bookings || []).filter(b => b.event_id === e.id && b.status === 'pending' && gs[b.group_id] && !evIn(b.group_id).some(x => x.student_id === b.student_id));
  return (pend.length ? `<section class="card ev-pend"><h2>Started, but didn't pay</h2><p class="muted small">Their place is only kept while they are on the payment page.</p><div class="list">${pend.map(b => `<div class="item stack-m"><div class="grow"><div class="t">${esc(b.child_first)} ${esc(b.child_last)}</div><div class="s">${esc(day(gs[b.group_id]))} · ${esc(b.parent_first)} ${esc(b.parent_last)}</div></div><div class="acts">${b.mobile ? `<a class="btn sm" href="tel:${esc(b.mobile)}">${icon('phone')} Call</a>` : ''}${(b.held_until || '') > new Date().toISOString() ? chip('Paying now', 'warn') : may('events.students') ? `<button class="btn sm" data-act="ev-pend-off" data-id="${b.id}">Remove</button>` : ''}</div></div>`).join('')}</div></section>` : '') +
    `<section class="card">${rows.length ? `<div class="list">${rows.map(([fid, xs]) => { const f = fam(fid), owe = see ? xs.filter(x => !x.paid).reduce((a, x) => a + Number(gs[x.group_id].fee || 0), 0) : 0, un = xs.filter(x => !x.paid && hasFee(gs[x.group_id]));
      return `<div class="item stack-m top"><div class="grow"><div class="t"><a href="#/family/${fid}" style="color:inherit">${esc(fname(f))}</a> ${un.length ? chip(see ? money(owe) + ' to pay' : 'Not paid', 'err') : xs.some(x => hasFee(gs[x.group_id])) ? chip('Paid', 'ok') : ''}</div>${uniq(xs.map(x => x.student_id)).map(sid => `<div class="s"><b>${esc((S._students[sid] || {}).first)}</b> ${xs.filter(x => x.student_id === sid).map(x => gs[x.group_id]).sort((a, b) => (a.date || '').localeCompare(b.date || '')).map(g => esc(day(g))).join(', ')}</div>`).join('')}</div>${contactBtns(f, un.length ? `<button class="btn sm pri" data-act="ev-paid" data-ids="${un.map(x => x.id).join(',')}">Mark paid</button>` : '')}</div>`; }).join('')}</div>` : emptyCard('families', 'No families booked yet', e.pack === 'live' ? 'Copy the booking link and send it out.' : '')}</section>`;
}
let evTick = 0;
function eventView(id, openTab) {
  const e = (S.events || []).find(x => x.id === id); if (!e) return gone('Event', '#/events', 'See all events');
  const who = may('events.students:read'), edS = may('events.students') ? '' : 'disabled', edF = may('events.fees') ? '' : 'disabled', cards = may('events.cards:read|events.cards_approve'), see = seePrices(), biz = see && seeBiz();
  if (UI.evAt !== id) { UI.evAt = id; UI.evTab = ''; UI.evDay = ''; UI.evPart = ''; }
  const ses = evSess(e), gs = evParts(e), es = evEntries(id), x = evStats(id), exam = e.kind === 'exam', show = isShow(e), left = evTodos(id).filter(t => !t.done_at).length, fams = who && may('events.bookings:read');
  const TABS = [...(show ? [['groups', exam ? 'Levels' : 'Routines'], ...(exam || !who ? [] : [['run', 'Run sheet'], ['order', 'Costumes']]), ...(who ? [['money', 'Not paid']] : [])] : []), ...(ses.length || !show ? [['days', ses.length > 1 ? 'Days' : show ? 'Bookings' : 'The day']] : []), ...(fams && ses.length ? [['fams', 'Families']] : []), ...(e.slug ? [['promo', 'Page and messages']] : []), ['todo', 'To do' + (left ? ` (${left})` : '')]];
  const want = openTab || UI.evTab, tab = TABS.some(t => t[0] === want) ? want : TABS[0][0]; if (openTab) UI.evTab = openTab;
  const tally = g => { const n = {}; es.filter(en => en.group_id === g.id && en.costume_status !== 'none').forEach(en => { const k = en.size || 'No size yet'; n[k] = (n[k] || 0) + 1; }); return Object.entries(n).sort().map(([k, v]) => `${v} × ${esc(k)}`).join(', ') || 'Nobody yet'; };
  const entryRow = (en, g) => { const s = S._students[en.student_id] || {}, f = fam(s.family_id);
    return `<tr><td><a href="#/family/${s.family_id}"><b>${esc(sname(s))}</b></a>${s.media_ok ? '' : ' ' + photoChip(s)}${s.medical ? ' ' + chip('Medical', 'warn') : ''}<div class="muted tiny">${esc(fname(f))}</div></td>
      ${exam ? '' : `<td><input class="mini" value="${esc(en.size || '')}" placeholder="Size" data-ev-f="size" ${edS} data-id="${en.id}" list="sizes" aria-label="Size"></td><td><select class="mini" data-ev-f="costume_status" ${edS} data-id="${en.id}" aria-label="Costume">${COSTUME.map(([k, l]) => opt(k, l, en.costume_status)).join('')}</select></td>`}
      <td><label class="check"><input type="checkbox" data-ev-f="paid" ${edF} data-id="${en.id}" ${en.paid ? 'checked' : ''}> ${g.fee && see ? money(g.fee) : 'Paid'}</label></td>
      ${exam ? `<td><select class="mini" data-ev-f="result" ${edS} data-id="${en.id}" aria-label="Result">${RESULTS.map(r => opt(r, r || 'No result', en.result || '')).join('')}</select></td>` : ''}
      ${exam && cards ? `<td>${rcCell(en)}</td>` : ''}
      <td><button class="btn sm" data-act="ev-entry-del" data-id="${en.id}" aria-label="Remove ${esc(s.first)}">Remove</button></td></tr>`; };
  const groupsHtml = () => gs.map(g => { const rows = es.filter(en => en.group_id === g.id).sort((a, b) => sname(S._students[a.student_id]).localeCompare(sname(S._students[b.student_id]))); const c = g.class_id && cls(g.class_id);
    return `<section class="card"><div class="sec-title"><div><h2>${esc(g.name)}</h2><div class="muted small">${[c ? esc(classLabel(c)) : '', g.costume ? esc(g.costume) : '', !hasFee(g) ? 'No fee' : see ? money(g.fee) + ' each' : 'Has a fee'].filter(Boolean).join(' · ')}</div></div><div class="acts"><button class="btn sm" data-act="ev-add-kid" data-g="${g.id}">${icon('plus')} Student</button>${c ? `<button class="btn sm" data-act="ev-fill" data-g="${g.id}" title="Add everyone in ${esc(c.name)}">Add whole class</button>` : ''}<button class="btn sm" data-act="ev-group-edit" data-g="${g.id}">Edit</button></div></div>
      ${!who ? `<p class="empty">${plural(rows.length, 'student')}</p>` : rows.length ? `<div class="tbl-wrap"><table class="tbl entries"><thead><tr><th>Student</th>${exam ? '' : '<th>Size</th><th>Costume</th>'}<th>Paid</th>${exam ? `<th>Result</th>${cards ? '<th>Report card</th>' : ''}` : ''}<th></th></tr></thead><tbody>${rows.map(en => entryRow(en, g)).join('')}</tbody></table></div>${exam ? '' : `<p class="muted small" style="margin:8px 0 0"><b>To order:</b> ${tally(g)}</p>`}` : '<p class="empty">No students yet.</p>'}</section>`; }).join('');
  const order = () => gs.filter(g => g.costume).map(g => `<div class="item"><div class="grow"><div class="t">${esc(g.costume)}</div><div class="s">${esc(g.name)}</div></div><div class="small" style="text-align:right">${tally(g)}<div class="muted tiny">${es.filter(en => en.group_id === g.id && en.costume_status === 'to_order').length} to order, ${es.filter(en => en.group_id === g.id && en.costume_status === 'arrived').length} to hand out</div></div></div>`).join('');
  const facts = [who ? `<span><b>${x.kids}</b> ${x.kids === 1 ? 'child' : 'children'}</span>` : '', exam ? `<span><b>${es.filter(en => passedRes(en.result)).length}</b> passed</span>` : '', show && !exam && x.toOrder ? `<button data-act="ev-tab" data-v="order"><b>${x.toOrder}</b> costumes to order</button>` : '', show && !exam && x.noSize ? `<span><b>${x.noSize}</b> sizes missing</span>` : '',
    who && x.unpaid.length ? `<button data-act="ev-tab" data-v="${show ? 'money' : 'fams'}"><b>${biz ? money(x.owed) : x.unpaid.length}</b> ${biz ? 'still to pay' : 'not paid'}</button>` : '', biz && seePaid() && may('events.fees') && es.length ? `<span><b>${money(es.filter(en => en.paid).reduce((a, en) => a + Number((S.event_groups.find(g => g.id === en.group_id) || {}).fee || 0), 0))}</b> paid</span>` : ''].filter(Boolean);
  const s = evState(e), live = e.pack === 'live', appr = may('events.approve'), noPrice = (e.details || {}).price_unset;
  const yes = w => `<button class="btn pri" data-act="evp-approve" data-id="${id}" ${noPrice ? 'disabled title="Set the price first"' : ''}>${w}</button>`, wait = e.pack === 'review' || e.pack === 'draft', boss = evLooker();
  const main = appr && e.pack === 'review' ? `<button class="btn" data-act="evp-back" data-id="${id}">Send back</button>` + yes(e.slug ? 'Approve and open bookings' : 'Approve') : appr && e.pack === 'closed' && e.status !== 'done' ? yes('Open bookings again') : e.pack === 'draft' ? (appr ? yes(e.slug ? 'Open bookings' : 'Approve') : may('events.build') ? `<button class="btn pri" data-act="evp-send" data-id="${id}">Send for approval</button>` : '') : live ? `<button class="btn pri" data-act="copy-text" data-v="${esc(eventUrl(e))}">Copy booking link</button>` : '';
  const who2 = esc(boss ? boss.name.split(' ')[0] : 'An owner'), note = e.pack === 'draft' && e.back_note ? `<b>Sent back. What to change:</b> ${esc(e.back_note)}` : e.pack === 'draft' && !appr && may('events.build') ? `Not sent yet. Check ${e.slug ? 'the page, texts, times and price' : 'the dates and details'}, then send it for approval.` : e.pack === 'review' ? appr ? e.made_by && e.made_by !== S.me.id ? `${esc(staffNm2(e.made_by))} built this. Look it over, then approve it or send it back.` : '' : `${who2} has this to look at. ${e.slug ? 'Bookings open once it\'s approved.' : 'You\'ll get a to-do when it\'s answered.'}` : '';
  // on the day, sign-ins from other phones and tablets show up by themselves
  clearInterval(evTick); if (tab === 'days' && ses.some(g => g.date === today()) && !DB.demo) evTick = setInterval(() => { if (route().args[0] !== id) return clearInterval(evTick); if (document.visibilityState === 'visible' && !$('#modal') && !$('#qs')) load(['event_entries']).then(() => { if (!$('#modal') && route().args[0] === id) { UI.keepScroll = true; draw(); } }).catch(() => {}); }, 30000);
  const unpaid = x.unpaid.filter(en => gs.some(g => g.id === en.group_id)), sel = evDay(e, ses);
  return `<div class="ev-hd">${stub(e.date, 'big')}<div class="grow"><h1>${esc(e.name)} ${s ? chip(s[0], s[1]) : ''}</h1><p>${[EV_KIND[e.kind], evDates(e), show && (e.details || {}).times, e.venue].filter(Boolean).map(esc).join(' · ')}</p>${facts.length ? `<div class="ev-facts">${facts.join('')}</div>` : ''}</div>
      <div class="row ev-acts"><a class="btn" data-swap href="#/events">‹ All events</a>${exam && canOpen('grading') ? `<a class="btn" href="#/grading/${id}">Get ready</a>` : ''}${!live || appr ? `<button class="btn" data-act="ev-edit" data-id="${id}">Edit</button>` : ''}${main}</div></div>
    ${noPrice ? `<div class="ev-note">This event has no price yet. ${see && may('events.build') ? 'Tap Edit to set it before bookings open.' : 'Someone who can see prices needs to set it before bookings open.'}</div>` : ''}${note && wait ? `<div class="ev-note pre">${note}</div>` : ''}
    ${e.notes ? `<p class="ev-notes">${esc(e.notes)}</p>` : ''}${exam && cards ? rcSummary(id) : ''}
    <div class="tabs">${TABS.map(([k, l]) => `<button data-act="ev-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <datalist id="sizes">${['Child XXS', 'Child XS', 'Child S', 'Child M', 'Child L', 'Child XL', 'Adult XS', 'Adult S', 'Adult M', 'Adult L'].map(z => `<option value="${z}">`).join('')}</datalist>
    ${tab === 'groups' ? `<div class="row ev-tools"><button class="btn" data-act="ev-group-new" data-id="${id}">${icon('plus')} ${exam ? 'Exam level' : 'Routine'}</button><button class="btn" data-act="ev-print">Print</button></div>` + (gs.length ? `<div class="stack">${groupsHtml()}</div>` : `<div class="card">${emptyCard('events', exam ? 'Add the first exam level' : 'Add the first routine', exam ? 'Each level holds the students sitting it.' : 'Each routine has a class, a costume and a fee. Add whole class fills in the students.')}</div>`)
    : tab === 'days' ? (ses.length > 1 && ses.every(g => g.date) ? `<div class="ev-split ${uniq(ses.map(g => addDays(g.date, -dow(g.date)))).length < 3 ? 'wide' : ''}"><div>${evCal(e, ses, sel)}</div>${evPanel(e, sel, who)}</div>` : ses.length ? `${ses.length > 1 ? `<div class="seg ev-filter">${ses.map(g => `<button data-act="ev-day" data-g="${g.id}" class="${g === sel ? 'on' : ''}">${esc(g.name)}</button>`).join('')}</div>` : ''}<div class="ev-one">${evPanel(e, sel, who)}</div>` : `<div class="card">${emptyCard('timetable', 'No days yet', 'Tap Edit and pick the days.')}</div>`)
    : tab === 'fams' ? evFamilies(e, ses) : tab === 'promo' ? evPromo(e, ses) : tab === 'todo' ? evTodoTab(e)
    : tab === 'run' ? `<div class="row ev-tools"><button class="btn" data-act="ev-print">Print</button></div>` + runSheet(e, gs, es.filter(en => gs.some(g => g.id === en.group_id)))
    : tab === 'order' ? `<div class="card">${order() ? `<div class="list">${order()}</div>` : emptyCard('events', 'No costumes yet', 'Add a costume to a routine to see the order list.')}</div>`
    : `<div class="card">${unpaid.length ? `<div class="list">${unpaid.map(en => { const k = S._students[en.student_id] || {}, f = fam(k.family_id), g = gs.find(z => z.id === en.group_id) || {}; return `<div class="item stack-m"><div class="grow"><div class="t">${esc(sname(k))} ${chip(see ? money(g.fee) : 'Not paid', 'err')}</div><div class="s">${esc(g.name)} · ${esc(fname(f))}</div></div>${contactBtns(f, `<button class="btn sm pri" data-act="ev-paid" data-id="${en.id}">Mark paid</button>`)}</div>`; }).join('')}</div>` : emptyCard('check', 'Everyone has paid')}</div>`}
    <div class="ev-foot">${may('events.build') ? `<button class="btn sm" data-act="ev-again" data-id="${id}">Run it again</button>` : ''}${live && appr ? `<button class="btn sm" data-act="evp-close" data-id="${id}">Close bookings</button>` : ''}${e.status === 'done' ? `<button class="btn sm" data-act="ev-status" data-id="${id}" data-v="upcoming">Move back to coming up</button>` : `<button class="btn sm" data-act="ev-status" data-id="${id}" data-v="done">Mark as finished</button>`}
      ${!e.slug && appr ? `<label class="check"><input type="checkbox" data-act="ev-public" data-id="${id}" ${e.show_public ? 'checked' : ''}> Show on the public calendar</label>` : ''}<button class="btn sm danger" data-act="ev-del" data-id="${id}">Delete event</button></div>`;
}
function evTodoTab(e) {
  const l = evTodos(e.id), n = l.filter(t => t.done_at).length;
  return `<section class="card ev-todos"><h2>${l.length ? `${n} of ${l.length} done` : 'Nothing on the list yet'}</h2>${l.length ? `<ul class="ev-todo">${l.map(t => todoRow(t)).join('')}</ul>` : ''}
    ${may('events.list') ? `<form class="ev-add" data-form="evt" data-ev="${e.id}">${field('Add something to do', inp('title', '', 'text', 'required maxlength="200" placeholder="e.g. Book the photographer"'))}${field('By', inp('due', '', 'date'))}${field('Who', `<select name="who"><option value="">Anyone</option>${S.staff.filter(x => x.active).map(x => opt(x.id, x.name, '')).join('')}</select>`)}<button class="btn pri">Add</button></form>` : ''}</section>`;
}
// what usually needs doing, and how many days before
const EV_TODO = {
  book: [[42, 'Check the days, times and price'], [35, 'Send the family email'], [28, 'Put the flyer up in the foyer'], [21, 'Roster staff for each day'], [7, 'Buy supplies and check first aid'], [3, 'Read through medical and allergy notes'], [1, 'Print the roll and set up the room']],
  concert: [[84, 'Book the venue'], [70, 'Choose music and routines'], [56, 'Order costumes'], [28, 'Send families the running order and call times'], [14, 'Hand out costumes'], [7, 'Dress rehearsal'], [3, 'Print backstage lists and the photo list']],
  exam: [[42, 'Confirm the examiner'], [28, 'Enter students who are ready'], [14, 'Tell families their exam time'], [7, 'Practice exam in class'], [0, 'Write report cards']],
  competition: [[56, 'Send in entries'], [42, 'Order costumes'], [14, 'Send families the times'], [2, 'Pack the music, first aid and spares']]
};
async function evTodoSeed(e) { try { const t = today(); await DB.insert('event_todos', (EV_TODO[e.kind] || EV_TODO.book).map(([n, title], i) => { const d = e.date ? addDays(e.date, -n) : null; return { event_id: e.id, title, due: d && d < t ? t : d, sort: i }; })); if (S.event_todos) S.event_todos = await DB.all('event_todos'); } catch (x) { console.warn('to-dos', x); } }
function evRoll(g) {
  const e = S.events.find(x => x.id === g.event_id), rows = evIn(g.id).map(x => ({ s: S._students[x.student_id] || {}, b: (S.event_bookings || []).find(b => b.group_id === g.id && b.student_id === x.student_id && b.status !== 'cancelled') || {} })).sort((a, b) => sname(a.s).localeCompare(sname(b.s))), w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print');
  w.document.write(`<!doctype html><title>Roll: ${esc(e.name)}, ${esc(g.name)}</title><style>body{font:13px/1.4 Arial,sans-serif;margin:24px}h1{font-size:20px;margin:0}p{margin:4px 0 14px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:7px 8px;text-align:left;vertical-align:top}th{background:#eee}tr{break-inside:avoid}.b{width:64px}</style>
    <h1>${esc(e.name)}</h1><p>${esc([g.date ? fmtLong(g.date) : g.name, evTimes(g), e.venue].filter(Boolean).join(', '))}. ${kidsN(rows.length)}.</p><table><thead><tr><th>Child</th><th>Parent and mobile</th><th>Medical and allergies</th><th>Photos</th><th class="b">In</th><th class="b">Out</th><th>Collected by</th></tr></thead><tbody>${rows.map(({ s, b }) => { const f = fam(s.family_id); return `<tr><td><b>${esc(sname(s))}</b>${b.child_age ? `<br>Age ${b.child_age}` : s.school_year ? `<br>${esc(yearLabel(s.school_year))}` : ''}</td><td>${esc(fname(f))}<br>${esc(f.mobile || b.mobile || '')}</td><td>${esc(s.medical || b.medical || '')}</td><td>${s.media_ok === true ? 'Yes' : 'NO'}</td><td></td><td></td><td></td></tr>`; }).join('')}</tbody></table><script>print()<\/script>`); w.document.close();
}
const discLevels = () => uniq(S.skills.map(k => k.discipline + '|' + k.level));
const groupForm = (ev, g = {}) => ev.kind === 'exam'
  ? `${field('Level', `<select name="dl" required>${discLevels().map(v => opt(v, v.split('|')[0][0].toUpperCase() + v.split('|')[0].slice(1) + ' · ' + v.split('|')[1], (g.discipline || '') + '|' + (g.level || ''))).join('')}</select>`, 'full')}${seePrices() ? field('Exam fee per student', inp('fee', g.fee || '', 'number', 'min="0" step="0.01"')) : ''}`
  : `${field('Routine name', inp('name', g.name || '', 'text', 'required placeholder="e.g. Tiny Stars ballet"'), 'full')}${field('Class (fills in its students)', `<select name="class_id"><option value="">No class</option>${classOptions(g.class_id || '')}</select>`, 'full')}${field('Costume', inp('costume', g.costume || '', 'text', 'placeholder="e.g. Pink tutu and crown"'))}${seePrices() ? field('Costume fee per student', inp('fee', g.fee || '', 'number', 'min="0" step="0.01"')) : ''}`;
Object.assign(ACT, {
  'ev-new': d => evbStart({ kind: d.k || 'exam' }),
  'ev-edit': d => goTo('#/build/' + d.id),
  'ev-again': d => { const e = S.events.find(x => x.id === d.id), a = evbFrom(e); Object.assign(a, { days: [], themes: {}, month: '' }); UI.evb = { a }; goTo('#/build'); toast('Copied. Now pick the new days.'); },
  'ev-filter': d => { UI.evF = d.v; draw(); },
  'ev-old': () => { UI.evOld = !UI.evOld; UI.keepScroll = true; draw(); },
  'ev-day': d => { UI.evDay = d.g; UI.keepScroll = true; draw(); const p = $('.ev-panel'); if (p && innerWidth < 1100) p.scrollIntoView({ block: 'start', behavior: 'smooth' }); },
  'ev-tab': d => { UI.evTab = d.v; if (route().name === 'eventpack') swapTo('#/events/' + route().args[0]); else { UI.keepScroll = true; draw(); } },
  'ev-roll': d => evRoll(S.event_groups.find(x => x.id === d.g)),
  'ev-in': d => guard(async () => { await DB.update('event_entries', d.id, { in_at: new Date().toISOString() }); await refresh(['event_entries']); }),
  'ev-out': d => { const en = S.event_entries.find(x => x.id === d.id), s = S._students[en.student_id] || {}, f = fam(s.family_id); modal(`Sign out ${s.first}`, `<form class="form" data-form="ev-out" data-id="${d.id}">${field('Who is collecting them?', inp('out_to', fname(f), 'text', 'required maxlength="80" list="outTo"'), 'full')}<datalist id="outTo">${[fname(f), f.emergency_name].filter(Boolean).map(n => `<option value="${esc(n)}">`).join('')}</datalist><div class="full"><button class="btn pri">Sign out</button></div></form>`); },
  'ev-undo': d => guard(async () => { const en = S.event_entries.find(x => x.id === d.id); await DB.update('event_entries', d.id, en.out_at ? { out_at: null, out_to: null } : { in_at: null }); closeModal(); await refresh(['event_entries']); }, 'Undone'),
  'ev-kid': d => { const en = S.event_entries.find(x => x.id === d.id), g = S.event_groups.find(x => x.id === en.group_id), e = S.events.find(x => x.id === g.event_id), s = S._students[en.student_id] || {}, f = fam(s.family_id), b = (S.event_bookings || []).find(x => x.group_id === g.id && x.student_id === s.id && x.status !== 'cancelled'), mine = evEntries(e.id).filter(x => x.student_id === s.id).map(x => x.group_id), other = evSess(e).filter(x => !mine.includes(x.id) && (!x.date || x.date >= today()));
    const line = (k, v) => v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '';
    modal(sname(s), `<dl class="ev-dl">${line('Medical', esc(s.medical || (b && b.medical) || 'None told to us'))}${line('Photos', s.media_ok === true ? 'Yes' : s.media_ok === false ? 'No' : 'Not asked')}${line('Parent', `<a href="#/family/${s.family_id}">${esc(fname(f))}</a>${f.mobile ? ` <a href="tel:${esc(f.mobile)}">${esc(f.mobile)}</a>` : ''}`)}${line('Emergency', esc([f.emergency_name, f.emergency_phone].filter(Boolean).join(' ')))}${line('Days', esc(evSess(e).filter(x => mine.includes(x.id)).map(x => x.date ? fmtD(x.date) : x.name).join(', ')))}${line('Booked', b ? `Online ${fmtD(b.created_at.slice(0, 10))}, ${esc(b.ref)}` : 'By staff')}${seePrices() && Number(g.fee) ? line('Payment', en.paid ? 'Paid' : money(g.fee) + ' to pay for this day') : ''}</dl>
      ${other.length && may('events.students') ? `<form class="ev-add" data-form="ev-move" data-id="${en.id}">${field('Move to another day', `<select name="to" required><option value="">Pick a day</option>${other.map(x => opt(x.id, (x.date ? fmtD(x.date) : x.name) + (x.capacity ? `, ${Math.max(0, x.capacity - evIn(x.id).length - evHeld(x.id).length)} left` : ''), '')).join('')}</select>`)}<button class="btn">Move</button></form>` : ''}
      <div class="row" style="margin-top:16px">${!en.paid && hasFee(g) ? `<button class="btn" data-act="ev-paid" data-id="${en.id}">Mark paid</button>` : ''}${en.in_at ? `<button class="btn" data-act="ev-undo" data-id="${en.id}">Undo sign ${en.out_at ? 'out' : 'in'}</button>` : ''}<button class="btn danger" data-act="ev-entry-del" data-id="${en.id}">Take off this day</button></div>`, { nofocus: true }); },
  'ev-day-edit': d => { const g = S.event_groups.find(x => x.id === d.g); modal('Edit this day', `<form class="form" data-form="ev-day" data-id="${g.id}">${field('Name or theme', inp('name', g.name, 'text', 'required maxlength="80" placeholder="e.g. Circus day"'), 'full')}${field('Starts', inp('start_time', (g.start_time || '').slice(0, 5), 'time'))}${field('Finishes', inp('end_time', (g.end_time || '').slice(0, 5), 'time'))}${field('Places', inp('capacity', g.capacity || '', 'number', 'min="1" max="5000" placeholder="No limit"'))}${seePrices() ? field('Price each', inp('fee', g.fee || 0, 'number', 'min="0" step="0.01"')) : ''}<div class="full row between"><button class="btn pri">Save</button><button type="button" class="btn danger" data-act="ev-group-del" data-g="${g.id}">Remove this day</button></div></form>`); },
  'ev-pend-off': d => guard(async () => { await DB.rpc('event_take_off', { p_entry: null, p_booking: d.id }); await refresh(['event_bookings']); }, 'Removed'),
  'ev-public': (d, el) => guard(async () => { await DB.update('events', d.id, { show_public: el.checked }); await refresh(['events']); }, el.checked ? 'On the public calendar' : 'Off the public calendar'),
  'evt-done': (d, el) => guard(async () => { await DB.update('event_todos', d.id, el.checked ? { done_at: new Date().toISOString(), done_by: S.me.id } : { done_at: null, done_by: null }); await refresh(['event_todos']); }),
  'evt-del': d => guard(async () => { await DB.del('event_todos', d.id); await refresh(['event_todos']); }),
  'evp-back': d => { const e = S.events.find(x => x.id === d.id); modal('Send back ' + esc(e.name), `<form class="form" data-form="evp-back" data-id="${e.id}">${field(`What should ${e.made_by && e.made_by !== S.me.id ? esc(staffNm2(e.made_by)) : 'they'} change?`, '<textarea name="text" rows="4" maxlength="1000" required></textarea>', 'full')}<div class="full"><button class="btn pri">Send back</button></div></form>`); },
  'evp-send': d => guard(async () => { const e = S.events.find(x => x.id === d.id); await DB.update('events', d.id, { pack: 'review' }); await evAskOwner(e); await refresh(['events', 'tasks']); toast('Sent to ' + (evLooker() ? evLooker().name.split(' ')[0] : 'the owners')); }),
  'ev-print': () => window.print(),
  'ev-status': d => guard(async () => { await DB.update('events', d.id, { status: d.v }); await refresh(['events']); }),
  'ev-del': d => { const n = evEntries(d.id).length, b = (S.event_bookings || []).some(x => x.event_id === d.id && ['paid', 'pay_at_studio'].includes(x.status)); if (b) return modal('Families have booked this', '<p>Take the children off first, so any payments get checked, or use Mark as finished to put the event away and keep its records.</p><button class="btn pri" data-act="close">OK</button>');
    if (!confirm(`Delete this event${n ? ` and the ${kidsN(n)} in it` : ''}? This can't be undone.`)) return;
    guard(async () => { await DB.del('events', d.id); if (DB.demo) for (const t of ['event_entries', 'event_groups', 'event_todos']) await DB.del(t, { event_id: d.id }); swapTo('#/events'); await refresh(['events', 'event_groups', 'event_entries', 'event_todos']); }, 'Deleted'); },
  'ev-group-new': d => { const ev = (S.events || []).find(x => x.id === d.id); modal(ev.kind === 'exam' ? 'Add an exam level' : 'Add a routine', `<form class="form" data-form="ev-group" data-ev="${d.id}">${groupForm(ev)}<div class="full"><button class="btn pri">Add</button></div></form>`); },
  'ev-group-edit': d => { const g = S.event_groups.find(x => x.id === d.g), ev = S.events.find(x => x.id === g.event_id); modal('Edit ' + g.name, `<form class="form" data-form="ev-group" data-ev="${ev.id}" data-id="${g.id}">${groupForm(ev, g)}<div class="full row between"><button class="btn pri">Save</button><button type="button" class="btn danger" data-act="ev-group-del" data-g="${g.id}">Delete</button></div></form>`); },
  'ev-group-del': d => { const n = evIn(d.g).length + evHeld(d.g).length; if (n) return toast(`${n === 1 ? 'One child is' : n + ' children are'} in this one. Take them off or move them first.`); if (!confirm('Remove this?')) return; guard(async () => { await DB.del('event_groups', d.g); closeModal(); await refresh(['event_groups']); }, 'Removed'); },
  'ev-fill': d => guard(async () => { const g = S.event_groups.find(x => x.id === d.g), c = cls(g.class_id); const have = new Set(evEntries(g.event_id).filter(e => e.group_id === g.id).map(e => e.student_id));
    const add = roster(c.id, nextDate(c.day)).map(r => r.s).filter(s => s.status !== 'past' && !have.has(s.id));
    if (!add.length) { toast('Everyone is already in'); return; }
    await DB.insert('event_entries', add.map(s => ({ event_id: g.event_id, group_id: g.id, student_id: s.id, costume_status: g.costume ? 'to_order' : 'none' }))); await refresh(['event_entries']); toast(add.length + ' added'); }),
  'ev-add-kid': d => { UI.evGroup = d.g; const g = S.event_groups.find(x => x.id === d.g), day = !!g.date || !isShow(S.events.find(x => x.id === g.event_id)); modal(day ? 'Add a child' : 'Add a student', `${day ? `<button class="btn" style="margin-bottom:12px" data-act="ws-guest" data-id="${g.event_id}" data-g="${g.id}">Someone who isn't in the hub yet</button>` : ''}<input id="evq" data-input="evq" placeholder="Type a name" aria-label="Student name"><div id="evres" class="list" style="margin-top:8px"></div>`); },
  'ev-kid-pick': d => guard(async () => { const g = S.event_groups.find(x => x.id === UI.evGroup); if (evEntries(g.event_id).some(e => e.group_id === g.id && e.student_id === d.s)) { toast('Already in'); return; }
    await DB.insert('event_entries', { event_id: g.event_id, group_id: g.id, student_id: d.s, costume_status: g.costume ? 'to_order' : 'none' }); closeModal(); await refresh(['event_entries']); }),
  'ev-entry-del': d => { const en = S.event_entries.find(x => x.id === d.id), s = S._students[en.student_id] || {}; if (!confirm(`Take ${s.first || 'them'} off?${en.paid ? ' They have paid, so the hub will add a to-do to check the refund.' : ''}`)) return; guard(async () => { const r = await DB.rpc('event_take_off', { p_entry: d.id, p_booking: null }); closeModal(); await refresh(['event_entries', 'event_bookings', 'tasks']); toast(r && r.refund ? 'Taken off. There is a to-do to check the refund.' : 'Taken off'); }); },
  'ev-paid': d => guard(async () => { for (const id of (d.ids || d.id).split(',')) await DB.update('event_entries', id, { paid: true }); closeModal(); await refresh(['event_entries']); toast('Marked paid'); }),
  'ev-enter-exam': d => { const exams = (S.events || []).filter(e => e.kind === 'exam' && e.status !== 'done');
    modal('Enter in an exam', exams.length ? `<p class="muted small">${esc(sname(S._students[d.s]))} · ${esc(d.d)} ${esc(d.l)}</p><div class="list">${exams.map(e => `<button class="item btn" style="justify-content:flex-start" data-act="ev-enter-go" data-e="${e.id}" data-s="${d.s}" data-d="${esc(d.d)}" data-l="${esc(d.l)}"><b>${esc(e.name)}</b>&nbsp;<span class="muted small">${e.date ? fmtD(e.date) : ''}</span></button>`).join('')}</div>` : `<p>No upcoming exams yet.</p><button class="btn pri" data-act="ev-new" data-k="exam">Create an exam</button>`); },
  'ev-enter-go': d => guard(async () => { let g = (S.event_groups || []).find(x => x.event_id === d.e && x.discipline === d.d && x.level === d.l);
    if (!g) { g = await DB.insert('event_groups', { event_id: d.e, name: d.d[0].toUpperCase() + d.d.slice(1) + ' ' + d.l, discipline: d.d, level: d.l, fee: 0 }); }
    await DB.insert('event_entries', { event_id: d.e, group_id: g.id, student_id: d.s, costume_status: 'none' }); closeModal(); await refresh(['event_groups', 'event_entries']); toast('Entered'); })
});
FORMS.evt = async (f, v) => { await DB.insert('event_todos', { event_id: f.dataset.ev, title: v.title.trim(), due: v.due || null, who: v.who || null, sort: 99 }); await refresh(['event_todos']); };
FORMS['ev-out'] = async (f, v) => { await DB.update('event_entries', f.dataset.id, { out_at: new Date().toISOString(), out_to: v.out_to.trim() }); closeModal(); await refresh(['event_entries']); toast('Signed out'); };
FORMS['ev-move'] = async (f, v) => { await DB.rpc('event_move', { p_entry: f.dataset.id, p_group: v.to }); closeModal(); await refresh(['event_entries', 'event_bookings']); toast('Moved'); };
FORMS['ev-day'] = async (f, v) => { if (v.start_time && v.end_time && v.end_time <= v.start_time) throw new Error('It has to finish after it starts.');
  const row = { name: v.name.trim(), start_time: v.start_time || null, end_time: v.end_time || null, capacity: Number(v.capacity) || null }; if ('fee' in v) row.fee = Number(v.fee) || 0;
  await DB.update('event_groups', f.dataset.id, row); closeModal(); await refresh(['event_groups']); toast('Saved'); };
FORMS['ev-group'] = async (f, v) => { const ev = S.events.find(x => x.id === f.dataset.ev); let row;
  if (ev.kind === 'exam') { const [d, l] = v.dl.split('|'); row = { name: d[0].toUpperCase() + d.slice(1) + ' ' + l, discipline: d, level: l, fee: Number(v.fee) || 0 }; }
  else row = { name: v.name.trim(), class_id: v.class_id || null, costume: blank(v.costume), fee: Number(v.fee) || 0 };
  if (!seePrices()) delete row.fee; // the fee stays as it is
  if (f.dataset.id) await DB.update('event_groups', f.dataset.id, row); else { row.event_id = ev.id; row.sort = evGroups(ev.id).length; const g = await DB.insert('event_groups', row); if (g.class_id && may('events.students')) { closeModal(); await refresh(['event_groups']); return ACT['ev-fill']({ g: g.id }); } }
  closeModal(); await refresh(['event_groups']); };
document.addEventListener('change', e => { const el = e.target; if (!el.dataset || !el.dataset.evF) return;
  if (!may(el.dataset.evF === 'paid' ? 'events.fees' : 'events.students')) { toast(NO_PERM); UI.keepScroll = true; draw(); return; }
  const k = el.dataset.evF, v = el.type === 'checkbox' ? el.checked : el.value || null;
  guard(async () => { await DB.update('event_entries', el.dataset.id, { [k]: v }); const en = S.event_entries.find(x => x.id === el.dataset.id); if (en) en[k] = v; if (k !== 'size') { UI.keepScroll = true; draw(); } }); });
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.input === 'evq') { const q = e.target.value.toLowerCase().trim(); $('#evres').innerHTML = q.length < 2 ? '' : S.students.filter(s => s.status !== 'past' && sname(s).toLowerCase().includes(q)).slice(0, 12).map(s => `<button class="item btn" style="justify-content:flex-start" data-act="ev-kid-pick" data-s="${s.id}"><b>${esc(sname(s))}</b>&nbsp;<span class="muted small">${esc(yearLabel(s.school_year))} · ${esc(fname(fam(s.family_id)))}</span></button>`).join(''); } });

// ---------- Incidents ----------
const INC_KIND = { injury: 'Injury', illness: 'Illness', behaviour: 'Behaviour', near_miss: 'Near miss', property: 'Property damage', other: 'Other' };
const SEV = { minor: ['Minor', ''], moderate: ['Moderate', 'warn'], serious: ['Serious', 'err'] };
SCREENS.incidents = () => {
  const tab = UI.incTab || 'open', all = (S.incidents || []).slice().sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)), rows = tab === 'open' ? all.filter(i => i.status === 'open') : all;
  return head('Incidents', 'Injuries, illness and anything else that happens in class. Write it up the same day, tell the parent, and close it once followed up.', `<button class="btn pri" data-act="inc-new">${icon('plus')} Report an incident</button>`) +
    `<div class="tabs">${[['open', 'Open (' + all.filter(i => i.status === 'open').length + ')'], ['all', 'All (' + all.length + ')']].map(([k, l]) => `<button data-act="inc-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="card">${rows.length ? `<div class="list">${rows.map(incItem).join('')}</div>` : emptyCard('incidents', tab === 'open' ? 'No open incidents' : 'No incidents recorded', 'Tap "Report an incident" if something happens in class.')}</div>`;
};
function incItem(i) { const s = i.student_id && S._students[i.student_id], c = i.class_id && cls(i.class_id);
  return `<a class="item" href="javascript:void 0" data-act="inc-view" data-id="${i.id}" style="text-decoration:none;color:inherit"><span class="av" style="background:${i.severity === 'serious' ? 'var(--err-soft)' : 'var(--star-soft)'};color:${i.severity === 'serious' ? 'var(--err)' : 'var(--star-ink)'}">${icon('incidents')}</span><div class="grow"><div class="t">${esc(s ? sname(s) : i.person || 'Someone')} · ${esc(INC_KIND[i.kind])} ${chip(SEV[i.severity][0], SEV[i.severity][1])} ${i.status === 'open' ? chip('Open', 'brand') : ''} ${i.parent_told ? '' : chip('Parent not told', 'err')}</div><div class="s">${fmtTS(i.occurred_at)}${c ? ' · ' + esc(c.name) : ''} · ${esc(i.what.slice(0, 90))}${i.what.length > 90 ? '…' : ''}</div></div><span class="muted">›</span></a>`; }
const incForm = () => { const t = today(), d = dow(t), cs = d < 6 ? S.classes.filter(c => c.active && c.day === d) : [], now = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  return `<form class="form" data-form="inc">
    ${field('Who (start typing a student)', `<input name="who" id="incWho" data-input="incq" autocomplete="off" required placeholder="Student name, or a parent/visitor"><input type="hidden" name="student_id" id="incSid"><div id="incres" class="list"></div>`, 'full')}
    <div id="incMed" class="full"></div>
    ${field('When', inp('occurred_at', now, 'datetime-local', 'required'))}${field('Class', `<select name="class_id"><option value="">Not in a class</option>${cs.map(c => opt(c.id, fmtT(c.start_time) + ' ' + c.name)).join('')}${S.classes.filter(c => c.active && c.day !== d).length ? '<option disabled>──</option>' + classOptions('') : ''}</select>`)}
    ${field('Type', `<select name="kind">${Object.entries(INC_KIND).map(([k, l]) => opt(k, l)).join('')}</select>`)}${field('How serious', `<select name="severity">${Object.entries(SEV).map(([k, [l]]) => opt(k, l + (k === 'serious' ? ' (ambulance, doctor or head knock)' : ''))).join('')}</select>`)}
    ${field('What happened', '<textarea name="what" rows="3" required placeholder="What they were doing, what happened, which body part"></textarea>', 'full')}
    ${field('What you did (first aid, ice, called parent…)', '<textarea name="action" rows="2"></textarea>', 'full')}
    <label class="check full"><input type="checkbox" name="parent_told" value="1"> Parent or carer has been told</label>
    ${field('How and when they were told', inp('parent_told_how', '', 'text', 'placeholder="e.g. Told mum at pick-up, 5:15pm"'))}${field('Witnesses', inp('witnesses'))}
    ${field('Follow-up needed', inp('follow_up', '', 'text', 'placeholder="e.g. Check in tomorrow"'), 'full')}
    <div class="full"><button class="btn pri">Save report</button></div></form>`; };
Object.assign(ACT, {
  'inc-tab': d => { UI.incTab = d.v; draw(); },
  'inc-new': d => { modal('Report an incident', incForm(), { wide: true }); if (d && d.c) { const sel = document.querySelector('#modal select[name=class_id]'); if (sel) sel.value = d.c; } },
  'inc-pick': d => { const s = S._students[d.s]; $('#incWho').value = sname(s); $('#incSid').value = s.id; $('#incres').innerHTML = ''; const f = fam(s.family_id);
    $('#incMed').innerHTML = `<div class="card flat" style="padding:10px">${s.medical ? chip('Medical', 'err') + ' ' + esc(s.medical) + '<br>' : ''}<span class="small">Parent: <b>${esc(fname(f))}</b>${f.mobile ? ` · <a href="tel:${esc(f.mobile)}">${esc(f.mobile)}</a>` : ''}</span></div>`; },
  'inc-view': d => { const i = S.incidents.find(x => x.id === d.id), s = i.student_id && S._students[i.student_id], f = i.family_id && fam(i.family_id), c = i.class_id && cls(i.class_id);
    const rowx = (l, v) => v ? `<div class="item"><div class="grow"><div class="s">${l}</div><div style="white-space:pre-wrap">${esc(v)}</div></div></div>` : '';
    modal('Incident report', `<div class="print-area"><div class="row" style="gap:6px;margin-bottom:6px">${chip(INC_KIND[i.kind], 'brand')} ${chip(SEV[i.severity][0], SEV[i.severity][1])} ${chip(i.status === 'open' ? 'Open' : 'Closed', i.status === 'open' ? 'warn' : 'ok')}</div>
      <div class="list">${rowx('Who', s ? sname(s) + (f ? ' (parent: ' + fname(f) + (f.mobile ? ', ' + f.mobile : '') + ')' : '') : i.person)}${rowx('When', fmtTS(i.occurred_at))}${rowx('Class', c ? classLabel(c) : '')}${rowx('What happened', i.what)}${rowx('What staff did', i.action)}${rowx('Parent told', i.parent_told ? 'Yes' + (i.parent_told_how ? ': ' + i.parent_told_how : '') : 'Not yet')}${rowx('Witnesses', i.witnesses)}${rowx('Follow-up', i.follow_up)}${rowx('Closed', i.closed_note)}${rowx('Written by', (S._staff[i.by] || {}).name)}</div></div>
      <div class="row" style="margin-top:12px">${i.parent_told ? '' : `<button class="btn" data-act="inc-told" data-id="${i.id}">Parent told now</button>`}${i.status === 'open' ? `<button class="btn pri" data-act="inc-close" data-id="${i.id}">Close it</button>` : ''}<button class="btn" data-act="ev-print">Print</button>${f ? `<a class="btn" href="#/family/${f.id}" data-act="close-go-h" data-h="#/family/${f.id}">Family</a>` : ''}${may('incidents.delete') ? `<button class="btn danger" data-act="inc-del" data-id="${i.id}">Delete</button>` : ''}</div>`); },
  'close-go-h': d => { closeModal(); goTo(d.h); },
  'inc-told': d => guard(async () => { const how = prompt('How and when were they told?', 'Phoned '); if (how === null) return; await DB.update('incidents', d.id, { parent_told: true, parent_told_how: how }); await refresh(['incidents']); ACT['inc-view'](d); }),
  'inc-close': d => guard(async () => { const n = prompt('How was it followed up? (e.g. "Back in class, all fine")'); if (n === null) return; await DB.update('incidents', d.id, { status: 'closed', closed_note: n }); closeModal(); await refresh(['incidents']); toast('Closed'); }),
  'inc-del': d => guard(async () => { if (!confirm('Delete this incident report? Reports are usually kept.')) return; await DB.del('incidents', d.id); closeModal(); await refresh(['incidents']); })
});
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.input === 'incq') { $('#incSid').value = ''; $('#incMed').innerHTML = ''; const q = e.target.value.toLowerCase().trim(); $('#incres').innerHTML = q.length < 2 ? '' : S.students.filter(s => s.status !== 'past' && sname(s).toLowerCase().includes(q)).slice(0, 6).map(s => `<button type="button" class="item btn" style="justify-content:flex-start" data-act="inc-pick" data-s="${s.id}"><b>${esc(sname(s))}</b>&nbsp;<span class="muted small">${esc(yearLabel(s.school_year))}</span></button>`).join(''); } });
FORMS.inc = async (f, v) => { const s = v.student_id && S._students[v.student_id];
  const row = await DB.insert('incidents', { occurred_at: new Date(v.occurred_at).toISOString(), student_id: s ? s.id : null, family_id: s ? s.family_id : null, person: s ? null : v.who, class_id: v.class_id || null, kind: v.kind, severity: v.severity, what: v.what, action: blank(v.action), parent_told: !!v.parent_told, parent_told_how: blank(v.parent_told_how), witnesses: blank(v.witnesses), follow_up: blank(v.follow_up), by: S.me.id });
  if (v.severity === 'serious' || !v.parent_told || v.follow_up) await DB.insert('tasks', { title: (v.severity === 'serious' ? 'Serious incident: ' : 'Incident follow-up: ') + (s ? sname(s) : v.who) + (!v.parent_told ? ' (tell the parent)' : v.follow_up ? ' (' + v.follow_up + ')' : ''), due: today(), family_id: s ? s.family_id : null, created_by: S.me.id });
  if (s) await DB.insert('notes', { family_id: s.family_id, body: `Incident (${INC_KIND[v.kind].toLowerCase()}, ${v.severity}): ${v.what}`, by: S.me.id });
  closeModal(); await refresh(['incidents', 'tasks', 'notes']); toast(v.severity === 'serious' ? 'Saved. Tell the owner now.' : 'Report saved'); };

// ---------- Save the cancellation ----------
const SAVES = {
  'Timing': { offer: 'Move to a different class time', say: 'Would a different day or time work better? We have other classes for their age every week.', act: 'family', btn: 'Pick a new class' },
  'Cost / money': { offer: 'A smaller plan, or a short hold', say: 'We can drop to one class a week to bring the cost down, or pause for a month or two so they keep their spot.', act: 'change-new', btn: 'Change their plan' },
  'Moved / too far': { offer: 'Saturday classes (one trip a week)', say: 'Saturday has classes for every age, back to back, so it\'s one trip for the whole week.', act: 'family', btn: 'Move to Saturday' },
  'Injury or illness': { offer: 'A medical hold', say: 'Let\'s pause their membership until they\'re better, with no fees while they\'re away. They keep their spot.', act: 'hold-new', btn: 'Set up a hold' },
  'Lost interest': { offer: 'Try a different style for 2 weeks', say: 'Sometimes a new style brings the spark back. They can try acro, circus or hip hop for two weeks at no extra cost.', act: 'family', btn: 'Add a class to try' },
  'Going away': { offer: 'A hold while they\'re away', say: 'We can pause while you\'re away, so you\'re not paying for classes you can\'t come to, and they keep their spot.', act: 'hold-new', btn: 'Set up a hold' },
  'Other': { offer: 'A chat with their teacher, or a hold', say: 'Before you decide, would it help to have a quick chat with their teacher? Or we can pause for a few weeks.', act: 'hold-new', btn: 'Set up a hold' }
};
Object.assign(ACT, {
  'cancel-save': d => { const f = fam(d.f); modal('Cancellation: ' + fname(f), `<p class="muted small" style="margin-top:0">First, why are they leaving? Each reason has an offer that often keeps them.</p><div class="save-reasons">${Object.keys(SAVES).map(r => `<button class="btn" data-act="cancel-reason" data-f="${f.id}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>`); },
  'cancel-reason': d => { const f = fam(d.f), x = SAVES[d.r];
    modal('Cancellation: ' + fname(f), `<div class="save-card"><div class="muted small">Reason: ${esc(d.r)}</div><h3 style="margin:6px 0">Offer: ${esc(x.offer)}</h3><p style="margin:0 0 4px"><b>Say:</b> "${esc(x.say)}"</p></div>
      <div class="row" style="margin-top:14px"><button class="btn pri" data-act="cancel-saved" data-f="${f.id}" data-r="${esc(d.r)}">They'll take it: ${esc(x.btn.toLowerCase())}</button><button class="btn" data-act="cancel-anyway" data-f="${f.id}" data-r="${esc(d.r)}">Still cancelling</button></div>
      <p class="muted tiny" style="margin-bottom:0">Saved families are counted on the Dashboard.</p>`); },
  'cancel-saved': d => guard(async () => { const x = SAVES[d.r];
    await DB.insert('checkins', { family_id: d.f, kind: 'save', step: d.r, outcome: x.offer, by: S.me.id });
    await DB.insert('notes', { family_id: d.f, body: `Wanted to cancel (${d.r}). Saved with: ${x.offer}.`, by: S.me.id });
    closeModal(); await refresh(['checkins', 'notes']); toast('Saved them. Nice work.');
    if (x.act === 'family') goTo('#/family/' + d.f); else ACT[x.act]({ f: d.f }); }),
  'cancel-anyway': d => { ACT['cancel-new']({ f: d.f }); const sel = document.querySelector('#modal select[name=reason]'); if (sel) sel.value = d.r; }
});

// ---------- Owner dashboard ----------
const weekStart = d => addDays(d, -dow(d));
SCREENS.dashboard = () => {
  const t = today(), d90 = addDays(t, -90), wk0 = weekStart(t);
  const active = S.students.filter(s => ['active', 'cancelling', 'hold'].includes(s.status)), fams = S.families.filter(f => f.status === 'active');
  const weekly = active.filter(s => s.status !== 'hold').map(s => membership(s.id)).filter(Boolean).reduce((a, m) => a + Number((S._plans[m.plan_id] || {}).weekly_price || 0), 0);
  const passes = S.trials.filter(x => x.pass_start >= d90), joinedP = passes.filter(x => x.status === 'joined').length, closedP = passes.filter(x => ['joined', 'not_joining'].includes(x.status)).length;
  const cx90 = S.cancellations.filter(c => (c.created_at || '').slice(0, 10) >= d90 && !['withdrawn', 'saved'].includes(c.status)), saves90 = (S.checkins || []).filter(c => c.kind === 'save' && (c.created_at || '').slice(0, 10) >= d90).length + S.cancellations.filter(c => c.status === 'saved' && (c.created_at || '').slice(0, 10) >= d90).length;
  const overdue = (S.efc_members || []).reduce((a, m) => a + Number(m.overdue || 0), 0);
  const attW = w => S.attendance.filter(a => a.status !== 'absent' && a.date >= w && a.date < addDays(w, 7)).length;
  // joins vs leaving per week, 12 weeks
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(wk0, -7 * (11 - i)));
  const firstStart = {}; S.memberships.forEach(m => { if (!firstStart[m.student_id] || m.start_date < firstStart[m.student_id]) firstStart[m.student_id] = m.start_date; });
  const series = weeks.map(w => { const end = addDays(w, 7); return { w, join: Object.values(firstStart).filter(d => d >= w && d < end).length, leave: S.cancellations.filter(c => !['withdrawn', 'saved'].includes(c.status) && (c.created_at || '').slice(0, 10) >= w && (c.created_at || '').slice(0, 10) < end).reduce((a, c) => a + (c.student_ids || []).length, 0) }; });
  const fill = S.classes.filter(c => c.active && c.capacity).map(c => ({ c, n: regularCount(c.id), p: regularCount(c.id) / c.capacity })).sort((a, b) => b.p - a.p);
  const reasons = {}; S.cancellations.filter(c => (c.created_at || '').slice(0, 10) >= addDays(t, -180) && !['withdrawn', 'saved'].includes(c.status)).forEach(c => reasons[c.reason || 'Other'] = (reasons[c.reason || 'Other'] || 0) + 1);
  const sources = {}; S.families.filter(f => (f.created_at || '').slice(0, 10) >= addDays(t, -180)).forEach(f => { const k = f.source || 'Not recorded'; sources[k] = (sources[k] || 0) + 1; });
  // enquiries by the ad or link they tapped (utm words on the link). One event booking counts once, however many children or days.
  const ads = {}, adRefs = new Set(), adIn = x => x.utm && (x.created_at || '').slice(0, 10) >= addDays(t, -180);
  (S.pass_requests || []).filter(adIn).forEach(x => ads[x.utm] = (ads[x.utm] || 0) + 1);
  (S.event_bookings || []).filter(x => adIn(x) && x.status !== 'cancelled' && !adRefs.has(x.ref) && adRefs.add(x.ref)).forEach(x => ads[x.utm] = (ads[x.utm] || 0) + 1);
  const tile = (v, l, sub = '') => `<div class="kpi"><b>${v}</b><span>${l}</span>${sub ? `<div class="tiny muted">${sub}</div>` : ''}</div>`;
  const barList = (obj, empty) => { const e = Object.entries(obj).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...e.map(x => x[1])); return e.length ? `<div class="hbars">${e.map(([k, v]) => `<div class="hb" title="${esc(k)}: ${v}"><span class="l">${esc(k)}</span><span class="track"><i style="width:${Math.max(3, 100 * v / mx)}%"></i></span><b>${v}</b></div>`).join('')}</div>` : `<p class="empty">${empty}</p>`; };
  const mx = Math.max(1, ...series.map(s => Math.max(s.join, s.leave))), H = 160;
  const chart = `<div class="jl-chart" role="img" aria-label="Students joining and leaving each week, last 12 weeks">
    <div class="jl-legend"><span><i style="background:var(--c-join)"></i>Joined</span><span><i style="background:var(--c-leave)"></i>Gave notice</span></div>
    <div class="jl-plot" style="height:${H + 24}px">${series.map(s => `<div class="jl-wk" tabindex="0" data-tip="Week of ${fmtD(s.w)}: ${s.join} joined, ${s.leave} gave notice"><div class="jl-bars" style="height:${H}px"><span class="b join" style="height:${s.join ? Math.max(3, H * s.join / mx) : 0}px">${s.join ? `<em>${s.join}</em>` : ''}</span><span class="b leave" style="height:${s.leave ? Math.max(3, H * s.leave / mx) : 0}px">${s.leave ? `<em>${s.leave}</em>` : ''}</span></div><div class="jl-x">${fmtD(s.w).replace(/^\w+ /, '')}</div></div>`).join('')}</div>
    <details class="small"><summary class="muted">Show as a table</summary><table class="tbl"><thead><tr><th>Week of</th><th>Joined</th><th>Gave notice</th></tr></thead><tbody>${series.map(s => `<tr><td>${fmtD(s.w)}</td><td>${s.join}</td><td>${s.leave}</td></tr>`).join('')}</tbody></table></details></div>`;
  const tw = series.reduce((a, s) => a + s.join, 0), tl = series.reduce((a, s) => a + s.leave, 0);
  return head('Dashboard', 'How the studio is tracking. Owner and admins only.') +
    `<div class="kpis">${tile(active.length, 'students', `${fams.length} active families`)}${seeBiz() && seePrices() ? tile(money(weekly), 'a week in memberships', 'not counting holds') : ''}${tile(closedP ? Math.round(100 * joinedP / closedP) + '%' : '—', 'class passes joined', `last 90 days, ${joinedP} of ${closedP}`)}${tile(saves90, 'families saved', `vs ${cx90.length} cancellations (90 days)`)}${tile(attW(wk0), 'check-ins this week', `${attW(addDays(wk0, -7))} last week`)}${seeBiz() && seePaid() ? tile(money(overdue), 'overdue in EFC', (S.efc_members || []).length ? '' : 'connect EFC to see this') : ''}</div>
    <section class="card" style="margin-bottom:14px"><div class="sec-title"><h2>Joining and leaving</h2><span class="muted small">Last 12 weeks: ${tw} joined, ${tl} gave notice (${tw - tl >= 0 ? '+' : ''}${tw - tl})</span></div>${chart}</section>
    <div class="grid two">
      <section class="card"><div class="sec-title"><h2>Fullest classes</h2><span class="muted small">regular students / spots</span></div>${fillList(fill.slice(0, 8))}</section>
      <section class="card"><div class="sec-title"><h2>Classes with room</h2><span class="muted small">worth promoting</span></div>${fillList(fill.slice(-8).reverse())}</section>
      <section class="card"><h2>Why families leave</h2><p class="muted small" style="margin-top:-6px">Last 6 months</p>${barList(reasons, 'No cancellations in 6 months.')}</section>
      <section class="card"><h2>How new families found you</h2><p class="muted small" style="margin-top:-6px">Last 6 months</p>${barList(sources, 'No new families in 6 months.')}</section>
      <section class="card ads"><div class="sec-title"><h2>Enquiries from ads and links</h2><button class="btn sm" data-act="book-link">Make a link</button></div><p class="muted small" style="margin-top:-6px">Last 6 months</p>${barList(ads, 'None yet. Make a link for each ad, and bookings from it are counted here.')}</section>
    </div>`;
};
const fillList = rows => `<div class="hbars">${rows.map(({ c, n, p }) => `<a class="hb" href="#/class/${c.id}/${nextDate(c.day)}" title="${esc(c.name)} ${DAYS[c.day]} ${fmtT(c.start_time)}: ${n} of ${c.capacity}"><span class="l">${esc(c.name)} <span class="muted">${DAYS[c.day].slice(0, 3)} ${fmtT(c.start_time)}</span></span><span class="track"><i style="width:${Math.max(2, Math.min(100, 100 * p))}%;${p >= .9 ? 'background:var(--c-leave)' : ''}"></i></span><b>${n}/${c.capacity}</b></a>`).join('')}</div>`;
document.addEventListener('mouseover', e => { const w = e.target.closest && e.target.closest('[data-tip]'); let tip = $('#tip'); if (!w) { if (tip) tip.remove(); return; } if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; tip.className = 'tip'; document.body.appendChild(tip); } tip.textContent = w.dataset.tip; const r = w.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - 230, Math.max(8, r.left + r.width / 2 - 110)) + 'px'; tip.style.top = (r.top + scrollY - 40) + 'px'; });
document.addEventListener('focusin', e => { const w = e.target.closest && e.target.closest('[data-tip]'); if (w) w.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });

// ---------- sign-in & start ----------
const authBy = () => { try { return localStorage.getItem('hub-sign-in') === 'email' ? 'email' : 'pin'; } catch (e) { return 'pin'; } };
function authScreen(msg = '', by = authBy()) {
  const pin = by === 'pin';
  $('#app').innerHTML = `<div class="auth"><div class="card"><img src="img/logo.png" alt="Ascendance Academy"><h1>Staff sign in</h1><p class="muted">Ascendance Hub: classes, families, class passes and memberships.</p>
    <form id="authForm" class="stack" style="margin-top:14px" ${pin ? 'novalidate' : ''}>${pin ? field('Mobile', '<input name="mobile" type="tel" inputmode="tel" autocomplete="username" placeholder="0412 345 678" required>') + UX.password('pin', 'PIN')
      : field('Email', '<input name="email" type="email" autocomplete="email" required>') + UX.password('password', 'Password (leave blank to get an email link)')}
    <button class="btn pri" style="width:100%">Sign in</button></form><p id="authMsg" class="small" role="status" style="margin:12px 0">${msg}</p>
    <div class="auth-or">${window.PublicKeyCredential ? '<button class="btn" id="pkBtn">Use a passkey</button>' : ''}<button class="btn" id="authSwap">${pin ? 'Use my email' : 'Use mobile and PIN'}</button></div>
    <p class="muted tiny" style="margin-bottom:0">${pin ? 'No PIN yet, or forgot it? Ask an owner for a link to choose one, or use your email.' : 'Only people on the staff list can get in. An owner adds staff in Settings.'} <a href="?demo=1">Try the demo</a></p></div></div>`;
  $('#authSwap').onclick = () => { const to = pin ? 'email' : 'pin'; try { localStorage.setItem('hub-sign-in', to); } catch (e) {} authScreen('', to); $('#authForm input').focus(); };
  if ($('#pkBtn')) $('#pkBtn').onclick = async () => { const m = $('#authMsg'); m.textContent = 'Waiting for your passkey…';
    try { await DB.auth.passkey(); start(); } catch (err) { m.textContent = /disabled/i.test(err.message) ? 'Passkeys aren\'t switched on for the hub yet. Use your PIN or email for now.' : /not.?found|no credential|cancel|abort|not allowed/i.test(err.message) ? 'No passkey for the hub on this device yet. Sign in with your PIN or email, then add one from the menu (Passkeys).' : err.message; } };
  const b = $('#authForm button.pri');
  if (pin) {
    const i = $('#authForm').pin; i.inputMode = 'numeric'; i.maxLength = 6; const eye = i.nextElementSibling; eye.setAttribute('aria-label', 'Show PIN');
    $('#authForm').onsubmit = async e => {
      e.preventDefault(); const f = e.target, v = data(f), m = $('#authMsg'); if (b.disabled) return; m.className = 'small'; m.textContent = '';
      if (UX.bad(f, [[m9(v.mobile).length !== 9 && f.mobile, 'Enter your mobile, like 0412 345 678.'], [!/^(\d{4}|\d{6})$/.test(v.pin.trim()) && f.pin, 'Your PIN is 4 or 6 numbers.']])) return;
      UX.hidePw(f); b.disabled = true; m.textContent = 'Signing in…';
      try { await DB.auth.pin(v.mobile, v.pin.trim()); start(); }
      catch (err) { m.textContent = ''; f.pin.value = ''; UX.bad(f, [[f.pin, navigator.onLine ? err.message : 'You\'re offline. The hub needs the internet to sign you in.']]); f.pin.focus(); }
      b.disabled = false; };
    return;
  }
  $('#authForm').onsubmit = async e => {
    e.preventDefault(); const v = data(e.target), m = $('#authMsg'), pw = e.target.password;
    if (b.disabled) return; UX.bad(e.target, []); UX.hidePw(e.target); b.disabled = true; m.className = 'small'; m.textContent = v.password ? 'Signing in…' : 'Sending…';
    try { if (v.password) { await DB.auth.password(v.email, v.password); start(); } else { await DB.auth.link(v.email); codeBox(v.email); setTimeout(() => { b.disabled = false; }, 60000); return; } }
    catch (err) { if (/invalid login/i.test(err.message)) UX.bad(e.target, [[pw, 'That email and password don\'t match. Try again, or leave the password blank to get an email link.']]), m.textContent = ''; else m.textContent = /rate limit|over_email/i.test(err.message) ? 'The hub has sent too many sign-in emails in the last hour, so this one wasn\'t sent. Please wait an hour and try once more.' : /saving new user/i.test(err.message) ? 'A sign-in email is already on its way. Check your inbox (and junk folder).' : err.message; }
    b.disabled = false;
  };
}

// the sign-in email also carries a 6-digit code: typing it here signs in inside the installed app (an iPhone Home Screen app
// keeps its own sign-in, so tapping the link would only sign in Safari)
function codeBox(email) {
  const m = $('#authMsg');
  m.innerHTML = `Check your email. <b>On this phone as an app?</b> Type the 6-digit code from the email here, instead of tapping the link.
    <div class="row" style="gap:8px;margin-top:8px"><input id="otpIn" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="Code from the email" style="flex:1"><button class="btn pri" id="otpGo" type="button">Sign in</button></div>`;
  const go = async () => { const t = $('#otpIn').value.replace(/\D/g, ''); if (t.length < 6) return; $('#otpGo').disabled = true;
    try { await DB.auth.code(email, t); start(); } catch (e) { $('#otpGo').disabled = false; toast(/expired|invalid/i.test(e.message) ? 'That code didn\'t work. Check it, or ask for a new email.' : e.message); } };
  $('#otpGo').onclick = go; $('#otpIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; $('#otpIn').focus();
}
let starting = false;
async function start() {
  if (starting) return; starting = true;
  try {
    const sess = await DB.auth.session(); if (!sess) { hubSet(''); return authScreen(); }
    S.me = await DB.rpc('link_me', { p_name: null });
    if (!S.me || !S.me.id) return authScreen(`${esc(sess.user.email)} is not on the staff list yet. Ask the owner to add you in Settings → Staff access. <button class="btn sm" onclick="DB.auth.out().then(()=>location.reload())">Sign out</button>`);
    if (S.me.active === false) { S.me = null; return authScreen('Your sign-in is switched off. Ask an owner to turn it back on. <button class="btn sm" onclick="DB.auth.out().then(()=>location.reload())">Sign out</button>'); }
    await load(); hubStart(); navStart(); draw(); window.scrollTo(0, TRAIL.y[TRAIL.i] || 0); sweep().then(() => { UI.keepScroll = true; draw(); });
    setInterval(() => sweep().then(() => { if (!$('#modal') && !(UI.hf && !UI.hf.done) && !UI.hlOpen && !location.hash.startsWith('#/kiosk')) { UI.keepScroll = true; draw(); } }), 5 * 60 * 1000);
  } catch (e) { console.error(e); authScreen(!navigator.onLine || /failed to fetch|network/i.test(e.message) ? 'You\'re offline. The hub needs the internet to load classes and families. <button class="btn sm" onclick="location.reload()">Try again</button>' : 'Could not load: ' + esc(e.message)); }
  finally { if (!S.me || !S.me.id) starting = false; }
}
// ---------- parent links: website bookings, waitlists, referrals, parent app ----------
function pageUrl(path, tok) { return new URL(path + '/', location.href.split('#')[0].split('?')[0]).href + '?t=' + tok + (DB.demo ? '&demo=1' : ''); }
function newTok() { const a = new Uint8Array(32); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, '0')).join(''); }
// a booking link that says which ad it was on: ?utm_source=facebook&utm_campaign=summer-acro-video
function adLink() {
  const b = $('#adLink'); if (!b) return; const v = n => b.querySelector(`[name=${n}]`).value, u = new URL(v('page'));
  u.searchParams.set('utm_source', v('where')); const ad = v('ad').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''); if (ad) u.searchParams.set('utm_campaign', ad); $('#adOut').value = u.href;
}
['input', 'change'].forEach(t => document.addEventListener(t, e => { if (e.target.closest && e.target.closest('#adLink')) adLink(); }));
function copyText(t, msg) { navigator.clipboard.writeText(t).then(() => toast(msg || 'Link copied'), () => prompt('Copy this link', t)); }
function webNew() { return (S.pass_requests || []).filter(r => r.status === 'new'); }
function wlAccepted() { return (S.waitlist || []).filter(w => w.status === 'accepted'); }
const offerLive = w => w.status === 'offered' && Date.parse(w.offered_at) > Date.now() - 48 * 36e5;
function openSpots() { return S.classes.filter(c => c.active && regularCount(c.id) < c.capacity && (S.waitlist || []).some(w => w.class_id === c.id && w.status === 'waiting') && !(S.waitlist || []).some(w => w.class_id === c.id && (offerLive(w) || w.status === 'accepted'))); }
function rewardsDue() { return (S.referrals || []).filter(r => r.status === 'earned'); }
const wlName = w => w.student_id && S._students[w.student_id] ? sname(S._students[w.student_id]) : (w.name || 'Someone');
const passTabsFor = () => [...(may('passes.list:read') ? ['running', 'follow', 'joined', 'no'] : []), ...(may('passes.joining:read') ? ['forms'] : []), ...(may('passes.web:read') ? ['web'] : []), ...(may('passes.referrals:read') ? ['refer'] : [])];
function passTabs(tab, sets) {
  const seen = passTabsFor();
  return `<div class="tabs">${[['running', 'Running'], ['follow', 'Follow up'], ['joined', 'Joined'], ['no', 'Not joining']].filter(x => seen.includes(x[0])).map(([k, l]) => `<button data-act="pass-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l} (${sets[k].length})</button>`).join('')}
    ${seen.includes('forms') ? `<button data-act="pass-tab" data-v="forms" class="${tab === 'forms' ? 'on' : ''}">Joining forms${joinsOpen().filter(j => !j.why).length ? ` (${joinsOpen().filter(j => !j.why).length})` : ''}</button>` : ''}${seen.includes('web') ? `<button data-act="pass-tab" data-v="web" class="${tab === 'web' ? 'on' : ''}">From the website${webNew().length ? ` (${webNew().length})` : ''}</button>` : ''}${seen.includes('refer') ? `<button data-act="pass-tab" data-v="refer" class="${tab === 'refer' ? 'on' : ''}">Referrals${rewardsDue().length ? ` (${rewardsDue().length})` : ''}</button>` : ''}</div>`;
}
const webPay = r => !seePaid() ? ({ paid: chip('Paid by card', 'ok'), pending: chip('Not paid yet', 'warn'), studio: chip('To pay at the studio') }[r.pay_status] || '') : r.pay_status === 'paid' ? chip(`Paid ${money(r.amount)} by card`, 'ok') : r.pay_status === 'pending' ? chip(`${money(r.amount)} not paid yet`, 'warn') : r.pay_status === 'studio' ? chip(`${money(r.amount)} to pay at the studio`) : '';
function webItem(r) {
  const c = cls(r.class_id), one = r.kind === 'one', full = c && (one && r.start_date ? r.status === 'new' && bkLeft(c, r.start_date) < 1 : regularCount(c.id) >= c.capacity), refF = r.referrer_family_id && S._families[r.referrer_family_id];
  return `<div class="item stack-m"><span class="av">${esc(((r.child_first || '?')[0] + ((r.child_last || '')[0] || '')).toUpperCase())}</span><div class="grow"><div class="t">${esc(r.child_first)} ${esc(r.child_last || '')} <span class="muted small" style="font-weight:400">${esc(yearLabel(r.school_year))}</span> ${chip(one ? 'Free trial' : 'Class pass', 'brand')} ${r.status === 'new' ? '' : st(r.status === 'waitlist' ? 'Waitlist' : r.status === 'declined' ? 'Not now' : r.status)} ${full ? chip('Class full', 'err') : ''} ${webPay(r)}</div>
    <div class="s">${c ? 'Wants ' + esc(c.name) + ' ' + (one && r.start_date ? fmtD(r.start_date) : DAYS[c.day].slice(0, 3)) + ' ' + fmtT(c.start_time) : 'No class picked'}${r.start_date && !(one && c) ? (one ? ' on ' : ' from ') + fmtD(r.start_date) : ''} · ${esc(r.parent_first)} ${esc(r.parent_last || '')} · <a href="tel:${esc(r.mobile)}">${esc(r.mobile)}</a>${r.email ? ' · ' + esc(r.email) : ''}</div>${one ? palText(r) : ''}${!one && r.status === 'new' && !r.wait && r.pay_status !== 'pending' ? passLine(c, passPicks('request_id', r.id)) : ''}
    <div class="s">${r.source ? esc(r.source) + ' · ' : ''}${r.utm ? 'link: ' + esc(r.utm) + ' · ' : ''}${refF ? `${icon('gift').replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px"')} referred by <a href="#/family/${refF.id}">${esc(fname(refF))}</a> · ` : r.ref_code ? 'code ' + esc(r.ref_code) + ' · ' : ''}received ${fmtTS(r.created_at)} · ${r.consent_at ? 'parent agreed' : 'parent\'s OK not recorded'}${r.medical ? ' · ' + chip('Medical: ' + r.medical, 'err') : ''}${r.photo_ok === false ? ' · no photos' : ''}${r.marketing_ok === false ? ' · no news or offers' : ''}${r.note ? ' · "' + esc(r.note) + '"' : ''}</div></div>
    ${r.status === 'new' ? `<div class="acts"><button class="btn sm pri" data-act="web-book" data-id="${r.id}">${one ? 'Book trial' : 'Book pass'}</button>${c ? `<button class="btn sm" data-act="web-wait" data-id="${r.id}">Waitlist</button>` : ''}<button class="btn sm" data-act="web-no" data-id="${r.id}">Not now</button></div>` : r.family_id ? `<a class="btn sm" href="#/family/${r.family_id}">Family</a>` : ''}</div>`;
}
function passesExtra(tab, sets) {
  const top = head('Class passes', 'Free trials of one class, and the 7-day Unlimited Class Pass: every class for their age for a week.', `<button class="btn" data-act="book-link">${icon('link')} Booking page links</button><button class="btn pri" data-act="pass-new">Book a trial</button>`) + passTabs(tab, sets);
  if (tab === 'web') {
    const open = webNew().sort((a, b) => a.created_at.localeCompare(b.created_at)), done = (S.pass_requests || []).filter(r => r.status !== 'new').sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30);
    return top + `<div class="card">${open.length ? `<div class="list">${open.map(webItem).join('')}</div>` : emptyCard('web', 'No new website bookings', 'Put the free trial link on the website and in Instagram. Bookings land here for you to confirm.')}</div>
      ${done.length ? `<h3 style="margin:16px 0 8px">Handled</h3><div class="card"><div class="list">${done.map(webItem).join('')}</div></div>` : ''}`;
  }
  const rs = (S.referrals || []).slice().sort((a, b) => ({ earned: 0, pending: 1, given: 2 }[a.status] - { earned: 0, pending: 1, given: 2 }[b.status]) || b.created_at.localeCompare(a.created_at));
  return top + `<div class="card"><p class="muted small" style="margin-top:0">Every family has a code in their parent app. When a friend books with it and then joins, the reward shows here to give. Reward: <b>${esc(S.studio.referral_reward || 'not set')}</b>${may('settings.studio') ? ' (change it in Settings)' : ''}.</p>
    ${rs.length ? `<div class="list">${rs.map(r => `<div class="item stack-m"><div class="grow"><div class="t"><a href="#/family/${r.referrer_family_id}" style="color:inherit">${esc(fname(fam(r.referrer_family_id)))}</a> brought <a href="#/family/${r.new_family_id}" style="color:inherit">${esc(fname(fam(r.new_family_id)))}</a></div><div class="s">${r.status === 'pending' ? 'On a class pass, not joined yet' : r.status === 'earned' ? 'Joined. Reward to give: ' + esc(r.reward || S.studio.referral_reward || '') : 'Reward given'} · ${fmtD(r.created_at.slice(0, 10))}</div></div>${r.status === 'earned' ? `<button class="btn sm pri" data-act="ref-given" data-id="${r.id}">Mark given</button>` : chip(r.status === 'pending' ? 'Waiting' : 'Given', r.status === 'given' ? 'ok' : '')}</div>`).join('')}</div>` : emptyCard('gift', 'No referrals yet', 'They appear when someone books through a family\'s link.')}</div>`;
}
function famParent(f) {
  const t = f.portal_token;
  const by = f.referred_by && S._families[f.referred_by], brought = (S.referrals || []).filter(r => r.referrer_family_id === f.id), wl = (S.waitlist || []).filter(w => w.family_id === f.id && ['waiting', 'offered', 'accepted'].includes(w.status));
  if (!may('families.app:read')) return '';
  return `<section class="card"><h2>Parent app</h2><p class="muted small" style="margin-top:0">Their own page: classes, make-up booking, medical and photo details, shows and fees, and their friend code.</p>
    ${t ? `<div class="row"><button class="btn sm pri" data-act="portal-copy" data-id="${f.id}">${icon('link')} Copy link</button>${ghlOn() && may('inbox.send') && f.mobile ? `<button class="btn sm" data-act="portal-text" data-id="${f.id}">${icon('text')} Text it</button>` : ''}<a class="btn sm" target="_blank" rel="noopener" href="${esc(pageUrl('me', t))}">Open</a><button class="btn sm" data-act="portal-new" data-id="${f.id}" title="Stops the old link working">New link</button></div>` : '<p class="small">No link yet.</p>'}
    <div class="list" style="margin-top:8px">
      <div class="item"><div class="grow small">Friend code <b>${esc(f.referral_code || '')}</b>${by ? ` · referred by <a href="#/family/${by.id}">${esc(fname(by))}</a>` : ''}${brought.length ? ` · brought ${brought.length} famil${brought.length === 1 ? 'y' : 'ies'}${brought.some(r => r.status === 'earned') ? ' ' + chip('Reward to give', 'warn') : ''}` : ''}</div></div>
      ${wl.map(w => `<div class="item"><div class="grow small">Waitlist: ${esc(wlName(w))} for <a href="#/class/${w.class_id}">${esc(classLabel(cls(w.class_id)))}</a> ${chip(w.status === 'offered' ? 'Offered' : w.status === 'accepted' ? 'Accepted' : 'Waiting', w.status === 'accepted' ? 'ok' : '')}</div></div>`).join('')}
    </div></section>`;
}
function waitCard(c) {
  const ws = (S.waitlist || []).filter(w => w.class_id === c.id && ['waiting', 'offered', 'accepted'].includes(w.status)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const free = Math.max(0, c.capacity - regularCount(c.id));
  return `<section class="card"><div class="row between"><h2>Waitlist${ws.length ? ' (' + ws.length + ')' : ''}</h2><button class="btn sm" data-act="wl-add" data-id="${c.id}">${icon('plus')} Add</button></div>
    <p class="muted small" style="margin-top:0">${free ? `${free} spot${free === 1 ? '' : 's'} free right now.` : 'Class is full.'} Offer a spot and the family gets a link to say yes or no within 48 hours.</p>
    ${ws.length ? `<div class="list">${ws.map((w, i) => { const live = offerLive(w); return `<div class="item stack-m"><span class="av">${i + 1}</span><div class="grow"><div class="t">${w.family_id ? `<a href="#/family/${w.family_id}" style="color:inherit">${esc(wlName(w))}</a>` : esc(wlName(w))} ${w.status === 'accepted' ? chip('Said yes', 'ok') : w.status === 'offered' ? chip(live ? 'Offered ' + (ago(w.offered_at) === 'now' ? 'just now' : ago(w.offered_at) + ' ago') : 'Offer ended', live ? 'warn' : 'err') : ''}</div><div class="s">${w.mobile ? esc(w.mobile) + ' · ' : ''}added ${fmtD(w.created_at.slice(0, 10))}${w.note ? ' · ' + esc(w.note) : ''}</div></div>
      <div class="acts">${w.status === 'accepted' ? `<button class="btn sm pri" data-act="wl-enrol" data-id="${w.id}">Enrol</button>` : w.status === 'offered' && live ? `<button class="btn sm" data-act="wl-copy" data-id="${w.id}">Copy link</button>` : `<button class="btn sm ${free ? 'pri' : ''}" data-act="wl-offer" data-id="${w.id}">Offer spot</button>`}<button class="btn sm" data-act="wl-del" data-id="${w.id}">Remove</button></div></div>`; }).join('')}</div>` : '<p class="empty">Nobody waiting.</p>'}</section>`;
}
// one child's pass as a week: a column a day, each class a button
function passWeekGrid(k, i, t, fid, can) {
  const l = [...(k.start ? [{ ...k.start, on: true, first: true }] : []), ...k.classes.map((c, j) => ({ ...c, j }))].sort((a, b) => (a.d + a.start).localeCompare(b.d + b.start));
  return `<div class="pwk">${Array.from({ length: 7 }, (_, n) => addDays(k.from, n)).map(d => { const day = l.filter(c => c.d === d); return `<div class="pwk-d"><h4>${fmtD(d)}</h4><div>${day.map(c => { const why = c.first ? 'First class' : c.on ? 'Booked' : c.full ? 'Full' : c.clash ? 'Same time as ' + esc(c.clash) : !c.open ? 'Started' : can ? 'Add' : 'Not booked', body = `<b>${esc(c.name)}</b><span>${fmtT(c.start)}</span><small>${why}</small>`;
    return c.first || !can || !c.open || (!c.on && (c.full || c.clash)) ? `<div class="pwk-c ${c.on ? 'on' : 'no'}">${body}</div>` : `<button type="button" class="pwk-c ${c.on ? 'on' : ''}" id="pw-${i}-${c.j}" data-act="pass-week-set" data-t="${esc(t)}" data-f="${fid}" data-k="${k.id}" data-c="${c.id}" data-d="${c.d}" aria-pressed="${!!c.on}">${body}</button>`; }).join('') || '<p class="muted small">No classes</p>'}</div></div>`; }).join('')}</div>`;
}
function passWeekDraw(t, fid, w, err) {
  const box = $('#pwBox'); if (!box) return; const u = passUrl(t), can = may('passes.list');
  box.innerHTML = `<p class="small ${err ? 'hf-warn' : 'muted'}" role="status" style="margin-top:0">${esc(err || 'Every class for their age in the seven days. Each one holds a spot and shows on that day\'s roll.')}</p>
    ${w.kids.map((k, i) => `<h3 style="margin:16px 0 4px">${esc(k.first)} <span class="muted small" style="font-weight:400">${fmtD(k.from)} to ${fmtD(k.to)}</span></h3><p class="small" style="margin:0 0 4px">${passCount(k.classes.filter(c => c.on).length + (k.start ? 1 : 0), (x => x ? passVisits(x) : null)(S.trials.find(x => x.id === k.id)))}</p>${k.state !== 'on' ? `<p class="muted small">${{ pay: 'Not paid yet.', wait: 'Waiting for a first class.', over: 'Finished.', off: 'Not running.' }[k.state]}</p>` : !k.classes.length ? '<p class="muted small">No other classes for their age that week.</p>' : passWeekGrid(k, i, t, fid, can)}`).join('')}
    <h3 style="margin:20px 0 4px">Their own link</h3><p class="muted small" style="margin:0 0 8px">Send this so the family can pick and change their classes themselves.</p><div class="row"><button class="btn sm pri" data-act="copy-url" data-u="${esc(u)}">Copy link</button><a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener">Open</a></div>`;
}
function wlSummary() {
  const by = {}; (S.waitlist || []).filter(w => ['waiting', 'offered', 'accepted'].includes(w.status)).forEach(w => by[w.class_id] = (by[w.class_id] || 0) + 1);
  const ids = Object.keys(by).filter(id => cls(id)); if (!ids.length) return '';
  return `<div class="card" style="margin-bottom:12px;padding:10px 14px"><span class="b">Waitlists:</span> ${ids.map(id => { const c = cls(id); return `<a href="#/class/${id}" style="margin-right:10px;white-space:nowrap">${esc(c.name)} ${DAYS[c.day].slice(0, 3)} ${fmtT(c.start_time)} (${by[id]})${regularCount(id) < c.capacity ? ' ' + chip('spot free', 'ok') : ''}</a>`; }).join('')}</div>`;
}
Object.assign(ACT, {
  'book-link': () => { const at = p => new URL(p, location.href.split('#')[0].split('?')[0]).href + (DB.demo ? '?demo=1' : ''), u = at('trial/'), u2 = at('book/'); const link = (t, d, u) => `<h3 style="margin:16px 0 4px">${t}</h3><p class="muted small" style="margin:0 0 8px">${d}</p><input readonly value="${esc(u)}" onclick="this.select()" aria-label="${t} link"><div class="row" style="margin-top:8px"><button class="btn pri" data-act="copy-url" data-u="${esc(u)}">Copy link</button><a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Open</a></div>`;
    modal('Website booking pages', `<p style="margin-top:0">Put these on the website and in Instagram. Bookings arrive under Class passes, From the website, for you to confirm.</p>${link('Free trial', 'One class, free. Parents pick the class, day and time.', u)}${link('7-day class pass', 'Every class for their age for a week.', u2)}<p class="muted small">Add <code>?style=ballet</code> to the free trial link to pre-pick a class. Families' friend links add <code>?ref=CODE</code>.</p>
    <h3 style="margin:20px 0 4px">Link for an ad or post</h3><p class="muted small" style="margin:0 0 10px">Use a different link for each ad. The Dashboard then shows how many bookings each one brought.</p>
    <div class="form" id="adLink">${(() => { const ev = (S.events || []).filter(e => e.slug && e.pack === 'live'); return field('Page', `<select name="page">${opt(u, 'Free trial booking', u)}${opt(u2, 'Class pass booking', u)}${ev.map(e => opt(eventUrl(e), e.name, u)).join('')}</select>`); })()}${field('Where will it go?', `<select name="where">${['Facebook', 'Instagram', 'Google', 'Email', 'Flyer', 'Other'].map(x => opt(x.toLowerCase(), x, 'facebook')).join('')}</select>`)}${field('Name for this ad', inp('ad', '', 'text', 'maxlength="50" placeholder="e.g. Summer acro video"'))}</div>
    <input readonly id="adOut" onclick="this.select()" aria-label="Link for this ad" style="margin-top:10px"><div class="row" style="margin-top:10px"><button class="btn" data-act="ad-copy">Copy ad link</button></div>`, { nofocus: true }); adLink(); },
  'ad-copy': () => { const x = $('#adLink [name=ad]'); if (!x.value.trim()) return UX.bad($('#adLink'), [[x, 'Give this ad a name first.']]); copyText($('#adOut').value, 'Ad link copied'); },
  'copy-url': d => copyText(d.u),
  // the same picker the family has, through their link: spots, clashes and closed days are checked in the database
  'pass-week': d => guard(async () => { const w = await DB.rpc('pass_week_get', { p_token: d.t }); if (!w) return toast('This pass isn\'t running any more'); modal('Class pass: their classes', '<div id="pwBox"></div>', { nofocus: true, wide: true }); passWeekDraw(d.t, d.f, w); }),
  'pass-week-set': (d, el) => guard(async () => { if (el.getAttribute('aria-busy')) return; el.setAttribute('aria-busy', 'true'); let err = '', w; try { w = await DB.rpc('pass_week_set', { p_token: d.t, p_kid: d.k, p_class: d.c, p_date: d.d, p_on: el.getAttribute('aria-pressed') !== 'true' }); } catch (e) { err = e.message; w = await DB.rpc('pass_week_get', { p_token: d.t }); }
    await refresh(['pass_picks']); passWeekDraw(d.t, d.f, w, err); const x = document.getElementById(el.id); if (x) x.focus({ preventScroll: true }); }),
  'web-book': d => { const r = S.pass_requests.find(x => x.id === d.id); if (r && r.pay_status === 'pending' && !confirm(`They haven't paid${seePaid() ? ` the ${money(r.amount)}` : ''} online yet. Book it anyway? Only do this if they are paying at the studio.`)) return; return bkWeb(d.id); },
  'web-wait': d => guard(async () => {
    const r = S.pass_requests.find(x => x.id === d.id), f = famBy9(m9(r.mobile));
    await DB.insert('waitlist', { class_id: r.class_id, family_id: f ? f.id : null, name: r.child_first + ' ' + (r.child_last || r.parent_last || ''), mobile: r.mobile, note: `Website booking. Parent ${r.parent_first}${r.school_year ? ', ' + yearLabel(r.school_year) : ''}` });
    await DB.update('pass_requests', r.id, { status: 'waitlist', family_id: f ? f.id : null }); await refresh(['waitlist', 'pass_requests']);
  }, 'Added to the class waitlist'),
  'web-no': d => guard(async () => { await DB.update('pass_requests', d.id, { status: 'declined' }); await refresh(['pass_requests']); }),
  'ref-given': d => guard(async () => { await DB.update('referrals', d.id, { status: 'given' }); await refresh(['referrals']); }, 'Marked as given'),
  'portal-copy': d => copyText(pageUrl('me', fam(d.id).portal_token), 'Parent app link copied'),
  'portal-text': d => { const f = fam(d.id), a = S._auto.portal_invite; ACT['text-family']({ id: f.id, text: render(a ? a.body : 'Your Ascendance parent app: {link}', vars(f, kids(f.id), { link: pageUrl('me', f.portal_token) })) }); },
  'portal-new': d => { if (!confirm('Make a new parent app link? The old link stops working straight away.')) return; guard(async () => { await DB.update('families', d.id, { portal_token: newTok() }); await refresh(['families']); }, 'New link made'); },
  'wl-add': d => { UI.wl = { cid: d.id }; modal('Add to the waitlist', `<p class="muted small">Find a current student, or type a new family's details.</p><input data-input="wlq" placeholder="Search students" aria-label="Search students"><div id="wlres" class="list" style="margin-top:6px"></div>
    <form class="form" data-form="wl-add" style="margin-top:10px"><input type="hidden" name="student_id" id="wlSid">${field('Child', inp('name', '', 'text', 'required id="wlName"'))}${field('Parent mobile', inp('mobile', '', 'tel', 'id="wlMob"'))}${field('Note', inp('note', '', 'text', 'placeholder="e.g. can only do Tuesdays"'), 'full')}<div class="full"><button class="btn pri">Add to waitlist</button></div></form>`); },
  'wl-pick': d => { const s = S._students[d.s]; $('#wlSid').value = s.id; $('#wlName').value = sname(s); $('#wlMob').value = fam(s.family_id).mobile || ''; $('#wlres').innerHTML = ''; },
  'wl-offer': d => guard(async () => {
    const w = S.waitlist.find(x => x.id === d.id), c = cls(w.class_id), at = new Date().toISOString();
    await DB.update('waitlist', w.id, { status: 'offered', offered_at: at });
    const s = w.student_id && S._students[w.student_id], f = w.family_id ? fam(w.family_id) : { id: null, parent_first: '', parent_last: '', mobile: w.mobile };
    const v = vars(f, s ? [s] : [{ first: (w.name || '').split(' ')[0] }], { link: pageUrl('spot', w.token), class: `${c.name} on ${DAYS[c.day]}s at ${fmtT(c.start_time)}` });
    if (!f.parent_first) v.parent = 'there';
    await queue('spot_offer', f, v, 'spot_offer:' + w.id + ':' + at.slice(0, 16));
    await refresh(['waitlist', 'outbox']);
    modal('Spot offered to ' + wlName(w), `<p>They have 48 hours to say yes or no at this link. ${S._auto.spot_offer && S._auto.spot_offer.mode === 'send' ? 'The text is on its way.' : 'The text is in Messages (Record only), so send the link yourself:'}</p><input readonly value="${esc(pageUrl('spot', w.token))}" onclick="this.select()" aria-label="Offer link"><div class="row" style="margin-top:10px"><button class="btn pri" data-act="wl-copy" data-id="${w.id}">Copy link</button>${ghlOn() && w.family_id && f.mobile ? `<button class="btn" data-act="text-family" data-id="${w.family_id}" data-text="${esc(render((S._auto.spot_offer || {}).body || '{link}', v))}">${icon('text')} Text it</button>` : ''}</div>`);
  }),
  'wl-copy': d => copyText(pageUrl('spot', S.waitlist.find(x => x.id === d.id).token)),
  'wl-enrol': d => guard(async () => {
    const w = S.waitlist.find(x => x.id === d.id), c = cls(w.class_id);
    if (w.student_id) {
      if (!activeEnrol(w.student_id).some(e => e.class_id === c.id)) await DB.insert('enrolments', { student_id: w.student_id, class_id: c.id, start_date: nextDate(c.day) });
      await DB.update('waitlist', w.id, { status: 'enrolled' }); await refresh(); toast(`${wlName(w)} is in ${c.name} from ${fmtD(nextDate(c.day))}`);
    } else {
      await DB.update('waitlist', w.id, { status: 'enrolled' }); await refresh();
      const n = String(w.name || '').trim().split(/\s+/); passForm({ mobile: w.mobile || '', first: n[0] || '', last: n.slice(1).join(' '), first_class_id: c.id });
      toast('New family: book their class pass, then start the membership');
    }
  }),
  'wl-del': d => { if (!confirm('Take them off the waitlist?')) return; guard(async () => { await DB.del('waitlist', d.id); await refresh(['waitlist']); }); }
});
FORMS['wl-add'] = async (f, v) => {
  const s = v.student_id && S._students[v.student_id], fm = s ? fam(s.family_id) : famBy9(m9(v.mobile));
  await DB.insert('waitlist', { class_id: UI.wl.cid, student_id: s ? s.id : null, family_id: fm ? fm.id : null, name: v.name.trim(), mobile: blank(v.mobile), note: blank(v.note) });
  closeModal(); await refresh(['waitlist']); toast('Added to the waitlist');
};
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.input === 'wlq') { $('#wlSid').value = ''; const q = e.target.value.toLowerCase().trim(); $('#wlres').innerHTML = q.length < 2 ? '' : S.students.filter(s => s.status !== 'past' && sname(s).toLowerCase().includes(q)).slice(0, 6).map(s => `<button type="button" class="item btn" style="justify-content:flex-start" data-act="wl-pick" data-s="${s.id}"><b>${esc(sname(s))}</b>&nbsp;<span class="muted small">${esc(yearLabel(s.school_year))} · ${esc(fname(fam(s.family_id)))}</span></button>`).join(''); } });

// ---------- The hubs (30 Dec 2026): staff choose admin, instructor or member when they open the hub, and can switch any time ----------
// There is no separate setting: which hubs someone gets comes from what Settings → Staff access already lets them open.
// A new screen for teachers must be named in INSTRUCTOR. Every other screen is in the admin hub only.
const INSTRUCTOR = ['today', 'timetable', 'class', 'progress', 'learn', 'grading', 'families', 'family', 'events', 'build', 'eventpack', 'ideas', 'privates', 'calendar', 'incidents', 'problems', 'roster', 'kiosk', 'tv'];
const HUBS = { admin: ['Admin hub', 'Families, bookings, memberships, messages and settings', 'dashboard'], instructor: ['Instructor hub', 'Your classes, rolls, skills and lessons', 'learn'], member: ['Member hub', 'What families see in their own app', 'families'] };
const inHub = (k, h) => h === 'admin' || !NAV.some(x => x[0] === k) || INSTRUCTOR.includes(k);
function hubsFor() {
  const out = [];
  if (NAV.some(([k]) => k !== 'hd' && !INSTRUCTOR.includes(k) && canOpen(k))) out.push('admin');
  if (S.me.role === 'teacher' || may('learn.lessons:read|timetable.roll:read|progress.stars:read')) out.push('instructor');
  if (!out.length) out.push('admin'); // everything switched off: just My Day
  if (canOpen('member')) out.push('member');
  return out;
}
// kept for this tab until it's closed, so a refresh doesn't ask again but opening the hub does
const hubSaved = () => { try { return sessionStorage.getItem('hub'); } catch (e) { return UI.hub; } };
const hubSet = h => { UI.hub = h; try { if (h) sessionStorage.setItem('hub', h); else sessionStorage.removeItem('hub'); } catch (e) {} };
/** The staff hub on screen, 'admin' or 'instructor'. Checked against their permissions each time, so a choice they've lost doesn't stick. */
const hubNow = () => { const h = hubSaved(), l = hubsFor(); return h !== 'member' && l.includes(h) ? h : l[0]; };
/** Opening the hub asks which one. A link to a certain screen goes straight there. */
function hubStart() {
  if (hubSaved()) return;
  if (['', '#', '#/', '#/today'].includes(location.hash) && !locked() && hubsFor().length > 1) history.replaceState(history.state, '', '#/hubs'); else hubSet(hubNow());
}
function barePage(html) { const id = (document.activeElement || {}).id; $('#app').innerHTML = html; UI.keepScroll = false; Back.sync(); const el = id && document.getElementById(id); if (el) { el.focus(); if (el.value) el.setSelectionRange(el.value.length, el.value.length); } }
const hubSwitch = () => hubsFor().length > 1 ? `<a class="hub-sw" href="#/hubs" aria-label="${HUBS[hubNow()][0]}. Switch hub"><span>${HUBS[hubNow()][0].replace(' hub', '<i> hub</i>')}</span>${icon('swap')}</a>` : '';
function hubsPage() {
  return `<main class="hubs" id="main"><img class="hubs-logo" src="img/logo.png" alt="Ascendance Academy"><h1>Hi ${esc(S.me.name.split(' ')[0])}, where to?</h1>
    <nav class="hubs-list" aria-label="Choose a hub">${hubsFor().map(h => `<a class="hubs-go" href="${h === 'member' ? '#/member' : '#/today'}" data-act="${h === 'member' ? 'hub-member' : 'hub-go'}" data-h="${h}"><span class="ic">${icon(HUBS[h][2])}</span><span><b>${HUBS[h][0]}</b><small>${HUBS[h][1]}</small></span>${icon('chev')}</a>`).join('')}</nav>
    ${DB.demo ? '' : '<button class="btn" data-act="signout">Sign out</button>'}</main>`;
}
// The member hub is each family's own app, so staff open their own family's, or look someone up
const hubMine = f => { const me = m9(S.me.mobile), em = (S.me.email || '').trim().toLowerCase(); return (me.length === 9 && [f.mobile, f.mobile2].some(x => m9(x) === me)) || (!!em && (f.email || '').trim().toLowerCase() === em); };
function memberPage() {
  const all = S.families.filter(f => f.portal_token && f.status !== 'past'), mine = all.filter(hubMine), w = (UI.hubQ || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const found = w.length ? all.filter(f => { const t = (fname(f) + ' ' + kids(f.id).map(sname).join(' ')).toLowerCase(); return w.every(x => t.includes(x)); }) : [];
  const row = (f, own) => `<a class="hubs-go" href="${esc(pageUrl('me', f.portal_token))}&staff=${own ? 'own' : '1'}"><span><b>${own ? 'Your family' : esc(fname(f))}</b><small>${esc(listNames(kids(f.id).map(s => s.first)) || 'No children yet')}</small></span>${icon('chev')}</a>`;
  return `<main class="hubs" id="main"><a class="btn hubs-back" href="#/hubs">‹ All hubs</a><h1>Member hub</h1><p class="muted">Open a family's app the way they see it. It's the real one, so anything you book or change in there counts.</p>
    <nav class="hubs-list" aria-label="Families">${mine.map(f => row(f, true)).join('')}</nav>
    <label class="f">Find a family<input id="hubQ" type="search" data-input="hubQ" autocomplete="off" placeholder="Parent or child's name" value="${esc(UI.hubQ || '')}"></label>
    <nav class="hubs-list" aria-label="Families found">${found.slice(0, 12).map(f => row(f)).join('')}</nav>${w.length ? `<p class="muted small" role="status">${!found.length ? 'No family with that name.' : found.length > 12 ? `Showing 12 of ${found.length}. Keep typing to narrow it down.` : ''}</p>` : ''}</main>`;
}
SCREENS.member = memberPage;
Object.assign(ACT, {
  'hub-go': (d, b, e) => { e.preventDefault(); hubSet(d.h); swapTo('#/today'); },
  'hub-member': (d, b, e) => { e.preventDefault(); if (!hubSaved()) hubSet(hubNow()); goTo('#/member'); }
});
// ---------- the side menu, and the instructor hub's My Day ----------
function navList() {
  const h = hubNow(), ok = k => canOpen(k) && inHub(k, h);
  const out = [];
  NAV.forEach(x => { if (x[0] === 'hd') out.push(x); else if (ok(x[0])) out.push(x); });
  return out.filter((x, i) => x[0] !== 'hd' || (out[i + 1] && out[i + 1][0] !== 'hd'));
}
/** The menu as [heading, screens]: null for the ones at the top, '' for the ones at the bottom. */
const navGroups = () => navList().reduce((out, x) => { if (x[0] === 'hd') out.push([x[1], []]); else out[out.length - 1][1].push(x); return out; }, [[null, []]]).filter(x => x[1].length);
// The admin hub has about 30 screens, so its groups fold. This device remembers which; the group you're in is always open.
const navFolds = () => hubNow() === 'admin' && navList().filter(x => x[0] !== 'hd').length > 12;
const navFold = () => { try { return JSON.parse(localStorage.getItem('nav-fold')) || {}; } catch (e) { return UI.navFold || {}; } };
const navShut = g => !!g && navFolds() && (navFold()[g] ?? !['Students', 'New families'].includes(g));
ACT['nav-fold'] = (d, b) => { const f = { ...navFold(), [d.g]: b.getAttribute('aria-expanded') === 'true' }; UI.navFold = f; try { localStorage.setItem('nav-fold', JSON.stringify(f)); } catch (e) {} draw(); const again = document.querySelector(`.nav-hd[data-g="${d.g}"]`); if (again) again.focus({ preventScroll: true }); };
const mobNav = () => (hubNow() === 'instructor' ? ['today', 'timetable', 'progress', 'learn'] : MOBILE_NAV).filter(canOpen);
// Who takes a class comes from the published roster (shifts.class_ids, 0072): the person rostered that day, so covers and swaps show by
// themselves. A week with no classes rostered yet uses the usual teacher set on the class. (Other statuses, and waiting changes, are not shown to staff.)
const clsShifts = (from, to) => (S.shifts || []).filter(x => x.date >= from && x.date <= to && (x.status || 'published') === 'published' && !x.replaces && (x.class_ids || []).length);
const clsWeek = d => { const m = dow(d) === 6 ? addDays(d, 1) : addDays(d, -dow(d)); return [0, 1, 2, 3, 4, 5].map(i => addDays(m, i)); }; // on a Sunday, the week ahead
/** Who takes this class on this day: their ids, and their names. */
const takers = (c, d) => { const w = clsWeek(d), on = clsShifts(w[0], w[5]); return on.length ? uniq(on.filter(x => x.date === d && x.class_ids.includes(c.id)).map(x => x.staff_id)) : c.teacher_id ? [c.teacher_id] : []; };
const takes = (c, d) => takers(c, d).map(i => (S._staff[i] || {}).name).filter(Boolean).join(', ');
/** My classes in the week of d: { by: 'roster', 'usual' or '' (none of mine), rostered: is anyone on classes that week, on(day): my classes that day }. */
function myWeek(d) {
  const w = clsWeek(d), all = clsShifts(w[0], w[5]), mine = all.filter(x => x.staff_id === S.me.id), by = mine.length ? 'roster' : !all.length && S.classes.some(c => c.active && c.teacher_id === S.me.id) ? 'usual' : '';
  const on = day => S.classes.filter(c => c.active && c.day === dow(day) && !closedOn(day) && (by === 'roster' ? mine.some(x => x.date === day && x.class_ids.includes(c.id)) : by === 'usual' && c.teacher_id === S.me.id)).sort((a, b) => a.start_time.localeCompare(b.start_time));
  return { by, rostered: !!all.length, days: w, on };
}
function teacherDay() {
  const t = today(), d = dow(t), my = myWeek(t), mineAll = uniq(my.days.flatMap(my.on));
  const todays = d < 6 && !closedOn(t) ? (my.by ? my.on(t) : S.classes.filter(c => c.active && c.day === d)) : [];
  const now = nowHM(), greet = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const clsCard = c => {
    const rs = roster(c.id, t), att = S.attendance.filter(a => a.class_id === c.id && a.date === t && a.status !== 'absent').length;
    const med = rs.filter(r => r.s.medical), noPic = rs.filter(r => r.s.media_ok !== true), extra = rs.filter(r => r.kind !== 'regular');
    const past = c.end_time.slice(0, 5) < now;
    const flags = [extra.length ? extra.length + ' make-up or pass' : '', med.length ? chip('Medical: ' + med.map(r => r.s.first).join(', '), 'err') : '', noPic.length ? chip(noPic.length === rs.length ? 'No photos of this class' : 'No photos: ' + noPic.map(r => r.s.first).join(', '), 'warn') : ''].filter(Boolean);
    return `<div class="item td-c${past ? ' past' : ''}"><span class="bar" style="background:${esc(progOf(c).colour)}"></span><div class="grow"><a class="t" href="#/class/${c.id}/${t}">${fmtT(c.start_time)} ${esc(c.name)}</a><div class="s">${esc((S._age[c.age_group] || {}).name || '')} · ${att ? `${att} of ${rs.length} here` : `${rs.length} booked`}</div>${flags.length ? `<div class="s td-f">${flags.join(' ')}</div>` : ''}</div>
      <div class="td-go"><a class="btn sm ${past ? '' : 'pri'}" href="#/class/${c.id}/${t}">Roll</a>${canOpen('learn') ? `<a class="btn sm" href="#/learn/c/${c.id}">Lesson plans</a>` : ''}</div></div>`;
  };
  const week = my.days.map(x => [x, my.on(x)]).filter(x => x[1].length);
  const bdays = S.students.filter(s => s.dob && s.status !== 'past' && [0, 1, 2, 3, 4, 5, 6].some(i => addDays(t, i).slice(5) === s.dob.slice(5)) && (!mineAll.length || activeEnrol(s.id).some(e => mineAll.some(c => c.id === e.class_id))));
  return head(`${greet}, ${esc(S.me.name.split(' ')[0])}`, fmtLong(t), `<a class="btn" href="#/kiosk">${icon('kiosk')} Check-in kiosk</a><button class="btn pri" data-act="inc-new">${icon('incidents')} Report an incident</button>`) +
    shiftCard() + askCard() + myCertCard() + myPrivatesCard() +
    `<div class="grid two" style="align-items:start"><div class="stack"><section class="card"><h2>${my.by ? 'Your classes today' : 'Today\'s classes'}</h2>${todays.length ? `<div class="list">${todays.map(clsCard).join('')}</div>` : `<p class="empty">${d < 6 ? 'No classes for you today.' : 'No classes today. The studio runs Monday to Saturday.'}</p>`}
      ${my.by ? '' : `<p class="muted small">${my.rostered ? 'You aren\'t rostered on a class this week, so this shows them all.' : 'The roster for this week isn\'t out yet, so this shows every class.'}</p>`}</section>${checkCard()}${gdCard()}</div>
    <div class="stack">${week.length ? `<section class="card"><h2>${d === 6 ? 'Your week ahead' : 'Your week'}</h2><div class="list">${week.map(([x, cs]) => `<div class="td-day${x === t ? ' on' : ''}"><b>${DAYS[dow(x)]}</b><div>${cs.map(c => `<a href="#/class/${c.id}/${x}"><span>${fmtT(c.start_time)}</span> ${esc(c.name)}</a>`).join('')}</div></div>`).join('')}</div></section>` : ''}
      ${bdays.length ? `<section class="card"><h2>Birthdays this week</h2><div class="list">${bdays.map(s => `<div class="item">${avS(s)}<div class="grow"><div class="t">${esc(sname(s))}</div><div class="s">${fmtD(today().slice(0, 4) + s.dob.slice(4))}</div></div></div>`).join('')}</div></section>` : ''}
      <section class="card"><h2>Quick links</h2><div class="row">${[['learn', 'Lessons'], ['progress', 'Tick off skills'], ['grading', 'Gradings', 'check'], ['events', 'Events'], ['ideas', 'Ideas']].filter(x => canOpen(x[0])).map(([k, n, i]) => `<a class="btn" href="#/${k}">${icon(i || k)} ${n}</a>`).join('')}</div></section></div></div>`;
}

// ---------- opening and closing checklists ----------
const CHECK_DEF = {
  open: ['Lights and aircon on', 'Unlock the doors and the parents\' waiting area', 'Mats out and checked for damage', 'First aid kit and ice packs stocked', 'Kiosk iPad on and charged', 'Check today\'s rolls for medical notes', 'Music and speakers working'],
  close: ['Mats away and the floor clear', 'Lost property into the box', 'Bins emptied', 'Bathrooms checked', 'Kiosk iPad on charge', 'Aircon, lights and music off', 'Doors locked and alarm on']
};
const setting = k => ((S.settings || []).find(x => x.key === k) || {}).value;
const checklists = () => Object.assign({}, CHECK_DEF, setting('checklists') || {});
function checkCard() {
  const t = today(); if (dow(t) > 5 || !may('today.checklist:read')) return '';
  const L = checklists(), list = UI.ckList || (new Date().getHours() < 15 ? 'open' : 'close');
  const ticks = (S.checklist_ticks || []).filter(x => x.date === t), done = l => L[l].filter(i => ticks.some(x => x.list === l && x.item === i)).length;
  if (!L.open.length && !L.close.length) return '';
  const all = done(list) === L[list].length;
  return `<section class="card" style="margin-bottom:14px"><div class="sec-title"><h2>${list === 'open' ? 'Opening' : 'Closing'} checklist ${all ? chip('Done', 'ok') : ''}</h2><div class="seg">${[['open', 'Opening'], ['close', 'Closing']].map(([k, l]) => `<button data-act="ck-list" data-v="${k}" class="${list === k ? 'on' : ''}">${l} ${done(k)}/${L[k].length}</button>`).join('')}</div></div>
    <div class="ck-grid">${L[list].map(i => { const x = ticks.find(y => y.list === list && y.item === i); return `<label class="check ck ${x ? 'on' : ''}"><input type="checkbox" data-act="ck-tick" data-l="${list}" data-i="${esc(i)}" ${x ? 'checked' : ''}> <span>${esc(i)}${x ? `<small>${esc(((S._staff[x.by] || {}).name || '').split(' ')[0])} ${fmtTS(x.at).split(', ').pop()}</small>` : ''}</span></label>`; }).join('')}</div></section>`;
}
function checksSettings() {
  const L = checklists();
  return `<form class="card form" data-form="checks"><p class="muted small full" style="margin-top:0">One item per line. Staff tick these on My Day each day; ticks show who and when.</p>${field('Opening', `<textarea name="open" rows="9">${esc(L.open.join('\n'))}</textarea>`)}${field('Closing', `<textarea name="close" rows="9">${esc(L.close.join('\n'))}</textarea>`)}<div class="full"><button class="btn pri">Save checklists</button></div></form>`;
}

// ---------- call scripts ----------
const SCRIPT_DEF = [
  { k: 'missing', t: 'Missed classes', b: 'Hi {parent}, it\'s {staff} from Ascendance. We\'ve missed {students} the last couple of weeks and wanted to check everything is OK.\n\nIf busy or sick: No worries at all. Would a different day or time suit better? Members can come to any class for their age, so we can mix it up.\n\nIf thinking of stopping: That\'s OK, can I ask what\'s changed? (Listen. Then offer what fits: a hold while you\'re away, a smaller plan, or a different time.)\n\nClose: Great, we\'ll see {students} on ___. Thanks {parent}!' },
  { k: 'fresh', t: 'New family check-in (week 1, 4, 8)', b: 'Hi {parent}, it\'s {staff} from Ascendance. Just a quick call to see how {students} is finding classes so far.\n\nAsk: What do they love? Anything they\'re unsure about? Is the time working for your family?\n\nTell them: they can come to any class for their age, and there\'s a parent app for make-ups and updates ({app}).\n\nWeek 4 and 8: Would they like to try another style? Acro and circus are a great add-on.\n\nClose: Thanks so much, we love having {students} here.' },
  { k: 'pass', t: 'Class pass follow-up: did they join?', b: 'Hi {parent}, it\'s {staff} from Ascendance. How did {students} go with the class pass this week?\n\nIf they loved it: Amazing! The easiest way to keep going is a weekly membership: one class a week, or unlimited. Which classes did they enjoy most? I can lock in their spot now.\n\nIf unsure: What would help you decide? Would one more class help? (Offer a time.)\n\nIf cost: Our 1 class a week plan is the most popular way to start.\n\nIf no: No problem at all. Can I ask what didn\'t quite fit? (Log the reason.)' },
  { k: 'overdue', t: 'Overdue payment', b: 'Hi {parent}, it\'s {staff} from Ascendance. Just a quick one: the last payment for {students} didn\'t go through. It happens all the time, usually a card has expired.\n\nCould you update the card in the EFC app, or I can take it over the phone now?\n\nIf money is tight: That\'s OK, thanks for telling me. Would a hold or a smaller plan help for a while?\n\nClose: Thanks {parent}, all sorted.' },
  { k: 'enquiry', t: 'New enquiry on the phone', b: 'Thanks for calling Ascendance Academy, this is {staff}.\n\nAsk: Who is the class for, and what school year are they in? Have they done dance, acro or circus before?\n\nTell them: The best way to start is our 7-day Unlimited Class Pass. They can try every class for their age for a whole week and find what they love.\n\nBook it: What day would suit for their first class? Can I grab your name, mobile and email?\n\nClose: Wear comfy clothes, hair tied up, bring a water bottle. We\'ll text you the details. See you then!' },
];
const scripts = () => { const own = setting('scripts') || []; return SCRIPT_DEF.map(d => Object.assign({}, d, own.find(x => x.k === d.k) || {})); };
function scriptsSettings() {
  return `<div class="card"><p class="muted small" style="margin-top:0">What to say on the phone. Staff open these with the "What to say" and "Script" buttons. Fill-ins: <code>{parent}</code> <code>{students}</code> <code>{staff}</code> <code>{app}</code></p>
    ${scripts().map(x => `<form class="form" data-form="script" data-k="${x.k}" style="margin-top:14px">${field('Title', inp('t', x.t, 'text', 'required'), 'full')}${field('Script', `<textarea name="b" rows="7">${esc(x.b)}</textarea>`, 'full')}<div class="full"><button class="btn sm pri">Save</button></div></form>`).join('')}</div>`;
}

// ---------- concert run sheet ----------
function runSheet(e, gs, es) {
  const gap = Number(UI.runGap ?? 2), kidsOf = g => es.filter(en => en.group_id === g.id).map(en => en.student_id);
  const clash = gs.map((g, i) => { const mine = new Set(kidsOf(g)), out = []; for (let j = Math.max(0, i - gap); j < i; j++) kidsOf(gs[j]).forEach(sid => { if (mine.has(sid)) out.push({ sid, from: j }); }); return out; });
  const n = clash.reduce((a, c) => a + c.length, 0);
  const noPic = uniq(es.map(en => en.student_id)).map(id => S._students[id]).filter(s => s && s.media_ok !== true);
  const med = uniq(es.map(en => en.student_id)).map(id => S._students[id]).filter(s => s && s.medical);
  return `<div class="card"><div class="row between"><p class="muted small" style="margin:0">The order routines go on stage. A <b>quick change</b> is a child in two routines within <select data-input="runGap" aria-label="Routines apart" style="width:auto;display:inline-block;padding:2px 6px">${[1, 2, 3, 4].map(k => opt(k, k, gap)).join('')}</select> of each other.</p>${n ? chip(n + ' quick change' + (n === 1 ? '' : 's'), 'err') : gs.length ? chip('No quick changes', 'ok') : ''}</div>
    ${gs.length ? `<div class="list" style="margin-top:8px">${gs.map((g, i) => `<div class="item stack-m run-row ${clash[i].length ? 'hot' : ''}"><span class="av">${i + 1}</span><div class="grow"><div class="t">${esc(g.name)} <span class="muted small" style="font-weight:400">${kidsOf(g).length} on stage${g.costume ? ' · ' + esc(g.costume) : ''}</span></div>
      ${clash[i].length ? `<div class="s" style="color:var(--err)">Quick change: ${clash[i].map(x => `${esc((S._students[x.sid] || {}).first || '')} (from #${x.from + 1})`).join(', ')}</div>` : ''}</div>
      <div class="acts no-print"><button class="btn sm" data-act="ev-move" data-id="${g.id}" data-v="-1" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="btn sm" data-act="ev-move" data-id="${g.id}" data-v="1" ${i < gs.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></div></div>`).join('')}</div>` : emptyCard('events', 'No routines yet', 'Add routines first, then put them in order here.')}</div>
    ${gs.length ? `<h3 style="margin:16px 0 8px">Backstage lists</h3><div class="grid two">${gs.map((g, i) => `<section class="card"><h3 style="margin:0 0 6px">#${i + 1} ${esc(g.name)}</h3><div class="small">${kidsOf(g).map(id => S._students[id]).filter(Boolean).sort((a, b) => a.first.localeCompare(b.first)).map(s => `${esc(sname(s))}${s.medical ? ' ' + chip('Medical', 'err') : ''}${s.media_ok ? '' : ' ' + photoChip(s)}`).join('<br>') || '<span class="muted">Nobody yet</span>'}</div></section>`).join('')}</div>
      <div class="grid two" style="margin-top:14px"><section class="card"><h3 style="margin-top:0">No photos or video (for the photographer)</h3>${noPic.length ? noPic.map(s => esc(sname(s)) + (s.media_ok === false ? '' : ' ' + photoChip(s)) + ` <span class="muted small">${esc(gs.filter(g => kidsOf(g).includes(s.id)).map(g => '#' + (gs.indexOf(g) + 1)).join(', '))}</span>`).join('<br>') : '<p class="muted small">Everyone is OK for photos.</p>'}</section>
      <section class="card"><h3 style="margin-top:0">Medical (for the backstage helpers)</h3>${med.length ? med.map(s => `<b>${esc(sname(s))}</b>: ${esc(s.medical)}`).join('<br>') : '<p class="muted small">No medical notes.</p>'}</section></div>` : ''}`;
}

async function levelDone(sid, skillId) {
  const k = S.skills.find(x => x.id === skillId); if (!k) return;
  const has = new Set(S.student_skills.filter(x => x.student_id === sid).map(x => x.skill_id));
  if (!S.skills.filter(x => x.discipline === k.discipline && x.level === k.level).every(x => has.has(x.id))) return;
  const s = S._students[sid], f = fam(s.family_id);
  await queue('level_complete', f, vars(f, [s], { level: k.level, discipline: k.discipline }), 'level:' + sid + ':' + k.discipline + ':' + k.level);
  toast(`${s.first} finished ${k.level} in ${k.discipline}!`); load(['outbox']);
}

Object.assign(ACT, {
  'ck-list': d => { UI.ckList = d.v; draw(); },
  'ck-tick': (d, el) => guard(async () => {
    const t = today(), ex = (S.checklist_ticks || []).find(x => x.date === t && x.list === d.l && x.item === d.i);
    if (el.checked && !ex) await DB.insert('checklist_ticks', { date: t, list: d.l, item: d.i, by: S.me.id });
    if (!el.checked && ex) await DB.del('checklist_ticks', ex.id);
    await refresh(['checklist_ticks']);
  }),
  script: d => {
    const all = scripts(), x = all.find(s => s.k === d.k) || all[0], f = d.f ? fam(d.f) : null;
    const v = f ? vars(f, kids(f.id).filter(s => s.status !== 'past')) : { parent: '(parent)', students: '(child)', staff: S.me.name.split(' ')[0], app: 'their parent app link' };
    modal('What to say', `<div class="seg" style="flex-wrap:wrap;margin-bottom:10px">${all.map(s => `<button data-act="script" data-k="${s.k}" data-f="${d.f || ''}" class="${s.k === x.k ? 'on' : ''}">${esc(s.t)}</button>`).join('')}</div><div class="card flat script"><pre>${esc(render(x.b, v))}</pre></div>${f && f.mobile ? `<div class="row" style="margin-top:10px"><a class="btn pri" href="tel:${esc(f.mobile)}">${icon('phone')} Call ${esc(f.parent_first)}</a></div>` : ''}`, { wide: true, nofocus: true });
  },
  'ev-move': d => guard(async () => {
    const g = S.event_groups.find(x => x.id === d.id), gs = evGroups(g.event_id), i = gs.indexOf(g), j = i + Number(d.v);
    if (j < 0 || j >= gs.length) return;
    [gs[i], gs[j]] = [gs[j], gs[i]];
    for (let k = 0; k < gs.length; k++) if (gs[k].sort !== k) await DB.update('event_groups', gs[k].id, { sort: k });
    await refresh(['event_groups']);
  })
});
FORMS.checks = async (f, v) => { const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40); await DB.upsert('settings', { key: 'checklists', value: { open: lines(v.open), close: lines(v.close) } }, 'key'); await refresh(['settings']); toast('Checklists saved'); };
FORMS.script = async (f, v) => { const own = (setting('scripts') || []).filter(x => x.k !== f.dataset.k).concat([{ k: f.dataset.k, t: v.t.trim(), b: v.b }]); await DB.upsert('settings', { key: 'scripts', value: own }, 'key'); await refresh(['settings']); toast('Script saved'); };
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.input === 'runGap') { UI.runGap = Number(e.target.value); draw(); } });

// ---------- roster and hours ----------
const monday = d => addDays(d, -dow(d));
const mins = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
const shiftHrs = x => Math.max(0, mins(x.end_time) - mins(x.start_time) - (x.break_min || 0)) / 60;
const entryHrs = x => x.clock_out ? Math.max(0, Date.parse(x.clock_out) - Date.parse(x.clock_in)) / 36e5 : 0;
const hrs = n => (Math.round(n * 4) / 4).toString().replace(/\.0$/, '') + 'h';
const tOf = ts => fmtT(new Date(ts).toTimeString().slice(0, 5));
const teDay = x => iso(new Date(x.clock_in)); // the studio's day, not the UTC one
const teOpen = x => !x.clock_out && Date.now() - Date.parse(x.clock_in) < 16 * 36e5; // longer than that and they forgot: clock_of() in 0087 says the same
const teCheck = () => (S.time_entries || []).filter(x => (x.flag === 'over' && x.clock_out) || (!x.clock_out && !teOpen(x)));
const pubShift = x => !x.status || x.status === 'published'; // a roster still being written isn't anyone's shift yet
const teCounts = x => !['asked', 'declined'].includes(x.flag); // an extra shift only counts once a manager approves it
const shAt = (x, k) => new Date(`${x.date}T${x[k].slice(0, 5)}`).getTime();
const shDur = ms => { const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60); return h ? h + 'h' + (m % 60 ? ' ' + m % 60 + 'm' : '') : m + ' min'; };
const myOpen = () => (S.time_entries || []).filter(x => x.staff_id === S.me.id && teOpen(x)).sort((a, b) => b.clock_in.localeCompare(a.clock_in))[0];
const myShifts = () => (S.shifts || []).filter(x => x.staff_id === S.me.id && pubShift(x)).sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));
/** The clock-in for a shift: the one linked to it, or (from before they were linked) one around that time. */
const entryFor = x => (S.time_entries || []).filter(e => e.staff_id === x.staff_id && (e.shift_id ? e.shift_id === x.id : !e.flag && !e.by && teDay(e) === x.date && Date.parse(e.clock_in) >= shAt(x, 'start_time') - 3 * 36e5 && Date.parse(e.clock_in) <= shAt(x, 'end_time'))).sort((a, b) => b.clock_in.localeCompare(a.clock_in))[0];
// who is on with you, and whether they're in: from clock_day() in the database, every 3 minutes while My Day is open
const CD = { at: 0, busy: false, team: {}, asks: [], extras: [], ends: {} };
async function clockDay(force) {
  if (CD.busy || (!force && Date.now() - CD.at < 18e4)) return; CD.busy = true;
  try { const r = await DB.rpc('clock_day', {}); CD.team = Object.fromEntries(((r || {}).team || []).map(x => [x.shift, x])); CD.asks = (r || {}).asks || []; CD.extras = (r || {}).extras || []; } catch (e) { console.error(e); }
  CD.busy = false; CD.at = Date.now(); shiftPaint();
}
function shiftPaint() { const el = $('#shiftCard'); if (el && S.me) el.outerHTML = shiftCard(); const a = $('#askCard'); if (a && !a.contains(document.activeElement && document.activeElement.closest('select'))) a.outerHTML = askCard(); }
setInterval(() => { if (document.visibilityState === 'visible' && $('#shiftCard')) { shiftPaint(); clockDay(); } }, 6e4);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && $('#shiftCard')) clockDay(true); }); // back from a phone alert
/** Extra shifts: the ones staff have asked for, and the ones running now, for whoever can approve them. A manager sets when they finish. */
function askCard() {
  const L = CD.asks.concat(CD.extras.map(a => ({ ...a, on: true })));
  if (!S.me || !may('roster.clockfor') || !L.length) return '<div id="askCard"></div>';
  const ends = a => { const q = 9e5, now = Date.now(), have = a.ends && Date.parse(a.ends) > now ? Date.parse(a.ends) : 0, pick = CD.ends[a.id], sel = pick === undefined ? have : Number(pick);
    const at = Array.from({ length: 80 }, (_, i) => Math.floor(now / q) * q + (i + 1) * q).concat(have || [], sel || []).filter((v, i, all) => v > now && iso(new Date(v)) === today() && all.indexOf(v) === i).sort((x, y) => x - y);
    return `<label class="ask-end">Finishes<select data-ask="${a.id}" aria-label="${esc(a.name)} finishes at">${a.on && have ? '' : `<option value="0">${a.on ? 'When they clock out' : 'Not sure yet'}</option>`}${at.map(v => `<option value="${v}" ${v === sel ? 'selected' : ''}>${tOf(v)}</option>`).join('')}</select></label>`; };
  return `<section id="askCard" class="card" style="margin-bottom:14px"><div class="sec-title"><h2>${CD.asks.length ? `Extra shift${CD.asks.length > 1 ? 's' : ''} to approve` : 'Extra shifts on now'}</h2></div><div class="list">${L.map(a => { const d = iso(new Date(a.in)), live = !a.out && d === today();
    return `<div class="item stack-m"><div class="grow"><div class="t">${esc(a.name)} ${a.on && CD.asks.length ? chip('Approved', 'ok') : ''}</div><div class="s">${d === today() ? 'Today' : fmtD(d)}, ${a.out ? `${tOf(a.in)} to ${tOf(a.out)}` : `started at ${tOf(a.in)}`}${a.on ? '' : '. Not on the roster'}</div></div>${live ? ends(a) : ''}<div class="acts">${a.on ? `<button class="btn sm" data-act="ask-end" data-id="${a.id}">Change finish</button>` : `<button class="btn sm pri" data-act="ask-ok" data-id="${a.id}" data-v="1">Approve</button><button class="btn sm" data-act="ask-ok" data-id="${a.id}">Decline</button>`}</div></div>`; }).join('')}</div></section>`;
}
document.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.ask) CD.ends[t.dataset.ask] = t.value; }); // kept while the card redraws

/** The shift card on My Day, like AMA OS: when you're on, Clock in or out, what's on during the shift and who is on with you. */
function shiftCard() {
  if (!S.me || !(may('roster.clock') || may('roster.shifts:read'))) return '';
  setTimeout(clockDay);
  const t = today(), now = Date.now(), mine = myShifts(), open = myOpen(), clock = may('roster.clock');
  const on = mine.filter(x => x.date === t && (shAt(x, 'end_time') > now || (open && entryFor(x) === open))), next = mine.filter(x => x.date > t && x.date <= addDays(t, 7)), extra = open && !on.some(x => entryFor(x) === open);
  const span = x => `${fmtT(x.start_time)} to ${fmtT(x.end_time)}`;
  const outBtn = `<button class="btn sh-out" data-act="clock-out">Clock out</button>`;
  let h = extra ? `<section class="card sh-card on"><div class="sh-row"><div><h2>You've been working ${shDur(now - Date.parse(open.clock_in))}</h2><p>Clocked in at ${tOf(open.clock_in)}. ${open.flag === 'asked' ? 'A manager still needs to approve this extra shift.' : ''}</p></div>${outBtn}</div></section>` : '';
  h += on.map((x, i) => {
    const a = shAt(x, 'start_time'), b = shAt(x, 'end_time'), live = now >= a && now < b, e = entryFor(x), inNow = e && teOpen(e);
    const status = inNow ? `Clocked in at ${tOf(e.clock_in)}, working ${shDur(now - Date.parse(e.clock_in))}` : e ? `Clocked out at ${tOf(e.clock_out)}` : live ? 'Not clocked in yet' : `Starts in ${shDur(a - now)}`;
    const btn = !clock ? '' : inNow ? outBtn : !e && !open && now >= a - 30 * 6e4 && now < b ? '<button class="btn pri sh-in" data-act="clock-in">Clock in</button>' : !e && !open && now < a ? `<span class="muted small">Clock in from ${tOf(a - 30 * 6e4)}</span>` : '';
    return `<section class="card sh-card ${inNow || live ? 'on' : ''}"><div class="sh-row"><div><h2>${inNow && now > b ? 'Your shift has finished' : live ? 'You\'re on now' : 'You\'re on today'}</h2><p><b>${span(x)}</b>${live ? `, ${shDur(b - now)} left` : ''}</p><p class="${live && !e ? 'err-t' : 'muted'}">${status}</p></div>${btn}</div>
      ${live ? `<div class="sh-bar" aria-hidden="true"><i style="width:${Math.round((now - a) * 100 / (b - a))}%"></i></div>` : ''}${x.note ? `<p class="sh-note"><b>Shift note</b> ${esc(x.note)}</p>` : ''}${i === 0 ? shiftOn(x) + shiftTeam(x) : ''}</section>`; }).join('');
  if (!h) { const n = next[0], can = clock && !closedOn(t);
    h = `<section class="card sh-card"><div class="sh-row"><div><h2>${mine.some(x => x.date === t) ? 'You\'re done for today' : 'You\'re not on today'}</h2><p class="muted">${n ? `Next shift: ${fmtD(n.date)}, ${span(n)}` : 'No shifts in the next week.'}</p></div>${can ? '<button class="btn" data-act="clock-in">Clock in anyway</button>' : ''}</div>${(S.time_entries || []).some(x => x.staff_id === S.me.id && x.flag === 'declined' && teDay(x) === t) ? '<p class="sh-note">Your extra shift today wasn\'t approved, so the time isn\'t counted. Talk to a manager if that\'s wrong.</p>' : ''}</section>`; }
  const later = on.length || extra ? next : next.slice(1);
  return `<div id="shiftCard" class="sh-wrap ${later.length ? '' : 'one'}"><div class="stack">${h}</div>${later.length ? `<section class="card sh-card"><h3>Later this week</h3>${later.map(x => `<details class="sh-wk"><summary><b>${fmtD(x.date)}</b><span>${span(x)}</span></summary><pre class="ro-pre">${esc(roNote(x, true))}</pre></details>`).join('')}</section>` : ''}</div>`;
}
/** What's on during a shift, in time order: the classes it covers, free trials and first classes, and parties. */
function shiftOn(x) {
  const from = x.start_time.slice(0, 5), to = x.end_time.slice(0, 5), within = v => v && v.slice(0, 5) >= from && v.slice(0, 5) < to, L = [];
  if (!closedOn(x.date)) {
    (x.class_ids || []).map(cls).filter(Boolean).forEach(c => L.push([c.start_time, c.name, `${roster(c.id, x.date).length} booked`, `#/class/${c.id}/${x.date}`]));
    S.trials.filter(k => k.pass_start === x.date && ['booked', 'attended'].includes(k.status) && k.first_class_id).forEach(k => { const c = cls(k.first_class_id), s = S._students[k.student_id]; if (c && s && within(c.start_time)) L.push([c.start_time, `${sname(s)}'s first class`, `${c.name}${oneClass(k) ? ', free trial' : ', class pass'}`, `#/class/${c.id}/${x.date}`]); });
    (S.parties || []).filter(p => p.status === 'booked' && p.date === x.date && within(p.start_time)).forEach(p => L.push([p.start_time, `${p.child_name || p.contact_name}'s party`, [p.package, p.guests && p.guests + ' guests', p.room].filter(Boolean).join(', '), '#/parties']));
  }
  roEvents(x.date).filter(e => roHas(x, e) && !L.some(l => l[3] === '#/parties' && l[0].slice(0, 5) === e.start_time)).forEach(e => L.push([e.start_time || x.start_time, e.name, e.sub, S.events.some(v => v.id === e.eid) ? `#/events/${e.eid}` : '#/calendar']));
  if ((x.class_ids || []).length || roOnlyOpens(x)) noteDaily(roNotes(), x.date).filter(n => within(n.start)).forEach(n => L.push([n.start, n.name, '', '']));
  if (!L.length) return '';
  L.sort((a, b) => a[0].localeCompare(b[0])); const now = nowHM();
  return `<h3>On your shift</h3><div class="sh-tl">${L.map(([at, t, sub, href]) => `<a ${href ? `href="${href}"` : ''} class="${x.date === today() && addMin(at, 45) < now ? 'past' : ''}"><span>${fmtT(at)}</span><b>${esc(t)}</b><small>${esc(sub)}</small></a>`).join('')}</div>`;
}
function shiftTeam(x) {
  if (!may('roster.shifts:read')) return '';
  const L = (S.shifts || []).filter(y => y.date === x.date && y.staff_id !== S.me.id && pubShift(y) && y.start_time < x.end_time && y.end_time > x.start_time && S._staff[y.staff_id]).sort((a, b) => a.start_time.localeCompare(b.start_time));
  if (!L.length) return '';
  return `<h3>On with you</h3><div class="sh-team">${L.map(y => { const c = CD.team[y.id] || {}, late = c.arrived ? Math.round((Date.parse(c.arrived) - shAt(y, 'start_time')) / 6e4) : 0;
    return `<div><i class="${c.in ? 'in' : ''}" title="${c.in ? 'Clocked in' : 'Not clocked in'}"></i><span><b>${esc(S._staff[y.staff_id].name)}</b><small>${fmtT(y.start_time)} to ${fmtT(y.end_time)}${c.in ? ', here' : ''}</small>${c.arrived ? `<small class="${late > 5 ? 'err-t' : ''}">Arrived ${tOf(c.arrived)}${late > 5 ? `, ${late} min late` : ''}</small>` : ''}</span></div>`; }).join('')}</div>`;
}
/** Clock yourself in or out. The database decides the time and the shift; it asks what happened when the shift finished a while ago. */
async function clockGo(op, why, btn) {
  if (op === 'in') { const now = Date.now(), x = myShifts().find(y => y.date === today() && shAt(y, 'end_time') > now && !entryFor(y));
    if (!x && !confirm('You aren\'t on the roster right now. Clock in anyway? A manager will need to approve it.')) return; }
  if (btn) btn.disabled = true;
  await guard(async () => {
    const r = await DB.rpc('clock_me', { p_op: op, p_why: why || null });
    if (r.ask) return modal('Clock out', `<p>Your shift finished at <b>${esc(r.end)}</b>, ${shDur(r.over * 6e4)} ago. What happened?</p><div class="stack"><button class="btn" data-act="clock-out" data-why="forgot">I forgot to clock out. I finished at ${esc(r.end)}</button><button class="btn" data-act="clock-out" data-why="extended">I worked later. Clock me out now, and a manager will check it</button></div>`);
    closeModal(); await refresh(['time_entries', 'shifts']); clockDay(true); toast(r.msg || r.error);
  });
  if (btn && btn.isConnected) btn.disabled = false;
}
SCREENS.roster = week => {
  if (/^\d{4}-\d\d-\d\d$/.test(week || '') && UI.rArg !== week) { UI.rArg = week; UI.rWeek = monday(week); UI.rTab = 'week'; UI.rDay = 0; }
  const see = may(RO_SEE), setup = may('roster.review|roster.money:read'), want = UI.rTab || 'week', tab = want === 'setup' && setup ? 'setup' : see && want !== 'hours' ? 'week' : 'hours', wk = UI.rWeek || monday(today()), days = [0, 1, 2, 3, 4, 5].map(i => addDays(wk, i)), sun = addDays(wk, 6); if (tab === 'week' && (roEvents(sun).length || roRows(sun, sun, true).length)) days.push(sun);
  const sh = (S.shifts || []).filter(x => roSt(x) === 'published'), staff = S.staff.filter(x => x.active || (roCan(x) && sh.some(y => y.staff_id === x.id)));
  const tabs = `<div class="tabs">${see ? `<button data-act="r-tab" data-v="week" class="${tab === 'week' ? 'on' : ''}">Roster</button>` : ''}<button data-act="r-tab" data-v="hours" class="${tab === 'hours' ? 'on' : ''}">${may('roster.hours:read') ? 'Hours' : 'My hours'}</button>${setup ? `<button data-act="r-tab" data-v="setup" class="${tab === 'setup' ? 'on' : ''}">Set up</button>` : ''}</div>`;
  const nav = `<button class="btn" data-act="r-week" data-v="${addDays(wk, -7)}" aria-label="Week before">‹</button><span class="b">${fmtD(wk)} – ${fmtD(days[days.length - 1])}</span><button class="btn" data-act="r-week" data-v="${addDays(wk, 7)}" aria-label="Week after">›</button>` + (may('roster.clock') ? (myOpen() ? `<button class="btn" data-act="clock-out" data-id="${myOpen().id}">Clock out</button>` : '<button class="btn" data-act="clock-in">Clock in</button>') : '');
  if (tab === 'week') return roWeek(wk, days, tabs, nav);
  if (tab === 'setup') return head('Roster & hours', '') + tabs + roSetup();
  const from = UI.hFrom || addDays(monday(today()), -7), to = addDays(from, 13), people = may('roster.hours:read') ? staff : staff.filter(p => p.id === S.me.id);
  const te = (S.time_entries || []).filter(x => teDay(x) >= from && teDay(x) <= to), sees = may('roster.hours:read');
  return head('Roster & hours', sees ? 'Clocked hours against the roster, two weeks at a time.' : 'Your clocked hours against your roster, two weeks at a time.', `<button class="btn" data-act="h-from" data-v="${addDays(from, -14)}">‹</button><span class="b">${fmtD(from)} – ${fmtD(to)}</span><button class="btn" data-act="h-from" data-v="${addDays(from, 14)}">›</button>`) + tabs +
    `<div class="stack">${people.map(p => { const es = te.filter(x => x.staff_id === p.id).sort((a, b) => a.clock_in.localeCompare(b.clock_in)), ro = sh.filter(x => pubShift(x) && x.staff_id === p.id && x.date >= from && x.date <= to).reduce((a, x) => a + shiftHrs(x), 0), wk = es.filter(teCounts).reduce((a, x) => a + entryHrs(x), 0);
      return `<section class="card"><div class="sec-title"><h2>${esc(p.name)}</h2><span>${chip(hrs(wk) + ' worked', 'brand')} ${chip(hrs(ro) + ' rostered')}</span></div>${es.length ? `<div class="list">${es.map(x => `<div class="item"><div class="grow"><div class="t">${fmtD(teDay(x))}: ${tOf(x.clock_in)} – ${x.clock_out ? tOf(x.clock_out) : chip(teOpen(x) ? 'Still clocked in' : 'Never clocked out', teOpen(x) ? 'ok' : 'warn')} ${x.flag ? chip({ over: 'Finished late', asked: 'Waiting for approval', declined: 'Not approved' }[x.flag], 'warn') : ''}</div>${x.note || x.by ? `<div class="s">${esc([x.note, x.by && (x.flag === 'declined' ? 'Declined by ' : 'Clocked or approved by ') + ((S._staff[x.by] || {}).name || 'a manager')].filter(Boolean).join('. '))}</div>` : ''}</div><b>${x.clock_out && teCounts(x) ? hrs(entryHrs(x)) : ''}</b>${x.flag === 'asked' ? (may('roster.clockfor') ? `<button class="btn sm pri" data-act="ask-ok" data-id="${x.id}" data-v="1">Approve</button><button class="btn sm" data-act="ask-ok" data-id="${x.id}">Decline</button>` : '') : may('roster.hours') ? `${x.flag === 'over' && x.clock_out ? `<button class="btn sm" data-act="te-ok" data-id="${x.id}">OK</button>` : ''}<button class="btn sm" data-act="te-edit" data-id="${x.id}">Fix</button>` : ''}</div>`).join('')}</div>` : '<p class="empty">No clock-ins in these two weeks.</p>'}</section>`; }).join('')}</div>`;
};
FORMS.te = async (f, v) => { const at = (d, t) => t ? new Date(d + 'T' + t).toISOString() : null; const out = at(v.date, v.out); if (out && out <= at(v.date, v.in)) throw new Error('Clock out must be after clock in.'); await DB.update('time_entries', f.dataset.id, { clock_in: at(v.date, v.in), clock_out: out, note: blank(v.note), flag: null }); closeModal(); await refresh(['time_entries']); };
// ---------- the roster: who is on each class (30 Dec 2026, Tate) ----------
// Build the week, submit it, a reviewer approves it (it goes into Deputy, still hidden), then they publish it. The steps are database functions
// (0072_roster.sql); staff only ever get published shifts. A change to an approved or published shift is a second row that 'replaces' it.
const RO = { at: 0, pend: {}, q: Promise.resolve(), who: '' }, RO_SEE = 'roster.shifts:read|roster.submit|roster.review', RO_EDIT = 'roster.shifts|roster.review';
const RO_ST = { draft: ['Draft', 'warn'], review: ['In review', 'brand'], approved: ['Approved', 'ok'], published: ['Published', ''] };
const roSt = x => x.status || 'published', roCls = x => x.class_ids || [], hm5 = t => String(t).slice(0, 5), roSet = () => setting('roster') || {}, roWho = id => (S._staff[id] || {}).name || 'Someone';
const roCan = p => !!p && p.on_roster !== false; // on the roster list, whether or not they can sign in
const onTeam = p => !!p && (p.active || roCan(p)); // works here: someone who can't sign in to the hub still teaches
const roReviewer = () => S._staff[roSet().reviewer], roMine = () => may('roster.review') && (!roReviewer() || roSet().reviewer === S.me.id);
const roClasses = d => closedOn(d) ? [] : S.classes.filter(c => c.active && c.day === dow(d));
/** Events, parties and studio dates from the calendar, as things people can be put on. An event with two separate sessions in a day is two of them. Its id is 'event@start'. */
const RO_AREAS = { class: ['area_class', 'Classes', /teach|class|instruct|coach/i], event: ['area_event', 'Parties and events', /part(y|ies)|event|night out|open day/i], holiday: ['area_holiday', 'Holiday program', /holiday|camp/i], show: ['area_show', 'Concerts and gradings', /concert|grading|exam/i], other: ['area_other', 'Admin and other shifts', /admin|office|reception|desk|enrol/i] };
const RO_EV = { camp: 'holiday', workshop: 'holiday', concert: 'show', exam: 'show', competition: 'show', rehearsal: 'show', staff: 'other' }, RO_ITEMS = ['studio', 'rehearsal', 'staff'];
let roEvC = {};
function roEvAll() {
  const from = [S.events, S.event_groups, S.parties, S.calendar_items]; if (roEvC.from && roEvC.from.every((x, i) => x === from[i])) return roEvC; const by = {}, days = {}, hm = t => t ? hm5(t) : '';
  const add = (i, d, a, b) => { (days[d] = days[d] || []).push({ id: `${i.rid}@${a || ''}`, eid: i.rid, ev: true, name: i.title, sub: i.sub, area: i.area, start_time: a || '', end_time: b || '' }); };
  calItems().map(i => i.src === 'party' ? { ...i, rid: i.id.slice(2) } : i).filter(i => i.rid && !i.cancelled && (i.src !== 'item' || RO_ITEMS.includes(i.kind))).forEach(i => {
    if (i.src === 'event' && (S.events.find(e => e.id === i.rid) || {}).status === 'cancelled') return; i.area = i.src === 'party' ? 'event' : RO_EV[i.kind] || 'event'; i.sub = i.src === 'event' ? EV_KIND[i.kind] || '' : i.src === 'party' ? 'Birthday party' : (CAL_KINDS.find(k => k[0] === i.kind) || [])[1].split(':')[0]; by[i.rid] = i;
    const all = i.days || (() => { const o = []; for (let d = i.from; d <= i.to && o.length < 60; d = addDays(d, 1)) o.push(d); return o; })();
    all.forEach(d => { const gs = i.src === 'event' ? evGroups(i.rid).filter(g => (g.date || i.from) === d && g.start_time && g.end_time).map(g => [hm(g.start_time), hm(g.end_time)]).sort() : [], out = [];
      gs.forEach(([a, b]) => { const l = out[out.length - 1]; if (l && mins(a) - mins(l[1]) <= 60) l[1] = l[1] > b ? l[1] : b; else out.push([a, b]); });
      if (!out.length && i.start) { const e = Math.min(1439, mins(i.start) + 120); out.push([i.start, i.end || `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`]); } // a party has no end time: two hours
      (out.length ? out : [[]]).forEach(([a, b]) => add(i, d, a, b)); });
  });
  Object.values(days).forEach(l => l.sort((a, b) => a.start_time.localeCompare(b.start_time))); return (roEvC = { from, by, days });
}
const roEvents = d => roEvAll().days[d] || [], roEvs = x => x.event_ids || [], roSlots = d => roClasses(d).concat(roEvents(d)), roSlot = (id, d) => String(id).includes('@') ? roEvents(d).find(o => o.id === id) : id === 'open' ? roOpening(d) : cls(id);
const roHas = (x, c) => c.open ? (roCls(x).length > 0 || roOnlyOpens(x)) && hm5(x.start_time) <= c.start_time && hm5(x.end_time) > c.start_time : c.ev ? roEvs(x).includes(c.eid) && (!c.start_time || roOver(x, c)) : roCls(x).includes(c.id);
/** Where a shift belongs in Deputy. Shifts for different areas stay separate. The same rule is in supabase/functions/deputy. */
const roArea = x => roCls(x).length ? 'class' : roEvs(x).map(id => (roEvAll().by[id] || {}).area).find(Boolean) || (roEvs(x).length ? 'event' : 'other');
const roGuess = k => { const l = roSet().areas || [], hit = l.filter(a => RO_AREAS[k][2].test(a.name)); return l.length === 1 ? l[0].id : hit.length === 1 ? hit[0].id : null; }, roAreaId = k => roSet()[RO_AREAS[k][0]] || roGuess(k);
/** The area one shift goes under: the one picked on it, or the one that fits what it is for. Nothing if none fits. */
const roGoes = x => (roSet().areas || []).find(a => a.id === Number(x.deputy_area || roAreaId(roArea(x))));
// --- shift note ---
const NOTE_IS = { week: '3:30pm - Opening Procedure\n3:55pm - Daily Team Meeting', sat: '', arrive: 'No later than 15 minutes prior to your shift commencing to allow for set up.', close: 'We kindly ask you to accept or decline this shift within 24 hours, otherwise it may be passed on to another team member.' };
const NOTE_KIND = { concert: 'Concert', exam: 'Exam', competition: 'Competition', workshop: 'Workshop', camp: 'Holiday camp', demo: 'Demo day', party: 'Party', pno: 'Parents\' Night Out', rehearsal: 'Rehearsal' };
/** 'End Of Year Demo Day (Concert)', unless the name already says so. */
const noteEvent = (name, kind) => { const k = NOTE_KIND[kind]; return k && !String(name).toLowerCase().includes(k.toLowerCase()) ? `${name} (${k})` : String(name); };
const noteAt = (t, short) => { const [h, m] = String(t).split(':').map(Number); return `${h % 12 || 12}${short && !m ? '' : ':' + String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
/** What happens every day before classes, typed in Set up as '3:30pm - Opening Procedure', one a line. */
const noteDaily = (cfg, date) => { const d = new Date(date + 'T12:00:00Z').getUTCDay(), c = { ...NOTE_IS, ...cfg };
  return (d ? String((d === 6 ? c.sat : c.week) || '') : '').split('\n').map(l => l.trim().match(/^(\d{1,2})(?:[:.](\d\d))?\s*([ap])m\s*[-–:]?\s*(.+)$/i)).filter(Boolean).map(([, h, m, ap, name]) => ({ start: `${String(h % 12 + (/p/i.test(ap) ? 12 : 0)).padStart(2, '0')}:${m || '00'}`, name, daily: true })).sort((a, b) => a.start.localeCompare(b.start)); };
/** x: { date, start, end, jobs: [{ name, start, end, ev }], what, note }. Someone who opens gets the running order from opening; everyone else gets when to arrive and their times. */
function shiftNote(x, cfg, hub) {
  const c = { ...NOTE_IS, ...cfg }, all = noteDaily(cfg, x.date), jobs = x.jobs.filter((j, i, l) => l.findIndex(o => o.name === j.name && o.start === j.start) === i).map(j => !j.start || (j.ev && x.jobs.length === 1) ? { ...j, start: x.start, end: x.end } : j);
  const daily = x.jobs.some(j => !j.ev) || (!x.jobs.length && all.length && all[0].start === x.start) ? all.filter(d => d.start >= x.start && d.start < x.end) : [], opens = daily.length > 0 && daily[0] === all[0];
  const list = daily.concat(jobs).sort((a, b) => a.start.localeCompare(b.start)); if (!list.length) list.push({ name: x.what || 'Extra shift', start: x.start, end: x.end });
  const lines = opens ? list.map(j => `${noteAt(j.start, true)} - ${j.name}`) : list.map((j, i) => `${noteAt(j.start)}–${noteAt(j.end || (list[i + 1] || {}).start || x.end)} – ${j.name}`), own = String(x.note || '').trim();
  return [opens || !c.arrive ? '' : `Arrival: ${c.arrive}`, (opens ? '' : 'Shift:\n') + lines.join('\n'), own && own !== x.what && own !== 'Extra shift' ? `Note:\n${own}` : '', hub ? '' : c.close].filter(Boolean).join('\n\n');
}
// --- end of shift note ---
const roNotes = () => roSet().notes || {}, roJobs = x => { const a = hm5(x.start_time), b = hm5(x.end_time), all = roEvAll();
  return roCls(x).map(cls).filter(Boolean).map(c => ({ name: c.name, start: hm5(c.start_time), end: hm5(c.end_time) })).concat(roEvs(x).map(id => { const i = all.by[id]; if (!i) return null; const l = roEvents(x.date).filter(o => o.eid === id && o.start_time && roOver(o, x)); return { name: i.src === 'party' ? 'Birthday party' : noteEvent(i.title, i.kind), ev: true, start: l.map(o => o.start_time).sort()[0], end: l.map(o => o.end_time).sort().pop() }; }).filter(Boolean)); };
/** The note that goes on the shift, as Deputy gets it. hub: without the ask to accept it, which is done in Deputy. */
const roNote = (x, hub) => shiftNote({ date: x.date, start: hm5(x.start_time), end: hm5(x.end_time), jobs: roJobs(x), what: (roGoes(x) || {}).name, note: x.note }, roNotes(), hub);
/** Opening, as something to put a person on: they start then. Only on a day with classes after it. */
const roOpening = d => { const l = noteDaily(roNotes(), d)[0], n = l && roClasses(d).map(c => hm5(c.start_time)).filter(t => t > l.start).sort()[0]; return n ? { id: 'open', open: true, name: l.name, start_time: l.start, end_time: n } : null; };
const roOnlyOpens = x => { const o = !roCls(x).length && !roEvs(x).length && roOpening(x.date); return !!o && hm5(x.start_time) === o.start_time; };
/** The same class for two age groups at once is one thing to put someone on. */
const roTwins = (c, d) => c.ev || c.open ? [c] : roClasses(d).filter(o => roTwin(o, c)), roGroups = d => roClasses(d).filter((c, i, l) => l.findIndex(o => roTwin(o, c)) === i), roAges = l => l.map(c => (S._age[c.age_group] || {}).name || '').filter(Boolean).map((n, i, a) => i < a.length - 1 ? n.replace(/ Stars$/, '') : n).join(' & ');
/** Teams, from Deputy: each person's one title and everything in their training. What each of those means is guessed from its name, or picked in Set up. */
const roTitles = p => uniq([p.role].concat(p.training || []).filter(Boolean)), roKind = n => { const t = roSet().teams || {}; return n in t ? t[n] : ['holiday', 'show', 'event', 'class', 'other'].find(k => RO_AREAS[k][2].test(n)) || ''; };
const roAllTitles = () => uniq((S.deputy_people || []).filter(p => p.active).flatMap(roTitles)).sort((a, b) => a.localeCompare(b));
const roTeams = () => { const dp = (S.deputy_people || []).filter(p => p.staff_id && p.active && roCan(S._staff[p.staff_id])).map(p => ({ id: p.staff_id, k: roTitles(p).map(roKind) })); return Object.keys(RO_AREAS).map(k => ({ id: k, name: ((roSet().areas || []).find(a => a.id === roAreaId(k)) || {}).name || RO_AREAS[k][1], ids: dp.filter(p => p.k.includes(k)).map(p => p.id) })).filter(t => t.ids.length); };
const roTeam = k => { const l = roTeams(); return l.find(t => t.id === k) || (k === 'holiday' || k === 'show' ? l.find(t => t.id === 'event') : undefined); }; // the event team covers camps and concerts unless Deputy has a team for those
const roOver = (a, b) => hm5(a.start_time) < hm5(b.end_time) && hm5(b.start_time) < hm5(a.end_time);
// the same class for two age groups at the same time (Ballet, Shooting and Shining Stars) can be one person's
const roTwin = (a, b) => a.name === b.name && a.start_time === b.start_time && a.end_time === b.end_time;
/** The days as they will be, with waiting changes in place of what they change. Someone who only reads the roster gets what is published. */
function roRows(from, to, removed) {
  const all = S.shifts || [], inside = x => x.date >= from && x.date <= to; if (!may('roster.shifts|roster.submit|roster.review')) return all.filter(x => inside(x) && roSt(x) === 'published' && !x.replaces);
  const changed = new Set(all.map(x => x.replaces).filter(Boolean)); return all.filter(x => inside(x) && !changed.has(x.id) && (removed || !x.removing)).sort((a, b) => a.start_time.localeCompare(b.start_time));
}
const roWaiting = () => uniq((S.shifts || []).filter(x => roSt(x) === 'review').map(x => monday(x.date))).sort();
async function roLoad() { if (Date.now() - RO.at < 6e4) return; RO.at = Date.now(); await roGet(); roFresh(); if (route().name === 'roster' && !$('#modal')) { UI.keepScroll = true; draw(); } }
// in the same queue as the saves, so a list asked for before a save can't come back after it and hide it
const roGet = () => (RO.q = RO.q.then(() => load(['shifts', 'roster_weeks', 'deputy_people', 'deputy_away'].concat(may('roster.money:read') ? ['staff_pay'] : [], may('events.list:read') ? ['events', 'event_groups'] : [], may('parties.list:read') ? ['parties'] : [], may('calendar.dates:read') ? ['calendar_items'] : []))).catch(e => { console.error('roster', e); }));
/** Asks Deputy for today's leave and times people can't work (the server asks at most every few minutes). soon: just before submitting or approving. */
async function roFresh(soon) {
  if (!may('roster.shifts|roster.submit|roster.review')) return; let r; try { r = await DB.fn('deputy', { act: 'away', soon: !!soon }); } catch (e) { r = { error: e.message }; }
  RO.away = r && r.error ? 'bad' : ''; if (r && r.new) { await roGet(); } if (!soon && (RO.away || (r && r.new))) roDraw();
}
async function roDeputy() { if (RO.dep || RO.asking || !may('roster.review')) return; RO.asking = true; try { RO.dep = await DB.fn('deputy', { act: 'status' }); } catch (e) { RO.dep = { connected: false, error: e.message }; } RO.asking = false; if (route().name === 'roster' && !$('#modal')) { UI.keepScroll = true; draw(); } }

/** Everything wrong with a week. 'err' stops it being submitted (the database checks those too); 'warn' is worth a look. */
function roProblems(wk) {
  const end = addDays(wk, 6), rows = roRows(wk, end), out = [], add = (l, t, x, d, gap) => out.push({ l, t, d: d || x.date, id: x && x.id, gap }), linked = new Set((S.deputy_people || []).map(p => p.staff_id).filter(Boolean)), by = {};
  rows.forEach(x => (by[x.staff_id] = by[x.staff_id] || []).push(x));
  for (const [sid, xs] of Object.entries(by)) {
    const nm = roWho(sid), p = S._staff[sid]; xs.sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));
    if (!roCan(p)) add('err', `${nm} isn't on the roster list any more`, xs[0]);
    if (linked.size && !linked.has(sid)) add('warn', `${nm} isn't linked to a person in Deputy, so their shifts can't go across`, xs[0]);
    const tot = xs.reduce((a, x) => a + shiftHrs(x), 0); if (tot > 38) add('warn', `${nm} has ${hrs(tot)} this week, more than 38`, xs[0]);
    xs.forEach((x, i) => {
      const y = xs[i + 1], day = fmtD(x.date), cs = roCls(x).map(cls);
      roEvs(x).forEach(id => { const e = roEvAll().by[id], l = roEvents(x.date).filter(o => o.eid === id), at = l.filter(o => !o.start_time || roOver(x, o)), s = at[0]; if (!e) return; if (!at.length) return add('warn', `${nm} is on for ${e.title} on ${day}, but it has moved`, x);
        if (l.length === 1 && s.start_time && s.start_time < hm5(x.start_time)) add('warn', `${nm} starts at ${fmtT(x.start_time)} on ${day}, after ${e.title} starts at ${fmtT(s.start_time)}`, x); if (l.length === 1 && s.start_time && s.end_time > hm5(x.end_time)) add('warn', `${nm} finishes at ${fmtT(x.end_time)} on ${day}, before ${e.title} ends at ${fmtT(s.end_time)}`, x); });
      xs.slice(i + 1).filter(z => z.date === x.date && roOver(x, z)).forEach(z => add('err', `${nm} is on two shifts at the same time on ${day}: ${fmtT(x.start_time)}–${fmtT(x.end_time)} and ${fmtT(z.start_time)}–${fmtT(z.end_time)}`, x));
      if (closedOn(x.date) && !roEvs(x).length) add('err', `The studio is closed on ${day}, but ${nm} is on`, x);
      if (cs.some(c => !c || !c.active || c.day !== dow(x.date))) add('err', `${nm} has a class on ${day} that isn't on that day any more`, x);
      const ok = cs.filter(c => c && c.active && c.day === dow(x.date));
      ok.forEach((c, k) => ok.slice(k + 1).filter(o => roOver(c, o) && !roTwin(c, o)).forEach(o => add('err', `${nm} has two classes at the same time on ${day}: ${c.name} ${fmtT(c.start_time)} and ${o.name} ${fmtT(o.start_time)}`, x)));
      ok.forEach(c => { if (hm5(c.start_time) < hm5(x.start_time)) add('warn', `${nm} starts at ${fmtT(x.start_time)} on ${day}, after ${c.name} starts at ${fmtT(c.start_time)}`, x); if (hm5(c.end_time) > hm5(x.end_time)) add('warn', `${nm} finishes at ${fmtT(x.end_time)} on ${day}, before ${c.name} ends at ${fmtT(c.end_time)}`, x); });
      if (mins(x.end_time) - mins(x.start_time) > 300 && !x.break_min) add('warn', `${nm} works more than 5 hours on ${day} with no break`, x);
      if (y && y.date === addDays(x.date, 1) && 1440 - mins(x.end_time) + mins(y.start_time) < 600) add('warn', `${nm} has less than 10 hours between ${day} and ${fmtD(y.date)}`, y);
      if ((roSet().areas || []).length && !roGoes(x)) add('warn', `${nm}'s shift on ${day} has no Deputy area, so it can't go across. Pick one on the shift or in Set up`, x);
      const away = roAway(sid, x.date, x.start_time, x.end_time); if (away) add('err', `${nm} ${away} on ${day}`, x);
    });
  }
  if (RO.away === 'bad') add('warn', 'Deputy didn\'t answer, so the latest leave and availability may be missing', null, wk);
  for (let d = wk; d <= end; d = addDays(d, 1)) if (d >= today()) { const here = rows.filter(x => x.date === d), no = roGroups(d).concat(roEvents(d)).filter(c => roTwins(c, d).some(k => !here.some(x => roHas(x, k)))); if (no.length) add('warn', `${DAYS[dow(d)]}: ${no.length === 1 ? 'nobody is on ' : `${no.length} classes or events have nobody: `}${no.slice(0, 3).map(c => `${c.name}${c.start_time ? ' ' + fmtT(c.start_time) : ''}`).join(', ')}${no.length > 3 ? ' and more' : ''}`, null, d, 1); }
  return out.filter((a, i) => out.findIndex(b => b.t === a.t && b.d === a.d) === i).sort((a, b) => a.l.localeCompare(b.l) || a.d.localeCompare(b.d));
}
/** From Deputy: 'is on leave', 'isn't available' or nothing. Days gone by don't count. */
function roAway(sid, d, from, to) { const a = d >= today() && (S.deputy_away || []).find(x => x.staff_id === sid && x.date === d && (!x.start_time || roOver(x, { start_time: from, end_time: to }))); return a ? (a.kind === 'leave' ? 'is on leave' : 'isn\'t available') : ''; }
// money on the roster: only with the permission, and even then hidden until they ask for it, in case someone is looking over their shoulder
const roShown = () => { try { return localStorage.getItem('ro-money') === '1'; } catch (e) { return !!RO.money; } }, roMoney = () => may('roster.money:read') && roShown();
const roMoneyBtn = () => may('roster.money:read') ? `<button class="btn sm" data-act="ro-money" aria-pressed="${roShown()}">${roShown() ? 'Hide money' : 'Show money'}</button>` : '';
const roRate = sid => Number(((S.staff_pay || []).find(x => x.staff_id === sid) || {}).hourly) || 0, roCost = xs => xs.reduce((a, x) => a + shiftHrs(x) * roRate(x.staff_id), 0), dollars = n => '$' + Math.round(n).toLocaleString('en-AU');

function roStrip(wk, ps) {
  const xs = (S.shifts || []).filter(x => x.date >= wk && x.date <= addDays(wk, 6)), n = s => xs.filter(x => roSt(x) === s).length, w = (S.roster_weeks || []).find(x => x.week === wk) || {}, dr = n('draft'), rv = n('review'), ap = n('approved'), box = (cls, t, sub, btns) => `<section class="card ro-strip ${cls}"><div class="grow"><b>${t}</b>${sub ? `<div class="muted small">${sub}</div>` : ''}</div><div class="row">${btns}</div></section>`, s = k => k === 1 ? '' : 's', to = roReviewer() ? roReviewer().name.split(' ')[0] : '';
  let out = ''; const dep = RO.dep && RO.dep.connected, stuck = xs.filter(x => x.deputy_error && ['approved', 'published'].includes(roSt(x)));
  if (rv) out += may('roster.review') ? box('hot', roMine() ? 'Ready for your review' : `Waiting for ${esc(to)}'s review`, `${rv} change${s(rv)}${w.submitted_by ? ' from ' + esc(roWho(w.submitted_by)) : ''}, ${w.submitted_at ? fmtTS(w.submitted_at) : ''}${w.note ? `<br>“${esc(w.note)}”` : ''}`, `<button class="btn" data-act="ro-back" data-w="${wk}">Send back</button><button class="btn pri" data-act="ro-approve" data-w="${wk}">Approve</button>`)
    : box('', `With ${esc(to || 'an owner')} for review`, `${rv} change${s(rv)}. Take it back if you need to fix something.`, `<button class="btn" data-act="ro-take" data-w="${wk}">Take it back</button>`);
  if (ap) out += may('roster.review') ? box('ok', `Approved: ${ap} change${s(ap)} staff can't see yet`, stuck.length ? `${stuck.length} didn't go into Deputy: ${esc(uniq(stuck.map(x => roWho(x.staff_id) + ': ' + x.deputy_error)).slice(0, 3).join('. '))}` : dep ? 'In Deputy, not published.' : RO.dep ? 'Deputy isn\'t connected yet, so publishing shows them in the hub only.' : '', `${dep && stuck.length ? `<button class="btn" data-act="ro-push" data-w="${wk}">Try Deputy again</button>` : ''}<button class="btn pri" data-act="ro-publish" data-w="${wk}">Publish</button>`) : box('ok', `Approved: ${ap} change${s(ap)}`, 'Staff see them once they are published.', '');
  if (dr && may(RO_EDIT + '|roster.submit')) { const bad = ps.filter(p => p.l === 'err').length;
    out += box('', `${dr} change${s(dr)} not submitted`, (w.decision === 'back' && w.decision_note ? `${esc(roWho(w.decided_by).split(' ')[0])} sent it back: “${esc(w.decision_note)}”. ` : '') + (bad ? `Fix the ${bad === 1 ? 'problem' : bad + ' problems'} below first.` : 'Only people who build the roster can see these.'), `<button class="btn pri" data-act="ro-submit" data-w="${wk}">Submit for review</button>`); }
  return out;
}
function roChecks(ps) {
  if (!ps.length) return ''; const e = ps.filter(p => p.l === 'err').length, w = ps.length - e, open = UI.rChk === undefined ? e > 0 : UI.rChk, li = p => `<button class="ro-chk ${p.l}" data-act="ro-fix" data-d="${p.d}" data-id="${p.id || ''}"><i></i><span class="grow">${esc(p.t)}</span><span class="muted">›</span></button>`;
  return `<section class="card ro-checks ${e ? 'bad' : ''}"><button class="ro-chk-h" data-act="ro-checks" data-v="${open ? '' : '1'}" aria-expanded="${open}"><b>${[e && `${e} problem${e === 1 ? '' : 's'} to fix`, w && `${w} thing${w === 1 ? '' : 's'} to check`].filter(Boolean).join(', ')}</b><span class="muted small">${open ? 'Hide' : 'Show'}</span></button>${open ? ps.map(li).join('') : ''}</section>`;
}
const roTimes = x => `${fmtT(x.start_time)}–${fmtT(x.end_time)}`;
/** What the board shows while taps are still saving: RO.pend holds 'person|class or event|day' and whether they are on. */
const roOn = (sid, c, d) => { const w = RO.pend[`${sid}|${c.id}|${d}`]; return w ? w.on : roRows(d, d).some(x => x.staff_id === sid && roHas(x, c)); };
const roClash = (sid, c, d) => c.start_time && roSlots(d).find(o => o.id !== c.id && o.start_time && roOver(o, c) && !roTwin(o, c) && roOn(sid, o, d));
/** First names, with an initial where two people share one. Each person keeps one colour all over the board. */
function roNames() { const xs = S.staff.slice().sort((a, b) => a.name.localeCompare(b.name)), f = p => p.name.split(' ')[0], out = {}; xs.forEach((p, i) => { const l = p.name.split(' ').slice(1).pop(); out[p.id] = { n: f(p) + (l && xs.some(o => o !== p && f(o) === f(p)) ? ' ' + l[0] : ''), h: Math.round(i * 137.5) % 360 }; }); return out; }
/** The week on one screen. Pick a person, then tap classes (or drag down them) to put them on or take them off. With nobody picked, tapping a class asks who. */
function roBoard(wk, days) {
  let d = UI.rDay || 0; if (UI.rDay === undefined && wk === monday(today()) && dow(today()) < 6) d = dow(today());
  const edit = may(RO_EDIT), rows = roRows(days[0], days[days.length - 1], true), nm = roNames(), live = rows.filter(x => !x.removing), who = edit && roCan(S._staff[RO.who]) ? RO.who : '', first = who ? nm[who].n : '', teams = edit ? roTeams() : [], team = teams.find(t => t.id === UI.rTeam), ppl = S.staff.filter(p => roCan(p) && (!team || team.ids.includes(p.id) || p.id === RO.who)).sort((a, b) => a.name.localeCompare(b.name)), hue = id => `style="--h:${(nm[id] || { h: 0 }).h}"`;
  const people = !edit ? '' : `<div class="rb-who" role="group" aria-label="Who to put on">${ppl.map(p => { const h = live.filter(x => x.staff_id === p.id).reduce((a, x) => a + shiftHrs(x), 0); return `<button id="rbw-${p.id}" data-act="ro-who" data-id="${p.id}" ${hue(p.id)} class="${who === p.id ? 'on' : ''}" aria-pressed="${who === p.id}" title="${esc(p.name)}">${esc(nm[p.id].n)}${h ? `<small>${hrs(h)}</small>` : ''}</button>`; }).join('')}</div>`;
  const cols = days.map((day, i) => {
    const whole = who && roAway(who, day, '00:00', '00:01') && roAway(who, day, '23:58', '23:59'), cs = roGroups(day), evs = roEvents(day), op = roOpening(day), here = rows.filter(x => x.date === day), shut = closedOn(day), none = c => roTwins(c, day).some(k => !S.staff.some(p => roOn(p.id, k, day))), leftC = cs.filter(none).length, left = leftC + evs.filter(none).length;
    const card = c => { const tw = roTwins(c, day), has = p => tw.filter(k => roOn(p.id, k, day)), on = S.staff.filter(p => has(p).length), mine = who && on.some(p => p.id === who), ages = c.ev ? c.sub : c.open ? '' : roAges(tw), sub = c.ev ? c.sub : ages === c.name ? '' : ages.replace(/ Stars$/, ''), no = who && !mine && (roClash(who, c, day) || roAway(who, day, c.start_time || '00:00', c.end_time || '23:59')), gone = here.filter(x => x.removing && tw.some(k => roHas(x, k)) && !on.some(p => p.id === x.staff_id)), lbl = `${c.name}, ${ages ? ages + ', ' : ''}${DAYS[i]} ${c.start_time ? fmtT(c.start_time) : ''}`, busy = p => tw.some(k => RO.pend[`${p.id}|${k.id}|${day}`]), named = p => { const x = edit && !busy(p) && here.find(y => y.staff_id === p.id && !y.removing && tw.some(k => roHas(y, k))); return x ? `<button class="nm" data-act="shift-edit" data-id="${x.id}" title="${esc(p.name)}, ${roTimes(x)}: change the times or add a note">${esc(nm[p.id].n)}</button>` : esc(nm[p.id].n); };
      const body = `<span class="cn"><b>${esc(c.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
      return `<div class="rb-c ${c.ev ? 'ev' : ''} ${on.length ? 'has' : ''} ${mine ? 'mine' : ''} ${no ? 'no' : ''}">${edit ? `<button class="rb-m" id="rbc-${c.id}-${i}" data-act="ro-add" data-c="${c.id}" data-d="${day}" ${who ? `aria-pressed="${!!mine}" aria-label="${esc(first)} on ${esc(lbl)}"` : `aria-label="Who is on ${esc(lbl)}"`}>${body}</button>` : `<div class="rb-m">${body}</div>`}
        ${on.length || gone.length ? `<div class="rb-ps">${on.map(p => `<span class="rb-p ${busy(p) ? 'busy' : ''}" ${hue(p.id)}>${named(p)}${has(p).length < tw.length ? `<small>${esc(roAges(has(p)).replace(/ Stars$/, ''))}</small>` : ''}${edit ? `<button data-act="ro-off" data-s="${p.id}" data-c="${c.id}" data-d="${day}" aria-label="Take ${esc(p.name)} off ${esc(lbl)}">×</button>` : ''}</span>`).join('')}${gone.map(x => `<span class="rb-p gone" ${hue(x.staff_id)}>${esc((nm[x.staff_id] || {}).n || '')}</span>`).join('')}</div>` : ''}</div>`; };
    // one heading for each time, then what is on then
    const timed = l => l.map((c, k) => (k && l[k - 1].start_time === c.start_time ? '' : `<h4 class="rb-t">${c.start_time ? fmtT(c.start_time) : 'No time set'}</h4>`) + card(c)).join(''), cards = (evs.length ? `<h4 class="rb-h">Events</h4>${timed(evs)}${cs.length ? '<h4 class="rb-h">Classes</h4>' : ''}` : '') + timed(cs.concat(op || []).sort((a, b) => a.start_time.localeCompare(b.start_time)));
    const shifts = here.map(x => { const st = roSt(x), tag = x.removing ? 'Removing' : x.replaces ? 'Changed' : '', in_ = `<b>${esc((nm[x.staff_id] || {}).n || 'Someone')}</b> <span>${roTimes(x)}</span>${x.note ? `<small>${esc(x.note)}</small>` : ''}${tag ? `<em>${tag}</em>` : ''}`;
      return edit && !x.removing ? `<button class="ro-p ${st}" ${hue(x.staff_id)} data-act="shift-edit" data-id="${x.id}" title="Change the times or add a note">${in_}</button>` : `<span class="ro-p ${st} ${x.removing ? 'gone' : ''}" ${hue(x.staff_id)}>${in_}${x.removing && edit && st === 'draft' ? `<button data-act="shift-undo" data-id="${x.id}" aria-label="Keep this shift">Undo</button>` : ''}</span>`; }).join('');
    return `<section class="rb-d ${i === d ? 'on' : ''} ${day === today() ? 'today' : ''}" aria-label="${DAYS[i]}"><h3><span>${DAYS[i].slice(0, 3)} ${parse(day).getDate()}</span><small class="${left && day >= today() ? 'gap' : ''}">${left ? `${left} to fill` : shut ? 'Closed' : cs.length || evs.length ? 'Filled' : ''}</small></h3>
      ${shut ? `<p class="muted small">${closedNote(shut)}</p>` : ''}${whole ? `<p class="rb-away">${esc(first)} ${whole}</p>` : who && leftC ? `<button class="rb-all" data-act="ro-all" data-d="${day}">${esc(first)} on the empty ${evs.length ? 'classes' : 'ones'}</button>` : ''}${cards}
      ${shifts || edit ? `<div class="rb-s"><h4>Shifts and notes</h4>${shifts}${edit ? `<button class="rb-n" data-act="shift-new" data-d="${day}" data-s="${who}">${icon('plus')} Extra shift</button>` : ''}</div>` : ''}</section>`; }).join('');
  const pick = `<div class="ro-days" style="--n:${days.length}" role="group" aria-label="Day">${days.map((v, i) => { const all = roGroups(v).concat(roEvents(v)), gap = all.filter(c => roTwins(c, v).some(k => !S.staff.some(p => roOn(p.id, k, v)))).length; return `<button data-act="ro-day" data-v="${i}" class="${i === d ? 'on' : ''}" aria-pressed="${i === d}"><b>${DAYS[i].slice(0, 3)}</b><small class="${gap && v >= today() ? 'gap' : ''}">${gap || (all.length ? '✓' : closedOn(v) ? 'Shut' : '–')}</small></button>`; }).join('')}</div>`;
  return `${edit ? `<div class="rb-top"><p class="rb-tip">${who ? `<span><b>${esc(first)}</b> is picked. Tap classes or events to put them on or take them off.</span>` : 'Pick a person, then tap their classes or events. Tap a name on the board to change their times or add a note.'}${who ? ' <button class="btn sm" data-act="ro-who" data-id="">Done</button>' : ''}</p>${teams.length ? `<div class="rb-teams" role="group" aria-label="Show a team from Deputy">${[{ id: '', name: 'Everyone' }, ...teams].map(t => `<button data-act="ro-team" data-id="${esc(t.id)}" class="${(team ? team.id : '') === t.id ? 'on' : ''}" aria-pressed="${(team ? team.id : '') === t.id}">${esc(t.name)}</button>`).join('')}</div>` : ''}${people}</div>` : ''}${pick}${roNext(days[days.length - 1])}<div class="rb ${who ? 'picking' : ''}" style="--n:${days.length}" aria-busy="${!!Object.keys(RO.pend).length}">${cols}</div>`;
}
/** The next events after this week, so nobody has to page through weeks to find them. */
function roNext(after) {
  const out = []; for (let d = addDays(after < today() ? today() : after, 1), n = 0; n < 90 && out.length < 4; d = addDays(d, 1), n++) roEvents(d).forEach(e => { if (out.length < 4 && !out.some(o => o.eid === e.eid)) out.push({ ...e, d }); });
  return out.length ? `<p class="rb-next"><span>Coming up:</span> ${out.map(e => `<button data-act="ro-go" data-d="${e.d}">${esc(e.name)}, ${fmtD(e.d)}${S.staff.some(p => roOn(p.id, e, e.d)) ? '' : ' <em>nobody on</em>'}</button>`).join('')}</p>` : '';
}
function roByPerson(wk, days) {
  const off = (p, d) => { const a = edit && roAway(p.id, d, '00:00', '23:59'); return !a ? '' : a === 'is on leave' ? 'On leave' : (S.deputy_away.filter(x => x.staff_id === p.id && x.date === d && x.start_time).map(x => `Not ${fmtT(x.start_time)}–${fmtT(x.end_time)}`).join(', ') || 'Not available'); };
  const rows = roRows(days[0], addDays(wk, 6), true), cash = roMoney(), edit = may(RO_EDIT), cell = x => { const names = uniq(roCls(x).map(id => (cls(id) || {}).name).concat(roEvs(x).map(id => (roEvAll().by[id] || {}).title)).filter(Boolean)), sub = [names.join(', '), x.note].filter(Boolean).map(esc).join(' · '), st = roSt(x), h = `${roTimes(x)}${sub ? `<small>${sub}</small>` : ''}${st === 'published' ? '' : `<small>${x.removing ? 'Removing' : x.replaces ? 'Changed' : RO_ST[st][0]}</small>`}`;
    return edit && !x.removing ? `<button class="shift ${st}" data-act="shift-edit" data-id="${x.id}">${h}</button>` : `<span class="shift ${st} ${x.removing ? 'gone' : ''}">${h}</span>`; };
  return `<div class="card tbl-wrap"><table class="tbl roster"><thead><tr><th>Staff</th>${days.map(d => `<th class="${d === today() ? 'today' : ''}">${DAYS[dow(d)].slice(0, 3)} ${fmtD(d).split(' ').slice(1).join(' ')}${closedOn(d) ? '<br><small>Closed</small>' : ''}</th>`).join('')}</tr></thead><tbody>${S.staff.filter(p => roCan(p) || rows.some(x => x.staff_id === p.id)).map(p => { const mine = rows.filter(x => x.staff_id === p.id), live = mine.filter(x => !x.removing);
    return `<tr><td><b>${esc(p.name)}</b><div class="muted tiny">${hrs(live.reduce((a, x) => a + shiftHrs(x), 0))}${cash && roRate(p.id) ? ` · about ${dollars(roCost(live))}` : ''}</div></td>${days.map(d => `<td class="${d === today() ? 'today' : ''}">${mine.filter(x => x.date === d).map(cell).join('')}${off(p, d) ? `<small class="ro-off">${off(p, d)}</small>` : ''}${edit && roCan(p) && off(p, d) !== 'On leave' ? `<button class="shift add" data-act="shift-new" data-s="${p.id}" data-d="${d}" aria-label="Add a shift for ${esc(p.name)} on ${fmtD(d)}">+</button>` : ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
}
function roWeek(wk, days, tabs, nav) {
  roLoad(); roDeputy(); const ps = may(RO_EDIT + '|roster.submit') ? roProblems(wk) : [], rows = roRows(wk, addDays(wk, 6)), v = UI.rView || 'class', cash = roMoney() && rows.some(x => roRate(x.staff_id)), late = rows.filter(x => roSt(x) === 'published' && !x.deputy_at && x.date >= today()).length;
  return head('Roster & hours', '', nav) + tabs + `<div class="ro-bar"><div class="seg" role="group" aria-label="Show by">${[['class', 'By class'], ['person', 'By person']].map(([k, l]) => `<button data-act="ro-view" data-v="${k}" class="${v === k ? 'on' : ''}" aria-pressed="${v === k}">${l}</button>`).join('')}</div><span class="muted small grow">${hrs(rows.reduce((a, x) => a + shiftHrs(x), 0))} rostered${Object.keys(RO.pend).length ? ' · Saving' : ''}${cash ? ` · about ${dollars(roCost(rows))} at ordinary rates` : ''}</span>${roMoneyBtn()}${may('roster.shifts') ? '<button class="btn sm" data-act="r-copy">Copy last week</button>' : ''}${RO.dep && RO.dep.connected && late ? `<button class="btn sm" data-act="ro-push" data-w="${wk}">Send ${late} to Deputy</button>` : ''}</div>${roStrip(wk, ps)}${roChecks(ps.filter(p => !p.gap))}${v === 'class' ? roBoard(wk, days) : roByPerson(wk, days)}`;
}

// ---- changing it
/** Nobody goes on while they are on leave or not available. Making a shift they already have shorter is fine, so it can be fixed. (0088 checks this too.) */
function roFree(x, patch) {
  const n = { ...x, ...patch }, a = roAway(n.staff_id, n.date, n.start_time, n.end_time); if (!a || (x && x.staff_id === n.staff_id && x.date === n.date && hm5(n.start_time) >= hm5(x.start_time) && hm5(n.end_time) <= hm5(x.end_time))) return;
  throw new Error(`${roWho(n.staff_id)} ${a} on ${fmtD(n.date)}`);
}
const roKeep = x => ({ staff_id: x.staff_id, date: x.date, start_time: x.start_time, end_time: x.end_time, note: x.note || null, class_ids: roCls(x), event_ids: roEvs(x), break_min: x.break_min || 0, deputy_area: x.deputy_area || null });
function roOpen(x) { const st = roSt(x); if (st === 'review' && !may('roster.review')) throw new Error(`this week is with ${roReviewer() ? roReviewer().name.split(' ')[0] : 'an owner'} for review. Take it back first.`); return st === 'draft' || st === 'review'; }
const roDid = r => { if (Array.isArray(r) && !r.length) throw new Error('that shift was changed by someone else. Refresh and try again.'); return r; };
// what was saved also goes straight into S.shifts, so several taps in a row work without asking for the whole list each time
const roGot = r => [].concat(r).filter(Boolean).forEach(x => { S.shifts = S.shifts.filter(y => y.id !== x.id).concat(x); });
async function roSave(x, patch) { roFree(x, patch); roGot(!x ? await DB.insert('shifts', { ...patch, status: 'draft' }) : roOpen(x) ? roDid(await DB.update('shifts', x.id, patch)) : await DB.insert('shifts', { ...roKeep(x), ...patch, status: 'draft', replaces: x.id })); }
async function roRemove(x) { if (!roOpen(x)) return roGot(await DB.insert('shifts', { ...roKeep(x), status: 'draft', replaces: x.id, removing: true })); if (x.replaces) return roGot(roDid(await DB.update('shifts', x.id, { removing: true }))); await DB.del('shifts', x.id); S.shifts = S.shifts.filter(y => y.id !== x.id); }
/** Off this class only; a shift with nothing left on it goes. */
async function roTakeOff(x, c) {
  const op = roOpening(x.date), only = c.open && roCls(x).map(cls).filter(Boolean).map(o => hm5(o.start_time)).sort()[0]; if (c.open) return only ? roSave(x, { start_time: only }) : roRemove(x);
  if (op && roHas(x, op) && !roEvs(x).length && roCls(x).every(id => id === c.id)) return roSave(x, { class_ids: [], start_time: op.start_time, end_time: op.end_time }); // still opening
  const cl = roCls(x).filter(id => id !== c.id).map(cls).filter(Boolean), el = roEvents(x.date).filter(o => o.id !== c.id && roHas(x, o)), ids = roEvs(x).filter(id => id !== c.eid || el.some(o => o.eid === id)), left = cl.concat(el.filter(o => o.start_time)); if (!cl.length && !ids.length) return roRemove(x);
  await roSave(x, { class_ids: cl.map(o => o.id), event_ids: ids, start_time: left.length && hm5(x.start_time) === hm5(c.start_time) ? left.map(o => hm5(o.start_time)).sort()[0] : x.start_time, end_time: left.length && hm5(x.end_time) === hm5(c.end_time) ? left.map(o => hm5(o.end_time)).sort().pop() : x.end_time });
}
const roDraw = () => { if (route().name !== 'roster' || $('#modal')) return; const x = ($('.rb-who') || {}).scrollLeft; UI.keepScroll = true; draw(); if (x && $('.rb-who')) $('.rb-who').scrollLeft = x; };
/** One tap: shows at once, then saves in turn behind it. */
function roTap(sid, c, d, on) {
  if (!c || roOn(sid, c, d) === on) return true; if (on && !c.start_time) return shiftForm({ staff_id: sid, date: d, event_ids: [c.eid] }); // no time on it yet: ask
  const p = S._staff[sid], clash = on && roClash(sid, c, d), away = on && roAway(sid, d, c.start_time, c.end_time); if (away) return toast(`${p.name.split(' ')[0]} ${away} then`); if (clash) return toast(`${p.name.split(' ')[0]} is on ${clash.name} at ${fmtT(clash.start_time)} then`);
  const k = `${sid}|${c.id}|${d}`, me = RO.pend[k] = { on };
  RO.q = RO.q.then(async () => { const x = roRows(d, d).find(y => y.staff_id === sid && roHas(y, c)); if (on && !x) await roPut({ staff_id: sid, date: d, start_time: hm5(c.start_time), end_time: hm5(c.end_time), class_ids: c.ev || c.open ? [] : [c.id], event_ids: c.ev ? [c.eid] : [], note: null, break_min: 0 }); else if (!on && x) await roTakeOff(x, c); })
    .catch(e => { RO.bad = true; toast(e.message[0].toUpperCase() + e.message.slice(1)); }).then(async () => { if (RO.pend[k] === me) delete RO.pend[k]; if (RO.bad && !Object.keys(RO.pend).length) { RO.bad = false; try { await load(['shifts']); } catch (e) { console.error('roster', e); } } roDraw(); });
  roDraw(); return true;
}
/** Both age groups of a class together. Stops at the first that can't be done, so it says why once. */
function roTapAll(sid, c, d, on) { if (c) for (const k of roTwins(c, d)) if (!roTap(sid, k, d, on)) return; }
const roAllOn = (sid, c, d) => roTwins(c, d).every(k => roOn(sid, k, d));
/** Puts someone on. If it runs on from a shift they already have that day (within half an hour) in the same Deputy area, the two become one. */
async function roPut(row) {
  const kin = x => roOnlyOpens(x) ? 'class' : roArea(x), gap = x => roOnlyOpens(x) || roOnlyOpens(row) ? 90 : 30; // whoever opens stays on until their first class
  const mine = roRows(row.date, row.date).filter(x => x.staff_id === row.staff_id), bump = mine.find(x => kin(x) !== kin(row) && roOver(x, row)); if (bump) throw new Error(`${roWho(row.staff_id).split(' ')[0]} already has a shift ${roTimes(bump)} that day`);
  const near = mine.filter(x => kin(x) === kin(row) && (x.deputy_area || null) === (row.deputy_area || null) && mins(x.start_time) - mins(row.end_time) <= gap(x) && mins(row.start_time) - mins(x.end_time) <= gap(x)); near.forEach(roOpen);
  if (!near.length) return roSave(null, row); const all = near.concat(row), lo = all.map(x => hm5(x.start_time)).sort()[0], hi = all.map(x => hm5(x.end_time)).sort().pop();
  await roSave(near[0], { start_time: lo, end_time: hi, class_ids: uniq(all.flatMap(roCls)), event_ids: uniq(all.flatMap(roEvs)), note: uniq(all.map(x => x.note).filter(Boolean)).join('\n') || null }); for (const x of near.slice(1)) await roRemove(x);
}
const roDone = async msg => { closeModal(); await refresh(['shifts', 'roster_weeks']); if (msg) toast(msg); };
const roClassTicks = (d, on) => roClasses(d).concat(roEvents(d).filter((e, i, l) => l.findIndex(o => o.eid === e.eid) === i)).map(c => `<label class="check"><input type="checkbox" name="${c.ev ? 'evs' : 'cls'}" value="${c.eid || c.id}" ${on.includes(c.eid || c.id) ? 'checked' : ''}> ${c.start_time ? `${fmtT(c.start_time)}–${fmtT(c.end_time)} ` : ''}${esc(c.name)} <span class="muted small">${esc(c.ev ? c.sub : (S._age[c.age_group] || {}).name || '')}</span></label>`).join('');
function roAsk(c, d) {
  const nm = roNames(), last = roRows(addDays(d, -7), addDays(d, -7)).find(x => roHas(x, c)), team = roTeam(c.ev ? c.area : 'class'), usual = last ? last.staff_id : c.teacher_id;
  const ppl = S.staff.filter(roCan).map(p => { const on = roAllOn(p.id, c, d), busy = !on && roClash(p.id, c, d), away = roAway(p.id, d, c.start_time || '00:00', c.end_time || '23:59'); return { p, on, busy, away, in: !team || team.ids.includes(p.id), sub: busy ? `on ${busy.name} then` : away ? away.replace(/^is /, '').replace('isn\'t', 'not') : p.id === usual ? (last ? 'last week' : 'usual teacher') : '' }; }).sort((a, b) => b.in - a.in || !!(a.busy || a.away) - !!(b.busy || b.away) || (b.p.id === usual) - (a.p.id === usual) || a.p.name.localeCompare(b.p.name));
  const btn = ({ p, on, busy, away, sub }) => `<button data-act="ro-put" data-s="${p.id}" data-c="${c.id}" data-d="${d}" style="--h:${nm[p.id].h}" class="${on ? 'on' : ''}" aria-pressed="${on}" ${busy || (away && !on) ? 'disabled' : ''}><b>${esc(p.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`, part = v => ppl.filter(x => x.in === v).map(btn).join('');
  modal(`${c.name}, ${fmtD(d)} ${c.start_time ? fmtT(c.start_time) : ''}`, `${team ? `<h3 class="rb-h">${esc(team.name)}</h3>` : ''}<div class="rb-ask">${part(true)}</div>${team && ppl.some(x => !x.in) ? `<h3 class="rb-h">Everyone else</h3><div class="rb-ask">${part(false)}</div>` : ''}`, { nofocus: true });
}
const roShape = x => ({ ...x, start_time: x.start_time || '15:30', end_time: x.end_time || '19:30' });
const roPre = () => { const f = $('[data-form=shift]'), el = $('#roPre'); if (!f || !el) return; const v = new FormData(f), g = k => v.get(k); el.textContent = g('date') && g('start_time') && g('end_time') > g('start_time') ? roNote({ date: g('date'), start_time: g('start_time'), end_time: g('end_time'), note: g('note'), class_ids: v.getAll('cls'), event_ids: v.getAll('evs'), deputy_area: g('deputy_area') }) : 'Pick a day and times first.'; };
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('[data-form=shift]')) setTimeout(roPre); });
const shiftForm = (x = {}) => { const st = x.id && roSt(x), was = x.replaces && S.shifts.find(y => y.id === x.replaces); modal(x.id ? 'Change shift' : 'Add shift', `<form class="form" data-form="shift" data-id="${x.id || ''}">${was ? `<p class="full muted small" style="margin:0">Was ${esc(roWho(was.staff_id))}, ${fmtD(was.date)}, ${roTimes(was)}.</p>` : ''}${field('Who', `<select name="staff_id" required><option value="">Choose</option>${S.staff.filter(p => roCan(p) || p.id === x.staff_id).map(p => opt(p.id, p.name, x.staff_id)).join('')}</select>`)}${field('Date', inp('date', x.date, 'date', 'required data-input="ro-date"'))}${field('Starts', inp('start_time', hm5(x.start_time || '15:30'), 'time', 'required'))}${field('Ends', inp('end_time', hm5(x.end_time || '19:30'), 'time', 'required'))}${field('Unpaid break', `<select name="break_min">${uniq([0, 15, 30, 45, 60, x.break_min || 0]).sort((a, b) => a - b).map(n => opt(n, n ? n + ' minutes' : 'None', x.break_min || 0)).join('')}</select>`)}${(roSet().areas || []).length ? field('Goes under in Deputy', `<select name="deputy_area"><option value="">Match the work</option>${roSet().areas.map(a => opt(a.id, a.name, x.deputy_area)).join('')}</select>`) : ''}
  <fieldset class="full ro-also"><legend>Classes and events</legend><div id="roCls">${roClassTicks(x.date || today(), roCls(x).concat(roEvs(x))) || '<p class="muted small" style="margin:0">No classes or events that day.</p>'}</div></fieldset>
  ${field('Custom note', `<textarea name="note" rows="3" maxlength="1000" placeholder="Anything else they need to know, e.g. Front desk, or covering for Mia">${esc(x.note || '')}</textarea>`, 'full')}<div class="full"><h3 class="rb-h">What goes on the shift</h3><pre class="ro-pre" id="roPre" aria-live="polite">${esc(x.date ? roNote(roShape(x)) : '')}</pre></div>
  <div class="full row"><button class="btn pri">Save</button>${x.replaces && st === 'draft' ? `<button type="button" class="btn" data-act="shift-undo" data-id="${x.id}">Undo this change</button>` : ''}${x.id ? `<button type="button" class="btn danger" data-act="shift-del" data-id="${x.id}">Remove shift</button>` : ''}</div></form>`); };
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.input === 'ro-date' && e.target.value) $('#roCls').innerHTML = roClassTicks(e.target.value, [...document.querySelectorAll('#roCls input:checked')].map(i => i.value)) || '<p class="muted small" style="margin:0">No classes or events that day.</p>'; });
FORMS.shift = async (f, v) => { await RO.q; if (v.end_time <= v.start_time) throw new Error('The end time must be after the start time.'); const was = f.dataset.id && S.shifts.find(x => x.id === f.dataset.id);
  await roSave(was, { event_ids: uniq([].concat(v.evs || [], was && was.date === v.date ? roEvs(was).filter(id => !roEvAll().by[id]) : [])), staff_id: v.staff_id, date: v.date, start_time: v.start_time, end_time: v.end_time, note: blank(v.note), class_ids: [].concat(v.cls || []), break_min: Number(v.break_min) || 0, ...('deputy_area' in v ? { deputy_area: Number(v.deputy_area) || null } : {}) }); await roDone(); };
FORMS['ro-submit'] = async (f, v) => { await RO.q; await roFresh(true); const n = await DB.rpc('roster_submit', { p_week: f.dataset.w, p_note: blank(v.note) }); await roDone(`Submitted ${n} change${n === 1 ? '' : 's'} for review`); };
FORMS['ro-back'] = async (f, v) => { await DB.rpc('roster_back', { p_week: f.dataset.w, p_note: v.note }); await roDone('Sent back'); };
/** Deputy, through the server. Says plainly what didn't go. */
async function roSend(act, wk, ok) { const r = await DB.fn('deputy', { act, week: wk }); RO.at = 0; if (r && r.error) throw new Error(r.error); const bad = (r && r.failed) || []; toast(bad.length ? `${bad.length} didn't go into Deputy: ${bad[0].error}` : ok); }

window.addEventListener('beforeunload', e => { if (Object.keys(RO.pend).length) e.preventDefault(); }); // still saving
// with someone picked, hold the mouse and drag over classes to put them on all of those
document.addEventListener('pointerdown', e => { const m = e.pointerType === 'mouse' && e.button === 0 && RO.who && e.target.closest && e.target.closest('button.rb-m'); RO.drag = m ? { c: m.dataset.c, d: m.dataset.d } : null; });
document.addEventListener('pointerup', () => { RO.drag = null; });
const roDrag = (id, d) => { const c = roSlot(id, d); if (c && c.start_time) roTapAll(RO.who, c, d, true); };
document.addEventListener('pointerover', e => { const g = RO.drag, m = g && e.buttons === 1 && e.target.closest && e.target.closest('button.rb-m'); if (!m || (m.dataset.c === g.c && m.dataset.d === g.d) || !may(RO_EDIT)) return; if (!g.go) { g.go = true; roDrag(g.c, g.d); } roDrag(m.dataset.c, m.dataset.d); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && RO.who && route().name === 'roster' && !$('#modal')) { RO.who = ''; roDraw(); } });

// ---- set up: who reviews, Deputy, and pay rates (only for people allowed to see money)
function roSetup() {
  roLoad(); roDeputy(); const c = roSet(), dep = RO.dep, ppl = S.staff.filter(p => p.active && permLevel('roster.review', p) === 'write'), dp = S.deputy_people || [], areas = c.areas || [], ttl = roAllTitles(), sel = k => field(`Deputy area: ${RO_AREAS[k][1].toLowerCase()}`, `<select name="${RO_AREAS[k][0]}"><option value="">Choose</option>${areas.map(a => opt(a.id, a.name, roAreaId(k))).join('')}</select>`);
  return `<div class="grid two">${may('roster.review') ? `<section class="card"><h2>Who reviews the roster</h2><form class="form" data-form="ro-set"><p class="full muted small" style="margin:0">It shows on their My Day. To add someone here, give them "Review the roster" in Settings, Staff access.</p>${field('Reviewer', `<select name="reviewer"><option value="">Any owner</option>${ppl.map(p => opt(p.id, p.name, c.reviewer)).join('')}</select>`, 'full')}
      ${areas.length ? Object.keys(RO_AREAS).map(sel).join('') : ''}${ttl.length ? `<div class="full"><h3 class="rb-h">Titles and training in Deputy</h3><p class="muted small" style="margin:0">Who is offered first for each kind of work. Someone can be in more than one team.</p></div>${ttl.map(n => field(n, `<select name="team:${esc(n)}"><option value="">Not a team</option>${Object.keys(RO_AREAS).map(k => opt(k, RO_AREAS[k][1], roKind(n))).join('')}</select>`)).join('')}` : ''}<div class="full"><h3 class="rb-h">Shift notes</h3><p class="muted small" style="margin:0">Every shift gets its classes and events with their times. These are the parts that stay the same.</p></div>${[['week', 'Before classes, Monday to Friday', 3], ['sat', 'Before classes, Saturday', 3], ['arrive', 'Arrival', 2], ['close', 'At the end', 3]].map(([k, l, r]) => field(l, `<textarea name="note_${k}" rows="${r}" maxlength="600" ${k === 'sat' ? 'placeholder="8:10am - Opening Procedure"' : ''}>${esc({ ...NOTE_IS, ...roNotes() }[k])}</textarea>`, 'full')).join('')}<p class="full muted small" style="margin:0">Before classes: one a line, with the time first. Whoever is on for the first one gets the whole running order.</p><div class="full"><button class="btn pri">Save</button></div></form></section>
    <section class="card"><div class="sec-title"><h2>Deputy</h2>${dep ? chip(dep.connected ? 'Connected' : 'Not connected', dep.connected ? 'ok' : 'warn') : chip('Checking')}</div>${!dep ? '' : dep.connected ? `<p class="muted small">Signed in as ${esc(dep.as || 'Deputy')}. ${c.synced_at ? 'Last checked ' + fmtTS(c.synced_at) + '.' : 'Get the staff list, pay rates, areas and leave to start.'}</p><button class="btn" data-act="ro-sync">Get staff, pay rates, areas and leave</button>${dp.length ? `<div class="list" style="margin-top:10px">${dp.filter(p => p.active || p.staff_id).sort((a, b) => a.name.localeCompare(b.name)).map(p => `<div class="item ro-link"><div class="t">${esc(p.name)}</div><select aria-label="${esc(p.name)} in the hub" data-ro-link="${p.deputy_id}"><option value="">Not linked</option>${S.staff.filter(x => roCan(x) || x.id === p.staff_id).map(x => opt(x.id, x.name, p.staff_id)).join('')}</select></div>`).join('')}</div>` : ''}` : `<p>${dep.error ? esc(dep.error) : 'The roster works without it. Once the key is saved, approved shifts go into Deputy and publishing happens there too.'}</p><p class="muted small">The key is saved in Supabase, Edge Functions, Secrets, never in the hub: <code>DEPUTY_HOST</code> (such as yourstudio.au.deputy.com) and <code>DEPUTY_TOKEN</code>.</p><button class="btn sm" data-act="ro-again">Check again</button>`}</section>` : ''}
    ${may('roster.money:read') ? `<section class="card"><div class="sec-title"><h2>Pay rates</h2>${roMoneyBtn()}</div><p class="muted small">Ordinary hourly rate, for a rough cost of the week. Weekend rates, allowances and super aren't included. Only people with "See pay rates and roster cost" get any of this.</p>${!roShown() ? '' : c.synced_at ? `<p class="muted small">These come from Deputy. Change a rate there, then get it again here.</p><div class="list">${S.staff.filter(roCan).map(p => `<div class="item"><div class="grow t">${esc(p.name)}</div><span class="${roRate(p.id) ? '' : 'muted small'}">${roRate(p.id) ? '$' + roRate(p.id).toFixed(2) + ' an hour' : dp.some(x => x.staff_id === p.id) ? 'No hourly rate in Deputy' : 'Not linked to Deputy'}</span></div>`).join('')}</div>` : `<form class="form" data-form="ro-pay">${S.staff.filter(roCan).map(p => field(p.name, inp('pay_' + p.id, roRate(p.id) || '', 'number', 'min="0" max="1000" step="0.01" inputmode="decimal"'))).join('')}<div class="full"><button class="btn pri">Save</button></div></form>`}</section>` : ''}</div>`;
}
FORMS['ro-set'] = async (f, v) => { const notes = Object.fromEntries(Object.keys(NOTE_IS).map(k => [k, String(v['note_' + k] || '').trim()])), lost = ['week', 'sat'].flatMap(k => notes[k].split('\n').filter(l => l.trim() && !noteDaily({ week: l }, '2027-01-04').length))[0]; if (lost) throw new Error(`Start this line with a time, like 3:30pm - Opening Procedure: ${lost}`);
  await load(['settings']); await DB.upsert('settings', { key: 'roster', value: { ...roSet(), reviewer: blank(v.reviewer), notes, teams: { ...roSet().teams, ...Object.fromEntries(Object.entries(v).filter(([k]) => k.startsWith('team:')).map(([k, t]) => [k.slice(5), t])) }, ...('area_class' in v ? Object.fromEntries(Object.values(RO_AREAS).map(([k]) => [k, Number(v[k]) || null])) : {}) } }, 'key'); await refresh(['settings']); toast('Saved'); };
FORMS['ro-pay'] = async (f, v) => { for (const p of S.staff.filter(roCan)) { const n = Number(v['pay_' + p.id]) || 0; if (n === roRate(p.id)) continue; if (n) await DB.upsert('staff_pay', { staff_id: p.id, hourly: n }, 'staff_id'); else await DB.del('staff_pay', { staff_id: p.id }); } await refresh(['staff_pay']); toast('Saved'); };
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.roLink; if (!k || !may('roster.review')) return; guard(async () => { const id = blank(e.target.value), had = id && S.deputy_people.find(p => p.staff_id === id && String(p.deputy_id) !== k); if (had) await DB.update('deputy_people', { deputy_id: had.deputy_id }, { staff_id: null }); await DB.update('deputy_people', { deputy_id: Number(k) }, { staff_id: id }); await refresh(['deputy_people']); }, 'Saved'); });
Object.assign(ACT, {
  'ro-view': d => { UI.rView = d.v; UI.keepScroll = true; draw(); }, 'ro-day': d => { UI.rDay = Number(d.v); UI.keepScroll = true; draw(); }, 'ro-checks': d => { UI.rChk = !!d.v; UI.keepScroll = true; draw(); },
  'ro-fix': d => { UI.rDay = dow(d.d); draw(); const x = d.id && S.shifts.find(y => y.id === d.id); if (x && may(RO_EDIT)) shiftForm(x); },
  'ro-money': () => { const on = !roShown(); RO.money = on; try { localStorage.setItem('ro-money', on ? '1' : ''); } catch (e) {} UI.keepScroll = true; draw(); },
  'ro-who': d => { RO.who = RO.who === d.id ? '' : d.id; roDraw(); },
  'ro-team': d => { UI.rTeam = d.id; roDraw(); }, 'ro-go': d => { UI.rWeek = monday(d.d); UI.rDay = dow(d.d); draw(); },
  'ro-add': d => { const c = roSlot(d.c, d.d); if (!c) return; if (RO.who) roTapAll(RO.who, c, d.d, !roAllOn(RO.who, c, d.d)); else roAsk(c, d.d); },
  'ro-put': d => { const c = roSlot(d.c, d.d); closeModal(); if (c) roTapAll(d.s, c, d.d, !roAllOn(d.s, c, d.d)); },
  'ro-all': d => { const n = roClasses(d.d).filter(c => !S.staff.some(p => roOn(p.id, c, d.d)) && !roClash(RO.who, c, d.d) && !roAway(RO.who, d.d, c.start_time, c.end_time)); let k = 0; n.forEach(c => { if (!roClash(RO.who, c, d.d)) { roTap(RO.who, c, d.d, true); k++; } }); if (!k) toast('They can\'t do any of those: away, or on something else then'); },
  'ro-off': d => roTapAll(d.s, roSlot(d.c, d.d), d.d, false),
  'shift-new': d => shiftForm({ staff_id: d.s, date: d.d }),
  'shift-edit': d => { const x = S.shifts.find(y => y.id === d.id); try { roOpen(x); } catch (e) { return toast(e.message[0].toUpperCase() + e.message.slice(1)); } shiftForm(x); },
  'shift-del': d => guard(async () => { await RO.q; await roRemove(S.shifts.find(x => x.id === d.id)); await roDone(); }),
  'shift-undo': d => guard(async () => { await RO.q; await DB.del('shifts', d.id); await roDone('Put back as it was'); }),
  'r-copy': () => guard(async () => {
    await RO.q; const wk = UI.rWeek || monday(today()), rows = [], out = [];
    for (const x of roRows(addDays(wk, -7), addDays(wk, -1))) { const d = addDays(x.date, 7), p = S._staff[x.staff_id]; if (closedOn(d) || !roCan(p) || roRows(d, d).some(y => y.staff_id === x.staff_id && roOver(x, y))) continue;
      const cs = roCls(x).filter(id => cls(id) && cls(id).active && cls(id).day === dow(d)); if ((roCls(x).length || roEvs(x).length) && !cs.length) continue; if (roAway(x.staff_id, d, x.start_time, x.end_time)) { out.push(`${p.name.split(' ')[0]} ${DAYS[dow(d)].slice(0, 3)}`); continue; } rows.push({ ...roKeep(x), date: d, class_ids: cs, event_ids: [], status: 'draft' }); }
    if (rows.length) await DB.insert('shifts', rows); await roDone((rows.length ? `Copied ${rows.length} shift${rows.length === 1 ? '' : 's'}` : 'Nothing to copy') + (out.length ? `. Left out, on leave or not available: ${uniq(out).slice(0, 4).join(', ')}${uniq(out).length > 4 ? ' and more' : ''}` : ''));
  }),
  'ro-submit': d => { const ps = roProblems(d.w), bad = ps.filter(p => p.l === 'err'), w = ps.filter(p => p.l === 'warn'), ul = xs => `<ul class="ro-ul">${xs.slice(0, 8).map(p => `<li>${esc(p.t)}</li>`).join('')}${xs.length > 8 ? `<li>and ${xs.length - 8} more</li>` : ''}</ul>`;
    modal(bad.length ? 'Fix these first' : 'Submit for review', bad.length ? ul(bad) : `<form class="form" data-form="ro-submit" data-w="${d.w}"><p class="full" style="margin:0">Week of ${fmtD(d.w)}. It goes to ${esc(roReviewer() ? roReviewer().name : 'the owners')} to check. Staff don't see it yet.</p>${w.length ? `<div class="full"><b>Still to check</b>${ul(w)}</div>` : ''}${field('Note (optional)', '<textarea name="note" rows="2" maxlength="1000"></textarea>', 'full')}<div class="full"><button class="btn pri">Submit</button></div></form>`); },
  'ro-take': d => guard(async () => { await DB.rpc('roster_back', { p_week: d.w, p_note: null }); await roDone('Back with you as a draft'); }),
  'ro-back': d => modal('Send back', `<form class="form" data-form="ro-back" data-w="${d.w}">${field('What needs changing?', '<textarea name="note" rows="3" maxlength="1000" required></textarea>', 'full')}<div class="full"><button class="btn pri">Send back</button></div></form>`),
  'ro-approve': d => guard(async () => { await RO.q; await roFresh(true); await DB.rpc('roster_approve', { p_week: d.w }); try { if (RO.dep && RO.dep.connected) await roSend('push', d.w, 'Approved and in Deputy. Publish when you are ready.'); else toast('Approved. Publish when you are ready.'); } finally { await roDone(); } }),
  'ro-push': d => guard(async () => { try { await roSend('push', d.w, 'In Deputy'); } finally { await roDone(); } }),
  'ro-publish': d => { const n = S.shifts.filter(x => roSt(x) === 'approved' && x.date >= d.w && x.date <= addDays(d.w, 6)).length, dep = RO.dep && RO.dep.connected; modal('Publish the roster', `<p>${n} change${n === 1 ? '' : 's'} for the week of ${fmtD(d.w)}. ${dep ? 'They are published in Deputy, which may tell your staff straight away, and in the hub.' : 'Staff see them in the hub. Deputy isn\'t connected, so nothing goes there.'}</p><button class="btn pri" data-act="ro-publish-go" data-w="${d.w}">Publish</button>`, { nofocus: true }); },
  'ro-publish-go': (d, el) => { if (el) el.disabled = true; return guard(async () => { try { if (RO.dep && RO.dep.connected) await roSend('publish', d.w, 'Published'); else { await DB.rpc('roster_publish', { p_ids: S.shifts.filter(x => roSt(x) === 'approved' && x.date >= d.w && x.date <= addDays(d.w, 6)).map(x => x.id) }); toast('Published. Staff can see it now.'); } } finally { await roDone(); } }); },
  'ro-sync': () => guard(async () => { const r = await DB.fn('deputy', { act: 'sync' }); if (r && r.error) throw new Error(r.error); RO.at = 0; await load(['settings', 'shifts', 'deputy_people', 'deputy_away'].concat(may('roster.money:read') ? ['staff_pay'] : [])); draw(); toast(`${r.people} people, ${r.areas} areas and ${r.away} days of leave from Deputy${r.pay_error ? '. The key can\'t read pay rates' : ''}`); }),
  'ro-again': () => { RO.dep = null; draw(); }
});

// ---------- birthday parties ----------
const PARTY_PKG = ['Dance party', 'Acro party', 'Circus party', 'Mixed party', 'Custom'];
const PARTY_ST = { enquiry: ['Enquiry', 'warn'], booked: ['Booked', 'brand'], done: ['Done', 'ok'], cancelled: ['Cancelled', ''] };
function partyItem(x) {
  const late = x.status === 'booked' && x.date && x.date < today();
  return `<div class="item stack-m"><span class="av" style="background:var(--star-soft);color:var(--star-ink)">${icon('gift')}</span><div class="grow"><div class="t">${esc(x.child_name || 'Birthday')}${x.child_age ? ' turns ' + x.child_age : ''} ${chip(PARTY_ST[x.status][0], PARTY_ST[x.status][1])} ${late ? chip('Mark as done', 'warn') : ''}</div>
    <div class="s">${x.date ? fmtLong(x.date) + (x.start_time ? ' at ' + fmtT(x.start_time) : '') : 'No date yet'}${x.package ? ' · ' + esc(x.package) : ''}${x.guests ? ' · ' + x.guests + ' guests' : ''}${x.room ? ' · ' + esc(x.room) : ''}</div>
    <div class="s">${x.family_id ? `<a href="#/family/${x.family_id}">${esc(x.contact_name)}</a>` : esc(x.contact_name)}${x.mobile ? ` · <a href="tel:${esc(x.mobile)}">${esc(x.mobile)}</a>` : ''}${x.total && seePaid() ? ' · ' + money(x.total) : ''}${hasDeposit(x) ? ' · deposit ' + (seePaid() ? money(x.deposit) + ' ' : '') + (x.deposit_paid ? 'paid' : 'not paid') : ''}${x.total || !seePaid() ? (x.paid ? ' · ' + chip('Paid in full', 'ok') : '') : ''}${x.notes ? ' · ' + esc(x.notes) : ''}</div></div>
    <div class="acts">${x.status === 'enquiry' ? `<button class="btn sm pri" data-act="party-st" data-id="${x.id}" data-v="booked">Booked</button>` : ''}${x.status === 'booked' && x.date <= today() ? `<button class="btn sm pri" data-act="party-st" data-id="${x.id}" data-v="done">Done</button>` : ''}<button class="btn sm" data-act="party-edit" data-id="${x.id}">Edit</button></div></div>`;
}
SCREENS.parties = () => {
  const tab = UI.ptTab || 'booked', ps = S.parties || [], t = today();
  const sets = { enquiry: ps.filter(x => x.status === 'enquiry'), booked: ps.filter(x => x.status === 'booked'), done: ps.filter(x => x.status === 'done'), cancelled: ps.filter(x => x.status === 'cancelled') };
  const list = sets[tab].sort((a, b) => tab === 'done' || tab === 'cancelled' ? (b.date || '').localeCompare(a.date || '') : (a.date || '9').localeCompare(b.date || '9'));
  const dep = sets.booked.filter(x => hasDeposit(x) && !x.deposit_paid).length, month = ps.filter(x => ['booked', 'done'].includes(x.status) && (x.date || '').slice(0, 7) === t.slice(0, 7)).reduce((a, x) => a + Number(x.total || 0), 0);
  return head('Birthday parties', 'Enquiry, booked, done. Every party is a room full of future students: ask for parents\' details.', `<button class="btn pri" data-act="party-new">${icon('plus')} New party</button>`) +
    `<div class="kpis"><div class="kpi ${sets.enquiry.length ? 'hot' : 'zero'}"><b>${sets.enquiry.length}</b><span>enquiries to follow up</span></div><div class="kpi"><b>${sets.booked.filter(x => (x.date || '') >= t).length}</b><span>booked and coming up</span></div><div class="kpi ${dep ? 'hot' : 'zero'}"><b>${dep}</b><span>deposits not paid</span></div>${seeBiz() && seePaid() ? `<div class="kpi"><b>${money(month)}</b><span>parties this month</span></div>` : ''}</div>
    <div class="tabs">${Object.entries(PARTY_ST).map(([k, [l]]) => `<button data-act="pt-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l} (${sets[k].length})</button>`).join('')}</div>
    <div class="card">${list.length ? `<div class="list">${list.map(partyItem).join('')}</div>` : emptyCard('gift', 'Nothing here', tab === 'enquiry' ? 'Party enquiries go here first, then move to Booked.' : '')}</div>`;
};
const partyForm = (x = {}) => modal(x.id ? 'Edit party' : 'New birthday party', `<form class="form" data-form="party" data-id="${x.id || ''}"><h3 class="full">Parent</h3>${field('Name', inp('contact_name', x.contact_name, 'text', 'required'))}${field('Mobile', inp('mobile', x.mobile, 'tel'))}${field('Email', inp('email', x.email, 'email'), 'full')}
  <h3 class="full" style="margin-top:6px">Party</h3>${field('Birthday child', inp('child_name', x.child_name))}${field('Turning', inp('child_age', x.child_age, 'number', 'min="1" max="18"'))}${field('Date', inp('date', x.date, 'date'))}${field('Starts', inp('start_time', (x.start_time || '').slice(0, 5), 'time'))}
  ${field('Package', `<select name="package">${PARTY_PKG.map(k => opt(k, k, x.package)).join('')}</select>`)}${field('Guests', inp('guests', x.guests, 'number', 'min="1"'))}${field('Room', inp('room', x.room))}${field('Status', `<select name="status">${Object.entries(PARTY_ST).map(([k, [l]]) => opt(k, l, x.status || 'enquiry')).join('')}</select>`)}
  ${seePaid() ? field('Total price', inp('total', x.total, 'number', 'min="0" step="0.01"')) + field('Deposit', inp('deposit', x.deposit, 'number', 'min="0" step="0.01"')) : ''}<label class="check"><input type="checkbox" name="deposit_paid" ${x.deposit_paid ? 'checked' : ''}> Deposit paid</label><label class="check"><input type="checkbox" name="paid" ${x.paid ? 'checked' : ''}> Paid in full</label>
  ${field('Notes', `<textarea name="notes" rows="2" placeholder="Theme, cake, allergies…">${esc(x.notes || '')}</textarea>`, 'full')}<div class="full row"><button class="btn pri">Save</button>${x.id ? `<button type="button" class="btn danger" data-act="party-del" data-id="${x.id}">Delete</button>` : ''}</div></form>`);
FORMS.party = async (f, v) => {
  const fm = v.mobile ? famBy9(m9(v.mobile)) : null, n = k => v[k] === '' ? null : Number(v[k]);
  const row = { contact_name: v.contact_name.trim(), mobile: blank(v.mobile), email: blank(v.email), child_name: blank(v.child_name), child_age: n('child_age'), date: blank(v.date), start_time: blank(v.start_time), package: v.package, guests: n('guests'), room: blank(v.room), status: v.status, ...(seePaid() ? { total: n('total'), deposit: n('deposit') } : {}), deposit_paid: !!v.deposit_paid, paid: !!v.paid, notes: blank(v.notes), family_id: fm ? fm.id : null };
  if (f.dataset.id) await DB.update('parties', f.dataset.id, row); else await DB.insert('parties', row);
  closeModal(); UI.ptTab = v.status; await refresh(['parties']); toast('Saved');
};

// ---------- shop and stock ----------
SCREENS.shop = () => {
  const ps = (S.products || []).filter(x => x.active || UI.shopAll), cats = uniq(ps.map(x => x.category)).sort(), t = today();
  const moves = (S.stock_moves || []).slice().sort((a, b) => b.at.localeCompare(a.at));
  const pr = id => (S.products || []).find(x => x.id === id) || {};
  const sold = moves.filter(m => m.reason === 'sale' && m.at.slice(0, 7) === t.slice(0, 7)).reduce((a, m) => a + -m.change * Number(pr(m.product_id).price || 0), 0);
  const low = ps.filter(x => x.active && x.stock <= x.low_at);
  return head('Shop & stock', 'Uniform, merch and costume stock. Tap Sold when something goes out the door.', may('shop.products') ? `<button class="btn pri" data-act="prod-new">${icon('plus')} Add product</button>` : '') +
    `<div class="kpis"><div class="kpi ${low.length ? 'hot' : 'zero'}"><b>${low.length}</b><span>running low</span></div>${seeBiz() && seePrices() ? `<div class="kpi"><b>${money(sold)}</b><span>sold this month</span></div><div class="kpi"><b>${money(ps.reduce((a, x) => a + Math.max(0, x.stock) * Number(x.price || 0), 0))}</b><span>stock on the shelf</span></div>` : ''}</div>
    ${ps.length ? cats.map(c => `<h3 style="margin:14px 0 8px">${esc(c)}</h3><div class="card"><div class="list">${ps.filter(x => x.category === c).sort((a, b) => a.name.localeCompare(b.name) || String(a.size || '').localeCompare(String(b.size || ''), undefined, { numeric: true })).map(x => `<div class="item stack-m"><div class="grow"><div class="t">${esc(x.name)}${x.size ? ' · ' + esc(x.size) : ''} ${x.active ? '' : chip('Not for sale')}</div><div class="s">${seePrices() ? money(x.price) : ''}</div></div>
      ${chip(x.stock + ' in stock', x.stock <= 0 ? 'err' : x.stock <= x.low_at ? 'warn' : 'ok')}<div class="acts"><button class="btn sm pri" data-act="stock" data-id="${x.id}" data-k="sale" ${x.stock > 0 ? '' : 'disabled'}>Sold</button><button class="btn sm" data-act="stock" data-id="${x.id}" data-k="restock">Restock</button>${may('shop.products') ? `<button class="btn sm" data-act="prod-edit" data-id="${x.id}">Edit</button>` : ''}</div></div>`).join('')}</div></div>`).join('')
      : `<div class="card">${emptyCard('shop', 'No products yet', may('shop.products') ? 'Add uniform items, merch or costume pieces with how many you have.' : 'The owner adds products here.')}</div>`}
    ${moves.length ? `<h3 style="margin:18px 0 8px">Recent</h3><div class="card"><div class="list">${moves.slice(0, 15).map(m => { const p = pr(m.product_id); return `<div class="item"><div class="grow"><div class="t">${m.change > 0 ? '+' : ''}${m.change} ${esc(p.name || '')}${p.size ? ' (' + esc(p.size) + ')' : ''}</div><div class="s">${{ sale: 'Sold', restock: 'Restocked', adjust: 'Stock count', costume: 'Costume' }[m.reason]}${m.family_id ? ' to ' + esc(fname(fam(m.family_id))) : ''}${m.note ? ' · ' + esc(m.note) : ''} · ${esc(((S._staff[m.by] || {}).name || '').split(' ')[0])} ${fmtTS(m.at)}</div></div></div>`; }).join('')}</div></div>` : ''}
    ${may('shop.products') ? `<p><label class="check"><input type="checkbox" data-act="shop-all" ${UI.shopAll ? 'checked' : ''}> Show products not for sale</label></p>` : ''}`;
};
const prodForm = (x = {}) => modal(x.id ? 'Edit product' : 'Add product', `<form class="form" data-form="product" data-id="${x.id || ''}">${field('Name', inp('name', x.name, 'text', 'required placeholder="e.g. Ascendance leotard"'), 'full')}${field('Category', inp('category', x.category || 'Uniform', 'text', 'list="pcats"'))}<datalist id="pcats">${['Uniform', 'Merch', 'Costume', 'Shoes', 'Drinks & snacks'].map(c => `<option value="${c}">`).join('')}</datalist>${field('Size', inp('size', x.size, 'text', 'placeholder="e.g. Child 8"'))}
  ${field('Price', inp('price', x.price ?? '', 'number', 'min="0" step="0.01" required'))}${x.id ? field('Stock count (if you just counted)', inp('count', x.stock, 'number')) : field('How many you have', inp('count', 0, 'number', 'min="0"'))}${field('Warn me at', inp('low_at', x.low_at ?? 2, 'number', 'min="0"'))}<label class="check"><input type="checkbox" name="active" ${x.active !== false ? 'checked' : ''}> For sale</label>
  <div class="full row"><button class="btn pri">Save</button>${x.id ? `<button type="button" class="btn danger" data-act="prod-del" data-id="${x.id}">Delete</button>` : ''}</div></form>`);
FORMS.product = async (f, v) => {
  const row = { name: v.name.trim(), category: (v.category || 'Uniform').trim(), size: blank(v.size), price: Number(v.price) || 0, low_at: Number(v.low_at) || 0, active: !!v.active };
  let id = f.dataset.id, before = 0;
  if (id) { before = ((S.products || []).find(x => x.id === id) || {}).stock || 0; await DB.update('products', id, row); } else id = (await DB.insert('products', row)).id;
  const diff = Number(v.count || 0) - before; if (diff) await DB.insert('stock_moves', { product_id: id, change: diff, reason: f.dataset.id ? 'adjust' : 'restock', note: f.dataset.id ? 'Stock count' : 'Opening stock', by: S.me.id });
  closeModal(); await refresh(['products', 'stock_moves']); toast('Saved');
};
FORMS.stock = async (f, v) => {
  const k = f.dataset.k, q = Math.max(1, Number(v.qty) || 1), p = S.products.find(x => x.id === f.dataset.id), fm = v.family ? S.families.find(x => x.id === v.family) : null;
  if (k === 'sale' && q > p.stock) throw new Error('Only ' + p.stock + ' in stock.');
  await DB.insert('stock_moves', { product_id: p.id, change: k === 'sale' ? -q : q, reason: k, family_id: fm ? fm.id : null, note: blank(v.note), by: S.me.id });
  closeModal(); await refresh(['products', 'stock_moves']); toast(k === 'sale' ? 'Sold' : 'Restocked');
};

// ---------- foyer TV ----------
let TV = null;
function tvPanels() {
  const t = today(), d = dow(t), now = nowHM(), short = s => esc(s.first) + ' ' + esc((s.last || '')[0] || '') + '.';
  const out = [];
  const shut = closedOn(t); if (shut) out.push(['We\'re on a break', `<p class="tv-msg">${esc(shut.name || 'The studio is closed')}. Classes are back ${esc(fmtLong(addDays(shut.to, 1)))}. See you then!</p>`]);
  const cs = d < 6 && !shut ? S.classes.filter(c => c.active && c.day === d && c.end_time.slice(0, 5) >= now).slice(0, 4) : [];
  if (cs.length) out.push(['On today', `<div class="tv-list">${cs.map(c => `<div class="tv-row ${c.start_time.slice(0, 5) <= now ? 'now' : ''}"><b>${fmtT(c.start_time)}</b><span>${esc(c.name)}<small>${esc((S._age[c.age_group] || {}).name || '')}</small></span>${c.start_time.slice(0, 5) <= now ? '<em>On now</em>' : ''}</div>`).join('')}</div>`]);
  const bd = S.students.filter(s => s.dob && ['active', 'hold'].includes(s.status) && [-3, -2, -1, 0, 1, 2, 3].some(i => addDays(t, i).slice(5) === s.dob.slice(5)));
  if (bd.length) out.push(['Happy birthday!', `<div class="tv-names">${bd.slice(0, 12).map(s => `<span>${STAR}${short(s)}</span>`).join('')}</div>`]);
  const since = addDays(t, -14), wins = [];
  const byLvl = {}; S.skills.forEach(k => (byLvl[k.discipline + '|' + k.level] = byLvl[k.discipline + '|' + k.level] || []).push(k.id));
  const ss = {}; S.student_skills.forEach(x => (ss[x.student_id] = ss[x.student_id] || []).push(x));
  Object.entries(ss).forEach(([sid, xs]) => { const s = S._students[sid]; if (!s || s.status === 'past') return; const have = new Map(xs.map(x => [x.skill_id, x.achieved_on || ''])); Object.entries(byLvl).forEach(([k, ids]) => { if (ids.every(id => have.has(id)) && ids.some(id => have.get(id) >= since)) wins.push([s, k.split('|')]); }); });
  if (wins.length) out.push(['Level complete!', `<div class="tv-names">${wins.slice(0, 12).map(([s, [dsc, l]]) => `<span>${STAR}${short(s)} <small>${esc(l)} ${esc(dsc)}</small></span>`).join('')}</div>`]);
  (S.events || []).filter(e => e.pack === 'live' && (e.end_date || e.date) >= t).slice(0, 2).forEach(e => { const th = (typeof EVB_THEMES !== 'undefined' && EVB_THEMES[(e.details || {}).theme]) || ['', '#742083', '#ee2a7f'];
    out.push(['Book now', `<div style="border-radius:18px;padding:26px;min-height:${(e.details || {}).cover ? 320 : 0}px;display:flex;flex-direction:column;justify-content:flex-end;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.4);background:${artBg((e.details || {}).cover, th[1], th[2])}"><div style="font-size:44px;font-weight:900">${esc(e.name)}</div><div style="font-size:24px">${esc((e.details || {}).tagline || '')}</div><div style="font-size:20px;margin-top:10px">Ask at the desk or book online</div></div>`]); });
  const ev = (S.events || []).filter(e => e.status !== 'done' && e.date && e.date >= t).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  if (ev.length) out.push(['Coming up', `<div class="tv-list">${ev.map(e => `<div class="tv-row"><b>${fmtD(e.date)}</b><span>${esc(e.name)}<small>${esc(e.venue || '')}</small></span></div>`).join('')}</div>`]);
  out.push([S.studio.tv_message ? 'News' : 'Bring a friend', `<p class="tv-msg">${esc(S.studio.tv_message || 'Know someone who would love to dance, flip or fly? They can try every class for a week with a 7-day class pass. Ask at the desk!')}</p>`]);
  return out;
}
function tvDraw() {
  const ps = tvPanels(), i = TV.i % ps.length, [h, body] = ps[i];
  $('#app').innerHTML = `<div class="tv"><header><img src="img/logo.png" alt="Ascendance Academy"><div class="tv-clock">${new Date().toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}</div></header><main><h1>${h}</h1>${body}</main><footer><div class="tv-dots">${ps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><button class="tv-exit" data-act="tv-exit">Staff</button></footer></div>`;
}
function tvStart() { if (!TV) { TV = { i: 0, t: setInterval(() => { TV.i++; tvDraw(); }, 12000), r: setInterval(() => load().catch(() => {}), 10 * 6e4) }; } tvDraw(); }
function tvStop() { if (TV) { clearInterval(TV.t); clearInterval(TV.r); TV = null; } }

Object.assign(ACT, {
  'clock-in': (d, b) => clockGo('in', null, b),
  'clock-out': (d, b) => clockGo('out', d.why, b),
  'ask-ok': (d, b) => { const el = b.closest('#askCard') && $(`#askCard [data-ask="${d.id}"]`); b.disabled = true; guard(async () => { const r = await DB.rpc('clock_decide', { p_entry: d.id, p_ok: !!d.v, p_until: d.v && el ? (Number(el.value) ? new Date(Number(el.value)).toISOString() : 'infinity') : null }); if (r.ok) { CD.asks = CD.asks.filter(a => a.id !== d.id); delete CD.ends[d.id]; } await refresh(['time_entries', 'shifts']); clockDay(true); toast(r.msg || r.error); }).finally(() => { b.disabled = false; }); },
  'ask-end': (d, b) => { const v = Number($(`#askCard [data-ask="${d.id}"]`).value); if (!v) return toast('Pick a finish time first'); b.disabled = true; guard(async () => { const r = await DB.rpc('clock_finish', { p_entry: d.id, p_until: new Date(v).toISOString() }); if (r.ok) delete CD.ends[d.id]; await refresh(['time_entries', 'shifts']); clockDay(true); toast(r.msg || r.error); }).finally(() => { b.disabled = false; }); },
  'te-ok': d => guard(async () => { await DB.update('time_entries', d.id, { flag: null }); await refresh(['time_entries']); }, 'Checked'),
  'r-tab': d => { UI.rTab = d.v; draw(); }, 'r-week': d => { UI.rWeek = d.v; draw(); }, 'h-from': d => { UI.hFrom = d.v; draw(); },
  'te-edit': d => { const x = S.time_entries.find(y => y.id === d.id), hm = ts => ts ? new Date(ts).toTimeString().slice(0, 5) : ''; modal('Fix clock times', `<form class="form" data-form="te" data-id="${x.id}">${field('Date', inp('date', iso(new Date(x.clock_in)), 'date', 'required'))}${field('In', inp('in', hm(x.clock_in), 'time', 'required'))}${field('Out', inp('out', hm(x.clock_out), 'time'))}${field('Note', inp('note', x.note), 'full')}<div class="full"><button class="btn pri">Save</button></div></form>`); },
  'pt-tab': d => { UI.ptTab = d.v; draw(); },
  'party-new': () => partyForm(),
  'party-edit': d => partyForm(S.parties.find(x => x.id === d.id)),
  'party-st': d => guard(async () => { await DB.update('parties', d.id, { status: d.v }); await refresh(['parties']); }, d.v === 'booked' ? 'Booked' : 'Done'),
  'party-del': d => { if (confirm('Delete this party?')) guard(async () => { await DB.del('parties', d.id); closeModal(); await refresh(['parties']); }); },
  'prod-new': () => prodForm(),
  'prod-edit': d => prodForm(S.products.find(x => x.id === d.id)),
  'prod-del': d => { if (confirm('Delete this product and its history? To stop selling it, untick "For sale" instead.')) guard(async () => { await DB.del('products', d.id); closeModal(); await refresh(['products', 'stock_moves']); }); },
  'shop-all': (d, el) => { UI.shopAll = el.checked; draw(); },
  stock: d => { const p = S.products.find(x => x.id === d.id), sale = d.k === 'sale'; modal((sale ? 'Sold: ' : 'Restock: ') + p.name + (p.size ? ' (' + p.size + ')' : ''), `<form class="form" data-form="stock" data-id="${p.id}" data-k="${d.k}">${field('How many', inp('qty', 1, 'number', `min="1" ${sale ? `max="${p.stock}"` : ''} required`))}${sale ? field('Family (optional)', `<select name="family"><option value="">Not saying</option>${S.families.filter(f => f.status !== 'past').sort((a, b) => fname(a).localeCompare(fname(b))).map(f => opt(f.id, fname(f))).join('')}</select>`) : ''}${field('Note', inp('note', '', 'text', sale ? 'placeholder="e.g. paid by card"' : 'placeholder="e.g. new order arrived"'), 'full')}<div class="full"><button class="btn pri">${sale ? 'Sold' : 'Add to stock'}</button></div></form>`); },
  'ws-guest': d => { const gs = evSess(S.events.find(x => x.id === d.id)); modal('Add a child who isn\'t a member', `<form class="form" data-form="ws-guest" data-id="${d.id}">${field('Parent first name', inp('parent_first', '', 'text', 'required'))}${field('Parent last name', inp('parent_last', '', 'text', 'required'))}${field('Mobile', inp('mobile', '', 'tel', 'required'))}${field('Email', inp('email', '', 'email'))}${field('Child first name', inp('first', '', 'text', 'required'))}${field('School year', yearSelect('', 'school_year'))}${field('Medical or allergies', inp('medical'), 'full')}
    ${field('Days / sessions', `<div>${gs.map(g => `<label class="check"><input type="checkbox" name="gid" value="${g.id}" ${g.id === d.g ? 'checked' : ''}> ${esc(g.date && g.name !== fmtD(g.date) ? fmtD(g.date) + ': ' + g.name : g.name)}${Number(g.fee) && seePrices() ? ' · ' + money(g.fee) : ''}</label>`).join('') || '<p class="muted small">Add a day first.</p>'}</div>`, 'full')}<p class="muted small full">They are saved as a lead family, so you can invite them to a class pass after the holidays.</p><div class="full"><button class="btn pri">Add</button></div></form>`); },
  'tv-exit': () => {
    const pin = String(S.studio.kiosk_pin || '').trim();
    if (pin) { const v = prompt('Staff PIN to leave the foyer TV'); if (v === null) return; if (v.trim() !== pin) { toast('Wrong PIN'); return; } }
    else if (!confirm('Leave the foyer TV?')) return;
    sessionStorage.removeItem('tv-lock'); tvStop(); swapTo('#/today');
  }
});
FORMS['ws-guest'] = async (f, v) => {
  const gids = [].concat(v.gid || []); if (!gids.length) throw new Error('Pick at least one day.');
  let fm = famBy9(m9(v.mobile));
  if (!fm) fm = await DB.insert('families', { parent_first: v.parent_first.trim(), parent_last: v.parent_last.trim(), mobile: v.mobile, email: blank(v.email), source: 'Event', status: 'lead' });
  const ev = S.events.find(x => x.id === f.dataset.id);
  const s = kids(fm.id).find(k => k.first.toLowerCase() === v.first.trim().toLowerCase()) || await DB.insert('students', { family_id: fm.id, first: v.first.trim(), last: v.parent_last.trim(), school_year: blank(v.school_year), medical: blank(v.medical), status: 'past' });
  for (const g of gids) if (!S.event_entries.some(e => e.group_id === g && e.student_id === s.id)) await DB.insert('event_entries', { event_id: ev.id, group_id: g, student_id: s.id, costume_status: 'none' });
  await DB.insert('notes', { family_id: fm.id, body: `Booked into ${ev.name}.`, by: S.me.id });
  closeModal(); await refresh(); toast(`${v.first.trim()} is booked in`);
};

// ---------- Phone alerts (web push) and the owner's daily email ----------
const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function b64key(s) { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function pushSub() { if (!pushOk()) return null; const r = await navigator.serviceWorker.getRegistration(); return r ? r.pushManager.getSubscription() : null; }
function devName() { const u = navigator.userAgent; return (/iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows computer' : 'This device') + (/Edg\//.test(u) ? ' (Edge)' : /Chrome\//.test(u) ? ' (Chrome)' : /Firefox\//.test(u) ? ' (Firefox)' : /Safari\//.test(u) ? ' (Safari)' : ''); }
async function pushModal() {
  let body;
  if (DB.demo) body = '<p>Phone alerts work on the live hub only. Sign in at the hub on your phone to turn them on.</p>';
  else if (!pushOk()) body = isIOS && !PWA.standalone ? '<p>On an iPhone, alerts only work once the hub is on your Home Screen.</p><ol class="small"><li>Tap the Share button in Safari.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Open the hub from the new icon and come back here.</li></ol>' : '<p>This browser cannot show alerts. Try Chrome, Edge or Safari, or install the hub to your phone.</p>';
  else {
    const sub = await pushSub(), denied = Notification.permission === 'denied';
    body = `<p class="small muted">Get a buzz on this device when a parent replies, someone books a class pass on the website, a parent messages from the parent app, an incident is reported or a message fails to send.${may('roster.clockfor') ? ' You also get one when someone asks you to approve an extra shift.' : ''}${S.me.role === 'teacher' ? ' Teachers get incident alerts only.' : ''}</p>
      ${denied ? '<p class="err-t">Alerts are blocked for the hub on this device. Allow notifications for this site in your browser or phone settings, then try again.</p>' : ''}
      <div class="row" style="margin-top:12px">${sub ? `${chip('On for this device', 'ok')}<button class="btn" data-act="push-test">Send a test</button><button class="btn" data-act="push-off">Turn off here</button>` : `<button class="btn pri" data-act="push-on" ${denied ? 'disabled' : ''}>Turn on alerts on this device</button>`}</div><p class="small muted" id="pushMsg" style="margin-top:10px"></p>`;
  }
  modal('Phone alerts', body);
}
Object.assign(ACT, {
  'push-open': () => guard(pushModal),
  'push-on': (d, b) => guard(async () => {
    const m = $('#pushMsg'); b.disabled = true; m.textContent = 'Turning on…';
    try {
      if (await Notification.requestPermission() !== 'granted') { m.textContent = 'Alerts were not allowed. Tap Allow when your device asks.'; b.disabled = false; return; }
      const r = await DB.fn('push', {}); if (!r.ok || !r.public) throw new Error(r.error || 'The alert key is not ready yet. Try again in a minute.');
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64key(r.public) });
      const j = sub.toJSON();
      await DB.rpc('push_save', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_device: devName() });
      toast('Alerts are on for this device'); await pushModal();
    } catch (e) { m.textContent = 'Could not turn on: ' + e.message; b.disabled = false; }
  }),
  'push-test': (d, b) => guard(async () => { const m = $('#pushMsg'); b.disabled = true; m.textContent = 'Sending…'; const r = await DB.fn('push', { act: 'test' }); m.textContent = r.sent ? 'Sent. It should arrive in a few seconds.' : 'Nothing was sent: ' + (r.error || 'no devices found. Turn alerts off and on again.'); b.disabled = false; }),
  'push-off': () => guard(async () => { const sub = await pushSub(); if (sub) { await DB.del('push_subs', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } toast('Alerts are off for this device'); await pushModal(); }),
  'daily-test': (d, b) => guard(async () => { const m = $('#dailyMsg'); b.disabled = true; m.textContent = 'Sending…'; const r = await DB.fn('ghl', { act: 'daily-test' }); m.textContent = r.ok ? `Sent to ${r.sent} ${r.sent === 1 ? 'person' : 'people'}. Check the inbox.` : r.error; b.disabled = false; }),
  'daily-preview': () => guard(async () => { const r = await DB.fn('ghl', { act: 'daily-preview' }); if (!r.ok) return toast(r.error); modal(r.subject, `<iframe title="Daily email preview" sandbox="" style="width:100%;height:65vh;border:0;border-radius:10px" srcdoc="${esc(r.html)}"></iframe>`); }),
});

// ---------- EFC members into the hub (they're needed before a hold, cancellation or anything else) ----------
const efcKey = m => m.mobile9 || (m.email || '').toLowerCase().trim() || m.id;
const famForEfc = m => (m.mobile9 && famBy9(m.mobile9)) || (m.email && S.families.find(f => (f.email || '').toLowerCase().trim() === m.email.toLowerCase().trim())) || null;
const efcMissing = () => (S.efc_members || []).filter(m => !famForEfc(m) || !kids(famForEfc(m).id).some(s => s.first.toLowerCase() === (m.student || '').trim().split(/\s+/)[0].toLowerCase()));
const splitName = n => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return [w[0] || '', w.slice(1).join(' ')]; };
/** Adds EFC members as hub families and students (grouped by the parent's mobile, else email). Never changes anything in EFC. */
async function efcImport(list) {
  const groups = new Map(); list.forEach(m => { const k = efcKey(m); groups.set(k, (groups.get(k) || []).concat(m)); });
  const newFams = [], newKids = [], famOf = new Map();
  for (const [k, ms] of groups) {
    let f = famForEfc(ms[0]);
    if (!f) {
      const [pf, pl] = splitName(ms[0].parent), [, sl] = splitName(ms[0].student);
      f = { id: crypto.randomUUID(), parent_first: pf || 'Parent', parent_last: pl || sl || '-', mobile: ms[0].mobile || null, email: ms[0].email || null, status: 'active', source: 'EFC', notes: 'Added from EFC' + (ms[0].reference ? ' (' + ms[0].reference + ')' : '') };
      newFams.push(f);
    }
    famOf.set(k, f.id);
    const have = new Set(kids(f.id).map(s => s.first.toLowerCase()));
    for (const m of ms) {
      const [sf, sl] = splitName(m.student); if (!sf || have.has(sf.toLowerCase())) continue; have.add(sf.toLowerCase());
      newKids.push({ family_id: f.id, first: sf, last: sl || f.parent_last, status: 'active', efc_id: m.id });
    }
  }
  for (let i = 0; i < newFams.length; i += 200) await DB.insert('families', newFams.slice(i, i + 200));
  for (let i = 0; i < newKids.length; i += 200) await DB.insert('students', newKids.slice(i, i + 200));
  await refresh(['families', 'students']);
  return { fams: newFams.length, kids: newKids.length, famOf };
}
const efcNotice = () => { const n = efcMissing().length; return n && may(NEED['efc-import-all']) ? `<div class="card" style="border-color:var(--brand);margin-bottom:14px"><div class="row between"><div><b>${n} EFC ${n === 1 ? 'member isn\'t' : 'members aren\'t'} in the hub yet.</b><div class="small muted">Add them so you can find them for holds, cancellations, rolls and messages. Nothing changes in EFC.</div></div><button class="btn pri" data-act="efc-import-all">Add them to the hub</button></div></div>` : ''; };
const efcPickList = q => {
  const d = q.replace(/\D/g, ''), seen = new Set(), out = [];
  for (const m of efcMissing()) {
    const k = efcKey(m); if (seen.has(k)) continue;
    const hit = [m.student, m.parent, m.email].join(' ').toLowerCase().includes(q) || (d.length >= 3 && (m.mobile || '').replace(/\D/g, '').includes(d));
    if (!hit) continue; seen.add(k);
    const kidsN = (S.efc_members || []).filter(x => efcKey(x) === k).map(x => splitName(x.student)[0]);
    out.push(`<button class="item btn" style="justify-content:flex-start" data-act="pick-efc" data-k="${esc(k)}"><b>${esc(m.parent || 'Parent')}</b>&nbsp;<span class="muted small">${esc(uniq(kidsN).join(', '))}</span>&nbsp;${chip('Add from EFC', 'brand')}</button>`);
    if (out.length >= 8) break;
  }
  return out.join('');
};
Object.assign(ACT, {
  'efc-import-all': (d, b) => guard(async () => {
    const list = efcMissing(); if (!list.length) return toast('Everyone from EFC is already in the hub');
    if (!confirm(`Add ${list.length} EFC ${list.length === 1 ? 'member' : 'members'} to the hub as families and students? Nothing changes in EFC.`)) return;
    if (b) b.disabled = true; const r = await efcImport(list); toast(`Added ${r.fams} families and ${r.kids} students from EFC`);
  }),
  'pick-efc': d => guard(async () => {
    const list = efcMissing().filter(m => efcKey(m) === d.k); if (!list.length) return;
    const r = await efcImport(list), f = r.famOf.get(d.k); toast('Added from EFC'); closeModal();
    if (f && UI.pickThen && ACT[UI.pickThen]) ACT[UI.pickThen]({ f });
  }),
});

// ---------- Attendance sync with EFC ----------
// a family's own EFC payment link, made when they sign the joining form (the paylink function, 0073)
const payMode = () => { const m = (((S.settings || []).find(x => x.key === 'efc_join') || {}).value || {}).mode; return ['test', 'on'].includes(m) ? m : 'off'; }, payAuto = () => payMode() === 'on';
function payLinkCard() {
  const m = payMode(), pk = UI.efcPk || [], own = isOwner(), ps = S.plans.filter(p => p.active), left = ps.filter(p => !p.efc_package).length, pick = pk.length && may('settings.plans'), ids = new Set(ps.map(p => p.efc_package || '')), one = ids.size === 1 ? [...ids][0] : '', fee = Number(S.studio.joining_fee) || 0;
  return `<div class="card" style="margin-top:14px"><div class="row between"><div><h2 style="margin:0">Payment links ${m === 'on' ? chip('On', 'ok') : m === 'test' ? chip('Test only', 'warn') : chip('Off')}</h2>
    <p class="muted small" style="margin:4px 0 0">When a family signs the joining form, the hub adds them to EFC and gives them their own payment link. Once they've paid, each child is enrolled in EFC on the programs of their classes. The first payment is the joining fee plus the first week. If they start more than 2 weeks away, they pay the joining fee when they sign up and weekly payments begin on their start date. Families already in EFC stay with the office.</p></div>
    ${own ? `<div class="seg" role="group" aria-label="Payment links">${[['off', 'Off'], ['test', 'Test only'], ['on', 'On']].map(([k, l]) => `<button data-act="efc-pay-mode" data-v="${k}" aria-pressed="${m === k}" class="${m === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}</div>
    <p class="muted small">Test only: just for children with "test" in their name.</p>
    <div class="row between" style="margin-top:10px"><b>EFC package</b><button class="btn sm" data-act="efc-packages">Get packages from EFC</button></div>${left ? `<p class="small">${left} membership${left === 1 ? ' has' : 's have'} no package yet, so the office sets up those payments.</p>` : one ? '<p class="small">Every membership uses the same package.</p>' : ''}
    <p class="muted small">One package can cover every membership: each family's link has the amounts below, with any fees you adjusted, not the package's own price.</p>
    ${pick ? field('Use one package for every membership', `<select data-input="efc-pk-all">${opt('', one ? 'None' : 'Choose a package', one)}${pk.map(x => opt(x.id, x.name, one)).join('')}</select>`) : ''}
    <details ${UI.efcPkOpen ? 'open' : ''} style="margin-top:12px"><summary>Each membership and its amounts</summary><div class="list">${ps.map(p => `<div class="item"><div class="grow"><div class="t">${esc(p.name)}</div>${seePrices() && p.weekly_price != null ? `<div class="s">${money(p.weekly_price)} a week, first payment ${money(Number(p.weekly_price) + fee)}</div>` : ''}</div>${pick ? `<select class="pk1" data-input="efc-pk" data-id="${p.id}" aria-label="EFC package for ${esc(p.name)}">${opt('', 'None', p.efc_package || '')}${pk.map(x => opt(x.id, x.name, p.efc_package)).join('')}</select>` : p.efc_package ? chip('Chosen', 'ok') : chip('None')}</div>`).join('')}</div></details><p id="efcPayMsg" class="small" role="status"></p></div>`;
}
function efcSyncCard() {
  const e = S.efc || {}, r = e.last_sync_result || {}, t = r.to_efc && typeof r.to_efc === 'object' ? r.to_efc : null;
  return `<div class="card" style="margin-top:14px"><div class="row between"><div><h2 style="margin:0">Attendance sync</h2>
    <p class="muted small" style="margin:4px 0 0">Every 10 minutes: children checked in on EFC are marked here in the right class (tagged "Checked in on EFC").${e.last_sync ? ` Last sync ${fmtTS(e.last_sync)}: ${Number(r.from_efc) || 0} new from EFC${t ? `, ${t.checked_in} checked in on EFC${t.failed ? `, ${t.failed} not` : ''}` : ''}.` : ''}</p></div>
    ${DB.demo ? '' : '<button class="btn" data-act="efc-sync">Sync now</button>'}</div>
    <div class="item" style="margin-top:10px"><div class="grow"><div class="t">Check hub attendance in on EFC ${e.push_on ? chip('On', 'ok') : chip('Off')}</div>
    <div class="s">When staff or the kiosk mark a child here, the hub checks them in on EFC too (it books the class in EFC first if they weren't booked). ${e.can_write === false ? '<b>The EFC key can\'t write yet:</b> give it write access in EFC, then Check again.' : e.can_write ? 'The EFC key can write.' : ''}</div></div>
    <div class="row">${DB.demo ? '' : '<button class="btn sm" data-act="efc-writecheck">Check again</button>'}${e.can_write === false ? '' : `<button class="btn sm ${e.push_on ? '' : 'pri'}" data-act="efc-push" data-v="${e.push_on ? '' : '1'}">${e.push_on ? 'Turn off' : 'Turn on'}</button>`}</div></div>
    <p id="efcSyncMsg" class="small"></p></div>`;
}
Object.assign(ACT, {
  'efc-sync': (d, b) => guard(async () => { const m = $('#efcSyncMsg'); b.disabled = true; m.textContent = 'Syncing with EFC…'; const r = await DB.fn('efc', { act: 'sync' }); b.disabled = false;
    if (!r.ok) { m.textContent = r.error; return; } await refresh(['attendance', 'settings']); toast(`${r.from_efc} new from EFC` + (r.to_efc && r.to_efc.checked_in ? `, ${r.to_efc.checked_in} checked in on EFC` : '')); }),
  'efc-packages': (d, b) => guard(async () => { const m = $('#efcPayMsg'); b.disabled = true; m.textContent = 'Asking EFC…'; const r = await DB.fn('paylink', { act: 'packages' }); b.disabled = false; if (!r.ok) { m.textContent = r.error; return; } UI.efcPk = r.packages; if (!r.packages.length) { m.textContent = 'EFC sent back no packages. Make one in EFC, then press the button again.'; return; } UI.keepScroll = true; draw(); }),
  'efc-pay-mode': d => guard(async () => { if (d.v === 'on' && !confirm('Every new family who signs will be added to EFC and given a payment link, then enrolled in their classes there once they pay. Turn it on?')) return; await DB.upsert('settings', { key: 'efc_join', value: { mode: d.v } }, 'key'); audit('efc_pay_links', { mode: d.v }); await refresh(['settings']); toast('Saved'); }),
  'efc-writecheck': (d, b) => guard(async () => { b.disabled = true; const r = await DB.fn('efc', { act: 'writecheck' }); await refresh(['settings']); toast(r.write ? 'The EFC key can write check-ins' : 'The EFC key is read only'); }),
  'efc-push': d => guard(async () => {
    if (d.v && !confirm('From now on, children marked here in the hub (roll or kiosk) will also be checked in on EFC, and booked into the class there if needed. Turn it on?')) return;
    if (DB.demo) return toast('This works on the live hub only');
    await DB.upsert('settings', { key: 'efc', value: Object.assign({}, S.efc, { push_on: !!d.v }) }, 'key'); await refresh(['settings']); toast(d.v ? 'Hub check-ins now go to EFC' : 'Hub check-ins no longer go to EFC');
  }),
});

// ---------- Holds and cancellations, the AMA OS way ----------
// Holds: find the family, why, dates, notes, check the terms, preview, save. Inside the terms the family gets the agreement to sign
// straight away; outside it waits for the owner. Then: medical certificate, put on hold in EFC, restart billing in EFC.
// Cancellations: try the offer first (a save is just logged), then notice and final payment, preview, save. Then Done in EFC.
// EFC is changed by hand, like AMA OS: the hub never puts a hold or a cancellation on in EFC itself.
const holdMax = () => Number(S.studio.hold_max_weeks) || 6;
const noticeDays = () => Number(S.studio.notice_days) || 30;
const staffNm = id => ((S._staff[id] || {}).name || '').split(' ')[0] || 'staff';
const meFirst = () => (S.me && S.me.name || '').split(' ')[0];
const dShort = () => new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
const wksOf = (a, b) => a && b ? Math.round((parse(b) - parse(a)) / 864e5 / 7 * 10) / 10 : 0;
const daysTo = d => d ? Math.round((parse(d) - parse(today())) / 864e5) : null;
const HOLD_LIVE = ['sent', 'signed', 'active', 'ended'];
const HOLD_OPEN = ['waiting'].concat(HOLD_LIVE);
const HR = { medical: 'Sick or injured', travel: 'Going away', other: 'Something else' };
const HR_SIGN = { medical: 'Injury or illness', travel: 'Going away', other: 'Other' };
const isAre = ss => ss.length > 1 ? 'are' : 'is';
const holdTerms = h => (S.studio.hold_terms || `Medical hold. If a student cannot attend because of an injury or illness, payments can be paused for up to ${holdMax()} weeks with a medical certificate. Billing restarts on the return date and the membership is not extended. There is no fee for a hold.`) +
  (h.meets_terms ? '' : `\n\nThis hold is outside the standard membership terms and has been approved by ${S.studio.name} as a one-off exception. It does not change your membership terms.`);
const cxTerms = () => S.studio.cancel_terms || `Cancelling. Payments come out in advance for your classes. To cancel, email ${S.studio.email || 'us'} giving ${noticeDays()} days' written notice. Payments continue until the notice ends, and the student is welcome in class until then.`;
const CX_REASONS = [
  { k: 'moving', t: 'Moved or too far', d: 'Distance, moving house, new school run', offer: 'Change days/times', say: 'I\'m sorry to hear that. Before you decide, would a different day help, like a weekend class when the trip is easier? Tell me what would work and I\'ll find a class that fits.' },
  { k: 'time', t: 'Class times don\'t work', d: 'Clashes with sport, school, work', offer: 'Change days/times', say: 'You can change class days and times whenever you need to. That\'s part of your membership. Tell me what days and times would work and I\'ll find a class that fits.' },
  { k: 'cost', t: 'Cost', d: 'Money is tight', offer: 'Fewer classes', say: 'Rather than stopping altogether, we can drop to fewer classes a week so it costs less, and keep their progress going. Would you like me to work out what that would come to?' },
  { k: 'injury', t: 'Injury or illness', d: 'Can\'t dance for a while', offer: 'Medical hold', freeze: true, say: 'If it\'s an injury or illness, we can pause payments for up to {max} weeks with a medical certificate, so there\'s no need to cancel. Let\'s do that instead.' },
  { k: 'holiday', t: 'Going away', d: 'Holidays or travel', offer: 'Make-up classes', say: 'There\'s no need to cancel for a trip. Missed classes can be made up in any class for their age group when they\'re back, up to the end of the year. We\'ll keep their spot.' },
  { k: 'interest', t: 'Lost interest', d: 'Not enjoying it, wants to stop', offer: 'Teacher chat or new style', say: 'Before you decide, can I book a quick chat with their teacher before class? Kids often hit a flat patch, and trying a new style like acro, circus or hip hop can bring the spark back.' },
  { k: 'unhappy', t: 'Unhappy with something', d: 'A complaint about the studio', offer: '', complaint: true, say: 'I\'m sorry to hear that, and thank you for telling me. I\'m going to pass this straight to the owner so it\'s looked at properly.' },
  { k: 'other', t: 'Something else', d: 'Anything not listed', offer: '', say: 'Let them talk, write it down in their words, and see if any of the options below would help.' }];
const CX_OFFERS = ['Change days/times', 'Fewer classes', 'Teacher chat or new style', 'Medical hold'];
const cxR = k => CX_REASONS.find(r => r.k === k || r.t === k);
const CX_CHECKIN = { moving: 'If a different class day would make the trip easier, we\'d be happy to find one that fits.', time: 'If a different class day or time would make it easier, we\'d be happy to find one that fits.', cost: 'If a lighter schedule would help, we can drop to fewer classes a week so it costs less and {k} keeps their progress.', injury: 'If it\'s about recovering, we can pause with a medical hold instead, so there\'s no need to cancel.', interest: 'If you like, we can book a quick chat with their teacher before class, or a free try of a different style.', holiday: 'If it\'s time away, we can make up the classes when {k} is back instead.' };
const CX_LEAD = { moving: 'If one of our class times suits you now, {k} would be very welcome back.', time: 'Our timetable changes through the year, so there may now be a class time that fits.', cost: 'We have memberships from one class a week, so it can fit the budget.', injury: 'We hope {k} is fully recovered.', interest: 'Kids often come back keen after a break, and we would love to see {k} dancing again.', holiday: 'We hope you had a great time away.' };

function holdVars(h) {
  const f = fam(h.family_id), ss = (h.student_ids || []).map(id => S._students[id]).filter(Boolean), k = listNames(ss.map(s => s.first));
  return vars(f, ss, { ref: h.ref, start: fmtLong(h.start_date), back: fmtLong(h.end_date), end: fmtLong(h.end_date), start_short: fmtD(h.start_date), back_short: fmtD(h.end_date),
    weeks: String(wksOf(h.start_date, h.end_date)), exception: h.exception || '', words: (h.words || '').slice(0, 90), is_are: isAre(ss), staff: staffNm(h.taken_by),
    care_line: h.reason === 'medical' ? `We are sorry to hear that ${k} can't dance for a while, and we wish them a smooth recovery. Their place in class will be kept for them.` : `We look forward to welcoming ${k} back on ${fmtLong(h.end_date)}.`,
    cert_line: h.cert === 'tofollow' ? '\nPlease send us the medical certificate before the hold starts. You can upload a photo of it on the signing page.\n' : '',
    start_line: h.reason === 'medical' ? `We're thinking of ${k} and hope the recovery goes smoothly. Their spot is saved and we'll check in before they're back.` : `${k}'s hold starts today. Their spot is saved and we look forward to having them back on ${fmtD(h.end_date)}.` });
}
function holdLines(h) {
  const f = fam(h.family_id), ss = (h.student_ids || []).map(id => S._students[id]).filter(Boolean), ext = h.extends && S.holds.find(x => x.id === h.extends);
  return [['Account holder', fname(f)], ['Students', listNames(ss.map(sname))], ['Reason', (HR_SIGN[h.reason] || h.reason) + (h.reason_note ? ' - ' + h.reason_note : '')]]
    .concat(h.words ? [['What you told us', h.words]] : []).concat([['Spoke with', staffNm(h.taken_by)]]).concat(ext ? [['Extension of hold', ext.ref]] : [])
    .concat([['Hold starts', fmtLong(h.start_date)], ['Hold ends and billing restarts', fmtLong(h.end_date)], ['Length', wksOf(h.start_date, h.end_date) + ' weeks']])
    .concat(h.reason === 'medical' ? [['Medical certificate', h.cert === 'tofollow' ? (ext ? 'Updated certificate to be provided' : 'To be provided before the hold starts') : 'Received']] : []);
}
async function holdSend(h, again) {
  const f = fam(h.family_id);
  let sr = S.sign_requests.find(x => x.record_id === h.id && x.status === 'open');
  const title = h.extends ? 'Membership hold extension agreement' : 'Membership hold agreement';
  if (sr) await DB.update('sign_requests', sr.id, { lines: holdLines(h), terms: holdTerms(h), title });
  else sr = await DB.insert('sign_requests', { kind: 'hold', record_id: h.id, family_id: f.id, title, lines: holdLines(h), terms: holdTerms(h) });
  const v = Object.assign(holdVars(h), { link: signUrl(sr.token) });
  await queue('hold_sign', f, v, 'hold_sign:' + h.id + (again ? ':' + Date.now() : ''));
  return sr;
}
function cxVars(c) {
  const f = fam(c.family_id), ss = (c.student_ids || []).map(id => S._students[id]).filter(Boolean), k = listNames(ss.map(s => s.first)), n = noticeDays(), R = cxR(c.reason) || {};
  return vars(f, ss, { ref: c.ref, notice_start: fmtLong(c.notice_start), last_payment: fmtLong(c.last_payment), last_class: fmtLong(c.last_class), reason: c.reason, words: (c.words || '').slice(0, 120),
    offered: c.offered || 'nothing', wanted: fmtD(c.wanted_last), months: String(c.months == null ? '?' : c.months), mobile: f.mobile || '', is_are: isAre(ss), staff: staffNm(c.taken_by),
    offer: (CX_CHECKIN[R.k] || '').replace('{k}', k), lead: (CX_LEAD[R.k] || 'We would love to see {k} back in class.').replace('{k}', k),
    notice_line: c.notice_start ? `Your ${n} days' notice started on ${fmtLong(c.notice_start)}, so payments continue until ${fmtLong(c.last_payment)}. ${k} ${isAre(ss)} welcome in class until ${fmtLong(c.last_class)}.` : `Your ${n} days' notice starts on the day you sign, and payments continue until ${n} days after that.` });
}
function cxLines(c) {
  const f = fam(c.family_id), ss = (c.student_ids || []).map(id => S._students[id]).filter(Boolean), n = noticeDays();
  return [['Account holder', fname(f)], ['Students', listNames(ss.map(sname))], ['Reason', c.reason]].concat(c.words ? [['What you told us', c.words]] : [])
    .concat(c.offered && !/^Nothing/.test(c.offered) ? [['Options discussed', c.offered + ' (declined)']] : []).concat([['Spoke with', staffNm(c.taken_by)],
      ['Notice starts', c.notice_start ? fmtLong(c.notice_start) : 'The day you sign'], ['Payments continue until', c.last_payment ? fmtLong(c.last_payment) : `${n} days after the day you sign`],
      ['Last class', c.last_class ? fmtLong(c.last_class) : c.wanted_last ? `${fmtLong(c.wanted_last)}, or the end of the notice if that is later` : 'The last day of the notice']]);
}
async function cxSend(c, again) {
  const f = fam(c.family_id);
  let sr = S.sign_requests.find(x => x.record_id === c.id && x.status === 'open');
  if (sr) await DB.update('sign_requests', sr.id, { lines: cxLines(c), terms: cxTerms() });
  else sr = await DB.insert('sign_requests', { kind: 'cancel', record_id: c.id, family_id: f.id, title: 'Membership cancellation', lines: cxLines(c), terms: cxTerms() });
  await queue('cancel_sign', f, Object.assign(cxVars(c), { link: signUrl(sr.token) }), 'cancel_sign:' + c.id + (again ? ':' + Date.now() : ''));
  return sr;
}
// what really happened to the signing email: it only goes by itself when the message and sending are both switched on
function signMail(key, r) {
  const a = S._auto[key], sr = S.sign_requests.find(x => x.record_id === r.id && x.status === 'open');
  if (a && a.mode === 'send') return ghlSends() ? 'The signing link is being emailed to the family.' : 'The email with the signing link is in Automatic messages, Ready to send.';
  return `Nothing has been emailed to the family, because the signing email isn't switched on. Send them the link yourself.${sr ? ` <button type="button" class="tg" data-act="copy-link" data-token="${sr.token}">Copy signing link</button>` : ''}`;
}
const resent = key => { const a = S._auto[key]; return !a || a.mode !== 'send' ? 'Not emailed: the signing email isn\'t switched on. Copy the signing link and send it yourself.' : ghlSends() ? 'Signing link sent again' : 'The email is in Automatic messages, Ready to send'; };
const srOf = r => S.sign_requests.filter(x => x.record_id === r.id && x.status !== 'void').sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0];
const signedOf = r => { const s = srOf(r); return s && s.status === 'signed' ? s : null; };
async function studentsBack(ids) {
  for (const id of ids) { const s = S._students[id]; if (!s || !['cancelling', 'hold'].includes(s.status)) continue; const back = holdOn(id, today()) ? 'hold' : 'active'; await DB.update('students', id, { status: back }); const m = membership(id); if (m && m.status !== back) await DB.update('memberships', m.id, { status: back }); }
}

// ---------- the form state: UI.hf = { kind: 'hold'|'cx', f, sids, v, prev, msg, done } ----------
function hfOpen(kind, fid) {
  UI.memTab = kind === 'hold' ? 'holds' : 'cancels'; UI.cxTab = 'todo';
  UI.hf = { kind, f: null, sids: [], v: { cert: 'received' } };
  if (fid) hfUse(fid);
  closeModal();
  if (route().name !== 'memberships') goTo('#/memberships'); else draw();
  setTimeout(() => { const b = $('#hfBox'); if (b) b.scrollIntoView({ block: 'start', behavior: 'smooth' }); const q = $('#hf_q'); if (q) q.focus(); }, 60);
}
function hfUse(fid) {
  const H = UI.hf, f = fam(fid), ks = hfKids(fid), t = today();
  H.f = fid; H.sids = ks.length === 1 ? [ks[0].id] : ks.map(s => s.id);
  Object.assign(H.v, { pfirst: f.parent_first || '', plast: f.parent_last || '', mobile: f.mobile || '', email: f.email || '', q: '' });
  const prior = S.holds.filter(h => h.family_id === fid && h.start_date && ['sent', 'signed', 'active', 'ended', 'done'].includes(h.status));
  if (H.kind === 'hold') H.v.prior = prior.length ? prior.map(h => `${h.ref}: ${fmtD(h.start_date)} to ${fmtD(h.end_date)} (${wksOf(h.start_date, h.end_date)} weeks)`).join('; ') : 'None';
  H.recent = prior.filter(h => h.end_date >= addDays(t, -365));
}
const hfKids = fid => { const all = kids(fid), on = all.filter(s => ['active', 'hold', 'cancelling'].includes(s.status)); return on.length ? on : all.filter(s => s.status !== 'past'); };
function hfResults(q) {
  q = String(q || '').toLowerCase().trim(); if (q.length < 2) return '';
  const dg = q.replace(/\D/g, '');
  const hub = S.families.filter(f => [fname(f), f.email, ...kids(f.id).map(sname)].join(' ').toLowerCase().includes(q) || (dg.length >= 3 && [f.mobile, f.mobile2].join(' ').replace(/\D/g, '').includes(dg))).slice(0, 8)
    .map(f => `<button type="button" class="hf-r" data-act="hf-fam" data-f="${f.id}"><b>${esc(fname(f))}</b> <span class="tsum">${esc(f.mobile || 'no mobile')}${f.status && f.status !== 'active' ? ' · ' + esc(f.status) : ''}</span><br>${esc(kids(f.id).map(sname).join(', ') || 'No students')}</button>`).join('');
  const seen = new Set(), efc = [];
  for (const m of efcMissing()) {
    const k = efcKey(m); if (seen.has(k)) continue;
    if (![m.student, m.parent, m.email].join(' ').toLowerCase().includes(q) && !(dg.length >= 3 && (m.mobile || '').replace(/\D/g, '').includes(dg))) continue;
    seen.add(k); efc.push(`<button type="button" class="hf-r" data-act="hf-efc" data-k="${esc(k)}"><b>${esc(m.parent || 'Parent')}</b> <span class="tsum">${esc(m.mobile || 'no mobile')} · from EFC, not in the hub yet</span><br>${esc(uniq((S.efc_members || []).filter(x => efcKey(x) === k).map(x => x.student)).join(', '))}</button>`);
    if (efc.length >= 5) break;
  }
  return (hub + efc.join('')) || '<p class="tsum" style="margin:8px 0 0">No one in the hub or EFC matches. Check the spelling, or add them with Families, Add family.</p>';
}
const hfTag = k => `<span class="hf-tag ${k}">${k === 'family' ? 'The family sees this' : 'Staff only'}</span>`;
function hfBits(H) {
  const v = H.v, L = (t, id) => `<label class="hf-l" for="hf_${id}">${t}</label>`;
  const F = (id, label, type, extra) => '<div>' + L(label, id) + (type === 'area' ? `<textarea id="hf_${id}" data-hf="${id}" rows="3">${esc(v[id] || '')}</textarea>` : `<input id="hf_${id}" data-hf="${id}" type="${type || 'text'}" value="${esc(v[id] || '')}" ${extra || ''}>`) + '</div>';
  const P = (k, opts) => `<div class="hf-pick">${opts.map(([val, t, sub]) => `<button type="button" data-act="hf-set" data-k="${k}" data-v="${esc(val)}" aria-pressed="${v[k] === val}">${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`).join('')}</div>`;
  const T = (k, val, t) => `<button type="button" class="tg" data-act="hf-set" data-k="${k}" data-v="${esc(val)}" aria-pressed="${v[k] === val}">${esc(t)}</button>`;
  return { L, F, P, T };
}
function hfFamStep(H, who, sub) {
  const { F } = hfBits(H), f = H.f && fam(H.f);
  if (!f) return `<input id="hf_q" data-hf="q" type="search" autocomplete="off" placeholder="Student or parent name, mobile or email" value="${esc(H.v.q || '')}">
    <p class="tsum" style="margin:6px 0 0">${sub}</p><div id="hfRes">${hfResults(H.v.q)}</div>`;
  const ms = H.sids.map(membership).filter(Boolean), joined = ms.map(m => m.start_date).sort()[0], plan = ms.map(m => (S._plans[m.plan_id] || {}).name).filter(Boolean)[0];
  return `<div class="hf-fam"><div class="hf-fh"><b>${esc(fname(f))}</b><span class="tg static">${esc(plan || (f.source === 'EFC' ? 'From EFC' : 'Member'))}</span></div>
    <p class="tsum">${esc(f.mobile || 'no mobile')} · ${esc(f.email || 'no email')}${joined ? ' · joined ' + esc(fmtD(joined)) : ''}</p>
    <p class="hf-l" style="margin-top:8px">${who}</p><div class="chips">${hfKids(f.id).map(s => `<button type="button" class="tg" data-act="hf-kid" data-s="${s.id}" aria-pressed="${H.sids.includes(s.id)}">${esc(sname(s))}${s.status !== 'active' ? ` <small>${esc(s.status)}</small>` : ''}</button>`).join('') || '<span class="tsum">No students in the hub yet. Add them on the family page.</span>'}</div>
    ${H.kind === 'hold' && H.recent && H.recent.length ? `<p class="hf-warn">Earlier hold${H.recent.length > 1 ? 's' : ''} in the last year: ${H.recent.map(h => `${esc(h.ref)} ${esc(fmtD(h.start_date))} to ${esc(fmtD(h.end_date))} (${wksOf(h.start_date, h.end_date)} wks)`).join('; ')}</p>` : ''}
    <button type="button" class="tg" data-act="hf-clear" style="margin-top:8px">Not them: search again</button></div>
    <details><summary>Family details (from the hub, tap to change)</summary><div class="hf-2">${F('pfirst', H.kind === 'hold' ? 'Parent first name' : 'Account holder first name')}${F('plast', H.kind === 'hold' ? 'Parent last name' : 'Last name')}${F('mobile', 'Mobile', 'tel')}${F('email', 'Email', 'email')}</div></details>`;
}
function hfCalc(v) {
  const max = holdMax(), wks = wksOf(v.start, v.end), meets = v.why === 'medical' && wks > 0 && wks <= max;
  const why2 = v.why === 'travel' ? 'going away is not a hold under the terms' : v.why === 'other' ? 'only injury or illness is a hold under the terms' : v.why === 'medical' && wks > max ? `${wks} weeks is over the ${max}-week cap in the terms` : '';
  return { wks, meets, why2 };
}
function holdFormHtml(H) {
  const v = H.v, { L, F, P } = hfBits(H), c = hfCalc(v), t = today(), saved = !!v.saved;
  const nm = addDays(t, ((8 - parse(t).getDay()) % 7) || 7), sq = [[t, 'Today'], [nm, 'Next Mon']].concat(v.debit && v.debit >= t ? [[v.debit, 'Next payment']] : []);
  const terms = saved ? 'This is only recorded. Nothing is sent to the family.' : !v.why || !c.wks ? 'Choose the reason and dates to see whether this is inside the terms.' : c.meets ? `<b>Inside the terms</b> (${c.wks} weeks). The family is emailed the hold agreement to sign straight away.` : `<b>Outside the terms</b>: ${esc(c.why2)}. It goes to the owner to approve first; the family is emailed once it is approved.`;
  return `<div class="box hf">
    <div class="hf-step"><h3><span>1</span>Find the family</h3>${hfFamStep(H, 'Who is going on hold?', 'Fills in the parent, students and earlier holds. Families from EFC are added to the hub when you tap them.')}</div>
    <div class="hf-step"><h3><span>2</span>Why do they want to pause?</h3>${P('why', [['medical', 'Sick or injured', `Up to ${holdMax()} weeks is inside the terms`], ['travel', 'Going away', 'Needs approval'], ['other', 'Something else', 'Needs approval']])}
      ${v.why === 'medical' ? `<div class="hf-2">${F('cond', 'Injury or illness')}<div>${L('Medical certificate', 'cert')}<select id="hf_cert" data-hf="cert" data-re>${opt('received', 'Received', v.cert)}${opt('tofollow', 'To follow: the family uploads it on the signing page', v.cert)}</select></div></div>` : ''}
      ${v.why === 'other' ? F('other', 'What is the reason?') : ''}
      ${F('offered', 'What you offered instead (make-up classes, watching class, a later start...)')}
      <label class="hf-ck"><input type="checkbox" data-hf="saved" data-re ${saved ? 'checked' : ''}> They took the make-up classes instead, so no hold is needed (it is just recorded)</label></div>
    ${saved ? '' : `<div class="hf-step"><h3><span>3</span>Dates</h3><div class="hf-2"><div>${F('start', 'Hold starts', 'date', `min="${t}" data-re`)}<div class="chips hf-q">${sq.map(([d, l]) => `<button type="button" class="tg" data-act="hf-set" data-k="start" data-v="${d}" aria-pressed="${v.start === d}">${l}</button>`).join('')}</div></div>
      <div>${F('end', 'Back (billing restarts)', 'date', `min="${t}" data-re`)}<div class="chips hf-q">${[1, 2, 3, 4, 6, 8].map(n => `<button type="button" class="tg" data-act="hf-wk" data-n="${n}" aria-pressed="${!!(v.start && v.end === addDays(v.start, 7 * n))}">${n} wk${n > 1 ? 's' : ''}</button>`).join('')}</div></div></div>
      <p class="hf-len">${v.start && v.end ? (c.wks > 0 ? `<b>${c.wks} week${c.wks === 1 ? '' : 's'}</b>: paused from ${esc(fmtLong(v.start))}, back and billing restarts ${esc(fmtLong(v.end))}.` : '<span style="color:var(--err)">The hold must end after it starts.</span>') : ''}</p>
      <div class="hf-2">${F('debit', 'Their next payment date (check EFC)', 'date', 'data-re')}${F('prior', 'Holds they have had before (or "None")')}</div></div>`}
    <div class="hf-step"><h3><span>${saved ? 3 : 4}</span>Notes</h3><div class="hf-2"><div>${hfTag('family')}${F('words', 'What the family told you, in their words', 'area')}<p class="tsum">Shown on the form they sign, as “What you told us”.</p></div>
      <div>${hfTag('staff')}${F('notes', 'Notes for the owner (optional)', 'area')}<p class="tsum">The family never sees this.</p></div></div></div>
    ${H.prev ? hfPreview(H) : `<div class="hf-foot"><div class="hf-terms ${saved || !v.why || !c.wks ? '' : c.meets ? 'in' : 'out'}">${terms}</div><div class="row"><button type="button" class="btn pri" data-act="hf-preview">Preview</button><button type="button" class="tg" data-act="hf-close">Cancel</button></div>${H.msg ? `<p class="hf-msg err">${H.msg}</p>` : ''}</div>`}</div>`;
}
const cxEnds = v => v.ein === 'yes' ? addDays(v.edate || today(), noticeDays()) : v.ein ? addDays(today(), noticeDays()) : '';
const cxShort = v => { const e = cxEnds(v); return !!(e && v.wanted && v.wanted < e); };
function cxSummary(v) {
  const e = cxEnds(v), R = cxR(v.why);
  if (!R) return ['', 'Find the family and choose why they are stopping.'];
  if (!v.outcome) return ['', 'Try the offer, then choose what happened.'];
  if (v.outcome === 'stay') return ['in', '<b>Logged as a save.</b> Nothing goes to the family or EFC. If they changed days, classes or plan, update EFC as normal.'];
  if (!v.ein) return ['', 'Choose whether they have emailed their notice.'];
  if (v.ein === 'no') return ['', `<b>Waiting for signature.</b> They are emailed a link to sign; the ${noticeDays()} days start on the day they sign.${cxShort(v) && v.push === 'yes' ? ' Then the owner decides on the early stop.' : ''}`];
  if (cxShort(v) && v.push === 'yes') return ['out', `<b>Needs the owner.</b> Until they say yes, the ${noticeDays()} days stand (to ${esc(fmtLong(e))}).`];
  return ['', `<b>Notice running</b> to ${esc(fmtLong(e))}. They are emailed a link to check the details and sign.`];
}
function cxFormHtml(H) {
  const v = H.v, { L, F, P, T } = hfBits(H), R = cxR(v.why), t = today(), n = noticeDays(), e = cxEnds(v), [cls2, sum] = cxSummary(v);
  const offers = R ? (R.complaint ? [] : R.offer ? [R.offer] : CX_OFFERS) : [];
  const ms = H.sids.map(membership).filter(Boolean), joined = ms.map(m => m.start_date).sort()[0], months = joined ? Math.max(0, Math.floor((parse(t) - parse(joined)) / 864e5 / 30.44)) : null;
  return `<div class="box hf">
    <div class="hf-step"><h3><span>1</span>Find the family</h3>${hfFamStep(H, 'Who is stopping?', 'Fills in the account holder and students. Families from EFC are added to the hub when you tap them.')}
      ${H.f && joined ? `<p class="tsum" style="margin:8px 0 0">Joined <b>${esc(fmtLong(joined))}</b> (${months} month${months === 1 ? '' : 's'})${ms[0] && S._plans[ms[0].plan_id] ? ' · ' + esc(S._plans[ms[0].plan_id].name) : ''}.${months < 3 ? ' <b>Under 3 months</b>: the owner is told, to call them.' : ''}</p>` : ''}</div>
    <div class="hf-step"><h3><span>2</span>Why are they stopping?</h3><p class="tsum" style="margin:0 0 8px">Pick the closest, then try the offer before anything is logged as a cancellation.</p>
      ${P('why', CX_REASONS.map(r => [r.k, r.t, r.d]))}
      ${R ? `<div class="hf-say"><b>Say this</b>${esc(R.say.replace('{max}', holdMax()))}</div>
        ${R.freeze ? `<p class="hf-warn">Use the hold form for the pause: <button type="button" class="tg" data-act="hf-tohold">Open the hold form</button> Come back here only if they still want to cancel.</p>` : ''}
        ${R.complaint ? '<p class="hf-warn">This goes to the owner as a complaint as well as being logged.</p>' : ''}
        ${hfTag('family')}${F('words', 'In their words', 'area')}<p class="tsum">Shown on the form they sign, as “What you told us”.</p>
        ${offers.length ? L('What did you offer?', 'offer') + `<select id="hf_offer" data-hf="offer" data-re>${opt('', 'Choose', v.offer)}${offers.concat(['Nothing - they had already decided']).map(o => opt(o, o, v.offer)).join('')}</select>` : ''}
        ${L('What happened?', 'out')}<div class="chips">${T('outcome', 'stay', 'They’re staying')}${T('outcome', 'go', 'Still want to cancel')}</div>` : ''}</div>
    ${v.outcome === 'go' ? `<div class="hf-step"><h3><span>3</span>Notice and final payment</h3><p class="note" style="margin:0 0 8px">${esc(cxTerms())}</p>
      ${L(`Have they emailed ${esc(S.studio.email || 'the studio')}?`, 'ein')}${P('ein', [['yes', 'Yes'], ['no', 'Not yet', `We email them a link to sign. The ${n} days start when they sign.`], ['inperson', 'In person to the owner', 'Owner or admin only']])}
      ${v.ein === 'yes' ? F('edate', 'Date their email arrived', 'date', `max="${t}" data-re`) : ''}
      ${F('wanted', 'When do they want their last class? (optional)', 'date', `min="${t}" data-re`)}
      ${e ? `<p class="hf-len">${v.ein === 'no' ? 'If they sign today, ' : ''}${n} days’ notice ends <b>${esc(fmtLong(e))}</b>.${v.wanted && v.wanted > e ? ` They want to keep coming until <b>${esc(fmtLong(v.wanted))}</b>, which is fine: that will be their last class.` : ' They can keep coming to class until then.'}</p>
        ${F('lastpay', 'Last payment date (check their billing cycle in EFC)', 'date', 'data-re')}
        ${cxShort(v) ? `<p class="hf-warn">They want to stop on <b>${esc(fmtLong(v.wanted))}</b>, before the ${n} days are up.</p><div class="hf-say"><b>Say this</b>Your terms need ${n} days’ notice, so payments continue until ${esc(fmtLong(e))}. You’re welcome to keep coming to class until then.</div>
          ${L('How did they take it?', 'push')}<div class="chips">${T('push', 'no', `Fine with ${n} days`)}${T('push', 'yes', 'Want to stop earlier: ask the owner')}</div>` : ''}` : ''}
      ${hfTag('staff')}${F('notes', 'Anything else for the owner? (optional)', 'area')}<p class="tsum">The family never sees this.</p></div>` : ''}
    ${H.prev ? hfPreview(H) : `<div class="hf-foot"><div class="hf-terms ${cls2}">${sum}</div><div class="row"><button type="button" class="btn pri" data-act="hf-preview">${v.outcome === 'stay' ? 'Log the save' : 'Log the cancellation'}</button><button type="button" class="tg" data-act="hf-close">Cancel</button></div>${H.msg ? `<p class="hf-msg err">${H.msg}</p>` : ''}</div>`}</div>`;
}
const hfHtml = () => { const H = UI.hf; if (!H) return ''; if (H.done) return `<div class="box"><p class="hf-msg ok">${H.done}</p><button type="button" class="tg" data-act="hf-close">Close</button></div>`; return H.kind === 'hold' ? holdFormHtml(H) : cxFormHtml(H); };
function hfRender() {
  const box = $('#hfBox'); if (!box) return;
  const a = document.activeElement, id = a && a.id, pos = a && a.selectionStart;
  box.innerHTML = hfHtml();
  if (id && document.getElementById(id)) { const el = document.getElementById(id); el.focus(); try { if (pos != null && el.setSelectionRange) el.setSelectionRange(pos, pos); } catch (e) {} }
}
// the record built from the form (used by the preview and the save)
function hfRecord(H) {
  const v = H.v, f = fam(H.f), now = new Date().toISOString();
  if (H.kind === 'hold') {
    const c = hfCalc(v), saved = !!v.saved, med = v.why === 'medical';
    return { family_id: f.id, student_ids: H.sids, reason: v.why, reason_note: blank((med ? v.cond : v.why === 'other' ? v.other : '') || ''), words: blank((v.words || '').trim()), staff_note: blank((v.notes || '').trim()),
      offered: blank((v.offered || '').trim()), cert: med ? v.cert || 'received' : null, cert_needed: med && v.cert === 'tofollow', meets_terms: !saved && c.meets, exception: saved || c.meets ? null : c.why2,
      start_date: saved ? null : v.start, end_date: saved ? null : v.end, next_payment: blank(v.debit || ''), prior: blank(v.prior || ''), taken_by: S.me.id,
      status: saved ? 'makeups' : c.meets ? 'sent' : 'waiting', approved_by: !saved && c.meets ? 'Terms' : null, approved_at: !saved && c.meets ? now : null };
  }
  const R = cxR(v.why), t = today(), e = cxEnds(v), ms = H.sids.map(membership).filter(Boolean), joined = ms.map(m => m.start_date).sort()[0];
  const rec = { family_id: f.id, student_ids: H.sids, reason: R.t, words: blank((v.words || '').trim()), offered: blank(v.offer || ''), complaint: !!R.complaint, staff_note: blank((v.notes || '').trim()),
    months: joined ? Math.max(0, Math.floor((parse(t) - parse(joined)) / 864e5 / 30.44)) : null, taken_by: S.me.id };
  if (v.outcome === 'stay') return Object.assign(rec, { status: 'saved', saved_offer: blank(v.offer || '') });
  Object.assign(rec, { notice_via: v.ein, wanted_last: blank(v.wanted || ''), short_notice: cxShort(v) ? (v.push === 'yes' ? 'asked' : 'no') : null });
  if (v.ein === 'no') return Object.assign(rec, { status: 'waiting' });
  const recv = v.ein === 'yes' ? (v.edate || t) : t;
  if (cxShort(v) && v.push === 'yes') return Object.assign(rec, { status: 'awaiting', notice_start: recv, last_payment: v.lastpay || e, last_class: e });
  return Object.assign(rec, { status: 'sent', notice_start: recv, last_payment: v.lastpay || e, last_class: v.wanted && v.wanted > e ? v.wanted : e });
}
function hfCheck(H) {
  const v = H.v, mob = String(v.mobile || '').replace(/\D/g, '');
  if (!H.f) return 'Find the family first.';
  if (!(v.pfirst || '').trim() || !(v.plast || '').trim()) return H.kind === 'hold' ? 'Add the parent\'s name.' : 'Add the account holder’s name.';
  if (mob.length < 9) return 'Add their mobile.';
  if (!H.sids.length) return 'Tap at least one student.';
  if (H.kind === 'hold') {
    if (!v.why) return 'Choose why they want to pause.';
    if ((v.words || '').trim().length < 5) return 'Add what the family told you.';
    if (!v.saved && !(wksOf(v.start, v.end) > 0)) return 'Check the dates: the hold must end after it starts.';
    if (!v.saved && v.start < today()) return 'The hold can\'t start in the past.';
    if (!v.saved && !/@/.test(v.email || '')) return 'Add their email: the agreement is emailed to them to sign.';
    return '';
  }
  if (!v.why) return 'Choose why they are stopping.';
  if ((v.words || '').trim().length < 5) return 'Add what the family told you.';
  if (!v.outcome) return 'Choose what happened.';
  const R = cxR(v.why);
  if (v.outcome === 'stay') return !R.complaint && !v.offer ? 'Choose the offer that kept them.' : '';
  if (!R.complaint && !v.offer) return 'Choose what you offered.';
  if (!v.ein) return 'Choose whether they have emailed their notice.';
  if (v.ein === 'inperson' && !may('memberships.inperson')) return 'Your permissions don\'t include taking notice in person. Ask them to email instead.';
  if (!/@/.test(v.email || '')) return 'Add their email: the form is emailed to them to sign.';
  if (cxShort(v) && !v.push) return 'Choose how they took the notice.';
  return '';
}
function hfPreview(H) {
  const r = hfRecord(H), f = Object.assign({}, fam(H.f), { parent_first: H.v.pfirst, parent_last: H.v.plast, email: H.v.email }), hold = H.kind === 'hold';
  const fake = Object.assign({ ref: '(new)', created_at: new Date().toISOString() }, r);
  const tb = rows => `<table class="fp-t">${rows.filter(x => x[1]).map(([k, x]) => `<tr><th>${esc(k)}</th><td>${esc(x)}</td></tr>`).join('')}</table>`;
  let next, mail = null, rows = [], staff = [];
  const S0 = S._families[H.f]; S._families[H.f] = Object.assign({}, S0, f);
  try {
    if (hold) {
      next = r.status === 'makeups' ? 'Recorded only: no hold is needed. Nothing is sent to the family.' : r.status === 'sent' ? 'Inside the terms: the family is emailed the agreement to sign as soon as you save.' : 'Outside the terms: it goes to the owner to approve first. The family is emailed this once it is approved.';
      if (r.status !== 'makeups') { const a = S._auto.hold_sign; if (a) mail = { subject: render(a.subject, holdVars(fake)), body: render(a.body, Object.assign(holdVars(fake), { link: '(their signing link)' })) }; rows = holdLines(fake); }
      staff = [['Offered instead', r.offered], ['Next payment', fmtLong(r.next_payment)], ['Earlier holds', r.prior], ['Outside the terms', r.exception], ['Notes for the owner', r.staff_note]];
    } else {
      next = cxSummary(H.v)[1].replace(/<[^>]+>/g, '');
      if (r.status !== 'saved') { const a = S._auto.cancel_sign; if (a) mail = { subject: render(a.subject, cxVars(fake)), body: render(a.body, Object.assign(cxVars(fake), { link: '(their signing link)' })) }; rows = cxLines(fake); }
      staff = [['Offered', r.offered], ['What happened', H.v.outcome === 'stay' ? 'Staying' : 'Cancelling'], ['Months a member', r.months == null ? '' : String(r.months)], ['Short notice', r.short_notice === 'asked' ? 'Asked to stop early: the owner decides' : r.short_notice === 'no' ? 'Fine with the notice' : ''], ['Complaint', r.complaint ? 'Yes: goes to the owner' : ''], ['Notes for the owner', r.staff_note]];
    }
  } finally { S._families[H.f] = S0; }
  const mode = mail && S._auto[hold ? 'hold_sign' : 'cancel_sign'] && S._auto[hold ? 'hold_sign' : 'cancel_sign'].mode !== 'send' ? '<p class="tsum">This message is set to record only in Automations, so it isn\'t emailed yet: copy the signing link from the card and send it yourself.</p>' : '';
  return `<div class="box fp"><h3 style="margin:0 0 4px">Check before saving</h3><p class="hf-len" style="margin:0 0 10px">${esc(next)}</p>
    ${mail ? `<div class="fp-sec">${hfTag('family')}<b>Email to ${esc(f.email || '(no email)')}</b><p class="fp-subj">${esc(mail.subject)}</p><pre class="fp-mail">${esc(mail.body)}</pre>${mode}</div>` : ''}
    ${rows.length ? `<div class="fp-sec">${hfTag('family')}<b>On the form they sign</b>${tb(rows)}</div>` : ''}
    ${staff.some(x => x[1]) ? `<div class="fp-sec">${hfTag('staff')}${tb(staff)}</div>` : ''}
    <div class="row" style="margin-top:10px"><button type="button" class="btn pri" data-act="hf-save">Looks right: save</button><button type="button" class="tg" data-act="hf-back">Change something</button></div>${H.msg ? `<p class="hf-msg err">${H.msg}</p>` : ''}</div>`;
}
async function hfSave(sep) {
  const H = UI.hf, v = H.v, f = fam(H.f), r = hfRecord(H);
  const patch = {}; [['parent_first', 'pfirst'], ['parent_last', 'plast'], ['mobile', 'mobile'], ['email', 'email']].forEach(([c, k]) => { const x = (v[k] || '').trim(); if (x && x !== (f[c] || '')) patch[c] = x; });
  if (Object.keys(patch).length) { await DB.update('families', f.id, patch); await load(['families']); }
  if (H.kind === 'hold') {
    if (!sep && r.status !== 'makeups') { const dup = S.holds.find(h => h.family_id === f.id && HOLD_OPEN.includes(h.status) && !h.extended_by && h.student_ids.some(id => r.student_ids.includes(id))); if (dup) { H.msg = `This family already has a hold: ${esc(dup.ref)} (${esc(fmtD(dup.start_date))} to ${esc(fmtD(dup.end_date))}). Open that one instead, or log this as a separate hold. <button type="button" class="tg" data-act="hf-save" data-sep="1">Log it as a separate hold</button>`; hfRender(); return; } }
    const h = await DB.insert('holds', r); await load(['holds', 'sign_requests']);
    if (h.status === 'sent') await holdSend(h);
    if (h.status === 'waiting') await queue('hold_ask', f, holdVars(h), 'hold_ask:' + h.id);
    await load(['sign_requests']); audit('hold_taken', { ref: h.ref, family: f.id, status: h.status });
    UI.hf = { kind: 'hold', done: `Saved as ${esc(h.ref)}. ${h.status === 'makeups' ? 'Recorded: no hold needed.' : h.status === 'waiting' ? 'Sent for approval. The family gets the agreement to sign once it is approved.' : signMail('hold_sign', h)}` };
  } else {
    if (!sep && r.status !== 'saved') { const dup = S.cancellations.find(c => c.family_id === f.id && ['waiting', 'awaiting', 'sent', 'signed'].includes(c.status) && c.student_ids.some(id => r.student_ids.includes(id))); if (dup) { H.msg = `This family already has a cancellation: ${esc(dup.ref)}. Open that one instead, or log this as a separate one. <button type="button" class="tg" data-act="hf-save" data-sep="1">Log it as a separate cancellation</button>`; hfRender(); return; } }
    const c = await DB.insert('cancellations', r); await load(['cancellations', 'sign_requests']);
    if (c.status !== 'saved') {
      for (const id of c.student_ids) { await DB.update('students', id, { status: 'cancelling' }); const m = membership(id); if (m) await DB.update('memberships', m.id, { status: 'cancelling' }); }
      await cxSend(c); const vv = cxVars(c);
      await queue('cancel_staff', f, vv, 'cancel_staff:' + c.id);
      if (c.status === 'awaiting') await queue('cancel_ask', f, vv, 'cancel_ask:' + c.id);
      if (c.complaint) await queue('cancel_complaint', f, vv, 'cancel_complaint:' + c.id);
      if (c.months != null && c.months < 3) await queue('cancel_early', f, vv, 'cancel_early:' + c.id);
    }
    await load(['sign_requests']); audit(c.status === 'saved' ? 'cancel_saved' : 'cancel_taken', { ref: c.ref, family: f.id, status: c.status });
    UI.hf = { kind: 'cx', done: `Saved as ${esc(c.ref)}. ${c.status === 'saved' ? 'Logged as a save: nothing goes to the family or EFC.' : (c.status === 'waiting' ? 'The notice starts when they sign. ' : c.status === 'awaiting' ? 'The owner decides on the early stop. ' : 'Notice running. ') + signMail('cancel_sign', c)}` };
  }
  await refresh();
}

// ---------- the lists ----------
function holdStage(h) {
  if (h.status === 'waiting') return 'waiting';
  if (!HOLD_LIVE.includes(h.status)) return null;
  if (h.extended_by && h.efc_done_at) return null;
  if (h.status === 'sent' && !h.efc_done_at) return 'sign';
  if (h.cert === 'tofollow') return 'cert';
  if (!h.efc_done_at) return 'efc';
  if (h.end_date <= addDays(today(), 3)) return 'resume';
  return 'onhold';
}
function cxStage(c) {
  if (c.status === 'awaiting') return 'awaiting';
  if (c.status === 'waiting') return 'waiting';
  if (!['sent', 'signed', 'done'].includes(c.status)) return null;
  if (!c.efc_done_at) return c.early ? 'early' : 'notice';
  if (c.complaint && !c.complaint_outcome) return 'complaint';
  return null;
}
const HOLD_G = [['waiting', 'Waiting on the owner'], ['sign', 'Waiting for the family to sign'], ['cert', 'Waiting for the medical certificate'], ['efc', 'Put on hold in EFC'], ['resume', 'Hold ending: restart billing in EFC'], ['onhold', 'On hold now']];
const CX_G = [['awaiting', 'Waiting on the owner'], ['waiting', 'Waiting for the parent to sign'], ['notice', 'Notice running: action in EFC'], ['early', 'Early stop approved: action in EFC'], ['complaint', 'Done in EFC: complaint still to close']];
const dupOf = (r, list) => list.filter(x => x.id !== r.id && x.family_id === r.family_id).map(x => x.ref);
function lsBar(key, all, G, stage) {
  const LS = UI.ls[key] || (UI.ls[key] = {});
  return `<div class="ls-tiles">${G.map(([k, l]) => { const n = all.filter(x => stage(x) === k).length; return `<button type="button" class="ls-t${n ? '' : ' zero'}" data-act="ls-st" data-k="${key}" data-v="${k}" aria-pressed="${LS.st === k}"><b>${n}</b><span>${esc(l)}</span></button>`; }).join('')}</div>
    <div class="ls-bar"><input type="search" id="ls_${key}" data-input="ls" data-k="${key}" placeholder="Search name, student, mobile or ID" value="${esc(LS.q || '')}"></div>
    ${LS.st || LS.q ? `<p class="tsum">Showing ${lsFilter(key, all, stage).length} of ${all.length}. <button type="button" class="tg" data-act="ls-clr" data-k="${key}">Show all</button></p>` : ''}`;
}
function lsFilter(key, all, stage) {
  const LS = UI.ls[key] || {}, q = String(LS.q || '').toLowerCase().trim(), qd = q.replace(/\D/g, '');
  return all.filter(x => { if (LS.st && stage(x) !== LS.st) return false; if (!q) return true; const f = fam(x.family_id);
    return [fname(f), (x.student_ids || []).map(id => sname(S._students[id])).join(' '), x.ref, x.reason, f.email].join(' ').toLowerCase().includes(q) || (qd.length >= 4 && String(f.mobile || '').replace(/\D/g, '').includes(qd)); });
}
const hcRow = (k, v) => `<p class="hc-row">${k ? `<span class="muted">${k}</span>` : ''}${v}</p>`;
const whenTxt = (n, a, b) => n == null ? '' : n === 0 ? 'today' : n > 0 ? `${a} ${n} day${n === 1 ? '' : 's'}` : `${b} ${-n} day${n === -1 ? '' : 's'} ago`;
function hlCard(h) {
  const g = holdStage(h), f = fam(h.family_id), ss = h.student_ids.map(id => S._students[id]).filter(Boolean), sr = srOf(h), sg = signedOf(h), ext = h.extends && S.holds.find(x => x.id === h.extends);
  const dups = dupOf(h, S.holds.filter(x => HOLD_OPEN.includes(x.status) && !x.extended_by && x.id !== h.extended_by && x.id !== h.extends));
  const B = (a, t, main) => `<button type="button" class="${main ? 'btn pri sm' : 'tg'}" data-act="hl-${a}" data-id="${h.id}">${t}</button>`;
  const open = UI.hlOpen && UI.hlOpen.id === h.id ? UI.hlOpen.mode : '', si = daysTo(h.start_date), ei = daysTo(h.end_date);
  const canExt = HOLD_LIVE.includes(h.status) && !h.extended_by && h.end_date >= today();
  return `<div class="box hlc"><div class="hc-top"><b>${esc(fname(f))} <span class="tsum">${esc(h.ref)}</span>${h.meets_terms || h.status === 'makeups' ? '' : ' <span class="tg static">Outside terms</span>'}${ext ? ` <span class="tg static">Extension of ${esc(ext.ref)}</span>` : ''}${dups.length ? ` <span class="tg static hot" title="The same family has another open hold. Check before you approve or action it in EFC.">Possible duplicate of ${esc(dups.join(', '))}</span>` : ''}</b><a class="tg" href="#/family/${f.id}">Family</a></div>
    ${hcRow('', esc(listNames(ss.map(sname))) + (f.mobile ? ` · <a href="tel:${esc(f.mobile)}">${esc(f.mobile)}</a>` : ''))}
    ${h.start_date ? hcRow('Hold ', `<b>${esc(fmtD(h.start_date))}</b> to <b>${esc(fmtD(h.end_date))}</b> (${wksOf(h.start_date, h.end_date)} weeks) · ${si > 0 ? whenTxt(si, 'starts in', '') : whenTxt(ei, 'ends in', 'ended')}`) : ''}
    ${hcRow('Reason: ', esc(HR[h.reason] || h.reason) + (h.reason_note ? ' · ' + esc(h.reason_note) : '') + (h.next_payment ? ' · Next payment ' + esc(fmtD(h.next_payment)) : ''))}
    ${hcRow('Logged by ', esc(staffNm(h.taken_by)) + ' ' + esc(fmtD((h.created_at || '').slice(0, 10))) + (h.approved_by ? ' · Approved: ' + esc(h.approved_by) : '') + (h.efc_done_at ? ' · In EFC ' + esc(fmtTS(h.efc_done_at)) + (h.efc_done_by ? ' by ' + esc(h.efc_done_by) : '') : '') + (h.resumed_at ? ' · Restarted ' + esc(fmtTS(h.resumed_at)) : ''))}
    ${sg ? hcRow('Signed ', esc(fmtTS(sg.signed_at)) + ' by ' + esc(sg.signed_name) + ` · <a href="#" data-act="sr-view" data-id="${sg.id}">Signed copy</a>`) : g && g !== 'waiting' && h.status !== 'makeups' ? hcRow('Not signed yet · ', f.email ? `link ${sr ? (S.outbox.some(o => (o.related || '').startsWith('hold_sign:' + h.id) && o.status === 'sent') ? 'emailed' : 'ready') : 'not made'} for ${esc(f.email)}` + (sr ? ` · <a href="#" data-act="copy-link" data-token="${sr.token}">Copy signing link</a>` : '') : 'no email on file') : ''}
    ${h.cert_file ? hcRow('Medical certificate ', `<a href="#" data-act="cert-view" data-id="${h.id}">Uploaded by the family</a>`) : ''}
    ${h.words ? `<p class="note">Family's words: ${esc(h.words)}</p>` : ''}${h.staff_note ? `<p class="note">Staff notes: ${esc(h.staff_note)}</p>` : ''}
    ${ext && g === 'efc' ? `<p class="note">Extension: in EFC, change the date billing restarts to ${esc(fmtD(h.end_date))}.</p>` : ''}
    ${g ? `<div class="chips" style="margin-top:8px">${g === 'waiting' && !may('memberships.holds_approve') ? `<button type="button" class="tg" data-act="rec-open" data-k="hold" data-id="${h.id}">Recommend to the owner</button>` : ''}${g === 'waiting' ? (may('memberships.holds_approve') ? B('approve', 'Approve', 1) + `<button type="button" class="tg" data-act="hl-open" data-id="${h.id}" data-m="dates">Change dates and approve</button>` + B('decline', 'Decline') : '<span class="tsum">An owner approves or declines this.</span>') : ''}
      ${g === 'sign' ? B('resend', 'Resend signing link', 1) + B('paper', 'Signed on paper') + B('efc', 'Done in EFC anyway') : ''}${g === 'cert' ? B('cert', 'Certificate received', 1) : ''}${g === 'efc' ? B('efc', 'Done in EFC', 1) : ''}
      ${g === 'resume' || g === 'onhold' ? B('resume', 'Restarted in EFC', g === 'resume') : ''}${canExt ? `<button type="button" class="tg" data-act="hl-open" data-id="${h.id}" data-m="extend">Extend this hold</button>` : ''}
      <button type="button" class="tg" data-act="hl-open" data-id="${h.id}" data-m="edit">Edit hold</button>${B('cancelling', 'Cancelling instead')}</div>` : `<p class="tsum" style="margin-top:6px">${st(h.status)}</p>`}
    ${open ? hlSub(h, open) : ''}</div>`;
}
function hlSub(h, mode) {
  const x = `<button type="button" class="tg" data-act="hl-open" data-id="">Cancel</button>`;
  if (mode === 'dates') return `<div class="hlf"><div class="hf-2"><label class="hf-l">Hold starts<input type="date" id="hl_s" value="${h.start_date}"></label><label class="hf-l">Hold ends<input type="date" id="hl_e" value="${h.end_date}"></label></div><div class="row" style="margin-top:8px"><button type="button" class="btn pri sm" data-act="hl-approve" data-id="${h.id}" data-dates="1">Approve with these dates</button>${x}</div></div>`;
  if (mode === 'extend') {
    const med = h.reason === 'medical';
    return `<div class="hlf"><label class="hf-l">How much longer? (currently back on ${esc(fmtD(h.end_date))})<select id="hl_w" data-input="hlw" data-end="${h.end_date}">${[1, 2, 3, 4, 5, 6, 8, 10, 12].map(n => opt(n, n + (n === 1 ? ' more week' : ' more weeks'), 3)).join('')}</select></label><p class="tsum" id="hl_wd">New return date and billing restart: ${esc(fmtLong(addDays(h.end_date, 21)))}</p>
      ${med ? `<label class="hf-l">Updated medical certificate<select id="hl_c">${opt('received', 'Received')}${opt('tofollow', 'To follow')}</select></label>` : '<p class="tsum">Not a medical hold, so this goes to the owner to approve.</p>'}
      <label class="hf-l">In the family's words (printed on the extension agreement they sign)<textarea id="hl_t" rows="3"></textarea></label><label class="hf-l">Staff notes (hub only)<textarea id="hl_n" rows="2"></textarea></label>
      <div class="row" style="margin-top:8px"><button type="button" class="btn pri sm" data-act="hl-extend" data-id="${h.id}">Send extension</button>${x}</div></div>`;
  }
  const sg = signedOf(h), sr = srOf(h);
  return `<div class="hlf"><div class="hf-2"><label class="hf-l">Hold starts<input type="date" id="hl_s" value="${h.start_date || ''}"></label><label class="hf-l">Hold ends<input type="date" id="hl_e" value="${h.end_date || ''}"></label></div>
    <label class="hf-l">Reason<select id="hl_r">${Object.entries(HR).map(([k, t]) => opt(k, t, h.reason)).join('')}</select></label><label class="hf-l">Detail<input id="hl_d" value="${esc(h.reason_note || '')}"></label>
    <label class="hf-l">In the family's words (printed on the agreement they sign)<textarea id="hl_t" rows="3">${esc(h.words || '')}</textarea></label><label class="hf-l">Add a staff note (optional)<textarea id="hl_n" rows="2"></textarea></label>
    ${sg ? `<p class="tsum">The family already signed for ${esc(fmtD(h.start_date))} to ${esc(fmtD(h.end_date))}. Changing it here does not send them a new agreement; use Extend for a longer hold.</p>` : sr ? '<p class="tsum">The signing link is already out. The family sees the new details when they open it; tap Resend signing link if you want them to get it again.</p>' : ''}
    <div class="row" style="margin-top:8px"><button type="button" class="btn pri sm" data-act="hl-edit" data-id="${h.id}">Save changes</button>${x}</div></div>`;
}
function cxCard(c) {
  const g = cxStage(c), f = fam(c.family_id), ss = c.student_ids.map(id => S._students[id]).filter(Boolean), sr = srOf(c), sg = signedOf(c), t = today();
  const dups = dupOf(c, S.cancellations.filter(x => ['waiting', 'awaiting', 'sent', 'signed'].includes(x.status)));
  const stay = ['waiting', 'awaiting', 'sent', 'signed'].includes(c.status) && may('memberships.cancels') ? `<button type="button" class="tg" data-act="cx-a" data-a="withdrawn" data-id="${c.id}">Changed their mind</button><button type="button" class="tg" data-act="cx-a" data-a="saved" data-id="${c.id}">Saved: they're staying</button>` : '';
  const sg2 = g === 'waiting', act = g === 'notice' || g === 'early';
  return `<div class="box cxc"><div class="hc-top"><b>${esc(fname(f))} <span class="tsum">${esc(c.ref)}</span>${c.complaint ? ' <span class="tg static hot">Complaint</span>' : ''}${dups.length ? ` <span class="tg static hot" title="The same family has another open cancellation. Check before you action it in EFC.">Possible duplicate of ${esc(dups.join(', '))}</span>` : ''}</b><a class="tg" href="#/family/${f.id}">Family</a></div>
    ${hcRow('', esc(listNames(ss.map(sname))) + (f.mobile ? ` · <a href="tel:${esc(f.mobile)}">${esc(f.mobile)}</a>` : ''))}
    ${hcRow('Reason: ', esc(c.reason) + ' · Logged ' + esc(fmtD((c.created_at || '').slice(0, 10))) + ' by ' + esc(staffNm(c.taken_by)) + (c.offered ? ' · Offered: ' + esc(c.offered) : ''))}
    ${c.last_payment ? hcRow('Last payment ', `<b>${esc(fmtD(c.last_payment))}</b> · Last class <b>${esc(fmtD(c.last_class))}</b>${c.approved_by ? ' · ' + esc(c.approved_by) : ''}`) : ''}
    ${c.wanted_last && g !== 'notice' ? hcRow('Wanted to stop ', esc(fmtD(c.wanted_last))) : ''}
    ${c.efc_done_at ? hcRow('Done in EFC ', esc(fmtTS(c.efc_done_at)) + (c.efc_done_by ? ' by ' + esc(c.efc_done_by) : '')) : ''}
    ${sg ? hcRow('Signed ', esc(fmtTS(sg.signed_at)) + ' by ' + esc(sg.signed_name) + ` · <a href="#" data-act="sr-view" data-id="${sg.id}">Signed copy</a>`) : sr ? hcRow('Not signed yet · ', `link for ${esc(f.email || 'no email')} · <a href="#" data-act="copy-link" data-token="${sr.token}">Copy signing link</a>`) : ''}
    ${c.words ? `<p class="note">${esc(c.words)}</p>` : ''}${c.complaint_outcome ? hcRow('Complaint outcome: ', esc(c.complaint_outcome)) : ''}${c.staff_note ? `<p class="note">Staff notes: ${esc(c.staff_note)}</p>` : ''}
    ${g ? `<div class="bkf">${c.complaint && !c.complaint_outcome ? `<label class="hf-l">Complaint: what happened, and how it was resolved<input id="cx_note_${c.id}"></label>` : ''}${sg2 ? `<label class="hf-l">Date their email came in<input type="date" id="cx_date_${c.id}" value="${t}" max="${t}"></label>` : ''}${c.last_payment && !sg2 && may('memberships.lastpay') ? `<label class="hf-l">New last payment date (only if changing it)<input type="date" id="cx_date_${c.id}"></label>` : ''}
      <label class="hf-l">Saved by<select id="cx_by_${c.id}">${opt('', 'Me')}${S.staff.filter(s => s.active && s.id !== S.me.id).map(s => opt(s.name.split(' ')[0], s.name.split(' ')[0])).join('')}</select></label></div>
    <div class="chips" style="margin-top:8px">${g === 'awaiting' && !may('memberships.cancels_approve') ? `<button type="button" class="tg" data-act="rec-open" data-k="cancel" data-id="${c.id}">Recommend to the owner</button>` : ''}${g === 'awaiting' && may('memberships.cancels_approve') ? `<button type="button" class="btn pri sm" data-act="cx-early" data-id="${c.id}" data-v="1">Approve early stop</button><button type="button" class="tg" data-act="cx-early" data-id="${c.id}" data-v="">Hold to ${noticeDays()} days</button>` : ''}
      ${c.complaint && !c.complaint_outcome ? `<button type="button" class="tg" data-act="cx-a" data-a="complaint" data-id="${c.id}">Save complaint outcome</button>` : ''}${sg2 ? `<button type="button" class="btn pri sm" data-act="cx-a" data-a="email" data-id="${c.id}">Email received</button>` : ''}${c.last_payment && !sg2 && may('memberships.lastpay') ? `<button type="button" class="tg" data-act="cx-a" data-a="lastpay" data-id="${c.id}">Change last payment</button>` : ''}
      ${act ? `<button type="button" class="btn pri sm" data-act="cx-a" data-a="efc" data-id="${c.id}">Done in EFC</button>` : ''}${!sg && sr && f.email ? `<button type="button" class="tg" data-act="cx-a" data-a="resend" data-id="${c.id}">Resend signing link</button>` : ''}
      ${stay}</div>` : `<p class="tsum" style="margin-top:6px">${st(c.status)}</p>${stay ? `<div class="chips" style="margin-top:8px">${stay}</div>` : ''}`}</div>`;
}
function holdsSection() {
  const all = S.holds.filter(h => holdStage(h)), items = lsFilter('hold', all, holdStage);
  let h = `<p class="note">In EFC: pause payments from the hold start date and set them to restart on the end date, then tap Done in EFC. When the hold ends, check billing has restarted and tap Restarted.</p>
    ${UI.hf && UI.hf.kind === 'hold' ? '' : '<button type="button" class="btn pri" data-act="hf-new" data-k="hold" style="margin:4px 0 6px">Log a hold request</button>'}<div id="hfBox">${UI.hf && UI.hf.kind === 'hold' ? hfHtml() : ''}</div>` + lsBar('hold', all, HOLD_G, holdStage);
  if (!items.length) h += '<div class="box"><p style="margin:0">Nothing to action.</p></div>';
  HOLD_G.forEach(([k, l]) => { const it = items.filter(x => holdStage(x) === k).sort((a, b) => (a.start_date || '').localeCompare(b.start_date || '')); if (!it.length) return;
    h += k === 'onhold' ? `<details style="margin-top:12px" ${(UI.ls.hold && UI.ls.hold.st === 'onhold') || (UI.hlOpen && it.some(x => x.id === UI.hlOpen.id)) ? 'open' : ''}><summary class="tday">On hold now: nothing to action (${it.length})</summary>${it.map(hlCard).join('')}</details>` : `<div class="tday">${esc(l)} (${it.length})</div>${it.map(hlCard).join('')}`; });
  return h;
}
function cancelsSection() {
  const sent = UI.cxTab === 'sent';
  let h = `<div class="chips"><button type="button" class="tg" data-act="cx-tab" data-v="todo" aria-pressed="${!sent}">To action</button><button type="button" class="tg" data-act="cx-tab" data-v="sent" aria-pressed="${sent}">Forms sent</button></div>
    ${UI.hf && UI.hf.kind === 'cx' ? '' : '<button type="button" class="btn pri" data-act="hf-new" data-k="cx" style="margin:8px 0 6px">Log a cancellation</button>'}<div id="hfBox">${UI.hf && UI.hf.kind === 'cx' ? hfHtml() : ''}</div>`;
  if (sent) {
    const list = S.cancellations.filter(c => srOf(c)).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')), sg = list.filter(signedOf).length;
    return h + `<p class="note">${list.length} form${list.length === 1 ? '' : 's'} sent, ${sg} signed, ${list.length - sg} not signed yet. Newest first.</p>` + list.map(c => { const f = fam(c.family_id), s = signedOf(c);
      return `<div class="box"><div class="hc-top"><b>${esc(fname(f))} <span class="tsum">(${esc(listNames(c.student_ids.map(id => (S._students[id] || {}).first).filter(Boolean)))})</span></b><span class="tg static">${s ? 'Signed ' + esc(fmtD(s.signed_at.slice(0, 10))) : 'Not signed yet'}</span></div>
        ${hcRow('', [esc(c.ref), 'Sent ' + esc(fmtD((c.created_at || '').slice(0, 10))), f.mobile ? `<a href="tel:${esc(f.mobile)}">${esc(f.mobile)}</a>` : '', c.efc_done_at ? 'Done in EFC ' + esc(fmtD(c.efc_done_at.slice(0, 10))) : ''].filter(Boolean).join(' · '))}${hcRow('Status: ', st(c.status))}</div>`; }).join('');
  }
  const all = S.cancellations.filter(c => cxStage(c)), items = lsFilter('cx', all, cxStage);
  h += lsBar('cx', all, CX_G, cxStage) + '<p class="note">In EFC: set the cancellation to the last class date and make sure the last payment matches. Then tap Done in EFC.</p>' + (items.length ? '' : '<div class="box"><p style="margin:0">Nothing to action.</p></div>');
  CX_G.forEach(([k, l]) => { const it = items.filter(x => cxStage(x) === k); if (it.length) h += `<div class="tday">${esc(l)} (${it.length})</div>${it.map(cxCard).join('')}`; });
  return h;
}
function historySection() {
  const rows = [...(may('memberships.holds:read|memberships.holds_approve') ? S.holds : []).filter(h => !holdStage(h)).map(r => ({ r, k: 'hold' })), ...S.cancellations.filter(c => !cxStage(c)).map(r => ({ r, k: 'cancel' }))].sort((a, b) => (b.r.created_at || '').localeCompare(a.r.created_at || ''));
  return rows.length ? rows.map(({ r, k }) => k === 'hold' ? hlCard(r) : cxCard(r)).join('') : '<div class="box"><p style="margin:0">Nothing here yet.</p></div>';
}
SCREENS.memberships = () => {
  const seen = [['holds', 'memberships.holds:read|memberships.holds_approve'], ['cancels', 'memberships.cancels:read|memberships.cancels_approve'], ['changes', 'memberships.changes:read']].filter(x => may(x[1])).map(x => x[0]).concat('hist');
  const tab = seen.includes(UI.memTab) ? UI.memTab : seen[0];
  const nH = S.holds.filter(h => { const g = holdStage(h); return g && g !== 'onhold'; }).length, nC = S.cancellations.filter(c => cxStage(c)).length, nM = S.changes.filter(c => ['sent', 'signed'].includes(c.status)).length;
  const T = (k, l, n) => !seen.includes(k) ? '' : `<button type="button" data-act="mem-tab" data-v="${k}" class="${tab === k ? 'on' : ''}" aria-pressed="${tab === k}">${l}${n ? ` (${n})` : ''}</button>`;
  let body;
  if (tab === 'changes') {
    const rows = S.changes.filter(r => UI.memHist ? !['sent', 'signed'].includes(r.status) : ['sent', 'signed'].includes(r.status)).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    body = `<div class="row between"><button class="btn pri" data-act="pick-family" data-then="change-new">New plan change</button><div class="seg"><button data-act="mem-hist" data-v="" class="${UI.memHist ? '' : 'on'}">Open</button><button data-act="mem-hist" data-v="1" class="${UI.memHist ? 'on' : ''}">History</button></div></div>
      <div class="card" style="margin-top:10px">${rows.length ? `<div class="list">${rows.map(r => recordItem(r, 'change', true)).join('')}</div>` : '<p class="empty">Nothing here.</p>'}</div>`;
  } else body = tab === 'holds' ? holdsSection() : tab === 'cancels' ? cancelsSection() : historySection();
  return `<div class="hcx">${head('Holds & cancels', '')}${efcNotice()}<div class="tabs">${T('holds', 'Holds', nH)}${T('cancels', 'Cancels', nC)}${T('changes', 'Plan changes', nM)}${T('hist', 'History')}</div>${body}</div>`;
};

// ---------- actions ----------
const byName = id => { const el = id && document.getElementById(id); return (el && el.value) || meFirst(); };
const addNote = (old, t) => (old ? old + '\n' : '') + t;
async function holdChainResume(h, by) {
  const now = new Date().toISOString(), t = today();
  let x = h; const seen = new Set();
  while (x && !seen.has(x.id)) { seen.add(x.id); await DB.update('holds', x.id, { status: x.start_date >= t ? 'withdrawn' : 'done', resumed_at: now, resumed_by: by, end_date: x.end_date > t && x.start_date < t ? t : x.end_date }); // back before it began: it never ran, so its dates must not count as time away
    x = x.extends && S.holds.find(y => y.id === x.extends); }
  await load(['holds']); await studentsBack(h.student_ids);
}
Object.assign(ACT, {
  'hold-new': d => hfOpen('hold', d.f),
  'cancel-new': d => hfOpen('cx', d.f),
  'cancel-save': d => hfOpen('cx', d.f),
  'hf-new': d => hfOpen(d.k, null),
  'hf-close': () => { UI.hf = null; draw(); },
  'hf-fam': d => { hfUse(d.f); UI.hf.msg = ''; hfRender(); },
  'hf-efc': (d, b) => guard(async () => { b.disabled = true; const list = efcMissing().filter(m => efcKey(m) === d.k); if (!list.length) return; const r = await efcImport(list), fid = r.famOf.get(d.k); toast('Added from EFC'); if (fid && UI.hf) { hfUse(fid); hfRender(); } }),
  'hf-clear': () => { const H = UI.hf; H.f = null; H.sids = []; H.v.q = ''; H.recent = []; hfRender(); setTimeout(() => { const q = $('#hf_q'); if (q) q.focus(); }, 30); },
  'hf-kid': d => { const H = UI.hf; H.sids = H.sids.includes(d.s) ? H.sids.filter(x => x !== d.s) : H.sids.concat(d.s); hfRender(); },
  'hf-set': d => { const H = UI.hf; H.v[d.k] = H.v[d.k] === d.v && ['outcome', 'push'].includes(d.k) ? '' : d.v; if (d.k === 'why' && H.kind === 'cx') { H.v.offer = ''; H.v.outcome = ''; } if (d.k === 'ein' && d.v === 'yes' && !H.v.edate) H.v.edate = today(); H.msg = ''; hfRender(); },
  'hf-wk': d => { const v = UI.hf.v; if (!v.start) v.start = today(); v.end = addDays(v.start, 7 * Number(d.n)); hfRender(); },
  'hf-tohold': () => { const H = UI.hf, fid = H.f, sids = H.sids.slice(), words = H.v.words; hfOpen('hold', fid); if (fid) { UI.hf.sids = sids; UI.hf.v.why = 'medical'; UI.hf.v.words = words || ''; draw(); } },
  'hf-preview': () => { const H = UI.hf, m = hfCheck(H); H.msg = m ? esc(m) : ''; H.prev = !m; hfRender(); const b = $('#hfBox .fp'); if (b) b.scrollIntoView({ block: 'start', behavior: 'smooth' }); },
  'hf-back': () => { UI.hf.prev = false; UI.hf.msg = ''; hfRender(); },
  'hf-save': (d, b) => guard(async () => { b.disabled = true; UI.hf.msg = ''; await hfSave(!!d.sep); }),
  'ls-st': d => { const L = UI.ls[d.k] || (UI.ls[d.k] = {}); L.st = L.st === d.v ? '' : d.v; UI.keepScroll = true; draw(); },
  'ls-clr': d => { UI.ls[d.k] = {}; UI.keepScroll = true; draw(); },
  'cx-tab': d => { UI.cxTab = d.v; draw(); },
  'hl-open': d => { UI.hlOpen = d.id ? { id: d.id, mode: d.m } : null; UI.keepScroll = true; draw(); },
  'hl-approve': d => guard(async () => {
    const h = S.holds.find(x => x.id === d.id); if (!h || h.status !== 'waiting') return;
    const p = { status: 'sent', approved_by: meFirst(), approved_at: new Date().toISOString() };
    if (d.dates) { const s0 = $('#hl_s').value, e0 = $('#hl_e').value; if (!s0 || !e0 || e0 <= s0) return toast('Check the dates: the hold must end after it starts.');
      if (s0 !== h.start_date || e0 !== h.end_date) { Object.assign(p, { start_date: s0, end_date: e0 }); p.staff_note = addNote(h.staff_note, `Dates changed by ${meFirst()} when approving (${dShort()}): asked for ${fmtD(h.start_date)} to ${fmtD(h.end_date)}, approved ${fmtD(s0)} to ${fmtD(e0)} (${wksOf(s0, e0)} weeks).`); } }
    await DB.update('holds', h.id, p); UI.hlOpen = null; await load(['holds', 'sign_requests']);
    await holdSend(S.holds.find(x => x.id === h.id)); audit('hold_approved', { ref: h.ref }); await refresh();
  }, 'Approved. The agreement is ready for the family to sign.'),
  'hl-decline': d => { if (!confirm('Decline this hold? It is acted on straight away. Please call the family to let them know and talk through the options.')) return; guard(async () => {
    const h = S.holds.find(x => x.id === d.id); await DB.update('holds', h.id, { status: 'declined', approved_by: meFirst() + ' (declined)', approved_at: new Date().toISOString() });
    if (h.extends) await DB.update('holds', h.extends, { extended_by: null });
    audit('hold_declined', { ref: h.ref }); await refresh();
  }, 'Declined'); },
  'hl-resend': d => { if (!confirm('Email the family their signing link again?')) return; guard(async () => { await holdSend(S.holds.find(x => x.id === d.id), true); await refresh(['outbox', 'sign_requests']); toast(resent('hold_sign')); }); },
  'hl-paper': d => ACT['paper-signed']({ k: 'hold', id: d.id }),
  'hl-efc': d => guard(async () => { await DB.update('holds', d.id, { efc_done_at: new Date().toISOString(), efc_done_by: meFirst() }); await refresh(['holds']); }, 'Done in EFC'),
  'hl-cert': d => guard(async () => { await DB.update('holds', d.id, { cert: 'received' }); await refresh(['holds']); }, 'Certificate received'),
  'hl-resume': d => guard(async () => { const h = S.holds.find(x => x.id === d.id); await holdChainResume(h, meFirst()); audit('hold_resumed', { ref: h.ref }); await refresh(); }, 'Welcome back: billing restarted'),
  'hl-cancelling': d => { if (!confirm('Take this hold off the list? Only do this if the family is cancelling instead. Log the cancellation as usual.')) return; guard(async () => {
    const h = S.holds.find(x => x.id === d.id); await DB.update('holds', h.id, { status: 'cancelling', staff_note: addNote(h.staff_note, `Family cancelling instead (${meFirst()}, ${dShort()}).`) });
    for (const sr of S.sign_requests.filter(x => x.record_id === h.id && x.status === 'open')) await DB.update('sign_requests', sr.id, { status: 'void' });
    await load(['holds']); await studentsBack(h.student_ids); await refresh();
  }, 'Taken off the list'); },
  'hl-edit': d => guard(async () => {
    const h = S.holds.find(x => x.id === d.id), s0 = $('#hl_s').value, e0 = $('#hl_e').value; if (!s0 || !e0 || e0 <= s0) return toast('Check the dates: the hold must end after it starts.');
    const p = { start_date: s0, end_date: e0, reason: $('#hl_r').value, reason_note: blank($('#hl_d').value.trim()), words: blank($('#hl_t').value.trim()) };
    const ch = []; if (s0 !== h.start_date || e0 !== h.end_date) ch.push(`dates ${fmtD(h.start_date)}-${fmtD(h.end_date)} to ${fmtD(s0)}-${fmtD(e0)}`); if (p.reason !== h.reason) ch.push(`reason ${HR[h.reason]} to ${HR[p.reason]}`); if ((p.reason_note || '') !== (h.reason_note || '')) ch.push('detail'); if ((p.words || '') !== (h.words || '')) ch.push('family\'s words');
    const note = $('#hl_n').value.trim(); if (!ch.length && !note) { UI.hlOpen = null; draw(); return toast('Nothing changed.'); }
    if (ch.length || note) p.staff_note = addNote(h.staff_note, `${meFirst()} ${dShort()}: ${ch.length ? 'changed ' + ch.join(', ') + '. ' : ''}${note}`.trim());
    const redo = h.efc_done_at && (s0 !== h.start_date || e0 !== h.end_date);
    if (redo) { Object.assign(p, { efc_done_at: null, efc_done_by: null }); p.staff_note = addNote(p.staff_note, 'EFC still has the old dates: change them there, then tap Done in EFC.'); }
    await DB.update('holds', h.id, p); UI.hlOpen = null; await load(['holds']);
    const nh = S.holds.find(x => x.id === h.id), sr = S.sign_requests.find(x => x.record_id === h.id && x.status === 'open'); if (sr) await DB.update('sign_requests', sr.id, { lines: holdLines(nh), terms: holdTerms(nh) });
    await refresh();
  }, 'Saved'),
  'hl-extend': d => guard(async () => {
    const h = S.holds.find(x => x.id === d.id), w = Number($('#hl_w').value), words = $('#hl_t').value.trim(); if (words.length < 5) return toast('Add what the family told you.');
    let total = w, x = h; while (x) { total += wksOf(x.start_date, x.end_date); x = x.extends && S.holds.find(y => y.id === x.extends); }
    const med = h.reason === 'medical', meets = med && total <= holdMax(), now = new Date().toISOString();
    const n = await DB.insert('holds', { family_id: h.family_id, student_ids: h.student_ids, reason: h.reason, reason_note: h.reason_note, words, staff_note: blank($('#hl_n').value.trim()), cert: med ? $('#hl_c').value : null, cert_needed: med && $('#hl_c').value === 'tofollow',
      meets_terms: meets, exception: meets ? null : med ? `${total} weeks in total is over the ${holdMax()}-week cap in the terms` : 'only injury or illness is a hold under the terms', start_date: h.end_date, end_date: addDays(h.end_date, 7 * w), next_payment: h.end_date,
      extends: h.id, taken_by: S.me.id, status: meets ? 'sent' : 'waiting', approved_by: meets ? 'Terms' : null, approved_at: meets ? now : null });
    await DB.update('holds', h.id, { extended_by: n.id }); UI.hlOpen = null; await load(['holds', 'sign_requests']);
    if (meets) await holdSend(n); else await queue('hold_ask', fam(h.family_id), holdVars(n), 'hold_ask:' + n.id);
    audit('hold_extended', { ref: h.ref, new: n.ref }); await refresh();
    toast(meets ? `Saved as ${n.ref} (${total} weeks in total). The extension agreement is ready for the family to sign.` : `Saved as ${n.ref}. Sent to the owner to approve.`);
  }),
  'cx-early': d => guard(async () => {
    const c = S.cancellations.find(x => x.id === d.id), back = signedOf(c) ? 'signed' : 'sent';
    if (d.v) { await DB.update('cancellations', c.id, { status: back, early: true, last_class: c.wanted_last, last_payment: c.wanted_last, approved_by: meFirst(), approved_at: new Date().toISOString() });
      await load(['cancellations']); const nc = S.cancellations.find(x => x.id === c.id); await queue('cancel_earlystop', fam(c.family_id), cxVars(nc), 'cancel_earlystop:' + c.id); }
    else await DB.update('cancellations', c.id, { status: back, approved_by: meFirst() + ` (held to ${noticeDays()} days)`, approved_at: new Date().toISOString() });
    audit('cancel_decided', { ref: c.ref, early: !!d.v }); await refresh();
  }, 'Saved'),
  'cx-a': d => {
    const c = S.cancellations.find(x => x.id === d.id), a = d.a, by = byName('cx_by_' + c.id), dt = ($('#cx_date_' + c.id) || {}).value || '';
    if (a === 'resend' && !confirm('Email the family their signing link again?')) return;
    if ((a === 'withdrawn' || a === 'saved') && !confirm((a === 'saved' ? 'Mark this family as saved (staying)?' : 'Mark this cancellation as withdrawn (they changed their mind)?') + (c.efc_done_at ? ' It is already in EFC, so take it off there too or their membership will still end.' : ''))) return;
    guard(async () => {
      if (a === 'efc') await DB.update('cancellations', c.id, { efc_done_at: new Date().toISOString(), efc_done_by: by });
      if (a === 'complaint') { const n = (($('#cx_note_' + c.id) || {}).value || '').trim(); if (!n) return toast('Add what happened.'); await DB.update('cancellations', c.id, { complaint_outcome: n + ` (${by}, ${dShort()})` }); }
      if (a === 'email') { const d0 = dt || today(), e = addDays(d0, noticeDays()), ask = c.short_notice === 'asked' && c.wanted_last && c.wanted_last < e;
        await DB.update('cancellations', c.id, { status: ask ? 'awaiting' : 'sent', notice_via: 'yes', notice_start: d0, last_payment: e, last_class: c.wanted_last && c.wanted_last > e ? c.wanted_last : e, staff_note: addNote(c.staff_note, `Email received ${fmtD(d0)} (${by}).`) });
        await load(['cancellations']); const nc = S.cancellations.find(x => x.id === c.id), sr = S.sign_requests.find(x => x.record_id === c.id && x.status === 'open'); if (sr) await DB.update('sign_requests', sr.id, { lines: cxLines(nc) });
        if (ask) await queue('cancel_ask', fam(c.family_id), cxVars(nc), 'cancel_ask:' + c.id); }
      if (a === 'lastpay') { if (!dt) return toast('Choose the new last payment date.'); await DB.update('cancellations', c.id, { last_payment: dt, staff_note: addNote(c.staff_note, `Last payment changed from ${fmtD(c.last_payment)} to ${fmtD(dt)} by ${by} (${dShort()}).`) }); }
      if (a === 'resend') await cxSend(c, true);
      if (a === 'saved' || a === 'withdrawn') {
        await DB.update('cancellations', c.id, a === 'saved' ? { status: 'saved', saved_offer: `kept by ${by}` } : { status: 'withdrawn' });
        for (const sr of S.sign_requests.filter(x => x.record_id === c.id && x.status === 'open')) await DB.update('sign_requests', sr.id, { status: 'void' });
        await load(['cancellations']); await studentsBack(c.student_ids);
        if (c.efc_done_at && may('today.tasks')) await DB.insert('tasks', { title: `Take cancellation ${c.ref} (${fname(fam(c.family_id))}) off in EFC: they are staying`, due: today() });
      }
      audit('cancel_' + a, { ref: c.ref, by }); await refresh();
    }, { efc: 'Done in EFC', complaint: 'Saved', email: 'Notice started', lastpay: 'Last payment changed', resend: resent('cancel_sign'), saved: 'Saved: they are staying', withdrawn: 'Withdrawn' }[a]);
  },
  'sr-view': d => {
    const r = S.sign_requests.find(x => x.id === d.id); if (!r) return;
    const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to see the signed copy');
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(r.title)}</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:720px;margin:30px auto;padding:0 16px;color:#1f1830}h1{font-size:22px}table{border-collapse:collapse;width:100%}th{text-align:left;color:#666;font-weight:600;padding:6px 12px 6px 0;width:38%;vertical-align:top}td{padding:6px 0}.t{background:#f6f1fd;border-radius:10px;padding:12px 14px;white-space:pre-wrap;margin:16px 0}img{max-width:320px;border-bottom:1px solid #999}</style>
      <img src="${location.origin}${location.pathname.replace(/[^/]*$/, '')}img/logo.png" alt="" style="height:54px;border:0"><h1>${esc(r.title)}</h1><table>${(r.lines || []).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table><div class="t">${esc(r.terms)}</div>
      <p>Signed by <b>${esc(r.signed_name)}</b> on ${esc(new Date(r.signed_at).toLocaleString('en-AU', { dateStyle: 'long', timeStyle: 'short' }))}</p>${r.signature ? `<img src="${esc(r.signature)}" alt="Signature">` : ''}<p><button onclick="print()">Print or save as PDF</button></p>`);
    w.document.close();
  },
  'cert-view': d => {
    const h = S.holds.find(x => x.id === d.id); if (!h || !h.cert_file) return;
    if (/^data:application\/pdf/.test(h.cert_file)) { fetch(h.cert_file).then(r => r.blob()).then(b => window.open(URL.createObjectURL(b), '_blank')); return; }
    modal('Medical certificate: ' + h.ref, `<img src="${esc(h.cert_file)}" alt="Medical certificate" style="width:100%;border-radius:10px">`, { wide: true });
  },
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset && el.dataset.hf && UI.hf) {
    UI.hf.v[el.dataset.hf] = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.hf === 'q') { const r = $('#hfRes'); if (r) r.innerHTML = hfResults(el.value); }
  }
  if (el.dataset && el.dataset.input === 'ls') { const k = el.dataset.k; (UI.ls[k] || (UI.ls[k] = {})).q = el.value; clearTimeout(UI.lsT); UI.lsT = setTimeout(() => { UI.keepScroll = true; draw(); }, 250); }
  if (el.dataset && el.dataset.input === 'hlw') { const p = $('#hl_wd'); if (p) p.textContent = 'New return date and billing restart: ' + fmtLong(addDays(el.dataset.end, 7 * Number(el.value))); }
});
document.addEventListener('change', e => { const el = e.target; if (el.dataset && el.dataset.hf && UI.hf && el.hasAttribute('data-re')) { UI.hf.v[el.dataset.hf] = el.type === 'checkbox' ? el.checked : el.value; hfRender(); } });
UI.ls = {};

// ---------- timed messages for holds and cancellations (from the sweep; each one once) ----------
async function holdCxTick() {
  const t = today();
  // students on hold while a hold runs, back to active when it ends
  const touched = new Set(); S.holds.filter(h => HOLD_LIVE.includes(h.status) || h.status === 'done').forEach(h => h.student_ids.forEach(id => touched.add(id)));
  for (const id of touched) { const s = S._students[id]; if (!s) continue; const on = holdOn(id, t);
    if (on && s.status === 'active') { await DB.update('students', id, { status: 'hold' }); const m = membership(id); if (m && m.status === 'active') await DB.update('memberships', m.id, { status: 'hold' }); }
    if (!on && s.status === 'hold') { await DB.update('students', id, { status: 'active' }); const m = membership(id); if (m && m.status === 'hold') await DB.update('memberships', m.id, { status: 'active' }); } }
  for (const h of S.holds) {
    if (!HOLD_LIVE.includes(h.status) || !h.start_date) continue;
    const f = fam(h.family_id), v = holdVars(h), len = (parse(h.end_date) - parse(h.start_date)) / 864e5;
    if (!h.extends && h.start_date <= t && h.start_date >= addDays(t, -3) && h.end_date > t) await queue('hold_start', f, v, 'hold_start:' + h.id);
    if (len >= 28 && t >= addDays(h.start_date, Math.floor(len / 2)) && t < addDays(h.end_date, -5)) await queue('hold_mid', f, v, 'hold_mid:' + h.id);
    if (addDays(h.end_date, -5) <= t && h.end_date > t && !h.extended_by) await queue('hold_back', f, v, 'hold_back:' + h.id);
    const sr = S.sign_requests.find(x => x.record_id === h.id && x.status === 'open');
    if (h.status === 'sent' && sr && sr.created_at && addDays(sr.created_at.slice(0, 10), 3) <= t && addDays(sr.created_at.slice(0, 10), 30) >= t) await queue('hold_remind', f, Object.assign(v, { link: signUrl(sr.token) }), 'hold_remind:' + h.id);
    if (signedOf(h)) await queue('hold_staff_signed', f, v, 'hold_staff_signed:' + h.id);
  }
  for (const c of S.cancellations) {
    const f = fam(c.family_id), R = cxR(c.reason) || {};
    if (c.status === 'awaiting') await queue('cancel_ask', f, cxVars(c), 'cancel_ask:' + c.id); // they signed, so the owner can decide now
    if (['sent', 'signed'].includes(c.status) && c.notice_start && !c.complaint && CX_CHECKIN[R.k] && addDays(c.notice_start, 10) <= t && addDays(c.last_class, -3) >= t) await queue('cancel_checkin', f, cxVars(c), 'cancel_checkin:' + c.id);
    if (c.status === 'done' && c.last_class && !c.complaint && R.k !== 'unhappy' && !kids(f.id).some(s => ['active', 'trial'].includes(s.status))) {
      if (addDays(c.last_class, 60) <= t && addDays(c.last_class, 74) >= t) await queue('cancel_wb60', f, cxVars(c), 'cancel_wb60:' + c.id);
      if (addDays(c.last_class, 180) <= t && addDays(c.last_class, 194) >= t) await queue('cancel_wb180', f, cxVars(c), 'cancel_wb180:' + c.id);
    }
  }
}

DB.auth.on(ev => { if (ev === 'SIGNED_IN' && !S.me) start(); if (ev === 'SIGNED_OUT') location.reload(); });
// ======================================================================
/* 22 Dec 2026 (Mark): Texts & emails, and Workflows.
   Texts & emails: every message the hub can send, by section, texts and emails on their own tabs. All start switched off.
   See the exact wording, approve it (owners only), switch it on (owners only), and one master switch for sending.
   Workflows: a GHL-style map of each section (what starts it, the wait, each text or email in order), and owners and admins
   build their own: pick the section, what starts it, then add steps (wait so many days, then a text or an email).
   The database enforces the rules too (0026): only owners approve or switch on, new wording needs approving again,
   and an automatic message is only ever queued when its automation is approved and on. */

ICON.workflows = '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="12" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8.5 6h3a3 3 0 0 1 3 3v.5M8.5 18h3a3 3 0 0 0 3-3v-.5"/>';
const isOwner = () => !!(S.me && S.me.role === 'owner');
const SECTIONS = [['pass', 'Class passes'], ['hold', 'Holds'], ['cancel', 'Cancellations'], ['change', 'Plan changes'], ['makeup', 'Make-ups'],
  ['care', 'Keep in touch'], ['events', 'Events'], ['parents', 'Parent links']];
const secName = k => (SECTIONS.find(x => x[0] === k) || [k, k])[1];
// what can start a workflow, by section. Each fires a set number of days before or after the moment named.
const TRIGGERS = {
  pass: [['pass_start', 'after a class pass starts', 'class pass starts'], ['pass_end_nojoin', "after a class pass ends and they haven't joined", "class pass ends and they haven't joined"]],
  hold: [['hold_start', 'after a hold starts', 'hold starts'], ['hold_end', 'before a hold ends', 'hold ends']],
  cancel: [['cancel_last_before', 'before their last class', 'last class'], ['cancel_last_after', 'after their last class', 'last class']],
  makeup: [['makeup_expiry', 'before a make-up credit runs out', 'make-up credit runs out']],
  care: [['joined', 'after a family joins', 'family joins'], ['away', 'after a child last came to class', ''], ['birthday', "before a child's birthday", "child's birthday"]],
  events: [['event_booked', 'after a family books an event', 'event booking'], ['event_before', "before an event they're in", 'event'], ['event_after', 'after an event they were in', 'event']]
};
const TRIG = Object.fromEntries(Object.values(TRIGGERS).flat().map(x => [x[0], x]));
function trigText(trig, days) {
  const t = TRIG[trig]; if (!t) return '';
  const n = Math.max(0, +days || 0);
  if (trig === 'away') return `When a child hasn't been to class for ${n || 1} day${n === 1 ? '' : 's'}`;
  if (!n) return `On the day of the ${t[2]}`;
  return `${n} day${n === 1 ? '' : 's'} ${t[1]}`;
}
const trigFirst = trig => { const t = TRIG[trig]; return t ? (trig === 'away' ? 'A child stops coming to class' : 'Starts: ' + t[1].replace(/^(after|before) (a |their )?/, '').replace(/^./, c => c.toUpperCase())) : ''; };
Object.assign(SAMPLE, { event: 'End of Year Concert', event_date: 'Saturday 12 December 2026' });
const wfOf = id => (S.workflows || []).find(w => w.id === id) || null;
const modeChip = a => a.mode === 'send' ? chip('On', 'ok') : a.mode === 'record' ? chip('Record only') : chip('Off');
const apprChip = a => a.approved_at ? chip('Approved ' + fmtD(a.approved_at.slice(0, 10)), 'ok') : chip('Not approved', 'warn');
const whenText = a => a.custom ? trigText(a.trigger, a.trigger_days) : a.description;

(function css() {
  const st = document.createElement('style');
  st.textContent = `.ap-master{margin-bottom:14px}.ap-stats{display:flex;flex-wrap:wrap;gap:18px;margin-top:12px;font-size:14px;color:var(--ink-3)}.ap-stats b{color:var(--ink);font-size:18px}
  .ap-grp{background:var(--panel);border:1px solid var(--line);border-radius:14px;margin:0 0 12px;overflow:hidden}
  .ap-grp>h3{margin:0;padding:11px 16px;font-size:15px;display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--panel-2)}
  .ap-row{display:flex;gap:12px;align-items:center;padding:11px 16px;border-top:1px solid var(--line);cursor:pointer}.ap-row:hover{background:var(--panel-2)}
  .ap-row .t{flex:1;min-width:0}.ap-row .n{font-weight:600}.ap-row .w{font-size:12.5px;color:var(--ink-3);margin-top:2px}.ap-row .p{font-size:12.5px;color:var(--ink-3);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ap-sw{position:relative;width:42px;height:24px;flex:none;display:inline-block;border:0;padding:0;background:none;cursor:pointer}.ap-sw:disabled{cursor:not-allowed}.ap-sw i{position:absolute;inset:0;border-radius:24px;background:var(--line-2);transition:.15s}
  .ap-sw i:before{content:"";position:absolute;width:18px;height:18px;left:3px;top:3px;border-radius:50%;background:#fff;transition:.15s;box-shadow:0 1px 2px rgba(0,0,0,.2)}
  .ap-sw.on i{background:#2e9b57}.ap-sw.on i:before{transform:translateX(18px)}.ap-sw:disabled i{opacity:.5}
  .wf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
  .wf{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px 16px}.wf h3{margin:0 0 2px}
  .wf-flow{margin-top:12px;display:flex;flex-direction:column;align-items:stretch}
  .wf-node{border:1px solid var(--line);border-radius:10px;padding:8px 11px;background:var(--panel);font-size:13.5px;cursor:pointer;position:relative}
  .wf-node:hover{border-color:var(--brand)}.wf-node.trig{background:var(--brand-soft);border-color:var(--line-2);cursor:default;font-weight:600}
  .wf-node.wait{background:var(--panel-2);border-style:dashed;cursor:default;color:var(--ink-3);font-size:12.5px;align-self:center;padding:4px 12px;border-radius:20px}
  .wf-node .k{font-size:12px;color:var(--ink-3)}
  .wf-node .r{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:2px}
  .wf-line{width:2px;height:14px;background:var(--line-2);align-self:center}
  .wf-add{margin-top:10px}`;
  document.head.appendChild(st);
})();

// ---------- Texts & emails ----------
SCREENS.automations = () => {
  const ch = UI.apTab || 'sms', sending = !!(S.ghl && S.ghl.send_on), all = S.automations;
  const stat = c => { const l = all.filter(a => a.channel === c); return `<div><b>${l.filter(a => a.mode === 'send').length}</b> of ${l.length} ${c === 'sms' ? 'texts' : 'emails'} on · ${l.filter(a => a.approved_at).length} approved</div>`; };
  const master = `<section class="card ap-master"><div class="row between" style="gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:240px"><h2 style="margin:0">Sending ${sending ? chip('On', 'ok') : chip('Off', 'warn')}</h2>
    <p class="muted small" style="margin:4px 0 0">${sending ? 'Messages switched on go to families between 8am and 8pm, and family emails you start go out. Everything else is kept on record only.' : 'Nothing goes to families on its own: no automatic texts or emails, no family email sends, no daily email. Messages are still prepared and kept on record, so you can see what would have gone. Replying to a family yourself still works.'}</p></div>
    ${may('automations.sending') ? `<button class="btn ${sending ? '' : 'pri'}" data-act="ghl-send-on" data-v="${sending ? '' : '1'}">${sending ? 'Switch sending off' : 'Switch sending on'}</button>` : '<span class="muted small">Your permissions don\'t include this switch.</span>'}</div>
    <div class="ap-stats">${stat('sms')}${stat('email')}</div></section>`;
  const tabs = `<div class="row between" style="margin:4px 0 12px;flex-wrap:wrap;gap:8px"><div class="tabs" style="margin:0">${[['sms', 'Texts'], ['email', 'Emails']].map(([k, l]) => `<button data-act="ap-tab" data-v="${k}" class="${ch === k ? 'on' : ''}">${l} (${all.filter(a => a.channel === k).length})</button>`).join('')}</div>
    <a class="btn" href="#/workflows">${icon('automations')} Workflows map</a></div>`;
  const groups = SECTIONS.map(([k, l]) => {
    const list = all.filter(a => a.channel === ch && a.flow === k);
    if (!list.length && !TRIGGERS[k]) return '';
    return `<div class="ap-grp"><h3><span>${esc(l)} <span class="muted small" style="font-weight:400">${list.filter(a => a.mode === 'send').length} of ${list.length} on</span></span>
      ${may('workflows.list') && TRIGGERS[k] ? `<button class="btn sm" data-act="wf-new" data-flow="${k}" data-ch="${ch}">${icon('plus')} New ${ch === 'sms' ? 'text' : 'email'}</button>` : ''}</h3>
      ${list.length ? list.map(apRow).join('') : `<div class="ap-row" style="cursor:default"><span class="muted small">No ${ch === 'sms' ? 'texts' : 'emails'} here yet.</span></div>`}</div>`;
  }).join('');
  return head('Texts & emails', 'Every text and email the hub can send, by section. All of them start switched off. Tap one to read the exact wording, approve it, and switch it on.') + master + tabs + groups;
};
function apRow(a) {
  const wf = a.workflow && wfOf(a.workflow), canOn = may('automations.approve') && a.approved_at;
  const prev = render(a.subject ? a.subject + ': ' + a.body : a.body, SAMPLE).replace(/\s+/g, ' ');
  return `<div class="ap-row" data-act="auto-edit" data-k="${esc(a.key)}"><div class="t"><div class="n">${esc(a.name)} ${a.audience === 'staff' ? '<span class="chip">To staff</span>' : a.marketing === false ? '' : '<span class="chip">Marketing</span>'} ${wf ? `<span class="chip">${esc(wf.name)}</span>` : a.custom ? '<span class="chip">Built in the hub</span>' : ''}</div>
    <div class="w">${esc(whenText(a))}</div><div class="p">${esc(prev.slice(0, 180))}</div></div>
    <div class="row" style="gap:8px;flex:none">${apprChip(a)} ${modeChip(a)}
    <button type="button" class="ap-sw ${a.mode === 'send' ? 'on' : ''}" role="switch" aria-checked="${a.mode === 'send'}" aria-label="Switch ${esc(a.name)} on or off" title="${a.approved_at ? (may('automations.approve') ? 'Switch on or off' : 'Your permissions don\'t include switching messages on') : 'Approve the wording first'}" data-act="ap-sw" data-k="${esc(a.key)}" ${a.mode === 'send' ? (may(NEED['ap-sw']) ? '' : 'disabled') : (canOn ? '' : 'disabled')}><i></i></button></div></div>`;
}

// the message editor (replaces the old one): wording, preview, when it sends, approve, on/off
function autoForm(a) {
  if (!a) return;
  const ed = may('automations.wording'), appr = may('automations.approve'), ro = ed ? '' : 'readonly', wf = a.workflow && wfOf(a.workflow);
  const vars = Object.keys(SAMPLE).map(k => `<code>{${k}}</code>`).join(' ');
  modal(a.name, `<form class="form" data-form="auto" data-k="${esc(a.key)}">
    <div class="full row" style="gap:8px;flex-wrap:wrap">${chip(a.channel === 'sms' ? 'Text' : 'Email', 'brand')} ${chip(secName(a.flow))} ${a.audience === 'staff' ? chip('To staff') : chip('To the family')} ${wf ? chip('Workflow: ' + wf.name) : ''} ${apprChip(a)} ${modeChip(a)}</div>
    <p class="full small" style="margin:0"><b>When it sends:</b> ${esc(whenText(a))}</p>
    ${a.custom ? field('Name', inp('name', a.name, 'text', ro + ' required')) + field(a.trigger === 'away' ? 'Days away from class' : 'Days', inp('trigger_days', a.trigger_days, 'number', ro + ' min="0" max="400"')) : ''}
    ${a.channel === 'email' ? field('Subject', inp('subject', a.subject, 'text', ro + ' data-preview'), 'full') : ''}
    ${a.audience === 'staff' ? '' : `<label class="check full"><input type="checkbox" name="marketing" data-preview ${a.marketing === false ? '' : 'checked'} ${ed && appr ? '' : 'disabled'}> <span>This is marketing <span class="muted small">(news, offers, reminders to come back). It gets ${a.channel === 'sms' ? '"Reply STOP to opt out"' : 'an unsubscribe link'} and never goes to families who opted out. Untick only for messages about something they already have, like a booking or a hold.</span></span></label>`}
    ${field(a.channel === 'sms' ? 'Text' : 'Email', `<textarea name="body" rows="10" ${ro} data-preview style="min-height:${a.channel === 'sms' ? 120 : 260}px">${esc(a.body)}</textarea>`, 'full')}
    <p class="muted small full">Fill-ins: ${vars}</p>
    ${!DB.demo ? `<div class="full"><button type="button" class="btn sm" data-act="ai-wording" data-k="${esc(a.key)}">Ask Claude for better wording</button><div id="aiOpts"></div></div>` : ''}
    <div class="full"><h3>Exactly what the family gets (Sample family)</h3><div class="card flat msg" style="margin-top:6px" id="autoPrev"></div></div>
    ${ed || appr ? `<div class="full row" style="flex-wrap:wrap;gap:8px"><button class="btn pri">Save wording</button>
      ${appr && !a.approved_at ? `<button type="button" class="btn" data-act="auto-approve" data-k="${esc(a.key)}">Approve as is</button>` : ''}
      ${appr && a.approved_at && a.mode !== 'send' ? `<button type="button" class="btn" data-act="auto-mode" data-k="${esc(a.key)}" data-v="send">Switch on</button>` : ''}
      ${a.mode === 'send' ? `<button type="button" class="btn" data-act="auto-mode" data-k="${esc(a.key)}" data-v="record">Switch off</button>` : ''}
      ${a.custom ? `<button type="button" class="btn" style="margin-left:auto" data-act="wf-step-del" data-k="${esc(a.key)}">Delete</button>` : ''}</div>
      <p class="muted small full">${appr ? 'Saving new wording or timing clears the approval: approve it again before it can send.' : 'An owner approves the wording and switches it on. Saving new wording clears any approval.'}</p>` : ''}
    ${linkCheck(a)}</form>`, { wide: true, nofocus: true });
  autoPreview();
}
// list every link in the wording so it can be checked before approving
function linkCheck(a) {
  const out = render((a.subject || '') + ' ' + a.body, SAMPLE), links = out.match(/https?:\/\/[^\s)]+/g) || [];
  const fills = ((a.subject || '') + ' ' + a.body).match(/\{(link|app)\}/g) || [];
  if (!links.length && !fills.length) return '';
  return `<div class="full muted small"><b>Links in this message:</b> ${fills.length ? 'the family\'s own link is filled in when it sends ({link} or {app}). ' : ''}${links.filter(l => !/hub\.example|abc123/.test(l)).map(l => `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(l)}</a>`).join(' · ')}</div>`;
}
FORMS.auto = async (f, v) => {
  const a = S._auto[f.dataset.k];
  if (a.channel === 'sms' && hasEmoji(v.body)) { toast('Remove the emoji first: texts must not have emoji'); return; }
  const patch = { subject: blank(v.subject), body: v.body };
  if (may('automations.approve') && a.audience !== 'staff') patch.marketing = !!v.marketing;
  if (a.custom) { patch.name = v.name || a.name; patch.trigger_days = Math.max(0, parseInt(v.trigger_days, 10) || 0); }
  const changed = patch.body !== a.body || (patch.subject || null) !== (a.subject || null) || (a.custom && patch.trigger_days !== a.trigger_days);
  if (changed) { patch.approved_at = null; patch.approved_by = null; if (a.mode === 'send') patch.mode = 'record'; }
  await DB.update('automations', { key: a.key }, patch); audit('automation_edit', { key: a.key });
  closeModal(); await refresh(['automations']); toast(changed ? 'Saved. It needs approving again before it can send.' : 'Saved');
};
Object.assign(ACT, {
  'ap-tab': d => { UI.apTab = d.v; draw(); },
  'ap-sw': (d, el) => ACT['auto-mode']({ k: d.k, v: el.classList.contains('on') ? 'record' : 'send' }),
  'auto-approve': d => guard(async () => {
    await DB.update('automations', { key: d.k }, { approved_by: S.me.id, approved_at: new Date().toISOString() });
    audit('automation_approved', { key: d.k }); closeModal(); await refresh(['automations', 'workflows']);
  }, 'Approved. Switch it on when you want it to send.'),
  'auto-mode': d => guard(async () => {
    const a = S._auto[d.k];
    if (d.v === 'send' && !a.approved_at) { toast('Approve the wording first'); draw(); return; }
    if (d.v === 'send' && !may('automations.approve')) { toast(NO_PERM); draw(); return; }
    await DB.update('automations', { key: d.k }, { mode: d.v }); audit('automation_mode', { key: d.k, mode: d.v });
    closeModal(); await refresh(['automations']);
    if (d.v === 'send' && !(S.ghl && S.ghl.send_on)) toast('Switched on. Sending is still off overall, so it is only recorded until an owner switches sending on.');
  }),
  'wf-step-del': d => guard(async () => {
    const a = S._auto[d.k]; if (!a || !a.custom) return;
    if (!confirm(`Delete "${a.name}"? Messages it already recorded stay in the history.`)) return;
    if (S.outbox.some(o => o.automation === a.key)) await DB.update('automations', { key: a.key }, { mode: 'off', flow: 'archived' });
    else await DB.del('automations', { key: a.key });
    audit('automation_delete', { key: a.key }); closeModal(); await refresh(['automations', 'workflows']);
  }, 'Deleted')
});

// ---------- Workflows ----------
SCREENS.workflows = () => {
  const built = SECTIONS.map(([k, l]) => {
    const list = S.automations.filter(a => a.flow === k && !a.custom);
    if (!list.length) return '';
    return `<article class="wf"><h3>${esc(l)}</h3><p class="muted small" style="margin:0">Built into the hub. Each message has its own moment.</p><div class="wf-flow">
      ${list.map((a, i) => `${i ? '<div class="wf-line"></div>' : ''}<div class="wf-node" data-act="auto-edit" data-k="${esc(a.key)}"><div class="k">${esc(a.description.replace(/^Sent /, '').replace(/\.$/, ''))}</div><div class="r"><span>${a.channel === 'sms' ? 'Text' : 'Email'}${a.audience === 'staff' ? ' to staff' : ''}: <b>${esc(a.name)}</b></span><span>${modeChip(a)}</span></div></div>`).join('')}
    </div></article>`;
  }).join('');
  const mine = (S.workflows || []).map(w => {
    const steps = S.automations.filter(a => a.workflow === w.id && a.flow !== 'archived').sort((a, b) => (TRIG[w.trigger] && TRIG[w.trigger][1].startsWith('before') ? b.trigger_days - a.trigger_days : a.trigger_days - b.trigger_days));
    let prev = null;
    return `<article class="wf"><div class="row between"><h3>${esc(w.name)}</h3>${may('workflows.list') ? `<button class="btn sm" data-act="wf-edit" data-id="${w.id}">Edit</button>` : ''}</div><p class="muted small" style="margin:0">${esc(secName(w.flow))}${w.notes ? ' · ' + esc(w.notes) : ''}</p>
      <div class="wf-flow"><div class="wf-node trig">${esc(trigFirst(w.trigger))}</div>
      ${steps.map(a => { const gap = prev == null ? a.trigger_days : Math.abs(a.trigger_days - prev); prev = a.trigger_days;
        return `<div class="wf-line"></div><div class="wf-node wait">${esc(trigText(a.trigger || w.trigger, a.trigger_days))}</div><div class="wf-line"></div>
        <div class="wf-node" data-act="auto-edit" data-k="${esc(a.key)}"><div class="r"><span>${a.channel === 'sms' ? 'Text' : 'Email'}: <b>${esc(a.name)}</b></span><span>${apprChip(a)} ${modeChip(a)}</span></div></div>`; }).join('')}
      </div>${may('workflows.list') ? `<div class="row wf-add" style="gap:8px"><button class="btn sm" data-act="wf-step" data-id="${w.id}" data-ch="sms">${icon('plus')} Text</button><button class="btn sm" data-act="wf-step" data-id="${w.id}" data-ch="email">${icon('plus')} Email</button></div>` : ''}</article>`;
  }).join('');
  return head('Workflows', 'How each part of the hub talks to families: what starts it, the wait, and each text or email in order. Build your own below. Everything here follows Texts & emails: nothing sends until it is approved and switched on.',
    `<a class="btn" href="#/automations">Texts & emails</a>${!DB.demo ? `<button class="btn" data-act="ai-wf">Suggest workflows</button>` : ''}${may('workflows.list') ? `<button class="btn pri" data-act="wf-new">${icon('plus')} New workflow</button>` : ''}`) +
    `<h2 style="margin-top:6px">Your workflows</h2>${mine ? `<div class="wf-grid">${mine}</div>` : `<div class="card"><p class="empty" style="margin:0">None yet. ${may('workflows.list') ? 'Press New workflow: pick a section, what starts it, then add texts and emails with a wait before each.' : ''}</p></div>`}
    <h2 style="margin-top:22px">Built into the hub</h2><div class="wf-grid">${built}</div>`;
};
function wfForm(w, flow, ch) {
  w = w || {}; flow = w.flow || flow || 'care';
  const secs = SECTIONS.filter(([k]) => TRIGGERS[k]);
  modal(w.id ? 'Edit workflow' : 'New workflow', `<form class="form" data-form="wf" data-id="${w.id || ''}" data-ch="${ch || ''}">
    ${field('Name', inp('name', w.name || '', 'text', 'required placeholder="e.g. Class pass follow-up"'), 'full')}
    ${field('Section', `<select name="flow" data-act="wf-flow-pick" ${w.id ? 'disabled' : ''}>${secs.map(([k, l]) => opt(k, l, flow)).join('')}</select>`)}
    ${field('What starts it', `<select name="trigger" id="wfTrig" ${w.id ? 'disabled' : ''}>${TRIGGERS[flow].map(([k, l, n]) => opt(k, k === 'away' ? 'A child stops coming to class' : (n.charAt(0).toUpperCase() + n.slice(1)), w.trigger)).join('')}</select>`)}
    ${field('Notes (optional)', inp('notes', w.notes || ''), 'full')}
    ${!w.id ? `<p class="muted small full">Next you add the steps: a wait, then a text or an email, as many as you like. Each starts switched off until an owner approves it.</p>` : ''}
    <div class="full row" style="gap:8px"><button class="btn pri">${w.id ? 'Save' : 'Create and add the first step'}</button>${w.id ? `<button type="button" class="btn" style="margin-left:auto" data-act="wf-del" data-id="${w.id}">Delete workflow</button>` : ''}</div></form>`);
}
function stepForm(w, ch) {
  const before = TRIG[w.trigger] && TRIG[w.trigger][1].startsWith('before');
  modal(`Add a ${ch === 'sms' ? 'text' : 'email'} to ${w.name}`, `<form class="form" data-form="wf-step" data-id="${w.id}" data-ch="${ch}">
    ${field('Name', inp('name', '', 'text', `required placeholder="e.g. ${ch === 'sms' ? 'Day 3 check-in' : 'Welcome email'}"`), 'full')}
    ${field(w.trigger === 'away' ? 'Days away from class' : `Days ${before ? 'before' : 'after'}`, inp('trigger_days', w.trigger === 'away' ? 14 : before ? 7 : 3, 'number', 'min="0" max="400" required'))}
    <p class="muted small" style="align-self:end">${esc(TRIG[w.trigger] ? (w.trigger === 'away' ? 'Sends once per absence.' : 'Sends once per ' + TRIG[w.trigger][2] + '.') : '')}</p>
    ${ch === 'email' ? field('Subject', inp('subject', '', 'text', 'required'), 'full') : ''}
    ${field(ch === 'sms' ? 'Text' : 'Email', `<textarea name="body" rows="7" required placeholder="Hi {parent}, ..."></textarea>`, 'full')}
    <p class="muted small full">Fill-ins: ${Object.keys(SAMPLE).map(k => `<code>{${k}}</code>`).join(' ')}${ch === 'sms' ? '. No emoji in texts.' : ''}</p>
    <div class="full"><button class="btn pri">Add step (switched off)</button></div></form>`, { wide: true });
}
Object.assign(ACT, {
  'wf-new': d => wfForm(null, d.flow, d.ch),
  'wf-edit': d => wfForm(wfOf(d.id)),
  'wf-flow-pick': (d, el) => { const s = $('#wfTrig'); if (s) s.innerHTML = TRIGGERS[el.value].map(([k, l, n]) => opt(k, k === 'away' ? 'A child stops coming to class' : (n.charAt(0).toUpperCase() + n.slice(1)))).join(''); },
  'wf-step': d => stepForm(wfOf(d.id), d.ch),
  'wf-del': d => guard(async () => {
    const w = wfOf(d.id); if (!w || !confirm(`Delete the workflow "${w.name}" and its steps?`)) return;
    for (const a of S.automations.filter(a => a.workflow === w.id)) {
      if (S.outbox.some(o => o.automation === a.key)) await DB.update('automations', { key: a.key }, { mode: 'off', flow: 'archived', workflow: null });
      else await DB.del('automations', { key: a.key });
    }
    await DB.del('workflows', { id: w.id }); audit('workflow_delete', { id: w.id, name: w.name }); closeModal(); await refresh(['automations', 'workflows']);
  }, 'Workflow deleted')
});
document.addEventListener('change', e => { if (e.target.matches('[data-act=wf-flow-pick]')) ACT['wf-flow-pick']({}, e.target); });
FORMS.wf = async (f, v) => {
  if (f.dataset.id) { await DB.update('workflows', { id: f.dataset.id }, { name: v.name, notes: blank(v.notes) }); closeModal(); await refresh(['workflows']); toast('Saved'); return; }
  const [w] = [].concat(await DB.insert('workflows', { name: v.name, flow: v.flow, trigger: v.trigger, notes: blank(v.notes), created_by: S.me.id }));
  audit('workflow_new', { id: w.id, name: w.name }); closeModal(); await refresh(['workflows']);
  if (f.dataset.ch) stepForm(wfOf(w.id), f.dataset.ch); else goTo('#/workflows');
};
FORMS['wf-step'] = async (f, v) => {
  const w = wfOf(f.dataset.id), ch = f.dataset.ch;
  if (ch === 'sms' && hasEmoji(v.body)) { toast('Remove the emoji first: texts must not have emoji'); return; }
  const key = 'wf_' + Math.random().toString(36).slice(2, 10);
  const max = S.automations.reduce((m, a) => Math.max(m, a.sort || 0), 0);
  await DB.insert('automations', { key, flow: w.flow, name: v.name, description: 'Workflow: ' + w.name, channel: ch, audience: 'family', mode: 'record', subject: ch === 'email' ? v.subject : null,
    body: v.body, sort: max + 1, custom: true, workflow: w.id, trigger: w.trigger, trigger_days: Math.max(0, parseInt(v.trigger_days, 10) || 0), created_by: S.me.id });
  audit('workflow_step', { workflow: w.id, key }); closeModal(); await refresh(['automations', 'workflows']);
  toast('Added, switched off. An owner approves it and switches it on.');
};


Object.assign(ACT, {
  'rec-open': d => modal('Recommend to the owner', `<form class="form" data-form="rec" data-k="${d.k}" data-id="${d.id}">${field('Your recommendation', `<select name="rec">${opt('approve', d.k === 'hold' ? 'Approve the hold as asked' : 'Approve the early stop')}${opt('change', d.k === 'hold' ? 'Approve with different dates' : 'Hold them to the full notice')}${opt('decline', d.k === 'hold' ? 'Decline' : 'Talk to the family first')}</select>`, 'full')}
    ${field('Why (the owner sees this)', '<textarea name="why" rows="4" required></textarea>', 'full')}<div class="full"><button class="btn pri">Send to the owner</button></div><p class="muted small full">It goes on the record and on the owners' to-do list. The owner makes the final call.</p></form>`)
});
FORMS.rec = async (f, v) => {
  const kind = f.dataset.k, id = f.dataset.id, rec = f.rec.options[f.rec.selectedIndex].text, line = `Recommended by ${meFirst()} (${dShort()}): ${rec}. ${v.why}`;
  const r = kind === 'hold' ? S.holds.find(x => x.id === id) : S.cancellations.find(x => x.id === id); if (!r) return;
  await DB.update(kind === 'hold' ? 'holds' : 'cancellations', id, { staff_note: addNote(r.staff_note, line) });
  for (const o of S.staff.filter(x => x.role === 'owner' && x.active)) await DB.insert('tasks', { title: `Decide ${r.ref} (${kind === 'hold' ? 'hold' : 'cancellation'}): ${meFirst()} recommends "${rec}"`, family_id: r.family_id, assigned_to: o.id, created_by: S.me.id });
  audit('recommend', { ref: r.ref, rec }); closeModal(); await refresh([kind === 'hold' ? 'holds' : 'cancellations', 'tasks']); toast('Sent to the owner');
};


// ---------- profile photos (22 Dec 2026, Mark): students and staff; private, staff only ----------
// Shrunk to 480px on the device before upload. Shown as the avatar on the family page, roll, kiosk, lists and the staff list.
// A child marked "no photos" can still have a photo here: it's for staff to recognise them, never published.
const PH = { url: {}, want: new Set(), busy: false };
const avS = (s, size) => s && s.photo && may('families.photos:read') ? `<span class="av ph ${size || ''}" data-ph="${esc(s.photo)}" style="${PH.url[s.photo] ? `background-image:url('${PH.url[s.photo]}')` : ''}">${PH.url[s.photo] ? '' : esc(s.first ? initials(s) : '?')}</span>` : `<span class="av">${esc(s && s.first ? initials(s) : '?')}</span>`;
async function photoHydrate() {
  learnPics(); obsLoad(); gvPlay();
  const els = [...document.querySelectorAll('[data-ph]')]; if (!els.length) return;
  const need = [...new Set(els.map(e => e.dataset.ph).filter(p => !PH.url[p]))];
  if (need.length && !PH.busy) { PH.busy = true; try { Object.assign(PH.url, await DB.photoUrls(need)); } catch (e) { console.error('photos', e); } PH.busy = false; }
  els.forEach(e => { const u = PH.url[e.dataset.ph]; if (u && !e.style.backgroundImage) { e.style.backgroundImage = `url('${u}')`; e.textContent = ''; } });
}
new MutationObserver(() => { clearTimeout(PH.t); PH.t = setTimeout(photoHydrate, 60); }).observe(document.documentElement, { childList: true, subtree: true });
// max: the longest side. cap: the biggest file, in bytes; quality, then size, drop until it fits.
function shrink(file, max = 480, cap = Infinity) {
  return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(file);
    const go = (side, q) => { const k = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => { if (b && b.size > cap && side > 300) return q > 0.6 ? go(side, q - 0.12) : go(side * 0.8, 0.75); URL.revokeObjectURL(u); b ? res(b) : rej(new Error('Could not read that photo')); }, 'image/jpeg', q); };
    img.onload = () => go(max, 0.82);
    img.onerror = () => rej(new Error('That file is not a photo the browser can read')); img.src = u; });
}
Object.assign(ACT, {
  'photo-pick': d => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = () => { const f = i.files[0]; if (!f) return; guard(async () => {
      const row = (d.k === 'staff' ? S.staff : S.students).find(x => x.id === d.id); if (!row) return;
      const old = row.photo, blob = await shrink(f), path = `${d.k}/${d.id}-${Date.now().toString(36)}.jpg`;
      await Back.uploading(DB.photoUp(path, blob)); await DB.update(d.k, d.id, { photo: path });
      if (old && old !== path) DB.photoDel(old).catch(() => {});
      audit('photo', { kind: d.k, id: d.id }); await refresh([d.k]);
    }, 'Photo saved'); };
    i.click();
  },
  'photo-del': d => { if (!confirm('Remove this photo?')) return; guard(async () => { const row = (d.k === 'staff' ? S.staff : S.students).find(x => x.id === d.id); if (!row || !row.photo) return; await DB.photoDel(row.photo); await DB.update(d.k, d.id, { photo: null }); await refresh([d.k]); }, 'Photo removed'); }
});


Object.assign(ACT, {
  'efc-levels': (d, b) => guard(async () => {
    const m = $('#efcMsg'); b.disabled = true; let from = 0, done = 0, failed = 0, r;
    do { m.textContent = `Pulling levels from EFC… ${done ? done + ' students so far' : ''}`; r = await DB.fn('efc', { act: 'levels', from: String(from) }); if (!r.ok) { m.textContent = r.error; b.disabled = false; return; } from = r.from; done += r.done; failed += r.failed; } while (r.more);
    m.textContent = `Levels pulled for ${done} students${failed ? ` (${failed} EFC didn't answer for)` : ''}.`; b.disabled = false; await refresh(['efc_members', 'settings']);
  })
});

// ---------- Print requests (22 Dec 2026, Mark): managers ask, owners approve, ordered on Officeworks, all kept on record ----------
ICON.prints = '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>';
const PR_ST = { requested: ['Waiting on an owner', 'warn'], approved: ['Approved: to order', 'brand'], declined: ['Declined', ''], ordered: ['Ordered', 'brand'], received: ['Received', 'ok'], cancelled: ['Cancelled', ''] };
const staffNm2 = id => ((S._staff[id] || {}).name || '').split(' ')[0] || 'Someone';
SCREENS.prints = () => {
  const list = (S.print_requests || []).slice().sort((a, b) => (b.requested_at || '').localeCompare(a.requested_at || '')), tab = UI.prTab || 'open';
  const open = list.filter(x => ['requested', 'approved', 'ordered'].includes(x.status)), shown = tab === 'open' ? open : list;
  const row = x => { const [t, k] = PR_ST[x.status] || [x.status, ''];
    return `<div class="item stack-m"><span class="av">${icon('prints')}</span><div class="grow"><div class="t">${esc(x.title)} ${chip(t, k)} <span class="muted tiny">${esc(x.ref)}</span></div>
      <div class="s">${[x.qty && 'Qty ' + esc(x.qty), x.size && esc(x.size), x.needed_by && 'Needed by ' + fmtD(x.needed_by), seeBiz() && x.est_cost != null && 'About $' + Number(x.est_cost).toFixed(2)].filter(Boolean).join(' · ')}</div>
      ${x.details ? `<div class="s">${esc(x.details)}</div>` : ''}${/^https?:\/\//i.test(x.link || '') ? `<div class="s"><a href="${esc(x.link)}" target="_blank" rel="noopener">The file or design</a></div>` : ''}
      <div class="s muted">Asked by ${esc(staffNm2(x.requested_by))} ${fmtD((x.requested_at || '').slice(0, 10))}${x.decided_by ? ` · ${x.status === 'declined' ? 'Declined' : 'Approved'} by ${esc(staffNm2(x.decided_by))}${x.decision_note ? ': ' + esc(x.decision_note) : ''}` : ''}${x.ordered_at ? ` · Ordered by ${esc(staffNm2(x.ordered_by))} ${fmtD(x.ordered_at.slice(0, 10))}${x.order_no ? ' (#' + esc(x.order_no) + ')' : ''}${seeBiz() && x.cost != null ? ', $' + Number(x.cost).toFixed(2) : ''}` : ''}${x.received_at ? ' · Received ' + fmtD(x.received_at.slice(0, 10)) : ''}</div></div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${x.status === 'requested' && may('prints.approve') ? `<button class="btn sm pri" data-act="pr-decide" data-id="${x.id}" data-v="approved">Approve</button><button class="btn sm" data-act="pr-decide" data-id="${x.id}" data-v="declined">Decline</button>` : ''}
      ${x.status === 'approved' && may('prints.order') ? `<a class="btn sm" href="https://www.officeworks.com.au/" target="_blank" rel="noopener">Officeworks</a><button class="btn sm pri" data-act="pr-ordered" data-id="${x.id}">Mark ordered</button>` : ''}
      ${x.status === 'ordered' && may('prints.order') ? `<button class="btn sm" data-act="pr-recv" data-id="${x.id}">Received</button>` : ''}
      ${['requested', 'approved'].includes(x.status) && (x.requested_by === S.me.id || may('prints.approve')) ? `<button class="btn sm" data-act="pr-cancel" data-id="${x.id}">Cancel</button>` : ''}</div></div>`; };
  return head('Print requests', 'Ask for anything that needs printing. An owner approves it, then it\'s ordered on Officeworks. Every request is kept here.', may('prints.requests') ? `<button class="btn pri" data-act="pr-new">${icon('plus')} New request</button>` : '') +
    `<div class="tabs">${[['open', `Open (${open.length})`], ['all', `All (${list.length})`]].map(([k, l]) => `<button data-act="pr-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <section class="card">${shown.length ? `<div class="list">${shown.map(row).join('')}</div>` : '<p class="empty">Nothing here.</p>'}</section>`;
};
Object.assign(ACT, {
  'pr-tab': d => { UI.prTab = d.v; draw(); },
  'pr-new': () => modal('New print request', `<form class="form" data-form="pr-new">${field('What needs printing', inp('title', '', 'text', 'required placeholder="e.g. Concert programmes"'), 'full')}
    ${field('Quantity', inp('qty', '', 'text', 'placeholder="e.g. 150"'))}${field('Size and paper', inp('size', '', 'text', 'placeholder="e.g. A5, colour, double-sided"'))}
    ${field('Needed by', inp('needed_by', '', 'date'))}${seeBiz() ? field('Rough cost ($, if known)', inp('est_cost', '', 'number', 'step="0.01" min="0"')) : ''}
    ${field('Link to the file or design (Canva, Google Drive…)', inp('link', '', 'url', 'placeholder="https://"'), 'full')}${field('Anything else', '<textarea name="details" rows="3"></textarea>', 'full')}
    <div class="full"><button class="btn pri">Send to the owners</button></div></form>`, { wide: true }),
  'pr-decide': d => { const note = prompt(d.v === 'approved' ? 'Approve this request. Any note? (optional)' : 'Decline this request. Why?'); if (note === null) return;
    guard(async () => { await DB.update('print_requests', d.id, { status: d.v, decided_by: S.me.id, decided_at: new Date().toISOString(), decision_note: note || null }); audit('print_' + d.v, { id: d.id });
      const x = S.print_requests.find(r => r.id === d.id); if (x && d.v === 'approved' && x.requested_by && x.requested_by !== S.me.id) await DB.insert('tasks', { title: `Order the print: ${x.title} (${x.ref}) on Officeworks`, assigned_to: x.requested_by, created_by: S.me.id });
      await refresh(['print_requests', 'tasks']); }, d.v === 'approved' ? 'Approved' : 'Declined'); },
  'pr-ordered': d => modal('Mark as ordered', `<form class="form" data-form="pr-ordered" data-id="${d.id}">${field('Officeworks order number', inp('order_no'))}${seeBiz() ? field('Cost ($)', inp('cost', '', 'number', 'step="0.01" min="0"')) : ''}<div class="full"><button class="btn pri">Save</button></div></form>`),
  'pr-recv': d => guard(async () => { await DB.update('print_requests', d.id, { status: 'received', received_at: new Date().toISOString() }); await refresh(['print_requests']); }, 'Marked received'),
  'pr-cancel': d => { if (!confirm('Cancel this print request?')) return; guard(async () => { await DB.update('print_requests', d.id, { status: 'cancelled' }); await refresh(['print_requests']); }, 'Cancelled'); }
});
FORMS['pr-new'] = async (f, v) => {
  const [x] = [].concat(await DB.insert('print_requests', { title: v.title, qty: blank(v.qty), size: blank(v.size), needed_by: blank(v.needed_by), est_cost: v.est_cost ? Number(v.est_cost) : null, link: blank(v.link), details: blank(v.details), requested_by: S.me.id, status: 'requested', requested_at: new Date().toISOString() }));
  if (!isOwner()) for (const o of S.staff.filter(s => s.role === 'owner' && s.active)) await DB.insert('tasks', { title: `Approve a print request: ${v.title}${x && x.ref ? ' (' + x.ref + ')' : ''}`, assigned_to: o.id, created_by: S.me.id });
  audit('print_request', { title: v.title }); closeModal(); await refresh(['print_requests', 'tasks']); toast(isOwner() ? 'Saved. Approve it when you\'re ready.' : 'Sent to the owners');
};
FORMS['pr-ordered'] = async (f, v) => { await DB.update('print_requests', f.dataset.id, { status: 'ordered', ordered_by: S.me.id, ordered_at: new Date().toISOString(), order_no: blank(v.order_no), cost: v.cost ? Number(v.cost) : null }); closeModal(); await refresh(['print_requests']); toast('Marked ordered'); };


// ---------- Report a problem (30 Dec 2026, Tate): staff say what went wrong or could be better; managers reply. Never deleted, only closed. ----------
ICON.problems = '<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v3M12 13.4v.1"/>';
const PB_AREA = { classes: 'Classes and teaching', desk: 'Front desk and phones', families: 'Bookings and families', hub: 'The hub or another system', studio: 'The building or equipment', idea: 'An idea', other: 'Something else' };
const PB_ST = { new: ['New', 'warn'], looking: ['Looking into it', 'brand'], training: ['Training planned', 'brand'], fixed: ['Fixed', 'ok'], closed: ['Closed', ''] };
SCREENS.problems = () => {
  const boss = may('problems.handle:read'), all = (S.problems || []).filter(x => boss || x.by === S.me.id).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const open = all.filter(x => !['fixed', 'closed'].includes(x.status)), tab = UI.pbTab || 'open', shown = tab === 'open' ? open : all;
  const row = x => { const [l, k] = PB_ST[x.status] || [x.status, ''];
    return `<div class="item stack-m"><span class="av">${icon('problems')}</span><div class="grow"><div class="t">${esc(PB_AREA[x.area] || PB_AREA.other)} ${chip(l, k)}</div>
      <div style="white-space:pre-wrap;margin:4px 0">${esc(x.what)}</div>${x.better ? `<div class="s" style="white-space:pre-wrap"><b>Would make it better:</b> ${esc(x.better)}</div>` : ''}
      ${/^https?:\/\//i.test(x.link || '') ? `<div class="s"><a href="${esc(x.link)}" target="_blank" rel="noopener">Open the link</a></div>` : ''}
      <div class="s muted">${x.by === S.me.id ? 'You' : esc(staffNm2(x.by))}, ${fmtD(x.happened_on || iso(new Date(x.created_at)))}</div>
      ${x.reply ? `<div class="card flat" style="padding:10px;margin-top:8px"><div class="s muted">${esc(staffNm2(x.reply_by))} replied ${fmtD(iso(new Date(x.reply_at)))}</div><div style="white-space:pre-wrap">${esc(x.reply)}</div></div>` : ''}
      <button class="btn sm" style="margin-top:8px" data-act="pb-open" data-id="${x.id}">${x.reply ? 'Change reply' : 'Reply'}</button></div></div>`; };
  return head('Report a problem', `Say what isn't working, or could work better. ${boss ? 'Managers and owners see every report.' : 'Managers and owners read it and reply here. Other staff don\'t see it.'}`, `<button class="btn pri" data-act="pb-new">${icon('plus')} New report</button>`) +
    `<div class="tabs">${[['open', `Open (${open.length})`], ['all', `All (${all.length})`]].map(([k, l]) => `<button data-act="pb-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <section class="card">${shown.length ? `<div class="list">${shown.map(row).join('')}</div>` : `<p class="empty">${tab === 'open' ? 'Nothing open.' : 'No reports yet.'}</p>`}</section>`;
};
Object.assign(ACT, {
  'pb-tab': d => { UI.pbTab = d.v; draw(); },
  'pb-new': () => modal('New report', `<form class="form" data-form="pb-new"><p class="full muted small" style="margin:0">Say what happened, not who to blame. For an injury or illness, use Incidents instead.</p>
    ${field('What is it about', `<select name="area" required><option value="">Choose</option>${Object.entries(PB_AREA).map(([k, l]) => opt(k, l)).join('')}</select>`)}${field('When', inp('happened_on', today(), 'date', `max="${today()}"`))}
    ${field('What happened, or your idea', '<textarea name="what" rows="4" required maxlength="6000"></textarea>', 'full')}${field('What would make it better (optional)', '<textarea name="better" rows="2" maxlength="4000"></textarea>', 'full')}
    ${field('Link to a photo or page (optional)', inp('link', '', 'url', 'placeholder="https://"'), 'full')}<div class="full"><button class="btn pri">Send</button></div></form>`, { wide: true }),
  'pb-open': d => { const x = (S.problems || []).find(p => p.id === d.id); if (!x) return;
    modal('Reply to ' + staffNm2(x.by), `<form class="form" data-form="pb-reply" data-id="${x.id}"><div class="full card flat" style="padding:10px;white-space:pre-wrap">${esc(x.what)}</div>
      ${field('Where it\'s up to', `<select name="status">${Object.entries(PB_ST).map(([k, [l]]) => opt(k, l, x.status === 'new' ? 'looking' : x.status)).join('')}</select>`)}${field('Reply (they see this)', `<textarea name="reply" rows="4" maxlength="4000">${esc(x.reply || '')}</textarea>`, 'full')}<div class="full"><button class="btn pri">Save</button></div></form>`); }
});
FORMS['pb-new'] = async (f, v) => { await DB.insert('problems', { area: v.area, happened_on: blank(v.happened_on), what: v.what.trim(), better: blank(v.better), link: blank(v.link), by: S.me.id }); closeModal(); UI.pbTab = 'open'; await refresh(['problems']); goTo('#/problems'); toast('Sent. Thank you.'); };
FORMS['pb-reply'] = async (f, v) => { const x = S.problems.find(p => p.id === f.dataset.id), said = blank(v.reply.trim()), changed = said !== (x.reply || null);
  await DB.update('problems', x.id, Object.assign({ status: v.status }, changed ? { reply: said, reply_by: said ? S.me.id : null, reply_at: said ? new Date().toISOString() : null } : {}));
  if (said && changed && x.by && x.by !== S.me.id) await DB.insert('tasks', { title: 'Read the reply to your report, in Report a problem', due: today(), assigned_to: x.by, created_by: S.me.id });
  closeModal(); await refresh(['problems', 'tasks']); toast('Saved'); };

// ---------- Staff certificates (30 Dec 2026, Tate): Working With Children Check, first aid and CPR, with a reminder 60 days before each runs out ----------
ICON.certs = '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M7 9h7M7 12.5h4"/><circle cx="16.5" cy="14.5" r="2.5"/><path d="M15 17v4l1.5-1 1.5 1v-4"/>';
const CERTS = [['wwcc_expiry', 'Working With Children Check'], ['first_aid_expiry', 'First aid'], ['cpr_expiry', 'CPR']];
const certOf = id => (S.staff_certs || []).find(x => x.staff_id === id) || {};
const certDueFor = id => { const c = certOf(id); return CERTS.filter(([k]) => c[k] && c[k] <= addDays(today(), 60)).map(([k, l]) => ({ l, d: c[k], gone: c[k] < today() })); };
const certsDue = () => S.staff.filter(onTeam).flatMap(s => certDueFor(s.id));
const certDay = d => `${fmtD(d)} ${d.slice(0, 4)}`;
function myCertCard() { const due = certDueFor(S.me.id); return due.length ? `<section class="card" style="margin-bottom:14px"><h2>Your certificates</h2><div class="list">${due.map(x => `<div class="item"><div class="grow"><div class="t">${esc(x.l)}</div><div class="s">${x.gone ? 'Ran out' : 'Runs out'} ${certDay(x.d)}. Renew it, then give a manager the new date.</div></div>${chip(x.gone ? 'Expired' : 'Due soon', x.gone ? 'err' : 'warn')}</div>`).join('')}</div></section>` : ''; }
function certsPage() {
  const rank = s => { const d = certDueFor(s.id); return d.some(x => x.gone) ? 0 : d.length ? 1 : certOf(s.id).wwcc_expiry ? 3 : 2; };
  const list = S.staff.filter(onTeam).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return `<div class="card"><h2 style="margin-top:0">Staff certificates</h2><p class="muted small">My Day shows a reminder from 60 days before a date runs out, to managers and to the person it belongs to. Each person sees only their own.</p><div class="list">${list.map(s => { const c = certOf(s.id);
    return `<div class="item stack-m"><div class="grow"><div class="t">${esc(s.name)}</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">${CERTS.map(([k, l]) => chip(`${l}: ${c[k] ? (c[k] < today() ? 'ran out ' : '') + certDay(c[k]) : 'not recorded'}`, !c[k] ? '' : c[k] < today() ? 'err' : c[k] <= addDays(today(), 60) ? 'warn' : 'ok')).join('')}</div>
      ${c.wwcc_expiry && !c.wwcc_checked ? '<div class="s" style="margin-top:4px">Working With Children Check number not verified yet</div>' : ''}</div><button class="btn sm" data-act="cert-edit" data-id="${s.id}">Edit</button></div>`; }).join('')}</div></div>`;
}
ACT['cert-edit'] = d => { const s = S._staff[d.id], c = certOf(d.id); modal('Certificates: ' + s.name, `<form class="form" data-form="cert" data-id="${s.id}">
  ${field('Working With Children Check number', inp('wwcc_no', c.wwcc_no, 'text', 'autocomplete="off" maxlength="40"'))}${field('It runs out', inp('wwcc_expiry', c.wwcc_expiry, 'date'))}${field('Date you verified the number online', inp('wwcc_checked', c.wwcc_checked, 'date', `max="${today()}"`), 'full')}
  ${field('First aid runs out', inp('first_aid_expiry', c.first_aid_expiry, 'date'))}${field('CPR runs out', inp('cpr_expiry', c.cpr_expiry, 'date'))}<div class="full"><button class="btn pri">Save</button></div></form>`); };
FORMS.cert = async (f, v) => { await DB.upsert('staff_certs', { staff_id: f.dataset.id, wwcc_no: blank(v.wwcc_no.trim()), wwcc_expiry: blank(v.wwcc_expiry), wwcc_checked: blank(v.wwcc_checked), first_aid_expiry: blank(v.first_aid_expiry), cpr_expiry: blank(v.cpr_expiry) }, 'staff_id'); closeModal(); await refresh(['staff_certs']); toast('Saved'); };


// ---------- Private lessons (31 Dec 2026, Tate): teachers give the times they're free, the office books a student in, then it's marked done and paid. ----------
// The database checks the time again when it books (private_book). Nothing is texted or emailed to the family from here.
ICON.privates = '<circle cx="8" cy="8" r="3"/><path d="M3 19c0-3 2-5 5-5s5 2 5 5"/><circle cx="17" cy="15" r="4"/><path d="M17 13v2l1.3 1"/>';
const PV_ST = { booked: ['Booked', 'brand'], done: ['Done', 'ok'], no_show: ['Didn\'t come', 'err'], cancelled: ['Cancelled', ''] };
const pvMins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; }, pvHM = n => p2(Math.floor(n / 60)) + ':' + p2(n % 60);
const pvAll = () => may('privates.book:read'), pvList = () => (S.private_bookings || []).filter(x => pvAll() || x.staff_id === S.me.id).sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));
const pvOver = x => x.date < today() || (x.date === today() && x.end_time.slice(0, 5) <= nowHM());
const pvUnpaid = x => x.status === 'done' && !x.paid;
/** For the office: lessons that have finished and still need marking, or haven't been paid for. */
const pvToFinish = () => may('privates.book') ? pvList().filter(x => (x.status === 'booked' && pvOver(x)) || pvUnpaid(x)) : [];
/** Start times a teacher can still take on a day: inside their free times, 24 hours away, and clear of their classes and other lessons. */
function pvStarts(staffId, date, mins) {
  if (closedOn(date)) return [];
  const busy = (S.private_bookings || []).filter(x => x.staff_id === staffId && x.date === date && x.status !== 'cancelled').concat(S.classes.filter(c => c.active && c.day === dow(date) && takers(c, date).includes(staffId))).map(x => [pvMins(x.start_time), pvMins(x.end_time)]);
  const soon = addDays(today(), 1), nowM = pvMins(nowHM()), out = new Set();
  (S.private_times || []).filter(x => x.staff_id === staffId && x.date === date).forEach(x => { for (let m = Math.ceil(pvMins(x.start_time) / 15) * 15; m + mins <= pvMins(x.end_time); m += 15)
    if ((date > soon || (date === soon && m >= nowM)) && !busy.some(([a, b]) => m < b && m + mins > a)) out.add(m); });
  return [...out].sort((a, b) => a - b).map(pvHM);
}
const pvTypes = () => (S.private_types || []).filter(x => x.active).sort((a, b) => a.sort - b.sort || a.mins - b.mins);
// lesson prices show to whoever books them; a teacher with only their own lessons doesn't get them. The month's total is business money.
const pvPrice = () => may('privates.book:read|money.prices:read');
const pvTypeL = x => esc(x.name) + (pvPrice() && x.price != null ? ' · ' + money(x.price) : '');
const pvTabs = () => [['book', 'Book a lesson', may('privates.book')], ['list', pvAll() ? 'Lessons' : 'My lessons', pvAll() || may('privates.mine')], ['times', pvAll() ? 'Free times' : 'My free times', pvAll() || may('privates.mine')], ['types', 'Lengths and prices', may('privates.types')]].filter(x => x[2]);
SCREENS.privates = () => {
  const tabs = pvTabs(), tab = tabs.some(x => x[0] === UI.pvTab) ? UI.pvTab : tabs[0][0];
  return head('Private lessons', pvAll() ? 'One student, one teacher. Families aren\'t texted from here, so confirm the time with them yourself.' : 'Add the times you\'re free and the office can book a student in.') +
    (tabs.length > 1 ? `<div class="tabs">${tabs.map(([k, l]) => `<button data-act="pv-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : '') + { book: pvBookTab, list: pvListTab, times: pvTimesTab, types: pvTypesTab }[tab]();
};
function pvBookTab() {
  const types = pvTypes(), ty = types.find(x => x.id === UI.pvType) || types[0]; if (!ty) return `<section class="card">${emptyCard('privates', 'No lesson lengths yet', 'A manager adds them under Lengths and prices.')}</section>`;
  const free = S.staff.filter(s => onTeam(s) && (S.private_times || []).some(x => x.staff_id === s.id && x.date >= today())).sort((a, b) => a.name.localeCompare(b.name)), who = free.find(s => s.id === UI.pvWho) || free[0];
  if (!who) return `<section class="card">${emptyCard('privates', 'No free times to book', 'Add when a teacher is free first, under Free times. Teachers can add their own too.')}</section>`;
  const days = uniq((S.private_times || []).filter(x => x.staff_id === who.id && x.date >= today()).map(x => x.date)).sort().map(d => [d, pvStarts(who.id, d, ty.mins)]).filter(x => x[1].length), more = UI.pvMore ? days : days.slice(0, 7);
  const pick = (act, list, on, l) => `<div class="chips">${list.map(x => `<button class="btn sm ${x.id === on ? 'pri' : ''}" aria-pressed="${x.id === on}" data-act="${act}" data-id="${x.id}">${l(x)}</button>`).join('')}</div>`;
  return `<section class="card"><h3>Length</h3>${pick('pv-type', types, ty.id, pvTypeL)}<h3 style="margin-top:14px">Teacher</h3>${pick('pv-who', free, who.id, s => esc(s.name))}
    <h3 style="margin-top:14px">Time</h3>${more.length ? `<div class="list">${more.map(([d, ts]) => `<div class="item pv-day"><div class="t">${fmtD(d)}</div><div class="chips">${ts.map(t => `<button class="btn sm" data-act="pv-slot" data-type="${ty.id}" data-who="${who.id}" data-d="${d}" data-t="${t}">${fmtT(t)}</button>`).join('')}</div></div>`).join('')}</div>${days.length > more.length ? `<button class="btn sm" data-act="pv-more">Show ${days.length - more.length} more day${days.length - more.length === 1 ? '' : 's'}</button>` : ''}` : `<p class="empty">${esc(who.name.split(' ')[0])} has nothing free for ${esc(ty.name)}. Try a shorter lesson or another teacher.</p>`}</section>`;
}
function pvRow(x) {
  const s = S._students[x.student_id], [l, k] = PV_ST[x.status], over = pvOver(x), b = (act, t, v = '', c = '') => `<button class="btn sm ${c}" data-act="${act}" data-id="${x.id}" data-v="${v}">${t}</button>`;
  return `<div class="item stack-m"><div class="grow"><div class="t">${fmtD(x.date)}, ${fmtT(x.start_time)} to ${fmtT(x.end_time)}</div><div>${s ? `<a href="#/family/${s.family_id}">${esc(sname(s))}</a>` : 'A student'}${pvAll() ? ' with ' + esc((S._staff[x.staff_id] || {}).name || 'a teacher') : ''} ${chip(l, k)} ${x.status === 'cancelled' ? '' : chip(x.paid ? 'Paid' : 'Not paid', x.paid ? 'ok' : pvUnpaid(x) ? 'warn' : '')}</div>
    <div class="s">${esc(x.type_name)}${pvPrice() && x.price != null ? ' · ' + money(x.price) : ''}${x.notes ? ' · ' + esc(x.notes) : ''}</div></div><div class="acts row">${x.status === 'cancelled' ? '' :
      (over ? (x.status === 'booked' ? b('pv-mark', 'Done', 'done', 'pri') + b('pv-mark', 'Didn\'t come', 'no_show') : b('pv-mark', 'Undo', 'booked')) : '') + b('pv-paid', x.paid ? 'Mark not paid' : 'Mark paid', x.paid ? '' : '1') + (x.status === 'booked' ? b('pv-cancel', 'Cancel') : '')}</div></div>`;
}
function pvListTab() {
  const all = pvList(), sets = { next: all.filter(x => x.status === 'booked' && !pvOver(x)), finish: all.filter(x => (x.status === 'booked' && pvOver(x)) || pvUnpaid(x)), past: all.filter(x => x.status !== 'cancelled' && pvOver(x)).reverse(), cancelled: all.filter(x => x.status === 'cancelled').reverse() };
  const v = sets[UI.pvShow] ? UI.pvShow : sets.finish.length && pvAll() ? 'finish' : 'next', m = today().slice(0, 7), done = all.filter(x => x.status === 'done' && x.date.slice(0, 7) === m), empty = { next: 'No lessons coming up.', finish: 'Nothing to mark off.', past: 'No lessons in the last three months.', cancelled: 'None cancelled.' }[v];
  return `<div class="kpis"><div class="kpi ${sets.next.length ? '' : 'zero'}"><b>${sets.next.length}</b><span>coming up</span></div><div class="kpi ${done.length ? '' : 'zero'}"><b>${done.length}</b><span>done this month</span></div>${pvAll() ? `<div class="kpi ${all.some(pvUnpaid) ? 'hot' : 'zero'}"><b>${all.filter(pvUnpaid).length}</b><span>done, not paid</span></div>` : ''}${seeBiz() ? `<div class="kpi"><b>${money(done.filter(x => x.paid).reduce((a, x) => a + Number(x.price || 0), 0))}</b><span>paid for this month's lessons</span></div>` : ''}</div>
    <section class="card"><div class="chips">${[['next', 'Coming up'], ['finish', 'To mark off'], ['past', 'Past'], ['cancelled', 'Cancelled']].map(([k, l]) => `<button class="btn sm ${v === k ? 'pri' : ''}" aria-pressed="${v === k}" data-act="pv-show" data-v="${k}">${l} (${sets[k].length})</button>`).join('')}</div>
    ${sets[v].length ? `<div class="list">${sets[v].map(pvRow).join('')}</div>` : `<p class="empty">${empty}</p>`}</section>`;
}
function pvTimesTab() {
  const all = (S.private_times || []).filter(x => x.date >= today() && (pvAll() || x.staff_id === S.me.id)).sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time)), who = uniq(all.map(x => x.staff_id)).sort((a, b) => staffNm2(a).localeCompare(staffNm2(b)));
  return `<section class="card"><div class="row between"><p class="muted small" style="margin:0">Classes and booked lessons are taken out of these for you. Removing a time doesn't cancel a lesson already booked in it.</p><button class="btn pri" data-act="pv-time-new">${icon('plus')} Add free times</button></div>
    ${who.length ? who.map(id => `${pvAll() ? `<h3 style="margin-top:14px">${esc((S._staff[id] || {}).name || 'Someone')}</h3>` : ''}<div class="list">${all.filter(x => x.staff_id === id).map(x => `<div class="item"><div class="grow"><div class="t">${fmtD(x.date)}</div><div class="s">${fmtT(x.start_time)} to ${fmtT(x.end_time)}${closedOn(x.date) ? ' · studio closed' : ''}</div></div>${may('privates.book') || id === S.me.id ? `<button class="btn sm" data-act="pv-time-del" data-id="${x.id}" aria-label="Remove ${fmtD(x.date)} ${fmtT(x.start_time)}">Remove</button>` : ''}</div>`).join('')}</div>`).join('') : '<p class="empty">No free times added yet.</p>'}</section>`;
}
function pvTypesTab() {
  return `<section class="card"><div class="row between"><p class="muted small" style="margin:0">A new price only applies to lessons booked after you change it.</p><button class="btn pri" data-act="pv-type-edit">${icon('plus')} Add a length</button></div><div class="list">${(S.private_types || []).slice().sort((a, b) => a.sort - b.sort || a.mins - b.mins).map(x => `<div class="item"><div class="grow"><div class="t">${esc(x.name)} ${x.active ? '' : chip('Off')}</div><div class="s">${x.mins} minutes · ${x.price == null ? 'no price set' : money(x.price)}</div></div><button class="btn sm" data-act="pv-type-edit" data-id="${x.id}">Edit</button></div>`).join('')}</div></section>`;
}
/** On My Day: a teacher's own private lessons in the next 7 days. */
function myPrivatesCard() {
  const xs = (S.private_bookings || []).filter(x => x.staff_id === S.me.id && x.status === 'booked' && !pvOver(x) && x.date <= addDays(today(), 7)).sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));
  return xs.length && canOpen('privates') ? `<section class="card" style="margin-bottom:14px"><div class="sec-title"><h2>Your private lessons</h2><a class="btn sm" href="#/privates">See all</a></div><div class="list">${xs.map(x => { const s = S._students[x.student_id] || {}; return `<div class="item"><div class="grow"><div class="t">${x.date === today() ? 'Today' : fmtD(x.date)}, ${fmtT(x.start_time)} to ${fmtT(x.end_time)} ${s.medical ? chip('Medical: ' + s.medical, 'err') : ''}</div><div class="s">${esc(s.first ? sname(s) : 'A student')}${x.notes ? ' · ' + esc(x.notes) : ''}</div></div></div>`; }).join('')}</div></section>` : '';
}
const pvSave = (id, row, msg) => guard(async () => { await DB.update('private_bookings', id, row); audit('private_lesson', { id, ...row }); await refresh(['private_bookings', 'tasks']); }, msg);
Object.assign(ACT, {
  'pv-tab': d => { UI.pvTab = d.v; draw(); },
  'pv-show': d => { UI.pvShow = d.v; draw(); },
  'pv-type': d => { UI.pvType = d.id; draw(); },
  'pv-who': d => { UI.pvWho = d.id; UI.pvMore = false; draw(); },
  'pv-more': () => { UI.pvMore = true; draw(); },
  'pv-slot': d => { const ty = S.private_types.find(x => x.id === d.type); modal('Book a private lesson', `<p style="margin-top:0"><b>${fmtD(d.d)} at ${fmtT(d.t)}</b> with ${esc((S._staff[d.who] || {}).name)}, ${pvTypeL(ty)}</p>
    <form class="form" data-form="pv-book" data-type="${ty.id}" data-who="${d.who}" data-d="${d.d}" data-t="${d.t}"><input type="hidden" name="student_id" id="pvSid">${field('Student', '<input data-input="pvq" id="pvQ" autocomplete="off" required placeholder="Type their name">', 'full')}<div id="pvRes" class="list full"></div>
    ${field('What to work on (optional)', inp('notes', '', 'text', 'maxlength="1000"'), 'full')}<p class="muted small full" style="margin:0">Not in the hub yet? Add the family under Families first.</p><div class="full"><button class="btn pri">Book it</button></div></form>`); },
  'pv-pick': d => { const s = S._students[d.s]; $('#pvSid').value = s.id; $('#pvQ').value = sname(s); $('#pvRes').innerHTML = ''; },
  'pv-mark': d => pvSave(d.id, { status: d.v }, d.v === 'booked' ? 'Undone' : 'Saved'),
  'pv-paid': d => pvSave(d.id, { paid: !!d.v }, d.v ? 'Marked paid' : 'Marked not paid'),
  'pv-cancel': d => { const x = S.private_bookings.find(y => y.id === d.id); if (x && confirm(`Cancel ${sname(S._students[x.student_id] || {})}'s lesson on ${fmtD(x.date)}? The family isn't told automatically.`)) pvSave(d.id, { status: 'cancelled' }, 'Cancelled'); },
  'pv-time-new': () => modal('Add free times', `<form class="form" data-form="pv-time">${may('privates.book') ? field('Teacher', `<select name="staff_id" required>${opt('', 'Choose')}${S.staff.filter(onTeam).sort((a, b) => a.name.localeCompare(b.name)).map(s => opt(s.id, s.name, s.id === S.me.id && s.role === 'teacher' ? s.id : UI.pvWho)).join('')}</select>`, 'full') : ''}
    ${field('Date', inp('date', addDays(today(), 1), 'date', `required min="${today()}"`), 'full')}${field('From', inp('from', '15:00', 'time', 'required step="900"'))}${field('To', inp('to', '16:00', 'time', 'required step="900"'))}${field('Repeat every week until (optional)', inp('until', '', 'date', `min="${today()}" max="${addDays(today(), 182)}"`), 'full')}<div class="full"><button class="btn pri">Add</button></div></form>`),
  'pv-time-del': d => guard(async () => { await DB.del('private_times', d.id); await refresh(['private_times']); }, 'Removed'),
  'pv-type-edit': d => { const x = (S.private_types || []).find(y => y.id === d.id) || {}; modal(x.id ? 'Edit lesson length' : 'Add a lesson length', `<form class="form" data-form="pv-type" data-id="${x.id || ''}">${field('Name', inp('name', x.name, 'text', 'required maxlength="80" placeholder="e.g. 45 minutes"'), 'full')}${field('Minutes', inp('mins', x.mins, 'number', 'required min="15" max="180" step="5"'))}${field('Price ($)', inp('price', x.price, 'number', 'min="0" step="0.01"'))}<label class="check full"><input type="checkbox" name="active" ${x.active === false ? '' : 'checked'}> Can be booked</label><div class="full"><button class="btn pri">Save</button></div></form>`); }
});
document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.input === 'pvq') { $('#pvSid').value = ''; const q = e.target.value.toLowerCase().trim(); $('#pvRes').innerHTML = q.length < 2 ? '' : S.students.filter(s => s.status !== 'past' && sname(s).toLowerCase().includes(q)).slice(0, 6).map(s => `<button type="button" class="item btn" style="justify-content:flex-start" data-act="pv-pick" data-s="${s.id}"><b>${esc(sname(s))}</b>&nbsp;<span class="muted small">${esc(yearLabel(s.school_year))} · ${esc(fname(fam(s.family_id)))}</span></button>`).join('') || '<p class="muted small">Nobody by that name.</p>'; } });
FORMS['pv-book'] = async (f, v) => { if (!v.student_id) { toast('Choose the student from the list'); return; }
  const d = f.dataset; await DB.rpc('private_book', { p_staff: d.who, p_type: d.type, p_date: d.d, p_start: d.t, p_student: v.student_id, p_notes: blank(v.notes) });
  audit('private_booked', { student: v.student_id, date: d.d, time: d.t }); closeModal(); UI.pvTab = 'list'; UI.pvShow = 'next'; await refresh(['private_bookings', 'tasks']); const t = S._staff[d.who] || {}; toast(t.active === false ? `Booked. Let the family and ${t.name.split(' ')[0]} know: ${t.name.split(' ')[0]} can't sign in to see it.` : 'Booked. Let the family know the time.'); };
FORMS['pv-time'] = async (f, v) => { const who = v.staff_id || S.me.id, have = (S.private_times || []).filter(x => x.staff_id === who); if (v.to <= v.from) { toast('The end time has to be after the start'); return; }
  const rows = []; for (let d = v.date; d <= (v.until > v.date ? v.until : v.date); d = addDays(d, 7)) if (!closedOn(d) && !have.some(x => x.date === d && x.start_time.slice(0, 5) < v.to && x.end_time.slice(0, 5) > v.from)) rows.push({ staff_id: who, date: d, start_time: v.from, end_time: v.to });
  if (!rows.length) { toast('Nothing added: the studio is closed then, or that time is already there'); return; }
  await DB.insert('private_times', rows); closeModal(); UI.pvTab = 'times'; UI.pvWho = who; await refresh(['private_times']); toast(rows.length === 1 ? 'Added' : `Added ${rows.length} dates`); };
FORMS['pv-type'] = async (f, v) => { const row = { name: v.name.trim(), mins: Number(v.mins), price: blank(v.price) === null ? null : Number(v.price), active: !!v.active };
  if (f.dataset.id) await DB.update('private_types', f.dataset.id, row); else await DB.insert('private_types', { ...row, sort: (S.private_types || []).length + 1 }); audit('private_type', { name: row.name }); closeModal(); await refresh(['private_types']); toast('Saved'); };


// ---------- passkeys (22 Dec 2026, Mark): sign in with Face ID, Touch ID or a phone instead of an email link ----------
async function pkModal() {
  let list = []; try { list = await DB.auth.passkeys(); } catch (e) { list = null; }
  modal('Passkeys', `<p class="small" style="margin-top:0">A passkey lets you sign in with Face ID, Touch ID or your phone's screen lock, with no email link. Add one on each phone or computer you use.</p>
    ${list === null ? '<p class="small" style="color:var(--err)">Passkeys aren\'t switched on for the hub yet (an owner turns them on in Supabase).</p>' : list.length ? `<div class="list">${list.map(k => `<div class="item"><div class="grow"><div class="t">${esc(k.friendly_name || 'Passkey')}</div><div class="s">Added ${fmtD((k.created_at || '').slice(0, 10))}${k.last_used_at ? ' · last used ' + fmtD(k.last_used_at.slice(0, 10)) : ''}</div></div><button class="btn sm" data-act="pk-del" data-id="${esc(k.id)}">Remove</button></div>`).join('')}</div>` : '<p class="muted small">No passkeys yet.</p>'}
    ${location.hostname.endsWith('pages.dev') ? '<p class="small" style="color:var(--err)">Passkeys work at hub.ascendance-online.com. Open the hub there to add one.</p>' : '<button class="btn pri" data-act="pk-add">Add a passkey on this device</button>'}`);
}
Object.assign(ACT, {
  'pk-open': () => pkModal(),
  'pk-add': () => guard(async () => { const k = await DB.auth.passkeyAdd(); audit('passkey_added', { name: k && k.friendly_name }); closeModal(); await pkModal(); }, 'Passkey added. Next time, tap Sign in with a passkey.'),
  'pk-del': d => { if (!confirm('Remove this passkey?')) return; guard(async () => { await DB.auth.passkeyDel(d.id); closeModal(); await pkModal(); }, 'Removed'); }
});

// ---------- Report cards after a grading (22 Dec 2026, Mark) ----------
// On each exam (grading) event: a card per student. It starts from the result, their level from EFC and the stars they have in it;
// the teacher writes what went well, what to work on next and a comment (Claude can draft it). An owner approves it, then it's shared
// to the family's parent app (and can be printed). Nothing is sent: families see it when they open their parent app.
const RC_ST = { draft: ['Draft', ''], ready: ['Ready for the owner', 'warn'], approved: ['Approved', 'brand'], shared: ['Shared with family', 'ok'] };
const rcOf = en => (S.report_cards || []).find(r => r.entry_id === en.id);
const rcCell = en => { const r = rcOf(en), st = r ? RC_ST[r.status] : null; return `<button class="btn sm" data-act="rc-open" data-id="${en.id}">${r ? 'Open' : 'Write'}</button>${st ? ' ' + chip(st[0], st[1]) : ''}`; };
function rcSummary(evId) {
  const es = evEntries(evId), rs = es.map(rcOf).filter(Boolean), c = k => rs.filter(r => r.status === k).length;
  if (!es.length) return '';
  return `<section class="card" style="margin-bottom:12px"><div class="row between" style="flex-wrap:wrap;gap:8px"><div><h2 style="margin:0">Report cards</h2><p class="muted small" style="margin:4px 0 0">${rs.length} of ${es.length} written · ${c('ready')} ready for the owner · ${c('approved')} approved · ${c('shared')} shared with families</p></div>
    <div class="row" style="gap:6px">${may('events.cards_approve') && c('ready') ? `<button class="btn sm" data-act="rc-bulk" data-ev="${evId}" data-v="approve">Approve all ${c('ready')} ready</button>` : ''}${may('events.cards_approve') && c('approved') ? `<button class="btn sm pri" data-act="rc-bulk" data-ev="${evId}" data-v="share">Share ${c('approved')} with families</button>` : ''}</div></div>
    <p class="muted tiny" style="margin:6px 0 0">Families see shared cards in their parent app under My kids. Nothing is texted or emailed.</p></section>`;
}
function rcForm(en) {
  const s = S._students[en.student_id] || {}, g = (S.event_groups || []).find(x => x.id === en.group_id) || {}, ev = (S.events || []).find(x => x.id === en.event_id) || {}, r = rcOf(en) || {};
  const lv = efcLevels(s).find(x => g.discipline && nm(x.p).includes(nm(g.discipline).slice(0, 4))) || efcLevels(s)[0];
  const stars = (S.student_skills || []).filter(k => k.student_id === s.id).map(k => (S.skills || []).find(x => x.id === k.skill_id)).filter(x => x && (!g.discipline || x.discipline === g.discipline));
  const st = RC_ST[r.status || 'draft'];
  modal(`Report card: ${sname(s)}`, `<form class="form" data-form="rc" data-id="${en.id}">
    <div class="full row" style="gap:8px;flex-wrap:wrap">${chip(ev.name || 'Grading')} ${chip(g.name || '')} ${chip(st[0], st[1])}</div>
    ${field('Level', inp('level', r.level || (lv ? `${lv.p}: ${lv.g.replace(/\s+/g, ' ')}` : g.name || ''), 'text'))}${field('Result', inp('result', r.result || en.result || '', 'text'))}
    ${stars.length ? `<p class="full small" style="margin:0"><span class="muted">Stars ticked in ${esc(g.discipline || 'class')}:</span> ${stars.slice(0, 14).map(x => esc(x.name)).join(', ')}${stars.length > 14 ? '…' : ''}</p>` : ''}
    ${field('What went really well', `<textarea name="strengths" rows="3">${esc(r.strengths || '')}</textarea>`, 'full')}
    ${field('What to work on next', `<textarea name="working_on" rows="3">${esc(r.working_on || '')}</textarea>`, 'full')}
    ${field("Teacher's comment", `<textarea name="comment" rows="4">${esc(r.comment || '')}</textarea>`, 'full')}
    ${!DB.demo ? '<div class="full"><button type="button" class="btn sm" data-act="rc-ai">Draft with Claude</button> <span class="muted tiny">Fills the three boxes from the level, result and stars. Read and change it before saving.</span></div>' : ''}
    <div class="full row" style="gap:8px;flex-wrap:wrap"><button class="btn pri" name="go" value="draft">Save draft</button><button class="btn" name="go" value="ready">Ready for the owner</button>
      ${may('events.cards_approve') ? `<button class="btn" name="go" value="approved">Approve</button>${r.status === 'shared' ? '' : '<button class="btn" name="go" value="shared">Approve and share</button>'}` : ''}
      ${r.id ? `<button type="button" class="btn" style="margin-left:auto" data-act="rc-print" data-id="${en.id}">Print</button>` : ''}</div>
    <p class="muted small full">${r.status === 'shared' ? 'Already in the family\'s parent app. Saving changes keeps it shared.' : 'Shared cards appear in the family\'s parent app. An owner approves and shares them.'}</p></form>`, { wide: true });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-form=rc] button[name=go]'); if (b) b.form.dataset.go = b.value; }, true);
FORMS.rc = async (f, v) => {
  const en = (S.event_entries || []).find(x => x.id === f.dataset.id), r = rcOf(en), go = f.dataset.go || 'draft', now = new Date().toISOString();
  const row = { level: blank(v.level), result: blank(v.result), strengths: blank(v.strengths), working_on: blank(v.working_on), comment: blank(v.comment), updated_at: now };
  if (!(r && r.status === 'shared' && go === 'draft')) row.status = go;
  if (['approved', 'shared'].includes(go)) Object.assign(row, { approved_by: S.me.id, approved_at: now });
  if (go === 'shared') row.shared_at = now;
  if (r) await DB.update('report_cards', r.id, row);
  else await DB.insert('report_cards', Object.assign({ entry_id: en.id, event_id: en.event_id, student_id: en.student_id, teacher_id: S.me.id, status: 'draft', created_at: now }, row));
  if (go === 'ready' && !isOwner()) for (const o of S.staff.filter(x => x.role === 'owner' && x.active)) await DB.insert('tasks', { title: `Approve a report card: ${sname(S._students[en.student_id] || {})}`, assigned_to: o.id, created_by: S.me.id });
  audit('report_card', { entry: en.id, status: row.status }); closeModal(); await refresh(['report_cards', 'tasks']); toast(go === 'shared' ? 'Shared with the family' : 'Saved');
};
Object.assign(ACT, {
  'rc-open': d => rcForm((S.event_entries || []).find(x => x.id === d.id)),
  'rc-ai': (d, b) => guard(async () => {
    const f = document.querySelector('[data-form=rc]'), en = (S.event_entries || []).find(x => x.id === f.dataset.id), s = S._students[en.student_id] || {}, g = (S.event_groups || []).find(x => x.id === en.group_id) || {};
    const stars = (S.student_skills || []).filter(k => k.student_id === s.id).map(k => (S.skills || []).find(x => x.id === k.skill_id)).filter(x => x && (!g.discipline || x.discipline === g.discipline)).map(x => x.level + ': ' + x.name);
    b.disabled = true; const r = await DB.fn('ai', { act: 'report', first: s.first, last: s.last, discipline: g.discipline || g.name || '', level: f.level.value, result: f.result.value, stars, notes: [f.strengths.value, f.working_on.value, f.comment.value].filter(Boolean).join(' | ') }); b.disabled = false;
    if (!r.ok) { toast(r.error || 'Claude is not available right now'); return; }
    f.strengths.value = r.strengths || f.strengths.value; f.working_on.value = r.working_on || f.working_on.value; f.comment.value = r.comment || f.comment.value; toast('Drafted. Read it and change anything before saving.');
  }),
  'rc-bulk': d => { if (!confirm(d.v === 'share' ? 'Share every approved report card with the families? They appear in each parent app.' : 'Approve every report card that\'s ready?')) return;
    guard(async () => { const now = new Date().toISOString(), es = evEntries(d.ev).map(rcOf).filter(Boolean);
      for (const r of es.filter(r => r.status === (d.v === 'share' ? 'approved' : 'ready'))) await DB.update('report_cards', r.id, d.v === 'share' ? { status: 'shared', shared_at: now } : { status: 'approved', approved_by: S.me.id, approved_at: now });
      await refresh(['report_cards']); }, d.v === 'share' ? 'Shared with families' : 'Approved'); },
  'rc-print': d => { const en = (S.event_entries || []).find(x => x.id === d.id), r = rcOf(en), s = S._students[en.student_id] || {}, ev = (S.events || []).find(x => x.id === en.event_id) || {}, t = (S._staff[r.teacher_id] || {}).name || '';
    const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print');
    w.document.write(`<!doctype html><title>Report card: ${esc(sname(s))}</title><style>body{font:15px/1.5 -apple-system,Segoe UI,Arial,sans-serif;color:#221d2b;max-width:680px;margin:30px auto;padding:0 20px}h1{color:#742083;margin:12px 0 2px}h3{color:#742083;margin:18px 0 4px}.m{color:#6b6478}.box{border:2px solid #ee2a7f;border-radius:14px;padding:18px 22px}</style>
      <div class="box"><img src="${location.origin}/img/logo.png" alt="Ascendance Academy" style="height:44px"><h1>${esc(sname(s))}</h1><div class="m">${esc(ev.name || 'Grading')}${ev.date ? ' · ' + esc(fmtLong(ev.date)) : ''}</div>
      <p><b>Level:</b> ${esc(r.level || '')}${r.result ? ' &nbsp; <b>Result:</b> ' + esc(r.result) : ''}</p>
      ${r.strengths ? `<h3>What went really well</h3><p>${esc(r.strengths)}</p>` : ''}${r.working_on ? `<h3>What to work on next</h3><p>${esc(r.working_on)}</p>` : ''}${r.comment ? `<h3>Teacher's comment</h3><p>${esc(r.comment)}</p>` : ''}
      <p class="m">${t ? esc(t.split(' ')[0]) + ', ' : ''}Ascendance Academy</p></div><script>setTimeout(()=>print(),300)<\/script>`); w.document.close(); }
});

// ---------- Settings → Staff access (done the way AMA OS does it, 29 Dec 2026): one card for each person, with their sign-in, PIN and a switch for everything ----------
const ROLE_MANY = { owner: 'Owners', admin: 'Managers', desk: 'Front desk', teacher: 'Teachers' }, ROLE_ONE = Object.assign({ owner: 'Owner' }, ROLE_NAMES);
const ACC = { info: null, at: 0 }; // who has a PIN, from the database
const accInfo = () => { ACC.at = Date.now(); return DB.rpc('staff_access', {}).then(x => { ACC.info = x || {}; if (route().name === 'settings' && !$('#modal')) { UI.keepScroll = true; draw(); } }).catch(() => {}); };
/** What it would be without a change of their own: whatever their role starts with. */
const permBase = (k, p) => fromNothing(p) ? 'none' : permSet(k, p.role);
const permChanged = p => Object.keys(PERM).filter(k => permSet(k, p) !== permBase(k, p)).length;
const accBit = (id, on, act, more, title, sub, dis) => `<button type="button" class="acc-t" role="switch" aria-checked="${!!on}" id="${id}" data-act="${act}" ${more} ${dis ? 'disabled' : ''}><i class="acc-sw"></i><span><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
const accCount = ks => p => [ks.filter(k => permSet(k, p) !== 'none').length, ks.filter(k => PERM[k].boxes.includes('w') && permSet(k, p) === 'write').length];
function accGroups(p) {
  const n = permChanged(p), first = esc(p.name.split(' ')[0]);
  return `<p class="muted small acc-say" id="pmSay">${fromNothing(p) ? n ? `${n} thing${n === 1 ? '' : 's'} switched on for ${first}. Everything else is off, and new features stay off too.` : `${first} can't use anything. New features stay off too, until you switch something on.` : n ? `${n} thing${n === 1 ? '' : 's'} set just for ${first}. The rest is what ${ROLE_MANY[p.role].toLowerCase()} start with.` : `${first} has what ${ROLE_MANY[p.role].toLowerCase()} start with. Change any switch to set their own.`}${n ? ` <button class="btn sm" data-act="perm-reset">Undo ${n === 1 ? 'it' : 'them all'}</button>` : ''}</p>` +
    PERMS.map(([a, title, xs]) => { const ks = xs.map(x => a + '.' + x[0]), [see, edit] = accCount(ks)(p), open = UI.accGrp === a, canE = ks.filter(k => PERM[k].boxes.includes('w')).length, canV = ks.some(k => PERM[k].boxes.includes('r')) && canE;
      const bulk = (to, l, off) => `<button type="button" class="btn sm" id="pm-all-${a}-${to}" data-act="perm-bulk" data-v="${a}" data-to="${to}" ${off ? 'disabled' : ''}>${l}</button>`;
      return `<div class="acc-grp"><button type="button" class="acc-gh" id="pm-area-${a}" aria-expanded="${open}" data-act="perm-area" data-v="${a}">${icon('chev')}<b>${esc(title)}</b><span>${!see ? 'No access' : see === ks.length && edit === canE ? 'Everything' : `${see} of ${ks.length}${canV ? edit ? ` · ${edit} edit` : ' · view only' : ''}`}</span></button>
        ${open ? `<div class="acc-gb"><div class="row">${bulk('all', 'All on', see === ks.length && edit === canE)}${canV ? bulk('view', 'View only', !edit && ks.every(k => PERM[k].boxes === 'w' || permSet(k, p) === 'read')) : ''}${bulk('none', 'All off', !see)}</div>
        <div class="acc-g">${ks.map(k => { const [l, more] = PERM[k].l.split(': '), bx = PERM[k].boxes, lv = permSet(k, p), w = lv === 'write';
          return `<div class="acc-v">${accBit(`pm-${k}-${bx.includes('r') ? 'r' : 'w'}`, lv !== 'none', 'perm-sw', `data-k="${k}" data-b="${bx.includes('r') ? 'r' : 'w'}"`, l, [more && more[0].toUpperCase() + more.slice(1), NEEDS_PRICES.includes(k) && permSet('money.prices', p) === 'none' ? (w || lv === 'read' ? 'Not working yet: it needs See prices too, under Money' : 'Needs See prices too, under Money') : ''].filter(Boolean).join('. '))}${bx === 'rw' ? `<button type="button" class="acc-e" role="checkbox" aria-checked="${w}" aria-label="Edit: ${esc(l)}" id="pm-${k}-w" data-act="perm-sw" data-k="${k}" data-b="w">${w ? icon('check') : ''}Edit</button>` : ''}</div>`; }).join('')}</div></div>` : ''}</div>`; }).join('');
}
function accCard(p) {
  const own = isOwner(), me = p.id === S.me.id, i = (ACC.info || {})[p.id] || {}, open = UI.accOpen === p.id, boss = p.role === 'owner', first = p.name.split(' ')[0], mine = own || i.mine, ks = Object.keys(PERM), [see, edit] = accCount(ks)(p);
  const sub = [ROLE_ONE[p.role], !p.active ? '' : i.pin ? 'has a PIN' : ACC.info ? 'no PIN yet' : '', p.active && !p.user_id ? 'not signed in yet' : ''].filter(Boolean).join(' · ');
  return `<div class="acc-p ${open ? 'on' : ''}" data-name="${esc(p.name.toLowerCase())}"><button type="button" class="acc-h" id="acc-${p.id}" aria-expanded="${open}" data-act="acc-open" data-id="${p.id}">${avS({ photo: p.photo, first, last: p.name.split(' ').slice(1).join(' ') })}
    <span class="acc-n"><b>${esc(p.name)}${me ? ' (you)' : ''}</b><small>${esc(sub)}</small></span><span class="acc-c">${!p.active ? chip('Can\'t sign in') : boss ? chip('Everything', 'brand') : `${see} on · ${edit} edit`}</span>${icon('chev')}</button>
    ${!open ? '' : `<div class="acc-b"><div class="acc-g">${accBit('acc-on', p.active, 'staff-active', `data-id="${p.id}"`, 'Can sign in to the hub', me ? 'This is you' : 'Off: they can\'t open the hub. Nothing is deleted.', me || (!own && boss))}
      ${accBit('acc-roster', roCan(p), 'staff-roster', `data-id="${p.id}"`, 'Can be put on the roster', 'Works even if they can\'t sign in', !own && !mine)}
      ${own ? accBit('acc-boss', boss, 'staff-boss', `data-id="${p.id}"`, 'Owner', me ? 'Another owner can change this' : 'Sees and changes everything, including this page', me) : ''}</div>
      <h3>Signing in</h3><dl class="acc-d"><dt>Mobile</dt><dd>${p.mobile ? esc(p.mobile) : '<span class="muted">None yet. They need one to use a PIN.</span>'}</dd><dt>Email</dt><dd>${p.email ? esc(p.email) : '<span class="muted">None</span>'}</dd><dt>GHL course</dt><dd>${hasCourse(p) ? 'Yes, they can watch the lesson videos' : p.email ? 'Not yet' : 'Needs an email'}</dd><dt>PIN</dt><dd>${i.pin ? 'Set ' + fmtTS(i.set_at) : 'None yet'}${i.link ? ' · link waiting, runs out ' + fmtTS(i.link) : ''}</dd></dl>
      <div class="row">${mine || me ? `<button class="btn sm" data-act="staff-edit" data-id="${p.id}">Change details</button>` : ''}${p.active && p.mobile && (mine || me) ? `<button class="btn sm" data-act="pin-new" data-id="${p.id}">${me ? 'Set my PIN' : 'Set their PIN'}</button>` : ''}${p.active && p.mobile && mine && !me ? `<button class="btn sm" data-act="pin-share" data-id="${p.id}">Link to choose their own</button><button class="btn sm" data-act="pin-text" data-id="${p.id}">Text them the link</button>` : ''}
        ${p.active && p.email && !hasCourse(p) ? `<button class="btn sm" data-act="staff-course" data-id="${p.id}">Give course access</button>` : ''}<button class="btn sm" data-act="photo-pick" data-k="staff" data-id="${p.id}">${p.photo ? 'Change photo' : 'Add photo'}</button></div>
      ${!own ? '' : `<h3>What ${esc(first)} can use</h3>${boss ? `<p class="muted small">Owners can use everything. Turn Owner off to choose screens one by one.</p>` : `<label class="acc-r">Starts with <select data-input="staff-role" data-id="${p.id}" id="accRole">${['admin', 'desk', 'teacher'].map(r => opt(r, 'What ' + ROLE_MANY[r].toLowerCase() + ' have', fromNothing(p) ? 'nothing' : p.role)).join('')}${opt('nothing', 'Nothing', fromNothing(p) ? 'nothing' : p.role)}</select></label>${accGroups(p)}`}`}</div>`}</div>`;
}
function accessPage() {
  if (!ACC.at || Date.now() - ACC.at > 60000) accInfo();
  const list = S.staff.slice().sort((a, b) => (b.active - a.active) || a.name.localeCompare(b.name));
  return `<div class="acc"><p class="muted small">Who can sign in, and what each person can use. Tap a name to open it. A change saves straight away.</p>
    <div class="acc-top">${list.length > 5 ? `<input type="search" id="accQ" placeholder="Search a name" aria-label="Search a name" value="${esc(UI.accQ || '')}">` : ''}<button class="btn pri" data-act="staff-add">Add staff</button></div>
    <div class="acc-list">${list.map(accCard).join('')}</div><p class="empty" id="accNone" hidden>No one matches that name.</p>
    ${isOwner() ? `<div class="pm-foot muted small"><p><b>The switch</b> lets them see it. <b>Edit</b> lets them change it too.</p><p>Only owners can change this page, card payments, daily limits and the joining terms.</p>
      <p>Rolls and My Day always show names, classes, medical notes and holds, even with Families or Holds off. The "No marketing texts" warning always shows too.</p></div>` : ''}</div>`;
}
const accFind = () => { const q = (UI.accQ || '').trim().toLowerCase(), all = [...document.querySelectorAll('.acc-p')]; all.forEach(x => { x.hidden = !!q && !x.dataset.name.includes(q); }); if ($('#accNone')) $('#accNone').hidden = !all.length || all.some(x => !x.hidden); };
document.addEventListener('input', e => { if (e.target.id === 'accQ') { UI.accQ = e.target.value; accFind(); } });
let permSaving = Promise.resolve();
/** Changes the saved permissions: on screen now, then in the database one at a time, on top of whatever is saved there. */
function permSave(change, detail) {
  const put = v => { const row = (S.settings || []).find(x => x.key === 'access'); if (row) row.value = v; else S.settings = (S.settings || []).concat({ key: 'access', value: v }); };
  const clone = v => JSON.parse(JSON.stringify(v || {}));
  const now = clone(((S.settings || []).find(x => x.key === 'access') || {}).value); change(now); put(now); UI.keepScroll = true; draw();
  permSaving = permSaving.then(async () => {
    const v = clone(((await DB.all('settings', { eq: { key: 'access' } }))[0] || {}).value); change(v);
    await DB.upsert('settings', { key: 'access', value: v }, 'key'); audit('access_change', detail);
  }).catch(async e => { toast('Not saved: ' + e.message); await refresh(['settings']).catch(() => {}); });
  return permSaving;
}
const accWho = () => S.staff.find(p => p.id === UI.accOpen && p.role !== 'owner');
/** Sets some actions for the open person. What matches their role isn't saved, so it follows the role. */
const permPut = (p, to, detail) => permSave(v => { Object.entries(to).forEach(([k, lv]) => { const x = Object.assign({}, v[k]); if (lv === permBase(k, p)) delete x[p.id]; else x[p.id] = lv; if (Object.keys(x).length) v[k] = x; else delete v[k]; }); }, Object.assign({ person: p.id }, detail));
/** What someone starts with: a role, or nothing. Choosing nothing takes away everything switched on for them as well. */
function startWith(p, to) {
  const first = p.name.split(' ')[0], was = fromNothing(p);
  if (to === 'nothing') {
    if (!confirm(`Switch everything off for ${first}? They won't be able to use anything, and new features stay off too, until you switch something on.`)) { UI.keepScroll = true; draw(); return; }
    permSave(v => { Object.keys(v).forEach(k => { delete v[k][p.id]; if (!Object.keys(v[k]).length) delete v[k]; }); v['*'] = Object.assign({}, v['*'], { [p.id]: 'none' }); }, { action: 'start', person: p.id, level: 'none' }); return;
  }
  guard(async () => {
    if (to !== p.role) { await DB.update('staff', p.id, { role: to }); await refresh(['staff']); }
    if (was) await permSave(v => { if (v['*']) { delete v['*'][p.id]; if (!Object.keys(v['*']).length) delete v['*']; } }, { action: 'start', person: p.id, level: to });
  }, 'Saved');
}
const pinBox = p => modal(p.id === S.me.id ? 'My PIN' : `New PIN for ${p.name.split(' ')[0]}`, `<form class="stack" data-form="pinset" data-id="${p.id}" autocomplete="off"><p class="muted small" style="margin:0">${p.id === S.me.id ? `You sign in with ${esc(p.mobile || '')} and this PIN.` : 'Tell them in person. Their old PIN stops working.'}</p>
  ${field('New PIN (4 or 6 numbers)', '<input name="pin" inputmode="numeric" pattern="\\d{4}|\\d{6}" maxlength="6" autocomplete="off" required>')}<button class="btn pri">Save PIN</button></form>`);
Object.assign(ACT, {
  'acc-open': d => { UI.accOpen = UI.accOpen === d.id ? '' : d.id; UI.accGrp = ''; UI.keepScroll = true; draw(); accFind(); },
  'perm-area': d => { UI.accGrp = UI.accGrp === d.v ? '' : d.v; UI.keepScroll = true; draw(); accFind(); },
  'perm-sw': d => {
    const p = accWho(); if (!isOwner() || !p) return toast('Only an owner can change this.');
    const lv = permSet(d.k, p), rw = PERM[d.k].boxes.includes('r');
    // Edit needs View, so switching Edit on switches View on, and switching View off switches Edit off
    const to = d.b === 'r' ? (lv === 'none' ? 'read' : 'none') : lv === 'write' ? (rw ? 'read' : 'none') : 'write';
    permPut(p, { [d.k]: to }, { action: d.k, level: to }); accFind();
  },
  'perm-bulk': d => { const p = accWho(); if (!isOwner() || !p) return toast('Only an owner can change this.');
    permPut(p, Object.fromEntries(PERMS.find(x => x[0] === d.v)[2].map(x => { const k = d.v + '.' + x[0], bx = PERM[k].boxes; return [k, d.to === 'none' ? 'none' : d.to === 'view' ? (bx.includes('r') ? 'read' : 'none') : bx.includes('w') ? 'write' : 'read']; })), { action: d.v, level: d.to }); accFind(); },
  'perm-reset': () => { const p = accWho(); if (!isOwner() || !p || !confirm(fromNothing(p) ? `Switch everything off for ${p.name.split(' ')[0]} again?` : `Put ${p.name.split(' ')[0]} back to what ${ROLE_MANY[p.role].toLowerCase()} start with?`)) return;
    permSave(v => { Object.keys(v).filter(k => k !== '*').forEach(k => { delete v[k][p.id]; if (!Object.keys(v[k]).length) delete v[k]; }); }, { action: 'reset', person: p.id }); accFind(); },
  'staff-active': d => { const p = S._staff[d.id]; if (p.active && !confirm(`Switch ${p.name} off? They can't open the hub until you switch them back on, and they come off the roster list. Nothing is deleted.`)) return;
    guard(async () => { const on = !p.active, had = hasCourse(p); await DB.update('staff', d.id, { active: on, on_roster: on }); await refresh(['staff']); toast(on ? `${p.name} can sign in again` : `${p.name} can't sign in now.${had ? ' They can still open the GHL course until you remove their tag in GHL.' : ''}`); }); },
  'staff-roster': d => { const p = S._staff[d.id], on = !roCan(p); guard(async () => { await DB.update('staff', d.id, { on_roster: on }); await refresh(['staff']); toast(on ? `${p.name} can be rostered` : `${p.name} is off the roster list`); }); },
  'staff-course': (d, b) => guard(async () => { b.disabled = true; try { toast(await giveCourse(S._staff[d.id])); } finally { b.disabled = false; } }),
  'staff-boss': d => { const p = S._staff[d.id], on = p.role !== 'owner'; if (!isOwner() || !confirm(on ? `Make ${p.name} an owner? They'll see and change everything, including payments and this page.` : `Take owner away from ${p.name}? They'll have ${fromNothing(p) ? 'only what you switch on for them' : 'what managers start with'}, and you can change that here.`)) return;
    guard(async () => { await DB.update('staff', d.id, { role: on ? 'owner' : 'admin' }); audit('role_change', { staff: d.id, role: on ? 'owner' : 'admin' }); await refresh(['staff']); }, 'Saved'); },
  'staff-add': () => modal('Add staff', `<form class="form" data-form="staff">${field('Name', inp('name', '', 'text', 'required autocomplete="off"'))}${field('Mobile', inp('mobile', '', 'tel', 'autocomplete="off" placeholder="0412 345 678"'))}${field('Email (optional if they have a mobile)', inp('email', '', 'email', 'autocomplete="off"'))}
    ${field('Starts with what', `<select name="role">${['teacher', 'desk'].concat(isOwner() ? ['admin'] : []).map(r => opt(r, ROLE_MANY[r] + ' have')).join('')}</select>`)}<div class="full"><button class="btn pri">Add</button></div></form>`),
  'staff-edit': d => { const p = S._staff[d.id]; modal(p.name, `<form class="form" data-form="staffedit" data-id="${p.id}">${field('Name', inp('name', p.name, 'text', 'required autocomplete="off"'))}${field('Mobile (they sign in with it)', inp('mobile', p.mobile || '', 'tel', 'autocomplete="off" placeholder="0412 345 678"'))}${field('Email', inp('email', p.email || '', 'email', 'autocomplete="off"'), 'full')}<div class="full"><button class="btn pri">Save</button></div></form>`); },
  'pin-new': d => pinBox(S._staff[d.id]),
  'pin-mine': () => { const p = S._staff[S.me.id] || S.me; if (m9(p.mobile).length !== 9) return toast('Your mobile isn\'t on your staff record yet. Ask an owner to add it in Settings, Staff access.'); pinBox(p); },
  'pin-share': d => guard(async () => { const p = S._staff[d.id], nm = esc(p.name.split(' ')[0]), link = `${DB.demo ? location.origin : 'https://hub.ascendance-online.com'}/pin/${DB.demo ? '?demo=1' : ''}#${await DB.rpc('pin_link', { p_staff: d.id })}`;
    modal('Link for ' + p.name.split(' ')[0], `<p class="small" style="margin-top:0">Send this to ${nm}. They choose their own PIN with it. It works once, for 3 days, and any earlier link has stopped working.</p><input readonly id="pinLink" value="${esc(link)}" aria-label="Link" onclick="this.select()"><div class="row" style="margin-top:12px"><button class="btn pri" data-act="copy-text" data-v="${esc(link)}">Copy link</button>${navigator.share ? '<button class="btn" data-act="pin-send">Share</button>' : ''}</div>`); accInfo(); }),
  'pin-send': () => { navigator.share({ text: 'Choose your Ascendance Hub PIN: ' + $('#pinLink').value }).catch(() => {}); },
  'pin-text': d => { const p = S._staff[d.id], nm = p.name.split(' ')[0]; if (!confirm(`Text ${p.name} on ${p.mobile}?\n\n"Ascendance: Hi ${nm}, choose your staff PIN for the hub here: (link) The link works once and runs out in 3 days."`)) return;
    guard(async () => { const r = await DB.fn('staff-pin', { act: 'text', staff: d.id }); if (!r.ok) throw new Error(r.error); await accInfo(); }, 'Texted to ' + nm); }
});
// staff watch the lesson videos in the GHL course, which opens for contacts with this tag. The staff function looks before it adds it.
const hasCourse = p => !!p.email && (S.ghl_contacts || []).some(c => (c.email || '').toLowerCase() === p.email.toLowerCase() && (c.tags || []).some(t => t.trim().toLowerCase() === 'ada staff full access'));
async function giveCourse(p) { const r = await DB.fn('staff', { id: p.id }); if (!r.ok) throw new Error(r.error); await refresh(['ghl_contacts']); return r.had ? `${p.name.split(' ')[0]} already has the GHL course` : `${p.name.split(' ')[0]} now has the GHL course`; }
const staffBits = (f, v) => { const mobile = blank(v.mobile), email = blank(v.email); if (UX.bad(f, [[!mobile && !email && f.mobile, 'Add a mobile or an email, so they can sign in.'], [mobile && !/^(61|0)?4\d{8}$/.test(mobile.replace(/\D/g, '')) && f.mobile, 'Check the mobile. It should look like 0412 345 678.']])) return null; return { name: v.name.trim(), mobile, email: email && email.toLowerCase() }; };
FORMS.staff = async (f, v) => { const x = staffBits(f, v); if (!x) return; const r = [].concat(await DB.insert('staff', Object.assign(x, { role: v.role })))[0]; closeModal(); UI.accOpen = r.id; UI.accGrp = ''; UI.accQ = ''; await refresh(['staff']); accInfo();
  let more = ''; if (x.email) try { more = ' ' + await giveCourse(r) + '.'; } catch (e) { console.error('course access', e); more = ' The GHL course didn\'t open for them: tap Give course access to try again.'; }
  toast((x.mobile ? 'Added. Now set their PIN, or send them a link to choose one.' : 'Added. They can sign in with that email.') + more); const c = document.getElementById('acc-' + r.id); if (c) c.scrollIntoView({ block: 'start' }); };
FORMS.staffedit = async (f, v) => { const x = staffBits(f, v); if (!x) return; await DB.update('staff', f.dataset.id, x); closeModal(); await refresh(['staff']); toast('Saved'); };
FORMS.pinset = async (f, v) => { if (!/^(\d{4}|\d{6})$/.test(v.pin.trim())) return UX.bad(f, [[f.pin, 'Use 4 or 6 numbers.']]); try { await DB.rpc('pin_set', { p_staff: f.dataset.id, p_pin: v.pin.trim() }); } catch (e) { return UX.bad(f, [[f.pin, e.message]]); } closeModal(); toast('PIN saved. It works now.'); accInfo(); };

function closuresCard() {
  const t = today(), list = closures();
  return `<div class="card" style="margin-top:14px"><div class="row between"><h2 style="margin:0">Studio closures</h2><button class="btn sm pri" data-act="cl-new">Add a closure</button></div>
    <p class="muted small">Breaks and holidays. On these days there are no classes on My Day, the kiosk or the foyer TV, rolls say closed, the parent app shows no classes, and the break doesn't count as anyone missing class.</p>
    ${list.length ? `<div class="list">${list.map((c, i) => `<div class="item"><div class="grow"><div class="t">${esc(c.name || 'Studio closed')} ${c.to < t ? chip('Past') : c.from <= t ? chip('On now', 'warn') : chip('Coming up', 'brand')}</div><div class="s">${fmtD(c.from)} to ${fmtD(c.to)} · back ${fmtLong(addDays(c.to, 1))}</div></div><button class="btn sm" data-act="cl-del" data-i="${i}">Remove</button></div>`).join('')}</div>` : '<p class="empty">No closures yet.</p>'}</div>`;
}
async function saveClosures(list) { await DB.upsert('settings', { key: 'closures', value: list }, 'key'); }
Object.assign(ACT, {
  'cl-new': () => modal('Add a studio closure', `<form class="form" data-form="cl-new">${field('Name', inp('name', 'Summer break', 'text', 'required'), 'full')}${field('First day closed', inp('from', '', 'date', 'required'))}${field('Last day closed', inp('to', '', 'date', 'required'))}${may('calendar.public') ? '<label class="check full"><input type="checkbox" name="pub" value="1"> Show it on the public calendar</label>' : ''}<div class="full"><button class="btn pri">Save</button></div></form>`),
  'cl-del': d => { const list = closures(), c = list[+d.i]; if (!c || !confirm(`Remove "${c.name}"?`)) return; guard(async () => { list.splice(+d.i, 1); await saveClosures(list); audit('closure_removed', c); await refresh(['settings']); }, 'Removed'); }
});
FORMS['cl-new'] = async (f, v) => {
  if (v.to < v.from) { toast('The last day must be on or after the first day'); return; }
  const c = { name: v.name, from: v.from, to: v.to, by: S.me.id, at: new Date().toISOString() }; if (v.pub) c.public = true;
  await saveClosures(closures().concat([c])); audit('closure_added', c); closeModal(); await refresh(['settings']); toast('Saved');
};

// ---------- Yearly calendar (30 Dec 2026): the whole year for staff, and /calendar/ for families. Drawn by calendar.js. ----------
// Works like the events calendar in AMA OS: one list by month, a switch on each date for whether families see it, and editing in place.
// Events, closures and parties come from their own screens; calendar_items holds everything else. Loaded when the screen opens, and
// again every 20 seconds while it is showing, so two people planning see each other's changes.
const CAL = { view: 'list', y: 0, mo: '', q: '', type: '', month: '', show: 'all', edit: '', themes: false, early: false, typed: false, busy: false, err: '' };
const CAL_KINDS = [['studio', 'Studio date'], ['watch', 'Watch week'], ['dress', 'Dress-up day or week'], ['rehearsal', 'Rehearsal'], ['deadline', 'Due date'], ['school', 'School holidays'], ['holiday', 'Public holiday'], ['staff', 'Staff only: training, meetings, leave']];
const calYear = () => CAL.y || +addDays(today(), 31).slice(0, 4); // from December it opens on next year
const calUrl = id => hubBase() + '/calendar/' + (id ? '?e=' + encodeURIComponent(id) + (DB.demo ? '&demo=1' : '') : DB.demo ? '?demo=1' : '');
const calOpen = () => CAL.edit || CAL.themes; // a form is open in the list: don't redraw under it
async function calLoad2(quiet) {
  if (CAL.busy) return; CAL.busy = true; const T = ['calendar_items', 'events', 'event_groups', 'settings'], sum = () => JSON.stringify(T.map(t => S[t])), was = sum();
  try { await load(T); CAL.err = ''; } catch (e) { if (!quiet) CAL.err = e.message; } CAL.busy = false;
  if (route().name === 'calendar' && (!quiet || was !== sum()) && !calOpen() && !$('#modal') && !$('#qs')) { UI.keepScroll = true; draw(); }
}
setInterval(() => { if (S.me && S.calendar_items && route().name === 'calendar' && !document.hidden && !calOpen() && !$('#modal') && !$('#qs')) calLoad2(true); }, 20000);
function calItems() {
  const t5 = t => t ? t.slice(0, 5) : undefined, out = (S.calendar_items || []).map(i => ({ id: 'i-' + i.id, src: 'item', rid: i.id, kind: i.kind, title: i.title, from: i.start_date, to: i.end_date || i.start_date, start: t5(i.start_time), end: t5(i.end_time), place: i.place, ages: i.ages, blurb: i.blurb, notes: i.notes, url: i.link, cancelled: i.cancelled, photo: i.photo, pub: i.is_public }));
  if (may('events.list:read')) (S.events || []).forEach(e => {
    const gs = evGroups(e.id), days = uniq(gs.map(g => g.date).filter(Boolean)).sort(), ts = uniq(gs.filter(g => g.start_time).map(g => t5(g.start_time) + '|' + (t5(g.end_time) || ''))), all = days.concat(e.date || [], e.date && e.end_date || []).sort(); if (!all.length) return;
    const [a, b] = ts.length === 1 ? ts[0].split('|') : [], d = e.details || {};
    out.push({ id: 'e-' + e.id, src: 'event', rid: e.id, kind: e.kind, title: e.name, from: all[0], to: all[all.length - 1], days: days.length ? days : undefined, start: a, end: b || undefined, times: d.times, place: e.venue, ages: d.ages, blurb: d.tagline, notes: e.notes, pub: e.pack === 'live' || !!e.show_public, live: e.pack === 'live' });
  });
  closures().forEach(c => out.push({ id: `c-${c.from}-${c.to}`, src: 'closure', kind: 'closed', title: c.name || 'Studio closed', from: c.from, to: c.to, pub: c.public === true }));
  if (may('parties.list:read')) (S.parties || []).filter(p => p.date && ['booked', 'done'].includes(p.status)).forEach(p => out.push({ id: 'p-' + p.id, src: 'party', kind: 'birthday', title: (p.child_name || p.contact_name) + '\'s party', from: p.date, to: p.date, start: t5(p.start_time), place: p.room }));
  return out;
}
const calHols = y => (S.calendar_items || []).filter(i => ['school', 'holiday'].includes(i.kind) && !i.is_public && i.start_date.slice(0, 4) <= y && (i.end_date || i.start_date).slice(0, 4) >= y);
const calFind = id => calItems().find(i => i.id === id);
SCREENS.calendar = () => {
  if (!S.calendar_items) { if (CAL.err) return head('Yearly calendar', '') + `<div class="card"><p>The calendar didn't load. Check your connection and try again.</p><button class="btn" data-act="cal-retry">Try again</button></div>`; calLoad2(); return head('Yearly calendar', '') + '<div class="card"><p class="muted" style="margin:0">Opening the calendar…</p></div>'; }
  const y = calYear(), t = today(), all = calItems(), q = CAL.q.trim().toLowerCase(), hols = calHols(y), n = Cal.real(all).filter(i => i.pub && i.to >= t).length, grid = CAL.view === 'month';
  const fits = i => (CAL.show === 'all' || (CAL.show === 'on') === !!i.pub) && (!CAL.type || Cal.group(i) === CAL.type) && (!q || [i.title, Cal.kindName(i), i.place, i.ages, i.blurb, i.notes].join(' ').toLowerCase().includes(q));
  const l = Cal.sort(Cal.real(all).filter(i => fits(i) && (grid || (i.from.slice(0, 4) == y || i.from.slice(0, 4) < y && i.to.slice(0, 4) == y && y == t.slice(0, 4)) && (!CAL.month || +i.from.slice(5, 7) === +CAL.month)))), was = l.filter(i => i.to < t), hide = !CAL.early && !q && !CAL.month && was.length && was.length < l.length, rows = hide ? l.filter(i => i.to >= t) : l;
  const seg = (k, v, w) => `<button type="button" data-act="cal-set" data-k="${k}" data-v="${v}" class="${CAL[k] === v ? 'on' : ''}" aria-pressed="${CAL[k] === v}">${w}</button>`;
  let m = ''; const list = rows.map(i => { const k = i.from.slice(0, 7), th = Cal.theme(k, all), h = k === m ? '' : `<div class="cal-mh">${Cal.bar(k)}<h2>${Cal.mon(k + '-01')}${k.slice(0, 4) == y ? '' : ' ' + k.slice(0, 4)}</h2>${th ? `<span class="th">Month of <b>${esc(th)}</b></span>` : ''}</div>`; m = k; return h + calRow(i); }).join('');
  return head('Yearly calendar', `${n ? `${n} coming date${n === 1 ? '' : 's'} on the public page` : 'Nothing is on the public page yet'}. Changes show there within 15 seconds.`, `<a class="btn" href="${esc(calUrl())}" target="_blank" rel="noopener">Open the public page</a><button class="btn" data-act="copy-url" data-u="${esc(calUrl())}">Copy its link</button><button class="btn" data-act="cal-themes">Monthly themes</button><button class="btn pri" data-act="cal-new">${icon('plus')} Add a date</button>`) +
    (CAL.themes ? calThemes(y, all) : '') + (CAL.edit === 'new' ? `<section class="card" style="margin-bottom:14px"><h2>Add a date</h2>${calForm({}, CAL.day)}</section>` : '') +
    `<div class="cal-bar no-print"><div class="seg" role="group" aria-label="View">${seg('view', 'list', 'List')}${seg('view', 'month', 'Month')}</div><input id="calq" type="search" placeholder="Search dates" aria-label="Search dates" value="${esc(CAL.q)}">
      <select id="calt" aria-label="Type">${opt('', 'Every type', CAL.type)}${Object.entries(Cal.GROUPS).map(([k, w]) => opt(k, w, CAL.type)).join('')}</select>${grid ? '' : `<select id="calm" aria-label="Month">${opt('', 'Every month', CAL.month)}${Array.from({ length: 12 }, (_, i) => opt(i + 1, Cal.mon(`2027-${String(i + 1).padStart(2, '0')}-01`), CAL.month)).join('')}</select>`}
      <div class="seg" role="group" aria-label="Which dates">${seg('show', 'all', 'All')}${seg('show', 'on', 'On')}${seg('show', 'off', 'Off')}</div><span class="grow"></span>${grid ? '' : `<div class="row"><button class="btn" data-act="cal-year" data-v="${y - 1}" aria-label="${y - 1}">‹</button><b>${y}</b><button class="btn" data-act="cal-year" data-v="${y + 1}" aria-label="${y + 1}">›</button></div>`}</div>
    ${hols.length && !grid ? `<p style="margin:12px 0 0"><button class="btn sm" data-act="cal-hols" data-v="${y}">Show ${y} school and public holidays to families</button></p>` : ''}
    ${grid ? `<div style="margin-top:18px">${Cal.month(CAL.mo || (y == t.slice(0, 4) ? t.slice(0, 7) : y + '-01'), l.concat(all.filter(i => i.kind === 'theme')), { today: t, add: true })}</div>` : (hide ? `<p style="margin:14px 0 0"><button class="btn sm" data-act="cal-early">Show ${was.length} earlier date${was.length === 1 ? '' : 's'}</button></p>` : '') + (list || `<p class="muted" style="margin:24px 0">${q || CAL.type || CAL.month || CAL.show !== 'all' ? 'Nothing matches.' : `Nothing in ${y} yet.`}</p>`)}`;
};
const calSpan = i => i.from === i.to ? fmtD(i.from) : Cal.when(i).replace(/ \d{4}$/, '');
function calRow(i) {
  const open = i.src === 'item' && CAL.edit === i.rid, own = i.src === 'item' && may('calendar.dates') && (!i.pub || may('calendar.public')), go = i.src === 'event' ? ['#/events/' + i.rid, 'Open'] : i.src === 'party' && canOpen('parties') ? ['#/parties', 'Open'] : i.src === 'closure' && may('settings.closures:read') ? ['#/settings', 'Open'] : null;
  return `<article class="cal-row g-${Cal.group(i)} ${i.cancelled ? 'off' : ''} ${i.to < today() ? 'was' : ''}" data-row="${esc(i.id)}"><div class="dt"><b>${esc(calSpan(i))}</b><span>${esc(Cal.times(i))}</span></div>
    <div><div class="t">${esc(i.title)}</div><div class="m">${i.cancelled ? chip('Cancelled', 'err') : ''}${esc([Cal.kindName(i), i.place, i.ages].filter(Boolean).join(' · '))}</div>${i.notes ? `<div class="m">Staff notes: ${esc(i.notes)}</div>` : ''}</div>
    <div class="do">${calPubBtn(i)}${own ? `<button class="btn" data-act="${open ? 'cal-close' : 'cal-edit'}" data-id="${i.rid}">${open ? 'Close' : 'Edit'}</button>` : go ? `<a class="btn" href="${go[0]}">${go[1]}</a>` : ''}</div>
    ${open && own ? `<div class="ed">${calForm(S.calendar_items.find(x => x.id === i.rid))}<div class="mv"><span class="muted small">Move it:</span>${[[-7, '1 week earlier'], [-1, '1 day earlier'], [1, '1 day later'], [7, '1 week later']].map(([d, w]) => `<button class="btn sm" data-act="cal-shift" data-id="${i.rid}" data-n="${d}">${w}</button>`).join('')}</div>
      <div class="mv"><button class="btn sm" data-act="cal-dup" data-id="${i.rid}">Copy it to a new date</button>${i.pub ? `<a class="btn sm" href="${esc(calUrl(i.id))}" target="_blank" rel="noopener">Open its public page</a>` : ''}<button class="btn sm" data-act="cal-off" data-id="${i.rid}" data-v="${i.cancelled ? '' : 1}">${i.cancelled ? 'It\'s back on' : 'Mark as cancelled'}</button><button class="btn sm danger" data-act="cal-del" data-id="${i.rid}">Delete</button></div></div>` : ''}</article>`;
}
// the switch: on means families see it. An event whose booking page is live is always on, and only shows as a label to people who can't change it.
function calPubBtn(i) {
  if (i.kind === 'staff' || i.src === 'party') return '<span class="muted small">Staff only</span>'; if (i.live) return chip('Live', 'ok');
  const [act, need] = i.src === 'item' ? ['cal-pub', 'calendar.dates+calendar.public'] : i.src === 'closure' ? ['cal-cl-pub', 'settings.closures+calendar.public'] : ['cal-ev-pub', 'events.approve'];
  return may(need) ? `<button type="button" class="sw" role="switch" aria-checked="${!!i.pub}" aria-label="Show ${esc(i.title)} to families" title="${i.pub ? 'On: families can see it' : 'Off: only staff can see it'}" data-act="${act}" data-id="${esc(i.rid || i.id)}" data-v="${i.pub ? '' : 1}"></button>` : i.pub ? chip('Public', 'ok') : '<span class="muted small">Not public</span>';
}
const calThemes = (y, all) => `<section class="card" style="margin-bottom:14px"><h2>Monthly themes for ${y}</h2><p class="muted small">"January is the month of Confidence." Families see it at the top of the public page and on each month. Leave a month empty to have none.</p>
  <form data-form="caltheme" data-y="${y}"><div class="cal-th">${Array.from({ length: 12 }, (_, i) => { const m = `${y}-${String(i + 1).padStart(2, '0')}`; return `<label class="f"><span>${Cal.bar(m)}${Cal.mon(m + '-01')}</span>${inp('m' + (i + 1), Cal.theme(m, all), 'text', 'maxlength="40"')}</label>`; }).join('')}</div><div class="row" style="margin-top:14px"><button class="btn pri">Save themes</button><button type="button" class="btn" data-act="cal-close">Close</button></div></form></section>`;
const calSeen = i => i.src === 'party' || i.kind === 'staff' ? 'Staff only.' : i.live ? 'Families can see this, because its booking page is live.' : i.pub ? 'Families can see this on the public calendar.' : 'Only staff can see this.';
function calForm(i = {}, day) {
  const pub = may('calendar.public');
  return `<form class="form" data-form="calitem" ${i.id ? `data-id="${i.id}"` : ''}>${field('What is it?', inp('title', i.title || '', 'text', 'required maxlength="120" placeholder="e.g. Parent watch week"'), 'full')}
    ${field('Type', `<select name="kind">${CAL_KINDS.map(([k, l]) => opt(k, l, i.kind || 'studio')).join('')}</select>`, 'full')}
    ${field('First day', inp('start_date', i.start_date || day || '', 'date', 'required'))}${field('Last day (if more than one)', inp('end_date', i.end_date || '', 'date'))}
    ${field('Starts (optional)', inp('start_time', (i.start_time || '').slice(0, 5), 'time'))}${field('Finishes (optional)', inp('end_time', (i.end_time || '').slice(0, 5), 'time'))}
    ${field('Where (optional)', inp('place', i.place || '', 'text', 'maxlength="160"'))}${field('Who for (optional)', inp('ages', i.ages || '', 'text', 'maxlength="80" placeholder="e.g. Tiny and Shooting Stars"'))}
    ${field('What families should know (optional)', `<textarea name="blurb" rows="3" maxlength="1200">${esc(i.blurb || '')}</textarea>`, 'full')}${field('Link for families (optional)', inp('link', i.link || '', 'url', 'maxlength="400" pattern="https://.*" title="A web address that starts with https://" placeholder="https://"'), 'full')}
    ${field('Staff notes: families never see these', `<textarea name="notes" rows="2" maxlength="1200">${esc(i.notes || '')}</textarea>`, 'full')}
    ${pub ? `<div class="full"><span class="f">Photo on its public page</span><div class="cal-ph">${Object.entries(Cal.PHOTOS).map(([k, w]) => `<label title="${w}"><input type="radio" name="photo" value="${k}" ${(i.photo || Cal.photo({ kind: i.kind || 'studio' }).match(/(\w+)\.webp/)[1]) === k ? 'checked' : ''} aria-label="${w}"><img src="img/trial/${k}.webp" alt="" loading="lazy"></label>`).join('')}</div></div>
    <label class="check full"><input type="checkbox" name="is_public" value="1" ${i.is_public ? 'checked' : ''}> Show it to families on the public calendar</label>` : '<p class="muted small full" style="margin:0">Only staff will see this. A manager can show it to families.</p>'}
    <div class="full"><button class="btn pri">${i.id ? 'Save' : 'Add to the calendar'}</button>${i.id ? '' : ' <button type="button" class="btn" data-act="cal-close">Close</button>'}</div></form>`;
}
const calSave = async (id, patch, what) => { const r = await DB.update('calendar_items', id, patch); if (!r.length) throw new Error('that date is gone, or your permissions don\'t include changing it'); audit(what, { id, title: r[0].title }); closeModal(); await refresh(['calendar_items']); };
Object.assign(ACT, {
  'cal-retry': () => { CAL.err = ''; calLoad2(); draw(); }, 'cal-year': d => calGo(() => { CAL.y = +d.v; CAL.mo = ''; }), 'cal-set': d => calGo(() => { CAL[d.k] = d.v; }), 'cal-mo': d => calGo(() => { CAL.mo = d.v; CAL.y = +d.v.slice(0, 4); }), 'cal-early': () => calGo(() => { CAL.early = true; }), 'cal-close': () => calGo(() => {}),
  'cal-day': d => { const l = Cal.sort(Cal.real(calItems()).filter(i => Cal.on(i, d.d)));
    modal(fmtLong(d.d), `${l.length ? l.map(i => `<button class="btn cal-day" style="justify-content:flex-start" data-act="cal-open" data-id="${esc(i.id)}">${esc(i.title)}${Cal.times(i) ? ', ' + esc(Cal.times(i)) : ''}</button>`).join('') : '<p class="muted">Nothing on this day.</p>'}
      <div class="row" style="margin-top:14px">${may('calendar.dates') ? `<button class="btn pri" data-act="cal-new" data-d="${d.d}">Add a date</button>` : ''}${may('events.build') ? `<a class="btn" href="#/build/${d.d}">Plan an event</a>` : ''}</div>`, { nofocus: true }); },
  'cal-open': d => { const i = calFind(d.id); if (!i) return toast('That date has gone'); const own = i.src === 'item' && may('calendar.dates'), locked = own && i.pub && !may('calendar.public');
    modal(i.title, `<p class="muted small" style="margin:-6px 0 10px">${esc(Cal.kindName(i))}${i.cancelled ? ' · ' + chip('Cancelled', 'err') : ''}</p><dl class="cal-f">${Cal.facts(i)}</dl>${i.blurb ? `<p style="white-space:pre-line">${esc(i.blurb)}</p>` : ''}${i.url ? `<p><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${esc(i.url)}</a></p>` : ''}${i.notes ? `<p class="small" style="white-space:pre-line"><b>Staff notes:</b> ${esc(i.notes)}</p>` : ''}
      <p class="small muted">${calSeen(i)}${locked ? ' A manager has to change it.' : ''}</p>
      <div class="row">${own && !locked ? `<button class="btn pri" data-act="cal-edit" data-id="${i.rid}">Edit</button>` : ''}${i.src === 'event' ? `<a class="btn" href="#/events/${i.rid}">Open the event</a>` : ''}${i.src === 'party' && canOpen('parties') ? '<a class="btn" href="#/parties">Open parties</a>' : ''}${i.src === 'closure' && may('settings.closures:read') ? '<a class="btn" href="#/settings">Change it in Settings</a>' : ''}</div>`, { nofocus: true }); },
  'cal-themes': () => calGo(() => { CAL.themes = true; }, true),
  'cal-new': d => calGo(() => { CAL.edit = 'new'; CAL.day = d.d || ''; }, true),
  'cal-edit': d => calGo(() => { const i = S.calendar_items.find(x => x.id === d.id); if (!i) return; Object.assign(CAL, { edit: d.id, view: 'list', y: +i.start_date.slice(0, 4), early: CAL.early || (i.end_date || i.start_date) < today() }); }, true),
  'cal-shift': d => { const i = S.calendar_items.find(x => x.id === d.id); if (!i || !calLeave()) return; guard(async () => { CAL.typed = false; await calSave(d.id, { start_date: addDays(i.start_date, +d.n), end_date: i.end_date ? addDays(i.end_date, +d.n) : null }, 'calendar_moved'); }, `Moved to ${fmtD(addDays(i.start_date, +d.n))}`); },
  'cal-dup': d => { const i = S.calendar_items.find(x => x.id === d.id); if (!i || !calLeave()) return; guard(async () => { CAL.typed = false; const r = await DB.insert('calendar_items', Object.fromEntries(['title', 'kind', 'start_date', 'end_date', 'start_time', 'end_time', 'place', 'ages', 'blurb', 'notes', 'link', 'photo'].map(k => [k, i[k] ?? null]))); audit('calendar_added', { id: r.id, title: r.title, copy_of: d.id }); CAL.edit = r.id; await refresh(['calendar_items']); }, 'Copied. Now set its date.'); },
  'cal-pub': d => guard(() => calSave(d.id, { is_public: !!d.v }, d.v ? 'calendar_shown' : 'calendar_hidden'), d.v ? 'Families can see it now' : 'Hidden from families'),
  'cal-hols': d => guard(async () => { const l = calHols(d.v); for (const i of l) await DB.update('calendar_items', i.id, { is_public: true }); audit('calendar_shown', { year: d.v, holidays: l.length }); await refresh(['calendar_items']); }, 'Families can see them now'),
  'cal-off': d => guard(() => calSave(d.id, { cancelled: !!d.v }, d.v ? 'calendar_cancelled' : 'calendar_back_on'), 'Saved'),
  'cal-del': d => { const i = S.calendar_items.find(x => x.id === d.id); if (!i || !confirm(`Delete "${i.title}"? This can't be undone.${i.is_public ? ' If families have seen it, Mark as cancelled tells them.' : ''}`)) return; guard(async () => { await DB.del('calendar_items', d.id); audit('calendar_deleted', { id: d.id, title: i.title, start_date: i.start_date }); CAL.edit = ''; CAL.typed = false; closeModal(); await refresh(['calendar_items']); }, 'Deleted'); },
  'cal-ev-pub': d => guard(async () => { const r = await DB.update('events', d.id, { show_public: !!d.v }); if (!r.length) throw new Error('that event is gone'); audit(d.v ? 'event_shown' : 'event_hidden', { id: d.id, name: r[0].name }); closeModal(); await refresh(['events']); }, d.v ? 'Families can see it now' : 'Hidden from families'),
  'cal-cl-pub': d => guard(async () => { await load(['settings']); const c = closures(), hit = c.filter(x => `c-${x.from}-${x.to}` === d.id); if (!hit.length) throw new Error('that closure is gone'); hit.forEach(x => { if (d.v) x.public = true; else delete x.public; }); await saveClosures(c); audit(d.v ? 'closure_shown' : 'closure_hidden', { from: hit[0].from, to: hit[0].to }); closeModal(); await refresh(['settings']); }, d.v ? 'Families can see it now' : 'Hidden from families')
});
// moving off a form that has been typed in asks first
const calLeave = () => !CAL.typed || !calOpen() || confirm('Leave without saving what you typed?');
function calGo(fn, top) { if (!calLeave()) return; Object.assign(CAL, { edit: '', themes: false, typed: false }); fn(); closeModal(); UI.keepScroll = true; draw(); const f = top && $('#main form[data-form^=cal]'); if (f) { f.scrollIntoView({ block: 'center' }); const i = f.querySelector('input'); if (i) i.focus({ preventScroll: true }); } }
for (const k of ['cal-pub', 'cal-hols', 'cal-off', 'cal-del', 'cal-ev-pub', 'cal-cl-pub']) { const f = ACT[k]; ACT[k] = d => { if (calLeave()) { CAL.typed = false; f(d); } }; } // these redraw the list too
document.addEventListener('input', e => { const x = e.target; if (x.id === 'calq') { CAL.q = x.value; if (calLeave()) calGo(() => {}); } else if (x.closest && x.closest('#main form[data-form^=cal]')) CAL.typed = true; });
document.addEventListener('change', e => { const x = e.target; if (x.id === 'calt' || x.id === 'calm') calGo(() => { CAL[x.id === 'calt' ? 'type' : 'month'] = x.value; }); });
addEventListener('hashchange', () => { if (route().name !== 'calendar') Object.assign(CAL, { edit: '', themes: false, typed: false }); });
FORMS.caltheme = async (f, v) => {
  for (let n = 1; n <= 12; n++) {
    const day = `${f.dataset.y}-${String(n).padStart(2, '0')}-01`, w = (v['m' + n] || '').trim(), was = S.calendar_items.find(i => i.kind === 'theme' && i.start_date === day);
    if (w === (was ? was.title : '')) continue;
    if (!w) await DB.del('calendar_items', was.id); else if (was) await DB.update('calendar_items', was.id, { title: w }); else await DB.insert('calendar_items', { title: w, kind: 'theme', start_date: day, is_public: true });
  }
  audit('calendar_themes', { year: f.dataset.y }); CAL.themes = false; CAL.typed = false; await refresh(['calendar_items']); toast('Saved');
};
FORMS.calitem = async (f, v) => {
  const end = v.end_date && v.end_date !== v.start_date ? v.end_date : null, pub = v.is_public === '1';
  if (UX.bad(f, [end && end < v.start_date && [f.end_date, 'The last day must be after the first day.'], v.end_time && !v.start_time && [f.start_time, 'Add when it starts.'], v.end_time && v.start_time && !end && v.end_time <= v.start_time && [f.end_time, 'It must finish after it starts.'], pub && v.kind === 'staff' && [f.kind, 'Staff only dates can\'t be shown to families. Pick another type, or untick the box.']])) return;
  const row = { title: v.title.trim(), kind: v.kind, start_date: v.start_date, end_date: end, start_time: v.start_time || null, end_time: v.end_time || null, place: blank(v.place), ages: blank(v.ages), blurb: blank(v.blurb), link: blank(v.link), notes: blank(v.notes) }; if (may('calendar.public')) { row.is_public = pub; row.photo = blank(v.photo); }
  if (f.dataset.id) { CAL.typed = false; CAL.edit = ''; await calSave(f.dataset.id, row, 'calendar_edited'); } else { const r = await DB.insert('calendar_items', row); audit('calendar_added', { id: r.id, title: r.title, is_public: !!r.is_public }); CAL.y = +row.start_date.slice(0, 4); CAL.typed = false; CAL.edit = ''; await refresh(['calendar_items']); }
  toast(pub ? 'Saved. Families can see it.' : 'Saved');
};

// ---------- Planning an event (22 Dec 2026, Mark; rebuilt 30 Dec 2026, Tate) ----------
// One page: what it is, tap the days, times, places and price, then the words and photos, with the booking page beside it as you go.
// Families can book online (camps, workshops, parties…), or staff put children in (shows and exams). For online events the hub also
// drafts the texts, the family email, the flyer and social posts. Nothing goes live or out until an owner approves the event.
const EVB_KINDS = {
  camp: { label: 'Holiday camp', d: 'Full or half days over the school holidays', eg: 'Summer Holiday Camp', multi: true, online: true, start: '09:00', end: '15:00', fee: 80, cap: 30, ages: '5 to 12' },
  workshop: { label: 'Workshop', d: 'A special class or a few sessions', eg: 'Aerial Silks Workshop', multi: true, online: true, start: '10:00', end: '12:00', fee: 35, cap: 20, ages: '5 to 12' },
  pno: { label: "Parents' Night Out", d: 'Kids dance and play, parents get a night off', eg: "Parents' Night Out", online: true, start: '17:30', end: '21:00', fee: 45, cap: 30, ages: '4 to 12' },
  party: { label: 'Studio party', d: 'A studio party for students and friends', eg: 'Halloween Party', online: true, start: '16:00', end: '18:00', fee: 25, cap: 40, ages: '4 to 12' },
  demo: { label: 'Demo day', d: 'Families watch a class and see the progress', eg: 'Watch Week', multi: true, online: true, start: '10:00', end: '13:00', fee: 0, cap: 100, ages: 'All ages' },
  concert: { label: 'Concert', d: 'Students perform for families', eg: 'End of Year Concert', start: '17:00', end: '19:00', fee: 0, cap: 150, ages: 'All ages' },
  exam: { label: 'Exam', d: 'Students sit a level', eg: 'Acro exams', start: '09:00', end: '15:00', fee: 0, cap: '', ages: '' },
  competition: { label: 'Competition', d: 'Students compete', eg: 'Sydney Dance Eisteddfod', multi: true, start: '08:00', end: '17:00', fee: 0, cap: '', ages: '' },
  other: { label: 'Something else', d: 'Anything else at the studio', eg: 'Photo day', multi: true, start: '09:00', end: '15:00', fee: 0, cap: '', ages: '' }
};
// [name, main colour, second colour]. White words sit on the main colour, so it stays dark enough to read.
const EVB_THEMES = { stars: ['Ascendance purple', '#742083', '#ee2a7f'], sunshine: ['Summer', '#a8430a', '#ffc247'], night: ['Spotlight', '#1d1238', '#f5b301'], sea: ['Splash', '#0a5c80', '#8fdcd5'] };
const hubBase = () => ((S.ghl && S.ghl.hub_url) || location.origin).replace(/\/$/, '');
const eventUrl = e => e && e.slug ? (DB.demo ? location.origin : hubBase()) + '/e/?s=' + encodeURIComponent(e.slug) + (DB.demo ? '&demo=1' : '') : '';
const evPreviewUrl = e => eventUrl(e) + (e.pack === 'live' ? '' : '&p=' + encodeURIComponent(e.preview_token || ''));
const evbK = a => EVB_KINDS[a.kind] || EVB_KINDS.camp;
const evbDays = a => (a.days || []).slice().sort();
const evbOnline = a => a.online ?? !!evbK(a).online;
const evbV = (a, k) => a[k] ?? evbK(a)[k] ?? '';
const evbStart = a => { UI.evb = { a: Object.assign({ days: [], themes: {} }, a) }; closeModal(); goTo('#/build'); };
/** The answers behind an event that is already there. */
function evbFrom(e) {
  const d = e.details || {}, gs = evSess(e), g = gs[0] || {}, days = uniq(gs.map(x => x.date).filter(Boolean));
  return { kind: e.kind, name: e.name, notes: e.notes || '', days: days.length ? days : e.date ? [e.date] : [], themes: Object.fromEntries(gs.filter(x => x.date && x.name !== fmtD(x.date) && x.name !== e.name).map(x => [x.date, x.name])),
    start: (g.start_time || d.start || evbK(e).start || '').slice(0, 5), end: (g.end_time || d.end || evbK(e).end || '').slice(0, 5), fee: g.fee ?? evbK(e).fee, cap: g.capacity ?? '', ages: d.ages || '', venue: e.venue || '', online: !!e.slug, about: d.about || '', includes: d.includes || '', bring: d.bring || '', members: d.members || '', friend: d.friend || '', theme: d.theme || 'stars', photos: d.photos || [], cover: d.cover || '', day_notes: Object.assign({}, d.day_notes) };
}
function evbCal(a) {
  const t = today(), first = evbDays(a)[0], m = a.month || (first && first > t ? first : t).slice(0, 7), [y, n] = m.split('-').map(Number), from = `${m}-01`, start = addDays(from, -dow(from)), last = iso(new Date(y, n, 0)), on = new Set(a.days || []), old = evbK(a).multi; let out = '';
  for (let w = start; w <= last; w = addDays(w, 7)) {
    out += old ? `<button type="button" class="wk" data-act="evb-week" data-v="${w}" aria-label="Monday to Friday, week of ${fmtD(w)}">Week</button>` : '<span></span>';
    for (let i = 0; i < 7; i++) { const d = addDays(w, i), c = closedOn(d); out += d.slice(0, 7) !== m ? '<span></span>' : `<button type="button" id="evb-${d}" data-act="evb-day" data-v="${d}" class="d ${on.has(d) ? 'on' : ''} ${c ? 'shut' : ''}" aria-pressed="${on.has(d)}" ${d < t && !on.has(d) ? 'disabled' : ''} aria-label="${fmtLong(d)}${c ? ', no classes: ' + esc(c.name || 'closed') : ''}" ${c ? `title="No classes: ${esc(c.name || 'closed')}"` : ''}>${parse(d).getDate()}</button>`; }
  }
  const shut = (setting('closures') || []).filter(c => c.from <= last && c.to >= from);
  return `<div class="evb-cal"><div class="mon"><button type="button" class="btn sm" id="evbPrevM" data-act="evb-month" data-v="${addMonths(from, -1).slice(0, 7)}" aria-label="Month before" ${m <= t.slice(0, 7) ? 'disabled' : ''}>‹</button><b>${MONTHS[n - 1]} ${y}</b><button type="button" class="btn sm" id="evbNextM" data-act="evb-month" data-v="${addMonths(from, 1).slice(0, 7)}" aria-label="Month after">›</button></div>
    <div class="g"><span></span>${DAYS.map(d => `<span class="hd">${d.slice(0, 3)}</span>`).join('')}${out}</div>${shut.length ? `<p class="muted small">Striped days have no classes: ${shut.map(c => esc(c.name || 'closed')).join(', ')}. You can still run an event then.</p>` : ''}</div>`;
}
// what families will see, in small
function evbPreview(a) {
  const k = evbK(a), ds = evbDays(a), th = EVB_THEMES[a.theme || 'stars'] || EVB_THEMES.stars, cov = a.cover || (a.photos || [])[0], fee = Number(evbV(a, 'fee')) || 0, inc = String(a.includes || '').split('\n').map(x => x.trim()).filter(Boolean);
  return `<div class="evb-pv" style="--c1:${th[1]};--c2:${th[2]}"><div class="top" ${cov ? `style="background-image:url('${cssUrl(cov)}')"` : ''}></div><div class="nm"><b>${esc(a.name || k.eg)}</b><span>${ds.length ? (ds.length > 1 ? `${fmtD(ds[0])} to ${fmtD(ds[ds.length - 1])}` : fmtLong(ds[0])) : 'Pick the days'}</span></div>
    <dl><div><dt>Time</dt><dd>${fmtT(evbV(a, 'start'))} to ${fmtT(evbV(a, 'end'))}</dd></div>${evbV(a, 'ages') ? `<div><dt>Ages</dt><dd>${esc(evbV(a, 'ages'))}</dd></div>` : ''}<div><dt>Where</dt><dd>${esc(a.venue || '9A Resolution Drive, Caringbah')}</dd></div>${seePrices() ? `<div><dt>Price</dt><dd>${fee ? money(fee) + (ds.length > 1 ? ' a day' : '') : 'Free'}</dd></div>` : ''}</dl>
    ${ds.length > 1 ? `<div class="days">${ds.slice(0, 10).map(d => `<span>${parse(d).getDate()} ${MONTHS[parse(d).getMonth()].slice(0, 3)}${a.themes[d] ? `<small>${esc(a.themes[d])}</small>` : ''}</span>`).join('')}${ds.length > 10 ? `<span>and ${ds.length - 10} more</span>` : ''}</div>` : ''}
    ${inc.length ? `<ul>${inc.slice(0, 5).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<span class="go">Book</span></div>`;
}
// ---------- Claude in the builder (30 Dec 2026, Tate): say what you're planning and it fills in the form. Nothing is saved until Create. ----------
const evbAI = () => may('claude.use') && may('events.build');
const evbLabel = a => evbK(a).label;
/** What Claude is told about an event: its facts only, no families, and no price for people who can't see prices. */
function evbFacts(a, link, e) {
  const see = seePrices(), odd = {}, unset = e && (e.details || {}).price_unset, t0 = `${evbV(a, 'start')} ${evbV(a, 'end')}`;
  if (e) evSess(e).forEach(g => { if (g.date && g.start_time && g.end_time && `${g.start_time.slice(0, 5)} ${g.end_time.slice(0, 5)}` !== t0) odd[g.date] = `${fmtT(g.start_time)} to ${fmtT(g.end_time)}`; });
  return { kind: a.kind, kind_label: evbLabel(a), name: a.name || '', days: evbDays(a), themes: a.themes || {}, day_notes: a.day_notes || {}, day_times: odd, start: evbV(a, 'start'), end: evbV(a, 'end'), ages: evbV(a, 'ages'), venue: a.venue ?? '9A Resolution Drive, Caringbah', cap: evbV(a, 'cap'), fee: see && !unset ? evbV(a, 'fee') : null, online: evbOnline(a), members: see ? a.members || '' : '', includes: a.includes || '', bring: a.bring || '', about: a.about || '', link: link || '',
    voice: (S.events || []).filter(x => ['live', 'closed'].includes(x.pack) && x.id !== (e || {}).id && (x.details || {}).about).sort((x, y) => (y.date || '').localeCompare(x.date || '')).slice(0, 2).map(x => x.details.about) };
}
const evbPast = () => (S.events || []).filter(e => e.date && e.id !== (UI.evb || {}).id && e.status !== 'cancelled').sort((x, y) => y.date.localeCompare(x.date)).slice(0, 6).map(e => { const a = evbFrom(e), gs = evSess(e), d = e.details || {}; return Object.assign({ name: e.name, kind: e.kind, first_day: e.date, days: a.days.length, start: a.start, end: a.end, ages: a.ages, venue: a.venue, places: a.cap, booked: gs.reduce((n, g) => n + evIn(g.id).length, 0), includes: a.includes, bring: a.bring }, seePrices() && e.slug && !d.price_unset && gs[0] ? { fee: gs[0].fee } : {}); });
async function evbClaude(body) { const r = await DB.fn('ai', body); if (!r || !r.ok) throw new Error((r && r.error) || 'Claude didn\'t answer. Try again.'); return r; }
async function evbAsk(text, only) {
  const B = UI.evb, a = B.a, again = !!a.kind; if ((B.ai || {}).busy) return;
  B.ai = Object.assign({}, B.ai, { busy: only ? 'Thinking of themes…' : again ? 'Changing the form…' : 'Filling in the form…', err: '' }); UI.keepScroll = true; draw();
  try {
    const now = again ? evbFacts(a) : null; if (now) { delete now.voice; delete now.link; now.notes = a.notes || ''; }
    const r = await evbClaude({ act: 'event_draft', text, today: today(), now, past: evbPast(), closures: (setting('closures') || []).filter(c => c.to >= today()).map(c => ({ from: c.from, to: c.to, name: c.name })), see: seePrices() });
    if (UI.evb !== B) return; const was = JSON.parse(JSON.stringify(a)), n = r.a || {}, some = v => v !== '' && v !== null && v !== undefined && !(typeof v === 'object' && !Object.keys(v).length);
    if (only) { a.themes = Object.assign({}, a.themes, Object.fromEntries(Object.entries(n.themes || {}).filter(([d]) => a.days.includes(d)))); a.day_notes = Object.assign({}, a.day_notes, Object.fromEntries(Object.entries(n.day_notes || {}).filter(([d]) => a.days.includes(d)))); B.themes = true; B.ai = { undo: was, sample: r.sample }; }
    else { if (B.id) { delete n.kind; delete n.online; }
      if (a.kind && n.kind && n.kind !== a.kind) ['start', 'end', 'fee', 'cap', 'ages', 'online'].forEach(k => delete a[k]);
      Object.entries(n).forEach(([k, v]) => { if (some(v)) a[k] = v; }); if (!evbK(a).multi) a.days = evbDays(a).slice(0, 1);
      const on = o => Object.fromEntries(Object.entries(o || {}).filter(([d]) => a.days.includes(d))); a.themes = on(a.themes); a.day_notes = on(a.day_notes); a.month = (evbDays(a)[0] || today()).slice(0, 7);
      B.picked = true; B.say = ''; B.err = ''; B.ai = { undo: was, text, guessed: r.guessed || [], questions: r.questions || [], sample: r.sample }; }
  } catch (e) { if (UI.evb !== B) return; B.ai = Object.assign({}, B.ai, { busy: '', err: e.message }); }
  if (route().name !== 'build') return; UI.keepScroll = !(!again && !B.ai.err); draw(); if (!again && !B.ai.err) window.scrollTo(0, 0);
}
/** The box where staff say what they want, and what Claude had to guess. */
function evbTell(B) {
  if (!evbAI()) return ''; const a = B.a, I = B.ai || {}, first = !a.kind, busy = !!I.busy, time = `${fmtT(evbV(a, 'start'))} to ${fmtT(evbV(a, 'end'))}`, g = k => (I.guessed || []).includes(k), see = seePrices(), ds = evbDays(a), online = evbOnline(a);
  const chk = first ? [] : [g('kind') && ['Kind of event', evbLabel(a)], g('name') && ['Name', a.name], g('days') && ds.length && [ds.length > 1 ? 'Days' : 'Day', ds.length > 3 ? `${fmtD(ds[0])} to ${fmtD(ds[ds.length - 1])}` : ds.map(fmtD).join(', ')], (g('start') || g('end')) && ['Time', time], online && g('ages') && evbV(a, 'ages') && ['Ages', evbV(a, 'ages')], g('venue') && a.venue && ['Where', a.venue], online && g('cap') && evbV(a, 'cap') && ['Places', evbV(a, 'cap')], online && see && g('fee') && ['Price', evbPrice(a)], g('online') && ['Booking', online ? 'Families book online' : 'Staff add the students'], g('themes') && Object.keys(a.themes).length && ['Themes', Object.values(a.themes).join(', ')], online && g('includes') && a.includes && ['Included', a.includes.split('\n').join(', ')], online && g('bring') && a.bring && ['What to bring', a.bring]].filter(Boolean);
  const box = (label, ph, btn) => `<label for="evbSay">${label}</label><textarea id="evbSay" data-evb-say rows="${first ? 4 : 2}" maxlength="2500" placeholder="${esc(ph)}" ${busy ? 'disabled' : ''}>${esc(B.say || '')}</textarea><div class="row"><button type="button" class="btn ${first ? 'pri' : ''}" data-act="evb-ask" ${busy ? 'disabled' : ''}>${btn}</button><span class="small ${I.err ? 'err-t' : 'muted'}" role="status">${esc(I.busy || I.err || '')}</span></div>`;
  if (first) return `<div class="card evb-tell">${box('Tell Claude what you\'re planning', '3 day circus camp in the second week of January, 9 to 3, $80 a day, ages 5 to 12. Aerials one day, acro the next, and a show for parents at the end.', 'Fill in the form')}</div><h2 class="evb-or">Or pick one and fill it in yourself</h2>`;
  const ran = !!I.undo;
  return `<div class="evb-tell in">${I.sample ? '<p class="muted small">This is the demo, so it\'s a sample answer and not Claude\'s.</p>' : ''}${chk.length ? `<h2>Check these, you didn't say</h2><dl>${chk.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}${(I.questions || []).length ? `<ul>${I.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
    ${ran || busy || I.err || UI.evb.ask ? box((I.questions || []).length ? 'Answer, or say what to change' : 'Say what to change', 'Make it four days, and finish at 2', 'Update the form') : '<button type="button" class="link2" data-act="evb-askopen">Ask Claude to change this form</button>'}${ran && !busy ? '<button type="button" class="link2" data-act="evb-undo">Undo what Claude filled in</button>' : ''}</div>`;
}
SCREENS.build = arg => {
  const day = /^\d{4}-\d\d-\d\d$/.test(arg || ''), ed = arg && !day ? (S.events || []).find(e => e.id === arg) : null;
  if (arg && !day && !ed) return gone('Event', '#/events', 'See all events');
  if (ed && ed.pack === 'live' && !may('events.approve')) return head('Edit event', '', `<a class="btn" data-swap href="#/events/${ed.id}">Back to the event</a>`) + '<div class="card"><p style="margin:0">Bookings are open for this event, so only someone who can approve events can change it.</p></div>';
  if (ed && (UI.evb || {}).id !== ed.id) UI.evb = { id: ed.id, a: evbFrom(ed), was: evbFrom(ed) };
  if (day && (UI.evb || {}).day !== arg) UI.evb = { day: arg, a: { days: [arg], themes: {}, month: arg.slice(0, 7) } };
  if (!arg && (UI.evb || {}).id) UI.evb = null;
  const B = UI.evb = UI.evb || { a: { days: [], themes: {} } }, a = B.a, k = evbK(a), ds = evbDays(a), online = evbOnline(a);
  if (!a.kind) return head('New event', 'What are you planning?', '<a class="btn" data-swap href="#/events">Cancel</a>') + evbTell(B) + `<div class="evb-kinds">${Object.entries(EVB_KINDS).map(([key, x]) => `<button class="evb-pick" data-act="evb-kind" data-v="${key}"><b>${x.label}</b><span>${x.d}</span></button>`).join('')}</div>`;
  const sec = (t, h, body) => `<section><div class="l"><h2>${t}</h2>${h ? `<p>${h}</p>` : ''}</div><div class="r">${body}</div></section>`, per = k.multi ? ' a day' : '';
  return head(ed ? 'Edit ' + esc(ed.name) : 'New ' + (a.kind === 'other' ? 'event' : k.label.toLowerCase().replace("parents' night out", "Parents' Night Out")), '', `<a class="btn" data-swap href="${ed ? '#/events/' + ed.id : '#/events'}" data-act="evb-cancel">Cancel</a>`) +
    `<div class="evb ${online ? '' : 'solo'}"><div class="evb-form" id="evbForm" ${(B.ai || {}).busy ? 'aria-busy="true"' : ''}>${evbTell(B)}
    ${sec('Name', ed ? '' : `<button type="button" class="link2" data-act="evb-kind" data-v="">Change the kind of event</button>`, `<div class="form">${field('What is it called?', inp('name', a.name || '', 'text', `data-evb maxlength="80" placeholder="e.g. ${esc(k.eg)}"`), 'full')}</div>`)}
    ${sec(k.multi ? 'Days' : 'Day', k.multi ? 'Tap each day it runs. Tap Week for Monday to Friday.' : 'Tap the day.', `<div id="evbDays">${evbCal(a)}</div><p class="evb-say" aria-live="polite">${ds.length ? `<b>${plural(ds.length, 'day')}:</b> ${ds.map(fmtD).join(', ')}` : 'No days picked yet.'}</p>
      ${ds.length > 1 && online ? `<details class="evb-themes" ${B.themes || Object.keys(a.themes).length ? 'open' : ''}><summary data-act="evb-themes">Give each day a theme</summary>${evbAI() ? `<button type="button" class="link2" data-act="evb-ideas" ${(B.ai || {}).busy ? 'disabled' : ''}>Suggest themes</button>` : ''}<div class="evb-dt">${ds.map(d => `<div><b>${fmtD(d)}</b><input data-evb-t="${d}" value="${esc(a.themes[d] || '')}" maxlength="60" aria-label="Theme for ${fmtD(d)}" placeholder="Theme, e.g. Circus day"><textarea data-evb-n="${d}" rows="2" maxlength="160" aria-label="What happens on ${fmtD(d)}" placeholder="What they do that day">${esc((a.day_notes || {})[d] || '')}</textarea></div>`).join('')}</div></details>` : ''}`)}
    ${sec('Time and place', ds.length > 1 ? 'The same for every day. You can change one day later.' : '', `<div class="form">${field('Starts', inp('start', evbV(a, 'start'), 'time', 'data-evb'))}${field('Finishes', inp('end', evbV(a, 'end'), 'time', 'data-evb'))}${online ? field('Ages', inp('ages', evbV(a, 'ages'), 'text', 'data-evb placeholder="e.g. 5 to 12"')) : ''}${field('Where', inp('venue', a.venue ?? '9A Resolution Drive, Caringbah', 'text', 'data-evb'), 'full')}</div>`)}
    ${sec('Who gets in', '', `<div class="evb-how">${[[1, 'Families book online', 'A booking page with places that fill up'], [0, 'Staff add the students', isShow(a) ? 'You add each ' + (a.kind === 'exam' ? 'level' : 'routine') + ' next' : 'No booking page']].map(([v, t, s]) => `<label class="${online === !!v ? 'on' : ''}"><input type="radio" name="online" data-act="evb-online" data-v="${v}" ${online === !!v ? 'checked' : ''} ${ed ? 'disabled' : ''}><span><b>${t}</b><small>${s}</small></span></label>`).join('')}</div>
      ${online ? `<div class="form" style="margin-top:16px">${field('Places' + per, inp('cap', evbV(a, 'cap'), 'number', 'data-evb min="1" max="5000" placeholder="No limit"'))}${seePrices() ? field(`Price for each child${per} ($)`, inp('fee', evbV(a, 'fee'), 'number', 'data-evb min="0" step="0.01"')) + field('A note about price (optional)', inp('members', a.members || '', 'text', 'data-evb placeholder="e.g. Members pay $70 a day"'), 'full') : '<p class="muted small full" style="margin:0">Someone who can see prices sets the price before bookings open.</p>'}</div>` : ''}`)}
    ${online ? sec('What families read', evbAI() ? `<button type="button" class="link2" data-act="evb-write" ${(B.ai || {}).busy ? 'disabled' : ''}>${(a.about || '').trim() ? 'Rewrite the about' : 'Write the about for me'}</button>` : '', `<div class="form">${field("What's included, one per line", `<textarea data-evb name="includes" rows="4" placeholder="Dance, acro and circus every day&#10;Craft and games&#10;A show for parents on the last day">${esc(a.includes || '')}</textarea>`, 'full')}${field('About it (left blank, the hub writes a short one)', `<textarea data-evb name="about" rows="4">${esc(a.about || '')}</textarea>`, 'full')}${field('What to bring', inp('bring', a.bring ?? (a.kind === 'camp' ? 'Lunch, snacks, a water bottle and comfy clothes' : ''), 'text', 'data-evb'), 'full')}</div>`) +
      sec('Photos and colour', '', `${artPicker(a.photos || [], a.cover, 'b')}<div class="evb-th" role="group" aria-label="Colour">${Object.entries(EVB_THEMES).map(([key, [l, c1, c2]]) => `<button type="button" class="${(a.theme || 'stars') === key ? 'on' : ''}" aria-pressed="${(a.theme || 'stars') === key}" data-act="evb-theme" data-v="${key}"><i style="background:${c1}"></i><i style="background:${c2}"></i>${l}</button>`).join('')}</div>`) : sec('Notes', '', field('Rehearsals, call times, anything staff should know', `<textarea data-evb name="notes" rows="3">${esc(a.notes || '')}</textarea>`))}
    <div class="evb-bar2"><p id="evbMsg" role="status">${B.busy ? esc(B.busy) : esc(B.err || '')}</p><button class="btn pri" id="evbSave" data-act="evb-build" ${B.busy ? 'disabled' : ''}>${ed ? 'Save changes' : online ? 'Create event' : 'Create ' + (a.kind === 'other' ? 'event' : k.label.toLowerCase())}</button></div></div>
    ${online ? `<aside><p class="muted small">What families see</p><div id="evbPv">${evbPreview(a)}</div></aside>` : ''}</div>`;
};
document.addEventListener('input', e => { if (!UI.evb || route().name !== 'build') return; const el = e.target, a = UI.evb.a;
  if (el.matches('[data-evb-say]')) { UI.evb.say = el.value; return; }
  if (el.matches('[data-evb]') && UI.evb.ai && UI.evb.ai.guessed) UI.evb.ai.guessed = UI.evb.ai.guessed.filter(k => k !== el.name); // they've looked at it
  if (el.matches('[data-evb-n]')) { a.day_notes = Object.assign({}, a.day_notes, { [el.dataset.evbN]: el.value }); return; }
  if (el.matches('[data-evb]')) a[el.name] = el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value;
  else if (el.matches('[data-evb-t]')) { if (el.value.trim()) a.themes[el.dataset.evbT] = el.value; else delete a.themes[el.dataset.evbT]; }
  else return;
  const p = $('#evbPv'); if (p) p.innerHTML = evbPreview(a); });
function evbTemplate(a, link) {
  const k = evbK(a), ds = evbDays(a), when = ds.length > 1 ? `${fmtD(ds[0])} to ${fmtD(ds[ds.length - 1])}` : fmtD(ds[0]), fee = Number(evbV(a, 'fee')) || 0, times = `${fmtT(evbV(a, 'start'))} to ${fmtT(evbV(a, 'end'))}`, ages = evbV(a, 'ages'), price = seePrices() && fee ? '$' + fee + (ds.length > 1 ? ' a day' : '') + '. ' : '';
  const inc = (a.includes || '').split('\n').map(x => x.trim()).filter(Boolean), forAges = /\d/.test(ages) ? `ages ${ages}` : 'all ages', low = s => s ? s[0].toLowerCase() + s.slice(1) : '';
  return { tagline: `${when}, ${times}`, about: `${k.d} at Ascendance Academy, for ${forAges}.${inc.length ? ' ' + inc.join('. ') + '.' : ''}`,
    sms_confirm: `Hi {parent}, {students} is booked for ${a.name}. We'll text the details before the day. Ascendance`,
    sms_friend: `Hi {parent}, know a friend who would love ${a.name}? Here's the link so they can book too: {link} Ascendance`,
    sms_week: `Hi {parent}, ${a.name} is a week away. ${a.bring ? 'Please bring ' + low(a.bring) + '. ' : ''}See you there! Ascendance`,
    sms_day: `Hi {parent}, see {students} tomorrow at ${a.name}, ${times}. Ascendance`,
    sms_after: `Hi {parent}, thank you for joining us at ${a.name}! We hope {students} had a great time. Ascendance`,
    email: { subject: `${a.name}: bookings are open`, kicker: k.label, heading: a.name, subheading: `${when}, ${times}, ${forAges}`, body: `Bookings are open for ${a.name}.\n\nPlaces are limited, so book early.`, highlights: inc.map(x => x + ' | ').join('\n'), btn_label: 'Book now' },
    social: [`${a.name} is on at Ascendance. ${when}, ${times}, ${forAges}. ${price}Book: ${link}`, `${inc.length ? inc.slice(0, 3).join(', ') + '. ' : ''}${a.name} at Ascendance, ${when}. Book: ${link}`],
    flyer: { headline: a.name, sub: k.label, line: inc.slice(0, 3).join(', ') } };
}
const evbMail = (a, p, link) => { const em = p.email || {}; return { mode: 'simple', kicker: em.kicker || evbK(a).label, heading: em.heading || a.name, subheading: em.subheading || '', preheader: em.preheader || p.tagline, hero_image: a.cover || (a.photos || [])[0] || '', hero_alt: a.name, body: em.body || '', highlights_title: em.highlights ? "What's included" : '', highlights: em.highlights || '', btn_label: em.btn_label || 'Book now', btn_url: link, signoff: 'See you there,\nThe Ascendance team' }; };
// who looks at a finished event: the person an owner picked on the Ideas screen, or the owners
const evLooker = () => { const p = S._staff[(setting('ideas') || {}).to]; return p && p.active !== false && permSet('events.approve', p) === 'write' ? p : null; };
const evAskOwner = async e => { const one = evLooker(); for (const o of one ? [one] : S.staff.filter(x => x.role === 'owner' && x.active && x.id !== S.me.id)) await DB.insert('tasks', { title: `Look at the new event: ${e.name} (Approvals)`, assigned_to: o.id, created_by: S.me.id }); };
const EVB_SMS = [['sms_confirm', 'Booking confirmed', 'event_booked', 0, false], ['sms_friend', 'Bring a friend', 'event_booked', 2, true], ['sms_week', 'A week before', 'event_before', 7, false], ['sms_day', 'The day before', 'event_before', 1, false], ['sms_after', 'Thank you', 'event_after', 1, true]];
const plainText = s => String(s || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '');
async function evbWords(a, link) { // the standard wording, or Claude's when they may use it
  let p = evbTemplate(a, link);
  if (!DB.demo && may('claude.use')) { try { const r = await DB.fn('ai', { act: 'event_pack', a: evbFacts(a, link) }); if (r && r.ok && r.pack) p = Object.assign(p, r.pack, { email: Object.assign({}, p.email, r.pack.email || {}), flyer: Object.assign({}, p.flyer, r.pack.flyer || {}) }); else if (r && r.error) toast(r.error + ' The standard wording was used, and you can change it.'); } catch (e) { console.warn('ai pack', e); } }
  return p;
}
const evbDetails = a => ({ theme: a.theme || 'stars', photos: a.photos || [], cover: a.cover || (a.photos || [])[0] || '', ages: evbV(a, 'ages'), times: `${fmtT(evbV(a, 'start'))} to ${fmtT(evbV(a, 'end'))}`, includes: a.includes || '', bring: a.bring || '', members: a.members || '', day_notes: evbDays(a).length > 1 ? Object.fromEntries(evbDays(a).map(d => [d, String((a.day_notes || {})[d] || '').trim()]).filter(x => x[1])) : {} });
const evbTimes = a => ({ start: evbV(a, 'start'), end: evbV(a, 'end'), times: `${fmtT(evbV(a, 'start'))} to ${fmtT(evbV(a, 'end'))}` });
const evbPrice = a => { const f = Number(evbV(a, 'fee')) || 0; return f ? '$' + f + (evbDays(a).length > 1 ? ' a day' : '') : 'Free'; };
const evbRow = (a, d) => ({ name: (a.themes[d] || '').trim() || (evbDays(a).length > 1 ? fmtD(d) : a.name.trim()), date: d, start_time: evbV(a, 'start') || null, end_time: evbV(a, 'end') || null, capacity: Number(evbV(a, 'cap')) || null });
async function evbCreate(a, say) {
  const ds = evbDays(a), online = evbOnline(a), base = { name: a.name.trim(), kind: a.kind, date: ds[0], end_date: ds[ds.length - 1], venue: blank(a.venue ?? '9A Resolution Drive, Caringbah'), status: 'upcoming' };
  if (!online) { const e = await DB.insert('events', Object.assign(base, { notes: blank(a.notes), made_by: S.me.id }, may('events.approve') ? {} : { pack: 'draft' }, isShow(a) ? { details: evbTimes(a) } : {}));
    if (!isShow(e)) { let i = 0; for (const d of ds) await DB.insert('event_groups', Object.assign(evbRow(a, d), { event_id: e.id, sort: i++ })); }
    return e; }
  const slug = (a.name || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + ds[0].slice(0, 7) + '-' + Math.random().toString(36).slice(2, 6), link = hubBase() + '/e/?s=' + slug;
  say(may('claude.use') && !DB.demo ? 'Claude is writing the texts and email…' : 'Setting it up…'); const p = await evbWords(a, link), see = seePrices(); say('Setting it up…');
  const details = Object.assign(evbDetails(a), { tagline: p.tagline, about: (a.about || '').trim() || p.about, friend: 'Know a friend who would love this? Send them the link.', price_note: see ? evbPrice(a) : '', social: p.social || [], flyer: p.flyer, built_by: S.me.id }, see ? {} : { price_unset: true });
  const e = await DB.insert('events', Object.assign(base, { slug, pack: 'draft', made_by: S.me.id, details, preview_token: newTok().slice(0, 24) }));
  let i = 0; for (const d of ds) await DB.insert('event_groups', Object.assign(evbRow(a, d), { event_id: e.id, sort: i++ }, see ? { fee: Number(evbV(a, 'fee')) || 0 } : {}));
  const w = await DB.insert('workflows', { name: base.name, flow: 'events', trigger: 'event_booked', event_id: e.id, notes: 'Made with its event', created_by: S.me.id });
  let max = S.automations.reduce((m, x) => Math.max(m, x.sort || 0), 0);
  for (const [key, name, trigger, days, marketing] of EVB_SMS) await DB.insert('automations', { marketing, key: 'wf_' + Math.random().toString(36).slice(2, 10), flow: 'events', name, description: 'Event: ' + base.name, channel: 'sms', audience: 'family', mode: 'record', body: plainText(p[key]), sort: ++max, custom: true, workflow: w.id, trigger, trigger_days: days, created_by: S.me.id });
  const design = evbMail(a, p, link), j = await DB.insert('mail_jobs', { name: base.name + ' (event)', subject: (p.email || {}).subject || base.name, status: 'draft', design, audience: { status: ['active'], ages: [] }, html: '' });
  if (j && j.id) await DB.update('mail_jobs', j.id, { html: buildEmail(design) });
  await DB.update('events', e.id, { details: Object.assign({}, details, { mail_job: j && j.id, workflow: w.id }) });
  audit('event_built', { id: e.id, name: base.name }); return e;
}
// saving changes: only what was changed here moves, so a day with its own time or price keeps it
async function evbUpdate(e, a, was) {
  const ds = evbDays(a), gs = evSess(e), gone = gs.filter(g => g.date && !ds.includes(g.date)), busy = gone.filter(g => evIn(g.id).length || evHeld(g.id).length), see = seePrices();
  if (busy.length) throw new Error(`Children are booked on ${busy.map(g => fmtD(g.date)).join(', ')}. Move them or take them off first.`);
  const ch = k => String(evbV(a, k)) !== String(evbV(was, k)), have = new Set(gs.map(g => g.date)), days = gs.some(g => g.date) || e.slug || !isShow(e);
  if (days) { for (const g of gone) await DB.del('event_groups', g.id);
    for (const g of gs.filter(g => ds.includes(g.date) || !g.date && ds.length === 1)) { const full = evbRow(a, g.date || ds[0]), p = {}; if (!g.date) p.date = ds[0]; if (ch('start')) p.start_time = full.start_time; if (ch('end')) p.end_time = full.end_time; if (ch('cap')) p.capacity = full.capacity; if (see && ch('fee')) p.fee = Number(evbV(a, 'fee')) || 0; if (full.name !== g.name && ((a.themes[g.date] || '') !== (was.themes[g.date] || '') || g.name === e.name || g.name === fmtD(g.date))) p.name = full.name; if (Object.keys(p).length) await DB.update('event_groups', g.id, p); }
    for (const d of ds.filter(d => !have.has(d) && !(gs.length === 1 && !gs[0].date))) await DB.insert('event_groups', Object.assign(evbRow(a, d), { event_id: e.id, sort: ds.indexOf(d) }, see && e.slug ? { fee: Number(evbV(a, 'fee')) || 0 } : {})); }
  const row = { name: a.name.trim(), date: ds[0] || null, end_date: ds[ds.length - 1] || null, venue: blank(a.venue), notes: blank(a.notes) };
  if (e.slug) { // words the hub wrote from the old answers follow the new ones; anything someone changed by hand stays
    const link = hubBase() + '/e/?s=' + e.slug, o = evbTemplate(was, link), n = evbTemplate(a, link), d = e.details || {}, keep = (x, k) => x === o[k] ? n[k] : x, det = Object.assign({}, d, evbDetails(a), { tagline: keep(d.tagline, 'tagline'), about: (a.about || '').trim() === (o.about || '').trim() || !(a.about || '').trim() ? n.about : a.about.trim(), social: (d.social || []).map((x, i) => x === o.social[i] ? n.social[i] : x), flyer: Object.assign({}, d.flyer, { headline: (d.flyer || {}).headline === o.flyer.headline ? n.flyer.headline : (d.flyer || {}).headline, line: (d.flyer || {}).line === o.flyer.line ? n.flyer.line : (d.flyer || {}).line }) });
    if (see) { det.price_note = evbPrice(a); delete det.price_unset; } row.details = det;
    const wf = (S.workflows || []).find(w => w.event_id === e.id), texts = wf ? EVB_SMS.map(([k, nm]) => [S.automations.find(x => x.workflow === wf.id && x.name === nm && x.body === plainText(o[k])), plainText(n[k])]).filter(([x, b]) => x && x.body !== b) : [];
    if (texts.length && may('automations.wording|automations.approve|workflows.list|events.approve')) { for (const [x, body] of texts) await DB.update('automations', { key: x.key }, { body }); if (e.pack === 'live') setTimeout(() => toast('Its texts changed too, so they need approving again.'), 2700); }
    else if (texts.length) setTimeout(() => toast('Check its texts: they still have the old details.'), 2700);
    const j = d.mail_job && (await DB.all('mail_jobs')).find(x => x.id === d.mail_job);
    if (j && j.status === 'draft') { const old = evbMail(was, o, link), nw = evbMail(a, n, link), design = Object.assign({}, j.design); Object.keys(nw).forEach(k => { if ((design[k] || '') === (old[k] || '')) design[k] = nw[k]; }); await DB.update('mail_jobs', j.id, { design, html: buildEmail(design), subject: j.subject === o.email.subject ? n.email.subject : j.subject }); MAIL.jobs = null; UI.evpMail = 0; } }
  else if (isShow(e)) row.details = Object.assign({}, e.details, evbTimes(a));
  await DB.update('events', e.id, row); audit('event_changed', { id: e.id, name: row.name });
}
function flyerHtml(e) { // A4: the photo, a ticket stub with the date, the name, and how to book
  const d = e.details || {}, [, c1, c2] = EVB_THEMES[d.theme || 'stars'] || EVB_THEMES.stars, fl = d.flyer || {}, gs = evSess(e), g = gs[0] || {}, last = gs[gs.length - 1] || {}, fee = Number(g.fee) || 0, cov = d.cover || (d.photos || [])[0] || '', part = x => x ? `<div style="font-size:15px">${DAYS[dow(x)]}</div><div style="font-size:52px;line-height:1;font-weight:600">${parse(x).getDate()}</div><div style="font-size:17px">${MONTHS[parse(x).getMonth()]}</div>` : '';
  return `<div class="flyer" style="width:595px;height:842px;margin:0 auto;font-family:Fredoka,Arial,sans-serif;background:${c1};color:#fff;position:relative;display:flex;flex-direction:column;box-sizing:border-box;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact">
    ${cov ? `<div style="flex:1;min-height:0;background:url('${cssUrl(cov)}') center/cover"></div>` : ''}
    <div style="padding:${cov ? 32 : 56}px 44px 40px;${cov ? '' : 'flex:1;'}display:flex;flex-direction:column">
      <div style="font-size:${cov ? 50 : 72}px;font-weight:600;line-height:1.02">${esc(fl.headline || e.name)}</div>${fl.line ? `<div style="font:400 18px/1.4 Arial,sans-serif;margin-top:12px">${esc(fl.line)}</div>` : ''}
      <div style="display:flex;align-items:center;gap:24px;margin-top:${cov ? '24px' : 'auto'}"><div style="display:flex;background:#fff;color:${c1};border-radius:10px;text-align:center"><div style="padding:14px 20px">${part(g.date || e.date)}</div>${last.date && last.date !== g.date ? `<div style="border-left:3px dotted ${c1};padding:14px 20px">${part(last.date)}</div>` : ''}</div>
        <div style="font:400 18px/1.5 Arial,sans-serif">${[d.times, /\d/.test(d.ages || '') ? 'Ages ' + d.ages : d.ages, fee ? '$' + fee + (gs.length > 1 ? ' a day' : '') : ''].filter(Boolean).map(esc).join('<br>')}</div></div>
      <div style="margin-top:28px;padding-top:20px;border-top:3px solid ${c2};display:flex;justify-content:space-between;gap:24px;align-items:flex-end"><div style="font:400 15px/1.5 Arial,sans-serif;overflow-wrap:anywhere">Book at<br><b style="font-size:17px">${esc(eventUrl(e).replace(/^https?:\/\//, '').replace(/&demo=1/, ''))}</b><br>${esc(e.venue || '9A Resolution Drive, Caringbah')}<br>0432 997 949</div><div style="background:#fff;border-radius:8px;padding:8px 10px;flex:none"><img src="${location.origin}/img/logo.png" alt="Ascendance Academy" style="height:44px;display:block"></div></div></div></div>`;
}
Object.assign(ACT, {
  'evb-open': () => { UI.evb = null; goTo('#/build'); },
  'evb-cancel': (d, el) => { UI.evb = null; swapTo(el.getAttribute('href')); },
  'evb-kind': d => { const a = UI.evb.a; ['start', 'end', 'fee', 'cap', 'ages', 'online'].forEach(k => delete a[k]); a.kind = d.v; UI.evb.picked = !!d.v; if (d.v && !evbK(a).multi) a.days = evbDays(a).slice(0, 1); window.scrollTo(0, 0); draw(); const n = $('#evbForm [name=name]'); if (n) n.focus(); },
  'evb-theme': d => { UI.evb.a.theme = d.v; UI.keepScroll = true; draw(); },
  'evb-online': d => { UI.evb.a.online = d.v === '1'; UI.keepScroll = true; draw(); },
  'evb-month': d => { UI.evb.a.month = d.v; UI.keepScroll = true; draw(); },
  'evb-themes': () => { UI.evb.themes = !UI.evb.themes; UI.keepScroll = true; draw(); },
  'evb-day': d => { const a = UI.evb.a, on = a.days.includes(d.v); a.month = d.v.slice(0, 7); a.days = evbK(a).multi ? (on ? a.days.filter(x => x !== d.v) : a.days.concat(d.v)) : on ? [] : [d.v]; UI.evb.err = ''; UI.keepScroll = true; draw(); },
  'evb-week': d => { const a = UI.evb.a, wk = [0, 1, 2, 3, 4].map(i => addDays(d.v, i)).filter(x => x >= today()), all = wk.every(x => a.days.includes(x)); a.month = a.month || (evbDays(a)[0] || today()).slice(0, 7); a.days = all ? a.days.filter(x => !wk.includes(x)) : uniq(a.days.concat(wk)); UI.evb.err = ''; UI.keepScroll = true; draw(); },
  'evb-write': async () => { const B = UI.evb, a = B.a; if (!(a.name || '').trim() || !evbDays(a).length) return toast('Add the name and the days first.'); if ((B.ai || {}).busy) return; const was = JSON.parse(JSON.stringify(a)), prev = B.ai; B.ai = Object.assign({}, prev, { busy: 'Writing it…', err: '' }); UI.keepScroll = true; draw();
    try { const f = evbFacts(a), r = await evbClaude({ act: 'event_change', a: f, now: { about: a.about || '' }, want: (a.about || '').trim() ? 'Rewrite this so it is clearer and more specific, keeping the same facts.' : 'Write this from the facts.' }); if (UI.evb !== B) return; const t = (r.changes || {}).about; B.ai = Object.assign({}, prev, { busy: '', undo: t ? was : (prev || {}).undo, sample: r.sample, err: t ? '' : r.note || 'Claude couldn\'t write it from what\'s here. Add what\'s included and try again.' }); if (t) a.about = t; } catch (e) { if (UI.evb !== B) return; B.ai = Object.assign({}, prev, { busy: '', err: e.message }); toast(e.message); }
    if (route().name === 'build') { UI.keepScroll = true; draw(); } },
  'evb-ask': () => { const t = (UI.evb.say || '').trim(); if (!t) { const el = $('#evbSay'); if (el) el.focus(); return toast('Write a line or two first.'); } evbAsk(t); },
  'evb-ideas': () => evbAsk('Give every day a theme, and one plain sentence on what the children do that day. Keep any theme already there. Change nothing else.', true),
  'evb-askopen': () => { UI.evb.ask = true; UI.keepScroll = true; draw(); const el = $('#evbSay'); if (el) el.focus(); },
  'evb-undo': () => { const B = UI.evb; B.a = B.ai.undo; B.say = B.ai.text || ''; B.ai = null; B.ask = true; UI.keepScroll = true; draw(); },
  'evb-build': () => { const B = UI.evb, a = B.a, box = n => $(`#evbForm [name=${n}]`), ds = evbDays(a), on = evbOnline(a);
    if (UX.bad($('#evbForm'), [(a.name || '').trim() ? null : [box('name'), 'Give it a name.'], ds.length || B.id && !(B.was || {}).days.length ? null : [$('#evbDays'), 'Pick at least one day.'], evbV(a, 'end') > evbV(a, 'start') ? null : [box('end'), 'It has to finish after it starts.'], on && box('fee') && !(Number(evbV(a, 'fee')) >= 0 && evbV(a, 'fee') !== '') ? [box('fee'), 'Add a price, or 0 if it is free.'] : null], $('#evbMsg'))) return;
    const say = t => { B.busy = t; const m = $('#evbMsg'); if (m) { m.className = ''; m.textContent = t; } }, b = $('#evbSave'); b.disabled = true; if (a.bring === undefined && a.kind === 'camp') a.bring = 'Lunch, snacks, a water bottle and comfy clothes'; say('Saving…');
    (async () => { let id = B.id; if (id) await evbUpdate(S.events.find(e => e.id === id), a, B.was); else { const e = await evbCreate(a, say); id = e.id; await evTodoSeed(e); if (B.idea) { await DB.rpc('idea_link', { p_id: B.idea, p_event: id }).catch(x => console.error(x)); ideaAt = 0; } } UI.evb = null; UI.evAt = ''; await load(['events', 'event_groups', 'workflows', 'automations', 'tasks']); swapTo('#/events/' + id); toast(B.id ? 'Saved' : may('events.approve') ? 'Event created' : 'Event created. Check it, then send it for approval.'); })()
      .catch(e => { console.error(e); B.busy = ''; B.err = e.message; const m = $('#evbMsg'); if (m) { m.className = 'err-t'; m.textContent = e.message; } if (b) b.disabled = false; }); }
});

// ---------- event photos (22 Dec 2026, Mark): uploaded in the builder or the pack; used on the flyer, booking page, email and TV ----------
const cssUrl = u => String(u).replace(/["'()\\<>\s]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')); // safe inside url('…')
const artBg = (url, c1) => url ? `linear-gradient(180deg,rgb(20 10 35/.1) 35%,rgb(20 10 35/.78)),url('${cssUrl(url)}') center/cover` : c1;
function artPicker(photos, cover, where, id) {
  return `<div class="art-pick">${photos.map(u => `<div class="art-th ${u === cover || (!cover && u === photos[0]) ? 'on' : ''}"><img src="${esc(u)}" alt=""><div class="art-tools">${u === cover || (!cover && u === photos[0]) ? '<span class="chip ok">Main photo</span>' : `<button class="btn sm" data-act="art-cover" data-w="${where}" data-id="${id || ''}" data-u="${esc(u)}">Make main</button>`}<button class="btn sm" data-act="art-del" data-w="${where}" data-id="${id || ''}" data-u="${esc(u)}" aria-label="Remove photo">Remove</button></div></div>`).join('')}
    ${photos.length < 6 ? `<button class="art-add" data-act="art-add" data-w="${where}" data-id="${id || ''}" ${UI.artBusy ? 'disabled' : ''}>${UI.artBusy ? 'Uploading…' : '+ Add photos'}<span class="muted small">Up to 6. Photos from past events or classes work best.</span></button>` : ''}</div>
    <p class="muted tiny" style="margin:6px 0 0">Only use photos of children whose families said yes to photos. The booking page and emails are public, so leave names off.</p>`;
}
async function artSave(where, id, fn) {
  if (where === 'b') { const a = UI.evb.a; const r = fn({ photos: a.photos || [], cover: a.cover || '' }); a.photos = r.photos; a.cover = r.cover; UI.keepScroll = true; draw(); return; }
  const e = S.events.find(x => x.id === id), d = e.details || {}, r = fn({ photos: d.photos || [], cover: d.cover || '' });
  await DB.update('events', id, { details: Object.assign({}, d, { photos: r.photos, cover: r.cover || r.photos[0] || '' }) });
  const jobId = d.mail_job, cov = r.cover || r.photos[0] || '';
  if (jobId) { try { const j = (MAIL.jobs || []).find(x => x.id === jobId) || (await DB.all('mail_jobs')).find(x => x.id === jobId); if (j && j.status === 'draft') { const design = Object.assign({}, j.design || {}, { hero_image: cov, hero_alt: e.name }); await DB.update('mail_jobs', jobId, { design, html: buildEmail(design) }); Object.assign(j, { design, html: buildEmail(design) }); } } catch (er) { console.warn(er); } }
  UI.keepScroll = true; await refresh(['events']);
}
Object.assign(ACT, {
  'art-add': d => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
    i.onchange = () => { const fs = [...i.files].slice(0, 6); if (!fs.length) return; UI.artBusy = 1; draw();
      guard(async () => { const urls = []; for (const f of fs) { const blob = await shrink(f, 1200, 450e3); urls.push(await Back.uploading(DB.artUp(`ev/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`, blob))); }
        await artSave(d.w, d.id, x => { const photos = x.photos.concat(urls).slice(0, 6); return { photos, cover: x.cover || photos[0] }; }); }, 'Photos added').finally(() => { UI.artBusy = 0; draw(); }); };
    i.click(); },
  'art-cover': d => guard(() => artSave(d.w, d.id, x => ({ photos: x.photos, cover: d.u }))),
  'art-del': d => { if (!confirm('Remove this photo?')) return; guard(async () => { await artSave(d.w, d.id, x => { const photos = x.photos.filter(u => u !== d.u); return { photos, cover: x.cover === d.u ? (photos[0] || '') : x.cover }; }); DB.artDel(d.u).catch(() => {}); }); }
});

// ---------- an event's page and messages: everything the hub drafted, for an owner to look at before bookings open ----------
SCREENS.eventpack = id => (S.events || []).some(x => x.id === id) ? eventView(id, 'promo') : gone('Event', '#/events', 'See all events');
const EVP_PIECES = { page: ['tagline', 'about'], texts: EVB_SMS.map(x => x[0]), email: ['email_subject', 'email_heading', 'email_subheading', 'email_body', 'email_highlights'], flyer: ['flyer_headline', 'flyer_line'], posts: ['post_1', 'post_2', 'post_3'] };
const EVP_LABEL = Object.assign({ tagline: 'Tagline', about: 'About, on the booking page', email_subject: 'Email subject', email_heading: 'Email heading', email_subheading: 'Under the email heading', email_body: 'Email', email_highlights: 'What\'s included, in the email', post_1: 'Post 1', post_2: 'Post 2', post_3: 'Story caption', flyer_headline: 'Flyer headline', flyer_line: 'Flyer line' }, Object.fromEntries(EVB_SMS.map(x => [x[0], 'Text: ' + x[1]])));
const evpSteps = e => { const wf = (S.workflows || []).find(w => w.id === (e.details || {}).workflow || w.event_id === e.id); return Object.fromEntries(EVB_SMS.map(([k, nm]) => [k, wf && S.automations.find(x => x.workflow === wf.id && x.name === nm && x.flow !== 'archived')]).filter(x => x[1])); };
const evpJob = e => (MAIL.jobs || []).find(j => j.id === (e.details || {}).mail_job && j.status === 'draft');
/** The words an event has now, for the parts this person may change. */
function evpNow(e, part) {
  const d = e.details || {}, out = {}, want = part === 'all' ? Object.values(EVP_PIECES).flat() : EVP_PIECES[part] || [], j = evpJob(e), g = (j || {}).design || {}, st = may('automations.wording|automations.approve|workflows.list|events.approve') ? evpSteps(e) : {};
  const all = Object.assign({ tagline: d.tagline || '', about: d.about || '', flyer_headline: (d.flyer || {}).headline || e.name, flyer_line: (d.flyer || {}).line || '' }, Object.fromEntries(Object.entries(st).map(([k, x]) => [k, x.body])), j ? { email_subject: j.subject || '', email_heading: g.heading || '', email_subheading: g.subheading || '', email_body: g.body || '', email_highlights: g.highlights || '' } : {}, Object.fromEntries((d.social || []).slice(0, 3).map((t, i) => ['post_' + (i + 1), t])));
  want.forEach(k => { if (k in all) out[k] = all[k]; }); return out;
}
const evpAskBox = (e, part) => evbAI() && Object.keys(evpNow(e, part)).length ? `<form class="ev-ask" data-form="evp-ask" data-id="${e.id}" data-part="${part}"><label for="evpWant">Ask Claude to change ${{ page: 'the page', texts: 'the texts', email: 'the email', flyer: 'the flyer', posts: 'the posts' }[part]}</label><div><input id="evpWant" name="want" maxlength="600" required placeholder="${esc({ page: 'Shorter, and say there is a show at the end', texts: 'Tell them to bring a hat', email: 'Make it sound less formal', flyer: 'A shorter headline', posts: 'Write them for families who have never been here' }[part])}"><button class="btn">Ask</button></div><label class="check"><input type="checkbox" name="all" value="1"> Change it everywhere: page, texts, email, flyer and posts</label></form>` : '';
FORMS['evp-back'] = async (f, v) => { await DB.rpc('event_send_back', { p_event: f.dataset.id, p_text: v.text }); closeModal(); await refresh(['events', 'tasks']); toast('Sent back'); };
FORMS['evp-ask'] = async (f, v) => {
  const e = S.events.find(x => x.id === f.dataset.id), now = evpNow(e, v.all ? 'all' : f.dataset.part); toast('Claude is working on it…');
  const r = await evbClaude({ act: 'event_change', a: evbFacts(evbFrom(e), eventUrl(e), e), now, want: v.want.trim() }), ch = Object.entries(r.changes || {}).filter(([k, t]) => k in now && t !== now[k]);
  if (!ch.length) throw new Error(r.note || (r.skipped || []).length && 'Claude\'s version had a price, date or time that isn\'t this event\'s, so it was thrown away. Try asking another way.' || 'Claude didn\'t change anything. Try asking another way.');
  if (route().name !== 'events' && route().name !== 'eventpack') return; const live = e.pack === 'live', sms = ch.some(([k]) => k.startsWith('sms_'));
  modal('Pick what to keep', `<form class="form evp-keep" data-form="evp-keep" data-id="${e.id}">${r.sample ? '<p class="muted small full">This is the demo, so it\'s a sample answer and not Claude\'s.</p>' : ''}${r.note ? `<p class="full">${esc(r.note)}</p>` : ''}${ch.map(([k, t]) => `<section class="full"><label class="check"><input type="checkbox" name="k_${k}" value="1" checked> <b>${EVP_LABEL[k]}</b></label>${now[k] ? `<p class="was"><span class="muted small">Now</span>${esc(now[k])}</p>` : ''}<label class="to"><span class="muted small">New, you can edit it</span><textarea name="t_${k}" rows="${Math.min(8, Math.max(2, Math.ceil(t.length / 70) + (t.match(/\n/g) || []).length))}">${esc(t)}</textarea></label></section>`).join('')}${(r.skipped || []).length ? `<p class="muted small full">Left as it was, because Claude's version had a wrong fact or was too long: ${r.skipped.map(k => EVP_LABEL[k]).join(', ')}.</p>` : ''}
    ${live ? `<p class="small full">Bookings are open, so families see the page change straight away.${sms ? ' Changed texts need approving again.' : ''}</p>` : ''}<div class="full"><button class="btn pri">Save the ticked ones</button></div></form>`, { wide: true });
};
FORMS['evp-keep'] = async (f, v) => {
  const e = S.events.find(x => x.id === f.dataset.id), d = e.details || {}, w = Object.fromEntries(Object.keys(EVP_LABEL).filter(k => v['k_' + k] && (v['t_' + k] || '').trim()).map(k => [k, v['t_' + k].trim()])), ks = Object.keys(w); if (!ks.length) throw new Error('Tick at least one.');
  if (ks.some(k => k.startsWith('sms_') && plainText(w[k]) !== w[k])) throw new Error('Texts can\'t contain emoji.');
  const st = evpSteps(e), j = evpJob(e), det = Object.assign({}, d), has = x => ks.some(k => k.startsWith(x)); if (w.tagline) det.tagline = w.tagline; if (w.about) det.about = w.about;
  if (has('flyer_')) det.flyer = Object.assign({}, d.flyer, w.flyer_headline ? { headline: w.flyer_headline } : {}, w.flyer_line ? { line: w.flyer_line } : {}); if (has('post_')) det.social = (d.social || []).map((t, i) => w['post_' + (i + 1)] || t);
  for (const k of ks.filter(k => st[k])) await DB.update('automations', { key: st[k].key }, { body: w[k] });
  if (j && has('email_')) { const design = Object.assign({}, j.design); for (const k of ['heading', 'subheading', 'body', 'highlights']) if (w['email_' + k]) design[k] = w['email_' + k]; await DB.update('mail_jobs', j.id, { design, html: buildEmail(design), subject: w.email_subject || j.subject }); MAIL.jobs = null; UI.evpMail = 0; }
  if (w.tagline || w.about || has('flyer_') || has('post_')) await DB.update('events', e.id, { details: det });
  closeModal(); audit('event_words', { id: e.id, pieces: ks }); UI.keepScroll = true; await refresh(['events', 'automations']); toast('Saved');
};
function evPromo(e, gs) {
  const id = e.id, d = e.details || {}, live = e.pack === 'live', wf = (S.workflows || []).find(w => w.id === d.workflow || w.event_id === id), steps = wf ? S.automations.filter(a => a.workflow === wf.id && a.flow !== 'archived') : [], ed = !live || may('events.approve');
  if (!MAIL.jobs && !UI.evpMail) { UI.evpMail = 1; DB.all('mail_jobs').then(r => { MAIL.jobs = MAIL.jobs || r; UI.keepScroll = true; draw(); }).catch(() => {}); }
  const job = (MAIL.jobs || []).find(j => j.id === d.mail_job), th = EVB_THEMES[d.theme] || EVB_THEMES.stars, words = ed ? `<button class="btn sm" data-act="evp-edit" data-id="${id}">Edit the words</button>` : '';
  const PARTS = [['page', 'Booking page'], ['texts', `Texts (${steps.length})`], ['email', 'Email'], ['flyer', 'Flyer'], ['posts', 'Social posts'], ['photos', 'Photos'], ['tv', 'Foyer TV']], part = PARTS.some(p => p[0] === UI.evPart) ? UI.evPart : 'page';
  const body = {
    page: () => `<div class="row ev-tools"><a class="btn sm" href="${esc(evPreviewUrl(e))}" target="_blank" rel="noopener">Open the page</a>${live ? `<button class="btn sm" data-act="copy-text" data-v="${esc(eventUrl(e))}">Copy link</button>` : ''}${words}<span class="muted small">${live ? 'Bookings are open.' : 'Only people with the preview link can see it, and bookings are off.'}</span></div><iframe class="ev-frame" src="${esc(evPreviewUrl(e))}" title="Booking page"></iframe>`,
    texts: () => steps.length ? `<p class="muted small">${live ? '' : 'They switch on when the event is approved. '}Nothing sends while the main Sending switch is off. Tap one to change it.</p><div class="ev-texts">${steps.map(a => `<button data-act="auto-edit" data-k="${esc(a.key)}"><span class="row between"><b>${esc(a.name)}</b>${apprChip(a)}</span><small>${esc(trigText(a.trigger, a.trigger_days))}</small><span class="bub">${esc(render(a.body, Object.assign({}, SAMPLE, { event: e.name, link: eventUrl(e) })))}</span></button>`).join('')}</div>` : '<p class="empty">No texts for this event.</p>',
    email: () => job ? `<div class="row ev-tools"><a class="btn sm" href="#/mail/${job.id}">Open in Family emails</a><span class="muted small">Subject: ${esc(job.subject)}. It stays a draft until someone sends it from there.</span></div><iframe class="ev-frame" sandbox="" srcdoc="${esc(job.html || buildEmail(job.design || {}))}" title="Email preview"></iframe>` : `<p class="empty">${d.mail_job ? 'The email draft is in Family emails.' : 'No email for this event.'}</p>`,
    flyer: () => `<div class="row ev-tools"><button class="btn sm" data-act="evp-flyer" data-id="${id}">Print or save as PDF</button><button class="btn sm" data-act="evp-print-req" data-id="${id}">Ask for it to be printed</button>${words}</div><div class="ev-flyer"><div>${flyerHtml(e)}</div></div>`,
    posts: () => ((d.social || []).map(t => `<div class="ev-post"><p>${esc(t)}</p><button class="btn sm" data-act="copy-text" data-v="${esc(t)}">Copy</button></div>`).join('') || '<p class="empty">No posts yet.</p>') + (words ? `<div class="row ev-tools">${words}</div>` : ''),
    photos: () => artPicker(d.photos || [], d.cover, 'p', id) + '<p class="muted small">The main photo goes on the booking page, the flyer, the email and the foyer TV.</p>',
    tv: () => `<div class="ev-tv" style="background:${artBg(d.cover, th[1], th[2])}"><b>${esc(e.name)}</b><span>${esc(d.tagline || '')}</span></div><p class="muted small">Shows in the foyer once bookings are open.</p>`
  }[part]();
  return `<div class="seg ev-filter">${PARTS.map(([k, l]) => `<button data-act="evp-part" data-v="${k}" class="${part === k ? 'on' : ''}" aria-pressed="${part === k}">${l}</button>`).join('')}</div><section class="card">${ed ? evpAskBox(e, part) : ''}${body}</section>`;
}
Object.assign(ACT, {
  'evp-part': d => { UI.evPart = d.v; UI.keepScroll = true; draw(); },
  'copy-text': d => { navigator.clipboard.writeText(d.v).then(() => toast('Copied')); },
  'evp-approve': d => { const e = S.events.find(x => x.id === d.id); ideaAt = 0;
    if (!e.slug) return guard(async () => { await DB.update('events', e.id, { pack: 'none', approved_by: S.me.id, approved_at: new Date().toISOString() }); audit('event_approved', { id: e.id, name: e.name }); await refresh(['events', 'tasks']); }, 'Approved');
    if (!confirm(`Open bookings for "${e.name}"? Its texts are approved and switched on too (they follow the main Sending switch). The family email stays a draft.`)) return;
    guard(async () => { const now = new Date().toISOString(), wf = (S.workflows || []).find(w => w.event_id === e.id);
      if (wf) for (const a of S.automations.filter(a => a.workflow === wf.id && a.flow !== 'archived')) await DB.update('automations', { key: a.key }, { approved_by: S.me.id, approved_at: now, mode: 'send' });
      await DB.update('events', e.id, { pack: 'live', approved_by: S.me.id, approved_at: now, published_at: now }); audit('event_live', { id: e.id, name: e.name }); await refresh(['events', 'automations']);
      if (!(S.ghl && S.ghl.send_on)) toast('Sending is switched off overall, so its texts are only recorded until you switch it on.'); }, 'Bookings are open'); },
  'evp-close': d => { if (!confirm('Close bookings for this event? You can open them again.')) return; guard(async () => { await DB.update('events', d.id, { pack: 'closed' }); await refresh(['events']); }, 'Bookings closed'); },
  'evp-flyer': d => { const e = S.events.find(x => x.id === d.id), w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print'); w.document.write(`<!doctype html><title>${esc(e.name)} flyer</title><style>@font-face{font-family:Fredoka;font-weight:500 600;src:url(${location.origin}/fonts/fredoka-v17-latin.woff2) format('woff2')}@page{size:A4;margin:0}body{margin:0;padding:20px;background:#eee}@media print{body{padding:0;background:#fff}.flyer{zoom:1.334}}</style>${flyerHtml(e)}<script>setTimeout(()=>print(),400)<\/script>`); w.document.close(); },
  'evp-print-req': d => guard(async () => { const e = S.events.find(x => x.id === d.id); await DB.insert('print_requests', { title: `${e.name} flyer`, qty: '50', size: 'A4 colour', details: 'Print or save as PDF from the event: ' + location.origin + '/#/eventpack/' + e.id, requested_by: S.me.id, status: 'requested', requested_at: new Date().toISOString() }); await refresh(['print_requests']); }, 'Print request sent'),
  'evp-edit': d => { const e = S.events.find(x => x.id === d.id), x = e.details || {};
    modal('Edit the words', `<form class="form" data-form="evp-edit" data-id="${e.id}">${field('Tagline', inp('tagline', x.tagline || ''), 'full')}${field('About', `<textarea name="about" rows="5">${esc(x.about || '')}</textarea>`, 'full')}${field('What to bring', inp('bring', x.bring || ''), 'full')}${seePrices() ? field('A note about price', inp('members', x.members || ''), 'full') : ''}${field('Bring a friend', inp('friend', x.friend || ''), 'full')}
      ${field('Social posts (one per line)', `<textarea name="social" rows="4">${esc((x.social || []).join('\n'))}</textarea>`, 'full')}${field('Flyer headline', inp('fh', (x.flyer || {}).headline || e.name), 'full')}${field('Flyer line', inp('fl', (x.flyer || {}).line || ''), 'full')}<div class="full"><button class="btn pri">Save</button></div></form>`, { wide: true }); }
});
FORMS['evp-edit'] = async (f, v) => { const e = S.events.find(x => x.id === f.dataset.id); await DB.update('events', e.id, { details: Object.assign({}, e.details || {}, { tagline: v.tagline.trim(), about: v.about, bring: v.bring, members: v.members ?? (e.details || {}).members, friend: v.friend, social: v.social.split('\n').map(x => x.trim()).filter(Boolean), flyer: Object.assign({}, (e.details || {}).flyer || {}, { headline: v.fh, line: v.fl }) }) }); closeModal(); await refresh(['events']); toast('Saved'); };

// ---------- Approvals: everything waiting on an owner, at the top ----------
function approvalItems() {
  if (!canOpen('approvals')) return [];
  const out = [];
  roWaiting().forEach(w => out.push(['roster.review', `Roster: week of ${fmtD(w)}`, 'Ready to check, then publish', '#/roster/' + w]));
  (S.events || []).filter(e => e.pack === 'review').forEach(e => out.push(['events.approve', `New event: ${e.name}`, (e.made_by ? `Built by ${staffNm2(e.made_by)}. ` : '') + (e.slug ? 'Look at the booking page, texts, email and flyer, then open bookings' : 'Look it over, then approve it'), (e.slug ? '#/eventpack/' : '#/events/') + e.id]));
  S.holds.filter(h => h.status === 'waiting').forEach(h => out.push(['memberships.holds_approve', `Hold ${h.ref}: ${fname(fam(h.family_id))}`, (h.staff_note || '').split('\n').filter(l => /^Recommended/.test(l)).pop() || 'Waiting for your yes or no', '#/memberships']));
  S.cancellations.filter(c => c.status === 'awaiting').forEach(c => out.push(['memberships.cancels_approve', `Early stop ${c.ref}: ${fname(fam(c.family_id))}`, (c.staff_note || '').split('\n').filter(l => /^Recommended/.test(l)).pop() || 'Waiting for your decision', '#/memberships']));
  (S.print_requests || []).filter(x => x.status === 'requested').forEach(x => out.push(['prints.approve', `Print: ${x.title}`, `Asked by ${staffNm2(x.requested_by)}`, '#/prints']));
  (S.report_cards || []).filter(r => r.status === 'ready').forEach(r => out.push(['events.cards_approve', `Report card: ${sname(S._students[r.student_id] || {})}`, 'Ready for you', '#/events/' + r.event_id]));
  (S.ideas || []).filter(i => i.status === 'sent' && !i.event_id).forEach(i => out.push(['ideas.approve', `${i.kind === 'event' ? 'Event idea' : 'New routine'}: ${i.title}`, `Asked by ${staffNm2(i.asked_by)}${i.kind === 'event' ? '. Build it, then approve it' : ''}`, '#/ideas']));
  openMoves().filter(m => m.status === 'ready').forEach(m => out.push(['progress.moves_approve', `Moving up: ${sname(S._students[m.student_id])}`, `${m.programme}: ${UX.levelName(m.from_level)} to ${UX.levelName(m.to_level)}`, '#/progress']));
  return out.filter(x => may(x[0]));
}
SCREENS.approvals = () => {
  const items = approvalItems(), un = S.automations.filter(a => a.audience === 'family' && !a.approved_at && a.flow !== 'archived').length;
  return head('Approvals', 'Everything waiting on an owner. Nothing here has gone out to anyone.') +
    `<section class="card">${items.length ? `<div class="list">${items.map(([, t, s2, h]) => `<a class="item" href="${h}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(t)}</div><div class="s">${esc(s2)}</div></div><span class="muted">›</span></a>`).join('')}</div>` : '<p class="empty">Nothing waiting on you.</p>'}</section>
    <section class="card" style="margin-top:12px"><a href="#/automations" style="text-decoration:none;color:inherit" class="row between"><div><b>Texts & emails</b><div class="muted small">${un} family message${un === 1 ? '' : 's'} not approved yet · sending is ${S.ghl && S.ghl.send_on ? 'on' : 'off'}</div></div><span class="muted">›</span></a></section>`;
};
ICON.approvals = '<path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="9"/>';
ICON.build = '<path d="M12 5v14M5 12h14"/>';

// ---------- Ideas (31 Dec 2026, Tate): a teacher asks to run an event or teach a new routine; an owner says yes, no, or asks a question ----------
// Loaded when it's needed, not with everything else. All changes go through the idea_ functions in the database, which check who is asking.
ICON.ideas = '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>';
const ID_ST = { sent: ['Waiting for an answer', 'warn'], question: ['Question to answer', 'brand'], yes: ['Approved', 'ok'], no: ['Not this time', ''], withdrawn: ['Withdrawn', ''] };
const idBoss = () => may('ideas.approve'), idOpen = i => ['sent', 'question'].includes(i.status), idMine = i => i.asked_by === S.me.id;
/** Who it goes to: the person an owner picked, or anyone who can approve. */
const idTo = () => { const p = S._staff[(setting('ideas') || {}).to]; return p && p.active !== false ? p.name.split(' ')[0] : ''; };
let ideaAt = 0;
async function ideaLoad() { ideaAt = Date.now(); try { S.ideas = await DB.all('ideas'); } catch (e) { S.ideas = S.ideas || []; UI.idErr = e.message; return; } UI.idErr = ''; }
function ideaAsk() { if (!canOpen('ideas') || Date.now() - ideaAt < 30000) return; ideaLoad().then(() => { if (['ideas', 'approvals', 'today'].includes(route().name) && !$('#modal') && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) { UI.keepScroll = true; draw(); } }); }
const ideaDone = async (t, more = []) => { closeModal(); await ideaLoad(); await refresh(more.concat('tasks')); toast(t); };
function ideaFacts(i) {
  const d = i.data || {}, cls = S._classes[d.class], show = (S.events || []).find(e => e.id === d.show), days = d.from ? (d.to && d.to !== d.from ? `${fmtLong(d.from)} to ${fmtLong(d.to)}` : fmtLong(d.from)) : 'Not decided yet';
  const rows = i.kind === 'event' ? [['Kind', (EVB_KINDS[d.type] || {}).label], ['When', days], ['Time', d.start ? fmtT(d.start) + (d.end ? ' to ' + fmtT(d.end) : '') : d.end ? 'Until ' + fmtT(d.end) : ''], ['Ages', d.ages], ['Children', d.cap ? 'About ' + d.cap : '']]
    : [['Class', cls ? `${cls.name}, ${DAYS[cls.day]} ${fmtT(cls.start_time)}` : d.class_name], ['For', show ? show.name : 'Class only'], ['Start', d.from ? fmtLong(d.from) : 'Not decided yet'], ['Song', d.song]];
  return `<dl class="ev-dl">${rows.concat([['About', i.about], ['Needs', i.needs]]).filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd class="pre">${esc(v)}</dd></div>`).join('')}${/^https?:\/\//i.test(d.link || '') ? `<div><dt>Video</dt><dd><a href="${esc(d.link)}" target="_blank" rel="noopener">Open the link</a></dd></div>` : ''}</dl>`;
}
const ID_SAY = { question: 'asked', answer: 'answered', yes: 'said yes', no: 'said not this time' };
function ideaCard(i) {
  const going = i.event_id && idOpen(i), [t, k] = going ? ['Being built', 'brand'] : ID_ST[i.status] || [i.status, ''], mine = idMine(i), boss = idBoss(), talk = (i.talk || []).filter(x => x.text || ['yes', 'no'].includes(x.what)), ev = (S.events || []).find(e => e.id === i.event_id), show = (S.events || []).find(e => e.id === (i.data || {}).show), b = [];
  if (boss && idOpen(i) && !going) b.push(`${i.kind === 'event' ? may('events.build') ? `<button class="btn pri" data-act="idea-setup" data-id="${i.id}">Build the event</button>` : '' : `<button class="btn pri" data-act="idea-say" data-id="${i.id}" data-v="yes">Approve</button>`}<button class="btn" data-act="idea-say" data-id="${i.id}" data-v="question">Ask a question</button><button class="btn" data-act="idea-say" data-id="${i.id}" data-v="no">Say no</button>`);
  if (mine && idOpen(i) && !going) b.push(`<button class="btn" data-act="idea-edit" data-id="${i.id}">Change it</button><button class="btn" data-act="idea-withdraw" data-id="${i.id}">Withdraw</button>`);
  if (i.status === 'yes' && !i.event_id && i.kind === 'event' && boss && may('events.build')) b.push(`<button class="btn pri" data-act="idea-setup" data-id="${i.id}">Build the event</button>`); // its event was deleted
  if (i.status === 'yes' && !i.event_id && i.kind === 'routine' && show) b.push(`<button class="btn pri" data-act="idea-show" data-id="${i.id}">Add it to ${esc(show.name)}</button>`);
  if (ev && canOpen('events')) b.push(`<a class="btn" href="#/events/${ev.id}">Open ${esc(ev.name)}</a>`);
  return `<section class="card idea" id="idea-${i.id}"><div class="row between"><h2>${esc(i.title)}</h2>${chip(t, k)}</div><p class="muted small">${i.kind === 'event' ? 'Event' : 'New routine'}${mine ? ', sent ' : `, from ${esc((S._staff[i.asked_by] || {}).name || 'a teacher')}, `}${fmtD((i.created_at || '').slice(0, 10))}</p>${ideaFacts(i)}
    ${talk.length ? `<ul class="talk">${talk.map(x => `<li><b>${x.by === S.me.id ? 'You' : esc(staffNm2(x.by))} ${ID_SAY[x.what] || ''}</b>${x.text ? `<p>${esc(x.text)}</p>` : ''}</li>`).join('')}</ul>` : ''}
    ${mine && i.status === 'question' && !going ? `<form class="form" data-form="idea-answer" data-id="${i.id}">${field('Your answer', '<textarea name="text" rows="3" maxlength="1000" required></textarea>', 'full')}<div class="full"><button class="btn pri">Send answer</button></div></form>` : ''}
    ${b.length ? `<div class="row acts">${b.join('')}</div>` : ''}</section>`;
}
SCREENS.ideas = () => {
  const all = (S.ideas || []).slice().sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')), boss = idBoss(), to = idTo();
  const need = i => boss ? idOpen(i) || i.status === 'yes' && !i.event_id && (i.kind === 'event' || (S.events || []).some(e => e.id === (i.data || {}).show)) : idOpen(i) || i.status !== 'withdrawn' && (i.decided_at || '').slice(0, 10) >= addDays(today(), -30), on = all.filter(need), old = all.filter(i => !need(i));
  if (boss) on.sort((a, b) => (b.status === 'sent') - (a.status === 'sent')); // the ones waiting on you first
  // people who can plan events skip the short form: they build the event, and the finished event is what gets approved
  const own = may('events.build'), built = boss ? [] : (S.events || []).filter(e => e.made_by === S.me.id && ['draft', 'review'].includes(e.pack) && e.status !== 'done');
  const pick = isOwner() ? `<div class="idea-to">${field('Phone alert goes to', `<select id="ideaTo">${opt('', 'Everyone who can approve', (setting('ideas') || {}).to || '')}${S.staff.filter(p => p.active && permSet('ideas.approve', p) === 'write').map(p => opt(p.id, p.name, (setting('ideas') || {}).to)).join('')}</select>`)}</div>` : '';
  return head('Ideas', boss ? 'What teachers have asked to run or teach. Nothing goes to families from here.' : own ? `To run an event, build it first, then send it to ${esc(to || 'the owners')} to approve. For a new routine, fill in the short form.` : `Want to run an event or teach a new routine? Send it to ${esc(to || 'the owners')} here.`, may('ideas.ask') ? `${own ? `<a class="btn ${boss ? '' : 'pri'}" href="#/build">Run an event</a>` : '<button class="btn pri" data-act="idea-new" data-k="event">Run an event</button>'}<button class="btn ${boss ? '' : 'pri'}" data-act="idea-new" data-k="routine">Teach a new routine</button>` : '') +
    `<div class="ideas">${built.length ? `<section class="card"><h2>Events you're building</h2><div class="list">${built.map(e => `<a class="item ev-link" href="#/events/${e.id}"><div class="grow"><div class="t">${esc(e.name)}</div><div class="s">${esc(e.back_note ? 'Sent back: ' + e.back_note : e.pack === 'review' ? 'Waiting for approval' : 'Not sent yet')}</div></div><span class="muted">›</span></a>`).join('')}</div></section>` : ''}${UI.idErr ? `<p class="err-t">These couldn't be loaded: ${esc(UI.idErr)}</p>` : ''}${!S.ideas ? '<p class="empty">Loading…</p>' : on.length ? on.map(ideaCard).join('') : `<section class="card"><p class="empty">${boss ? 'Nothing to answer. New ones also show in Approvals.' : 'Nothing sent yet. Pick one of the buttons above.'}</p></section>`}
    ${old.length ? `<details class="ev-old"><summary>Older (${old.length})</summary>${old.slice(0, 60).map(ideaCard).join('')}</details>` : ''}${pick}</div>`;
};
function ideaForm(kind, i) {
  const x = i || {}, d = x.data || {}, to = idTo() || 'the owners', shows = (S.events || []).filter(e => ['concert', 'competition'].includes(e.kind) && (e.id === d.show || e.status !== 'done' && (!e.date || evEnd(e) >= today()))), ta = (n, v, rows, ph, max, req = '') => `<textarea name="${n}" rows="${rows}" maxlength="${max}" placeholder="${ph}" ${req}>${esc(v || '')}</textarea>`;
  modal(i ? 'Change your request' : kind === 'event' ? 'Ask to run an event' : 'Ask to teach a new routine', `<form class="form" data-form="idea" data-id="${x.id || crypto.randomUUID()}" data-kind="${kind}">${kind === 'event' ?
    field('What is it called?', inp('title', x.title || '', 'text', 'required maxlength="80" placeholder="e.g. Aerial Silks Workshop"'), 'full') + field('What kind of event?', `<select name="type" required>${opt('', 'Choose one', d.type || '')}${Object.entries(EVB_KINDS).map(([k, v]) => opt(k, v.label, d.type)).join('')}</select>`) + field('Ages', inp('ages', d.ages || '', 'text', 'maxlength="40" placeholder="e.g. 5 to 12"')) + field('About how many children?', inp('cap', d.cap || '', 'number', 'min="1" max="9999"')) +
    field('First day (if you know)', inp('from', d.from || '', 'date')) + field('Last day (if more than one)', inp('to', d.to || '', 'date')) + '<span class="gap"></span>' + field('Starts', inp('start', d.start || '', 'time')) + field('Finishes', inp('end', d.end || '', 'time')) + field('What will the children do?', ta('about', x.about, 4, 'What happens on the day, and who would teach it', 2000, 'required'), 'full') + field('What do you need? (optional)', ta('needs', x.needs, 2, 'Another teacher, equipment, music, craft', 1000), 'full')
    : field('Name of the routine', inp('title', x.title || '', 'text', 'required maxlength="80" placeholder="e.g. Level 2 jazz: City Lights"'), 'full') + field('Which class?', `<select name="class">${opt('', 'No class yet', d.class || '')}${classOptions(d.class)}</select>`, 'full') + (shows.length ? field('Is it for a show?', `<select name="show">${opt('', 'No, class only', d.show || '')}${shows.map(e => opt(e.id, e.name, d.show)).join('')}</select>`) : '') + field('Start teaching it (if you know)', inp('from', d.from || '', 'date')) +
    field('Song (optional)', inp('song', d.song || '', 'text', 'maxlength="120" placeholder="Song and artist"')) + field('Link to the song or a video (optional)', inp('link', d.link || '', 'url', 'maxlength="500" placeholder="https://"'), 'full') + field('What is the routine like?', ta('about', x.about, 4, 'The style, the main skills, and how long it runs', 2000, 'required'), 'full') + field('What do you need? (optional)', ta('needs', x.needs, 2, 'Costumes, props, extra class time', 1000), 'full')}
    ${i && i.status === 'question' ? field('Your answer to the question', ta('note', '', 2, '', 1000, 'required'), 'full') : ''}<div class="full"><button class="btn pri">${i ? 'Save' : 'Send to ' + esc(to)}</button></div></form>`, { wide: true });
}
/** The event builder, filled in with what they asked for. Nothing is saved until Create, and it's approved after that. */
function ideaBuild(i) {
  const d = i.data || {}, k = EVB_KINDS[d.type] || EVB_KINDS.other, t = today(), days = []; let from = d.from && d.from >= t ? d.from : '';
  if (from) for (let x = from; x <= (k.multi && d.to || from) && days.length < 31; x = addDays(x, 1)) days.push(x);
  const wk = days.filter(x => dow(x) < 5), a = { kind: EVB_KINDS[d.type] ? d.type : 'other', name: i.title, days: days.length > 5 ? wk : days, themes: {}, month: from.slice(0, 7), about: i.about, notes: [i.about, i.needs && 'Needs: ' + i.needs].filter(Boolean).join('\n') };
  ['start', 'end', 'ages', 'cap'].forEach(x => { if (d[x]) a[x] = d[x]; }); UI.evb = { a, idea: i.id }; goTo('#/build');
}
const ideaOf = d => (S.ideas || []).find(x => x.id === d.id);
Object.assign(ACT, {
  'idea-new': d => ideaForm(d.k || d.then),
  'idea-edit': d => { const i = ideaOf(d); if (i) ideaForm(i.kind, i); },
  'idea-withdraw': d => { if (!confirm('Withdraw this request?')) return; guard(async () => { await DB.rpc('idea_withdraw', { p_id: d.id }); await ideaDone('Withdrawn'); }); },
  'idea-say': d => { const i = ideaOf(d), who = esc(staffNm2(i.asked_by)), [h, l, b] = { yes: ['Approve', 'Anything to add? (optional)', 'Approve'], no: ['Say no to', `Why? ${who} will see this`, 'Send'], question: ['Ask about', `Your question for ${who}`, 'Send question'] }[d.v];
    modal(`${h} ${esc(i.title)}`, `<form class="form" data-form="idea-say" data-id="${i.id}" data-v="${d.v}">${field(l, `<textarea name="text" rows="4" maxlength="1000" ${d.v === 'yes' ? '' : 'required'}></textarea>`, 'full')}<div class="full"><button class="btn pri">${b}</button></div></form>`); },
  'idea-setup': d => { const i = ideaOf(d); if (i) ideaBuild(i); },
  'idea-show': (d, b) => { const i = ideaOf(d), x = i.data || {}, e = S.events.find(y => y.id === x.show); if (!e) return; b.disabled = true; // linked first, so two people tapping it can't add it twice
    guard(async () => { await DB.rpc('idea_link', { p_id: i.id, p_event: e.id }); await DB.insert('event_groups', { event_id: e.id, name: i.title, class_id: S._classes[x.class] ? x.class : null, sort: evGroups(e.id).length }); await ideaDone('Added to ' + e.name, ['event_groups']); }).finally(() => { b.disabled = false; }); }
});
FORMS.idea = async (f, v) => { const { title, about, needs, note, ...more } = v, was = ideaOf(f.dataset); await DB.rpc('idea_send', { p: { id: f.dataset.id, kind: f.dataset.kind, title, about, needs, note, data: more } }); const to = idTo(); await ideaDone(was ? 'Saved' : 'Sent to ' + (to || 'the owners')); if (route().name !== 'ideas') goTo('#/ideas'); };
FORMS['idea-answer'] = async (f, v) => { await DB.rpc('idea_answer', { p_id: f.dataset.id, p_text: v.text }); await ideaDone('Answer sent'); };
FORMS['idea-say'] = async (f, v) => { await DB.rpc('idea_decide', { p_id: f.dataset.id, p_what: f.dataset.v, p_text: v.text }); await ideaDone({ yes: 'Approved', no: 'Sent', question: 'Question sent' }[f.dataset.v]); };
document.addEventListener('change', e => { if (e.target.id !== 'ideaTo') return; const to = e.target.value || null; guard(async () => { await DB.rpc('idea_to', { p_staff: to }); await refresh(['settings']); }, 'Saved'); });

// ---------- Settings → Payments: Stripe card payments for event bookings and the class pass, and the pass price (owners) ----------
async function payStatus() { try { UI.payS = await DB.fn('pay', { act: 'status' }); } catch (e) { UI.payS = { ok: false, error: e.message }; } UI.keepScroll = true; draw(); }
function paymentsCard() {
  const on = !!(((S.settings || []).find(x => x.key === 'stripe') || {}).value || {}).stripe_on, ps = UI.payS;
  if (!ps && !DB.demo) payStatus();
  return `<div class="card"><h2 style="margin-top:0">Card payments (Stripe)</h2><p class="muted small">Families pay for event bookings and the 7-day class pass by card on Stripe's own page. ADA's Stripe keys stay in Supabase, never in the hub.</p>
    <div class="list"><div class="item"><div class="grow"><div class="t">Stripe key ${ps && ps.key ? chip(ps.live ? 'Saved (live)' : 'Saved (test)', 'ok') : chip('Not saved', 'warn')}</div><div class="s">Supabase → Edge Functions → Secrets: STRIPE_SECRET_KEY</div></div></div>
    <div class="item"><div class="grow"><div class="t">Payment confirmations ${ps && ps.webhook ? chip('Saved', 'ok') : chip('Not saved', 'warn')}</div><div class="s">In Stripe: Developers → Webhooks → add endpoint <code>${esc((ps && ps.hook_url) || '…/functions/v1/pay')}</code> for <code>checkout.session.completed</code>, then save its signing secret as STRIPE_WEBHOOK_SECRET</div></div></div>
    <div class="item"><div class="grow"><div class="t">Card payments on the event and class pass pages ${on ? chip('On', 'ok') : chip('Off: families pay at the studio')}</div></div>${isOwner() ? `<button class="btn sm ${on ? '' : 'pri'}" data-act="pay-on" data-v="${on ? '' : '1'}" ${!on && !(ps && ps.key && ps.webhook) ? 'disabled title="Save both keys first"' : ''}>${on ? 'Switch off' : 'Switch on'}</button>` : ''}</div></div></div>
    <div class="card" style="margin-top:16px"><h2 style="margin-top:0">7-day class pass price</h2><p class="muted small">Shown on the class pass page, for each child. Leave it empty to show no price and take no payment.</p>
    <form class="form" data-form="passprice">${field('Price per child ($)', inp('price', (((S.settings || []).find(x => x.key === 'pass') || {}).value || {}).price || '', 'number', 'min="0" max="999" step="0.01" inputmode="decimal"'))}<div class="full"><button class="btn pri">Save price</button></div></form></div>`;
}
FORMS.passprice = async (f, v) => { const n = Math.round((Number(v.price) || 0) * 100) / 100; await DB.upsert('settings', { key: 'pass', value: n ? { price: n } : {} }, 'key'); await refresh(['settings']); toast(n ? 'Price saved' : 'Price removed'); };
Object.assign(ACT, { 'pay-on': d => guard(async () => { await DB.upsert('settings', { key: 'stripe', value: { stripe_on: !!d.v } }, 'key'); await refresh(['settings']); }, d.v ? 'Card payments on' : 'Card payments off') });

// ---------- Settings → Daily limits (owners): today's use, and the off switches. The rules are in the database (0042_limits.sql) ----------
async function useLoad() { try { UI.useT = await DB.rpc('usage_today', {}); } catch (e) { UI.useT = { error: e.message }; } if (route().name === 'settings' && UI.setTab === 'limits') { UI.keepScroll = true; draw(); } }
const offs = () => ((S.settings || []).find(x => x.key === 'limits') || {}).value || {};
function limitsCard() {
  const u = UI.useT; if (!u) { useLoad(); return '<div class="card"><p class="muted">Counting today…</p></div>'; }
  if (u.error) return `<div class="card"><p>${esc(u.error)}</p><button class="btn" data-act="set-tab" data-v="limits">Try again</button></div>`;
  const L = u.limits, o = offs(), row = (t, n, max, sub, usd) => { const p = Math.min(100, Math.round(100 * n / max)), f = x => usd ? 'US$' + Number(x).toFixed(2) : Number(x).toLocaleString('en-AU');
    return `<div class="item"><div class="grow"><div class="row between"><span class="t">${t}</span><span class="small"><b>${f(n)}</b> of ${f(max)}</span></div><div class="evb-bar" style="margin:6px 0" aria-hidden="true"><i style="width:${p}%${p >= 80 ? ';background:var(--err)' : ''}"></i></div><div class="s">${sub}</div></div></div>`; };
  const sw = (k, t, sub) => `<div class="item"><div class="grow"><div class="t">${t} ${o[k] ? chip('Off', 'err') : chip('On', 'ok')}</div><div class="s">${sub}</div></div><button class="btn sm ${o[k] ? 'pri' : 'danger'}" data-act="limit-off" data-k="${k}" data-v="${o[k] ? '' : '1'}" aria-label="Switch ${t} ${o[k] ? 'on' : 'off'}">Switch ${o[k] ? 'on' : 'off'}</button></div>`;
  return `<div class="card"><h2 style="margin-top:0">Used today</h2><p class="muted small">These stop a mistake or a stolen login running up a bill. They start again at midnight. Messages sent inside GHL itself aren't counted.</p><div class="list">
      ${row('Texts', u.text, L.text_total, `${L.text_person} for each person, ${L.text_same} to the same number. Automatic texts count towards the total.`)}
      ${row('Single emails', u.email, L.email_total, 'Replies, emails to one family, and automatic emails.')}
      ${row('Family emails', u.family_email, L.family_email_total, 'Sent to many families at once. Counted over the last 24 hours. The rest wait and go when there\'s room.')}
      ${row('Claude', u.claude, L.claude_total, `${L.claude_person} for each person, ${L.claude_at_once} at once.`)}
      ${row('Claude cost', u.claude_usd, L.claude_usd, 'Claude stops for the day when this is used up.', 1)}</div>
      ${u.people.length ? `<h3 style="margin:14px 0 4px">Who</h3><div class="list">${u.people.map(p => `<div class="item"><div class="grow t">${esc(p.name)}</div><span class="small muted">${p.texts} ${p.texts === 1 ? 'text' : 'texts'} · Claude ${p.claude} ${p.claude === 1 ? 'time' : 'times'}</span></div>`).join('')}</div>` : ''}</div>
    <div class="card" style="margin-top:14px"><h2 style="margin-top:0">Off switches</h2><p class="muted small">Only owners can change these. They work straight away.</p><div class="list">${sw('claude_off', 'Claude', 'Writing help for messages, events, report cards and email replies.')}${sw('texts_off', 'Staff texts', 'Any text a person sends from the hub. Automatic messages have their own switch in Settings, GHL.')}</div></div>`;
}
Object.assign(ACT, { 'limit-off': d => { const c = d.k === 'claude_off'; if (d.v && !confirm(c ? 'Switch Claude off for everyone?' : 'Switch off texts for all staff?')) return;
  guard(async () => { await DB.upsert('settings', { key: 'limits', value: Object.assign({}, offs(), { [d.k]: !!d.v }) }, 'key'); await refresh(['settings']); toast((c ? 'Claude is ' : 'Staff texts are ') + (d.v ? 'off' : 'on')); }); } });

// ---------- Claude suggestions (the ai function: counts and wording only, never family details) ----------
const AI = { opts: [], sugg: [] };
Object.assign(ACT, {
  'ai-wording': (d, btn) => guard(async () => {
    const f = document.querySelector('[data-form=auto]'), a = S._auto[d.k], box = $('#aiOpts'); if (!f || !box) return;
    btn.disabled = true; box.innerHTML = '<p class="muted small">Claude is writing three versions…</p>';
    const r = await DB.fn('ai', { act: 'wording', channel: a.channel, flow: secName(a.flow), when: whenText(a), subject: f.subject ? f.subject.value : null, body: f.body.value });
    btn.disabled = false;
    if (!r.ok) { box.innerHTML = `<p class="small" style="color:var(--err)">${esc(r.error || 'Claude is not available right now.')}</p>`; return; }
    AI.opts = r.options || [];
    box.innerHTML = AI.opts.map((o, i) => `<div class="card flat" style="margin-top:8px"><div class="row between"><b>${esc(o.label || 'Option ' + (i + 1))}</b><button type="button" class="btn sm" data-act="ai-use" data-i="${i}">Use this</button></div>
      ${o.subject ? `<div class="small"><b>Subject:</b> ${esc(o.subject)}</div>` : ''}<pre style="white-space:pre-wrap;margin:6px 0">${esc(o.body)}</pre><p class="muted tiny" style="margin:0">${esc(o.why || '')}</p></div>`).join('') +
      (r.notes ? `<p class="muted small">${esc(r.notes)}</p>` : '') + '<p class="muted tiny">Using one only fills in the wording above. Save it, then an owner approves it.</p>';
  }),
  'ai-use': d => { const o = AI.opts[+d.i], f = document.querySelector('[data-form=auto]'); if (!o || !f) return; f.body.value = o.body; if (o.subject && f.subject) f.subject.value = o.subject; autoPreview(); toast('Filled in. Save wording to keep it.'); },
  'ai-wf': () => {
    modal('Suggest workflows', `<form class="form" data-form="ai-wf">${field('What do you want help with? (optional)', inp('focus', '', 'text', 'placeholder="e.g. more class passes joining, fewer cancellations, re-engaging families on hold"'), 'full')}
      <p class="muted small full">Claude looks at the hub's numbers (counts only, never names or contact details) and the messages already set up, and suggests workflows with the wording. Adding one saves it switched off for an owner to approve.</p>
      <div class="full"><button class="btn pri">Suggest</button></div><div class="full" id="aiWf"></div></form>`, { wide: true });
  },
  'ai-wf-add': d => guard(async () => {
    const sg = AI.sugg[+d.i]; if (!sg) return;
    const [w] = [].concat(await DB.insert('workflows', { name: sg.name, flow: sg.flow, trigger: sg.trigger, notes: 'Suggested by Claude: ' + (sg.why || '').slice(0, 200), created_by: S.me.id }));
    let max = S.automations.reduce((m, a) => Math.max(m, a.sort || 0), 0);
    for (const st of sg.steps) await DB.insert('automations', { key: 'wf_' + Math.random().toString(36).slice(2, 10), flow: sg.flow, name: st.name || sg.name, description: 'Workflow: ' + sg.name, channel: st.channel, audience: 'family', mode: 'record',
      subject: st.channel === 'email' ? (st.subject || sg.name) : null, body: st.body, sort: ++max, custom: true, workflow: w.id, trigger: sg.trigger, trigger_days: st.days || 0, created_by: S.me.id });
    audit('workflow_ai_add', { id: w.id, name: sg.name }); closeModal(); goTo('#/workflows'); await refresh(['automations', 'workflows']);
  }, 'Added, switched off. Check the wording, then approve each step.')
});
FORMS['ai-wf'] = async (f, v) => {
  const box = $('#aiWf'); box.innerHTML = '<p class="muted small">Claude is looking at your numbers and messages…</p>';
  const r = await DB.fn('ai', { act: 'workflows', focus: v.focus || '' });
  if (!r.ok) { box.innerHTML = `<p class="small" style="color:var(--err)">${esc(r.error || 'Claude is not available right now.')}</p>`; return; }
  AI.sugg = r.suggestions || [];
  box.innerHTML = AI.sugg.length ? AI.sugg.map((sg, i) => `<div class="card flat" style="margin-top:10px"><div class="row between"><div><b>${esc(sg.name)}</b><div class="muted small">${esc(secName(sg.flow))} · ${esc(trigFirst(sg.trigger))}</div></div><button type="button" class="btn sm pri" data-act="ai-wf-add" data-i="${i}">Add as draft</button></div>
    <p class="small" style="margin:6px 0">${esc(sg.why || '')}</p>${sg.steps.map(st => `<div class="small" style="margin-top:6px"><span class="chip">${esc(trigText(sg.trigger, st.days))}</span> ${st.channel === 'sms' ? 'Text' : 'Email'}: <b>${esc(st.name || '')}</b>${st.subject ? `<div class="muted">Subject: ${esc(st.subject)}</div>` : ''}<pre style="white-space:pre-wrap;margin:4px 0">${esc(st.body)}</pre></div>`).join('')}</div>`).join('')
    : '<p class="muted small">No new suggestions this time.</p>';
};

// ---------- the workflows' timing (runs in the hub's sweep, any signed-in device; each message once, kept on record unless on) ----------
async function customSweep(t) {
  const steps = (S.automations || []).filter(a => a.custom && a.trigger && a.mode !== 'off' && a.flow !== 'archived');
  if (!steps.length) return false;
  const sent = new Set((S.outbox || []).map(o => o.related));
  const due = base => base && base <= t && t <= addDays(base, 2); // a 3-day window, so a day nobody opened the hub isn't missed
  const fire = async (a, f, ss, extra, rel) => { rel = 'wf:' + a.key + ':' + rel; if (!f || !f.id || sent.has(rel)) return; sent.add(rel); await queue(a.key, f, vars(f, ss, extra), rel); };
  for (const a of steps) {
    const n = a.trigger_days || 0;
    try {
      if (a.trigger === 'pass_start' || a.trigger === 'pass_end_nojoin') for (const tr of S.trials) {
        const s = S._students[tr.student_id]; if (!s) continue;
        if (a.trigger === 'pass_start' && !oneClass(tr) && tr.status !== 'not_joining' && due(addDays(tr.pass_start, n))) await fire(a, fam(tr.family_id), [s], { pass_start: fmtD(tr.pass_start), pass_end: fmtD(tr.pass_end), pass_link: passLink(tr) }, tr.id);
        if (a.trigger === 'pass_end_nojoin' && tr.status !== 'joined' && due(addDays(tr.pass_end, n))) await fire(a, fam(tr.family_id), [s], { pass_start: fmtD(tr.pass_start), pass_end: fmtD(tr.pass_end), pass_link: passLink(tr) }, tr.id);
      }
      if (a.trigger === 'hold_start' || a.trigger === 'hold_end') for (const h of S.holds.filter(h => ['signed', 'active', 'ended'].includes(h.status))) {
        const ss = (h.student_ids || []).map(id => S._students[id]).filter(Boolean), x = { ref: h.ref, start: fmtLong(h.start_date), back: fmtLong(h.end_date), end: fmtLong(h.end_date) };
        if (a.trigger === 'hold_start' && due(addDays(h.start_date, n))) await fire(a, fam(h.family_id), ss, x, h.id);
        if (a.trigger === 'hold_end' && h.status !== 'ended' && due(addDays(h.end_date, -n))) await fire(a, fam(h.family_id), ss, x, h.id);
      }
      if (a.trigger === 'cancel_last_before' || a.trigger === 'cancel_last_after') for (const c of S.cancellations.filter(c => ['sent', 'signed', 'done'].includes(c.status) && c.last_class)) {
        const ss = (c.student_ids || []).map(id => S._students[id]).filter(Boolean), x = { ref: c.ref, last_class: fmtLong(c.last_class), reason: c.reason };
        if (a.trigger === 'cancel_last_before' && due(addDays(c.last_class, -n))) await fire(a, fam(c.family_id), ss, x, c.id);
        if (a.trigger === 'cancel_last_after' && due(addDays(c.last_class, n))) await fire(a, fam(c.family_id), ss, x, c.id);
      }
      if (a.trigger === 'makeup_expiry') for (const m of S.makeups.filter(m => m.status === 'owed')) {
        const s = S._students[m.student_id]; if (s && due(addDays(m.expires_on, -n))) await fire(a, fam(s.family_id), [s], {}, m.id);
      }
      if (a.trigger === 'joined') for (const f of S.families.filter(f => f.status === 'active')) {
        const start = kids(f.id).map(s => (membership(s.id) || {}).start_date).filter(Boolean).sort()[0];
        if (start && due(addDays(start, n))) await fire(a, f, kids(f.id).filter(s => s.status === 'active'), {}, f.id);
      }
      if (a.trigger === 'away') for (const s of S.students.filter(s => s.status === 'active' && !holdOn(s.id, t))) {
        const last = lastSeen(s), od = last ? openDays(last, t) : -1; if (last && !closedOn(t) && od >= Math.max(1, n) && od <= Math.max(1, n) + 2) await fire(a, fam(s.family_id), [s], {}, s.id + ':' + last);
      }
      if (a.trigger === 'birthday') for (const s of S.students.filter(s => s.dob && ['active', 'hold', 'trial'].includes(s.status))) {
        let bd = t.slice(0, 4) + s.dob.slice(4); if (bd < addDays(t, -2)) bd = (+t.slice(0, 4) + 1) + s.dob.slice(4);
        if (due(addDays(bd, -n))) await fire(a, fam(s.family_id), [s], {}, s.id + ':' + bd.slice(0, 4));
      }
      const wfEv = (wfOf(a.workflow) || {}).event_id || null;
      if (a.trigger === 'event_booked') { const by = {}; (S.event_bookings || []).filter(b => ['paid', 'pay_at_studio'].includes(b.status) && (!wfEv || b.event_id === wfEv) && b.family_id).forEach(b => (by[b.ref] = by[b.ref] || []).push(b));
        for (const [ref, bs] of Object.entries(by)) { const ev = (S.events || []).find(x => x.id === bs[0].event_id) || {}; const day = (bs[0].paid_at || bs[0].created_at || '').slice(0, 10); if (!day || !due(addDays(day, n))) continue;
          await fire(a, fam(bs[0].family_id), uniq(bs.map(b => S._students[b.student_id]).filter(Boolean)), { event: ev.name, event_date: ev.date ? fmtLong(ev.date) : '', link: eventUrl(ev), ref }, ref); } }
      if (a.trigger === 'event_before' || a.trigger === 'event_after') for (const ev of (S.events || []).filter(e => e.date && (!wfEv || e.id === wfEv))) {
        const base = a.trigger === 'event_before' ? addDays(ev.date, -n) : addDays(ev.end_date || ev.date, n); if (!due(base)) continue;
        const byFam = {}; (S.event_entries || []).filter(x => x.event_id === ev.id).forEach(x => { const s = S._students[x.student_id]; if (s) (byFam[s.family_id] = byFam[s.family_id] || []).includes(s) || byFam[s.family_id].push(s); });
        for (const [fid, ss] of Object.entries(byFam)) await fire(a, fam(fid), ss, { event: ev.name, event_date: fmtLong(ev.date), link: eventUrl(ev) }, ev.id + ':' + fid);
      }
    } catch (e) { console.error('workflow', a.key, e); }
  }
  return true;
}

// ---------- Colour levels (29 Dec 2026): the studio's "belts". Which level a student is on comes from EFC; the hub never writes it ----------
const tidy = x => String(x || '').replace(/\s+/g, ' ').trim();
const stuLevels = s => efcLevels(s).map(x => ({ p: tidy(x.p), g: tidy(x.g) })).filter(x => x.p && x.g && !/private/i.test(x.p));
const pageFor = (p, g) => (S.level_pages || []).find(x => x.programme === p && x.level === g);
const pageLink = (p, g) => { const x = pageFor(p, g); return x ? `<a class="lvl" href="#/progress/l/${x.id}">${UX.level(g)}</a>` : UX.level(g); };
const progPages = p => (S.level_pages || []).filter(x => x.programme === p).sort((a, b) => a.sort - b.sort || a.level.localeCompare(b.level));
const pageSkills = id => S.skills.filter(k => k.page_id === id).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
const SKILL_BUSY = new Set();
const nextLevel = (p, g) => { const l = progPages(p), i = l.findIndex(x => x.level === g); return i < 0 ? null : l[i + 1] || null; };
const discOf = p => /acro/i.test(p) ? 'acro' : /circus/i.test(p) ? 'circus' : /tiny/i.test(p) ? 'tiny' : 'dance';
const skillLevel = (p, g) => discOf(p) === 'dance' ? `${p} ${UX.levelName(g)}` : UX.levelName(g); // what report cards and "level complete" messages call it
const curLevel = (sid, p) => { const s = S._students[sid], x = s && stuLevels(s).find(x => x.p === p); return x ? x.g : ''; };
// a move is finished once EFC shows the new level
const openMoves = () => (S.level_moves || []).filter(m => m.status !== 'no' && S._students[m.student_id] && S._students[m.student_id].status !== 'past' && curLevel(m.student_id, m.programme) !== m.to_level && !(m.status === 'given' && m.from_level && curLevel(m.student_id, m.programme) !== m.from_level));
const moveFor = (sid, p) => openMoves().find(m => m.student_id === sid && m.programme === p);
const MOVE_ST = { ready: ['Waiting for the owner', 'warn'], approved: ['Approved', 'ok'], given: ['Change it in EFC', 'brand'] };
// teachers land on Tick off, people who look after the levels land on Levels
const progTabsFor = () => { const l = progTabList(); return may('progress.levels') ? l.filter(x => x !== 'tick').concat(l.filter(x => x === 'tick')) : l; };
const progTabList = () => [...(may('progress.stars') ? ['tick'] : []), ...(may('progress.levels:read') ? ['levels'] : []), ...(may('progress.ready:read|progress.moves_approve') ? ['moves'] : []), ...(may('progress.stars:read') ? ['stars'] : [])];
function progTabs(on) { const n = openMoves().length, seen = progTabsFor(); return `<div class="tabs">${[['tick', 'Tick off'], ['levels', 'Levels'], ['moves', `Moving up${n ? ` (${n})` : ''}`], ['stars', 'Star chart']].filter(x => seen.includes(x[0])).map(([k, l]) => `<button data-act="prog-tab" data-v="${k}" class="${on === k ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
function levelCounts() { const by = {}; S.students.filter(s => s.status !== 'past').forEach(s => stuLevels(s).forEach(x => { const k = x.p + '|' + x.g; (by[k] = by[k] || []).push(s); })); return by; }
const doneOf = (sid, ks, has) => ks.filter(k => has.has(sid + ':' + k.id)).length;
const starSet = () => new Set(S.student_skills.map(x => x.student_id + ':' + x.skill_id));
function levelsScreen() {
  const by = levelCounts(), progs = uniq([...(S.level_pages || []).map(x => x.programme), ...Object.keys(by).map(k => k.split('|')[0])]).sort((a, b) => (discOf(a) === 'dance') - (discOf(b) === 'dance') || a.localeCompare(b));
  return head('Progress', 'Every level, who is on it and what they\'re working on. Levels come from EFC each day.') + progTabs('levels') +
    `<div class="grid two">${progs.map(p => { const ps = progPages(p), extra = uniq(Object.keys(by).filter(k => k.startsWith(p + '|')).map(k => k.slice(p.length + 1))).filter(g => !pageFor(p, g));
      return `<section class="card"><h2>${esc(p)}</h2><div class="list">${ps.map((x, i) => { const n = (by[p + '|' + x.level] || []).length, k = pageSkills(x.id).length; return `<div class="item lvrow"><a class="grow" href="#/progress/l/${x.id}">${UX.level(x.level)}<span class="s">${n} student${n === 1 ? '' : 's'}${k ? ` · ${k} skill${k === 1 ? '' : 's'}` : may('progress.levels') ? ' · no skills yet' : ''}${x.published ? ' · families can see it' : ''}</span></a>${may('progress.levels') && UI.lvOrder === p ? `<button class="btn sm" data-act="lv-move" data-id="${x.id}" data-d="-1" aria-label="Move ${esc(UX.levelName(x.level))} up" ${i ? '' : 'disabled'}>↑</button><button class="btn sm" data-act="lv-move" data-id="${x.id}" data-d="1" aria-label="Move ${esc(UX.levelName(x.level))} down" ${i < ps.length - 1 ? '' : 'disabled'}>↓</button>` : '<span class="muted">›</span>'}</div>`; }).join('')}
        ${extra.map(g => `<div class="item lvrow"><span class="grow">${UX.level(g)}<span class="s">${by[p + '|' + g].length} student${by[p + '|' + g].length === 1 ? '' : 's'} · new in EFC</span></span>${may('progress.levels') ? `<button class="btn sm" data-act="lv-add" data-p="${esc(p)}" data-g="${esc(g)}">Add its page</button>` : ''}</div>`).join('')}</div>
        ${may('progress.levels') && ps.length > 1 ? `<button class="btn sm" style="margin-top:8px" data-act="lv-order" data-p="${esc(p)}">${UI.lvOrder === p ? 'Done' : 'Change the order'}</button>` : ''}</section>`; }).join('')}</div>`;
}
const lessonLink = k => k.lesson_id && may('learn.lessons:read') ? `<a class="tk-l" href="#/learn/l/${k.lesson_id}" aria-label="Lesson: ${esc(k.short || k.name)}">Lesson</a>` : k.video ? `<a class="tk-l" href="${esc(k.video)}" target="_blank" rel="noopener" aria-label="Video: ${esc(k.short || k.name)}">Video</a>` : '';
const inGroups = (ks, row) => UX.skillGroups(ks).map(g => `${g.t ? `<h3 class="tk-h">${esc(g.t)}</h3>` : ''}<div class="list">${g.list.map(row).join('')}</div>`).join('');
/** One skill for one child: the whole row is the button. */
const tickRow = (s, k, on, label, extra = '') => `<div class="item tkr">${may('progress.stars') ? `<button class="tk" id="tk-${s.id}-${k.id}" data-act="skill" data-s="${s.id}" data-k="${k.id}" aria-label="${esc(k.name)} for ${esc(s.first)}" aria-pressed="${on}"><span class="star ${on ? 'on' : ''}">${STAR}</span><span>${esc(label)}</span></button>` : `<span class="tk"><span class="star ${on ? 'on' : ''}">${STAR}</span><span>${esc(label)}</span><span class="sr">${on ? ', done' : ', still to do'}</span></span>`}${extra}</div>`;
const tickList = (s, ks, has) => inGroups(ks, k => tickRow(s, k, has.has(s.id + ':' + k.id), k.short, lessonLink(k)));
/** A row that opens to show its ticks. Only one is open at a time. */
function tickFold(id, title, sub, n, of, body) {
  const on = UI.tkOpen === id;
  return `<div class="tkf ${on ? 'on' : ''}"><button class="tkf-b" id="tkf-${id}" data-act="tk-open" data-v="${id}" aria-expanded="${on}"><span class="grow"><b>${title}</b>${sub}</span>${of ? `<span class="tkf-n ${n === of ? 'ok' : ''}">${n} of ${of}</span>` : ''}${icon('chev')}</button>${of ? `<div class="tkf-bar" aria-hidden="true"><i style="width:${Math.round(100 * n / of)}%"></i></div>` : ''}${on ? `<div class="tkf-body">${body()}</div>` : ''}</div>`;
}
const tickChild = (s, p, ks, has, sub) => tickFold(s.id + '-' + (pageFor(p, curLevel(s.id, p)) || {}).id, esc(sname(s)), sub || '', doneOf(s.id, ks, has), ks.length, () => (ks.length ? tickList(s, ks, has) : `<p class="muted small" style="margin:8px 0">No skills on this level yet.${may('progress.levels') ? ' Open the level to add them.' : ''}</p>`) + `<div class="row tkf-end">${moveBit(s, p)}<a class="btn sm" href="#/progress/s/${s.id}">All ${esc(s.first)}'s levels</a></div>`);
/** Tick off: pick the class, tap a child, tap what they can do. */
function tickScreen(id) {
  const day = S.classes.filter(c => c.active && c.day === dow(today())).sort((a, b) => a.start_time.localeCompare(b.start_time)), now = new Date().toTimeString().slice(0, 5), mine = myWeek(today()).on(today()), pick = l => l.find(c => c.end_time.slice(0, 5) >= now) || l[l.length - 1];
  const c = cls(id || UI.tkClass) || pick(mine.length ? mine : day) || S.classes.find(c => c.active); if (!c) return head('Progress', '') + progTabs('tick') + `<div class="card"><p class="empty">No classes yet.</p></div>`;
  UI.tkClass = c.id; const nm = (progOf(c).name || '').toLowerCase(), has = starSet();
  const rows = roster(c.id, nextDate(c.day)).map(r => r.s).sort((a, b) => a.first.localeCompare(b.first)).map(s => { const all = stuLevels(s), fit = all.filter(x => nm && x.p.toLowerCase().includes(nm)), ls = fit.length ? fit : all;
    return ls.map(x => { const pg = pageFor(x.p, x.g); return tickChild(s, x.p, pg ? pageSkills(pg.id) : [], has, `<span class="tkf-s">${fit.length ? '' : `<span class="small muted">${esc(x.p)}</span> `}${UX.level(x.g)}</span>`); }).join('') || `<div class="tkf"><div class="tkf-b"><span class="grow"><b>${esc(sname(s))}</b><span class="tkf-s small muted">No level in EFC yet</span></span></div></div>`; });
  return head('Progress', 'Pick the class, tap a child, then tap each skill they can do.', `<select data-input="tkClass" id="tkClass" aria-label="Class" style="max-width:340px">${classOptions(c.id)}</select>`) + progTabs('tick') +
    `<section class="card tkc"><h2>${esc(classLabel(c))}</h2>${rows.join('') || '<p class="empty">No students in this class yet.</p>'}</section>`;
}
function moveBit(s, p) { const m = may('progress.ready:read|progress.moves_approve') && moveFor(s.id, p), g = curLevel(s.id, p); if (m) return `<a href="#/progress" data-act="prog-tab" data-v="moves">${chip('Moving to ' + UX.levelName(m.to_level) + ': ' + MOVE_ST[m.status][0], MOVE_ST[m.status][1])}</a>`; return may('progress.ready') && nextLevel(p, g) ? `<button class="btn sm" data-act="mv-new" data-s="${s.id}" data-p="${esc(p)}">Ready to move up</button>` : ''; }
function levelPage(id) {
  const x = (S.level_pages || []).find(y => y.id === id); if (!x) return head('Level not found', '', '<a class="btn" href="#/progress">All levels</a>');
  const ks = pageSkills(id), st = (levelCounts()[x.programme + '|' + x.level] || []).sort((a, b) => a.first.localeCompare(b.first)), has = starSet(), nx = nextLevel(x.programme, x.level), own = may('progress.levels'), by = ks.length ? UI.tkBy || '' : '';
  return head(`${esc(x.programme)}: ${esc(UX.levelName(x.level))}`, `${UX.level(x.level)} ${st.length} student${st.length === 1 ? '' : 's'}${nx ? ` · next is ${UX.level(nx.level)}` : ''}`, `<a class="btn" href="#/progress">All levels</a>${own ? `<button class="btn" data-act="lv-edit" data-id="${id}">Edit page</button><button class="btn ${x.published ? '' : 'pri'}" data-act="lv-pub" data-id="${id}">${x.published ? 'Hide from families' : 'Show to families'}</button>` : ''}`) +
    `<div class="grid two tkg"><section class="card tkc"><div class="row between"><h2 style="margin:0">Tick off skills</h2>${ks.length && st.length ? `<div class="seg" role="group" aria-label="Tick off by">${[['', 'By child'], ['skill', 'By skill']].map(([k, l]) => `<button data-act="tk-by" data-v="${k}" aria-pressed="${by === k}" class="${by === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}</div>
      ${!st.length ? '<p class="empty">Nobody is on this level right now.</p>' : by ? inGroups(ks, k => tickFold(k.id, esc(k.short), '', st.filter(s => has.has(s.id + ':' + k.id)).length, st.length, () => `<div class="list">${st.map(s => tickRow(s, k, has.has(s.id + ':' + k.id), sname(s))).join('')}</div>`)) : st.map(s => tickChild(s, x.programme, ks, has)).join('')}</section>
    <section class="card"><h2>What to work on ${x.published ? chip('Families can see this', 'ok') : chip('Staff only')}</h2>${x.notes ? `<p style="white-space:pre-wrap;margin:0 0 8px">${esc(x.notes)}</p>` : ''}${x.video ? `<a class="btn sm" href="${esc(x.video)}" target="_blank" rel="noopener">Watch the practice video</a>` : ''}
      <h3 style="margin:14px 0 4px">Skills${ks.length ? ` (${ks.length})` : ''}</h3>${inGroups(ks, k => `<div class="item"><div class="grow">${esc(k.short)}</div>${lessonLink(k)}${own ? `<button class="btn sm" data-act="lk-edit" data-id="${k.id}" aria-label="Edit ${esc(k.name)}">Edit</button>` : ''}</div>`) || '<p class="muted small">None yet.</p>'}${own ? `<div class="row" style="margin-top:10px"><button class="btn sm ${ks.length ? '' : 'pri'}" data-act="lv-paste" data-p="${id}">Paste a list</button><button class="btn sm" data-act="lk-edit" data-p="${id}">${icon('plus')} Add a skill</button></div>` : ''}</section></div>`;
}
function stuLevelCards(s) {
  const has = starSet(), ls = stuLevels(s);
  if (!ls.length) return '<div class="card"><p class="muted small" style="margin:0">No level in EFC yet.</p></div>';
  return `<div class="grid two">${ls.map(x => { const pg = pageFor(x.p, x.g), ks = pg ? pageSkills(pg.id) : [], nx = nextLevel(x.p, x.g);
    return `<section class="card"><div class="row between"><h2 style="margin:0">${esc(x.p)}</h2>${pageLink(x.p, x.g)}</div>${nx ? `<p class="muted small" style="margin:6px 0">Working towards ${esc(UX.levelName(nx.level))}</p>` : ''}
      ${ks.length ? `<p class="small" style="margin:6px 0 0"><b>${doneOf(s.id, ks, has)} of ${ks.length}</b> skills</p>${tickList(s, ks, has)}` : ''}<div style="margin-top:10px">${moveBit(s, x.p)}</div></section>`; }).join('')}</div>`;
}
function movesScreen() {
  const ms = openMoves().sort((a, b) => a.programme.localeCompare(b.programme) || a.created_at.localeCompare(b.created_at)), boss = may('progress.moves_approve'), need = {};
  ms.filter(m => m.status === 'approved').forEach(m => { const k = m.programme + '|' + m.to_level; need[k] = (need[k] || 0) + 1; });
  const item = m => `<div class="item stack-m"><div class="grow"><div class="t"><a href="#/progress/s/${m.student_id}" style="color:inherit">${esc(sname(S._students[m.student_id]))}</a></div><div class="s">${esc(m.programme)} ${m.from_level ? UX.level(m.from_level) + ' to ' : ''}${UX.level(m.to_level)}${m.by && S._staff[m.by] ? ' · from ' + esc(S._staff[m.by].name) : ''}${m.note ? ' · ' + esc(m.note) : ''}</div></div><div class="acts">${m.status === 'ready' ? (boss ? `<button class="btn sm pri" data-act="mv-set" data-id="${m.id}" data-v="approved">Approve</button><button class="btn sm" data-act="mv-set" data-id="${m.id}" data-v="no">Not yet</button>` : may('progress.levels') || m.by === S.me.id ? `<button class="btn sm" data-act="mv-del" data-id="${m.id}">Take off</button>` : '') : m.status === 'approved' && may('progress.ready') ? `<button class="btn sm pri" data-act="mv-set" data-id="${m.id}" data-v="given">Handed over</button>` : ''}</div></div>`;
  const box = (t, s, k) => { const l = ms.filter(m => m.status === k); return l.length ? `<section class="card" style="margin-bottom:12px"><div class="row between"><h2 style="margin:0">${t} (${l.length})</h2>${k === 'ready' && boss && l.length > 1 ? '<button class="btn sm" data-act="mv-all">Approve all</button>' : ''}</div><p class="muted small" style="margin:4px 0 0">${s}</p>${k === 'approved' ? `<p style="margin:8px 0 0"><b>To get ready:</b> ${Object.entries(need).map(([x, n]) => `${n} × ${esc(x.split('|')[0])} ${UX.level(x.split('|')[1])}`).join(', ')}</p>` : ''}<div class="list">${l.map(item).join('')}</div></section>` : ''; };
  return head('Progress', 'A teacher says a student is ready, an owner approves, then you hand it over and change it in EFC.') + progTabs('moves') +
    (box('Waiting for the owner', 'Nobody is told until you hand it over.', 'ready') + box('Approved', 'Get these ready, then tap Handed over.', 'approved') + box('Change in EFC', 'Put the new level in EFC. They leave this list when EFC shows it (the hub checks once a day).', 'given') ||
    `<div class="card">${emptyCard('progress', 'Nobody is moving up yet', 'Open a level or a student and tap Ready to move up.')}</div>`);
}
const https = (v, what) => { v = String(v || '').trim(); if (v && !/^https:\/\/[^\s"<>]+$/.test(v)) throw new Error(`The ${what} needs to start with https://`); return v || null; };
Object.assign(ACT, {
  'lv-order': d => { UI.lvOrder = UI.lvOrder === d.p ? null : d.p; UI.keepScroll = true; draw(); },
  'lv-move': d => guard(async () => { const x = S.level_pages.find(y => y.id === d.id), l = progPages(x.programme), i = l.indexOf(x), j = i + Number(d.d); if (!l[j]) return; l.splice(i, 1); l.splice(j, 0, x);
    for (const [n, y] of l.entries()) if (y.sort !== (n + 1) * 10) await DB.update('level_pages', y.id, { sort: (n + 1) * 10 }); await refresh(['level_pages']); }),
  'lv-add': d => guard(async () => { const l = progPages(d.p), x = await DB.insert('level_pages', { programme: d.p, level: d.g, sort: ((l[l.length - 1] || {}).sort || 0) + 10 }); await refresh(['level_pages']); goTo('#/progress/l/' + x.id); }),
  'lv-edit': d => { const x = S.level_pages.find(y => y.id === d.id); modal(`${x.programme}: ${UX.levelName(x.level)}`, `<form class="form" data-form="level" data-id="${x.id}">${field('What to work on', `<textarea name="notes" rows="6" maxlength="2000">${esc(x.notes || '')}</textarea>`, 'full')}${field('Practice video link (YouTube or similar)', inp('video', x.video, 'url', 'placeholder="https://"'), 'full')}<div class="full"><button class="btn pri">Save</button></div></form>`); },
  'lv-pub': d => { const x = S.level_pages.find(y => y.id === d.id); if (!x.published && !x.notes && !x.video && !pageSkills(x.id).length) return toast('Add what to work on, a video or a skill first'); guard(async () => { await DB.update('level_pages', x.id, { published: !x.published }); await refresh(['level_pages']); toast(x.published ? 'Hidden from families' : 'Families on this level can now see it in their parent app'); }); },
  'lk-edit': d => { const k = d.id ? S.skills.find(y => y.id === d.id) : {}; modal(d.id ? 'Edit skill' : 'Add a skill', `<form class="form" data-form="levelskill" data-id="${d.id || ''}" data-p="${d.p || k.page_id}">${field('Skill', inp('name', k.name, 'text', 'required maxlength="120"'), 'full')}${field('Video link (if you have one)', inp('video', k.video, 'url', 'placeholder="https://"'), 'full')}<div class="full row between"><button class="btn pri">Save</button>${d.id ? `<button type="button" class="btn sm danger" data-act="skill-del" data-id="${d.id}">Remove</button>` : ''}</div></form>`); },
  'tk-open': d => { UI.tkOpen = UI.tkOpen === d.v ? null : d.v; UI.keepScroll = true; draw(); }, 'tk-by': d => { UI.tkBy = d.v; UI.tkOpen = null; UI.keepScroll = true; draw(); },
  'lv-paste': d => { const x = S.level_pages.find(y => y.id === d.p); modal(`${x.programme}: ${UX.levelName(x.level)}`, `<form class="form" data-form="lvpaste" data-p="${x.id}">${field('Paste the skills, one on each line', `<textarea name="list" rows="12" required placeholder="Pirouette: Retire balance at barre&#10;Pirouette: Plie in 4th&#10;Glisse: Devant at barre"></textarea>`, 'full')}<p class="full muted small" style="margin:0">Words before a colon become a heading. Skills already here are left alone.</p><div class="full"><button class="btn pri">Add them</button></div></form>`); },
  'mv-new': d => { const s = S._students[d.s], g = curLevel(s.id, d.p), l = progPages(d.p), i = l.findIndex(x => x.level === g); modal(`${s.first} is ready to move up`, `<form class="form" data-form="move" data-s="${s.id}" data-p="${esc(d.p)}"><p class="full" style="margin:0">${esc(d.p)}, now on ${UX.level(g)}</p>${field('Moving to', `<select name="to">${l.slice(i + 1).map(x => opt(x.level, UX.levelName(x.level))).join('')}</select>`, 'full')}${field('Anything the owner should know?', inp('note', '', 'text', 'maxlength="300"'), 'full')}<div class="full"><button class="btn pri">Send to the owner</button></div></form>`); },
  'mv-set': d => guard(async () => { await DB.update('level_moves', d.id, { status: d.v }); await refresh(['level_moves']); toast({ approved: 'Approved', no: 'Taken off the list', given: 'Now change it in EFC' }[d.v]); }),
  'mv-all': () => guard(async () => { for (const m of openMoves().filter(m => m.status === 'ready')) await DB.update('level_moves', m.id, { status: 'approved' }); await refresh(['level_moves']); toast('All approved'); }),
  'mv-del': d => guard(async () => { await DB.del('level_moves', d.id); await refresh(['level_moves']); toast('Taken off the list'); }),
});
FORMS.level = async (f, v) => { await DB.update('level_pages', f.dataset.id, { notes: blank(v.notes.trim()), video: https(v.video, 'video link'), updated_at: new Date().toISOString() }); closeModal(); await refresh(['level_pages']); toast('Saved'); };
FORMS.levelskill = async (f, v) => { const row = { name: v.name.trim(), video: https(v.video, 'video link') }, p = S.level_pages.find(x => x.id === f.dataset.p);
  if (f.dataset.id) await DB.update('skills', f.dataset.id, row); else await DB.insert('skills', Object.assign(row, { page_id: p.id, discipline: discOf(p.programme), level: skillLevel(p.programme, p.level), sort: 1000 + S.skills.length })); closeModal(); await refresh(['skills']); toast('Saved'); };
/** One skill a line. Takes off bullets and "1." numbering, and skips blanks, repeats and EFC's own "ready for promotion" line (that's the Ready to move up button here). */
const skillLines = (text, have = []) => { const seen = new Set(have.map(x => x.toLowerCase())); return String(text || '').split(/\r?\n/).map(l => tidy(l.replace(/^\s*(?:[-–•*·▪✓✔☐☑]+|\d{1,2}[.)](?=\s))\s*/, ''))).filter(l => { const k = l.toLowerCase(); if (!/[a-z]{2}/i.test(l) || /requirements for promotion/i.test(l) || seen.has(k)) return false; seen.add(k); return true; }); };
FORMS.lvpaste = async (f, v) => { const p = S.level_pages.find(x => x.id === f.dataset.p), ks = pageSkills(p.id), l = skillLines(v.list, ks.map(k => k.name)), long = l.find(x => x.length > 120), at = ks.reduce((n, k) => Math.max(n, k.sort), 1000);
  if (!l.length) throw new Error('nothing new in that list'); if (long) throw new Error(`this line is too long: ${long.slice(0, 40)}…`);
  await DB.insert('skills', l.map((name, i) => ({ name, page_id: p.id, discipline: discOf(p.programme), level: skillLevel(p.programme, p.level), sort: at + i + 1 }))); closeModal(); await refresh(['skills']); toast(`${l.length} skill${l.length === 1 ? '' : 's'} added`); };
FORMS.move = async (f, v) => { await DB.insert('level_moves', { student_id: f.dataset.s, programme: f.dataset.p, from_level: curLevel(f.dataset.s, f.dataset.p) || null, to_level: v.to, note: blank(v.note) }); closeModal(); await refresh(['level_moves']); toast('Sent to the owner to approve'); };

// ---------- Joining form (29 Dec 2026): the family fills it in and signs on their phone, then sets up payments in EFC ----------
const joinTerms = () => ((S.settings || []).find(x => x.key === 'join_terms') || {}).value || {};
const joinOld = j => j.status === 'open' && Date.now() - Date.parse(j.created_at) > 60 * 864e5;
const joinsOpen = () => (S.joins || []).filter(j => (j.status === 'open' && !joinOld(j)) || (j.status === 'signed' && !j.done_at)).sort((a, b) => (a.status === 'signed' ? 0 : 1) - (b.status === 'signed' ? 0 : 1) || b.created_at.localeCompare(a.created_at));
const joinOpenFor = fid => joinsOpen().find(j => j.family_id === fid);
const joinSigned = s => (S.joins || []).filter(x => x.family_id === s.family_id && x.status === 'signed' && x.kids.some(k => k.student_id === s.id)).sort((a, b) => b.signed_at.localeCompare(a.signed_at))[0], joinPlan = s => { const j = joinSigned(s), k = j && j.kids.find(x => x.student_id === s.id); return k && k.plan_id; }, joinCls = s => { const j = joinSigned(s); return (j && !j.done_at && ((j.facts || {}).cls || {})[s.id]) || []; }; // the classes suggested on their form
const joinBtn = fid => joinOpenFor(fid) ? `<a class="btn sm" href="#/family/${fid}">${joinOpenFor(fid).why ? 'Recommendation' : 'Joining form'}</a>` : `<button class="btn sm" data-act="rm-new" data-f="${fid}">Recommend</button><button class="btn sm" data-act="jf-new" data-f="${fid}">Joining form</button>`;
const joinSt = j => j.status === 'signed' ? (j.done_at ? ['Finished', 'ok'] : ['Signed', 'ok']) : j.status === 'void' ? ['Withdrawn', ''] : joinOld(j) ? ['Expired', ''] : j.step ? [`Started: step ${j.step + 1} of 4`, 'warn'] : j.opened_at ? ['Opened', 'brand'] : ['Not opened yet', ''];
function joinItem(j, named) {
  const f = fam(j.family_id), edit = may(j.why ? 'passes.joining|recommend.plans' : 'passes.joining'), x = joinSt(j), live = j.status === 'open' && !joinOld(j), a = j.facts || {};
  return `<div class="item stack-m jf-it"><div class="grow"><div class="t">${named ? `<a href="#/family/${j.family_id}" style="color:inherit">${esc(fname(f))}</a> ` : ''}${j.why && !named ? 'Recommendation ' : ''}${chip(x[0], x[1])} <span class="muted small" style="font-weight:400">${esc(j.ref)}</span></div><div class="s">${j.kids.map(k => `${esc(k.name)}: ${esc(k.plan)}${(k.classes || []).length ? ` (${esc(k.classes.join('; '))})` : ''}`).join(' · ')} · ${money(j.weekly)} a week${j.signed_at ? ` · signed by ${esc(j.signed_name)} ${fmtTS(j.signed_at)}` : ` · made ${fmtD(j.created_at.slice(0, 10))}`}</div>${j.why ? `<div class="s">${esc(['Why: ' + j.why, a.now && 'Why now: ' + a.now].filter(Boolean).join(' · '))}</div>${a.by_name || a.score ? `<div class="s">${esc([a.score && `Importance ${a.score}/10`, a.soon && (a.soon === 'No fixed timeframe' ? a.soon : 'results in ' + a.soon), a.who && 'decides: ' + a.who, a.ref && 'referred by ' + a.ref, a.start && 'starts ' + fmtD(a.start), a.by_name && 'recommended by ' + a.by_name].filter(Boolean).join(' · '))}</div>` : ''}${a.notes ? `<div class="s">Notes: ${esc(a.notes)}</div>` : ''}` : ''}${a.sp ? `<div class="s">Special rate approved by ${esc(a.sp.by || 'a manager')}: ${esc(a.sp.why)}</div>` : ''}${a.adj ? `<div class="s">First payment: ${esc(j.due_note || a.adj.map(x => `${x.l} ${feeAmt(x.a)}`).join(', '))}</div>` : ''}
    ${j.status === 'signed' && !j.done_at ? `<div class="s">Next: ${j.efc_member && j.pay_url ? 'they have their EFC payment link. Check it went through in EFC' : 'set up their payments in EFC'}, start each membership here, then tap All set up.</div>` : ''}</div>
    <div class="acts">${live ? `${edit && ghlOn() && may('inbox.send') && f.mobile ? `<button class="btn sm" data-act="jf-text" data-id="${j.id}">${icon('text')} Text it</button>` : ''}<button class="btn sm" data-act="jf-copy" data-id="${j.id}">${icon('link')} Copy link</button><a class="btn sm" target="_blank" rel="noopener" href="${esc(pageUrl('join', j.token))}&preview=1">Look at it</a>${j.why ? `<button class="btn sm" data-act="rm-change" data-id="${j.id}">Change</button>` : ''}${edit ? `<button class="btn sm danger" data-act="jf-void" data-id="${j.id}">Withdraw</button>` : ''}` : ''}
    ${j.status === 'signed' ? `<button class="btn sm" data-act="jf-view" data-id="${j.id}">Signed copy</button>${edit && !j.done_at ? j.kids.filter(k => S._students[k.student_id] && !membership(k.student_id)).map(k => `<button class="btn sm pri" data-act="join" data-s="${k.student_id}">Start ${esc(S._students[k.student_id].first)}'s membership</button>`).join('') + `<button class="btn sm" data-act="jf-done" data-id="${j.id}">All set up</button>` : ''}` : ''}</div></div>`;
}
function famJoin(f) {
  if (!may('passes.joining:read|recommend.plans:read')) return f.emergency_name ? `<section class="card"><h2>Emergency contact</h2><p style="margin:0">${esc(f.emergency_name)} · <a href="tel:${esc(f.emergency_phone)}">${esc(f.emergency_phone)}</a></p></section>` : '';
  const js = (S.joins || []).filter(j => j.family_id === f.id && j.status !== 'void' && !joinOld(j)).sort((a, b) => b.created_at.localeCompare(a.created_at)), em = f.emergency_name ? `<p class="small" style="margin:8px 0 0"><span class="muted">Emergency contact:</span> ${esc(f.emergency_name)} · <a href="tel:${esc(f.emergency_phone)}">${esc(f.emergency_phone)}</a></p>` : '';
  if (f.erased_at && !js.length) return '';
  return `<section class="card"><div class="row between"><h2 style="margin:0">Joining</h2>${!js.some(j => j.status === 'open') && !f.erased_at ? `<div class="row"><button class="btn sm" data-act="rm-new" data-f="${f.id}">Recommend a membership</button><button class="btn sm" data-act="jf-new" data-f="${f.id}">New joining form</button></div>` : ''}</div>${js.length ? `<div class="list" style="margin-top:10px">${js.map(j => joinItem(j)).join('')}</div>` : '<p class="muted small" style="margin:6px 0 0">Either way, they fill in their details and sign on their phone.</p>'}${em}</section>`;
}
function joinsScreen(sets) {
  const done = (S.joins || []).filter(j => j.done_at && !j.why).sort((a, b) => b.done_at.localeCompare(a.done_at)).slice(0, 20), l = joinsOpen().filter(j => !j.why);
  return head('Class passes', 'Joining forms: who has one, how far they are, and what to do next.') + passTabs('forms', sets) + (joinTerms().live ? '' : `<div class="card" style="margin-bottom:12px"><b>Joining terms aren't published yet</b><p class="small" style="margin:4px 0 0">${isOwner() ? 'Check them once and publish, then forms can be sent. <button class="btn sm pri" data-act="jf-terms">Open joining terms</button>' : 'An owner needs to publish them in Settings, Joining terms, before a form can be sent.'}</p></div>`) +
    `<div class="card">${l.length ? `<div class="list">${l.map(j => joinItem(j, true)).join('')}</div>` : emptyCard('passes', 'No joining forms waiting', 'Open a family and tap New joining form.')}</div>${done.length ? `<h3 style="margin:16px 0 8px">Finished</h3><div class="card"><div class="list">${done.map(j => joinItem(j, true)).join('')}</div></div>` : ''}`;
}
// Recommendations (30 Dec 2026): a joining form that opens with the membership we recommend and why
const noTerms = () => joinTerms().live ? '' : `<div class="card" style="margin-bottom:12px"><b>Joining terms aren't published yet</b><p class="small" style="margin:4px 0 0">${isOwner() ? 'Check them once and publish, then these can be sent. <button class="btn sm pri" data-act="jf-terms">Open joining terms</button>' : 'An owner needs to publish them in Settings, Joining terms, before one can be sent.'}</p></div>`;
/** Families whose child has been in for a trial or class pass in the last 60 days, hasn't joined, and has nothing to join with yet. */
const recNext = () => { const by = new Map(); S.trials.filter(x => ['booked', 'attended'].includes(x.status) && x.pass_start <= today() && x.pass_start >= addDays(today(), -60) && S._students[x.student_id] && !membership(x.student_id) && !joinOpenFor(x.family_id) && !fam(x.family_id).erased_at)
  .sort((a, b) => b.pass_start.localeCompare(a.pass_start)).forEach(x => by.set(x.family_id, [...(by.get(x.family_id) || []), x])); return [...by].map(([id, xs]) => ({ f: fam(id), xs })); };
SCREENS.recommend = a => {
  if (a === 'new') return rpScreen();
  const all = (S.joins || []).filter(j => j.why && j.status !== 'void'), sets = { open: all.filter(j => j.status === 'open' && !joinOld(j)), joined: all.filter(j => j.status === 'signed'), next: may('recommend.plans') ? recNext() : [] };
  sets.open.sort((a, b) => b.created_at.localeCompare(a.created_at)); sets.joined.sort((a, b) => !!a.done_at - !!b.done_at || b.signed_at.localeCompare(a.signed_at));
  const tab = UI.rmTab || (sets.open.length || !sets.next.length ? 'open' : 'next'), l = sets[tab];
  const empty = { open: ['Nothing waiting on a family', 'Recommend a membership and it stays here until they join.'], joined: ['Nobody has joined from one yet', 'They land here once they sign.'], next: ['Nobody to follow up', 'Children who come to a trial and haven\'t joined show here for 60 days.'] }[tab];
  return head('Recommendations', 'Recommend a membership and send the joining link. It stays here until they join.', `<button class="btn pri" data-act="pick-family" data-then="rm-new">New recommendation</button>`) + noTerms() +
    `<div class="tabs">${[['open', 'Waiting on the family'], ['joined', 'Joined'], ...(may('recommend.plans') ? [['next', 'After a trial']] : [])].map(([k, t]) => `<button data-act="rm-tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${t} (${sets[k].length})</button>`).join('')}</div>
    <div class="card">${!l.length ? emptyCard('recommend', ...empty) : `<div class="list">${tab === 'next' ? l.map(({ f, xs }) => `<div class="item stack-m"><div class="grow"><div class="t"><a href="#/family/${f.id}" style="color:inherit">${esc(fname(f))}</a></div><div class="s">${xs.map(x => `${esc(S._students[x.student_id].first)}: ${oneClass(x) ? 'free trial' : 'class pass'} ${fmtD(x.pass_start)}${cls(x.first_class_id) ? ', ' + esc(cls(x.first_class_id).name) : ''}`).join(' · ')}</div></div><div class="acts"><button class="btn sm pri" data-act="rm-new" data-f="${f.id}">Recommend</button></div></div>`).join('') : l.map(j => joinItem(j, true)).join('')}</div>`}</div>`;
};
// Adjust fees, the way AMA OS does it (30 Dec 2026, Tate), for managers and owners, on recommendations and joining forms:
// one-offs on the first payment (a minus is a discount), and special rates, which need a reason only the office sees.
const FEE_ROWS = [0, 1, 2], feeTxt = x => String(x == null ? '' : x).trim(), feeBoss = () => ['owner', 'admin'].includes((S.me || {}).role), feeNum = x => { const d = feeTxt(x).replace(/^(-?)\$/, '$1').replace(/^\u2212/, '-'); return d === '' ? null : /^-?\d+(\.\d{1,2})?$/.test(d) ? +d : NaN; };
/** "60" or "$60" is that price a week, "20%" is 20% off, blank is the normal price. null when it can't be read. */
const feeRate = (price, x) => { const r = feeTxt(x).replace(/^\$/, ''); if (!r) return Number(price); const m = r.match(/^(\d+(?:\.\d{1,2})?)(%?)$/); return !m || !+m[1] || (m[2] && +m[1] >= 100) ? null : m[2] ? Math.round(price * (100 - m[1])) / 100 : +m[1]; };
/** v: sp (special rates ticked), spwhy, join, adjl0..2 and adja0..2. rates: what was typed for each child. */
function feeSum(v, rates) {
  const boss = feeBoss(), sp = boss && !!v.sp, join = sp ? feeNum(v.join) : null, normal = Number(S.studio.joining_fee) || 0, base = join == null || !(join >= 0) ? normal : join, bad = [];
  const adj = boss ? FEE_ROWS.map(i => ({ l: feeTxt(v['adjl' + i]).slice(0, 45), a: feeNum(v['adja' + i]) })).filter(x => x.l || x.a != null) : [], set = rates.filter(x => feeTxt(x)).length;
  if (join != null && !(join >= 0)) bad.push('a joining fee that is a number'); if (adj.some(x => x.a == null || Number.isNaN(x.a))) bad.push('an amount for each adjustment'); if (adj.some(x => !x.l)) bad.push('what each adjustment is');
  if (sp && !set && join == null) bad.push('a special price, or untick special rates'); if (sp && (set || join != null) && !feeTxt(v.spwhy)) bad.push('the reason for the special rate');
  const ok = adj.filter(x => x.a), due = Math.round((base + ok.reduce((t, x) => t + (x.a || 0), 0)) * 100) / 100; if (due < 0) bad.push(`discounts no bigger than the ${money(base)} joining fee`);
  const lines = [...(base ? [['Joining fee', base]] : []), ...ok.map(x => [x.l, x.a])], note = !lines.length || due <= 0 ? null : lines.length === 1 ? lines[0][0] : lines.map(([l, a]) => `${l} ${feeAmt(a)}`).join(', ');
  return { sp, due: Math.max(0, due), lines, note, bad, n: ok.length + (sp ? 1 : 0), facts: { ...(ok.length ? { adj: ok } : {}), ...(sp && join != null ? { due: join } : {}), ...(sp ? { sp: { why: feeTxt(v.spwhy).slice(0, 300) } } : {}) } };
}
const feeAmt = a => (a < 0 ? '\u2212' : '') + money(Math.abs(a));
/** What a sent form had, back in the boxes. */
const feeBack = a => ({ sp: !!a.sp, spwhy: (a.sp || {}).why || '', join: a.due == null ? '' : String(a.due), ...Object.fromEntries((a.adj || []).flatMap((x, i) => [['adjl' + i, x.l], ['adja' + i, String(x.a)]])) });
/** box(id, label, placeholder, max) draws one input; tick is the special rates checkbox; rows are the children: [name, normal price, box]. */
const feePanel = (open, n, sp, box, tick, rows) => !feeBoss() ? '' : `<details class="rp-fees full" ${open ? 'open' : ''}><summary>Adjust fees (managers only) <span class="chip warn" data-feen ${n ? '' : 'hidden'}>${n} set</span></summary>
  <h4>Adjustments to the first payment</h4><p class="muted small">One-offs, such as "Costume (sharing with a sister)" and -20. A minus is a discount. The family sees these.</p>${FEE_ROWS.map(i => `<div class="fee-r">${box('adjl' + i, 'What it is', '', 45)}${box('adja' + i, 'Amount ($)', '-20', 9)}</div>`).join('')}
  <h4>Special rates</h4>${tick}<div data-feesp ${sp ? '' : 'hidden'}><p class="muted small">Fill in only the children who get a special rate. Blank is the normal price.</p>${rows.map(([name, price, b]) => `<div class="fee-r"><p><b>${esc(name)}</b><small>${price == null ? '' : `normally ${money(price)} a week`}</small></p>${b}</div>`).join('')}
  <div class="hf-2">${box('join', 'Joining fee ($)', `${Number(S.studio.joining_fee) || 0} (blank is normal)`, 8)}${box('spwhy', 'Reason (office only, not shown to the family)', '', 300)}</div><p class="muted small">Approved by ${esc((S.me || {}).name || '')}.</p></div></details>`;
function joinModal(d) {
  if (!joinTerms().live) return modal('Joining terms first', `<p>${isOwner() ? 'Families sign your joining terms on this form. Check them once and publish, then you can send it.' : 'An owner needs to publish the joining terms first, in Settings, Joining terms.'}</p>${isOwner() ? '<button class="btn pri" data-act="jf-terms">Open joining terms</button>' : ''}`);
    const f = fam(d.f), ks = kids(f.id).filter(s => s.status !== 'past'), ps = S.plans.filter(p => p.active), planFor = s => { const k = rpKid(s), { main, one } = rpPlans(k); return !rpGroups(k) || !main.length ? ps : [...one, ...main]; }; if (!ks.length) return toast('Add their child first'); if (!ps.length) return toast('Add a membership plan first, in Settings');
    modal('Joining form: ' + fname(f), `<form class="form" data-form="joinform" data-f="${f.id}" data-sum><div class="full"><b class="small">Who is joining?</b>${ks.map(s => `<div class="row jfk"><label class="check grow"><input type="checkbox" name="who" value="${s.id}" ${membership(s.id) ? '' : 'checked'}> ${esc(sname(s))}</label><select name="plan_${s.id}" aria-label="Membership for ${esc(s.first)}">${planFor(s).map(p => opt(p.id, `${p.name} · ${money(p.weekly_price)}/wk`)).join('')}</select>${rpNoClass(rpKid(s)) ? `<p class="hf-warn full">${rpNone(rpKid(s)).replace(', so nothing is suggested', '')}</p>` : ''}</div>`).join('')}</div>
      ${feePanel(false, 0, false, (id, l, ph, max) => `<label class="f">${l}<input name="${id}" placeholder="${ph}" maxlength="${max}" autocomplete="off"></label>`, '<label class="check"><input type="checkbox" name="sp"> Give special rates</label>', ks.map(s => [s.first, null, `<label class="f">Price each week<input name="rate_${s.id}" placeholder="60 or 20%" maxlength="8" autocomplete="off"></label>`]))}<div class="full rp-offer" data-jsum aria-live="polite"></div>
      ${payAuto() ? `<details class="jfc full"><summary>Use a different payment link</summary>${field('EFC payment link', inp('pay_url', '', 'url', 'placeholder="https://"'), 'full')}<p class="muted small">Leave this blank and the hub gets their link from EFC when they sign.</p></details>` : field('EFC payment link (they see it after signing)', inp('pay_url', '', 'url', 'placeholder="https://"'), 'full')}
      <p class="muted small full" style="margin:0">Nothing is sent yet. You get a link to text or copy.</p><div class="full"><button class="btn pri">Make the form</button></div></form>`); joinSum($('[data-sum]'));
}
/** The figures for the joining form as it stands. */
const joinFees = f => { const v = Object.fromEntries(new FormData(f)), ids = [...f.querySelectorAll('[name=who]:checked')].map(x => x.value), sp = feeBoss() && !!v.sp, kids = ids.map(id => { const p = S._plans[v['plan_' + id]] || {}, raw = sp ? v['rate_' + id] : ''; return { id, p, raw, rate: feeRate(p.weekly_price || 0, raw) }; }), x = feeSum(v, kids.map(k => k.raw));
  if (kids.some(k => k.rate == null)) x.bad.push('a special price that reads like 60 or 20%'); return { ...x, kids, weekly: Math.round(kids.reduce((t, k) => t + (k.rate || 0), 0) * 100) / 100 }; };
const joinSum = f => { const x = joinFees(f), ln = (a, b) => `<div class="rp-ln"><span>${a}</span><span>${b}</span></div>`, n = f.querySelector('[data-feen]'), s = f.querySelector('[data-feesp]'); if (n) { n.hidden = !x.n; n.textContent = x.n + ' set'; } if (s) s.hidden = !x.sp;
  f.querySelector('[data-jsum]').innerHTML = x.kids.map(k => ln(`${esc((S._students[k.id] || {}).first || '')}: ${esc(k.p.name || '')}${k.rate !== Number(k.p.weekly_price) ? `<small>Special price, usually ${money(k.p.weekly_price)}</small>` : ''}`, money(k.rate || 0))).join('') + `<div class="rp-ln tt"><span>Each week</span><span>${money(x.weekly)}</span></div>` + x.lines.map(([l, a]) => ln(esc(l), feeAmt(a))).join('') + `<div class="rp-ln tt"><span>To pay when they join</span><span>${money(x.due)}</span></div>` + (x.bad.length ? `<p class="hf-warn">Still needed: ${esc(x.bad.join(', '))}.</p>` : ''); };
Object.assign(ACT, {
  'jf-terms': () => { UI.setTab = 'jterms'; if (location.hash === '#/settings') draw(); else goTo('#/settings'); closeModal(); },
  'jf-new': d => joinModal(d), 'rm-tab': d => { UI.rmTab = d.v; draw(); },
  'jf-copy': d => copyText(joinUrl(S.joins.find(x => x.id === d.id).token)),
  'jf-text': d => { const j = S.joins.find(x => x.id === d.id), f = fam(j.family_id); ACT['text-family']({ id: f.id, text: joinText(j, f) }); },
  'jf-void': d => { if (confirm('Withdraw this form? The link stops working and anything they typed is not used.')) guard(async () => { await DB.update('joins', d.id, { status: 'void' }); await refresh(['joins']); }, 'Withdrawn'); },
  'jf-done': d => guard(async () => { await DB.update('joins', d.id, { done_at: new Date().toISOString(), pay_url: null }); await refresh(['joins']); }, 'Done. Welcome to them!'),
  'jf-view': d => {
    const j = S.joins.find(x => x.id === d.id), w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to see the signed copy');
    guard(async () => { const x = (await DB.all('join_forms', { eq: { join_id: j.id } }))[0] || {}, a = x.data || {}, rows = [['Parent or guardian', [a.parent_first, a.parent_last].filter(Boolean).join(' ')], ['Mobile', a.mobile], ['Email', a.email], ['Emergency contact', [a.emergency_name, a.emergency_phone].filter(Boolean).join(', ')], ...(a.kids || j.kids).flatMap(k => [[k.name, k.plan + (k.dob ? ', born ' + new Date(k.dob + 'T12:00').toLocaleDateString('en-AU') : '') + (k.photos == null ? '' : ', photos: ' + (k.photos ? 'yes' : 'no'))]]), ['Each week', money(j.weekly)], ['To pay when joining', money(j.due) + (j.due_note ? ` (${j.due_note})` : '')]].filter(r => r[1]);
      w.document.write(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Joining form ${esc(j.ref)}</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:720px;margin:30px auto;padding:0 16px;color:#1f1830;background:#fff}h1{font-size:22px}h2{font-size:16px;margin:16px 0 2px}table{border-collapse:collapse;width:100%}th{text-align:left;color:#666;font-weight:600;padding:6px 12px 6px 0;width:38%;vertical-align:top}td{padding:6px 0}p{white-space:pre-wrap;margin:0 0 8px}img{max-width:320px}@media print{button{display:none}}</style><img src="${location.origin}/img/logo.png" alt="" style="height:54px"><h1>Joining form ${esc(j.ref)}</h1><table>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>${j.terms.map(t => `<h2>${esc(t.title)}</h2><p>${esc(t.body)}</p>`).join('')}<h2>Signed</h2><p>${esc(j.signed_name)}, ${esc(new Date(j.signed_at).toLocaleString('en-AU', { dateStyle: 'long', timeStyle: 'short' }))}. Terms version ${esc(j.terms_v)}.</p>${x.signature ? `<img src="${esc(x.signature)}" alt="Signature">` : ''}<p><button onclick="print()">Print or save as PDF</button></p></html>`); w.document.close(); });
  },
  'jt-add': () => { const f = $('[data-form=jterms]'); $('#jtList').insertAdjacentHTML('beforeend', jtBox({ title: '', body: '' })); f.querySelector('.jt:last-child input').focus(); },
  'jt-del': (d, el) => { const b = (el || document.activeElement).closest('.jt'); if (b && confirm('Remove this section?')) b.remove(); },
  'jt-save': () => guard(() => jtSave(false), 'Draft saved. Families still sign the published version.'),
});
document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('[data-sum]'); if (f) joinSum(f); });
FORMS.joinform = async (f, v) => {
  const who = [].concat(v.who || []); if (!who.length) throw new Error('Tick who is joining.'); const x = joinFees(f); if (x.bad.length) throw new Error('Still needed: ' + x.bad.join(', ') + '.');
  const rate = Object.fromEntries(x.kids.filter(k => feeTxt(k.raw)).map(k => [k.id, feeTxt(k.raw)])), facts = { ...x.facts, ...(Object.keys(rate).length ? { rate } : {}) };
  const j = await DB.insert('joins', { family_id: f.dataset.f, kids: who.map(id => { const p = S._plans[v['plan_' + id]]; return { student_id: id, name: sname(S._students[id]), plan: p.name, plan_id: p.id }; }), weekly: x.weekly, due: x.due, due_note: x.note, ...(Object.keys(facts).length ? { facts } : {}), pay_url: https(v.pay_url, 'payment link'), terms: [], terms_v: '' });
  closeModal(); await refresh(['joins']); modal('The form is ready', `<p style="margin-top:0">Look at it first if you like. Then send the family the link.</p><div class="list">${joinItem(S.joins.find(x => x.id === j.id))}</div>`, { nofocus: true });
};
// ---------- New recommendation (30 Dec 2026): the AMA OS screen. Fact finding, each child's membership, the offer with the real numbers, then send ----------
// For a family in the hub (filled in from the trial's fact find) or a blank one. Agree and send texts and emails their joining link.
const RP = {}, RP_SOON = ['4 weeks', '8 weeks', '3 months', '6 months', '12 months', 'No fixed timeframe'];
const rpKid = s => ({ sid: s ? s.id : '', name: s ? sname(s) : '', dob: (s && s.dob) || '', plan: '', mine: false, all: false, one: '', rate: '', cls: [], prog: [] });
const rpReset = () => { Object.keys(RP).forEach(k => delete RP[k]); Object.assign(RP, { fid: '', v: { by: S.me ? S.me.id : '' }, kids: [rpKid()], open: true, fix: '', err: '', busy: false, done: null }); };
rpReset();
const rpT = x => String(x == null ? '' : x).trim(), rpFee = () => feeSum(RP.v, RP.kids.map(k => k.rate));
/** The answers from the last trial fact find, which is kept as a family note ("Main reason: Confidence", one to a line). */
function rpFacts(fid) {
  if (!may('families.notes:read')) return {};
  const n = S.notes.filter(x => x.family_id === fid && /^Trial fact find\n/.test(x.body || '')).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0], o = {}; if (!n) return o;
  const marks = [...BK_FACTS, ...BK_REC].map(([id, l]) => { const q = l.replace(/ \(.*\)$/, ''); return [id, q + (q.endsWith('?') ? ' ' : ': ')]; }); let at = '';
  n.body.split('\n').slice(1).forEach(l => { const m = marks.find(([, p]) => l.startsWith(p)); if (m) { at = m[0]; o[at] = l.slice(m[1].length).trim(); } else if (/^(Instructor should know about |They wrote on the website: )/.test(l)) at = ''; else if (at) o[at] += '\n' + l; });
  return o;
}
function rpOpen(fid, j) {
  rpReset(); const f = fid && S._families[fid];
  if (f) {
    const x = rpFacts(f.id), ks = kids(f.id).filter(s => s.status !== 'past'), join = ks.filter(s => !membership(s.id)), on = ks.filter(s => membership(s.id));
    RP.fid = f.id; Object.assign(RP.v, { first: f.parent_first, last: f.parent_last, mobile: f.mobile || '', email: f.email || '', why: [x.why, x.words].filter(Boolean).join(': ').slice(0, 600), now: x.now || '', score: x.score || '', soon: RP_SOON.includes(x.soon) ? x.soon : '', who: x.who || '', ref: x.ref || '', notes: x.rec || '', exist: on.length ? 'Yes' : 'No', existName: on.map(sname).join(', ') });
    RP.kids = (join.length ? join : ks).slice(0, 4).map(rpKid); if (!RP.kids.length) RP.kids = [rpKid()];
    [x.plan, x.plan2].forEach((n, i) => { const p = n && S.plans.find(y => y.active && y.name === n); if (p && RP.kids[i]) Object.assign(RP.kids[i], { plan: p.id, mine: true }); });
    if (j) { // changing one that was sent: everything from it is filled in, and sending replaces it
      const a = j.facts || {}; RP.fix = j.id; Object.assign(RP.v, { why: j.why, now: a.now || '', score: a.score || '', soon: a.soon || '', who: a.who || '', by: S._staff[a.by] ? a.by : RP.v.by, ref: a.ref || '', notes: a.notes || '', exist: a.exist || RP.v.exist, existName: a.existName || RP.v.existName, later: !!a.start, start: a.start || '', pay: j.pay_url || '' });
      if (feeBoss()) Object.assign(RP.v, feeBack(a));
      RP.kids = j.kids.filter(k => S._students[k.student_id]).map(k => Object.assign(rpKid(S._students[k.student_id]), { plan: k.plan_id, mine: true, all: true, one: (a.one || {})[k.student_id] || '', rate: (a.rate || {})[k.student_id] || '', cls: ((a.cls || {})[k.student_id] || []).filter(id => (cls(id) || {}).active) })); if (!RP.kids.length) RP.kids = [rpKid()];
    }
    RP.open = !!j || !(RP.v.why && RP.v.now && RP.v.score && RP.v.soon && RP.v.mobile && RP.v.email);
  }
  if (location.hash === '#/recommend/new') { draw(); window.scrollTo(0, 0); } else goTo('#/recommend/new');
}
const rpClass = c => `${c.name}, ${DAYS[c.day]} ${fmtT(c.start_time)}`;
const rpAge = k => k.dob && !dobBad(k.dob) ? Math.floor((Date.now() - Date.parse(k.dob)) / 31557600000) : null;
/** The age groups a child can join (when they start, if that's later): from their school year, or their birthday. null = we don't know yet, [] = none. */
const rpGroups = k => { const s = S._students[k.sid], on = RP.v && RP.v.later && RP.v.start > today() ? RP.v.start : today(), y = s && s.school_year ? [s.school_year] : k.dob && !dobBad(k.dob) ? yearsFor(k.dob, on) : null; return y && uniq(y.flatMap(groupsFor)); };
const rpFor = k => { const g = rpGroups(k); return g && S.classes.filter(c => c.active && g.includes(c.age_group)); }, rpNoClass = k => { const l = rpFor(k); return !!l && !l.length; };
const rpFull = c => regularCount(c.id) >= c.capacity, rpTidy = () => RP.kids.forEach(k => { const l = rpFor(k); if (l) { k.cls = k.cls.filter(id => l.some(c => c.id === id)); k.prog = k.prog.filter(g => l.some(c => c.name === g)); } });
const rpNum = p => p.classes_per_week || Number((p.name.match(/(\d+) or more/) || [])[1]) || 99;
const rpIsTiny = p => /^tiny/i.test(p.name);
/** 'Silver: 3 classes a week' shows as Silver, with 3 classes a week under it. */
const rpName = p => { const [a, ...b] = p.name.split(': '); return b.length ? [a, b.join(': ')] : [p.name, /\d/.test(p.name) ? '' : p.classes_per_week ? `${p.classes_per_week} class${p.classes_per_week > 1 ? 'es' : ''} a week` : 'Any class, any day']; };
/** The memberships to choose from: Tiny Stars ones for a preschooler, the rest for everyone else. One class a week is offered last and needs a reason. */
function rpPlans(k) {
  const s = S._students[k.sid], age = rpAge(k), tiny = s && s.school_year ? s.school_year === 'Pre' : age != null ? age < 5 : false, act = S.plans.filter(p => p.active), mine = act.filter(p => rpIsTiny(p) === tiny);
  const list = (k.all || !mine.length ? act : mine).slice().sort((a, b) => rpIsTiny(a) - rpIsTiny(b) || rpNum(a) - rpNum(b)), one = list.filter(p => rpNum(p) === 1 && !rpIsTiny(p) && list.some(x => rpNum(x) > 1 && !rpIsTiny(x)));
  if (rpNoClass(k) && !k.all) return { tiny, main: [], one: [], more: act.length > 0 }; // nothing here for their age, so nothing is suggested
  return { tiny, main: list.filter(p => !one.includes(p)), one, more: !k.all && mine.length > 0 && mine.length < act.length };
}
/** What to suggest, worked out the way AMA OS does it: how important it is, how soon they want results, and what they came for. */
function rpSuggest(k) {
  const { main, tiny } = rpPlans(k), v = RP.v, score = parseInt(v.score, 10), m = [v.why, v.now].join(' ').match(/\b(confiden|bull|focus|disciplin|fitness|weight|anxi|behavio|adhd|autis|social|respect|resilien|energy|health|stress|strong|strength|flexib)\w*/i), why = []; let pts = 0;
  const pool = main.filter(p => rpIsTiny(p) === tiny), near = n => pool.slice().sort((a, b) => Math.abs(rpNum(a) - n) - Math.abs(rpNum(b) - n))[0] || main[0]; if (!main.length || rpNoClass(k)) return {};
  if (score) { if (score >= 7) { pts += 2; why.push(`importance ${score}/10`); } else if (score <= 4) { pts--; why.push(`importance only ${score}/10`); } if (score >= 9) pts++; }
  if (/^(4|8) weeks$/.test(v.soon)) { pts++; why.push('wants results in ' + v.soon); } if (m) { pts++; why.push('goal: ' + m[0].toLowerCase()); }
  if (rpAge(k) >= 13 && score >= 9 && /^(4|8) weeks$/.test(v.soon)) return { id: pool.slice().sort((a, b) => rpNum(b) - rpNum(a))[0].id, why };
  if (!score && !m && !v.soon) { const p = near(tiny ? 1 : 3); return { id: p.id, why: ['no fact finding yet, so ' + rpName(p)[0]] }; }
  return { id: near(tiny ? (pts >= 2 ? 2 : 1) : pts >= 2 ? 3 : 2).id, why };
}
const rpPlan = k => { const { main, one } = rpPlans(k), p = k.mine && [...main, ...one].find(x => x.id === k.plan); return p || S._plans[rpSuggest(k).id] || null; };
/** A child's weekly price: the plan's, unless a manager has put in a special one ("60" or "20%"). null = not a price. */
const rpRate = k => { const p = rpPlan(k); return p ? feeRate(p.weekly_price, feeBoss() && RP.v.sp ? k.rate : '') : 0; };
const rpDue = () => rpFee().due;
const rpDueNote = () => rpFee().note || '', rpWeek = () => Math.round(RP.kids.reduce((t, k) => t + (rpRate(k) || 0), 0) * 100) / 100, rpFirst = k => bkNames(k).first || (RP.kids.length > 1 ? 'Student ' + (RP.kids.indexOf(k) + 1) : 'Student');
function rpMissing() {
  const v = RP.v, m = [], add = (bad, w) => { if (bad) m.push(w); };
  add(!rpT(v.first), 'first name'); add(!rpT(v.last), 'last name'); add(m9(v.mobile).length < 9, 'mobile'); add(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(rpT(v.email)), rpT(v.email) ? 'a working email' : 'email');
  add(!rpT(v.why), 'why'); add(!rpT(v.now), 'why now'); add(!v.score, 'importance'); add(!v.soon, 'timeframe'); add(!v.by, 'staff member');
  RP.kids.forEach((k, i) => { const p = rpPlan(k), who = RP.kids.length > 1 ? ' ' + (i + 1) : ''; add(!rpT(k.name), `student${who}'s name`); add(dobBad(k.dob), `a date of birth that isn't ${k.dob > today() ? 'in the future' : 'over 100 years ago'}`); add(!p, 'a membership' + (who && ' for student' + who)); add(p && rpPlans(k).one.includes(p) && rpT(k.one).length < 4, 'a reason for one class a week'); add(rpRate(k) == null, 'a special price that reads like 60 or 20%'); rpNoTime(k).forEach(g => add(true, `a class time for ${g}${who && ' for student' + who}`)); add(p && rpOver(k), `fewer classes${who && ' for student' + who}`); });
  rpFee().bad.forEach(w => add(true, w)); add(v.later && !(v.start >= today()), 'the start date'); add(rpT(v.pay) && !/^https:\/\/[^\s"<>]+$/.test(rpT(v.pay)), 'a payment link starting with https://'); return uniq(m);
}
// the parts that change as you type are drawn again on their own, so the box you're typing in stays put
function rpSum() {
  const v = RP.v, chip2 = (label, x, miss) => rpT(x) ? `<span>${esc(label + (rpT(x).length > 60 ? rpT(x).slice(0, 57) + '…' : rpT(x)))}</span>` : `<span class="miss">${miss}</span>`;
  return `<h3>From the trial and fact finding${rpT(v.first) ? ': ' + esc([v.first, v.last].map(rpT).filter(Boolean).join(' ')) : ''}</h3><div class="rp-chips">${RP.kids.map(k => `<span>${esc(rpFirst(k))}${rpAge(k) != null ? ', ' + rpAge(k) : ''}</span>`).join('')}${chip2('Why: ', v.why, 'Why: not filled in')}${chip2('Why now: ', v.now, 'Why now: not filled in')}${chip2('Importance ', v.score && v.score + '/10', 'Importance: not set')}${v.soon === 'No fixed timeframe' ? '<span>No fixed timeframe</span>' : chip2('Results in ', v.soon, 'Timeframe: not set')}${rpT(v.ref) ? chip2('Referred by ', v.ref) : ''}</div>
    <p class="muted small">${RP.open ? 'Family and fact finding are open below.' : 'The family\'s details and fact finding are filled in.'} <button type="button" class="linkb" data-act="rp-fold">${RP.open ? 'Fold them away' : 'Change'}</button></p>`;
}
const rpNone = k => { const a = rpAge(k); return `We don't have a class for ${a == null ? 'their age' : a < 1 ? 'a baby' : `${a === 8 || a === 11 || a === 18 ? 'an' : 'a'} ${a} year old`}, so nothing is suggested.`; };
/** What they will do: the program first (Dance, Acro), then its class times. Only classes for their age with a spot, and no more than the membership allows. Once the family has paid, these are what the child is enrolled on in EFC. */
const rpLimit = k => (rpPlan(k) || {}).classes_per_week || 0, rpOpens = k => rpFor(k) || S.classes.filter(c => k.cls.includes(c.id)), rpCan = k => rpOpens(k).filter(c => k.cls.includes(c.id) || !rpFull(c)).sort((a, b) => a.day - b.day || a.start_time.localeCompare(b.start_time));
const rpProgs = k => uniq([...k.cls.map(id => cls(id).name), ...k.prog]), rpNoTime = k => k.prog.filter(g => !k.cls.some(id => cls(id).name === g)), rpOver = k => rpLimit(k) > 0 && k.cls.length > rpLimit(k);
/** Why one more class can't be added, or ''. */
const rpStop = k => { const l = rpLimit(k), p = rpPlan(k); return l && k.cls.length >= l ? `${rpName(p)[0]} is ${l} class${l > 1 ? 'es' : ''} a week. Take one off first, or choose a bigger membership.` : k.cls.length >= 8 ? 'Up to 8 classes for each child' : ''; };
function rpClsBox(k, i) {
  if (rpNoClass(k)) return ''; const l = rpFor(k), cs = rpCan(k), on = rpProgs(k), lim = rpLimit(k), n = k.cls.length, full = (l || []).length - (l ? cs.length : 0), names = uniq(cs.map(c => c.name)).sort(), who = esc(rpFirst(k));
  const head = `<div class="rp-ch"><div class="hf-l">Which classes will they do?</div>${cs.length ? `<span class="${rpOver(k) ? 'over' : ''}" role="status">${lim ? `${n} of ${lim}` : n} picked</span>` : ''}</div>`;
  if (!cs.length) return head + `<p class="muted small">${full ? 'Every class for their age is full.' : 'Add their date of birth to see the programs they can do.'}</p>`;
  return `${head}<div class="chips" role="group" aria-label="Programs for ${who}">${names.map(g => `<button type="button" class="tg" id="rp-g${i}-${names.indexOf(g)}" data-act="rp-prog" data-i="${i}" data-g="${esc(g)}" aria-pressed="${on.includes(g)}">${esc(g)}</button>`).join('')}</div>
    ${names.filter(g => on.includes(g)).map(g => `<div class="rp-pt" role="group" aria-label="${esc(g)} times for ${who}"><b>${esc(g)}</b><div class="chips">${cs.filter(c => c.name === g).map(c => `<button type="button" class="tg" id="rp-t${i}-${c.id}" data-act="rp-time" data-i="${i}" data-c="${c.id}" aria-pressed="${k.cls.includes(c.id)}">${DAYS[c.day].slice(0, 3)} ${fmtT(c.start_time)}${rpFull(c) ? ' (full)' : ''}</button>`).join('')}</div></div>`).join('')}
    ${rpOver(k) ? `<p class="hf-warn">${esc(rpName(rpPlan(k))[0])} is ${lim} class${lim > 1 ? 'es' : ''} a week, so take ${n - lim} off or choose a bigger membership.</p>` : ''}<p class="muted small">${on.length ? `Pick a time for each program.${!rpNoLink() && !rpT(RP.v.pay) ? ' Once the family has paid, they are enrolled on these in EFC.' : ''}` : 'Pick a program to see its class times. You can leave this if they haven\'t decided.'}${full ? ` ${full} more ${full === 1 ? 'class is' : 'classes are'} full.` : ''}</p>`;
}
/** "Who?": the people who already come, as you type. Commas for more than one. */
const rpWhoQ = () => rpT(String(RP.v.existName || '').split(',').pop());
function rpWho() {
  const q = rpWhoQ().toLowerCase(); if (RP.v.exist !== 'Yes' || q.length < 2) return ''; const ss = S.students.filter(s => s.status !== 'past' && S._families[s.family_id] && !S._families[s.family_id].erased_at);
  if (ss.some(s => sname(s).toLowerCase() === q)) return ''; const hit = ss.filter(s => `${sname(s)} ${fname(S._families[s.family_id])}`.toLowerCase().includes(q)).sort((a, b) => !!membership(b.id) - !!membership(a.id) || sname(a).localeCompare(sname(b)));
  return hit.length ? `${hit.slice(0, 8).map(s => `<button type="button" class="rp-hit" id="rp-who-${s.id}" data-act="rp-who" data-s="${s.id}"><b>${esc(sname(s))}</b><small>${esc(fname(S._families[s.family_id]))}'s family${membership(s.id) ? ', member' : ''}</small></button>`).join('')}${hit.length > 8 ? '<p class="muted small">Keep typing to narrow it down.</p>' : ''}` : '<p class="muted small">No one found with that name. Check the spelling, or leave it and it is kept as a note.</p>';
}
function rpCards(k, i) {
  const { main, one, more } = rpPlans(k), on = rpPlan(k), s = rpSuggest(k), card = p => { const [a, b] = rpName(p); return `<button type="button" class="rp-card" id="rp-p${i}-${p.id}" data-act="rp-plan" data-i="${i}" data-p="${p.id}" aria-pressed="${on === p}">${p.id === s.id ? '<em>Suggested</em>' : ''}<b>${esc(a)}</b><small>${esc(b)}</small><strong>${money(p.weekly_price)}<span> a week</span></strong></button>`; };
  if (rpNoClass(k) && !k.all && more) return `<p class="hf-warn">${rpNone(k)} <button type="button" class="linkb" data-act="rp-all" data-i="${i}">Choose a membership anyway</button></p>`;
  if (!main.length && !one.length) return '<p class="hf-warn">There are no memberships on sale. Add them in Settings, Membership plans.</p>';
  return `<div class="rp-cards">${main.map(card).join('')}</div>${s.why && s.why.length ? `<p class="muted small">Suggested from: ${esc(s.why.join(', '))}</p>` : ''}
    ${one.map(p => on === p ? `<p class="small"><b>${esc(rpName(p)[0])} (${money(p.weekly_price)} a week) chosen.</b> Not recommended, so a reason is needed.</p>` : `<p class="muted small">Other option: <button type="button" class="linkb" id="rp-p${i}-${p.id}" data-act="rp-plan" data-i="${i}" data-p="${p.id}">${esc(rpName(p)[0])}</button> (not recommended, needs a reason)</p>`).join('')}
    ${more ? `<p class="muted small"><button type="button" class="linkb" data-act="rp-all" data-i="${i}">Show every membership</button></p>` : ''}`;
}
/** Why EFC won't make their payment link when they sign (the same checks as pay_link_claim in the database), or '' when it will. */
function rpNoLink() {
  const p = rpPlan(RP.kids[0]), m = payMode(); if (m === 'off') return 'Payment links are switched off.';
  if (m === 'test' && !RP.kids.every(k => /test/i.test(k.name))) return 'Payment links are on Test only, so every child needs "test" in their name.';
  if (m === 'on' && RP.v.exist === 'Yes') return 'This family already has someone in EFC.';
  return p && !p.efc_package ? `${rpName(p)[0]} has no EFC package chosen in Settings.` : '';
}
function rpOffer() {
  const v = RP.v, m = rpMissing(), due = rpDue(), was = rpOut(), ln = (a, b, c) => `<div class="rp-ln"><span>${a}${c ? `<small>${c}</small>` : ''}</span><span>${b}</span></div>`;
  return `<section class="card rp-offer"><h3>The offer</h3>${RP.kids.map(k => { const p = rpPlan(k), r = rpRate(k); return p ? ln(`${esc(rpFirst(k))}: ${esc(rpName(p)[0])}`, money(r || 0), r !== Number(p.weekly_price) && r != null ? `Special price, usually ${money(p.weekly_price)}` : '') : ln(esc(rpFirst(k)), 'choose a membership'); }).join('')}
    <div class="rp-ln tt"><span>Each week</span><span>${money(rpWeek())}</span></div><p class="muted small">Direct debit, paid in advance</p>
    <div class="rp-due"><b>To pay when they join</b>${rpFee().lines.map(([l, a]) => ln(esc(l), feeAmt(a))).join('')}<div class="rp-ln tt"><span>Total</span><span>${money(due || 0)}</span></div></div>
    ${v.later && v.start ? `<p class="small">Starts ${fmtD(v.start)}.</p>` : ''}
    ${m.length ? `<p class="hf-warn"><b>Before you can send:</b> ${esc(m.join(', '))}.</p>` : rpT(v.pay) ? '' : !rpNoLink() ? `<p class="muted small">${payMode() === 'test' ? 'Test only: their' : 'Their'} EFC payment link is made when they sign.</p>` : `<p class="hf-warn"><b>No payment link.</b> ${esc(rpNoLink())} The joining form still goes out. Once they sign, you get a to-do to set their payments up in EFC.</p>`}
    ${was.length ? '<p class="hf-warn">They have a link already. Sending this one stops the earlier link working.</p>' : ''}</section>
    ${m.length ? '' : `<button class="btn pri big" id="rp-send" data-act="rp-send" ${RP.busy ? 'disabled' : ''}>${RP.busy ? 'Sending…' : rpSends() ? 'Agree and send joining link' : 'Agree and make the joining link'}</button><p class="muted small rp-note">${rpSends() ? `Sends a text and an email to ${esc(rpT(v.first))} (${esc(rpT(v.mobile))}).` : 'You get a link to copy for them.'}</p><button type="button" class="btn big" id="rp-show" data-act="rp-show">Show the family</button>`}
    <p class="hf-warn rp-err" role="alert" ${RP.err ? '' : 'hidden'}>${esc(RP.err)}</p>`;
}
const rpSends = () => ghlOn() && may('inbox.send'), rpOut = () => (S.joins || []).filter(j => j.family_id === RP.fid && j.status === 'open');
const rpDob = k => dobBad(k.dob) && k.dob >= '1000' ? `<p class="hf-warn">${dobBad(k.dob)}</p>` : '';
const rpPaint = () => { rpTidy(); const put = (q, h) => { const e = $(q); if (e && e._h !== h) { const at = document.activeElement && document.activeElement.id; e.innerHTML = h; e._h = h; if (at && e.querySelector('#' + CSS.escape(at))) $('#' + CSS.escape(at)).focus(); } }; put('#rpSteps', rpSteps(rpMissing().length ? 0 : 1)); put('#rpSum', rpSum()); RP.kids.forEach((k, i) => { put('#rpCards' + i, rpCards(k, i)); put('#rpDob' + i, rpDob(k)); put('#rpClsBox' + i, rpClsBox(k, i)); const r = $('#rpOne' + i); if (r) r.hidden = !rpPlans(k).one.includes(rpPlan(k)); }); put('#rpWho', rpWho()); put('#rpRight', rpOffer()); const n = $('.rp [data-feen]'), x = rpFee().n; if (n) { n.hidden = !x; n.textContent = x + ' set'; } };
const rpDraw = () => { UI.keepScroll = true; draw(); };
const rpSteps = n => ['Details', 'The numbers', 'Sent'].map((t, i) => `<li ${i === n ? 'class="on" aria-current="step"' : ''}>${i + 1} ${t}</li>`).join('');
function rpScreen() {
  const v = RP.v, f = RP.fid && S._families[RP.fid], d = RP.done, back = '<a class="btn" href="#/recommend">Back</a>';
  if (!may('recommend.plans')) return head('New recommendation', '', back) + `<div class="card"><p class="muted" style="margin:0">${NO_PERM}</p></div>`;
  if (d) { const j = (S.joins || []).find(x => x.id === d.id);
    return head(d.sent.length ? 'Sent' : 'The link is ready', '', back) + `<ol class="rp-steps">${rpSteps(2)}</ol>` + `<section class="card rp-done" id="rpDone"><h2><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${esc(d.sent.length ? `${d.first} will get the joining form by ${listNames(d.sent)} now.` : `Send ${d.first} the joining link.`)}</h2>${d.fail.length ? `<p class="hf-warn">${d.fail.map(esc).join('<br>')}</p>` : ''}
      ${j ? `<div class="list">${joinItem(j, true)}</div>` : ''}<div class="row" style="margin-top:14px"><button class="btn pri" data-act="pick-family" data-then="rm-new">New recommendation</button><a class="btn" href="#/family/${d.fid}">Open the family</a></div></section>`; }
  const inpt = (id, label, type = 'text', extra = '') => `<label class="f">${label}<input id="rp-${id}" name="${id}" data-rp="${id}" type="${type}" value="${esc(v[id] || '')}" autocomplete="off" ${extra}></label>`, sel = (id, label, list, blankT = 'Choose…') => `<label class="f">${label}<select id="rp-${id}" name="${id}" data-rp="${id}">${blankT ? opt('', blankT, v[id] || '') : ''}${list.map(x => Array.isArray(x) ? opt(x[0], x[1], v[id]) : opt(x, x, v[id])).join('')}</select></label>`;
  const area = (id, label, ph, max) => `<label class="f bk-wide">${label}<textarea id="rp-${id}" name="${id}" data-rp="${id}" rows="2" maxlength="${max}" placeholder="${ph}">${esc(v[id] || '')}</textarea></label>`, card = (t, body, a = '') => `<section class="card" ${a}><h2>${t}</h2>${body}</section>`, n = RP.kids.length;
  const others = f ? kids(f.id).filter(s => s.status !== 'past' && !RP.kids.some(k => k.sid === s.id)) : [];
  const kidCard = (k, i) => {
    return `<div class="rp-kid"><h3>${n > 1 ? 'Student ' + (i + 1) : 'Student'}</h3>${!k.sid && others.length ? `<div class="chips">${others.map(s => `<button type="button" class="tg" data-act="rp-kid" data-i="${i}" data-s="${s.id}">${esc(s.first)}${membership(s.id) ? ' (member)' : ''}</button>`).join('')}</div>` : ''}
    <div class="hf-2">${k.sid ? `<div class="f">Name<p class="bk-who"><b>${esc(k.name)}</b> <button type="button" class="btn sm" data-act="rp-kid" data-i="${i}" data-s="">Someone else</button></p></div>` : `<label class="f">Name<input id="rp-name${i}" data-rpk="name" data-i="${i}" value="${esc(k.name)}" autocomplete="off" maxlength="120"></label>`}<label class="f">Date of birth<input id="rp-dob${i}" type="date" max="${today()}" data-rpk="dob" data-i="${i}" value="${esc(k.dob)}" aria-describedby="rpDob${i}"></label></div><div id="rpDob${i}" role="status">${rpDob(k)}</div>
    <div class="hf-l">Membership</div><div id="rpCards${i}">${rpCards(k, i)}</div><label class="f" id="rpOne${i}" ${rpPlans(k).one.includes(rpPlan(k)) ? '' : 'hidden'}>Why one class a week?<input id="rp-one${i}" data-rpk="one" data-i="${i}" value="${esc(k.one)}" maxlength="200" autocomplete="off"></label>
    <div id="rpClsBox${i}">${rpClsBox(k, i)}</div></div>`; };
  rpTidy(); const m = rpMissing();
  return head('New recommendation', '', back) + `<ol class="rp-steps" id="rpSteps">${rpSteps(m.length ? 0 : 1)}</ol>` + noTerms() + `${RP.fix ? '<p class="hf-warn" style="margin:0 0 12px"><b>Changing a recommendation you sent.</b> Everything from it is filled in. Change only what is wrong, then send. The family gets a new link, and the earlier one stops working.</p>' : ''}
    <div class="rp bk"><div class="rp-l"><section class="card rp-sum" id="rpSum">${rpSum()}</section>
    ${RP.open ? card('Family', `<div class="hf-2">${inpt('first', 'Parent or guardian first name', 'text', 'maxlength="60"')}${inpt('last', 'Last name', 'text', 'maxlength="60"')}${inpt('mobile', 'Mobile', 'tel', 'placeholder="04xx xxx xxx" maxlength="20"')}${inpt('email', 'Email', 'email', 'maxlength="120"')}</div>`) +
      card('Fact finding', `<div class="hf-2">${area('why', 'Why', 'In their words. What isn\'t working right now?', 600)}${area('now', 'Why now', 'The trigger. What made them walk in this week rather than last year?', 600)}${sel('score', 'How important is solving this? (out of 10)', ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1'])}${sel('soon', 'Timeframe they want results in', RP_SOON)}${inpt('who', 'Decision maker (optional)', 'text', 'placeholder="Who signs off?" maxlength="120"')}</div><p class="muted small">The family sees "Why" and the timeframe if you tap Show the family. The rest stays with staff.</p>`) : ''}
    ${card('Recommendation', `<label class="f" style="max-width:220px">How many are joining?<select id="rp-count" data-rpn="1">${[1, 2, 3, 4].map(x => opt(x, x, n)).join('')}</select></label>${RP.kids.map(kidCard).join('')}`)}
    ${card('Existing family', `<div class="hf-2">${sel('exist', 'Does anyone in this family already come to class?', ['No', 'Yes'], '')}${v.exist === 'Yes' ? `<div>${inpt('existName', 'Who?', 'search', 'maxlength="200" placeholder="Search by child or parent"')}<div id="rpWho" class="rp-hits">${rpWho()}</div></div>` : ''}</div>`)}
    ${card('Referral', `<p class="muted small" style="margin-top:0">Did a current family send them? Leave it blank if not.${S.studio.referral_reward ? ` The family who referred them gets ${esc(S.studio.referral_reward)} once they join.` : ''}</p><label class="f">Referred by<input id="rp-ref" data-rp="ref" value="${esc(v.ref || '')}" list="rpRefs" autocomplete="off" maxlength="120" placeholder="Parent or child's name"></label><datalist id="rpRefs"></datalist><p class="muted small" id="rpRefHint">${rpRefHint()}</p>`)}
    ${card('Recommended by', `<div class="hf-2">${sel('by', 'Staff member', S.staff.filter(x => x.active || x.id === v.by).map(x => [x.id, x.name]))}${payAuto() && !v.pay ? '' : inpt('pay', 'EFC payment link (optional, they see it after signing)', 'url', 'placeholder="https://" maxlength="600"')}${area('notes', 'Notes for the office (optional)', '', 1000)}</div>
      ${payAuto() && !v.pay ? `<details class="jfc"><summary>Use a different payment link</summary>${inpt('pay', 'EFC payment link', 'url', 'placeholder="https://" maxlength="600"')}<p class="muted small">Leave this blank and the hub gets their link from EFC when they sign.</p></details>` : ''}${feePanel(RP.fees, rpFee().n, v.sp, (id, l, ph, max) => inpt(id, l, 'text', `maxlength="${max}" placeholder="${ph}"`), `<label class="check"><input type="checkbox" id="rp-sp" data-rp="sp" ${v.sp ? 'checked' : ''}> Give special rates</label>`, RP.kids.map((k, i) => [rpFirst(k), (rpPlan(k) || {}).weekly_price, `<label class="f">Price each week<input id="rp-rate${i}" data-rpk="rate" data-i="${i}" value="${esc(k.rate)}" maxlength="8" placeholder="60 or 20%" autocomplete="off"></label>`]))}
      <label class="check" style="margin-top:14px"><input type="checkbox" id="rp-later" data-rp="later" ${v.later ? 'checked' : ''}> Start at a later date</label>${v.later ? `<div style="max-width:220px">${inpt('start', 'Start date', 'date', `min="${today()}"`)}</div>` : ''}`)}
    </div><div class="rp-r" id="rpRight">${rpOffer()}</div></div>`;
}
const rpRefs = q => { q = rpT(q).toLowerCase(); return q.length < 3 ? [] : S.families.filter(f => !f.erased_at && f.id !== RP.fid && [fname(f), ...kids(f.id).map(sname)].some(n => n.toLowerCase().includes(q))).slice(0, 12); };
const rpRefHit = () => { const q = rpT(RP.v.ref).toLowerCase(), l = rpRefs(q).filter(f => [fname(f), ...kids(f.id).map(sname)].some(n => n.toLowerCase() === q)); return l.length === 1 ? l[0] : null; };
const rpRefHint = () => { const q = rpT(RP.v.ref), h = rpRefHit(), n = rpRefs(q).length; return h ? `${esc(fname(h))}'s family.` : q.length < 3 ? 'Start typing a name to look them up.' : n ? `${n} match${n === 1 ? '' : 'es'}: pick one from the list.` : 'No family found with that name. Check the spelling, or leave it and it is kept as a note.'; };
/** The full-screen plan to turn around and show them: nothing on it is only for staff. */
function rpShow() {
  if ($('#rpFam')) return; const v = RP.v, who = listNames(RP.kids.map(rpFirst)), due = rpDue(), tell = rpT(v.why), at = document.activeElement;
  const SAY = p => { const n = rpNum(p); return rpIsTiny(p) ? '' : n === 1 ? 'One class a week.' : n === 2 ? 'Two classes a week builds steady skills and confidence, and keeps them moving forward.' : n === 3 ? 'Three classes a week is where we see change fastest: kids build the habit, make friends in class and move up sooner.' : n === 4 ? 'Four classes a week for the fastest progress.' : 'Train as often as you like, in any class for their age.'; };
  const el = document.createElement('div'); el.id = 'rpFam'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'The plan for the family');
  el.innerHTML = `<button type="button" class="btn sm" id="rpFamX">Back to staff view</button><div class="in"><p class="k">${esc(S.studio.name)}</p><h1>${esc(rpT(v.first))}, here's the plan for ${esc(who)}</h1><p class="lead">${tell ? 'You told us: ' + esc((tell.length > 140 ? tell.slice(0, 137) + '…' : tell).replace(/([^.!?…])$/, '$1.')) : ''}${v.soon && v.soon !== 'No fixed timeframe' ? ` You'd like to see a change within ${esc(v.soon)}.` : ''}</p>
    <div class="plans">${RP.kids.map(k => { const p = rpPlan(k), [a, b] = rpName(p), rec = p.id === rpSuggest(k).id; return `<div class="pl ${rec ? 'rec' : ''}">${rec ? '<em>Our recommendation</em>' : ''}<small>${esc(rpFirst(k))}${rpAge(k) != null ? ', ' + rpAge(k) : ''}</small><h2>${esc(a)}</h2>${b ? `<b>${esc(b)}</b>` : ''}<p>${SAY(p)}</p>${k.cls.length ? `<ul>${k.cls.map(id => `<li>${esc(rpClass(cls(id)))}</li>`).join('')}</ul>` : ''}</div>`; }).join('')}</div>
    <div class="plans"><div class="wk"><span>Each week, by direct debit</span><strong>${money(rpWeek())}</strong><span>Paid in advance. ${noticeDays()} days' notice to stop.</span></div><div class="td"><span>To pay when you join</span><strong>${due ? money(due) : 'Nothing'}</strong><span>${due ? esc(rpDueNote()) : ''}${v.later && v.start ? `${due ? '. ' : ''}Starts ${fmtD(v.start)}` : ''}</span></div></div>
    <ol class="how"><li>We send you a link now</li><li>Joining form, about 5 minutes</li><li>Set up payments</li><li>First class</li></ol></div>`;
  const shut = () => { el.remove(); removeEventListener('hashchange', shut); document.removeEventListener('keydown', key, true); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (at && at.isConnected) at.focus(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } else if (e.key === 'Tab') { e.preventDefault(); $('#rpFamX').focus(); } };
  document.body.appendChild(el); $('#rpFamX').onclick = shut; $('#rpFamX').focus(); addEventListener('hashchange', shut); document.addEventListener('keydown', key, true);
  if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
async function rpSend() {
  if (RP.busy || rpMissing().length) return; RP.busy = true; RP.err = ''; rpPaint(); const v = RP.v; let undone = false;
  try {
    if (!joinTerms().live) throw new Error('An owner needs to publish the joining terms first, in Settings, Joining terms.');
    await load(['families', 'students', 'joins']); const em = rpT(v.email).toLowerCase(), low = x => rpT(x).toLowerCase(), one = x => low(x).split(/\s+/)[0];
    let f = RP.fid && S._families[RP.fid];
    // someone else may already have this mobile or email: never write over another family
    const hits = S.families.filter(x => !x.erased_at && x.id !== RP.fid && ([x.mobile, x.mobile2].some(m => m && m9(m) === m9(v.mobile)) || (x.email && low(x.email) === em)));
    if (f ? hits.length && (m9(f.mobile) !== m9(v.mobile) || low(f.email) !== em) : hits.length > 1 || hits.some(x => one(x.parent_first) !== one(v.first))) throw new Error(`That mobile or email is already on ${fname(hits[0])}'s family. Nothing was sent. Check it, or start from their family page.`);
    f = f || hits[0]; const mine = { parent_first: rpT(v.first), parent_last: rpT(v.last), mobile: rpT(v.mobile), email: rpT(v.email) };
    if (!f) { f = await DB.insert('families', { ...mine, source: rpT(v.ref) ? 'Friend or family' : null, status: 'lead' }); }
    else { const up = {}; Object.keys(mine).forEach(k => { if (rpT(f[k]) !== mine[k]) up[k] = mine[k]; }); if (Object.keys(up).length) f = { ...f, ...up, ...(await DB.update('families', f.id, up) || {}) }; }
    RP.fid = f.id; // from here a second try carries on with this family instead of adding it twice
    for (const k of RP.kids) { const nm = bkNames(k), last = nm.last || f.parent_last, was = k.sid ? S._students[k.sid] : S.students.find(s => s.family_id === f.id && sname(s).toLowerCase() === (nm.first + ' ' + last).toLowerCase());
      if (!was) k.sid = (await DB.insert('students', { family_id: f.id, first: nm.first, last, dob: blank(k.dob), status: 'trial' })).id; else { k.sid = was.id; const up = { ...(k.dob && k.dob !== was.dob ? { dob: k.dob } : {}), ...(was.status === 'past' ? { status: 'trial' } : {}) }; if (Object.keys(up).length) await DB.update('students', was.id, up); }
      if (!k.name.includes(' ')) k.name = nm.first + ' ' + last; }
    if (uniq(RP.kids.map(k => k.sid)).length < RP.kids.length) throw new Error('The same child is on here twice.');
    const pick = (key, ok) => Object.fromEntries(RP.kids.filter(k => rpT(k[key]) && ok(k)).map(k => [k.sid, rpT(k[key])])), due = rpDue(), facts = Object.fromEntries(Object.entries({ now: rpT(v.now), score: v.score, soon: v.soon, who: rpT(v.who), by: v.by, by_name: (S._staff[v.by] || {}).name, exist: v.exist || 'No', existName: v.exist === 'Yes' ? rpT(v.existName) : '', ref: rpT(v.ref), notes: rpT(v.notes), start: v.later ? v.start : '', ...rpFee().facts, one: pick('one', k => rpPlans(k).one.includes(rpPlan(k))), rate: pick('rate', () => rpFee().sp), cls: Object.fromEntries(RP.kids.filter(k => k.cls.length).map(k => [k.sid, k.cls])) }).filter(([, x]) => x !== '' && x != null && !(typeof x === 'object' && !Object.keys(x).length)));
    const row = { family_id: f.id, kids: RP.kids.map(k => { const p = rpPlan(k); return { student_id: k.sid, name: rpT(k.name), plan: p.name, plan_id: p.id, classes: k.cls.map(id => cls(id)).filter(Boolean).map(rpClass) }; }), why: rpT(v.why), facts, weekly: rpWeek(), due, due_note: rpFee().note, pay_url: https(v.pay, 'payment link'), terms: [], terms_v: '' };
    for (const j of S.joins.filter(j => j.family_id === f.id && j.status === 'open')) { await DB.update('joins', j.id, { status: 'void' }); undone = true; }
    const j = await DB.insert('joins', row); undone = false; const ref = rpRefHit(), first = rpT(v.first);
    // it's made: from here nothing may ask them to send it again
    const done = { id: j.id, fid: f.id, first, sent: [], fail: [] }; if (ref) await webReferral({ referrer_family_id: ref.id }, f).catch(() => done.fail.push('The referral wasn\'t saved. Add it in Class passes, Friend referrals.'));
    if (rpSends()) for (const [act, w, x] of [['text', 'text', { text: joinText(j, f) }], ['email', 'email', { join: j.id, ...joinMail(j, f) }]]) { try { const r = await DB.fn('ghl', { act, family_id: f.id, ...x }); if (!r.ok) throw new Error(r.error); done.sent.push(w); } catch (e) { done.fail.push(`The ${w} didn't go: ${e.message}`); } }
    audit('recommendation_sent', { join: j.id }); rpReset(); RP.done = done; await refresh(); window.scrollTo(0, 0);
  } catch (e) { console.error(e); RP.busy = false; RP.err = `Not sent. ${e.message}${undone ? ' Their earlier link has stopped working, so try again.' : ''}`; await load(['families', 'students', 'joins']).catch(() => {}); rpDraw(); }
}
const joinUrl = tok => DB.demo ? pageUrl('join', tok) : `${hubBase()}/j/${tok}`; // the short link: site/_redirects
const joinWho = j => listNames(j.kids.map(k => (S._students[k.student_id] || {}).first || k.name.split(' ')[0]));
const joinText = (j, f) => j.why ? `Hi ${f.parent_first}, here's the plan we talked about for ${joinWho(j)} at ${S.studio.name}. Have a look and join here: ${joinUrl(j.token)}` : `Hi ${f.parent_first}, here is the ${S.studio.name} joining form for ${joinWho(j)}. It takes about 5 minutes and saves as you go: ${joinUrl(j.token)}`;
const joinMail = (j, f) => ({ subject: `${joinWho(j)}'s place at ${S.studio.name}`, text: `Hi ${f.parent_first},\n\nHere's the plan we talked about:\n${j.kids.map(k => `${k.name.split(' ')[0]}: ${k.plan}`).join('\n')}\n${money(j.weekly)} a week${Number(j.due) ? `, and ${money(j.due)} when you join (${j.due_note})` : ''}\n\nThe joining form takes about 5 minutes and saves as you go:\n${joinUrl(j.token)}\n\nAny questions, just reply.\n\n${S.studio.name}` });
document.addEventListener('input', e => { const el = e.target, d = el.dataset; if (!d || !(d.rp || d.rpk || d.rpn)) return; const val = el.type === 'checkbox' ? el.checked : el.value; RP.err = '';
  if (d.rpn) { while (RP.kids.length < +val) RP.kids.push(rpKid()); RP.kids.length = +val; return rpDraw(); }
  const k = RP.kids[d.i]; if (d.rpk) k[d.rpk] = val; else { RP.v[d.rp] = val; if (d.rp === 'later' || d.rp === 'exist' || d.rp === 'sp') return rpDraw(); if (d.rp === 'ref') { $('#rpRefs').innerHTML = rpRefs(val).map(f => `<option value="${esc(fname(f))}">${esc(kids(f.id).map(s => s.first).join(', '))}</option>`).join(''); $('#rpRefHint').innerHTML = rpRefHint(); } }
  rpPaint(); });
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('rp-fees')) RP.fees = e.target.open; }, true);
Object.assign(ACT, {
  'rm-new': d => rpOpen(d.f), 'rm-blank': () => { closeModal(); rpOpen(''); }, 'rm-change': d => { const j = S.joins.find(x => x.id === d.id); if (!feeBoss() && j.facts && (j.facts.sp || j.facts.adj)) return toast('A manager set the fees on this one, so a manager needs to change it'); rpOpen(j.family_id, j); },
  'rp-who': d => { const v = RP.v, a = String(v.existName || '').split(','); a[a.length - 1] = ' ' + sname(S._students[d.s]); v.existName = a.join(',').trim(); const e = $('#rp-existName'); e.value = v.existName; rpPaint(); e.focus(); },
  'rp-fold': () => { RP.open = !RP.open; rpDraw(); }, 'rp-all': d => { RP.kids[d.i].all = true; rpPaint(); }, 'rp-plan': d => { Object.assign(RP.kids[d.i], { plan: d.p, mine: true }); rpPaint(); if (!$('#rpOne' + d.i).hidden) $('#rp-one' + d.i).focus(); },
  'rp-prog': d => { const k = RP.kids[d.i], g = d.g; RP.err = ''; if (rpProgs(k).includes(g)) { k.prog = k.prog.filter(x => x !== g); k.cls = k.cls.filter(id => cls(id).name !== g); } else { const no = rpStop(k), cs = rpCan(k).filter(c => c.name === g); if (no) return toast(no); k.prog.push(g); if (cs.length === 1) k.cls.push(cs[0].id); } rpPaint(); },
  'rp-time': d => { const k = RP.kids[d.i], g = cls(d.c).name, on = k.cls.includes(d.c), no = !on && rpStop(k); if (no) return toast(no); RP.err = ''; if (!k.prog.includes(g)) k.prog.push(g); k.cls = on ? k.cls.filter(x => x !== d.c) : [...k.cls, d.c]; rpPaint(); },
  'rp-kid': d => { RP.kids[d.i] = rpKid(d.s && S._students[d.s]); rpDraw(); }, 'rp-show': () => rpShow(), 'rp-send': () => rpSend(),
});
// the terms families sign: an owner writes and publishes them. Each signed form keeps the wording as it was that day.
const jtStart = () => [{ title: 'Payments', body: '' }, { title: 'Medical holds', body: S.studio.hold_terms || `If a student cannot attend because of an injury or illness, payments can be paused for up to ${holdMax()} weeks with a medical certificate. Billing restarts on the return date and the membership is not extended. There is no fee for a hold.` }, { title: 'Cancelling', body: cxTerms().replace(/^Cancelling\. /, '') }, { title: 'Health and safety', body: '' }];
const jtBox = t => `<div class="jt"><div class="row"><input name="title" value="${esc(t.title)}" maxlength="80" placeholder="Heading" aria-label="Heading" class="grow"><button type="button" class="btn sm" data-act="jt-del">Remove</button></div><textarea name="body" rows="5" maxlength="4000" aria-label="Wording" placeholder="Write this part in your own words">${esc(t.body)}</textarea></div>`;
function joinTermsSettings() {
  const t = joinTerms();
  return `<div class="card"><h2>Joining terms</h2><p class="small" style="margin-top:0">${t.live ? `Published ${fmtD(t.live.at.slice(0, 10))} (version ${esc(t.live.v)}). Forms already sent keep the wording they were sent with.` : 'Not published yet, so joining forms can\'t be sent. The holds and cancelling parts start from the wording already in the hub. Write the empty parts yourself, and have someone who knows contracts read it before you publish.'}</p>
    <form data-form="jterms" class="stack"><div id="jtList">${(t.draft || (t.live && t.live.list) || jtStart()).map(jtBox).join('')}</div><button type="button" class="btn sm" data-act="jt-add" style="align-self:flex-start">${icon('plus')} Add a section</button><div class="row"><button class="btn pri">Publish these terms</button><button type="button" class="btn" data-act="jt-save">Save draft</button></div></form></div>`;
}
async function jtSave(live) {
  const list = [...document.querySelectorAll('.jt')].map(b => ({ title: b.querySelector('input').value.trim(), body: b.querySelector('textarea').value.trim() })), t = joinTerms();
  if (live && (!list.length || list.some(x => !x.title || !x.body))) throw new Error('Every section needs a heading and wording. Remove any you don\'t want.');
  const had = t.live && t.live.v.startsWith(today()) ? Number(t.live.v.split('.')[1] || 1) : 0;
  await DB.upsert('settings', { key: 'join_terms', value: live ? { live: { v: today() + (had ? '.' + (had + 1) : ''), at: new Date().toISOString(), by: S.me.id, list } } : { ...t, draft: list } }, 'key'); await refresh(['settings']);
}
FORMS.jterms = async () => { if (!confirm('Publish these terms? New joining forms will use them.')) return; await jtSave(true); toast('Published. You can send joining forms now.'); };
// ---------- Instructor hub (29 Dec 2026): the studio's curriculum, for staff. Loaded when it's first opened, not with the hub ----------
// Lessons are kept as plain text with a few marks (# heading, - list, 1. list, **bold**, | table |, [words](https://link)), never as HTML.
const LN = { pics: {}, busy: false, err: '' }; try { UI.lnLv = localStorage.getItem('ln-lv') || ''; } catch (e) {}
const lnLoad = async () => { if (LN.busy) return; LN.busy = true; LN.err = ''; try { await load(['learn_sections', 'learn_lessons']); } catch (e) { LN.err = e.message; } LN.busy = false; if (route().name === 'learn') draw(); };
const lnBy = (a, b) => a.sort - b.sort || a.title.localeCompare(b.title);
const lnSec = id => S.learn_sections.find(x => x.id === id), lnSubs = id => S.learn_sections.filter(x => (x.parent_id || null) === id).sort(lnBy), lnIn = id => S.learn_lessons.filter(x => x.section_id === id).sort(lnBy);
const lnAll = id => [...lnIn(id), ...lnSubs(id).flatMap(x => lnAll(x.id))];
const lnOpen = s => !s || (s.published && lnOpen(lnSec(s.parent_id)));
const lnPath = s => s ? [...lnPath(lnSec(s.parent_id)), s] : [];
const lnN = n => `${n} lesson${n === 1 ? '' : 's'}`;
// names typed all in capitals are shown in sentence case (Edit still shows what was typed)
const lnName = t => /[a-z]/.test(t) || !/[A-Z]{4}/.test(t) ? t : t.toLowerCase().replace(/^\W*\w|[–:] \w/g, m => m.toUpperCase()).replace(/\b(bbq|mc)\b/gi, m => m.toUpperCase());
// a style's section starts with its program's name ("Jazz Curriculum"), which gives it the timetable's colour and today's classes
const lnProg = s => S.programs.find(p => s.title.toLowerCase().startsWith(p.name.toLowerCase()));
const lnFor = c => { const l = lnSubs(null).filter(s => s.published), at = n => n && l.find(s => s.title.toLowerCase().startsWith(n.toLowerCase())); return at(progOf(c).name) || at(c.name); };
const lnShort = s => lnName(s.title).replace(/ curriculum$/i, '');
// the lessons opened last on this device, for each person
const lnSeenKey = () => 'ln-seen-' + S.me.id, lnSeen = () => { try { const l = JSON.parse(localStorage.getItem(lnSeenKey())); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
const lnSaw = id => { try { localStorage.setItem(lnSeenKey(), JSON.stringify([id, ...lnSeen().filter(x => x !== id)].slice(0, 12))); } catch (e) {} };
// "**Body Rolls**" in a plan and the lesson "Body Roll" are the same skill
const lnKey = t => String(t || '').replace(/\*\*/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '');
const lnStyle = l => { const top = lnPath(lnSec(l.section_id))[0]; return top ? lnAll(top.id) : []; };
const lnSkill = l => lnPlay(l) || lnNeeds(l); // a lesson that is a video, not a written plan
const lnSkills = l => { const m = {}; lnStyle(l).forEach(x => { const k = lnKey(x.title); if (x !== l && k.length > 2 && lnSkill(x) && x.published && !m[k]) m[k] = x; }); return m; };
const lnFind = (m, v) => m && (m[lnKey(v)] || m[lnKey(v.split('/')[0])]);
const lnCells = t => (String(t || '').match(/^\|.*\|$/gm) || []).flatMap(x => x.slice(1, -1).split('|'));
// a plan with a row for each level can be read one level at a time
const LN_LV = /^(beginner|intermediate|advanced|elite|foundation|level)\b|^(beginner|intermediate|advanced|elite)\d/i;
const lnPlain = v => String(v || '').replace(/\*\*/g, '').replace(/([a-z])(\d)/gi, '$1 $2').trim();
const lnByLevel = rows => rows.length > 3 && rows[0].length > 2 && !rows.some(r => r.includes('<')) && rows.slice(1).every(r => LN_LV.test(lnPlain(r[0])));
function lnLevels(rows, cell) {
  const lv = rows.slice(1).map(r => lnPlain(r[0])), pick = lv.includes(UI.lnLv) ? UI.lnLv : '', row = rows[1 + lv.indexOf(pick)];
  const bar = `<div class="ln-lv" role="group" aria-label="Level">${['', ...lv].map(x => `<button data-act="ln-lv" data-v="${esc(x)}" aria-pressed="${x === pick}">${x ? esc(x) : 'All levels'}</button>`).join('')}</div>`;
  if (!pick) return bar;
  return bar + `<dl class="ln-one">${rows[0].slice(1).map((h, i) => `<div><dt>${cell(h)}</dt><dd>${row[i + 1] ? cell(row[i + 1]) : '<span class="muted">Nothing at this level</span>'}</dd></div>`).join('')}</dl>`;
}
// a link to the lesson in the GHL course: staff can watch it there until the video itself is in the hub
const lnGhl = u => /^https:\/\/[\w-]+\.app\.clientclub\.net\//.test(u || ''), lnPlay = l => l.video && !lnGhl(l.video);
const lnEmpty = l => !lnPlay(l) && !/https:\/\/\S*(youtu|vimeo)/.test(l.body || '') && !(l.body || '').trim();
// routines and tutorials are videos, even the ones with timing notes
const lnNeeds = l => lnEmpty(l) || (!lnPlay(l) && /\b(routine|tutorial)\b/i.test(l.title) && !/https:\/\/\S*(youtu|vimeo)/.test(l.body || ''));
const lnHid = (x, up) => x.published && lnOpen(up) ? '' : ' ' + chip(x.published ? 'Section hidden' : 'Hidden', 'warn');
function lnVideo(u) {
  const y = u.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,20})/), v = u.match(/^https:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d+)(?:\/(\w+))?/);
  const src = y ? 'https://www.youtube-nocookie.com/embed/' + y[1] : v ? `https://player.vimeo.com/video/${v[1]}${v[2] ? '?h=' + v[2] : ''}` : '';
  if (src) return `<div class="ln-vid"><iframe src="${esc(src)}" title="Lesson video" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div>`;
  if (/\.(mp4|m4v|mov|webm)(\?|$)/i.test(u)) return `<div class="ln-vid"><video src="${esc(u)}" controls playsinline preload="metadata"></video></div>`;
  return `<p><a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Watch the video</a></p>`;
}
function lnText(t, skills) {
  const L = String(t || '').split('\n'), out = [], a = (u, w) => `<a href="${u}" target="_blank" rel="noopener">${w}</a>`;
  const inl = x => esc(x).replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<]+)/g, (m, w, u, b) => b ? a(b, b.replace(/^https:\/\/(www\.)?/, '').slice(0, 48)) : a(u, w)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const cell = v => { const l = lnFind(skills, v); return l ? `<a href="#/learn/l/${l.id}">${inl(v)}</a>` : inl(v); };
  const LI = /^(\s*)(-|\d+\.) (.*)$/;
  for (let i = 0; i < L.length; i++) {
    const x = L[i]; let m; if (!x.trim()) continue;
    if ((m = x.match(/^(#{1,2}) (.*)$/))) out.push(m[1] === '#' ? `<h2>${inl(m[2])}</h2>` : `<h3>${inl(m[2])}</h3>`);
    else if (/^https:\/\/\S+$/.test(x.trim()) && /youtu|vimeo/.test(x)) out.push(lnVideo(x.trim()));
    else if (/^\|.*\|$/.test(x.trim())) {
      const rows = []; for (; i < L.length && /^\|.*\|$/.test(L[i].trim()); i++) rows.push(L[i].trim().slice(1, -1).split('|').map(c => c.trim())); i--;
      const w = Math.max(...rows.map(r => r.length));
      const lvs = lnByLevel(rows); if (lvs) { out.push(lnLevels(rows, cell)); if (rows.slice(1).some(r => lnPlain(r[0]) === UI.lnLv)) continue; }
      out.push(`<div class="ln-tab${lvs ? ' lvs' : ''}" tabindex="0" role="region" aria-label="Table"><table>${rows.map(r => { const c = []; r.forEach(v => { if (v === '<' && c.length) c[c.length - 1].n++; else c.push({ v, n: 1 }); }); if (c.length === 1) c[0].n = w; return `<tr>${c.map(q => `<td${q.n > 1 ? ` colspan="${q.n}"` : ''}>${cell(q.v)}</td>`).join('')}</tr>`; }).join('')}</table></div>`);
    } else if (LI.test(x)) {
      const st = []; let h = '';
      for (; i < L.length && LI.test(L[i]); i++) { const [, sp, k, v] = L[i].match(LI), d = Math.min(Math.floor(sp.length / 2), st.length), tag = k === '-' ? 'ul' : 'ol';
        while (st.length > d + 1) h += `</li></${st.pop()}>`;
        if (st.length === d + 1) { if (st[d] !== tag) { h += `</li></${st.pop()}>`; h += `<${tag}>`; st.push(tag); } else h += '</li>'; } else { h += `<${tag}>`; st.push(tag); }
        h += `<li${tag === 'ol' ? ` value="${parseInt(k, 10)}"` : ''}>${inl(v)}`; } i--;
      while (st.length) h += `</li></${st.pop()}>`; out.push(h);
    } else { const p = [x]; while (i + 1 < L.length && L[i + 1].trim() && !/^(#{1,2} |\||https:\/\/\S+$)/.test(L[i + 1]) && !LI.test(L[i + 1])) p.push(L[++i]); out.push(`<p>${p.map(inl).join('<br>')}</p>`); }
  }
  return out.join('');
}
async function learnPics() { // private pictures, through links that last a few hours
  document.querySelectorAll('.ln-lv').forEach(e => { const on = e.querySelector('[aria-pressed=true]'); if (on) e.scrollLeft = on.offsetLeft - e.offsetLeft - 48; }); // the chosen level stays in view
  const els = [...document.querySelectorAll('[data-lp]')], need = [...new Set(els.map(e => e.dataset.lp).filter(p => !(p in LN.pics)))];
  if (need.length) { need.forEach(p => { LN.pics[p] = ''; }); try { Object.assign(LN.pics, await DB.lessonPics(need)); } catch (e) { console.error('lesson pictures', e); need.forEach(p => { delete LN.pics[p]; }); } }
  document.querySelectorAll('[data-lp]').forEach(e => { const u = LN.pics[e.dataset.lp]; if (u && !e.style.backgroundImage) e.style.backgroundImage = `url('${u}')`; });
}
const lnPic = l => l.pic ? `<span class="ln-pic" data-lp="${esc(l.pic)}"${LN.pics[l.pic] ? ` style="background-image:url('${esc(LN.pics[l.pic])}')"` : ''}></span>` : `<span class="ln-pic none">${icon('learn')}</span>`;
const lnMeta = (l, where) => [where ? esc(where) : '', lnPlay(l) || (lnGhl(l.video) && lnNeeds(l)) ? 'Video' : '', l.published ? '' : chip('Hidden', 'warn')].filter(Boolean).join(' · ');
const lnCard = (l, where, list) => { const m = lnMeta(l, where); return `<a class="ln-card" href="#/learn/l/${l.id}">${list ? '' : lnPic(l)}<span class="ln-t">${esc(lnName(l.title))}</span>${m ? `<span class="s">${m}</span>` : ''}</a>`; };
// pictures when most lessons have one, a plain list when they don't
const lnShow = (ls, where = () => '') => { const pics = ls.filter(l => l.pic).length * 2 > ls.length; return pics ? `<div class="ln-grid">${ls.map(l => lnCard(l, where(l))).join('')}</div>` : `<div class="card ln-list">${ls.map(l => lnCard(l, where(l), true)).join('')}</div>`; };
const lnAbout = s => s.about && !/^lesson \d+ of \d+$/i.test(s.about) ? s.about : ''; // left over from the course
const lnRow = s => { const n = lnAll(s.id).length, k = lnSubs(s.id).length; return `<a class="item ln-row" href="#/learn/${s.id}"><span class="grow"><span class="t">${UX.levelDot(s.title)}${esc(lnName(s.title))}</span>${lnHid(s)}<span class="s">${k ? `${k} section${k === 1 ? '' : 's'} · ` : ''}${lnN(n)}</span></span>${icon('chev')}</a>`; };
const lnCrumbs = s => `<nav class="ln-crumbs" aria-label="Where you are"><a href="#/learn">Lessons</a>${lnPath(s).map(x => `${icon('chev')}<a href="#/learn/${x.id}">${esc(lnName(x.title))}</a>`).join('')}</nav>`;
const lnStep = (x, way) => x ? `<a data-swap href="#/learn/l/${x.id}" aria-label="${way} lesson: ${esc(x.title)}" title="${esc(x.title)}">${icon('chev')}</a>` : `<span aria-hidden="true">${icon('chev')}</span>`;
SCREENS.learn = (a, b) => {
  if (!S.learn_sections || !S.learn_lessons) { if (LN.err) return head('Lessons', '') + `<div class="card"><p>The lessons didn't load. Check your connection and try again.</p><button class="btn" data-act="ln-retry">Try again</button></div>`; lnLoad(); return head('Lessons', '') + '<div class="card"><p class="muted" style="margin:0">Opening the lessons…</p></div>'; }
  return a === 'l' ? lnLesson(b) : a === 'c' ? lnClass(b) : a ? lnSection(a) : lnHome();
};
function lnHome() {
  const q = (UI.lnQ || '').toLowerCase().trim(), w = q.split(/\s+/), own = may('learn.lessons'), todo = own && UI.lnTodo, need = own ? S.learn_lessons.filter(lnNeeds) : [];
  const name = l => lnPath(lnSec(l.section_id)).map(x => lnName(x.title)).join(' › '), hit = l => { const t = (l.title + ' ' + name(l)).toLowerCase(); return w.every(x => t.includes(x)); }, inside = l => w.every(x => (l.title + ' ' + (l.body || '')).toLowerCase().includes(x));
  const pool = todo ? need : S.learn_lessons, first = q ? pool.filter(hit) : pool, found = q ? [...first, ...pool.filter(l => !hit(l) && inside(l))] : first;
  return head('Lessons', 'Lesson plans, skills, routines and documents. Staff only.', own ? `<button class="btn" data-act="ln-sec">${icon('plus')} Add section</button>` : '') +
    `<div class="row" style="margin-bottom:14px"><input id="lnQ" class="search" placeholder="Search lessons, skills and songs" value="${esc(UI.lnQ || '')}" data-input="lnQ" aria-label="Search lessons">${need.length ? `<button class="btn ${todo ? 'pri' : ''}" data-act="ln-todo" aria-pressed="${!!todo}">Needs its video (${need.length})</button>` : ''}</div>` + (q || todo ? '' : gdCard()) +
    (q || todo ? (found.length ? `<p class="muted small" role="status">${lnN(found.length)}${found.length > 60 ? ', showing the first 60' : ''}</p>${lnShow(found.slice(0, 60), name)}` : `<div class="card"><p class="empty" role="status">${q ? `Nothing found for "${esc(UI.lnQ)}".` : 'Every lesson has its video.'}</p></div>`)
      : lnSubs(null).length ? lnToday() + lnRecent(name) + lnStyles() : `<div class="card">${emptyCard('learn', 'No lessons yet', own ? 'Add a section to start.' : 'Lessons show here once they are added.')}</div>`);
}
// the classes you're rostered on today (or, if you're on none this week, the next few), each with its lesson plans
function lnToday() {
  if (!canOpen('class')) return '';
  const t = today(), d = dow(t), all = d < 6 && !closedOn(t) ? S.classes.filter(c => c.active && c.day === d).sort((a, b) => a.start_time.localeCompare(b.start_time)) : [];
  const my = myWeek(t), mine = my.by, cs = mine ? my.on(t) : all.filter(c => c.end_time.slice(0, 5) > nowHM()).slice(0, 4); if (!cs.length) return '';
  return `<section class="card ln-now"><h2>${mine ? 'Your classes today' : 'Next classes'}</h2><div class="list">${cs.map(c => { const s = lnFor(c); return `<div class="item"><span class="bar" style="background:${esc(progOf(c).colour)}"></span><div class="grow"><div class="t">${fmtT(c.start_time)} ${esc(c.name)}</div><div class="s">${esc((S._age[c.age_group] || {}).name || '')}</div></div><a class="btn sm" href="#/class/${c.id}/${t}">Roll</a>${s ? `<a class="btn sm" href="#/learn/c/${c.id}">Lesson plans</a>` : ''}</div>`; }).join('')}</div></section>`;
}
function lnRecent(name) {
  const l = lnSeen().map(id => S.learn_lessons.find(x => x.id === id)).filter(Boolean).slice(0, 4); if (!l.length) return '';
  return `<section class="ln-sec"><h2>Opened last</h2><div class="card ln-list two">${l.map(x => lnCard(x, name(x), true)).join('')}</div></section>`;
}
function lnStyles() {
  const top = lnSubs(null), st = top.filter(lnProg), rest = top.filter(s => !lnProg(s));
  return (st.length ? `<section class="ln-sec"><h2>By style</h2><div class="ln-styles">${st.map(s => `<div class="card" style="--c:${esc(lnProg(s).colour || 'var(--brand)')}"><a class="ln-row" href="#/learn/${s.id}"><span class="t">${esc(lnShort(s))}</span>${lnHid(s)}${icon('chev')}</a><div class="ln-in">${lnSubs(s.id).map(x => `<a href="#/learn/${x.id}">${UX.levelDot(x.title)}${esc(lnName(x.title))}${x.published ? '' : ' ' + chip('Hidden', 'warn')}</a>`).join('') || `<span class="muted small">${lnN(lnAll(s.id).length)}</span>`}</div></div>`).join('')}</div></section>` : '') +
    (rest.length ? `<section class="ln-sec"><h2>${st.length ? 'Routines, documents and events' : 'Sections'}</h2><div class="card"><div class="list">${rest.map(lnRow).join('')}</div></div></section>` : '');
}
// from a class: straight to its style, or the whole list if that style has nothing yet
function lnClass(id) {
  const c = cls(id), s = c && lnFor(c); if (s) return lnSection((lnSubs(s.id).find(x => x.published && /lesson plan/i.test(x.title)) || s).id);
  return (c ? `<div class="card" style="margin-bottom:14px">There are no lesson plans for ${esc(c.name)} yet.</div>` : '') + lnHome();
}
function lnSection(id) {
  const s = lnSec(id); if (!s) return gone('Section', '#/learn', 'All lessons');
  const subs = lnSubs(id), ls = lnIn(id), own = may('learn.lessons'), near = s.parent_id ? lnSubs(s.parent_id) : [];
  return '<div class="ln-top wide">' + lnCrumbs(lnSec(s.parent_id)) + head(esc(lnName(s.title)) + lnHid(s, lnSec(s.parent_id)), lnAbout(s) ? esc(s.about) : lnN(lnAll(id).length),
    own ? `<button class="btn" data-act="ln-show" data-t="learn_sections" data-id="${id}">${s.published ? 'Hide' : 'Show to staff'}</button><button class="btn" data-act="ln-sec" data-id="${id}">Edit</button>${s.parent_id ? '' : `<button class="btn" data-act="ln-sec" data-p="${id}">Add section</button>`}<button class="btn" data-act="ln-edit" data-s="${id}">${icon('plus')} Add lesson</button>` : '') + '</div>' +
    (near.length > 1 ? `<nav class="tabs ln-near" aria-label="Sections in ${esc(lnName(lnSec(s.parent_id).title))}">${near.map(x => `<a data-swap href="#/learn/${x.id}"${x.id === id ? ' class="on" aria-current="page"' : ''}>${UX.levelDot(x.title)}${esc(lnName(x.title))}</a>`).join('')}</nav>` : '') +
    (subs.length ? `<div class="card" style="margin-bottom:14px"><div class="list">${subs.map(lnRow).join('')}</div></div>` : '') + (ls.length ? lnShow(ls) : subs.length ? '' : '<div class="card"><p class="empty">No lessons in here yet.</p></div>');
}
function lnLesson(id) {
  const l = S.learn_lessons.find(x => x.id === id); if (!l) return gone('Lesson', '#/learn', 'All lessons');
  const s = lnSec(l.section_id), all = lnIn(l.section_id), i = all.indexOf(l), own = may('learn.lessons'), step = (x, t) => x ? `<a class="btn" data-swap href="#/learn/l/${x.id}">${t}</a>` : '<span></span>';
  lnSaw(id); const key = lnKey(l.title), plans = lnSkill(l) && key.length > 2 ? lnStyle(l).filter(x => x !== l && x.body && lnCells(x.body).some(v => lnKey(v) === key || lnKey(v.split('/')[0]) === key)) : [], lvls = canOpen('progress') ? S.skills.filter(k => k.lesson_id === id && k.page_id).map(k => (S.level_pages || []).find(p => p.id === k.page_id)).filter(Boolean) : [];
  return '<div class="ln-top">' + lnCrumbs(s) + head(esc(lnName(l.title)) + lnHid(l, s), all.length > 1 ? `<span class="ln-step"><span>Lesson ${i + 1} of ${all.length}</span>${lnStep(all[i - 1], 'Previous')}${lnStep(all[i + 1], 'Next')}</span>` : '', (l.body && l.body.trim() ? '<button class="btn" data-act="ev-print">Print</button>' : '') + (own ? `<button class="btn" data-act="ln-show" data-t="learn_lessons" data-id="${id}">${l.published ? 'Hide' : 'Show to staff'}</button><button class="btn" data-act="ln-edit" data-id="${id}">Edit</button>` : '')) +
    `</div><article class="card ln-body">${lnPlay(l) ? lnVideo(l.video) : l.pic ? `<div class="ln-vid">${lnPic(l)}</div>` : ''}${lnGhl(l.video) ? `<p class="ln-ghl"><a class="btn ${lnNeeds(l) ? 'pri' : 'sm'}" href="${esc(l.video)}" target="_blank" rel="noopener">${lnNeeds(l) ? 'Watch the video in GHL' : 'Open this lesson in GHL'}</a>${lnNeeds(l) ? '<span class="muted small">Opens in a new tab. Sign in there with your staff email.</span>' : ''}</p>` : lnNeeds(l) ? `<p class="muted">The video for this one isn't in the hub yet.${own ? ' Tap Edit to add its link.' : ''}</p>` : ''}${lnText(l.body, lnSkills(l))}</article>
    ${plans.length || lvls.length ? `<section class="card ln-with">${lvls.length ? `<p><b>Level</b> ${lvls.map(p => `<a href="#/progress/l/${p.id}">${UX.level(p.level, p.programme)}</a>`).join(' ')}</p>` : ''}${plans.length ? `<p><b>In these plans</b> ${plans.map(x => `<a href="#/learn/l/${x.id}">${esc(lnName(x.title))}</a>`).join(', ')}</p>` : ''}</section>` : ''}
    <div class="row between" style="margin-top:14px">${step(all[i - 1], '‹ Previous')}${step(all[i + 1], 'Next ›')}</div>`;
}
Object.assign(ACT, {
  'obs-add': d => { const s = S._students[d.id], sh = may('families.sharing'); modal(`Observation for ${esc(s.first)}`, `<form class="form" data-form="obs" data-id="${d.id}" data-key="${crypto.randomUUID()}">${field('What did you see?', '<textarea name="text" rows="6" maxlength="3800" required placeholder="What they did well, and what comes next"></textarea>', 'full')}
    <div class="full">${s.media_ok === false ? `<p class="muted small" style="margin:0">${chip('No photos', 'warn')} The parent said no to photos, so you can only add words.</p>` : `<div class="obs-p" id="obsPics"></div><div class="row"><button type="button" class="btn sm" data-act="obs-pic">${icon('plus')} Add photos</button>${s.media_ok == null ? '<span class="muted small">The parent hasn\'t been asked about photos yet.</span>' : ''}</div>`}</div>
    ${sh ? `<label class="check full"><input type="checkbox" name="share"> Share with parents now (EFC tells the family)</label>` : ''}<p class="muted small full" style="margin:0">Saved in EFC with your name on it. ${sh ? 'Leave the box empty to keep it for staff only.' : 'It is for staff only.'} If EFC is set to publish observations by itself, parents see it straight away.</p><div class="full"><button class="btn pri">Save</button></div></form>`); },
  'obs-pic': () => { const f = $('#modal [data-form=obs]'), i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
    i.onchange = () => guard(async () => { const L = f._pics = f._pics || [], all = [...i.files], fs = all.slice(0, 6 - L.length); $('#modal')._typed = true;
      try { for (const x of fs) { const blob = await shrink(x, 1800, 900e3); L.push({ blob, url: URL.createObjectURL(blob) }); } } finally { obsPics(f); } if (all.length > fs.length) toast('Six photos at most for each observation'); });
    i.click(); },
  'obs-picdel': (d, b) => { const f = b.closest('form'); URL.revokeObjectURL(f._pics.splice(+d.n, 1)[0].url); obsPics(f); },
  'obs-all': d => { OBS[d.id].open = !OBS[d.id].open; obsShow(d.id); }, 'obs-retry': d => { delete OBS[d.id]; obsShow(d.id); obsLoad(); },
});
Object.assign(ACT, {
  'ln-retry': () => lnLoad(), 'ln-lv': d => { UI.lnLv = d.v; try { localStorage.setItem('ln-lv', d.v); } catch (e) {} UI.keepScroll = true; draw(); }, 'ln-todo': () => { UI.lnTodo = !UI.lnTodo; draw(); },
  'ln-show': d => guard(async () => { const x = S[d.t].find(y => y.id === d.id), on = !x.published; await DB.update(d.t, d.id, { published: on }); await refresh([d.t]); toast(on ? 'Staff can see it now' : 'Hidden from staff'); }),
  'ln-sec': d => { const s = d.id ? lnSec(d.id) : { parent_id: d.p || null }; modal(d.id ? 'Edit section' : 'Add section', `<form class="form" data-form="lsection" data-id="${d.id || ''}" data-p="${s.parent_id || ''}">${field('Name', inp('title', s.title, 'text', 'required maxlength="160"'), 'full')}${field('A line about it (if you like)', inp('about', s.about, 'text', 'maxlength="300"'), 'full')}<div class="full row between"><button class="btn pri">Save</button>${d.id ? `<span class="row"><button type="button" class="btn sm" data-act="ln-move" data-t="learn_sections" data-id="${d.id}" data-d="-1">Move up</button><button type="button" class="btn sm" data-act="ln-move" data-t="learn_sections" data-id="${d.id}" data-d="1">Move down</button><button type="button" class="btn sm danger" data-act="ln-del" data-t="learn_sections" data-id="${d.id}">Delete</button></span>` : ''}</div></form>`); },
  'ln-edit': d => { const l = d.id ? S.learn_lessons.find(x => x.id === d.id) : { section_id: d.s }; modal(d.id ? 'Edit lesson' : 'Add lesson', `<form class="form" data-form="lesson" data-id="${d.id || ''}" data-s="${l.section_id}">${field('Name', inp('title', l.title, 'text', 'required maxlength="160"'), 'full')}${field('Video link (YouTube, Vimeo or similar)', inp('video', l.video, 'url', 'placeholder="https://" maxlength="600"'), 'full')}${field('Text', `<textarea name="body" rows="12" maxlength="60000">${esc(l.body || '')}</textarea>`, 'full')}<p class="muted small full" style="margin:0"># starts a heading, - starts a list, **two stars** make bold.</p><div class="full row between"><button class="btn pri">Save</button>${d.id ? `<span class="row"><button type="button" class="btn sm" data-act="ln-move" data-t="learn_lessons" data-id="${d.id}" data-d="-1">Move up</button><button type="button" class="btn sm" data-act="ln-move" data-t="learn_lessons" data-id="${d.id}" data-d="1">Move down</button><button type="button" class="btn sm danger" data-act="ln-del" data-t="learn_lessons" data-id="${d.id}">Delete</button></span>` : ''}</div></form>`); },
  'ln-move': d => guard(async () => { const x = S[d.t].find(y => y.id === d.id), l = d.t === 'learn_sections' ? lnSubs(x.parent_id || null) : lnIn(x.section_id), i = l.indexOf(x), j = i + Number(d.d); if (!l[j]) return toast(Number(d.d) < 0 ? 'Already first' : 'Already last');
    l.splice(i, 1); l.splice(j, 0, x); for (const [n, y] of l.entries()) if (y.sort !== n) await DB.update(d.t, y.id, { sort: n }); await refresh([d.t]); toast(`Now ${j + 1} of ${l.length}`); }),
  'ln-del': d => { const sec = d.t === 'learn_sections', x = S[d.t].find(y => y.id === d.id); if (sec && (lnSubs(x.id).length || lnIn(x.id).length)) return toast('Move or delete what is inside it first, or hide it instead');
    if (!confirm(`Delete "${x.title}"? This can't be undone. Hide keeps it.`)) return; guard(async () => { await DB.del(d.t, d.id); closeModal(); const up = sec ? x.parent_id : x.section_id; await load([d.t]); swapTo('#/learn' + (up ? '/' + up : '')); draw(); toast('Deleted'); }); },
});
const obsPics = f => { const e = f.querySelector('.obs-p'), L = f._pics || []; if (e) e.innerHTML = L.map((x, n) => `<div><img src="${x.url}" alt="Photo ${n + 1}"><button type="button" class="btn sm" data-act="obs-picdel" data-n="${n}" aria-label="Take out photo ${n + 1}">✕</button></div>`).join(''); const b = f.querySelector('[data-act=obs-pic]'); if (b) b.disabled = L.length >= 6; };
FORMS.obs = async (f, v) => {
  const id = f.dataset.id, a = { act: 'add', id, text: v.text, share: !!v.share, key: f.dataset.key }, pics = f._pics || []; let send = a;
  if (pics.length) { send = new FormData(); for (const k in a) send.append(k, a[k]); pics.forEach((x, n) => send.append('photo', x.blob, `photo-${n + 1}.jpg`)); toast(pics.length > 1 ? 'Sending the photos…' : 'Sending the photo…'); }
  const r = await (pics.length ? Back.uploading(DB.fn('observations', send)) : DB.fn('observations', send)); if (!r.ok) throw new Error(r.error);
  const o = OBS[id] || {}; OBS[id] = { ...o, ok: true, linked: true, error: '', busy: false, t: Date.now(), list: [r.item, ...(o.list || []).filter(x => x.id !== r.item.id)] };
  closeModal(); obsShow(id); toast(r.auto ? 'Saved. EFC publishes observations by itself, so parents can see it.' : r.item.shared ? 'Saved and shared with parents' : 'Saved for staff only');
};
const lnEnd = l => l.length ? Math.max(...l.map(x => x.sort)) + 1 : 0;
FORMS.lsection = async (f, v) => { const row = { title: v.title.trim(), about: blank(v.about.trim()) }, p = f.dataset.p || null; if (f.dataset.id) await DB.update('learn_sections', f.dataset.id, row); else await DB.insert('learn_sections', Object.assign(row, { parent_id: p, sort: lnEnd(lnSubs(p)), published: true })); closeModal(); await refresh(['learn_sections']); toast('Saved'); };
FORMS.lesson = async (f, v) => { const row = { title: v.title.trim(), video: https(v.video, 'video link'), body: blank(v.body.replace(/\r/g, '').trim()), updated_at: new Date().toISOString() }, s = f.dataset.s; if (f.dataset.id) await DB.update('learn_lessons', f.dataset.id, row); else await DB.insert('learn_lessons', Object.assign(row, { section_id: s, sort: lnEnd(lnIn(s)), published: true })); closeModal(); await refresh(['learn_lessons']); toast('Saved'); };
// ---------- Gradings (30 Dec 2026, Tate): before a grading, what to get done, each child's skills and who is ready ----------
// A teacher or the family sends in a video and a person marks it. Claude can suggest a mark once an owner switches that on.
// Loaded when it's first needed, like the lessons. The videos are private: links last an hour, and nothing is kept on the device.
const GD = { busy: false, err: '', el: {}, tried: {} }, GV_MAX = 50 * 1048576, GV_SAY = { ready: ['Ready', 'ok'], not_yet: ['Not yet', 'warn'] };
const gdLoad = async () => { if (GD.busy) return; GD.busy = true; GD.err = ''; try { await load(['grading_todos', 'grading_videos']); } catch (e) { GD.err = e.message; } GD.busy = false; if (['today', 'learn', 'grading'].includes(route().name)) { UI.keepScroll = true; draw(); } };
const gdHere = () => !!(S.grading_todos && S.grading_videos);
const gdEvents = () => (S.events || []).filter(e => e.kind === 'exam' && e.status !== 'done').sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
const gdSkills = g => S.skills.filter(k => k.discipline === g.discipline && k.level === g.level);
const gdTodos = id => S.grading_todos.filter(x => x.event_id === id).sort((a, b) => a.sort - b.sort || a.created_at.localeCompare(b.created_at));
const gvOld = (a, b) => a.created_at.localeCompare(b.created_at), gvWait = () => S.grading_videos.filter(v => !v.result && S._students[v.student_id]).sort(gvOld);
const gvFrom = v => v.source === 'family' ? 'the family' : staffNm2(v.sent_by), gvSkill = v => S.skills.find(k => k.id === v.skill_id), gvWhat = v => { const k = gvSkill(v); return k ? k.name : 'The whole level'; };
const gvLevel = v => `${v.discipline ? v.discipline[0].toUpperCase() + v.discipline.slice(1) + ' ' : ''}${v.level}`, gdAi = () => (setting('grading') || {}).ai === true;
const gvSee = () => may('grading.videos:read|grading.mark');
const gvRow = v => { const s = S._students[v.student_id] || {}; return `<a class="item ln-row" href="#/grading/v/${v.id}"><span class="grow"><span class="t">${esc(sname(s))}: ${esc(gvWhat(v))}</span> ${v.result ? chip(...GV_SAY[v.result]) : chip('To mark', 'warn')}<span class="s">${esc(gvLevel(v))} · from ${esc(gvFrom(v))}, ${fmtD(iso(new Date(v.created_at)))}${v.result ? ` · marked by ${esc(staffNm2(v.marked_by))}` : ''}</span></span>${icon('chev')}</a>`; };
const gdRow = e => { const es = evEntries(e.id), n = es.filter(x => x.ready_at).length; return `<a class="item ln-row" href="#/grading/${e.id}"><span class="grow"><span class="t">${esc(e.name)}</span><span class="s">${e.date ? fmtLong(e.date) : 'No date yet'}${may('events.students:read') ? ` · ${n} of ${es.length} ready` : ''}</span></span>${icon('chev')}</a>`; };
/** On a teacher's My Day and at the top of Lessons: videos waiting, then the gradings coming up. */
function gdCard() {
  if (!canOpen('grading')) return ''; if (!gdHere()) { if (!GD.err) gdLoad(); return ''; }
  const w = gvSee() ? gvWait() : [], ev = gdEvents(); if (!w.length && !ev.length) return '';
  return `<section class="card" style="margin-bottom:14px"><div class="row between"><h2 style="margin:0">Gradings</h2><a class="see-all" href="#/grading">See all ›</a></div><div class="list">${w.length ? `<a class="item ln-row" href="#/grading/videos"><span class="grow"><span class="t">Videos to mark</span></span>${chip(String(w.length), 'warn')}${icon('chev')}</a>` : ''}${ev.slice(0, 3).map(gdRow).join('')}</div></section>`;
}
SCREENS.grading = (a, b) => {
  if (!gdHere()) { if (GD.err) return head('Gradings', '') + '<div class="card"><p>The gradings didn\'t load. Check your connection and try again.</p><button class="btn" data-act="gd-retry">Try again</button></div>'; gdLoad(); return head('Gradings', '') + '<div class="card"><p class="muted" style="margin:0">Opening the gradings…</p></div>'; }
  if (a === 'videos' || a === 'v') { if (!gvSee()) return head('No access', '') + `<div class="card"><p class="muted" style="margin:0">${NO_PERM}</p></div>`; return a === 'v' ? gvPage(b) : gvList(); }
  return a ? gdSheet(a) : gdHome();
};
function gdHome() {
  const ev = gdEvents(), w = gvSee() ? gvWait().length : 0;
  return head('Gradings', 'What to get done, and who is ready.', gvSee() ? `<a class="btn ${w ? 'pri' : ''}" href="#/grading/videos">Videos${w ? ` to mark (${w})` : ''}</a>` : '') +
    `<div class="card">${ev.length ? `<div class="list">${ev.map(gdRow).join('')}</div>` : emptyCard('check', 'No gradings coming up', canOpen('events') ? 'Add one in <a href="#/events">Shows &amp; exams</a>: choose Exam, then add its levels and students.' : 'They show here once they are added.')}</div>`;
}
function gdSheet(id) {
  const e = (S.events || []).find(x => x.id === id && x.kind === 'exam'); if (!e) return gone('Grading', '#/grading', 'All gradings');
  const has = starSet(), es = may('events.students:read') ? evEntries(id) : [], prep = may('grading.prep:read'), td = prep ? gdTodos(id) : [], edit = may('grading.prep'), last = edit && !td.length && gdLast(id);
  const todo = x => `<div class="item"><input type="checkbox" class="gd-c" id="gt-${x.id}" data-act="gt-tick" data-id="${x.id}" ${x.done_at ? 'checked' : ''} ${edit ? '' : 'disabled'}><label class="grow" for="gt-${x.id}"><span class="t">${esc(x.title)}</span>${x.done_at ? `<span class="s">${esc(staffNm2(x.done_by))}, ${fmtD(iso(new Date(x.done_at)))}</span>` : ''}</label>${edit ? `<button class="btn sm" data-act="gt-del" data-id="${x.id}" aria-label="Remove ${esc(x.title)}">Remove</button>` : ''}</div>`;
  const child = (en, g, ks) => { const s = S._students[en.student_id]; if (!s) return ''; const vs = gvSee() ? S.grading_videos.filter(v => v.student_id === s.id && v.event_id === id).sort((a, b) => gvOld(b, a)) : [], wait = vs.filter(v => !v.result).length;
    return tickFold('gd-' + en.id, esc(sname(s)), `<span class="tkf-s">${en.ready_at ? chip('Ready', 'ok') : chip('Not ready yet')}${wait ? ' ' + chip(wait === 1 ? 'Video to mark' : `${wait} videos to mark`, 'warn') : ''}</span>`, doneOf(s.id, ks, has), ks.length, () =>
      `<label class="check gd-r"><input type="checkbox" class="gd-c" id="gr-${en.id}" data-act="gd-ready" data-id="${en.id}" ${en.ready_at ? 'checked' : ''} ${may('events.students') ? '' : 'disabled'}><span><b>Ready for the grading</b>${en.ready_at ? `<span class="s muted small"> ${esc(staffNm2(en.ready_by))}, ${fmtD(iso(new Date(en.ready_at)))}</span>` : ''}</span></label>${ks.length ? tickList(s, ks, has) : `<p class="muted small">This level has no skills list yet.${may('progress.levels') ? ' Add it in <a href="#/progress">Progress</a>.' : ''}</p>`}
      ${vs.length ? `<h3 class="tk-h">Videos</h3><div class="list">${vs.map(gvRow).join('')}</div>` : ''}${may('grading.videos') ? `<div class="row tkf-end">${s.media_ok === false ? `<span class="muted small">${chip('No photos', 'warn')} The parent said no to photos, so ${esc(s.first)} can't be filmed.</span>` : `<button class="btn sm" data-act="gv-new" data-id="${en.id}">${icon('plus')} Send in a video</button>`}</div>` : ''}`); };
  const groups = evGroups(id).map(g => { const ks = gdSkills(g), l = es.filter(x => x.group_id === g.id).sort((a, b) => sname(S._students[a.student_id]).localeCompare(sname(S._students[b.student_id])));
    return `<section class="card tkc"><div class="row between"><h2 style="margin:0">${esc(g.name)}</h2><span class="muted small">${l.filter(x => x.ready_at).length} of ${l.length} ready</span></div>${l.map(en => child(en, g, ks)).join('') || '<p class="empty">No students in this level yet.</p>'}</section>`; }).join('');
  return head(esc(e.name), e.date ? fmtLong(e.date) : 'No date yet', `<a class="btn" href="#/grading">All gradings</a>${canOpen('events') ? `<a class="btn" href="#/events/${id}">Students and results</a>` : ''}`) +
    `<div class="grid two">${prep ? `<section class="card"><div class="row between"><h2 style="margin:0">To get done</h2>${td.length ? `<span class="muted small">${td.filter(x => x.done_at).length} of ${td.length} done</span>` : ''}</div>${td.length ? `<div class="list">${td.map(todo).join('')}</div>` : `<p class="muted small">Nothing on the list yet.</p>${last ? `<button class="btn sm" data-act="gt-copy" data-id="${id}">Copy the list from ${esc(last.name)}</button>` : ''}`}
      ${edit ? `<form class="row gd-add" data-form="gtodo" data-id="${id}"><input name="title" id="gtNew" required maxlength="200" placeholder="Add something to do" aria-label="Add something to do" autocomplete="off"><button class="btn">Add</button></form>` : ''}</section>` : ''}
    ${may('events.students:read') ? `<div class="stack">${groups || `<section class="card">${emptyCard('events', 'No levels yet', 'Add the levels and students in Shows &amp; exams.')}</section>`}</div>` : ''}</div>`;
}
const gdLast = id => (S.events || []).filter(e => e.id !== id && gdTodos(e.id).length).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
function gvList() {
  const w = gvWait(), done = S.grading_videos.filter(v => v.result && S._students[v.student_id]).sort((a, b) => (b.marked_at || '').localeCompare(a.marked_at || '')).slice(0, 40), on = gdAi();
  return head('Videos to mark', 'Watch it, then say if they are ready.', '<a class="btn" href="#/grading">All gradings</a>') +
    `<section class="card">${w.length ? `<div class="list">${w.map(gvRow).join('')}</div>` : emptyCard('check', 'Nothing to mark')}</section>
    ${done.length ? `<section class="card" style="margin-top:14px"><h2>Marked</h2><div class="list">${done.map(gvRow).join('')}</div></section>` : ''}
    ${isOwner() ? `<section class="card" style="margin-top:14px"><h2>Suggestions from Claude</h2><p class="small" style="margin-top:0">When a teacher asks, up to 12 still pictures from the video go to Anthropic, the company that makes Claude, with the level and its skills. The child's name isn't sent, but they can be seen in the pictures. Claude suggests a mark and a teacher decides.</p><div class="row">${chip(on ? 'Switched on' : 'Switched off', on ? 'ok' : '')}<button class="btn sm" data-act="gv-aion">${on ? 'Switch off' : 'Switch on'}</button></div></section>` : ''}`;
}
const GV_SEEN = { yes: ['Yes', 'ok'], partly: ['Partly', 'warn'], no: ['Not yet', 'warn'], cant_tell: ["Can't tell", ''] };
function gvPage(id) {
  const v = S.grading_videos.find(x => x.id === id); if (!v) return gone('Video', '#/grading/videos', 'Videos to mark');
  const s = S._students[v.student_id] || {}, mark = may('grading.mark'), ks = v.skill_id ? [gvSkill(v)].filter(Boolean) : gdSkills(v), has = starSet(), a = v.ai, en = gvEntry(v), fams = v.source === 'family', next = gvWait().find(x => x.id !== id);
  // what's typed or picked stays when a skill is ticked beside it
  const cur = $(`[data-form=gmark][data-id="${id}"]`), pick = cur && cur.result.value || v.result, words = cur ? cur.feedback.value : v.feedback || '';
  const claude = !mark || (!a && (DB.demo || !gdAi() || s.media_ok === false)) ? '' : `<section class="card"><h2>Claude's suggestion</h2>${a ? `<p style="margin:0 0 8px"><b>${a.looks === 'unsure' ? 'Not sure' : GV_SAY[a.looks][0]}.</b> ${esc(a.feedback)}</p>${(a.skills || []).length ? `<div class="list">${a.skills.map(k => `<div class="item"><div class="grow"><div class="t">${esc(k.name)}</div>${k.note ? `<div class="s">${esc(k.note)}</div>` : ''}</div>${chip(...(GV_SEEN[k.seen] || GV_SEEN.cant_tell))}</div>`).join('')}</div>` : ''}<p class="muted small">From ${a.shots || 12} still pictures. It can't see the movement or hear the music.</p><button class="btn sm" data-act="gv-use" data-id="${id}">Use these words</button>`
    : `<p class="muted small" style="margin-top:0">Sends still pictures from this video to Claude, without ${esc(s.first)}'s name.</p><button class="btn sm" data-act="gv-ai" data-id="${id}">Ask Claude</button>`}</section>`;
  const mine = v.sent_by === S.me.id && !v.result && may('grading.videos');
  return head(`${esc(sname(s))}: ${esc(gvWhat(v))}`, `${esc(gvLevel(v))} · from ${esc(gvFrom(v))}, ${fmtD(iso(new Date(v.created_at)))}`, `<a class="btn" href="#/grading/videos">All videos</a>${v.event_id ? `<a class="btn" href="#/grading/${v.event_id}">The grading</a>` : ''}`) +
    `<div class="grid two gv"><div class="stack"><section class="card"><div class="ln-vid gv-box" data-gv="${esc(v.path)}"><p class="muted small">Opening the video…</p></div>${v.note ? `<p style="margin:0;white-space:pre-wrap"><b>Note:</b> ${esc(v.note)}</p>` : ''}${mark || mine ? `<div class="row tkf-end"><button class="btn sm danger" data-act="gv-del" data-id="${id}">Delete video</button></div>` : ''}</section>${claude}</div>
    <div class="stack"><section class="card">${mark ? `<h2>${v.result ? 'Marked' : 'Mark it'}</h2>${v.result ? `<p class="small muted" style="margin-top:0">By ${esc(staffNm2(v.marked_by))}, ${fmtD(iso(new Date(v.marked_at)))}. You can change it.</p>` : ''}<form class="form" data-form="gmark" data-id="${id}">
      <fieldset class="full gv-res"><legend>Are they ready?</legend>${Object.entries(GV_SAY).map(([k, [l]]) => `<label class="check"><input type="radio" name="result" value="${k}" required ${pick === k ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
      ${field(fams ? 'Feedback (the family sees this)' : 'Feedback (staff only)', `<textarea name="feedback" id="gvFb" rows="4" maxlength="2000">${esc(words)}</textarea>`, 'full')}
      ${v.skill_id && ks.length && may('progress.stars') && !has.has(s.id + ':' + v.skill_id) ? `<label class="check full"><input type="checkbox" name="star" checked> If ready, tick off this skill for ${esc(s.first)}</label>` : ''}${!v.skill_id && en && !en.ready_at && may('events.students') ? `<label class="check full"><input type="checkbox" name="ready" checked> If ready, tick ${esc(s.first)} as ready for the grading</label>` : ''}
      <div class="full row"><button class="btn pri">Save</button>${v.result && next ? `<a class="btn" href="#/grading/v/${next.id}">Next video</a>` : ''}</div></form>`
      : `<h2>${v.result ? 'Marked' : 'Waiting to be marked'}</h2>${v.result ? `<p>${chip(...GV_SAY[v.result])} by ${esc(staffNm2(v.marked_by))}</p>${v.feedback ? `<p style="white-space:pre-wrap;margin:0">${esc(v.feedback)}</p>` : ''}` : ''}`}</section>
    ${ks.length ? `<section class="card tkc"><h2>Skills</h2>${tickList(s, ks, has)}</section>` : ''}</div></div>`;
}
const gvEntry = v => v.event_id && evEntries(v.event_id).find(x => x.student_id === v.student_id && ((S.event_groups || []).find(g => g.id === x.group_id) || {}).level === v.level);
/** Puts the player in its box. The same player is kept while the page redraws, so ticking a skill doesn't start the video again. */
async function gvPlay() {
  const box = document.querySelector('[data-gv]'), p = box && box.dataset.gv;
  for (const k in GD.el) if (k !== p) { GD.el[k].pause(); GD.el[k].removeAttribute('src'); delete GD.el[k]; }
  if (!box || box.dataset.on) return; box.dataset.on = 1;
  try {
    let v = GD.el[p]; if (!v) { const src = await DB.gradeUrl(p); v = GD.el[p] || document.createElement('video'); if (!GD.el[p]) { Object.assign(v, { controls: true, playsInline: true, preload: 'metadata', crossOrigin: 'anonymous', src }); GD.el[p] = v; } }
    v.onerror = () => { delete GD.el[p]; box.innerHTML = '<p>This device can\'t play it. Phone videos sometimes only open on an iPhone, iPad or Mac.</p>'; }; if (box.isConnected) box.replaceChildren(v);
  } catch (e) { console.error('grading video', e); box.innerHTML = '<p>The video didn\'t open. It may have been deleted, or the connection dropped.</p>'; }
}
/** Up to 12 small pictures, evenly spaced, taken on this device. */
async function gvShots(src) {
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' }), wait = (ev, go) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('this video took too long to open')), 20000), off = f => x => { clearTimeout(t); f(x); }; v.addEventListener(ev, off(res), { once: true }); v.addEventListener('error', off(() => rej(new Error('this device can\'t read the video'))), { once: true }); go(); });
  await wait('loadeddata', () => { v.src = src; v.load(); }); let len = v.duration;
  if (!isFinite(len)) { await wait('seeked', () => { v.currentTime = 1e6; }); len = v.currentTime; } // some recordings don't say how long they are
  const n = Math.max(1, Math.min(12, Math.round(len * 2))), k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'), out = []; c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  for (let i = 0; i < n; i++) { await wait('seeked', () => { v.currentTime = Math.max(0.01, len * (i + 0.5) / n); }); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); out.push(c.toDataURL('image/jpeg', 0.7).split(',')[1]); }
  v.removeAttribute('src'); return out;
}
const gvLen = file => new Promise(res => { const v = document.createElement('video'), u = URL.createObjectURL(file), end = n => { clearTimeout(t); URL.revokeObjectURL(u); res(n); }, t = setTimeout(() => end(null), 4000); v.preload = 'metadata'; v.onloadedmetadata = () => end(isFinite(v.duration) ? Math.min(7200, Math.round(v.duration)) : null); v.onerror = () => end(null); v.src = u; });
Object.assign(ACT, {
  'gd-retry': () => gdLoad(),
  'gt-tick': (d, el) => guard(async () => { try { await DB.update('grading_todos', d.id, { done_at: el.checked ? new Date().toISOString() : null, done_by: el.checked ? S.me.id : null }); } finally { await refresh(['grading_todos']); } }),
  'gt-del': d => { if (!confirm('Remove this from the list?')) return; guard(async () => { await DB.del('grading_todos', d.id); await refresh(['grading_todos']); }); },
  'gt-copy': d => guard(async () => { const l = gdLast(d.id); if (!l) return; await DB.insert('grading_todos', gdTodos(l.id).map((x, i) => ({ event_id: d.id, title: x.title, sort: i }))); await refresh(['grading_todos']); }, 'Copied, with nothing ticked'),
  'gd-ready': (d, el) => guard(async () => { try { await DB.update('event_entries', d.id, { ready_at: el.checked ? new Date().toISOString() : null, ready_by: el.checked ? S.me.id : null }); } finally { await refresh(['event_entries']); } }),
  'gv-new': d => { const en = S.event_entries.find(x => x.id === d.id), g = S.event_groups.find(x => x.id === en.group_id), s = S._students[en.student_id]; modal(`Video of ${s.first}`, `<form class="form" data-form="gvideo" data-id="${d.id}">${field('Video (up to 50 MB, about a minute)', '<input type="file" name="video" accept="video/*" required>', 'full')}${field('What it shows', `<select name="skill"><option value="">The whole level</option>${gdSkills(g).map(k => opt(k.id, k.name)).join('')}</select>`, 'full')}${field('Anything the person marking should know?', inp('note', '', 'text', 'maxlength="500"'), 'full')}<p class="muted small full" style="margin:0">Only staff who can see grading videos can open it. Try to keep other children out of the shot.</p><div class="full"><button class="btn pri">Send it in</button></div></form>`); },
  'gv-use': d => { const v = S.grading_videos.find(x => x.id === d.id), t = $('#gvFb'); if (!v || !v.ai || !t) return; t.value = v.ai.feedback; t.focus(); },
  'gv-ai': (d, b) => guard(async () => { const v = S.grading_videos.find(x => x.id === d.id); if (GD.asking) return; GD.asking = true; b.disabled = true; b.textContent = 'Claude is looking…';
    try { const r = await DB.fn('ai', { act: 'grading', id: v.id, shots: await gvShots(await DB.gradeUrl(v.path)) }); if (!r.ok) throw new Error(r.error); audit('grading_ai', { video: v.id }); v.ai = r.ai; UI.keepScroll = true; draw(); }
    finally { GD.asking = false; if (b.isConnected) { b.disabled = false; b.textContent = 'Ask Claude'; } } }),
  'gv-aion': () => { if (!isOwner()) return toast(NO_PERM); const on = !gdAi(); if (on && !confirm('Still pictures of children will go to Anthropic when a teacher asks Claude about a video. Switch it on?')) return;
    guard(async () => { await DB.upsert('settings', { key: 'grading', value: Object.assign({}, setting('grading'), { ai: on }) }, 'key'); audit('grading_ai_switch', { on }); await refresh(['settings']); }, on ? 'Switched on' : 'Switched off'); },
  'gv-del': d => { const v = S.grading_videos.find(x => x.id === d.id); if (!v || !confirm('Delete this video? This can\'t be undone.')) return; guard(async () => { await DB.gradeDel(v.path); await DB.del('grading_videos', v.id); audit('grading_video_deleted', { video: v.id }); await load(['grading_videos']); swapTo('#/grading/videos'); draw(); }, 'Deleted'); },
});
FORMS.gtodo = async (f, v) => { const t = v.title.trim(); if (!t) return; await DB.insert('grading_todos', { event_id: f.dataset.id, title: t, sort: gdTodos(f.dataset.id).reduce((n, x) => Math.max(n, x.sort + 1), 0) }); await refresh(['grading_todos']); const i = $('#gtNew'); if (i) i.focus(); };
FORMS.gvideo = async (f, v) => {
  const en = S.event_entries.find(x => x.id === f.dataset.id), g = S.event_groups.find(x => x.id === en.group_id), file = f.video.files[0], kind = UX.video(file);
  if (!kind) throw new Error('that file isn\'t a video the hub can play. Use an MP4 or a phone video.'); if (file.size > GV_MAX) throw new Error('that video is over 50 MB. Trim it, or film it in a lower quality.');
  const id = crypto.randomUUID(), path = `${en.student_id}/${id}.${kind.ext}`, seconds = await gvLen(file), b = f.querySelector('.btn.pri'); b.textContent = 'Sending… keep the hub open';
  try { await Back.uploading(DB.gradeUp(path, new Blob([file], { type: kind.type }))); } finally { b.textContent = 'Send it in'; }
  try { await DB.insert('grading_videos', { id, student_id: en.student_id, event_id: en.event_id, skill_id: blank(v.skill), discipline: g.discipline || '', level: g.level || g.name, path, seconds, note: blank(v.note.trim()), sent_by: S.me.id, source: 'staff', uploaded: true }); } catch (e) { DB.gradeDel(path).catch(() => {}); throw e; }
  closeModal(); await refresh(['grading_videos']); toast('Sent in to be marked');
};
FORMS.gmark = async (f, d) => {
  const v = S.grading_videos.find(x => x.id === f.dataset.id), ready = d.result === 'ready', en = gvEntry(v), k = v.skill_id, has = x => x.student_id === v.student_id && x.skill_id === k;
  await DB.update('grading_videos', v.id, { result: d.result, feedback: blank(d.feedback.trim()), marked_by: S.me.id, marked_at: new Date().toISOString() });
  if (ready && d.ready && en && !en.ready_at) await DB.update('event_entries', en.id, { ready_at: new Date().toISOString(), ready_by: S.me.id });
  if (ready && d.star && k && !S.student_skills.some(has)) { await DB.insert('student_skills', { student_id: v.student_id, skill_id: k, by: S.me.id, achieved_on: today() }); await load(['student_skills']); await levelDone(v.student_id, k); }
  audit('grading_marked', { video: v.id, result: d.result }); await refresh(['grading_videos', 'event_entries']); toast('Saved');
};
window.HUB = { S, load, sweep, draw };
start();
})();
