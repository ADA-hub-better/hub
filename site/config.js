// Public settings only. The publishable key is safe to ship: every table is locked to signed-in staff by RLS.
window.HUB_CONFIG = {
  supabaseUrl: 'https://fsnholfgynnksapwqpyx.supabase.co',
  supabaseKey: 'sb_publishable_DRQdNNII1YwqRK0hcoKyNA_HtuL-bL6'
};
// ?demo=1: sample data only. The demo's code is fetched the first time it is needed, so real visitors never download it.
window.demoDB = function () {
  if (!new URLSearchParams(location.search).has('demo') && window.HUB_CONFIG.supabaseUrl) return null;
  var got, get = function () { return got = got || new Promise(function (ok, no) { var s = document.createElement('script'); s.src = '/a/demo.js'; s.onload = function () { ok(window.DEMO); }; s.onerror = no; document.head.appendChild(s); }); };
  var db = { demo: true, reset: function () { window.DEMO && window.DEMO.reset(); }, auth: { session: async function () { return { user: { email: 'demo@ascendance.local' } }; }, password: async function () {}, link: async function () {}, out: async function () {}, on: function () {} } };
  ['all', 'insert', 'update', 'upsert', 'del', 'artUp', 'artDel', 'photoUp', 'photoUrls', 'photoDel', 'gradeUp', 'gradeUrl', 'gradeDel', 'rpc', 'fn'].forEach(function (n) { db[n] = async function () { var d = await get(); return d[n].apply(d, arguments); }; });
  return db;
};
