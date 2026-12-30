// Booking a visit, one step at a time: age group, class, day and time, details. Two pages share it:
//   Booking('trial')  /trial/  one free class          (trial_times, trial_request)
//   Booking('pass')   /book/   the 7-day class pass    (public_classes, pass_request)
window.Booking = async mode => {
  const PASS = mode === 'pass', iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // the pass gets the weekly timetable and the closed days: work out each class's days for the next 120
  const passTimes = r => { const closed = new Set(r.closed || []), t = new Date(), now = iso(t), hm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'), on = [[], [], [], [], [], [], []]; let back = '';
    for (let i = 0; i <= 120; i++) { const x = new Date(now + 'T12:00:00'); x.setDate(x.getDate() + i); const d = iso(x); if (closed.has(d)) continue; if (!back) back = d; on[(x.getDay() + 6) % 7].push(d); }
    return { studio: r.studio, pass: r.pass, closed: r.closed || [], back: back > now ? back : null, classes: (r.classes || []).map(c => ({ ...c, days: on[c.day].filter(d => d > now || c.start > hm).map(d => ({ d, full: c.full })) })) }; };
  const { esc, qs, time, date, longDate, year, YEARS, groupsFor, busy, show, contact } = P;
  P.utm(); let r; const get = async () => { try { r = PASS ? passTimes(await DB.rpc('public_classes', {})) : await DB.rpc('trial_times', {}); } catch (e) { r = r || null; } }; await get();
  if (!r) { show('<div class="card"><h1>Booking is not available right now</h1><p>Please call us on 0432 997 949 and we will book you in.</p></div>'); return; }
  const studio = r.studio || {}, where = studio.address || '9A Resolution Drive, Caringbah NSW', map = 'https://maps.google.com/?q=' + encodeURIComponent(where), $ = id => document.getElementById(id);
  const ref = (qs.get('ref') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12), want = (qs.get('style') || '').toLowerCase().replace(/[^a-z]/g, ''), key = s => s.toLowerCase().replace(/[^a-z]/g, '');
  const img = n => `../img/trial/${n}.webp`, LEFT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>', RIGHT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>', STAR = P.STAR, KEY = PASS ? 'pass2' : 'trial2', ANY = '?'; // ANY: "help me choose", no first class yet
  // the age groups, each with a school year that stands for it
  const AGES = [['tiny', 'Tiny Stars', '3.5 to 5 years, not at school yet', 'Pre'], ['shooting', 'Shooting Stars', 'Kindergarten to Year 2', '1'], ['shining', 'Shining Stars', 'Year 3 to Year 5', '4'], ['future', 'Future Stars', 'Year 6 to Year 8', '7'], ['all', 'All Stars', 'Year 9 to Year 12', '10']];
  const ABOUT = { acro: 'Cartwheels, walkovers and balance work', ballet: 'Strength, balance and coordination', circus: 'Aerial silks, lyra, juggling and hula hoops', contemporary: 'Expressive movement that tells a story', dance: 'A weekly mix of ballet, jazz, tap, contemporary and hip hop', hiphop: 'Street-style dance with plenty of groove', jazz: 'Jumps, rhythm and lots of energy', tap: 'Rhythm, timing and percussive feet', tinystars: 'A first taste of dance, circus and acro' };
  const PIC = s => key(s) === 'tinystars' ? 'tiny' : ABOUT[key(s)] ? key(s) : 'studio';
  // the pass has a price once an owner sets one; it is paid on Stripe's page when card payments are on, otherwise at the studio. A full class isn't charged for.
  const fee = () => PASS && r.pass && +r.pass.price || 0, online = () => !!(fee() && r.pass.pay), money = n => '$' + (n % 1 ? n.toFixed(2) : n), isFull = () => PASS && T.kids.some((_, i) => as(i, () => { const c = picked(); return !!(c && c.days[0] && c.days[0].full); }));
  const kid = () => ({ name: '', year: '', medical: '' }), T = Object.assign({ step: 1, age: '', style: '', day: '', cls: '', date: '', kids: [kid()], v: {}, who: 0, sel: [] }, (P.draft.load(KEY) || {}).extra);
  // Siblings: everyone comes to the first student's class unless they have their own in T.sel[i]. While one is being chosen, T.who says whose, and T holds theirs instead of the first student's
  const BLANK = { age: '', style: '', day: '', cls: '', date: '' }, now = () => { const o = {}; Object.keys(BLANK).forEach(k => { o[k] = T[k]; }); return o; };
  const put = (w, done) => { if (w === T.who) return; if (T.who) { T.sel[T.who] = done ? now() : T.was; Object.assign(T, T.main); } T.who = w; if (w) { T.main = now(); T.was = T.sel[w] || null; Object.assign(T, BLANK, T.was); } month = ''; };
  const as = (i, fn) => { if (!i || T.who || !T.sel[i]) return fn(); const had = now(); Object.assign(T, BLANK, T.sel[i]); try { return fn(); } finally { T.sel[i] = now(); Object.assign(T, had); } };
  const split = s => { const w = s.trim().split(/\s+/), last = w.length > 1 ? w.pop() : ''; return [w.join(' '), last]; }, first = i => split(T.kids[i].name)[0] || 'student ' + (i + 1), apart = () => T.kids.some((_, i) => i && T.sel[i]); // "Mary Jane Quill": the last word is the last name
  const line = i => as(i, () => { const c = picked(); return T.cls ? `${T.style === ANY ? 'We\'ll help you choose' : esc(T.style)}, ${date(T.date)}${c ? ` at ${time(c.start)}` : ''}` : ''; }), yearFits = i => { if (!as(i, years).includes(T.kids[i].year)) T.kids[i].year = ''; };
  let month = ''; if (T.who) put(0); // left while choosing for a sibling: back to the details
  const save = () => P.draft.save(KEY, { querySelectorAll: () => [] }, T);
  const age = () => AGES.find(a => a[0] === T.age), hasAge = a => r.classes.some(c => groupsFor(a[3]).includes(c.age_group) && c.days.length);
  const mine = () => T.age ? r.classes.filter(c => groupsFor(age()[3]).includes(c.age_group) && c.days.length) : [], styles = () => [...new Set(mine().map(c => c.name))].sort();
  const days = () => { const by = {}; mine().filter(c => T.style === ANY || c.name === T.style).forEach(c => c.days.forEach(x => (by[x.d] = by[x.d] || []).push({ c, full: x.full }))); Object.values(by).forEach(l => l.sort((a, b) => a.c.start.localeCompare(b.c.start))); return by; };
  const picked = () => T.cls && r.classes.find(c => c.id === T.cls), years = () => { const c = picked(); return c ? YEARS.filter(y => groupsFor(y).includes(c.age_group)) : T.age ? YEARS.filter(y => groupsFor(y).join() === groupsFor(age()[3]).join()) : []; };
  // the pass: seven days from the first class, the closed ones among them, and every class for their age that week
  const plus = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); }, week = d => Array.from({ length: 7 }, (_, i) => plus(d, i)), shut = d => (r.closed || []).includes(d), span = d => `${date(d)} to ${date(plus(d, 6))}`;
  const inWeek = (d, from) => week(d).filter(x => !shut(x)).map(x => [x, mine().filter(c => c.days.some(y => y.d === x) && (x > d || c.start >= from)).sort((a, b) => a.start.localeCompare(b.start))]).filter(x => x[1].length);
  const cut = d => { const x = week(d).find(shut); if (!x) return ''; let y = x; while (shut(y)) y = plus(y, 1); return `We're closed from ${date(x)}, so this pass would miss some days. Start from ${date(y)} for the full week.`; };
  // a time kept from an earlier visit may have filled up
  const check = () => { if (T.age && !hasAge(age())) T.age = ''; if (!(PASS && T.style === ANY) && !styles().includes(T.style)) T.style = ''; const by = T.style ? days() : {}; if (T.day && !by[T.day]) T.day = ''; if (T.cls && !(by[T.date] || []).some(x => (T.cls === ANY || x.c.id === T.cls) && (PASS || !x.full))) T.cls = T.date = ''; };
  const can = n => n === 1 || (T.who && n === 4) || (T.age && (n === 2 || (T.style && (n === 3 || !!T.cls))));
  const one = () => styles().length === 1;

  const STEPS = ['Age', 'Class', 'Day', 'Details'];
  const summary = () => { const c = picked(), row = (t, v, none) => `<div><dt>${t}</dt><dd ${v ? '' : 'class="none"'}>${v || none}</dd></div>`; return `<h2>${T.who ? `Class for ${esc(first(T.who))}` : PASS ? 'Your 7-day class pass' : 'Your free trial'}</h2><dl>${row('Who', T.age && age()[1], 'Pick an age')}${row(PASS ? 'First' : 'Class', T.style && (T.style === ANY ? 'We\'ll help you choose' : esc(T.style)), PASS ? 'Pick a first class' : 'Pick a class')}${row('When', T.cls && (c ? `${date(T.date)}, ${time(c.start)}` : 'From ' + date(T.date)), 'Pick a day and time')}${PASS && T.day ? row('Pass', span(T.day)) : ''}${T.who ? '' : T.kids.map((_, i) => i && T.sel[i] ? row('Also', `${esc(first(i))}: ${line(i) || 'pick a class'}`) : '').join('')}${fee() ? row('Price', T.kids.length > 1 ? `${money(fee() * T.kids.length)} for ${T.kids.length} children` : `${money(fee())} per child`) : ''}${row('Where', esc(where))}</dl>`; };
  const back = (n, l) => `<button type="button" class="back" data-back="${n}">${LEFT}${l || 'Back'}</button>`;
  const ages = () => `<div class="ages">${AGES.filter(hasAge).map(a => `<button type="button" class="go" data-age="${a[0]}" aria-pressed="${T.age === a[0]}"><img src="${img(a[0])}" width="76" height="76" alt=""><span><b>${a[1]}</b><small>${a[2]}</small></span>${RIGHT}</button>`).join('') || `<p>There are no classes to book online right now. Please ${contact(studio)}.</p>`}</div>`;
  const V = {
    1: () => T.who ? `${back(4, 'Back to your details')}<h1 tabindex="-1">How old is ${esc(first(T.who))}?</h1><p class="lead">Pick their age, then their own class and time.</p>${ages()}` : `<h1 tabindex="-1">${PASS ? 'Book a 7-day class pass' : 'Book a free trial class'}</h1><p class="lead">${PASS ? `Every dance, acro and circus class for your child's age, for a whole week${fee() ? `, for ${money(fee())} per child` : ''}. How old are they?` : 'How old is your child?'} Booking for siblings? Start with one, then add the others at the end.</p>${r.back ? `<p class="note" id="back">We're on a break. Classes start again on ${longDate(r.back)}, and you can book now for then.</p>` : ''}
      ${ref ? `<p class="lead">A friend sent you here (code <b>${esc(ref)}</b>).</p>` : ''}
      ${ages()}${PASS ? `<p style="margin:20px 0 0">Just want to try one class? <a href="../trial/?${ref ? 'ref=' + ref : ''}${P.demoQ}">Book a free trial</a></p>` : ''}`,
    2: () => `${back(1)}<h1 tabindex="-1">${PASS ? 'Choose a first class' : 'Choose a class'}</h1><p class="lead">${PASS ? `The pass covers every ${age()[1]} class, so just pick where to start.` : `${age()[1]}, ${age()[2]}`}</p>
      <div class="cgrid">${styles().map(s => `<button type="button" class="cl" data-style="${esc(s)}" aria-pressed="${T.style === s}"><img src="${img(PIC(s))}" width="440" height="330" alt=""><b>${esc(s)}</b><small>${ABOUT[key(s)] || ''}</small></button>`).join('')}</div>${PASS ? `<button type="button" class="help" data-style="${ANY}" aria-pressed="${T.style === ANY}">Not sure? We'll help you choose</button>` : ''}`,
    3: () => `${back(one() ? 1 : 2)}<h1 tabindex="-1">${T.style === ANY ? 'Choose a start day' : PASS ? 'Choose your first class time' : 'Choose a day and time'}</h1><p class="lead">${PASS ? 'The 7 days start on the day you pick.' : `${esc(T.style)} for ${age()[1]}`}</p><div class="when"><div id="cal">${cal()}</div><div class="slots2" id="slots" aria-live="polite">${slots()}</div></div>`,
    4: details };
  const ym = d => d.slice(0, 7), addM = (m, n) => { const x = new Date(m + '-15T12:00:00'); x.setMonth(x.getMonth() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };
  function cal() {
    const by = days(), all = Object.keys(by).sort(), first = ym(all[0]), last = ym(all[all.length - 1]);
    if (!month || month < first || month > last) month = ym(T.day || all.find(d => by[d].some(x => !x.full)) || all[0]);
    const lead = (new Date(month + '-01T12:00:00').getDay() + 6) % 7, n = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
    return `<div class="mon"><button type="button" id="mPrev" data-m="-1" aria-label="Month before" ${month <= first ? 'disabled' : ''}>${LEFT}</button><h2 aria-live="polite">${date(month + '-15', { month: 'long', year: 'numeric' })}</h2><button type="button" id="mNext" data-m="1" aria-label="Next month" ${month >= last ? 'disabled' : ''}>${RIGHT}</button></div>
      <div class="cd">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span class="hd" aria-hidden="true">${d}</span>`).join('')}${Array.from({ length: n }, (_, i) => { const d = month + '-' + String(i + 1).padStart(2, '0'), l = by[d], full = !PASS && l && l.every(x => x.full), wk = PASS && T.day && d > T.day && d <= plus(T.day, 6) && !shut(d), at = i ? '' : `style="grid-column-start:${lead + 1}"`, on = T.day === d;
        return l ? `<button type="button" class="dy ${wk ? 'wk' : ''}" id="d-${d}" data-day="${d}" ${at} aria-pressed="${on}" aria-label="${longDate(d)}${full ? ', full' : ''}" ${full ? 'disabled' : ''}>${on ? STAR : ''}<i>${i + 1}</i></button>` : `<span class="dy ${wk ? 'wk' : ''}" ${at}>${i + 1}</span>`; }).join('')}</div>`;
  }
  function slots() {
    const l = T.day && days()[T.day]; if (!l) return `<h2>${T.style === ANY ? 'Start day' : 'Times'}</h2><p class="muted" style="margin:0">${T.style === ANY ? 'Tap the day you\'d like to start.' : 'Tap a day to see its times.'}</p>`;
    return `<h2 class="pop">${date(T.day)}</h2>${PASS ? cut(T.day) ? `<p class="note pop" id="cut" style="margin:0 0 8px">${cut(T.day)}</p>` : `<p class="wknote pop">Pass runs to ${date(plus(T.day, 6))}</p>` : ''}${T.style === ANY ? `<button type="button" class="sl pop" data-c="${ANY}" aria-pressed="${T.cls === ANY}">Start this day</button>` : l.map(({ c, full }) => `<button type="button" class="sl pop" id="c-${c.id}" data-c="${c.id}" aria-pressed="${T.cls === c.id && T.date === T.day}" ${full && !PASS ? 'disabled' : ''}>${time(c.start)}<small>${full ? PASS ? 'Full: waitlist' : 'Full' : 'to ' + time(c.end)}</small></button>`).join('')}`;
  }
  function details() {
    const v = T.v, n = T.kids.length, own = apart(), f = (id, l, type, attr) => `<label class="f">${l}<input id="${id}" name="${id}" type="${type}" value="${esc(v[id] || '')}" ${attr}></label>`;
    const yrs = T.kids.map((k, i) => { const l = as(i, years); if (l.length === 1) k.year = l[0]; return l; });
    return `${back(3)}<h1 tabindex="-1">Your details</h1><p class="lead">${own ? '' : picked() ? `${PASS ? 'First class: ' : ''}${esc(T.style)}, ${date(T.date)} at ${time(picked().start)}. ` : `Starting ${date(T.date)}. `}We'll text you to confirm.</p>
    <form id="f" class="fm" novalidate>
      ${f('parent', 'Your full name', 'text', 'autocomplete="name" placeholder="Parent or guardian"')}
      <div class="two2">${f('mobile', 'Mobile', 'tel', 'autocomplete="tel" inputmode="tel" placeholder="04xx xxx xxx"')}${f('email', 'Email', 'email', 'autocomplete="email" placeholder="you@example.com"')}</div>
      <fieldset><legend>${PASS ? 'How many students are coming?' : 'How many students are trialling?'}</legend><div class="many">${[1, 2, 3].map(x => `<label><input type="radio" name="count" value="${x}" ${n === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div></fieldset>
      ${T.kids.map((k, i) => `<div class="kd">${n > 1 ? `<h3>Student ${i + 1}</h3>` : ''}${i ? `<div class="kc" id="kc${i}"><p><small>${PASS ? 'First class' : 'Class'}</small><b>${line(i) || 'Choose a class for them'}</b></p><div><button type="button" class="btn" id="own${i}" data-own="${i}">${T.sel[i] ? 'Change' : 'Different age or class'}</button>${T.sel[i] ? `<button type="button" class="btn" data-same="${i}">Same as student 1</button>` : ''}</div></div>` : n > 1 ? `<div class="kc"><p><small>${PASS ? 'First class' : 'Class'}</small><b>${line(0)}</b></p></div>` : ''}<div class="two2"><label class="f">Student's full name<input id="name${i}" data-k="name" data-i="${i}" value="${esc(k.name)}" autocomplete="off"></label>
        ${yrs[i].length > 1 ? `<label class="f">School year<select id="year${i}" data-k="year" data-i="${i}"><option value="">Choose…</option>${yrs[i].map(y => `<option value="${y}" ${k.year === y ? 'selected' : ''}>${year(y)}</option>`).join('')}</select></label>` : ''}</div>
        <label class="f">Anything their teacher should know? (optional)<input id="med${i}" data-k="medical" data-i="${i}" value="${esc(k.medical)}" placeholder="Allergies, shy, learning needs"></label></div>`).join('')}
      <label class="f">How did you hear about us? (optional)<select id="source" name="source">${['', 'Google', 'Instagram', 'Facebook', 'Friend or family', 'A current member', 'Drove past', 'School flyer', 'Birthday party', 'Other'].map(x => `<option value="${x}" ${(v.source ?? (ref ? 'Friend or family' : '')) === x ? 'selected' : ''}>${x || 'Choose…'}</option>`).join('')}</select></label>
      <div><div class="photoq" id="qPhoto"><span>Can we use photos and videos of them on our website and social media?</span>${P.yesNo('photo_ok', v.photo_ok)}</div>
      <div class="photoq" id="qNews"><span>Can we text or email you news and offers?</span>${P.yesNo('marketing_ok', v.marketing_ok)}</div></div>
      <label class="hp" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
      ${P.consent()}
      ${fee() ? `<div class="total" id="total"><span>7-day class pass${n > 1 ? ` for ${n}` : ''}</span><b>${isFull() ? 'Nothing to pay yet' : money(fee() * n)}</b><small>${isFull() ? (own ? 'One of these classes is full.' : 'This class is full.') + ' We\'ll text you about another time first.' : online() ? 'You pay by card on Stripe\'s secure page.' : 'Pay at the studio on your first day.'}</small></div>` : ''}
      <button class="btn pri big">${!PASS ? 'Book the free trial' : online() && !isFull() ? 'Continue to payment' : 'Book the class pass'}</button><p id="msg" class="small" role="status" style="margin:0"></p>
    </form>`;
  }
  const trialFaq = `<details><summary>Is the trial really free?</summary><p>Yes. Your child joins one class for free, and you don't have to sign up to anything.</p></details><details><summary>What should my child wear and bring?</summary><p>Comfy sports clothes they can move in, hair tied up, and a water bottle. We supply all the equipment.</p></details><details><summary>What happens after I book?</summary><p>We'll text you to confirm. If you can't make it, just reply and we'll find another time.</p></details><details><summary>My child has never done this before. Is that OK?</summary><p>Yes. Pick any class for their age.</p></details><details><summary>Can we try more than one class?</summary><p>Yes, with a <a href="../book/?${ref ? 'ref=' + ref : ''}${P.demoQ}">7-day class pass</a>: every class for your child's age for a week.</p></details><details><summary>Where are you?</summary><p>${esc(where)}. <a target="_blank" rel="noopener" href="${map}">Get directions</a></p></details>`,
    passFaq = `<details><summary>What do we get with the class pass?</summary><p>Seven days to try every class for your child's age: dance, acro and circus. Start with one class, then come to as many more as you like that week.</p></details>${fee() ? `<details><summary>What does it cost?</summary><p>${money(fee())} per child for the 7 days. ${online() ? 'You pay by card on Stripe\'s secure page when you book.' : 'You pay at the studio on your first day.'}</p></details>` : ''}<details><summary>What should my child wear and bring?</summary><p>Comfy sports clothes they can move in, hair tied up, and a water bottle.</p></details><details><summary>What happens after I book?</summary><p>We'll text you to confirm the first class. If the time doesn't suit, just reply and we'll find another.</p></details><details><summary>What if the class I want is full?</summary><p>You can still pick it. We'll add you to its waitlist and suggest another time for the pass.</p></details><details><summary>Can we start at any time of year?</summary><p>Yes. Classes run all year, so you can join any week.</p></details><details><summary>If we join and miss a class, do we lose it?</summary><p>No. Tell us in the parent app before class starts and you get a free make-up class to use in any class for your child's age.</p></details><details><summary>Where are you?</summary><p>${esc(where)}. <a target="_blank" rel="noopener" href="${map}">Get directions</a></p></details>`;
  const clean = () => { const u = new URL(location.href); ['paid', 'cancelled'].forEach(x => u.searchParams.delete(x)); return u.pathname + u.search; };
  const finish = out => {
    const c = picked(), when = longDate(T.date) + (c ? ', ' + time(c.start) : ''), wait = PASS && out && out.full, paid = PASS && out && out.paid, own = apart(), me = split(T.v.parent || '')[0], plans = PASS && !wait ? T.kids.map((_, i) => i && !T.sel[i] ? null : [i, as(i, () => inWeek(T.date, picked() ? picked().start : ''))]).filter(x => x && x[1].length) : [], from = T.date, names = T.kids.map(k => split(k.name)[0]), who = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0], style = T.style;
    const keep = { v: T.v }; P.draft.drop(KEY);
    show(`<div class="main2 end done" style="max-width:640px;margin:0 auto">${STAR}<h1>Thanks, ${esc(me)}. ${wait ? 'We\'ll be in touch' : 'See you in class'}</h1><p class="lead">${wait ? `${own ? 'One of those classes' : `That ${esc(style)} class`} is full, so ${esc(who)} ${names.length > 1 ? 'are' : 'is'} down for the waitlist. We'll text you with another time to start the pass.` : !PASS ? `We've saved a spot for ${esc(who)} and we'll text you to confirm.` : c ? `${paid ? 'Your payment is in. ' : ''}We have your class pass booking for ${esc(who)} and we'll text you to confirm.` : `${paid ? 'Your payment is in. ' : ''}We have your class pass booking for ${esc(who)}. We'll be in touch to help you choose a first class.`}</p>
      <div class="sum tick"><dl>${own ? T.kids.map((k, i) => `<div><dt>${PASS ? 'First' : 'Class'}</dt><dd>${esc(first(i))}<br><span class="none">${line(i)}${PASS && !wait ? `<br>Pass: ${as(i, () => span(T.date))}` : ''}</span></dd></div>`).join('') : `${c ? `<div><dt>${PASS ? 'First' : 'Class'}</dt><dd>${esc(style)}</dd></div>` : ''}<div><dt>${c ? 'When' : 'Start'}</dt><dd>${when}</dd></div>${PASS && !wait ? `<div><dt>Pass</dt><dd>${span(from)}</dd></div>` : ''}`}${paid || (out && out.total) ? `<div><dt>${paid ? 'Paid' : 'To pay'}</dt><dd>${money(fee() * T.kids.length)}${paid ? ' by card' : ' at the studio'}</dd></div>` : ''}<div><dt>Where</dt><dd>${esc(where)}<br><a target="_blank" rel="noopener" href="${map}">Get directions</a></dd></div><div><dt>Bring</dt><dd>Comfy sports clothes, hair tied up and a water bottle</dd></div></dl></div>
      ${plans.map(([i, plan]) => `<details class="week"><summary>See every class on ${own ? `${esc(first(i))}'s` : 'that'} week</summary>${plan.map(([d, cs]) => `<h3>${longDate(d)}</h3><ul>${cs.map(x => `<li><b>${time(x.start)}</b><span>${esc(x.name)}${x.full ? ' (full)' : ''}</span></li>`).join('')}</ul>`).join('')}</details>`).join('')}
      <button type="button" class="btn" id="again">Book another child</button></div>`);
    document.querySelector('.end h1').tabIndex = -1; document.querySelector('.end h1').focus({ preventScroll: true });
    $('again').addEventListener('click', () => { P.draft.save(KEY, { querySelectorAll: () => [] }, keep); location.replace(clean()); });
  };
  // back from Stripe. The address proves nothing: ask the server whether the payment is in
  const paidRef = PASS && qs.get('paid'), notPaid = PASS && qs.get('cancelled');
  if (paidRef) {
    const ask = () => DB.rpc('pass_pay_status', { p_ref: paidRef }).catch(() => 'pending'), card = (h, t) => show(`<div class="main2 end done" style="max-width:640px;margin:0 auto" aria-live="polite">${STAR}<h1>${h}</h1>${t}</div>`), help = `<p class="muted small">Questions? ${contact(studio)}.</p>`; let st = await ask();
    if (st === 'pending') card('Confirming your payment', '<p class="lead">This usually takes a few seconds.</p>');
    for (let i = 0; st === 'pending' && i < 10; i++) { await new Promise(x => setTimeout(x, 2000)); st = await ask(); }
    if (st === 'pending') { card('We\'re still confirming your payment', `<p class="lead">Please don't pay again. If you finished paying, your pass is booked as soon as it comes through (booking ${esc(paidRef)}).</p><button class="btn pri" id="recheck">Check again</button>${help}`); $('recheck').addEventListener('click', () => location.reload()); }
    else if (st !== 'paid') card('We can\'t find a payment for this booking', `<p class="lead">If you have paid, please get in touch and we'll sort it out.</p><a class="btn" href="${esc(clean())}">Back to the class pass</a>${help}`);
    else if (T.cls && T.date && T.kids[0].name) finish({ paid: true });
    else card('Your class pass is paid', `<p class="lead">Thank you. We'll text you to confirm the first class (booking ${esc(paidRef)}).</p>${help}`);
    return;
  }
  show(`<div class="bk" id="bk"><aside class="side2"><div class="pic"><img id="pic" src="${img('studio')}" alt=""></div><div class="sum" id="sum"></div></aside>
    <section class="main2"><ol class="steps" id="steps" aria-label="Steps"></ol><div id="view"></div></section></div>
    <div class="faq2"><div class="card faq" id="faq"><h2>Common questions</h2>${PASS ? passFaq : trialFaq}
      <p class="muted small">Something else? ${contact(studio)}.</p></div></div>`);
  const view = $('view'), side = () => { const p = img(T.style && T.style !== ANY ? PIC(T.style) : T.age || 'studio'); if (!$('pic').src.endsWith(p.slice(2))) $('pic').src = p; $('sum').innerHTML = summary(); };
  const draw = focus => {
    const n = T.step; $('bk').toggleAttribute('data-s', n > 1); if (n > 1) $('bk').dataset.s = n;
    $('steps').innerHTML = STEPS.map((s, i) => `<li><button type="button" class="st ${i + 1 < n ? 'ok' : ''}" data-step="${i + 1}" ${i + 1 === n ? 'aria-current="step"' : ''} ${i + 1 !== n && !can(i + 1) ? 'disabled' : ''}><b>${s}</b></button></li>`).join('');
    view.innerHTML = V[n](); side(); save();
    if (focus) { const h = view.querySelector('h1'); h.focus({ preventScroll: true }); if ($('bk').getBoundingClientRect().top < 0) $('bk').scrollIntoView(); }
  };
  // each step is a page to the phone's back button
  const go = (n, w = T.who) => { put(n === 4 ? 0 : w); T.step = n; history.pushState({ n, w: T.who }, ''); draw(true); view.classList.remove('pop'); void view.offsetWidth; view.classList.add('pop'); };
  addEventListener('popstate', e => { if (!$('view')) return; const { n = 1, w = 0 } = e.state || {}; put(n < 4 && w < T.kids.length ? w : 0); T.step = can(n) ? n : 1; draw(true); });
  const checkAll = () => { check(); T.kids.forEach((_, i) => { if (i && T.sel[i]) as(i, check); }); }; checkAll();
  // a link to one class: straight to its times, when only one age group can take it
  const pre = !T.age && r.classes.find(c => c.id === qs.get('class') && c.days.length); if (pre) { const a = AGES.filter(a => groupsFor(a[3]).includes(pre.age_group)); if (a.length === 1) { T.age = a[0][0]; T.style = pre.name; T.step = 3; } }
  while (!can(T.step)) T.step--; if (T.step === 2 && one()) T.step = 1; history.replaceState({ n: T.step, w: 0 }, '', clean()); draw();
  if (notPaid && T.step === 4) { $('msg').textContent = 'You haven\'t been charged. Your details are still here: tick the box and continue when you\'re ready.'; $('msg').className = 'small note'; $('total').scrollIntoView({ block: 'center' }); }

  addEventListener('pageshow', e => { if (e.persisted && $('view') && T.step === 4) draw(); });
  $('steps').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (!b) return; let n = +b.dataset.step; if (n === 2 && one()) n = 1; if (n !== T.step) go(n); });
  view.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.back) go(+d.back);
    else if (d.own) go(1, +d.own);
    else if (d.same) { T.sel[d.same] = null; yearFits(+d.same); draw(); $('own' + d.same).focus(); }
    else if (d.age) { if (T.age !== d.age) { T.age = d.age; if (!T.who) T.kids.forEach((k, i) => { if (!T.sel[i]) k.year = ''; }); T.day = T.cls = T.date = month = ''; if (!(PASS && T.style === ANY) && !styles().includes(T.style)) T.style = ''; } const s = styles(); if (one()) T.style = s[0]; else if (!T.style) T.style = s.find(x => key(x) === want) || ''; go(one() || (want && key(T.style) === want) ? 3 : 2); }
    else if (d.style) { if (T.style !== d.style) { T.style = d.style; T.day = T.cls = T.date = month = ''; } go(3); }
    else if (d.m) { month = addM(month, +d.m); $('cal').innerHTML = cal(); const x = $(b.id); (x.disabled ? $(b.id === 'mPrev' ? 'mNext' : 'mPrev') : x).focus(); }
    else if (d.day) { T.day = d.day; if (T.date !== d.day) T.cls = T.date = ''; $('cal').innerHTML = cal(); $('slots').innerHTML = slots(); $('d-' + d.day).focus({ preventScroll: true }); side(); save(); const s = $('slots').getBoundingClientRect(); if (s.bottom > innerHeight) $('slots').scrollIntoView({ block: 'end', behavior: UX.still() ? 'auto' : 'smooth' }); }
    else if (d.c) { T.cls = d.c; T.date = T.day; const w = T.who; put(0, true); T.kids.forEach((_, i) => { if (w ? i === w : !T.sel[i]) yearFits(i); }); go(4); if (w) $('kc' + w).scrollIntoView({ block: 'center' }); } });
  view.addEventListener('input', e => { const x = e.target, d = x.dataset; if (d.k) T.kids[d.i][d.k] = x.value; else if (x.name === 'count') { while (T.kids.length < +x.value) T.kids.push(kid()); T.kids.length = +x.value; T.sel.length = Math.min(T.sel.length, +x.value); draw(); view.querySelector('[name=count]:checked').focus(); } else if (x.name && !['consent', 'website'].includes(x.name)) T.v[x.name] = x.value; save(); });
  view.addEventListener('submit', e => {
    e.preventDefault(); const f = e.target, msg = $('msg'), v = T.v, bad = [], yn = (n, id, w) => f.querySelector(`[name=${n}]:checked`) ? null : [$(id), w];
    bad.push(!f.parent.value.trim() ? [f.parent, 'Please add your name.'] : !split(f.parent.value)[1] ? [f.parent, 'Please add your first and last name.'] : null, P.noMobile(f.mobile), P.blank(f.email, 'Please add your email.') || P.noEmail(f.email));
    T.kids.forEach((k, i) => bad.push(line(i) ? null : [$('own' + i), 'Please choose their class.'], k.name.trim() ? null : [$('name' + i), 'Please add the student\'s name.'], k.year || !$('year' + i) ? null : [$('year' + i), 'Please choose their school year.']));
    if (UX.bad(f, [...bad, yn('photo_ok', 'qPhoto', 'Please tap Yes or No.'), yn('marketing_ok', 'qNews', 'Please tap Yes or No.'), P.agree(f)], msg)) return;
    const [given, last] = split(f.parent.value), p = { parent_first: given, parent_last: last, mobile: f.mobile.value, email: f.email.value, source: f.source.value, photo_ok: v.photo_ok, marketing_ok: v.marketing_ok, website: f.website.value, ref, consent: true, consent_v: P.CONSENT_V, utm: P.utm(), kids: T.kids.map((k, i) => { const [a, b] = split(k.name), s = as(i, now); return { first: a, last: b, year: k.year, medical: k.medical, class_id: s.cls === ANY ? null : s.cls, date: s.date }; }) };
    busy(f.querySelector('button.pri'), msg, async () => {
      if (fee()) p.price = fee();
      p.key = P.once(PASS ? 'pass' : 'trial', p); let out;
      try { out = await DB.rpc(PASS ? 'pass_request' : 'trial_request', { p }); } catch (err) { if (PASS && /price has changed/.test(err.message)) { await get(); draw(); $('msg').textContent = err.message; $('msg').className = 'small err-t'; return; } if (PASS || !/choose another/.test(err.message)) throw err; const at = T.kids.map((_, i) => as(i, () => [picked() ? picked().name : '', date(T.date).replace(',', '')])); await get(); checkAll();
        // whose class it was: one that can't be picked any more, else the one the message names
        const m = err.message, gone = T.kids.findIndex((_, i) => !line(i)), named = at.findIndex(([c, x]) => c && m.startsWith(c) && (!m.includes(' on ') || m.includes(x))), w = Math.max(0, gone >= 0 ? gone : named), who = T.sel[w] ? w : 0; as(who, () => { T.cls = T.date = ''; }); go(3, who); $('slots').insertAdjacentHTML('afterbegin', `<p class="note" id="gone" role="alert" style="margin:0 0 8px">${esc(err.message)}</p>`); return; }
      if (out && out.pay) { // the booking is saved: now the payment. Going back and tapping again opens the same payment page
        msg.textContent = 'Taking you to secure payment…'; save(); const c = await DB.fn('pay', { act: 'checkout', ref: out.ref });
        if (c && c.ok && c.url) { location.href = c.url; return new Promise(() => {}); } throw new Error((c && c.error) || 'Card payment isn\'t available right now. Your booking is saved: please pay at the studio.'); }
      finish(out);
    });
  });
};
