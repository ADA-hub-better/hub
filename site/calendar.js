// The yearly calendar, drawn the same way for staff (app.js, #/calendar) and for families (/calendar/).
// An item: { id, kind, title, from, to, days?, start, end, times, place, ages, blurb, url, book, full, cancelled, pub }. Months are cards: the days, then what's on.
window.Cal = (function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), p2 = n => String(n).padStart(2, '0');
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }, iso = d => d.toISOString().slice(0, 10), add = (s, n) => iso(new Date(at(s).getTime() + n * 864e5));
  const dow = s => (at(s).getUTCDay() + 6) % 7, num = s => +s.slice(8), mon = s => MON[+s.slice(5, 7) - 1];
  // group: what it's called on the filter, then the kinds in it. The first group on a day gives the day its colour.
  const GROUPS = { shows: 'Shows and exams', camps: 'Camps, workshops and parties', studio: 'Studio dates', staff: 'Staff only', closed: 'Studio closed', school: 'School holidays', holiday: 'Public holidays' };
  const KINDS = { concert: ['shows', 'Concert'], exam: ['shows', 'Exam'], competition: ['shows', 'Competition'], demo: ['shows', 'Demo day'], rehearsal: ['shows', 'Rehearsal'], camp: ['camps', 'Holiday camp'], workshop: ['camps', 'Workshop'], party: ['camps', 'Party'], pno: ['camps', "Parents' Night Out"],
    studio: ['studio', 'Studio date'], watch: ['studio', 'Watch week'], dress: ['studio', 'Dress-up'], deadline: ['studio', 'Due date'], other: ['studio', 'Event'], staff: ['staff', 'Staff only'], birthday: ['staff', 'Birthday party'], closed: ['closed', 'Studio closed'], school: ['school', 'School holidays'], holiday: ['holiday', 'Public holiday'] };
  const kind = i => KINDS[i.kind] || KINDS.other, group = i => kind(i)[0], ORDER = Object.keys(GROUPS), behind = i => ['school', 'holiday'].includes(group(i));
  const on = (i, d) => d >= i.from && d <= i.to && (!i.days || i.days.length < 2 || i.days.includes(d));
  const time = t => { let [h, m] = t.split(':').map(Number); const a = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (m ? ':' + p2(m) : '') + a; };
  const times = i => i.start ? time(i.start) + (i.end ? ' to ' + time(i.end) : '') : i.times || '';
  const short = d => `${DAY[dow(d)].slice(0, 3)} ${num(d)} ${mon(d).slice(0, 3)}`, long = d => `${DAY[dow(d)]} ${num(d)} ${mon(d)} ${d.slice(0, 4)}`;
  // days in a row become one range: "Mon 12 to Wed 14 Apr, Mon 19 Apr"
  const runs = i => { if (!i.days || i.days.length < 2) return [[i.from, i.to]]; const out = []; i.days.forEach(d => { const l = out[out.length - 1]; if (l && add(l[1], 1) === d) l[1] = d; else out.push([d, d]); }); return out; };
  const when = i => i.from === i.to ? long(i.from) : runs(i).map(([a, b]) => a === b ? short(a) : `${short(a)} to ${short(b)}`).join(', ') + ' ' + i.to.slice(0, 4);
  const inMonth = (i, m) => i.from.slice(0, 7) <= m && i.to.slice(0, 7) >= m && (!i.days || i.days.length < 2 || i.days.some(d => d.slice(0, 7) === m));
  // the dates beside an item in one month's list: "12", "12–23", "27–8 Oct"
  const label = (i, m) => { const a = i.from.slice(0, 7) === m ? num(i.from) : `${num(i.from)} ${mon(i.from).slice(0, 3)}`; return i.from === i.to ? a : `${a}–${i.to.slice(0, 7) === m ? num(i.to) : num(i.to) + ' ' + mon(i.to).slice(0, 3)}`; };
  const sort = l => l.slice().sort((a, b) => a.from.localeCompare(b.from) || (a.start || '').localeCompare(b.start || '') || a.title.localeCompare(b.title));

  /** One month. o: { today, all (every day can be tapped), flash (ids that just changed), tag (extra words after a title) } */
  function month(m, items, o) {
    const first = m + '-01', len = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), here = sort(items.filter(i => inMonth(i, m))), top = d => here.filter(i => !i.cancelled && !behind(i) && on(i, d)).sort((a, b) => ORDER.indexOf(group(a)) - ORDER.indexOf(group(b)));
    let cells = '<i></i>'.repeat(dow(first));
    for (let n = 1; n <= len; n++) {
      const d = m + '-' + p2(n), all = here.filter(i => on(i, d)), t = top(d), a = t[0], back = all.filter(behind), sch = back.some(i => group(i) === 'school'), hol = back.some(i => group(i) === 'holiday');
      const joins = (x, edge) => a && n > 0 && !edge && top(x)[0] === a, c = [a ? 'g-' + group(a) : '', a && joins(add(d, -1), n === 1 || dow(d) === 0) ? 'jl' : '', a && joins(add(d, 1), n === len || dow(d) === 6) ? 'jr' : '', sch ? 'sch' : '', hol ? 'hol' : '', d === o.today ? 'now' : '', d < o.today ? 'was' : ''].filter(Boolean).join(' ');
      const more = t.length > 1 ? `<u class="g-${group(t.find(x => group(x) !== group(a)) || t[1])}"></u>` : '', name = `${short(d)}${d === o.today ? ', today' : ''}${all.length ? ': ' + all.map(i => i.title + (i.cancelled ? ' (cancelled)' : '')).join(', ') : ''}`;
      cells += `<span class="c ${c}">${all.length || o.all ? `<button type="button" data-act="cal-day" data-d="${d}" aria-label="${esc(name)}">${n}</button>` : `<b>${n}</b>`}${more}</span>`;
    }
    const line = i => `<li><button type="button" class="ln g-${group(i)} ${i.cancelled ? 'off' : ''} ${i.to < o.today ? 'was' : ''} ${(o.flash || []).includes(i.id) ? 'new' : ''}" data-act="cal-open" data-id="${esc(i.id)}"><span class="dt">${label(i, m)}</span><span class="nm">${esc(i.title)}${i.cancelled ? ' <em>Cancelled</em>' : i.full ? ' <em>Full</em>' : ''}</span>${o.tag ? o.tag(i) : ''}</button></li>`;
    return `<section class="cal-m ${m === o.today.slice(0, 7) ? 'this' : ''}" id="m-${m}" aria-label="${mon(first)} ${m.slice(0, 4)}"><h2>${mon(first)}</h2><div class="cal-g"><div class="hd" aria-hidden="true">${DAY.map(x => `<span>${x[0]}</span>`).join('')}</div>${cells}</div>${here.length ? `<ul>${here.map(line).join('')}</ul>` : ''}</section>`;
  }
  const year = (y, items, o) => MON.map((_, i) => y + '-' + p2(i + 1)).filter(m => !o.from || m >= o.from).map(m => month(m, items, o)).join('');
  /** The filter is the colour key too. off: groups switched off. */
  const key = (items, off) => { const has = ORDER.filter(g => items.some(i => group(i) === g)); return has.length < 2 ? '' : `<div class="cal-k" role="group" aria-label="Show or hide">${has.map(g => `<button type="button" data-act="cal-layer" data-v="${g}" aria-pressed="${!off.includes(g)}"><i class="g-${g}"></i>${GROUPS[g]}</button>`).join('')}</div>`; };
  const facts = i => [['When', when(i)], ['Time', times(i)], ['Where', i.place], ['For', i.ages]].filter(x => x[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');

  // a calendar file for the phone: one entry for each run of days, in Sydney time
  const ics = i => { const t = s => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), z = s => s.replace(/-/g, ''), fold = l => l.replace(/(.{60})(?=.)/gu, '$1\r\n ');
    const each = i.start ? (i.days && i.days.length > 1 ? i.days : Array.from({ length: Math.round((at(i.to) - at(i.from)) / 864e5) + 1 }, (_, n) => add(i.from, n))).map(d => [d, d]) : runs(i);
    const ev = each.map(([a, b], n) => { const [h, m] = (i.start || '0:0').split(':').map(Number), end = i.end || p2(Math.min(h + 1, 23)) + ':' + p2(m);
      return ['BEGIN:VEVENT', `UID:${i.id}-${n}@hub.ascendance-online.com`, 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), ...(i.start ? [`DTSTART;TZID=Australia/Sydney:${z(a)}T${i.start.replace(':', '')}00`, `DTEND;TZID=Australia/Sydney:${z(b)}T${end.replace(':', '')}00`] : [`DTSTART;VALUE=DATE:${z(a)}`, `DTEND;VALUE=DATE:${z(add(b, 1))}`]), 'SUMMARY:' + t(i.title), i.blurb && 'DESCRIPTION:' + t(i.blurb), i.place && 'LOCATION:' + t(i.place), 'END:VEVENT']; });
    // when clocks change, for calendars that need to be told
    const tz = 'BEGIN:VTIMEZONE,TZID:Australia/Sydney,BEGIN:STANDARD,DTSTART:20080406T030000,RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU,TZOFFSETFROM:+1100,TZOFFSETTO:+1000,TZNAME:AEST,END:STANDARD,BEGIN:DAYLIGHT,DTSTART:20081005T020000,RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU,TZOFFSETFROM:+1000,TZOFFSETTO:+1100,TZNAME:AEDT,END:DAYLIGHT,END:VTIMEZONE'.split(',');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ascendance Academy//Calendar//EN', ...tz, ...ev.flat(), 'END:VCALENDAR'].filter(Boolean).map(fold).join('\r\n') + '\r\n'; };
  return { esc, GROUPS, KINDS, group, kindName: i => kind(i)[1], on, add, short, long, when, times, month, year, key, facts, ics, sort, runs, mon };
})();
