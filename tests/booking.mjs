// Walks the public booking pages (/book/ and /trial/) up to their details form, for any test that needs one.
export const AGE = { Pre: 'tiny', K: 'shooting', 1: 'shooting', 2: 'shooting', 3: 'shining', 4: 'shining', 5: 'shining' };
export async function toDetails(p, { year = '2', style, day = 0 } = {}) {
  await p.click(`[data-age=${AGE[year]}]`); if (style) await p.click(`[data-style="${style}"]`); else if (await p.locator('.cl').count()) await p.locator('.cl').first().click();
  if (await p.locator('button.dy:not(:disabled)').count() <= day) await p.click('#mNext');
  await p.locator('button.dy:not(:disabled)').nth(day).click(); await p.locator('.sl:not(:disabled)').first().click(); await p.waitForSelector('#f');
}
export async function fillDetails(p, { year = '2', name = 'Kit', parent = 'Cat Zed', mobile = '0422000009', consent = true } = {}) {
  await p.fill('#name0', name); if (await p.locator('#year0').count()) await p.selectOption('#year0', year); await p.fill('#parent', parent); await p.fill('#mobile', mobile); await p.fill('#email', 'cat@example.com');
  for (const n of ['photo_ok', 'marketing_ok']) await p.check(`[name=${n}][value=false]`, { force: true }); if (consent) await p.check('[name=consent]');
}
