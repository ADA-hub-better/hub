// Code planted in stored records must not run when staff open them. Uses the demo hub in a real browser. Run: npm run test:security
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let b, web, page; const BAD = 'data:image/png;base64,"><img src=x onerror="(window.opener||window).top.HACKED=1">';
before(async () => { web = await serve(); b = await chromium.launch(); });
after(async () => { await b?.close(); web?.close(); });
const seed = async change => {
  page = await (await b.newContext()).newPage(); await page.goto(web.url + '/?demo=1'); await page.waitForSelector('nav');
  await page.evaluate(({ change, BAD }) => { const k = Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')), D = JSON.parse(localStorage.getItem(k)); new Function('D', 'BAD', change)(D, BAD); localStorage.setItem(k, JSON.stringify(D)); }, { change, BAD });
};
const press = (act, d) => page.evaluate(({ act, d }) => { const x = document.createElement('button'); x.dataset.act = act; Object.assign(x.dataset, d); document.querySelector('#app').append(x); x.click(); }, { act, d });
test('a planted signature does not run', async () => {
  await seed(`D.sign_requests.push({ id: 'evil', token: 'x', kind: 'hold', title: 'Hold', lines: [], terms: '', status: 'signed', signed_name: 'A', signed_at: new Date().toISOString(), signature: BAD, family_id: D.families[0].id, record_id: D.holds[0].id })`);
  await page.goto(web.url + '/?demo=1#/today'); await page.reload(); await page.waitForSelector('nav');
  const pop = page.waitForEvent('popup'); await press('sr-view', { id: 'evil' }); const w = await pop; await w.waitForTimeout(700);
  assert.match(await w.content(), /Signed by/); assert.equal(await page.evaluate(() => window.HACKED), undefined);
});
test('a planted certificate does not run', async () => {
  await seed(`D.holds[0].cert_file = BAD`); await page.reload(); await page.waitForSelector('nav');
  await press('cert-view', { id: await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(x => x.startsWith('ascendance-hub-demo')))).holds[0].id) }); await page.waitForTimeout(700);
  assert.match(await page.locator('#modal').innerText(), /certificate/i); assert.equal(await page.evaluate(() => window.HACKED), undefined);
});
