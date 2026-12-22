/* Star Stage: the Ascendance Parent Hub game. A dance rhythm game with your own stick-figure dancer, a world for each style
   the child really learns (dance, acro, circus, aerial). Real life opens the game: every class they come to opens more stages,
   finishing a real level at the studio opens the next chapter and its Showcase, and the skills their teacher ticks off become
   their star-power tricks. Coins are only for the game shop. The music is made in the browser, so there is nothing to download.
   No chat, no public scores. Opened by /me: StarStage.open({ kids, kid, api, onClose }). */
(function () {
  'use strict';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  const WORLDS = {
    dance: { t: 'Dance Hall', c: '#ff5d9e', sky: ['#2a0b40', '#8c2a74'], key: 0, moves: ['Pirouette', 'Grand jeté', 'Chassé', 'Jazz hands', 'Leap'] },
    acro: { t: 'Acro Arena', c: '#2ec4b6', sky: ['#0b2d3a', '#1d7f80'], key: 5, moves: ['Cartwheel', 'Bridge', 'Handstand', 'Forward roll', 'Star jump'] },
    circus: { t: 'Big Top', c: '#ff8a3d', sky: ['#3a0f12', '#a83a26'], key: 7, moves: ['Juggle', 'Hoop spin', 'Star jump', 'Cartwheel'] },
    aerial: { t: 'Sky Studio', c: '#5aa9ff', sky: ['#0f1c45', '#3558a8'], key: 2, moves: ['Silks climb', 'Star pose', 'Leap', 'Pirouette'] } };
  const wmeta = id => WORLDS[id] || { t: id[0].toUpperCase() + id.slice(1), c: '#a984ea', sky: ['#1d1236', '#5b3a9a'], key: 3, moves: ['Star jump', 'Leap', 'Pirouette'] };
  const LOOK = {
    outfit: { purple: { t: 'Purple leotard', c: '#8b5cf6' }, pink: { t: 'Pink leotard', c: '#f472b6' }, teal: { t: 'Teal leotard', c: '#14b8a6' }, tutu: { t: 'Tutu', c: '#fbf7ff', tutu: 1 },
      jazz: { t: 'Jazz black', c: '#22202e', jazz: 1 }, stripes: { t: 'Circus stripes', c: '#ef4444', stripes: 1 }, gold: { t: 'Gold sparkle', c: '#f5b301', sparkle: 1 }, galaxy: { t: 'Galaxy', c: '#2e2a7a', galaxy: 1 },
      sash: { t: 'Level sash', c: '#7e54c6', sash: 1 } },
    hair: { bun: { t: 'Bun' }, short: { t: 'Short' }, pony: { t: 'Ponytail' }, pigtails: { t: 'Pigtails' }, curly: { t: 'Curly' }, long: { t: 'Long' }, crown: { t: 'Crown' } },
    stage: { studio: { t: 'Studio' }, theatre: { t: 'Theatre' }, spot: { t: 'Spotlights' }, bigtop: { t: 'Big top' }, night: { t: 'Starry night' }, beach: { t: 'Sunset beach' } },
    fx: { hearts: { t: 'Hearts' }, stars: { t: 'Stars' }, confetti: { t: 'Confetti' }, bubbles: { t: 'Bubbles' } } };
  const SKIN = ['#f9d9c4', '#efc29f', '#d9a066', '#b47a4b', '#8a5a3b', '#5e3b26'];
  const HAIRC = ['#2b1d14', '#6b3f1f', '#c98b3a', '#f0d36b', '#a3311f', '#1a1a1a'];
  const LANEC = ['#ff5d9e', '#4cc9ff', '#ffd23f', '#7ee081'];
  const QUIZ = [
    { q: 'What do we say when a friend nails a new skill?', a: ['Well done, that was awesome!', 'Nothing', 'I can do it better'] },
    { q: 'Before a big stretch or trick we always…', a: ['Warm up first', 'Skip the warm-up', 'Eat a snack'] },
    { q: 'Someone new joins your class. You…', a: ['Smile and say hi', 'Ignore them', 'Tell them they are in your spot'] },
    { q: 'Respect in class looks like…', a: ['Listening when the teacher talks', 'Talking over the teacher', 'Doing your own thing'] },
    { q: 'You fall out of a turn. Best plan?', a: ['Get up, smile and try again', 'Give up', 'Blame the floor'] },
    { q: 'Confidence means…', a: ['Believing you can try', 'Never feeling nervous', 'Being the loudest'] },
    { q: 'Inclusivity means…', a: ['Everyone is welcome', 'Only the best can join', 'Playing with the same friend always'] },
    { q: 'A plié is a…', a: ['Bend of the knees', 'Jump', 'Spin'] },
    { q: 'In a cartwheel your hands and feet…', a: ['Go one after the other in a line', 'All touch at once', 'Never touch the floor'] },
    { q: 'Pointed toes make lines look…', a: ['Long and strong', 'Floppy', 'Shorter'] },
    { q: 'Why do we stretch after class too?', a: ['To cool down and stay flexible', 'To go home later', 'No reason'] },
    { q: 'Spotting in a turn means…', a: ['Keeping your eyes on one spot', 'Closing your eyes', 'Looking at the floor'] },
    { q: 'Friendship at the studio looks like…', a: ['Cheering each other on', 'Keeping secrets from others', 'Laughing when someone falls'] },
    { q: 'Before a show you feel butterflies. That is…', a: ['Normal, it means you care', 'A reason to quit', 'Bad luck'] },
    { q: 'Drinking water at class helps you…', a: ['Keep your energy up', 'Get sleepy', 'Nothing'] },
    { q: 'Enjoyment means…', a: ['Having fun while you learn', 'Only winning matters', 'Being serious all the time'] },
    { q: 'A handstand needs…', a: ['Strong arms and a tight tummy', 'Floppy legs', 'Eyes closed'] },
    { q: 'Juggling gets better with…', a: ['Practice, practice, practice', 'Throwing higher every time', 'Luck'] }];
  const TWISTS = { fast: { t: 'Speed round', d: 'Notes come faster!' }, spot: { t: 'Spotlight', d: 'Notes appear late. Watch the line!' }, hold: { t: 'Hold it!', d: 'Hold the long notes down.' },
    double: { t: 'Double time', d: 'Some notes come in pairs.' }, coins: { t: 'Coin shower', d: 'Hit the gold notes for coins.' } };

  // ---------- trick animations: real skill names pick how the dancer moves ----------
  const trickKind = n => { n = (n || '').toLowerCase();
    return /cartwheel|round.?off|aerial cart/.test(n) ? 'cart' : /hand.?stand|head.?stand|hand ?walk/.test(n) ? 'hand' : /roll/.test(n) ? 'roll' : /bridge|walkover|back.?bend|limbo/.test(n) ? 'bridge'
      : /split|jet|leap|jump split/.test(n) ? 'leap' : /pirouette|turn|spin(?!.*(hoop|plate))|fouett|chaine|chaîné/.test(n) ? 'spin' : /jugg|plate|diabolo|ball|club|scarf/.test(n) ? 'juggle'
      : /hoop/.test(n) ? 'hoop' : /silk|climb|trapeze|hammock|hip key|lyra|rope/.test(n) ? 'silk' : /star/.test(n) ? 'star' : 'leap'; };

  // ---------- poses (angles from straight down, positive = to the dancer's right on screen) ----------
  const P0 = { la1: -.25, la2: -.12, ra1: .25, ra2: .12, ll1: -.1, ll2: -.08, rl1: .1, rl2: .08, tilt: 0, lift: 0, crouch: 0, rot: 0, flip: 1, dx: 0 };
  const POSE = [
    { la1: -1.55, la2: -1.6, ra1: .7, ra2: 1.5, ll1: -.75, ll2: -.8, rl1: .06, rl2: .06, tilt: -.15 },             // left lane
    { la1: -.95, la2: -.5, ra1: .95, ra2: .5, ll1: -.5, ll2: .15, rl1: .5, rl2: -.15, crouch: .55 },               // down: plié
    { la1: -2.75, la2: -3, ra1: 2.75, ra2: 3, ll1: -.25, ll2: .5, rl1: .25, rl2: -.5, lift: 22 },                  // up: jump
    { la1: -.7, la2: -1.5, ra1: 1.55, ra2: 1.6, ll1: -.06, ll2: -.06, rl1: .75, rl2: .8, tilt: .15 }];             // right lane
  const STUMBLE = { la1: -1.2, la2: -2.2, ra1: 1.9, ra2: 2.6, ll1: -.2, ll2: -.1, rl1: .35, rl2: .5, tilt: .28 };
  function trickPose(kind, p, t) {
    const s = Math.sin(p * Math.PI), up = { la1: -2.8, la2: -3.05, ra1: 2.8, ra2: 3.05 };
    switch (kind) {
      case 'spin': return Object.assign({}, up, { ll1: -.05, ll2: .9, rl1: 0, rl2: 0, flip: Math.cos(p * Math.PI * 4), lift: s * 6 });
      case 'cart': return Object.assign({}, up, { la1: -2.4, ra1: 2.4, ll1: -.75, ll2: -.75, rl1: .75, rl2: .75, rot: ease(p) * Math.PI * 2, lift: s * 26, dx: (p - .5) * 60 });
      case 'hand': { const k = p < .25 ? ease(p / .25) : p > .75 ? ease((1 - p) / .25) : 1; return Object.assign({}, up, { ll1: -.08, ll2: -.08, rl1: .08 + Math.sin(t * 6) * .05, rl2: .08, rot: k * Math.PI, lift: k * 58 }); }
      case 'roll': return { la1: -.4, la2: .9, ra1: .4, ra2: -.9, ll1: -1.9, ll2: .8, rl1: 1.9, rl2: -.8, crouch: .9, rot: ease(p) * Math.PI * 2, dx: (p - .5) * 50, lift: s * 10 };
      case 'bridge': { const k = Math.sin(clamp(p, 0, 1) * Math.PI); return Object.assign({}, up, { ll1: -.45, ll2: .5, rl1: .45, rl2: -.5, rot: -k * Math.PI * .95, lift: k * 26 }); }
      case 'leap': return { la1: -2.2, la2: -2.4, ra1: 1.55, ra2: 1.6, ll1: -1.55, ll2: -1.6, rl1: 1.45, rl2: 1.5, lift: s * 70, dx: (p - .5) * 80, tilt: -.1 };
      case 'juggle': { const a = Math.sin(t * 14); return { la1: -.9 - a * .5, la2: -2.1 - a * .4, ra1: .9 - a * .5, ra2: 2.1 - a * .4, ll1: -.15, ll2: -.1, rl1: .15, rl2: .1, juggle: 1 }; }
      case 'hoop': return { la1: -2.6, la2: -2.9, ra1: 2.6, ra2: 2.9, ll1: -.18, ll2: -.12, rl1: .18, rl2: .12, tilt: Math.sin(t * 16) * .12, hoop: 1 };
      case 'silk': return Object.assign({}, up, { la1: -2.95, ra1: 2.95, ll1: -.9 * s, ll2: .2, rl1: .9 * s, rl2: -.2, lift: s * 95, silk: 1 });
      default: return { la1: -2.3, la2: -2.4, ra1: 2.3, ra2: 2.4, ll1: -.7, ll2: -.7, rl1: .7, rl2: .7, lift: s * 46 };
    }
  }

  // ---------- drawing ----------
  function arrowPath(ctx, x, y, r, lane) {
    const ang = [Math.PI, Math.PI / 2, -Math.PI / 2, 0][lane];
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(-.1 * r, -r * .92); ctx.lineTo(-.1 * r, -r * .38); ctx.lineTo(-r * .9, -r * .38); ctx.lineTo(-r * .9, r * .38); ctx.lineTo(-.1 * r, r * .38); ctx.lineTo(-.1 * r, r * .92); ctx.closePath();
    ctx.restore();
  }
  function star(ctx, x, y, r, n) { n = n || 5; ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * .45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
  function heart(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y + r * .7); ctx.bezierCurveTo(x - r * 1.4, y - r * .2, x - r * .6, y - r * 1.2, x, y - r * .4); ctx.bezierCurveTo(x + r * .6, y - r * 1.2, x + r * 1.4, y - r * .2, x, y + r * .7); ctx.closePath(); }

  function drawDancer(ctx, x, y, s, P, look, t, mood) {
    look = look || {}; const o = LOOK.outfit[look.outfit] || LOOK.outfit.purple, skin = SKIN[look.skin | 0] || SKIN[0], hc = HAIRC[look.hc | 0] || HAIRC[0];
    const L1 = 22, L2 = 22, T = 33, A1 = 16, A2 = 15;
    const legLen = (L1 + L2) * (1 - P.crouch * .28);
    ctx.save(); ctx.translate(x + (P.dx || 0) * s, y - (legLen + (P.lift || 0)) * s);
    // shadow on the floor
    ctx.save(); ctx.translate(0, (legLen + (P.lift || 0)) * s); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 2, 24 * s * (1 - clamp(P.lift || 0, 0, 90) / 180), 5 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.rotate(P.rot || 0); ctx.scale(s * (Math.abs(P.flip) < .15 ? .15 * Math.sign(P.flip || 1) : P.flip), s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pt = (x0, y0, a, l) => [x0 + Math.sin(a) * l, y0 + Math.cos(a) * l];
    const tilt = P.tilt || 0, neck = [Math.sin(tilt) * T, -Math.cos(tilt) * T], sh = [neck[0] * .9, neck[1] * .9];
    const tights = o.jazz ? '#22202e' : o.galaxy ? '#3b3590' : skin;
    const limb = (a, b, c, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); };
    const bend = P.crouch * 1.1;
    // back leg, back arm
    const hipL = [-3, 0], hipR = [3, 0];
    const kL = pt(hipL[0], hipL[1], P.ll1 - bend * .3, L1 * (1 - P.crouch * .15)), fL = pt(kL[0], kL[1], P.ll2 + bend * .5, L2), kR = pt(hipR[0], hipR[1], P.rl1 + bend * .3, L1 * (1 - P.crouch * .15)), fR = pt(kR[0], kR[1], P.rl2 - bend * .5, L2);
    limb(hipL, kL, fL, tights, 6.5); limb(hipR, kR, fR, tights, 6.5);
    ctx.fillStyle = o.jazz ? '#111' : '#fff'; [fL, fR].forEach(f => { ctx.beginPath(); ctx.arc(f[0], f[1], 3.2, 0, Math.PI * 2); ctx.fill(); });
    // torso (leotard)
    ctx.save(); ctx.beginPath(); ctx.moveTo(sh[0] - 7.5, sh[1]); ctx.lineTo(sh[0] + 7.5, sh[1]); ctx.lineTo(6.5, 2); ctx.lineTo(-6.5, 2); ctx.closePath();
    if (o.galaxy) { const g = ctx.createLinearGradient(0, sh[1], 0, 2); g.addColorStop(0, '#5b4bd6'); g.addColorStop(1, '#1e1b55'); ctx.fillStyle = g; } else ctx.fillStyle = o.c;
    ctx.fill(); ctx.clip();
    if (o.stripes) { ctx.fillStyle = '#fff'; for (let i = -40; i < 10; i += 8) ctx.fillRect(-12, i, 24, 4); }
    if (o.galaxy) { ctx.fillStyle = '#fff'; for (let i = 0; i < 7; i++) { ctx.globalAlpha = .5 + .5 * Math.sin(t * 3 + i); ctx.fillRect(-6 + (i * 37 % 12), sh[1] + 3 + (i * 13 % 26), 1.4, 1.4); } ctx.globalAlpha = 1; }
    if (o.sparkle) { ctx.fillStyle = '#fff7c2'; for (let i = 0; i < 6; i++) { ctx.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 4 + i * 1.7)); star(ctx, -5 + (i * 29 % 11), sh[1] + 4 + (i * 11 % 24), 1.8); ctx.fill(); } ctx.globalAlpha = 1; }
    if (o.sash) { ctx.strokeStyle = '#f5b301'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sh[0] - 8, sh[1]); ctx.lineTo(7, 0); ctx.stroke(); }
    ctx.restore();
    if (o.tutu) { ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#e9d8ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, 1, 17, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 3, 14, 3.5, 0, 0, Math.PI); ctx.stroke(); }
    if (o.jazz) { ctx.fillStyle = '#f5b301'; ctx.fillRect(-6.5, -2, 13, 3); }
    // arms
    const shL = [sh[0] - 6.5, sh[1] + 2], shR = [sh[0] + 6.5, sh[1] + 2];
    const eL = pt(shL[0], shL[1], P.la1 + tilt, A1), hL = pt(eL[0], eL[1], P.la2 + tilt, A2), eR = pt(shR[0], shR[1], P.ra1 + tilt, A1), hR = pt(eR[0], eR[1], P.ra2 + tilt, A2);
    limb(shL, eL, hL, skin, 5.5); limb(shR, eR, hR, skin, 5.5);
    if (o.galaxy || o.jazz) { ctx.strokeStyle = o.galaxy ? '#3b3590' : '#22202e'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(shL[0], shL[1]); ctx.lineTo(eL[0], eL[1]); ctx.moveTo(shR[0], shR[1]); ctx.lineTo(eR[0], eR[1]); ctx.stroke(); }
    // head and hair
    const hx = neck[0] * 1.32, hy = neck[1] - 10;
    const hairBack = () => { ctx.fillStyle = hc; const h = look.hair || 'bun';
      if (h === 'long') { ctx.beginPath(); ctx.moveTo(hx - 9, hy); ctx.quadraticCurveTo(hx - 12, hy + 22, hx - 4 + Math.sin(t * 5) * 2, hy + 26); ctx.lineTo(hx + 6, hy + 24); ctx.quadraticCurveTo(hx + 12, hy + 14, hx + 9, hy); ctx.fill(); }
      if (h === 'pony') { ctx.beginPath(); ctx.moveTo(hx - 7, hy - 6); ctx.quadraticCurveTo(hx - 20 + Math.sin(t * 7) * 4, hy + 2, hx - 15 + Math.sin(t * 7) * 6, hy + 18); ctx.quadraticCurveTo(hx - 10, hy + 4, hx - 3, hy - 6); ctx.fill(); } };
    hairBack();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hx, hy, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hc; const h = look.hair || 'bun';
    ctx.beginPath(); ctx.arc(hx, hy - 1.5, 9.3, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    if (h === 'bun' || h === 'crown') { ctx.beginPath(); ctx.arc(hx, hy - 11, 5, 0, Math.PI * 2); ctx.fill(); }
    if (h === 'pigtails') { [-1, 1].forEach(k => { ctx.beginPath(); ctx.arc(hx + k * 11, hy - 2 + Math.sin(t * 8 + k) * 1.5, 4.5, 0, Math.PI * 2); ctx.fill(); }); }
    if (h === 'curly') { for (let i = 0; i < 7; i++) { const a = Math.PI * (1 + i / 6); ctx.beginPath(); ctx.arc(hx + Math.cos(a) * 9, hy - 1 + Math.sin(a) * 9, 4, 0, Math.PI * 2); ctx.fill(); } }
    if (h === 'crown') { ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(hx - 7, hy - 8); ctx.lineTo(hx - 7, hy - 15); ctx.lineTo(hx - 3.5, hy - 11); ctx.lineTo(hx, hy - 17); ctx.lineTo(hx + 3.5, hy - 11); ctx.lineTo(hx + 7, hy - 15); ctx.lineTo(hx + 7, hy - 8); ctx.closePath(); ctx.fill(); }
    // face
    ctx.fillStyle = '#2a1a1a'; ctx.beginPath(); ctx.arc(hx - 3.2, hy + 1, 1.2, 0, Math.PI * 2); ctx.arc(hx + 3.2, hy + 1, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2a1a1a'; ctx.lineWidth = 1.2; ctx.beginPath();
    if (mood === 'oops') ctx.arc(hx, hy + 5, 1.6, 0, Math.PI * 2); else ctx.arc(hx, hy + 3.2, 3, .15 * Math.PI, .85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,150,.35)'; ctx.beginPath(); ctx.arc(hx - 5.5, hy + 3.5, 1.8, 0, Math.PI * 2); ctx.arc(hx + 5.5, hy + 3.5, 1.8, 0, Math.PI * 2); ctx.fill();
    // props
    if (P.juggle) { ['#ff5d9e', '#4cc9ff', '#ffd23f'].forEach((c, i) => { const a = t * 6 + i * 2.1; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(Math.cos(a) * 14 + sh[0], sh[1] - 24 - Math.abs(Math.sin(a)) * 22, 3.6, 0, Math.PI * 2); ctx.fill(); }); }
    if (P.hoop) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(Math.sin(t * 16) * 3, -6, 19, 5, Math.sin(t * 16) * .15, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }

  function drawStage(ctx, W, H, kind, world, t, beat) {
    const m = wmeta(world);
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, m.sky[0]); sky.addColorStop(1, m.sky[1]); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const floorY = H * .8;
    if (kind === 'theatre') {
      ctx.fillStyle = '#5c0f1f'; ctx.fillRect(0, 0, W, H * .12);
      for (const side of [0, 1]) { ctx.fillStyle = '#8f1530'; ctx.beginPath(); const x0 = side ? W : 0, d = side ? -1 : 1; ctx.moveTo(x0, 0); ctx.lineTo(x0 + d * W * .2, 0); ctx.quadraticCurveTo(x0 + d * W * .08, H * .5, x0 + d * W * .14, floorY); ctx.lineTo(x0, floorY); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 2; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x0 + d * W * .05 * i, 0); ctx.lineTo(x0 + d * W * .035 * i, floorY); ctx.stroke(); } }
    } else if (kind === 'spot' || kind === 'night') {
      if (kind === 'night') { ctx.fillStyle = '#fff'; const r = rng(7); for (let i = 0; i < 40; i++) { ctx.globalAlpha = .3 + .7 * Math.abs(Math.sin(t + i)); ctx.fillRect(r() * W, r() * floorY * .8, 1.6, 1.6); } ctx.globalAlpha = 1; ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(W * .8, H * .18, H * .07, 0, Math.PI * 2); ctx.fill(); }
      const cols = kind === 'spot' ? ['#ff5d9e', '#4cc9ff', '#ffd23f'] : ['#ffffff'];
      cols.forEach((c, i) => { const sx = W * (cols.length > 1 ? .2 + i * .3 : .5), sw = Math.sin(t * .9 + i * 2) * W * .12; ctx.fillStyle = c; ctx.globalAlpha = .13; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(W / 2 + sw - W * .14, floorY); ctx.lineTo(W / 2 + sw + W * .14, floorY); ctx.fill(); });
      ctx.globalAlpha = 1;
    } else if (kind === 'bigtop') {
      for (let i = 0; i < 10; i++) { ctx.fillStyle = i % 2 ? '#d9343a' : '#f6efe2'; ctx.beginPath(); ctx.moveTo(W / 2, -H * .1); ctx.lineTo(W * i / 10 - W * .05, floorY); ctx.lineTo(W * (i + 1) / 10 - W * .05, floorY); ctx.fill(); }
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, W, floorY);
    } else if (kind === 'beach') {
      const g = ctx.createLinearGradient(0, 0, 0, floorY); g.addColorStop(0, '#ff9a5a'); g.addColorStop(.6, '#ff5d9e'); g.addColorStop(1, '#5b2a86'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, floorY);
      ctx.fillStyle = '#ffd97a'; ctx.beginPath(); ctx.arc(W / 2, floorY * .78, H * .12, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#3a6fb0'; ctx.fillRect(0, floorY * .78, W, floorY * .22);
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, floorY * (.82 + i * .045)); for (let x = 0; x <= W; x += 20) ctx.lineTo(x, floorY * (.82 + i * .045) + Math.sin(x / 30 + t * 2 + i) * 2); ctx.stroke(); }
    } else { // studio: mirror wall and barre
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(W * .06, H * .12, W * .88, floorY - H * .14);
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(W * .06 + W * .22 * i, H * .12); ctx.lineTo(W * .06 + W * .22 * i, floorY - 2); ctx.stroke(); }
      ctx.strokeStyle = '#d9b27a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(W * .04, floorY * .7); ctx.lineTo(W * .96, floorY * .7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `700 ${Math.round(H * .045)}px Fredoka, Nunito, sans-serif`; ctx.textAlign = 'center'; ctx.globalAlpha = .14; ctx.fillText('ASCENDANCE', W / 2, floorY * .62); ctx.globalAlpha = 1;
    }
    // floor
    const f = ctx.createLinearGradient(0, floorY, 0, H); f.addColorStop(0, kind === 'beach' ? '#e9c88f' : kind === 'bigtop' ? '#7a4a2a' : '#a8763f'); f.addColorStop(1, kind === 'beach' ? '#caa46a' : '#5a3a1e'); ctx.fillStyle = f; ctx.fillRect(0, floorY, W, H - floorY);
    if (kind !== 'beach') { ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.lineWidth = 1; for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + (i - 3) * W * .02, floorY); ctx.lineTo(W / 2 + (i - 3) * W * .3, H); ctx.stroke(); } }
    // beat glow on the floor
    ctx.fillStyle = `rgba(255,255,255,${.06 + .1 * Math.max(0, 1 - (beat % 1) * 3)})`; ctx.beginPath(); ctx.ellipse(W / 2, floorY + (H - floorY) * .45, W * .28, (H - floorY) * .32, 0, 0, Math.PI * 2); ctx.fill();
    return floorY + (H - floorY) * .5;
  }

  // ---------- music: made with Web Audio ----------
  const PROG = [[0, 7, 9, 5], [0, 5, 7, 5], [9, 5, 0, 7], [0, 9, 5, 7], [0, 4, 5, 7]];
  const PENT = [0, 2, 4, 7, 9, 12, 14, 16];
  function Synth() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    const ac = new AC(), master = ac.createGain(); master.gain.value = localStorage.getItem('ss_mute') === '1' ? 0 : .8; master.connect(ac.destination);
    const nb = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const env = (g, t, a, v, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
    return { ac, master,
      kick(t) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); env(g, t, .004, .9, .2); o.connect(g).connect(master); o.start(t); o.stop(t + .25); },
      clap(t) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = .8; env(g, t, .002, .45, .14); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + .2); },
      hat(t, v) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; f.type = 'highpass'; f.frequency.value = 7500; env(g, t, .001, v || .12, .045); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + .08); },
      bass(t, fq, dur) { const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = fq; f.type = 'lowpass'; f.frequency.value = 420; env(g, t, .01, .22, dur); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + dur + .05); },
      pad(t, fqs, dur) { fqs.forEach(fq => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = fq; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.035, t + .25); g.gain.linearRampToValueAtTime(.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .05); }); },
      pluck(fq, v) { const t = ac.currentTime, o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o2.type = 'triangle'; o.frequency.value = fq; o2.frequency.value = fq * 2; env(g, t, .004, v || .12, .28); o.connect(g); o2.connect(g); g.connect(master); o.start(t); o2.start(t); o.stop(t + .35); o2.stop(t + .35); },
      ding() { [880, 1320, 1760].forEach((f, i) => { const t = ac.currentTime + i * .07, o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; env(g, t, .005, .15, .3); o.connect(g).connect(master); o.start(t); o.stop(t + .4); }); },
      boo() { const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(140, t + .15); env(g, t, .005, .08, .14); o.connect(g).connect(master); o.start(t); o.stop(t + .2); } };
  }

  // ---------- a stage: chart from a seed ----------
  function makeStage(world, ch, n, opts) {
    const showcase = n === 'S', d = (ch - 1) * 8 + (showcase ? 9 : n), r = rng(hash(world + ':' + ch + '-' + n));
    const bpm = Math.round(clamp(88 + d * 2.4 + (showcase ? 8 : 0), 88, 150));
    const bars = showcase ? 20 : 14, lead = 4, beats = lead + bars * 4, spb = 60 / bpm;
    let twist = null; if (!showcase && n > 1) twist = ['fast', 'spot', 'hold', 'double', 'coins'][Math.floor(r() * 5 + d) % 5];
    if (opts && opts.encore) twist = ['fast', 'spot', 'hold', 'double', 'coins'][Math.floor(r() * 5)];
    const prog = PROG[Math.floor(r() * PROG.length)], notes = [];
    const pOn = clamp(.5 + d * .03, .5, .92), pOff = clamp(.06 + d * .025, .06, .55) + (twist === 'double' ? .05 : 0), pHold = twist === 'hold' ? .28 : clamp(d * .006, 0, .1);
    // a 2-bar motif, repeated with changes, so it feels like a tune
    const motif = []; for (let i = 0; i < 16; i++) motif.push({ on: i % 2 ? r() < pOff : r() < pOn, lane: Math.floor(r() * 4) });
    let busy = -1;
    for (let i = 0; i < bars * 8; i++) {
      const tb = lead + i / 2; if (tb >= beats - 2) break; if (tb < busy) continue;
      const m = motif[i % 16]; let on = m.on, lane = m.lane;
      if (Math.floor(i / 16) % 2 === 1 && r() < .35) { on = i % 2 ? r() < pOff : r() < pOn; lane = Math.floor(r() * 4); }
      if (i % 8 === 0) on = true;
      if (!on) continue;
      const nt = { t: tb * spb, lane, beat: tb, bar: Math.floor((tb - lead) / 4) };
      if (i % 2 === 0 && r() < pHold && tb + 2 < beats - 2) { nt.hold = (1 + Math.floor(r() * 2)) * spb; busy = tb + nt.hold / spb + .5; }
      if (twist === 'coins' && r() < .18) nt.coin = 1;
      notes.push(nt);
      if (!nt.hold && (twist === 'double' || d > 14) && i % 4 === 0 && r() < (twist === 'double' ? .45 : .15)) notes.push({ t: nt.t, lane: (lane + 2) % 4, beat: tb, bar: nt.bar, coin: nt.coin });
    }
    return { world, ch, n, showcase, bpm, spb, beats, lead, notes, twist, prog, key: wmeta(world).key, speed: twist === 'fast' ? 1.45 : 1 + Math.min(d, 30) * .012 };
  }

  // ---------- the game screen ----------
  const CSS = `<style id="ss-css">
  .ss{position:fixed;inset:0;z-index:100;background:radial-gradient(120% 70% at 50% 0,#3b1d6e 0,#1a0f33 55%,#0f0820 100%);color:#f6f0ff;font:16px/1.45 Nunito,system-ui,sans-serif;overflow:auto;overscroll-behavior:contain;-webkit-user-select:none;user-select:none}
  .ss *{box-sizing:border-box}:where(.ss) button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}
  .ss h2{font:600 26px/1.1 Fredoka,Nunito,sans-serif;margin:0 0 4px}.ss h3{font:600 19px/1.15 Fredoka,Nunito,sans-serif;margin:0 0 6px}.ss .sub{color:#c9bde6;font-size:14px;margin:0 0 10px}
  .ss-bar{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:8px;padding:max(10px,env(safe-area-inset-top)) 12px 10px;background:#1a0f33e6;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-bottom:1px solid #ffffff14}
  .ss-x{width:42px;height:42px;border-radius:12px;background:#2d1d52;display:grid;place-items:center;flex:none}
  .ss-ttl{flex:1;min-width:0;font:600 23px/1 Fredoka,Nunito,sans-serif;background:linear-gradient(#fff1b8,#ffd23f 55%,#ff9a3d);-webkit-background-clip:text;background-clip:text;color:transparent;white-space:nowrap}
  .ss-ttl small{display:block;font:700 12px/1.3 Nunito,sans-serif;-webkit-text-fill-color:#c9bde6;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ss-coin{display:inline-flex;align-items:center;gap:6px;background:#2d1d52;border-radius:99px;padding:6px 12px;font-weight:800;white-space:nowrap}
  .ss-coin i{width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff3a8,#ffc21a 55%,#d48a00);box-shadow:inset 0 0 0 1.5px #b87400}
  .ss-kids,.ss-worlds,.ss-cats{overscroll-behavior-x:contain}
  .ss-kids{display:flex;gap:6px;overflow:auto;padding:10px 12px 0}.ss-kid{padding:6px 13px;border-radius:99px;background:#2d1d52;font-weight:800;white-space:nowrap}.ss-kid.on{background:#ffd23f;color:#2a1a00}
  .ss-main{max-width:680px;margin:0 auto;padding:12px 12px calc(90px + env(safe-area-inset-bottom))}
  .ss-tabs{position:fixed;left:0;right:0;bottom:0;z-index:5;display:flex;justify-content:center;gap:4px;padding:6px 8px calc(6px + env(safe-area-inset-bottom));background:#150b2bf2;border-top:1px solid #ffffff1a}
  .ss-tab{flex:1;max-width:150px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 2px;border-radius:14px;font-weight:800;font-size:12px;color:#b3a6d6;min-height:54px}
  .ss-tab svg{width:24px;height:24px}.ss-tab.on{color:#ffd23f;background:#ffd23f1c}
  .ss-worlds{display:flex;gap:8px;overflow:auto;margin:0 0 12px;padding-bottom:2px}.ss-world{flex:none;padding:9px 14px;border-radius:14px;background:#2d1d52;border:2px solid transparent;font-weight:800;display:flex;gap:8px;align-items:center}
  .ss-world.on{border-color:var(--wc);background:#3a2668}.ss-world b{width:12px;height:12px;border-radius:50%;background:var(--wc)}
  .ss-card{background:#2a1a4d;border:1px solid #ffffff17;border-radius:18px;padding:14px;margin-bottom:12px}
  .ss-info{display:flex;gap:12px;align-items:center;background:linear-gradient(135deg,#3a2668,#2a1a4d);border-radius:18px;padding:12px 14px;margin-bottom:12px}
  .ss-info .ss-num{font:600 30px/1 Fredoka,sans-serif;color:#ffd23f;min-width:44px;text-align:center}.ss-info p{margin:0;font-size:14px;color:#ddd2f5}
  .ss-ch{border-radius:18px;padding:14px;margin-bottom:12px;background:linear-gradient(160deg,var(--c1),var(--c2));position:relative;overflow:hidden}
  .ss-ch.lk{filter:saturate(.35) brightness(.75)}
  .ss-ch .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px}
  .ss-ch .hd small{display:block;font-size:13px;color:#ffffffc0;font-weight:700}
  .ss-path{display:grid;grid-template-columns:repeat(4,1fr);gap:12px 10px}
  .ss-node{aspect-ratio:1;border-radius:50%;background:#ffffff26;border:3px solid #ffffff55;font:600 20px/1 Fredoka,sans-serif;display:grid;place-items:center;position:relative;box-shadow:0 5px 0 #0004}
  .ss-node.done{background:#2fbf71;border-color:#bff5d6}.ss-node.cur{background:#ffd23f;border-color:#fff4c2;color:#3a2600;animation:ssPulse 1.3s infinite}
  .ss-node.lk{background:#00000040;border-color:#ffffff22;color:#ffffff60;box-shadow:none}
  .ss-node .st{position:absolute;bottom:-9px;left:50%;transform:translateX(-50%);display:flex;gap:1px}.ss-node .st svg{width:12px;height:12px}
  .ss-node .tw{position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;background:#fff;color:#7e54c6;font:900 11px/20px Nunito;text-align:center}
  .ss-show{margin-top:16px;display:flex;align-items:center;gap:12px;width:100%;text-align:left;border-radius:16px;padding:12px;background:#00000033;border:2px dashed #ffffff55}
  .ss-show.open{background:linear-gradient(135deg,#ffd23f,#ff9a3d);color:#3a2000;border:0;box-shadow:0 5px 0 #0004}.ss-show.done{border-style:solid;border-color:#bff5d6}
  .ss-show svg{width:34px;height:34px;flex:none}.ss-show small{display:block;font-weight:700;opacity:.85}
  .ss-lock{display:inline-flex;gap:5px;align-items:center;font-size:12px;font-weight:800;background:#00000040;border-radius:99px;padding:3px 9px}
  @keyframes ssPulse{0%,100%{box-shadow:0 5px 0 #0004,0 0 0 0 #ffd23f99}50%{box-shadow:0 5px 0 #0004,0 0 0 12px #ffd23f00}}
  .ss-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:#ff5d9e;color:#fff;border-radius:14px;padding:12px 18px;font-weight:800;min-height:48px;box-shadow:0 4px 0 #b02a68}
  .ss-btn.gold{background:#ffd23f;color:#3a2600;box-shadow:0 4px 0 #b88a00}.ss-btn.alt{background:#3a2668;box-shadow:0 4px 0 #1d1236}.ss-btn:active{transform:translateY(3px);box-shadow:none}.ss-btn:disabled{opacity:.5}
  .ss-play{position:fixed;inset:0;z-index:110;background:#0b0618;display:flex;flex-direction:column;align-items:center;justify-content:center;touch-action:none}
  .ss-play canvas{display:block;touch-action:none}
  .ss-q{position:absolute;top:max(10px,env(safe-area-inset-top));left:10px;width:40px;height:40px;border-radius:12px;background:#0008;color:#fff;display:grid;place-items:center;z-index:2}
  .ss-mute{position:absolute;top:max(10px,env(safe-area-inset-top));right:10px;width:40px;height:40px;border-radius:12px;background:#0008;color:#fff;display:grid;place-items:center;z-index:2}
  .ss-over{position:absolute;inset:0;display:grid;place-items:center;background:#0b0618d9;padding:16px;text-align:center;z-index:3;overflow:auto}
  .ss-over .box{max-width:380px;width:100%}
  .ss-res-stars{display:flex;justify-content:center;gap:6px;margin:10px 0}.ss-res-stars svg{width:54px;height:54px;filter:drop-shadow(0 3px 0 #0006)}
  .ss-res-stars svg.on{animation:ssPop .5s both}.ss-res-stars svg:nth-child(2){animation-delay:.2s}.ss-res-stars svg:nth-child(3){animation-delay:.4s}
  @keyframes ssPop{0%{transform:scale(0) rotate(-40deg)}70%{transform:scale(1.25)}100%{transform:scale(1)}}
  .ss-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}.ss-stats div{background:#2a1a4d;border-radius:12px;padding:8px}.ss-stats b{display:block;font:600 20px Fredoka,sans-serif}.ss-stats span{font-size:12px;color:#c9bde6}
  .ss-judges{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0}.ss-judges div{background:#fff;color:#2a1a4d;border-radius:12px;padding:8px 4px;animation:ssPop .5s both}.ss-judges b{display:block;font:600 30px Fredoka,sans-serif;color:#7e54c6}
  .ss-judges div:nth-child(2){animation-delay:.3s}.ss-judges div:nth-child(3){animation-delay:.6s}
  .ss-btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px}
  .ss-wr{display:grid;grid-template-columns:1fr;gap:12px}@media(min-width:620px){.ss-wr{grid-template-columns:260px 1fr}}
  .ss-prev{background:#120a26;border-radius:18px;overflow:hidden}.ss-prev canvas{display:block;width:100%;height:auto}
  .ss-cats{display:flex;gap:6px;overflow:auto;margin-bottom:10px}.ss-cat{padding:8px 13px;border-radius:12px;background:#2d1d52;font-weight:800;white-space:nowrap}.ss-cat.on{background:#ffd23f;color:#3a2600}
  .ss-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px}
  .ss-it{background:#2a1a4d;border:2px solid #ffffff17;border-radius:14px;padding:8px;display:flex;flex-direction:column;align-items:center;gap:4px;font-weight:800;font-size:13px;text-align:center;min-height:120px}
  .ss-it.on{border-color:#ffd23f;background:#3a2a1a}.ss-it canvas{width:72px;height:72px}.ss-it .pr{display:inline-flex;gap:4px;align-items:center;font-size:12px;color:#ffd23f}.ss-it .pr i{width:12px;height:12px;border-radius:50%;background:#ffc21a}
  .ss-it .ow{font-size:11px;color:#9be7b9}.ss-it.lk{opacity:.55}
  .ss-sw{display:flex;gap:8px;flex-wrap:wrap}.ss-sw button{width:38px;height:38px;border-radius:50%;box-shadow:inset 0 0 0 2px #0004}.ss-sw button.on{box-shadow:0 0 0 3px #ffd23f}
  .ss input[type=text]{width:100%;background:#2d1d52;border:2px solid #ffffff22;border-radius:12px;padding:10px 12px;color:#fff;font:inherit;-webkit-user-select:text;user-select:text}
  .ss-quiz{text-align:center;max-width:520px;margin:0 auto}.ss-quiz .q{font:600 22px/1.25 Fredoka,sans-serif;margin:16px 0}.ss-ans{display:grid;gap:10px}
  .ss-ans button{background:#2d1d52;border:2px solid #ffffff22;border-radius:14px;padding:14px;font-weight:800;min-height:54px}.ss-ans button.ok{background:#2fbf71;border-color:#bff5d6}.ss-ans button.no{background:#c2334f;border-color:#ffb3c2}
  .ss-dots{display:flex;gap:6px;justify-content:center}.ss-dots i{width:10px;height:10px;border-radius:50%;background:#ffffff30}.ss-dots i.on{background:#ffd23f}
  .ss-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translateX(-50%);background:#ffd23f;color:#3a2600;font-weight:800;padding:10px 16px;border-radius:14px;z-index:130;box-shadow:0 6px 20px #0006;text-align:center;max-width:90vw}
  </style>`;
  const ICON = {
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 17l-5.8 3.3 1.4-6.4L2.7 9.5l6.5-.7z"/></svg>',
    me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><path d="M12 8v7M6 10l6-1 6-3M9 22l3-7 3 7"/></svg>',
    shop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>',
    quiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    x: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    sound: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/></svg>',
    mute: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l4 6M21 9l-4 6"/></svg>',
    lock: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zm0 4H6v1a2 2 0 0 0 1 1.7zm10 0v2.7A2 2 0 0 0 18 8V7z"/></svg>' };
  const starSvg = (on, sz) => `<svg viewBox="0 0 24 24" class="${on ? 'on' : ''}" width="${sz || 12}" height="${sz || 12}"><path d="M12 2.8l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 17l-5.8 3.3 1.4-6.4L2.7 9.5l6.5-.7z" fill="${on ? '#ffd23f' : '#ffffff30'}" stroke="${on ? '#b88a00' : 'none'}" stroke-width="1"/></svg>`;

  let ROOT = null, S = null;
  function open(o) {
    if (!document.getElementById('ss-css')) document.head.insertAdjacentHTML('beforeend', CSS);
    close(true);
    S = { kids: o.kids, kid: o.kid || o.kids[0].id, api: o.api, onClose: o.onClose, onChange: o.onChange, tab: 'map', world: null, cat: 'outfit', data: {}, quiz: null };
    ROOT = document.createElement('div'); ROOT.className = 'ss'; document.body.appendChild(ROOT); document.body.style.overflow = 'hidden';
    changed(); load();
  }
  // the parent app keeps the history (site/back.js): it asks how much is open, and says when back was pressed
  const changed = () => { if (S && S.onChange) S.onChange(); }, depth = () => (ROOT ? 1 : 0) + (PLAY ? 1 : 0);
  function back() { if (!PLAY) return close(); if (PLAY.paused) { stopPlay(); render(); } else quitPlay(); } // mid-dance: pause first, then the map
  function close(silent) {
    if (!ROOT) return; stopPlay(); ROOT.remove(); ROOT = null; document.body.style.overflow = '';
    if (!silent) { changed(); if (S && S.onClose) S.onClose(); }
  }
  const D = () => S.data[S.kid];
  async function load(keepWorld) {
    draw('<div class="ss-card" style="text-align:center;margin-top:30px">Warming up…</div>');
    try { S.data[S.kid] = await S.api.get(S.kid); } catch (e) { draw(`<div class="ss-card">Could not open the game: ${esc(e.message)}</div>`); return; }
    const d = D(); if (!d.worlds.length) d.worlds = [{ id: 'dance', levels: [], tricks: [] }];
    if (!keepWorld || !d.worlds.some(w => w.id === S.world)) S.world = (d.worlds.find(w => w.id === (d.state.world || '')) || d.worlds[0]).id;
    render();
  }
  const look = () => Object.assign({ outfit: 'purple', hair: 'bun', stage: 'studio', fx: 'hearts', skin: 0, hc: 0 }, (D().state || {}).look || {});
  const coins = () => (D().state || {}).coins || 0;
  const best = () => (D().state || {}).best || {};
  const unlocked = () => D().start + D().per_class * D().classes;
  function chapters(w) {
    const lv = w.levels.length ? w.levels : [{ name: 'Level 1', complete: false, done: 0, total: 0, none: 1 }], out = [];
    lv.forEach((l, i) => out.push({ ch: i + 1, name: l.name, real: l, open: i === 0 || !!lv[i - 1].complete, why: i ? `Finish ${lv[i - 1].name} at the studio to open` : '', size: 8 }));
    out.push({ ch: lv.length + 1, name: 'Encore', encore: 1, open: !!w.levels.length && !!lv[lv.length - 1].complete, why: 'Finish every level at the studio to open', size: 30 });
    return out;
  }
  function stageOpen(w, c, n) {
    if (!c.open) return { ok: false, why: c.why };
    if (n === 'S') { for (let i = 1; i <= 8; i++) if (!best()[w.id + ':' + c.ch + '-' + i]) return { ok: false, why: 'Finish all 8 stages first' }; return { ok: true }; }
    const idx = (c.ch - 1) * 8 + n; return idx <= unlocked() ? { ok: true } : { ok: false, why: 'Go to class to open more', cls: true };
  }
  function draw(html) {
    if (!ROOT) return;
    const kidsBar = S.kids.length > 1 ? `<div class="ss-kids">${S.kids.map(k => `<button class="ss-kid ${k.id === S.kid ? 'on' : ''}" data-ss="kid" data-k="${k.id}">${esc(k.first)}</button>`).join('')}</div>` : '';
    const d = S.data[S.kid];
    ROOT.innerHTML = `<div class="ss-bar"><button class="ss-x" data-ss="close" aria-label="Back to the parent app">${ICON.back}</button><div class="ss-ttl">Star Stage<small>${d ? esc(((d.state || {}).look || {}).name || d.student.first) + "'s dancer" : 'Ascendance Academy'}</small></div>${d ? `<span class="ss-coin"><i></i><span data-coins>${coins()}</span></span>` : ''}</div>
      ${kidsBar}<div class="ss-main">${html}</div>
      <nav class="ss-tabs">${[['map', 'Stages', ICON.map], ['dancer', 'My dancer', ICON.me], ['shop', 'Shop', ICON.shop], ['quiz', 'Quiz', ICON.quiz]].map(([k, t, ic]) => `<button class="ss-tab ${S.tab === k ? 'on' : ''}" data-ss="tab" data-t="${k}">${ic}${t}</button>`).join('')}</nav>`;
    ROOT.querySelectorAll('canvas[data-prev]').forEach(drawPreview);
  }
  function render() { if (!D()) return; draw(S.tab === 'map' ? mapHtml() : S.tab === 'dancer' ? dancerHtml() : S.tab === 'shop' ? shopHtml() : quizHtml()); if (S.tab !== 'quiz' || !S.quiz) startPreviews(); }
  function mapHtml() {
    const d = D(), w = d.worlds.find(x => x.id === S.world) || d.worlds[0], m = wmeta(w.id), b = best();
    const totalStars = Object.values(b).reduce((a, x) => a + (x.stars || 0), 0);
    let curFound = false;
    return `${d.worlds.length > 1 ? `<div class="ss-worlds">${d.worlds.map(x => `<button class="ss-world ${x.id === w.id ? 'on' : ''}" style="--wc:${wmeta(x.id).c}" data-ss="world" data-w="${x.id}"><b></b>${esc(wmeta(x.id).t)}</button>`).join('')}</div>` : ''}
      <div class="ss-info"><div class="ss-num">${d.classes}</div><p><b>${d.classes === 1 ? 'class' : 'classes'} at Ascendance so far.</b> Every class opens ${d.per_class} more stages. Finish a level at the studio to open the next chapter.${totalStars ? ` You have <b>${totalStars}</b> game stars.` : ''}</p></div>
      ${(w.tricks || []).length ? `<div class="ss-card" style="padding:10px 14px"><b>Your star tricks:</b> <span class="sub" style="margin:0">${esc(w.tricks.slice(-6).join(', '))}</span><div class="sub" style="margin:4px 0 0;font-size:12px">Skills your teacher ticked off. Fill the star meter to do them on stage!</div></div>` : ''}
      ${chapters(w).filter(c => !c.encore || c.open || w.levels.length).map(c => {
        const nodes = []; const size = c.encore ? Math.min(c.size, Math.max(8, Object.keys(b).filter(k => k.startsWith(w.id + ':' + c.ch + '-')).length + 4)) : 8;
        for (let n = 1; n <= size; n++) {
          const k = w.id + ':' + c.ch + '-' + n, bb = b[k], o = stageOpen(w, c, n), cur = o.ok && !bb && !curFound; if (cur) curFound = true;
          const tw = makeStage(w.id, c.ch, n, { encore: c.encore }).twist;
          nodes.push(`<button class="ss-node ${bb ? 'done' : cur ? 'cur' : o.ok ? '' : 'lk'}" data-ss="play" data-c="${c.ch}" data-n="${n}" ${o.ok ? '' : `data-why="${esc(o.why)}"`} aria-label="Stage ${n}${o.ok ? '' : ' (locked)'}">${o.ok ? n : ICON.lock}${tw && o.ok && !bb ? `<span class="tw">!</span>` : ''}${bb ? `<span class="st">${[1, 2, 3].map(i => starSvg(i <= bb.stars)).join('')}</span>` : ''}</button>`);
        }
        const so = stageOpen(w, c, 'S'), sb = b[w.id + ':' + c.ch + '-S'];
        return `<section class="ss-ch ${c.open ? '' : 'lk'}" style="--c1:${m.sky[1]};--c2:${m.sky[0]}"><div class="hd"><div><h3>${esc(c.encore ? 'Encore' : c.name)}</h3><small>${c.encore ? 'Endless stages for real stars' : c.real && !c.real.none ? `At the studio: ${c.real.done} of ${c.real.total} skills${c.real.complete ? ', level complete!' : ''}` : esc(m.t)}</small></div>${c.open ? '' : `<span class="ss-lock">${ICON.lock} ${esc(c.why)}</span>`}</div>
          <div class="ss-path">${nodes.join('')}</div>
          ${c.encore ? '' : `<button class="ss-show ${sb ? 'done' : so.ok ? 'open' : ''}" data-ss="play" data-c="${c.ch}" data-n="S" ${so.ok ? '' : `data-why="${esc(so.why || c.why)}"`}>${ICON.trophy}<span><b>The ${esc(c.name)} Showcase</b><small>${sb ? `Passed with ${sb.stars} star${sb.stars > 1 ? 's' : ''}. Play again?` : so.ok ? 'Dance for the judges!' : esc(so.why || c.why)}</small></span></button>`}</section>`;
      }).join('')}`;
  }
  function dancerHtml() {
    const L = look(), d = D();
    return `<div class="ss-wr"><div class="ss-prev"><canvas data-prev="big" width="520" height="560"></canvas></div><div>
      <div class="ss-card"><h3>Dancer name</h3><input type="text" maxlength="16" data-ss-name value="${esc(L.name || d.student.first)}" placeholder="${esc(d.student.first)}"><button class="ss-btn alt" style="margin-top:10px" data-ss="savename">Save name</button></div>
      <div class="ss-card"><h3>Skin</h3><div class="ss-sw">${SKIN.map((c, i) => `<button class="${(L.skin | 0) === i ? 'on' : ''}" style="background:${c}" data-ss="wear" data-slot="skin" data-v="${i}" aria-label="Skin ${i + 1}"></button>`).join('')}</div>
      <h3 style="margin-top:14px">Hair colour</h3><div class="ss-sw">${HAIRC.map((c, i) => `<button class="${(L.hc | 0) === i ? 'on' : ''}" style="background:${c}" data-ss="wear" data-slot="hc" data-v="${i}" aria-label="Hair colour ${i + 1}"></button>`).join('')}</div></div>
      <div class="ss-card"><h3>What you're wearing</h3><p class="sub">${esc(LOOK.outfit[L.outfit] ? LOOK.outfit[L.outfit].t : '')}, ${esc((LOOK.hair[L.hair] || {}).t || '')} hair, ${esc((LOOK.stage[L.stage] || {}).t || '')} stage, ${esc((LOOK.fx[L.fx] || {}).t || '')}.</p><button class="ss-btn gold" data-ss="tab" data-t="shop">Get new looks in the shop</button></div></div></div>`;
  }
  function shopHtml() {
    const L = look(), d = D(), own = (d.state || {}).owned || [], items = d.items || {};
    const anyLevel = d.worlds.some(w => w.levels.some(l => l.complete));
    const cats = [['outfit', 'Outfits'], ['hair', 'Hair'], ['stage', 'Stages'], ['fx', 'Sparkles']];
    const list = Object.keys(LOOK[S.cat]).filter(k => items[S.cat + ':' + k] !== undefined);
    return `<div class="ss-cats">${cats.map(([k, t]) => `<button class="ss-cat ${S.cat === k ? 'on' : ''}" data-ss="cat" data-c="${k}">${t}</button>`).join('')}</div>
      <p class="sub">Coins come from playing stages and the daily quiz. Tap something you own to wear it.</p>
      <div class="ss-items">${list.map(k => {
        const id = S.cat + ':' + k, price = items[id], has = price === 0 || own.includes(id) || (price < 0 && anyLevel), on = L[S.cat] === k;
        return `<button class="ss-it ${on ? 'on' : ''} ${price < 0 && !anyLevel ? 'lk' : ''}" data-ss="${has ? 'wear' : price < 0 ? 'need' : 'buy'}" data-slot="${S.cat}" data-v="${k}" data-price="${price}"><canvas data-prev="${S.cat}" data-v="${k}" width="144" height="144"></canvas>${esc(LOOK[S.cat][k].t)}
          ${on ? '<span class="ow">Wearing</span>' : has ? '<span class="ow">Yours</span>' : price < 0 ? '<span class="ow" style="color:#ffd23f">Finish a level at the studio</span>' : `<span class="pr"><i></i>${price}</span>`}</button>`;
      }).join('')}</div>`;
  }
  function quizHtml() {
    const d = D(), done = (d.state || {}).quiz_on === new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date());
    const q = S.quiz;
    if (!q) return `<div class="ss-quiz"><div class="ss-card"><h2>Studio quiz</h2><p class="sub">5 quick questions about dancing and our studio. Up to 30 coins once a day.${done ? '<br><b>You have had today\'s coins. Play for fun!</b>' : ''}</p><button class="ss-btn gold" data-ss="quiz-go">Start the quiz</button></div></div>`;
    if (q.i >= q.qs.length) return `<div class="ss-quiz"><div class="ss-card"><h2>${q.right} out of ${q.qs.length}!</h2><p class="sub">${q.right === 5 ? 'Perfect score, superstar!' : q.right >= 3 ? 'Great work!' : 'Good try! Have another go tomorrow.'}${q.added ? `<br><b>+${q.added} coins</b>` : ''}</p><button class="ss-btn" data-ss="tab" data-t="map">Back to the stages</button></div></div>`;
    const it = q.qs[q.i];
    return `<div class="ss-quiz"><div class="ss-dots">${q.qs.map((_, i) => `<i class="${i < q.i ? 'on' : ''}"></i>`).join('')}</div><div class="q">${esc(it.q)}</div>
      <div class="ss-ans">${it.order.map(j => `<button data-ss="ans" data-j="${j}" class="${q.picked != null ? (j === 0 ? 'ok' : j === q.picked ? 'no' : '') : ''}" ${q.picked != null ? 'disabled' : ''}>${esc(it.a[j])}</button>`).join('')}</div>
      ${q.picked != null ? `<button class="ss-btn" style="margin-top:14px" data-ss="next">${q.i + 1 < q.qs.length ? 'Next question' : 'See my score'}</button>` : ''}</div>`;
  }
  // dancer previews (wardrobe, shop tiles)
  let PREV_RAF = 0;
  function drawPreview(cv) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, slot = cv.dataset.prev, v = cv.dataset.v, L = Object.assign({}, look());
    if (slot !== 'big') L[slot] = v;
    const t = performance.now() / 1000;
    ctx.clearRect(0, 0, W, H);
    if (slot === 'stage' || slot === 'big') drawStage(ctx, W, H, L.stage, S.world || 'dance', t, t * 1.6);
    else { ctx.fillStyle = '#1a1033'; ctx.fillRect(0, 0, W, H); }
    if (slot === 'fx') { const r = rng(hash(v)); for (let i = 0; i < 9; i++) { const ph = (t * .4 + r()) % 1; fxDraw(ctx, v, W * (.15 + r() * .7), H * (1 - ph), 6 + r() * 8, 1 - ph, i); } }
    const P = Object.assign({}, P0, { la1: -.25 - Math.sin(t * 3) * .4, ra1: .25 + Math.sin(t * 3) * .4, la2: -.4 - Math.sin(t * 3) * .5, ra2: .4 + Math.sin(t * 3) * .5, tilt: Math.sin(t * 1.5) * .06 });
    drawDancer(ctx, W / 2, slot === 'big' || slot === 'stage' ? H * .9 : H * .93, slot === 'big' ? H / 125 : slot === 'stage' ? H / 150 : slot === 'hair' ? H / 60 : H / 95, P, L, t);
  }
  function startPreviews() { cancelAnimationFrame(PREV_RAF); const tick = () => { if (!ROOT || PLAY) return; ROOT.querySelectorAll('canvas[data-prev]').forEach(drawPreview); PREV_RAF = requestAnimationFrame(tick); }; PREV_RAF = requestAnimationFrame(tick); }
  function fxDraw(ctx, kind, x, y, r, a, i) {
    ctx.globalAlpha = clamp(a, 0, 1);
    if (kind === 'stars') { ctx.fillStyle = ['#ffd23f', '#fff6b8', '#ffb3d9'][i % 3]; star(ctx, x, y, r); ctx.fill(); }
    else if (kind === 'confetti') { ctx.fillStyle = LANEC[i % 4]; ctx.save(); ctx.translate(x, y); ctx.rotate(i + y / 20); ctx.fillRect(-r / 2, -r / 4, r, r / 2); ctx.restore(); }
    else if (kind === 'bubbles') { ctx.strokeStyle = '#bfe9ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r * .7, 0, Math.PI * 2); ctx.stroke(); }
    else { ctx.fillStyle = ['#ff5d9e', '#ff8fbf', '#ffd1e3'][i % 3]; heart(ctx, x, y, r * .7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  function toast(t) { const el = document.createElement('div'); el.className = 'ss-toast'; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 2600); }

  // ---------- actions ----------
  document.addEventListener('click', async e => {
    if (!ROOT) return; const b = e.target.closest('[data-ss]'); if (!b || !ROOT.contains(b)) return;
    const a = b.dataset.ss;
    if (a === 'close') return close();
    if (a === 'kid') { S.kid = b.dataset.k; S.quiz = null; if (S.data[S.kid]) render(); else load(); return; }
    if (a === 'tab') { S.tab = b.dataset.t; if (S.tab !== 'quiz') S.quiz = null; render(); ROOT.scrollTo(0, 0); return; }
    if (a === 'world') { S.world = b.dataset.w; render(); return; }
    if (a === 'cat') { S.cat = b.dataset.c; render(); return; }
    if (a === 'play') { if (b.dataset.why) { toast(b.dataset.why === 'Go to class to open more' ? `Go to your next class to open stage ${b.dataset.n}!` : b.dataset.why); return; } const c = +b.dataset.c, n = b.dataset.n === 'S' ? 'S' : +b.dataset.n; return startPlay(c, n); }
    if (a === 'need') return toast('Finish a whole level at the studio to wear the sash.');
    if (a === 'buy') {
      const price = +b.dataset.price; if (coins() < price) return toast(`You need ${price - coins()} more coins. Play some stages!`);
      if (!confirm(`Buy ${LOOK[b.dataset.slot][b.dataset.v].t} for ${price} coins?`)) return;
      try { const r = await S.api.buy(S.kid, b.dataset.slot + ':' + b.dataset.v); D().state.coins = r.coins; D().state.owned = r.owned; await wear(b.dataset.slot, b.dataset.v); toast('Yours! Looking fabulous.'); } catch (err) { toast(err.message); }
      return;
    }
    if (a === 'wear') { const v = b.dataset.slot === 'skin' || b.dataset.slot === 'hc' ? +b.dataset.v : b.dataset.v; try { await wear(b.dataset.slot, v); } catch (err) { toast(err.message); } return; }
    if (a === 'savename') { const v = (ROOT.querySelector('[data-ss-name]') || {}).value || ''; try { await wear('name', v.trim()); toast('Saved!'); } catch (err) { toast(err.message); } return; }
    if (a === 'quiz-go') { const r = rng(Date.now() | 0), pool = QUIZ.slice().sort(() => r() - .5).slice(0, 5).map(q => Object.assign({}, q, { order: [0, 1, 2].sort(() => r() - .5) })); S.quiz = { qs: pool, i: 0, right: 0, picked: null }; render(); return; }
    if (a === 'ans') { const q = S.quiz; q.picked = +b.dataset.j; if (q.picked === 0) q.right++; render(); return; }
    if (a === 'next') { const q = S.quiz; q.i++; q.picked = null; if (q.i >= q.qs.length) { try { const r = await S.api.quiz(S.kid, q.right); q.added = r.added; D().state.coins = r.coins; D().state.quiz_on = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date()); } catch (err) { toast(err.message); } } render(); return; }
  });
  async function wear(slot, v) { const r = await S.api.wear(S.kid, { [slot]: v }); D().state.look = r.look; render(); }

  // ---------- playing a stage ----------
  let PLAY = null;
  function startPlay(ch, n) {
    const d = D(), w = d.worlds.find(x => x.id === S.world), chap = chapters(w).find(c => c.ch === ch);
    const st = makeStage(w.id, ch, n, { encore: chap && chap.encore }), L = look();
    const tricks = (w.tricks && w.tricks.length ? w.tricks : wmeta(w.id).moves).slice();
    cancelAnimationFrame(PREV_RAF);
    const el = document.createElement('div'); el.className = 'ss-play';
    el.innerHTML = `<canvas></canvas><button class="ss-q" data-p="quit" aria-label="Stop">${ICON.x}</button><button class="ss-mute" data-p="mute" aria-label="Sound">${localStorage.getItem('ss_mute') === '1' ? ICON.mute : ICON.sound}</button>`;
    ROOT.appendChild(el);
    const cv = el.querySelector('canvas'), ctx = cv.getContext('2d');
    const P = PLAY = { el, cv, ctx, st, L, tricks, ti: 0, world: w.id, ch, n, notes: st.notes.map(x => Object.assign({}, x)), synth: null, t0: 0, p0: 0, paused: false,
      score: 0, combo: 0, maxCombo: 0, judge: { perfect: 0, great: 0, good: 0, miss: 0 }, meter: 0, starUntil: -1, trick: null, pose: Object.assign({}, P0), target: null, targetUntil: 0,
      fx: [], flash: [0, 0, 0, 0], held: {}, holding: {}, msg: null, coinsHit: 0, ended: false, sched: 0, nextEv: 0, events: [], twistShown: 0, keys: {} };
    // backing track events
    for (let b = 0; b < st.beats + 1; b++) {
      const t = b * st.spb, bar = Math.floor(b / 4), chord = st.prog[bar % 4] + st.key, base = 110 * Math.pow(2, chord / 12);
      if (b >= st.beats - 1) { P.events.push({ t, k: 'kick' }); break; }
      P.events.push({ t, k: b % 2 === 0 ? 'kick' : 'clap' }); P.events.push({ t, k: 'hat', v: .1 }); P.events.push({ t: t + st.spb / 2, k: 'hat', v: .06 });
      if (b >= st.lead || b % 2 === 0) P.events.push({ t, k: 'bass', f: base * (b % 4 === 3 ? 1.5 : 1), d: st.spb * .9 });
      if (b % 4 === 0 && b >= st.lead) P.events.push({ t, k: 'pad', f: [base * 2, base * 2 * Math.pow(2, 4 / 12), base * 3], d: st.spb * 4 });
    }
    P.events.sort((a, b) => a.t - b.t);
    function size() {
      const vw = Math.min(window.innerWidth, 720), vh = window.innerHeight, h = Math.min(vh, vw * 1.9), w = Math.min(vw, h / 1.25);
      const dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); P.W = w; P.H = h;
    }
    size(); P.onResize = size; window.addEventListener('resize', size);
    // controls
    const laneAt = (x, y) => { const r = cv.getBoundingClientRect(); x -= r.left; y -= r.top; if (y < P.SH - 10 && !(P.starReady && x > P.W - 80 && y < 120)) return -1; return clamp(Math.floor(x / P.W * 4), 0, 3); };
    P.down = e => {
      if (e.target.closest('[data-p]')) return; e.preventDefault(); resumeAudio();
      const r = cv.getBoundingClientRect();
      if (P.starBtn && Math.hypot(e.clientX - r.left - P.starBtn[0], e.clientY - r.top - P.starBtn[1]) < P.starBtn[2] + 8) { goStar(); return; }
      const l = laneAt(e.clientX, e.clientY); if (l < 0) { if (P.meter >= 1) goStar(); return; }
      P.held[e.pointerId] = l; press(l);
    };
    P.up = e => { const l = P.held[e.pointerId]; if (l == null) return; delete P.held[e.pointerId]; if (!Object.values(P.held).includes(l)) release(l); };
    cv.addEventListener('pointerdown', P.down); window.addEventListener('pointerup', P.up); window.addEventListener('pointercancel', P.up);
    const KEYS = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3, KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 };
    P.kd = e => { if (e.code === 'Space') { e.preventDefault(); goStar(); return; } if (e.code === 'Escape') { quitPlay(); return; } const l = KEYS[e.code]; if (l == null || e.repeat) return; e.preventDefault(); P.keys[e.code] = 1; press(l); };
    P.ku = e => { const l = KEYS[e.code]; if (l == null) return; delete P.keys[e.code]; release(l); };
    window.addEventListener('keydown', P.kd); window.addEventListener('keyup', P.ku);
    P.vis = () => { if (document.hidden) pause(true); };
    document.addEventListener('visibilitychange', P.vis);
    el.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; const a = b.dataset.p;
      if (a === 'quit') { pause(true); showPause(); }
      if (a === 'mute') { const m = localStorage.getItem('ss_mute') === '1' ? '0' : '1'; localStorage.setItem('ss_mute', m); if (P.synth) P.synth.master.gain.value = m === '1' ? 0 : .8; b.innerHTML = m === '1' ? ICON.mute : ICON.sound; }
      if (a === 'resume') { el.querySelector('.ss-over').remove(); pause(false); }
      if (a === 'restart') { stopPlay(); startPlay(ch, n); }
      if (a === 'map') { stopPlay(); render(); }
      if (a === 'next') { stopPlay(); const nx = nextStage(); if (nx) startPlay(nx[0], nx[1]); else render(); }
    });
    // start screen
    const tw = st.twist ? TWISTS[st.twist] : null, cname = chap ? (chap.encore ? 'Encore' : chap.name) : '';
    el.insertAdjacentHTML('beforeend', `<div class="ss-over"><div class="box"><p class="sub" style="margin:0">${esc(wmeta(w.id).t)} · ${esc(cname)}</p><h2>${n === 'S' ? 'The Showcase' : 'Stage ' + n}</h2>
      ${n === 'S' ? '<p>Three judges are watching. Hit 70% of the notes to pass!</p>' : tw ? `<p><b style="color:#ffd23f">${esc(tw.t)}:</b> ${esc(tw.d)}</p>` : '<p>Tap the arrows when they reach the line. Hold the long ones.</p>'}
      <p class="sub">Fill the star meter, then tap the star to do <b>${esc(tricks[0])}</b>!</p>
      <div class="ss-btns"><button class="ss-btn gold" data-p="go" style="font-size:20px;padding:14px 34px">Dance!</button></div><p class="sub" style="margin-top:12px;font-size:12px">On a keyboard: arrow keys or D F J K, space for star power.</p></div></div>`);
    el.querySelector('[data-p=go]').addEventListener('click', () => { el.querySelector('.ss-over').remove(); begin(); }, { once: true });
    P.raf = requestAnimationFrame(loop); changed();
  }
  function resumeAudio() { if (PLAY && PLAY.synth && PLAY.synth.ac.state === 'suspended' && !PLAY.paused) PLAY.synth.ac.resume(); }
  function begin() {
    const P = PLAY; P.synth = Synth();
    if (P.synth) { try { P.synth.ac.resume(); } catch (e) {} P.t0 = P.synth.ac.currentTime + .35; }
    P.p0 = performance.now() / 1000 + .35; P.started = true;
    P.sched = setInterval(schedule, 25); schedule();
  }
  function now() { const P = PLAY; if (!P || !P.started) return -1; if (P.synth && P.synth.ac.state === 'running') return P.synth.ac.currentTime - P.t0 - (P.pauseShift || 0); return (P.pausedAt || performance.now() / 1000) - P.p0 - (P.pauseShiftP || 0); }
  function schedule() {
    const P = PLAY; if (!P || !P.synth || P.paused) return;
    const ac = P.synth.ac, horizon = ac.currentTime + .15;
    while (P.nextEv < P.events.length && P.t0 + (P.pauseShift || 0) + P.events[P.nextEv].t < horizon) {
      const ev = P.events[P.nextEv++], at = Math.max(ac.currentTime, P.t0 + (P.pauseShift || 0) + ev.t);
      if (ev.k === 'kick') P.synth.kick(at); else if (ev.k === 'clap') P.synth.clap(at); else if (ev.k === 'hat') P.synth.hat(at, ev.v); else if (ev.k === 'bass') P.synth.bass(at, ev.f, ev.d); else if (ev.k === 'pad') P.synth.pad(at, ev.f, ev.d);
    }
  }
  function pause(on) {
    const P = PLAY; if (!P || !P.started || P.ended || P.paused === on) return; P.paused = on;
    if (P.synth) { if (on) { P.pauseAC = P.synth.ac.currentTime; P.synth.ac.suspend(); } else { P.synth.ac.resume(); } }
    if (on) P.pausedAt = performance.now() / 1000; else { P.pauseShiftP = (P.pauseShiftP || 0) + performance.now() / 1000 - P.pausedAt; P.pausedAt = 0; }
  }
  function showPause() {
    const P = PLAY; if (!P || P.el.querySelector('.ss-over')) { if (!P.started) { stopPlay(); render(); } return; }
    if (!P.started) { stopPlay(); render(); return; }
    P.el.insertAdjacentHTML('beforeend', `<div class="ss-over"><div class="box"><h2>Paused</h2><div class="ss-btns"><button class="ss-btn gold" data-p="resume">Keep dancing</button><button class="ss-btn alt" data-p="restart">Start again</button><button class="ss-btn alt" data-p="map">Stop</button></div></div></div>`);
  }
  function quitPlay() { if (!PLAY) return; if (PLAY.started && !PLAY.ended) { pause(true); showPause(); } else { stopPlay(); render(); } }
  function stopPlay() {
    const P = PLAY; if (!P) return; PLAY = null;
    cancelAnimationFrame(P.raf); clearInterval(P.sched);
    if (P.synth) try { P.synth.ac.close(); } catch (e) {}
    window.removeEventListener('resize', P.onResize); window.removeEventListener('pointerup', P.up); window.removeEventListener('pointercancel', P.up);
    window.removeEventListener('keydown', P.kd); window.removeEventListener('keyup', P.ku); document.removeEventListener('visibilitychange', P.vis);
    P.el.remove(); changed();
  }
  function nextStage() {
    const P = PLAY, w = D().worlds.find(x => x.id === P.world), chs = chapters(w);
    if (P.n !== 'S') { const c = chs.find(x => x.ch === P.ch); if (P.n < (c.encore ? 30 : 8) && stageOpen(w, c, P.n + 1).ok) return [P.ch, P.n + 1]; if (!c.encore && stageOpen(w, c, 'S').ok) return [P.ch, 'S']; }
    return null;
  }
  const WIN = { perfect: .055, great: .1, good: .15 };
  function press(l) {
    const P = PLAY; if (!P || !P.started || P.paused || P.ended) return;
    const t = now(); P.flash[l] = 1;
    let best = null; for (const nt of P.notes) { if (nt.lane !== l || nt.done) continue; const dt = Math.abs(nt.t - t); if (dt <= WIN.good && (!best || dt < Math.abs(best.t - t))) best = nt; if (nt.t > t + WIN.good) break; }
    if (!best) return;
    const dt = Math.abs(best.t - t), j = dt <= WIN.perfect ? 'perfect' : dt <= WIN.great ? 'great' : 'good';
    best.done = true; best.j = j; hit(best, j);
    if (best.hold) { P.holding[l] = best; best.holdOk = false; }
  }
  function release(l) {
    const P = PLAY; if (!P) return; const nt = P.holding[l]; if (!nt) return; delete P.holding[l];
    const t = now(); if (t < nt.t + nt.hold - .12) { nt.holdOk = false; P.msg = { t: 'Hold it!', c: '#ffb3c2', at: performance.now() }; P.combo = 0; }
  }
  function hit(nt, j) {
    const P = PLAY, pts = { perfect: 100, great: 70, good: 40 }[j], starOn = now() < P.starUntil;
    P.judge[j]++; P.combo++; P.maxCombo = Math.max(P.maxCombo, P.combo);
    P.score += Math.round(pts * (1 + Math.min(P.combo, 40) / 20) * (starOn ? 2 : 1));
    P.meter = Math.min(1, P.meter + (j === 'perfect' ? .07 : j === 'great' ? .04 : .015));
    if (nt.coin) { P.coinsHit += 3; burst(nt.lane, 'coin'); }
    P.msg = { t: j === 'perfect' ? 'Perfect!' : j === 'great' ? 'Great!' : 'Good', c: j === 'perfect' ? '#ffd23f' : j === 'great' ? '#7ee081' : '#4cc9ff', at: performance.now() };
    if (!P.trick) { P.target = POSE[nt.lane]; P.targetUntil = performance.now() + 260; }
    if (P.synth) { const bar = nt.bar < 0 ? 0 : nt.bar, root = P.st.prog[bar % 4] + P.st.key; P.synth.pluck(220 * Math.pow(2, (root + PENT[nt.lane + (Math.floor(nt.beat * 2) % 2) * 2] ) / 12) * (j === 'good' ? 1 : 2) / 2 * 2, j === 'perfect' ? .13 : .1); }
    burst(nt.lane);
    if (P.combo > 0 && P.combo % 25 === 0) { P.msg = { t: P.combo + ' combo!', c: '#ff5d9e', at: performance.now(), big: 1 }; for (let i = 0; i < 4; i++) burst(i); }
  }
  function miss(nt) {
    const P = PLAY; nt.done = true; nt.j = 'miss'; P.judge.miss++; P.combo = 0; P.meter = Math.max(0, P.meter - .05);
    P.msg = { t: 'Miss', c: '#ff7a8a', at: performance.now() }; P.oops = performance.now() + 380;
    if (!P.trick) { P.target = STUMBLE; P.targetUntil = performance.now() + 300; }
    if (P.synth && P.judge.miss % 3 === 1) P.synth.boo();
  }
  function goStar() {
    const P = PLAY; if (!P || P.meter < 1 || P.paused || !P.started) return;
    P.meter = 0; P.starUntil = now() + 6; const name = P.tricks[P.ti++ % P.tricks.length];
    P.trick = { kind: trickKind(name), name, at: performance.now(), dur: 1500 };
    P.msg = { t: name + '!', c: '#ffd23f', at: performance.now(), big: 1 };
    if (P.synth) P.synth.ding(); for (let i = 0; i < 4; i++) burst(i, 'star');
  }
  function burst(lane, kind) {
    const P = PLAY, x = P.W * (.25 + lane * .5 / 3), y = P.SH * .55;
    for (let i = 0; i < (kind ? 8 : 3); i++) P.fx.push({ x: x + (Math.random() - .5) * 40, y, vx: (Math.random() - .5) * 60, vy: -60 - Math.random() * 90, r: 5 + Math.random() * 7, life: 1, kind: kind === 'coin' ? 'coin' : kind === 'star' ? 'stars' : P.L.fx || 'hearts', i: Math.floor(Math.random() * 9) });
  }
  function loop(ts) {
    const P = PLAY; if (!P) return; P.raf = requestAnimationFrame(loop);
    const ctx = P.ctx, W = P.W, H = P.H, t = now(), st = P.st, wall = ts / 1000;
    const SH = P.SH = Math.round(H * .44), hitY = H - Math.min(96, H * .12), laneW = W / 4, travel = 1.8 / st.speed, pxs = (hitY - SH + 20) / travel;
    const beat = t > 0 ? t / st.spb : wall * 1.5;
    // auto-play for tests
    if (window.__ssAuto && P.started && !P.paused) for (const nt of P.notes) { if (!nt.done && Math.abs(nt.t - t) < .02) { press(nt.lane); if (nt.hold) setTimeout(() => release(nt.lane), nt.hold * 1000 + 30); } if (nt.t > t + .1) break; }
    // misses and holds
    if (P.started && !P.paused) {
      for (const nt of P.notes) { if (nt.t > t) break; if (!nt.done && t - nt.t > WIN.good) miss(nt); }
      for (const l in P.holding) { const nt = P.holding[l]; if (t >= nt.t + nt.hold) { delete P.holding[l]; nt.holdOk = true; P.score += Math.round(nt.hold / st.spb * 60); P.meter = Math.min(1, P.meter + .04); burst(nt.lane); } else if (Math.random() < .25) P.score += 2; }
      if (!P.ended && t > (st.beats + .5) * st.spb) finish();
    }
    // the stage and the dancer
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, SH); ctx.clip();
    const floorMid = drawStage(ctx, W, SH, P.L.stage, P.world, wall, beat);
    // dancer pose
    const nowMs = performance.now(); let target = P0;
    if (P.trick) { const p = (nowMs - P.trick.at) / P.trick.dur; if (p >= 1) P.trick = null; else target = Object.assign({}, P0, trickPose(P.trick.kind, p, wall)); }
    else if (P.target && nowMs < P.targetUntil) target = Object.assign({}, P0, P.target);
    else { const b = beat % 1, sway = Math.sin(beat * Math.PI) * .25; target = Object.assign({}, P0, { la1: -.3 - sway, ra1: .3 - sway, la2: -.5 - sway, ra2: .5 - sway, tilt: sway * .3, crouch: P.started ? Math.max(0, .25 - b * .5) : 0 }); }
    const k = P.trick ? 1 : .35;
    for (const key in P0) { if (key === 'flip' || key === 'rot' || key === 'dx' || P.trick) P.pose[key] = target[key] == null ? P0[key] : target[key]; else P.pose[key] = lerp(P.pose[key], target[key] == null ? P0[key] : target[key], k); }
    ['juggle', 'hoop', 'silk'].forEach(x => P.pose[x] = target[x]);
    if (P.pose.silk) { ctx.strokeStyle = '#ff5d9e'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(W / 2 - 3, 0); ctx.lineTo(W / 2 - 3, SH * .85); ctx.moveTo(W / 2 + 3, 0); ctx.lineTo(W / 2 + 3, SH * .85); ctx.stroke(); }
    // audience
    const cheer = Math.min(1, P.combo / 20);
    for (let i = 0; i < 11; i++) { const ax = (i + .5) * W / 11, bob = Math.max(0, Math.sin(beat * Math.PI * 2 + i)) * 6 * cheer; ctx.fillStyle = '#120a22'; ctx.beginPath(); ctx.arc(ax, SH - 6 - bob, 11, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(ax - 14, SH - 4 - bob, 28, 20); if (cheer > .6 && i % 2) { ctx.strokeStyle = '#120a22'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ax - 8, SH - 8 - bob); ctx.lineTo(ax - 13, SH - 24 - bob); ctx.moveTo(ax + 8, SH - 8 - bob); ctx.lineTo(ax + 13, SH - 24 - bob); ctx.stroke(); } }
    drawDancer(ctx, W / 2, floorMid, SH / 175, P.pose, P.L, wall, nowMs < (P.oops || 0) ? 'oops' : '');
    // effects
    P.fx = P.fx.filter(f => (f.life -= 1 / 70) > 0);
    P.fx.forEach(f => { f.x += f.vx / 60; f.y += f.vy / 60; f.vy += 1.2; if (f.kind === 'coin') { ctx.globalAlpha = f.life; ctx.fillStyle = '#ffc21a'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * .8, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; } else fxDraw(ctx, f.kind, f.x, f.y, f.r, f.life, f.i); });
    if (now() < P.starUntil) { ctx.fillStyle = `rgba(255,210,63,${.08 + .05 * Math.sin(wall * 10)})`; ctx.fillRect(0, 0, W, SH); }
    // HUD on the stage
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(56, 14, W - 112, 8); ctx.fillStyle = '#ffd23f'; ctx.fillRect(56, 14, (W - 112) * clamp(t / (st.beats * st.spb), 0, 1), 8);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = `600 ${Math.round(W * .065)}px Fredoka, Nunito, sans-serif`; ctx.shadowColor = '#0008'; ctx.shadowBlur = 6;
    ctx.fillText(P.score.toLocaleString(), W / 2, 50);
    if (P.combo >= 5) { ctx.font = `600 ${Math.round(W * .045)}px Fredoka, Nunito, sans-serif`; ctx.fillStyle = '#ffd23f'; ctx.fillText(P.combo + ' combo', W / 2, 76); }
    if (P.msg) { const age = (nowMs - P.msg.at) / 700; if (age < 1) { ctx.globalAlpha = 1 - age; ctx.fillStyle = P.msg.c; ctx.font = `600 ${Math.round(W * (P.msg.big ? .1 : .075))}px Fredoka, Nunito, sans-serif`; ctx.fillText(P.msg.t, W / 2, Math.max(124, SH * .33) - age * 20); ctx.globalAlpha = 1; } }
    if (st.twist && P.started && t < 2.5 * st.spb && t > 0) { ctx.fillStyle = '#fff'; ctx.font = `600 ${Math.round(W * .06)}px Fredoka, Nunito, sans-serif`; ctx.fillText(TWISTS[st.twist].t + '!', W / 2, SH * .3); }
    if (P.started && t < st.lead * st.spb && t > -.3) { const c = st.lead - Math.floor(Math.max(0, t) / st.spb); ctx.fillStyle = '#fff'; ctx.font = `600 ${Math.round(W * .16)}px Fredoka, Nunito, sans-serif`; ctx.fillText(c > 1 ? String(c - 1) : 'Dance!', W / 2, SH * .55); }
    ctx.shadowBlur = 0; ctx.restore();
    // lanes
    const lg = ctx.createLinearGradient(0, SH, 0, H); lg.addColorStop(0, '#160c2c'); lg.addColorStop(1, '#0b0618'); ctx.fillStyle = lg; ctx.fillRect(0, SH, W, H - SH);
    for (let i = 0; i < 4; i++) {
      P.flash[i] *= .85; const lx = i * laneW;
      const lgr = ctx.createLinearGradient(0, SH, 0, hitY); lgr.addColorStop(0, 'rgba(255,255,255,0)'); lgr.addColorStop(1, LANEC[i] + (P.flash[i] > .05 ? '55' : '18')); ctx.fillStyle = lgr; ctx.fillRect(lx + 2, SH, laneW - 4, hitY - SH + laneW * .4);
      ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lx, SH); ctx.lineTo(lx, H); ctx.stroke();
      // receptor
      const cx = lx + laneW / 2, r = Math.min(laneW * .34, 34) * (1 + P.flash[i] * .15);
      arrowPath(ctx, cx, hitY, r, i); ctx.lineWidth = 3; ctx.strokeStyle = LANEC[i]; ctx.globalAlpha = .55 + P.flash[i] * .45; ctx.stroke(); ctx.globalAlpha = 1;
      if (P.flash[i] > .3) { ctx.fillStyle = LANEC[i] + '55'; ctx.fill(); }
    }
    // notes
    ctx.save(); ctx.beginPath(); ctx.rect(0, SH, W, H - SH); ctx.clip();
    const spot = st.twist === 'spot', fadeTop = SH + (hitY - SH) * .45;
    for (const nt of P.notes) {
      const y = hitY - (nt.t - t) * pxs; if (y < SH - 60) break;
      if (nt.done && !(nt.hold && P.holding[nt.lane] === nt)) continue;
      const cx = nt.lane * laneW + laneW / 2, r = Math.min(laneW * .32, 32);
      ctx.globalAlpha = spot ? clamp((y - fadeTop) / ((hitY - SH) * .15), 0, 1) : 1;
      if (nt.hold) { const y2 = hitY - (nt.t + nt.hold - t) * pxs, top = Math.max(SH, y2), bot = P.holding[nt.lane] === nt ? hitY : y; ctx.fillStyle = LANEC[nt.lane] + '99'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - r * .38, top, r * .76, Math.max(0, bot - top), r * .38) : ctx.rect(cx - r * .38, top, r * .76, Math.max(0, bot - top)); ctx.fill(); }
      if (!(nt.hold && P.holding[nt.lane] === nt)) {
        arrowPath(ctx, cx, y, r, nt.lane); ctx.fillStyle = nt.coin ? '#ffc21a' : LANEC[nt.lane]; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = nt.coin ? '#fff3a8' : '#fff'; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // star meter
    const mx = W - 30, my = SH + 16, mh = Math.min(140, (hitY - SH) * .5);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(mx - 5, my, 10, mh); ctx.fillStyle = '#ffd23f'; ctx.fillRect(mx - 5, my + mh * (1 - P.meter), 10, mh * P.meter);
    P.starReady = P.meter >= 1;
    if (P.starReady) { const pr = 24 + Math.sin(wall * 8) * 3; P.starBtn = [mx - 26, my + mh + 34, 26]; ctx.fillStyle = '#ffd23f'; star(ctx, P.starBtn[0], P.starBtn[1], pr); ctx.fill(); ctx.fillStyle = '#3a2600'; ctx.font = '800 10px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TAP', P.starBtn[0], P.starBtn[1] + 4); } else P.starBtn = null;
    if (!P.started) { ctx.fillStyle = 'rgba(0,0,0,.0)'; }
  }
  async function finish() {
    const P = PLAY; P.ended = true; clearInterval(P.sched);
    const total = P.notes.length || 1, j = P.judge, acc = (j.perfect + j.great * .8 + j.good * .5) / total;
    const show = P.n === 'S', stars = show ? (acc >= .92 ? 3 : acc >= .82 ? 2 : acc >= .7 ? 1 : 0) : (acc >= .9 ? 3 : acc >= .75 ? 2 : acc >= .5 ? 1 : 0);
    const coinsEarned = Math.min(show ? 150 : 60, Math.round(P.score / 260) + stars * 5 + P.coinsHit);
    let res = null, err = null;
    try { res = await S.api.save(S.kid, P.world, P.ch + '-' + P.n, P.score, stars, coinsEarned); D().state.coins = res.coins; D().state.best = res.best; } catch (e) { err = e.message; }
    if (PLAY !== P) return;
    const judges = show ? [acc * 10, (P.maxCombo / total) * 10 * 1.4 + 2, (stars ? 6 : 3) + acc * 4].map(v => clamp(Math.round(v * 2) / 2, 1, 10)) : null;
    const nx = stars ? nextStage() : null;
    P.el.insertAdjacentHTML('beforeend', `<div class="ss-over"><div class="box">
      <h2>${stars ? (stars === 3 ? 'Superstar!' : stars === 2 ? 'Brilliant!' : show ? 'You passed!' : 'Well done!') : show ? 'So close!' : 'Keep practising!'}</h2>
      ${judges ? `<div class="ss-judges">${judges.map((v, i) => `<div><b>${v}</b>${['Technique', 'Rhythm', 'Sparkle'][i]}</div>`).join('')}</div>` : ''}
      <div class="ss-res-stars">${[1, 2, 3].map(i => starSvg(i <= stars, 54)).join('')}</div>
      <div class="ss-stats"><div><b>${P.score.toLocaleString()}</b><span>Score</span></div><div><b>${Math.round(acc * 100)}%</b><span>Notes hit</span></div><div><b>${P.maxCombo}</b><span>Best combo</span></div></div>
      ${res ? `<p><span class="ss-coin"><i></i>+${res.added} coins</span></p>` : `<p class="sub">${esc(err || '')}</p>`}
      ${!stars ? `<p class="sub">${show ? 'Hit 70% of the notes to pass the Showcase.' : 'Hit half the notes to pass. You can do it!'}</p>` : ''}
      <div class="ss-btns">${nx ? `<button class="ss-btn gold" data-p="next">${nx[1] === 'S' ? 'To the Showcase' : 'Next stage'}</button>` : ''}<button class="ss-btn ${nx ? 'alt' : 'gold'}" data-p="restart">Play again</button><button class="ss-btn alt" data-p="map">Stages</button></div></div></div>`);
    if (P.synth && stars) P.synth.ding();
    const c = ROOT && ROOT.querySelector('[data-coins]'); if (c) c.textContent = coins();
  }

  // a little dancer for the parent app's game card
  function demoDancer(ctx, x, y, sc, t) {
    const k = Math.floor(t / 1.2) % 5, p = (t % 1.2) / 1.2;
    const P = Object.assign({}, P0, k === 4 ? trickPose('spin', p, t) : POSE[k], k === 4 ? {} : { lift: (POSE[k].lift || 0) * Math.sin(p * Math.PI) });
    P.dx = 0; drawDancer(ctx, x, y, sc, P, { outfit: 'gold', hair: 'pony', skin: 1, hc: 0 }, t);
  }
  window.StarStage = { open, close, depth, back, _make: makeStage, _dancer: demoDancer };
})();
