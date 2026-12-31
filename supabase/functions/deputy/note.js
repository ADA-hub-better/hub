// The words on a shift. The hub shows the same ones before it is sent: everything between the two marks is also in site/app.js, and a test keeps them the same.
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
export { noteEvent, shiftNote };
