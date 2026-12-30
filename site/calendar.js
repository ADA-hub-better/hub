// The yearly calendar, drawn the same way for staff (app.js, #/calendar) and for families (/calendar/).
// An item: { id, kind, title, from, to, days?, start, end, times, place, ages, blurb, url, book, full, left, price, photo, includes, bring, cancelled, pub }.
// Three views, as in AMA OS: a list by month (each page draws its own), one month as a grid, and the year with a coloured card for each month.
window.Cal = (function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), p2 = n => String(n).padStart(2, '0');
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }, iso = d => d.toISOString().slice(0, 10), add = (s, n) => iso(new Date(at(s).getTime() + n * 864e5));
  const dow = s => (at(s).getUTCDay() + 6) % 7, num = s => +s.slice(8), mon = s => MON[+s.slice(5, 7) - 1];
  // group: what it's called on the filter, then the kinds in it. The first group on a day gives the day its colour.
  const GROUPS = { shows: 'Shows and exams', camps: 'Camps, workshops and parties', studio: 'Studio dates', staff: 'Staff only', closed: 'Studio closed', school: 'School holidays', holiday: 'Public holidays' };
  const KINDS = { concert: ['shows', 'Concert'], exam: ['shows', 'Exam'], competition: ['shows', 'Competition'], demo: ['shows', 'Demo day'], rehearsal: ['shows', 'Rehearsal'], camp: ['camps', 'Holiday camp'], workshop: ['camps', 'Workshop'], party: ['camps', 'Party'], pno: ['camps', "Parents' Night Out"],
    studio: ['studio', 'Studio date'], watch: ['studio', 'Watch week'], dress: ['studio', 'Dress-up'], deadline: ['studio', 'Due date'], other: ['studio', 'Event'], staff: ['staff', 'Staff only'], birthday: ['staff', 'Birthday party'], closed: ['closed', 'Studio closed'], school: ['school', 'School holidays'], holiday: ['holiday', 'Public holiday'], theme: ['theme', 'Monthly theme'] };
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

  // a colour for each month, gold in January round to midnight purple in December; the second value is for words on it
  const TONE = [['#f5b301', '#2b1d00'], ['#c2410c', '#fff'], ['#b8323a', '#fff'], ['#d0257d', '#fff'], ['#a62a8f', '#fff'], ['#7e54c6', '#fff'], ['#5f3aa6', '#fff'], ['#3b4cb8', '#fff'], ['#0a6c9c', '#fff'], ['#0b7a75', '#fff'], ['#2f7d46', '#fff'], ['#2a1a4f', '#fff']];
  const tone = m => TONE[+m.slice(5, 7) - 1], next = (m, n) => { const x = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return Math.floor(x / 12) + '-' + p2(x % 12 + 1); }, months = (a, b) => { const out = []; for (let m = a; m <= b && out.length < 60; m = next(m, 1)) out.push(m); return out; };
  const theme = (m, items) => (items.find(i => i.kind === 'theme' && i.from.slice(0, 7) === m) || {}).title || '', real = l => l.filter(i => i.kind !== 'theme');
  const bar = m => `<i class="tone" style="background:${tone(m)[0]}"></i>`, note = i => i.cancelled ? ' <em>Cancelled</em>' : i.full ? ' <em>Full</em>' : '';

  /** One month as a grid. o: { today, flash (ids that just changed), add (staff: tap a day to add to it) } */
  function month(m, items, o) {
    const len = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), here = sort(real(items).filter(i => inMonth(i, m))).sort((a, b) => ORDER.indexOf(group(b)) - ORDER.indexOf(group(a))); let cells = '<div class="cell x"></div>'.repeat(dow(m + '-01'));
    for (let n = 1; n <= len; n++) {
      const d = m + '-' + p2(n), l = here.filter(i => on(i, d));
      cells += `<div class="cell ${d === o.today ? 'today' : ''} ${d < o.today ? 'was' : ''} ${l.length ? 'has' : ''}"><div class="n">${o.add ? `<button type="button" data-act="cal-day" data-d="${d}" aria-label="${esc(short(d))}: see or add"><span class="wd">${DAY[dow(d)].slice(0, 3)} </span>${n}</button>` : `<span class="wd">${DAY[dow(d)].slice(0, 3)} </span>${n}`}</div>${l.map(i => `<button type="button" class="pill g-${group(i)} ${i.cancelled ? 'off' : ''} ${(o.flash || []).includes(i.id) ? 'new' : ''}" data-act="cal-open" data-id="${esc(i.id)}" title="${esc(i.title)}">${i.start ? `<b>${time(i.start)}</b> ` : ''}${esc(i.title)}${note(i)}</button>`).join('')}</div>`;
    }
    const th = theme(m, items);
    return `<div class="mnav"><button type="button" class="rnd" data-act="cal-mo" data-v="${next(m, -1)}" ${o.min && m <= o.min ? 'disabled' : ''} aria-label="Month before"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button><h2>${MON[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}</h2><button type="button" class="rnd" data-act="cal-mo" data-v="${next(m, 1)}" aria-label="Month after"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>${th ? `<span class="th">${bar(m)}Month of <b>${esc(th)}</b></span>` : ''}</div>
      <div class="grid"><div class="hd">${DAY.map(x => `<span>${x.slice(0, 3)}</span>`).join('')}</div>${cells}</div>${here.length ? '' : '<p class="muted none">Nothing is listed this month.</p>'}`;
  }
  /** The year: a coloured card for each month, with everything on in it. o: { today, flash } */
  function year(list, items, o) {
    return `<div class="yr">${list.map(m => { const l = sort(real(items).filter(i => inMonth(i, m))), th = theme(m, items), [bg, fg] = tone(m), now = m === o.today.slice(0, 7), name = MON[+m.slice(5, 7) - 1];
      return `<section class="mo ${now ? 'now' : ''} ${m < o.today.slice(0, 7) ? 'past' : ''}" id="m-${m}"><div class="bh" style="background:${bg};color:${fg}"><h3>${th ? `<span>${name} ${m.slice(0, 4)}: month of</span> ${esc(th)}` : `<span>${m.slice(0, 4)}</span> ${name}`}</h3>${now ? '<span class="nowtag">This month</span>' : ''}</div>
        <ul>${l.map(i => `<li><button type="button" class="yl g-${group(i)} ${i.cancelled ? 'off' : ''} ${(o.flash || []).includes(i.id) ? 'new' : ''}" data-act="cal-open" data-id="${esc(i.id)}"><span class="d">${i.from.slice(0, 7) < m ? (i.to.slice(0, 7) === m ? 'Until ' + num(i.to) : 'All month') : label(i, m)}</span><span class="nm">${esc(i.title)}${note(i)}</span></button></li>`).join('') || '<li class="none muted">Nothing listed yet</li>'}</ul></section>`; }).join('')}</div>`;
  }
  const PHOTOS = { studio: 'Everyone', all: 'Ballet class', ballet: 'Ballet', contemporary: 'Contemporary', dance: 'Two dancers', jazz: 'Jazz', hiphop: 'Hip hop', tap: 'Tap', acro: 'Acro', circus: 'Circus', tiny: 'Tiny Star', shooting: 'Shooting Star', shining: 'Shining Stars', future: 'Friends' };
  const PIC = { concert: 'future', exam: 'ballet', competition: 'jazz', demo: 'dance', rehearsal: 'contemporary', camp: 'circus', workshop: 'acro', party: 'shining', pno: 'shooting', watch: 'all', dress: 'tiny', deadline: 'tap' };
  const photo = i => /^https:/.test(i.photo || '') ? i.photo : `/img/trial/${PHOTOS[i.photo] ? i.photo : PIC[i.kind] || 'studio'}.webp`;
  const facts = i => [['When', when(i)], ['Time', times(i)], ['Where', i.place], ['For', i.ages], ['Price', i.price], ['Bring', i.bring]].filter(x => x[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');

  // a calendar file for the phone: one entry for each run of days, in Sydney time
  const ics = (...list) => { const t = s => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), z = s => s.replace(/-/g, ''), fold = l => l.replace(/(.{60})(?=.)/gu, '$1\r\n ');
    const one = i => { const each = i.start ? (i.days && i.days.length > 1 ? i.days : Array.from({ length: Math.round((at(i.to) - at(i.from)) / 864e5) + 1 }, (_, n) => add(i.from, n))).map(d => [d, d]) : runs(i);
    return each.map(([a, b], n) => { const [h, m] = (i.start || '0:0').split(':').map(Number), end = i.end || p2(Math.min(h + 1, 23)) + ':' + p2(m);
      return ['BEGIN:VEVENT', `UID:${i.id}-${n}@hub.ascendance-online.com`, 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), ...(i.start ? [`DTSTART;TZID=Australia/Sydney:${z(a)}T${i.start.replace(':', '')}00`, `DTEND;TZID=Australia/Sydney:${z(b)}T${end.replace(':', '')}00`] : [`DTSTART;VALUE=DATE:${z(a)}`, `DTEND;VALUE=DATE:${z(add(b, 1))}`]), 'SUMMARY:' + t(i.title), i.blurb && 'DESCRIPTION:' + t(i.blurb), i.place && 'LOCATION:' + t(i.place), 'END:VEVENT']; }); };
    // when clocks change, for calendars that need to be told
    const tz = 'BEGIN:VTIMEZONE,TZID:Australia/Sydney,BEGIN:STANDARD,DTSTART:20080406T030000,RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU,TZOFFSETFROM:+1100,TZOFFSETTO:+1000,TZNAME:AEST,END:STANDARD,BEGIN:DAYLIGHT,DTSTART:20081005T020000,RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU,TZOFFSETFROM:+1000,TZOFFSETTO:+1100,TZNAME:AEDT,END:DAYLIGHT,END:VTIMEZONE'.split(',');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ascendance Academy//Calendar//EN', ...tz, ...list.flatMap(one).flat(), 'END:VCALENDAR'].filter(Boolean).map(fold).join('\r\n') + '\r\n'; };
  return { esc, GROUPS, KINDS, PHOTOS, group, behind, real, kindName: i => kind(i)[1], on, add, short, long, when, times, month, months, next, year, theme, tone, bar, facts, ics, sort, runs, mon, photo, inMonth, num };
})();
