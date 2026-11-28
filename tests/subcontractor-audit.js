// Script 14 step 6: a subcontractor audit in Ecordiargus as the prime's admin (guide.admin, Test College), with no signal, sent,
// then read back in Ecordiatlas (Safeguarding › Subcontractors) with the auditor's name. Needs an active subcontract
// agreement: run tests/make-subcontractor.js once per database. Usage: node tests/subcontractor-audit.js [atlasUrl] [argusUrl]
const { chromium } = require(process.env.PLAYWRIGHT_TEST || 'C:/Users/peter/Documents/ilr-portal/tests/e2e/node_modules/@playwright/test');
const ATLAS = process.argv[2] || process.env.ATLAS_URL || 'http://localhost:5411', ARGUS = process.argv[3] || process.env.ARGUS_URL || 'http://localhost:5412';
const OUT = __dirname + '/out'; require('fs').mkdirSync(OUT, { recursive: true });
const check = (id, ok, d = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${id}${d ? ' :: ' + d : ''}`);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'en-GB', timezoneId: 'Europe/London' });
  const p = await ctx.newPage(); const dialogs = [];
  p.on('pageerror', e => console.log('PAGEERR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await p.goto(ATLAS + '/dev/ecordia-app');
  await p.evaluate(() => { const f = document.querySelector('form'); f.removeAttribute('target'); f.email.value = 'guide.admin@example.test'; f.name.value = 'Alex Morgan'; f.role.value = 'ilr_admin'; f.returnUrl.value = '/atmosphere/'; f.submit(); });
  await p.waitForURL(u => u.href.startsWith(ARGUS)); await p.getByRole('heading', { level: 1 }).waitFor();
  await p.getByLabel('New passcode', { exact: true }).fill('730264'); await p.getByLabel('The new passcode again').fill('730264');
  await p.getByRole('button', { name: 'Set up Ecordiargus' }).click(); await p.getByRole('heading', { name: "Today's observations" }).waitFor();
  const main = p.locator('main'); const stamp = 'A' + Date.now().toString(36).slice(-5);
  await main.getByRole('button', { name: 'Download employers' }).click(); await p.waitForTimeout(1500);
  const vc = await p.getByRole('region', { name: 'Visit checks' }).innerText().catch(async () => (await main.innerText()));
  check('audit: subcontractor downloaded', /1 subcontractor/.test(vc), vc.replace(/\s+/g, ' ').slice(0, 200));
  await ctx.setOffline(true); await p.waitForTimeout(600);
  await main.getByRole('button', { name: 'Start a subcontractor audit' }).click(); await p.waitForTimeout(800);
  await p.screenshot({ path: OUT + '/audit-1.png', fullPage: true });
  check('audit: screen', (await p.getByRole('heading', { level: 1 }).textContent()) === 'Subcontractor audit');
  // too early
  await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).click(); await p.waitForTimeout(400);
  check('audit: missing list', /Choose the subcontractor/.test(await main.innerText()));
  await main.getByRole('combobox', { name: 'Subcontractor', exact: true }).selectOption({ label: 'EcordiaTraining' });
  await main.getByRole('spinbutton', { name: 'Learners spoken to' }).fill('3');
  const checks = main.locator('.atm-checks select'); const k = await checks.count();
  for (let i = 0; i < k; i++) await checks.nth(i).selectOption({ index: i === k - 1 ? 2 : 1 });
  console.log('checks answered', k, await checks.nth(0).inputValue(), await checks.nth(k - 1).inputValue());
  await main.getByLabel('Findings', { exact: true }).fill('Safeguarding lead named; DBS sample of 3 seen. ' + stamp);
  await main.getByLabel('Actions agreed', { exact: true }).fill('Record the deputy safeguarding lead.');
  const due = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  await main.getByLabel('Actions due by', { exact: true }).fill(due);
  const delBtn = await main.getByRole('button', { name: /^Delete this/ }).textContent();
  check('audit: delete button says audit', /audit/i.test(delBtn), delBtn);
  await p.screenshot({ path: OUT + '/audit-2.png', fullPage: true });
  await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).click(); await p.waitForTimeout(1500);
  const home = await main.innerText();
  check('audit: waiting to send', /Waiting to send[\s\S]{0,300}EcordiaTraining/.test(home), (home.match(/Waiting to send[\s\S]{0,160}/)?.[0] || '').replace(/\s+/g, ' '));
  const toasts = [];
  await p.exposeFunction('noteToast', t => toasts.push(t));
  await p.evaluate(() => new MutationObserver(() => { const t = document.getElementById('toast'); if (t && !t.hidden) window.noteToast(t.textContent); }).observe(document.getElementById('toast'), { attributes: true, childList: true, characterData: true, subtree: true }));
  await ctx.setOffline(false); await p.waitForTimeout(2500);
  const send = main.getByRole('button', { name: 'Send now' }); if (await send.count()) { await send.click(); await p.waitForTimeout(3000); }
  const sent = (await main.innerText()).match(/Sent to Ecordiatlas[\s\S]{0,400}/)?.[0] || '';
  check('audit: sent', /Sent to Ecordiatlas/.test(sent), sent.replace(/\s+/g, ' ').slice(0, 200));
  check('audit: sent item named as an audit', /Subcontractor audit/.test(sent));
  check('audit: sent message names the audit', toasts.some(t => /1 subcontractor audit sent to Ecordiatlas/.test(t)), [...new Set(toasts)].join(' | '));
  await p.screenshot({ path: OUT + '/audit-3.png', fullPage: true });
  console.log('dialogs:', dialogs.join(' || '));
  // read back
  const a = await (await b.newContext()).newPage();
  await a.goto(ATLAS + '/dev/ecordia-app');
  await a.evaluate(() => { const f = document.querySelector('form'); f.removeAttribute('target'); f.email.value = 'guide.admin@example.test'; f.name.value = 'Alex Morgan'; f.role.value = 'ilr_admin'; f.returnUrl.value = '/app/'; f.submit(); });
  await a.waitForURL(u => u.pathname.startsWith('/app/')); await a.waitForTimeout(1200);
  const subs = await a.evaluate(() => api('GET', '/api/v1/safeguarding/subcontractors'));
  const s = subs.find(x => x.Name === 'EcordiaTraining');
  const au = s && s.Audits.find(x => JSON.stringify(x).includes(stamp));
  check('audit: in Ecordiatlas', !!au, s ? JSON.stringify(s.Audits).slice(0, 300) : 'no subcontractor');
  if (au) check('audit: recorded by a name, not an email', au.VisitedBy && !au.VisitedBy.includes('@'), au.VisitedBy); if (au) console.log('audit row', JSON.stringify(au).slice(0, 600), '\nRAG', s.Rag, s.Gaps);
  await b.close();
})();
