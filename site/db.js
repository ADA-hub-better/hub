// Staff hub data layer: the same small API over Supabase (live) or this browser's storage (demo, ?demo=1). Parent pages use pub.js.
(function () {
  const cfg = window.HUB_CONFIG || {};

  // ---------------- live (Supabase) ----------------
  function live() {
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, experimental: { passkey: true } } });
    // tables with money in them are read through see_<table>, where the database leaves the money out for anyone not allowed to see it (0070)
    const MONEY = ['plans', 'products', 'event_groups', 'efc_members', 'event_bookings', 'pass_requests', 'parties', 'print_requests', 'private_types', 'private_bookings'];
    let views = true; // off if the database doesn't have them yet
    const from = t => views && MONEY.includes(t) ? 'see_' + t : t;
    const seen = async fn => { try { return await fn(); } catch (e) { if (!views || !/see_\w+/.test(e.message) || !/schema cache|does not exist/.test(e.message)) throw e; views = false; return fn(); } };
    /** What was just saved, read back: the money columns can't come back with the save itself. */
    const saved = async (t, x) => { if (!MONEY.includes(t)) return ok(await x.select()); const ids = ok(await x.select('id')).map(r => r.id); if (!ids.length) return [];
      const rows = await seen(async () => ok(await sb.from(from(t)).select('*').in('id', ids))); return ids.map(i => rows.find(r => r.id === i)).filter(Boolean); };
    const q = (t, o = {}) => {
      let x = sb.from(from(t)).select('*');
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
      // everything the hub needs when it opens, in one request (the database's access rules apply to each table)
      async load(day) { return ok(await sb.rpc('hub_load', { p_today: day })); },
      async all(t, o) {
        // page past the 1000-row API cap
        if (o && o.limit) return seen(async () => ok(await q(t, o)));
        let out = [], at = 0;
        for (;;) { const d = await seen(async () => ok(await q(t, o).range(at, at + 999))); out = out.concat(d); if (d.length < 1000) return out; at += 1000; }
      },
      async insert(t, row) { const d = await saved(t, sb.from(t).insert(row)); return Array.isArray(row) ? d : d[0]; },
      async update(t, m, patch) { return saved(t, match(sb.from(t).update(patch), m)); },
      async upsert(t, row, onConflict) { return saved(t, sb.from(t).upsert(row, { onConflict })); },
      async del(t, m) { return ok(await match(sb.from(t).delete(), m)); },
      // profile photos: a private bucket only signed-in staff can reach; shown through short-lived links
      async artUp(path, blob) { const { error } = await sb.storage.from('event-art').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw new Error(error.message); return cfg.supabaseUrl + '/functions/v1/art/' + path; },
      async artDel(url) { const m = String(url || '').match(/\/(?:event-art|functions\/v1\/art)\/(.+)$/); if (m) await sb.storage.from('event-art').remove([decodeURIComponent(m[1])]); },
      async photoUp(path, blob) { const { error } = await sb.storage.from('photos').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '86400' }); if (error) throw new Error(error.message); },
      async photoUrls(paths) { if (!paths.length) return {}; const { data, error } = await sb.storage.from('photos').createSignedUrls(paths, 6 * 3600); if (error) throw new Error(error.message); const o = {}; (data || []).forEach(x => { if (x.signedUrl) o[x.path] = x.signedUrl; }); return o; },
      // the Instructor hub's lesson pictures
      async lessonPics(paths) { const { data, error } = await sb.storage.from('lessons').createSignedUrls(paths, 6 * 3600); if (error) throw new Error(error.message); return Object.fromEntries((data || []).filter(x => x.signedUrl).map(x => [x.path, x.signedUrl])); },
      // grading videos: a private folder, for staff with the permission; each link lasts an hour
      async gradeUp(path, file) { const { error } = await sb.storage.from('grading').upload(path, file, { contentType: file.type, cacheControl: '3600' }); if (error) throw new Error(/exceeded|too large/i.test(error.message) ? 'that video is too big. Trim it and try again.' : error.message); },
      async gradeUrl(path) { const { data, error } = await sb.storage.from('grading').createSignedUrl(path, 3600); if (error) throw new Error(error.message); return data.signedUrl; },
      // storage says nothing when it leaves a file alone, so look again
      async gradeDel(path) { const g = sb.storage.from('grading'), { data, error } = await g.remove([path]); if (error) throw new Error(error.message); if (!(data || []).length && !(await g.createSignedUrl(path, 60)).error) throw new Error('the video could not be deleted'); },
      async photoDel(path) { await sb.storage.from('photos').remove([path]); },
      async rpc(n, a) { return ok(await sb.rpc(n, a)); },
      async fn(name, body) {
        const { data, error } = await sb.functions.invoke(name, { body });
        if (error) { let msg = error.message; try { const j = await error.context.json(); msg = j.error || j.message || msg; } catch (_) {} throw new Error(msg); }
        return data;
      },
      auth: {
        async session() { return (await sb.auth.getSession()).data.session; },
        async password(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error(error.message); },
        // mobile and PIN: the staff-pin function checks it and hands back a normal session
        async pin(mobile, pin) { const { data: r, error } = await sb.functions.invoke('staff-pin', { body: { mobile, pin } }); if (error || !r) throw new Error('Couldn\'t reach the sign-in service. Try again.'); if (!r.ok) throw new Error(r.error); const x = await sb.auth.setSession(r.session); if (x.error) throw new Error('Sign-in is having trouble. Try again.'); },
        async link(email) { const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } }); if (error) throw new Error(error.message); },
        async out() { await sb.auth.signOut(); },
        async code(email, token) { const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' }); if (error) throw new Error(error.message); },
        // passkeys (Face ID, Touch ID, a phone or a security key): sign in without email, and add one once signed in
        async passkey() { const { error } = await sb.auth.signInWithPasskey(); if (error) throw new Error(error.message); },
        async passkeyAdd() { const { data, error } = await sb.auth.registerPasskey(); if (error) throw new Error(error.message); return data; },
        async passkeys() { const { data, error } = await sb.auth.passkey.list(); if (error) throw new Error(error.message); return data || []; },
        async passkeyDel(id) { const { error } = await sb.auth.passkey.delete({ passkeyId: id }); if (error) throw new Error(error.message); },
        on(fn) { sb.auth.onAuthStateChange((ev) => fn(ev)); }
      }
    };
  }

  window.DB = window.demoDB() || live();
})();
