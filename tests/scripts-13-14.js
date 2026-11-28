// Runs the "Ecordiatlas test scripts" Scripts 13 (observer) and 14 (admin) against Ecordiargus at phone size, with a check per
// "You should see", per earlier finding (W11-W18, A1, A2) and the 28 Nov retest finding (sent message names what was sent).
// Needs a development Ecordiatlas (sign-in through /dev/ecordia-app, the guide.* test people, a session today: see
// ilr-portal docs/user-guides/README.md) and Playwright from ilr-portal tests/e2e.
// Usage: node tests/scripts-13-14.js [atlasUrl] [argusUrl]   (or ATLAS_URL / ARGUS_URL; defaults 5411 / 5412)
const { chromium } = require(process.env.PLAYWRIGHT_TEST || 'C:/Users/peter/Documents/ilr-portal/tests/e2e/node_modules/@playwright/test');
const ATLAS = process.argv[2] || process.env.ATLAS_URL || 'http://localhost:5411';
const ARGUS = process.argv[3] || process.env.ARGUS_URL || 'http://localhost:5412';
const OUT = __dirname + '/out';
require('fs').mkdirSync(OUT, { recursive: true });
const results = [];
const check = (id, ok, detail = '') => { results.push({ id, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${id}${detail ? ' :: ' + detail : ''}`); };
const problems = [];

async function signIn(b, email, name, role) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'en-GB', timezoneId: 'Europe/London' });
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') problems.push(`${name} console: ${m.text()}`); });
  p.on('pageerror', e => problems.push(`${name} page error: ${e.message}`));
  p.on('dialog', d => { console.log(`  dialog: ${d.message()}`); p._lastDialog = d.message(); d.accept(); });
  await p.goto(ATLAS + '/dev/ecordia-app');
  await p.evaluate(([e, n, r]) => { const f = document.querySelector('form'); f.removeAttribute('target'); f.email.value = e; f.name.value = n; f.role.value = r; f.returnUrl.value = '/atmosphere/'; f.submit(); }, [email, name, role]);
  await p.waitForURL(u => u.href.startsWith(ARGUS)); await p.getByRole('heading', { level: 1 }).waitFor();
  return { ctx, p, main: p.locator('main') };
}
const alerts = async p => (await p.getByRole('alert').allTextContents()).map(s => s.trim()).filter(Boolean).join(' | ');
const h1 = async p => (await p.getByRole('heading', { level: 1 }).textContent()).trim();
const step = async (id, p, fn) => { try { await fn(); } catch (e) { check(id, false, 'threw: ' + e.message.split('\n')[0]); await p.screenshot({ path: `${OUT}/fail-${id}.png` }).catch(() => {}); } };

async function atlasApi(b, method, path, body) {
  if (!atlasApi.page) {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    await p.goto(ATLAS + '/dev/ecordia-app');
    await p.evaluate(() => { const f = document.querySelector('form'); f.removeAttribute('target'); f.email.value = 'guide.quality@example.test'; f.name.value = 'Morgan Ellis'; f.role.value = 'ilr_admin'; f.returnUrl.value = '/app/'; f.submit(); });
    await p.waitForURL(u => u.pathname.startsWith('/app/')); await p.waitForTimeout(1200);
    atlasApi.page = p;
  }
  return atlasApi.page.evaluate(async ([m, u, bd]) => { try { return await api(m, u, bd); } catch (e) { return { error: String(e) }; } }, [method, path, body]);
}

(async () => {
  const b = await chromium.launch();
  const stamp = 'T' + Date.now().toString(36).slice(-5);

  // ---------------- Script 13: observer ----------------
  {
    const { ctx, p, main } = await signIn(b, 'guide.observer@example.test', 'Chris Patel', 'Assessor');
    await step('13.1', p, async () => {
      await p.getByLabel('New passcode', { exact: true }).fill('482915'); await p.getByLabel('The new passcode again').fill('482916');
      await p.getByRole('button', { name: 'Set up Ecordiargus' }).click(); await p.waitForTimeout(500);
      check('13.1 mismatch message', /two passcodes don.t match/i.test(await alerts(p) + await main.innerText()), await alerts(p));
      await p.getByLabel('The new passcode again').fill('482915'); await p.getByRole('button', { name: 'Set up Ecordiargus' }).click();
      await p.getByRole('heading', { name: "Today's observations" }).waitFor({ timeout: 8000 });
      check('13.1 set up', true);
    });
    await step('13.2', p, async () => {
      await main.getByRole('button', { name: 'Choose who to observe' }).click(); await p.waitForTimeout(800);
      await p.getByRole('searchbox').fill('Hannah'); await p.waitForTimeout(500);
      await p.getByRole('checkbox', { name: /Hannah Price/ }).first().check();
      await main.getByRole('button', { name: 'Download' }).click(); await p.waitForTimeout(1500);
      const ready = p.getByRole('region', { name: 'Ready to observe' });
      check('13.2 Hannah ready to observe', /Hannah Price/.test(await ready.innerText()), (await ready.innerText()).replace(/\s+/g, ' ').slice(0, 120));
      const msg = await p.locator('body').innerText();
      check('W18 download message present after download', /downloaded/i.test(msg));
      await ready.getByRole('link').or(ready.getByRole('button')).first().click(); await p.waitForTimeout(1000);
      check('W18 download message gone on next screen', !/rubric(s)? downloaded/i.test(await p.locator('body').innerText()));
    });
    await step('13.3', p, async () => {
      await ctx.setOffline(true); await p.waitForTimeout(800);
      await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).click(); await p.waitForTimeout(600);
      const txt = await main.innerText();
      const before = txt.match(/Before you submit[\s\S]*?(?=\n\n|$)/)?.[0] || '';
      check('13.3 Before you submit shown', /Before you submit/.test(txt), before.replace(/\s+/g, ' ').slice(0, 160));
      await p.screenshot({ path: `${OUT}/13-before-submit.png` });
      // A1: textarea font
      const fonts = await p.evaluate(() => { const t = document.querySelector('main textarea'); return t ? [getComputedStyle(t).fontFamily, getComputedStyle(document.body).fontFamily] : null; });
      check('A1 comment box uses page font', fonts && fonts[0] === fonts[1], fonts && fonts.join(' vs '));
    });
    await step('13.4', p, async () => {
      const groups = main.getByRole('group'); const n = await groups.count(); let chosen = 0, counts = [];
      for (let i = 0; i < n; i++) {
        const g = groups.nth(i); const r = g.getByRole('radio');
        if (await r.count()) { await r.nth(Math.min(2, (await r.count()) - 1)).check({ force: true }); chosen++; }
        if (i === 0 && await g.getByRole('textbox', { name: 'Comment' }).count()) await g.getByRole('textbox', { name: 'Comment' }).fill('Linked the task to the last workplace visit.');
        if (i === 1) { const t = await main.innerText(); counts.push((t.match(/Before you submit[\s\S]{0,2000}/)?.[0] || '').split('\n').length); }
      }
      await p.waitForTimeout(400);
      const t2 = await main.innerText();
      check('W11 Before you submit list gone once all levels chosen', !/Choose a level/i.test(t2.match(/Before you submit[\s\S]{0,1500}/)?.[0] || ''), `${chosen} levels chosen`);
      await main.getByLabel('Overall comments').fill('A well-planned session. ' + stamp);
      await main.getByLabel('Learner voice').fill('Two learners explained the risk assessment.');
      await main.getByRole('button', { name: 'Add an action' }).click(); await p.waitForTimeout(300);
      const act = main.getByRole('textbox', { name: /^Action/ }).first(); if (await act.count()) await act.fill('Check every learner\'s understanding.');
      await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).click(); await p.waitForTimeout(1500);
      const home = await main.innerText();
      check('13.4 under Waiting to send', /Waiting to send[\s\S]{0,300}Hannah Price/.test(home), (home.match(/Waiting to send[\s\S]{0,160}/)?.[0] || '').replace(/\s+/g, ' '));
      await p.screenshot({ path: `${OUT}/13-waiting.png` });
    });
    await step('13.5', p, async () => {
      await ctx.setOffline(false); await p.waitForTimeout(2500);
      const send = main.getByRole('button', { name: 'Send now' }); if (await send.count()) { await send.click(); await p.waitForTimeout(3000); }
      const home = await main.innerText();
      const sent = home.match(/Sent to Ecordiatlas[\s\S]{0,400}/)?.[0] || '';
      check('13.5 under Sent to Ecordiatlas', /Sent to Ecordiatlas/.test(home) && /Observation/.test(sent), sent.replace(/\s+/g, ' ').slice(0, 200));
      check('W12 sent item says what it was', /Observation/.test(sent));
      check('W13 sent note fits observations', /manager/i.test(sent), '');
      await p.screenshot({ path: `${OUT}/13-sent.png` });
      const obs = await atlasApi(b, 'GET', '/api/v1/staff-rubric-records');
      const list = Array.isArray(obs) ? obs : [];
      const today = new Date().toISOString().slice(0, 10);
      const mine = list.filter(o => o.StaffName === 'Hannah Price' && o.ObservedOn === today && o.ObserverName === 'Chris Patel').sort((a, z) => (z.SharedAt || '').localeCompare(a.SharedAt || ''))[0];
      check('13.5 record in Ecordiatlas', !!mine, mine ? '' : JSON.stringify(obs).slice(0, 200));
            if (mine) check('13.5 shared with the staff member', !!mine.SharedAt, `Status ${mine.StatusName}, shared ${mine.SharedAt}`);
    });
    await ctx.close();
  }

  // ---------------- Script 14: admin ----------------
  {
    const { ctx, p, main } = await signIn(b, 'guide.admin@example.test', 'Alex Morgan', 'ilr_admin');
    await step('A2', p, async () => {
      await p.getByLabel('New passcode', { exact: true }).fill('12345'); await p.getByLabel('The new passcode again').fill('12345');
      await p.getByRole('button', { name: 'Set up Ecordiargus' }).click(); await p.waitForTimeout(500);
      check('A2 short passcode shows the app message', /at least 6/i.test(await alerts(p) + await main.innerText()), await alerts(p));
      await p.getByLabel('New passcode', { exact: true }).fill('730264'); await p.getByLabel('The new passcode again').fill('730264');
      await p.getByRole('button', { name: 'Set up Ecordiargus' }).click(); await p.getByRole('heading', { name: "Today's observations" }).waitFor();
    });
    let sessionTitle = '';
    await step('14.1', p, async () => {
      await main.getByRole('button', { name: 'Download my sessions' }).click(); await p.waitForTimeout(1500);
      const regs = await p.getByRole('region', { name: 'Registers' }).innerText();
      check('W15 sessions list has words', regs.trim().length > 10, regs.replace(/\s+/g, ' ').slice(0, 140));
      await ctx.setOffline(true); await p.waitForTimeout(600);
      const take = main.getByRole('button', { name: /Take the register/ }).first();
      if (!(await take.count())) { check('14.1 a session to take a register for', false, 'no Take the register button'); return; }
      sessionTitle = (await take.getAttribute('aria-label')) || '';
      await take.click(); await p.waitForTimeout(800);
      const marks = main.getByRole('combobox', { name: /^Mark for/ });
      await marks.nth(1).selectOption('Late');
      await marks.nth(2).selectOption({ label: 'Absent with a reason' }); await p.waitForTimeout(300);
      const reason = main.getByRole('combobox', { name: /^Reason/ }); if (await reason.count()) await reason.first().selectOption({ index: 1 });
      await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).click(); await p.waitForTimeout(1500);
      await ctx.setOffline(false); await p.waitForTimeout(2500);
      const send = main.getByRole('button', { name: 'Send now' }); if (await send.count()) { await send.click(); await p.waitForTimeout(3000); }
      if (!/Today's observations/.test(await h1(p))) await p.goto(ARGUS + '/');
      await p.getByRole('heading', { name: "Today's observations" }).waitFor();
      const home = await main.innerText();
      check('W12 sent register named', /Register/.test(home.match(/Sent to Ecordiatlas[\s\S]{0,600}/)?.[0] || ''));
      check('W14 session says Register sent', /Register sent/i.test(await p.getByRole('region', { name: 'Registers' }).innerText()));
      const sess = await atlasApi(b, 'GET', '/api/v1/sessions?from=' + new Date().toISOString().slice(0, 10) + '&to=' + new Date().toISOString().slice(0, 10));
      const items = Array.isArray(sess) ? sess : (sess.Items || sess.Sessions || Object.values(sess).find(Array.isArray) || []);
      const withReg = items.filter(s => /Atten|Register/i.test(JSON.stringify(s)) && /Late/i.test(JSON.stringify(s)));
      let found = withReg.length > 0;
      if (!found) for (const s of items.slice(0, 10)) { const d = await atlasApi(b, 'GET', `/api/v1/sessions/${s.Id}`); if (/Late/i.test(JSON.stringify(d))) { found = true; break; } }
      check('14.1 register on the session in Ecordiatlas', found, `${items.length} sessions today`);
    });
    await step('14.2', p, async () => {
      await main.getByRole('button', { name: 'Download employers' }).click(); await p.waitForTimeout(1500);
      await ctx.setOffline(true); await p.waitForTimeout(600);
      await main.getByRole('button', { name: 'Start a workplace visit' }).click(); await p.waitForTimeout(800);
      const emp = main.getByRole('combobox', { name: 'Employer', exact: true });
      await emp.selectOption({ index: 3 }); const empName = (await emp.locator('option:checked').textContent()).trim(); const empId = await emp.inputValue(); await p.waitForTimeout(300);
      const app = main.getByRole('combobox', { name: 'Apprentice', exact: true }); if ((await app.locator('option').count()) > 1) await app.selectOption({ index: 1 });
      const checks = main.getByRole('list').first().getByRole('combobox'); const k = await checks.count();
      for (let i = 0; i < k; i++) await checks.nth(i).selectOption(i === k - 1 ? 'No' : (i === 4 ? 'Not relevant' : 'Yes'));
      await main.getByRole('textbox').last().fill('Met the site supervisor. ' + stamp);
      await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).click(); await p.waitForTimeout(1500);
      check('14.2 visit waiting to send', /Waiting to send[\s\S]{0,300}Visit/i.test(await main.innerText()));
      const toastText = []; await p.exposeFunction('noteToast', t => toastText.push(t)).catch(() => {}); await p.evaluate(() => new MutationObserver(() => { const t = document.getElementById('toast'); if (t && !t.hidden) window.noteToast(t.textContent); }).observe(document.getElementById('toast'), { attributes: true, childList: true, characterData: true, subtree: true }));
      await ctx.setOffline(false); await p.waitForTimeout(2500);
      const send = main.getByRole('button', { name: 'Send now' }); if (await send.count()) { await send.click(); await p.waitForTimeout(3000); }
      check('new: sent message names a visit check', toastText.some(t => /1 visit check sent/.test(t)) && !toastText.some(t => /observation sent/.test(t)), [...new Set(toastText)].join(' | '));
      const sent = (await main.innerText()).match(/Sent to Ecordiatlas[\s\S]{0,700}/)?.[0] || '';
      check('W12 sent visit named', /Visit/i.test(sent), sent.replace(/\s+/g, ' ').slice(0, 220));
      check('W13 sent note not observation-only', !/Only the staff member's manager can change them there/.test(sent));
      await p.screenshot({ path: `${OUT}/14-visit-sent.png` });
      const d = await atlasApi(b, 'GET', `/api/v1/safeguarding/employers/${empId}`);
      check('14.2 visit on the employer\'s page', JSON.stringify(d).includes(stamp), `${empName} (${empId})` + (JSON.stringify(d).includes(stamp) ? '' : ': ' + JSON.stringify(d).slice(0, 200)));
    });
    await step('14.3', p, async () => {
      await p.getByRole('button', { name: 'Lock' }).click(); await p.waitForTimeout(500);
      await p.getByLabel('Passcode', { exact: true }).fill('000000'); await p.getByRole('button', { name: /Unlock/ }).click(); await p.waitForTimeout(800);
      check('14.3 tries left shown', /tr(y|ies) left/i.test(await alerts(p)), await alerts(p));
      await p.getByLabel('Passcode', { exact: true }).fill('730264'); await p.getByRole('button', { name: /Unlock/ }).click(); await p.getByRole('heading', { name: "Today's observations" }).waitFor();
      await main.getByRole('button', { name: 'Change passcode' }).click(); await p.waitForTimeout(500);
      await p.getByLabel('Current passcode').fill('730264'); await p.getByLabel('New passcode', { exact: true }).fill('918273'); await p.getByLabel('The new passcode again').fill('918273');
      await main.getByRole('button', { name: 'Change passcode' }).click(); await p.waitForTimeout(800);
      check('14.3 passcode changed', /Passcode changed/i.test(await p.locator('body').innerText()));
    });
    await step('14.4', p, async () => {
      await p.getByRole('button', { name: 'Lock' }).click(); await p.waitForTimeout(500);
      await p.getByRole('button', { name: 'Forgotten your passcode?' }).or(p.getByRole('link', { name: 'Forgotten your passcode?' })).first().click(); await p.waitForTimeout(1200);
      const t = await p.locator('body').innerText();
      check('14.4 sign-in again screen', /sign in/i.test(t), (await h1(p)) + ' / ' + t.replace(/\s+/g, ' ').slice(0, 160));
      check('W17 no "needs a signal" while online', !/needs a signal/i.test(t));
      await p.screenshot({ path: `${OUT}/14-forgotten.png` });
    });
    await ctx.close();
  }
  // 14.5 Remove everything, with something unsent (a fresh device)
  {
    const { ctx, p, main } = await signIn(b, 'guide.admin@example.test', 'Alex Morgan', 'ilr_admin');
    await step('14.5', p, async () => {
      if (await p.getByLabel('New passcode', { exact: true }).count()) {
        await p.getByLabel('New passcode', { exact: true }).fill('730264'); await p.getByLabel('The new passcode again').fill('730264');
        await p.getByRole('button', { name: 'Set up Ecordiargus' }).click();
      }
      await p.getByRole('heading', { name: "Today's observations" }).waitFor();
      await main.getByRole('button', { name: 'Download employers' }).click(); await p.waitForTimeout(1500);
      await main.getByRole('button', { name: 'Start a workplace visit' }).click(); await p.waitForTimeout(800);
      await main.getByRole('combobox', { name: 'Employer', exact: true }).selectOption({ index: 2 }); await p.waitForTimeout(1000);
      await p.getByRole('link', { name: /Today's observations/ }).click(); await p.waitForTimeout(1000);
      p._lastDialog = '';
      await main.getByRole('button', { name: 'Remove everything from this device' }).click(); await p.waitForTimeout(1500);
      check('14.5 warning about unsent items', /not (yet )?(been )?sent|haven.t been sent|will be lost/i.test(p._lastDialog), p._lastDialog);
      check('W16 warning names a visit check', /visit/i.test(p._lastDialog));
      check('14.5 back to set-up screen', await p.getByLabel('New passcode', { exact: true }).count() > 0, await h1(p));
    });
    await ctx.close();
  }
  await b.close();
  console.log('\n==== ' + results.filter(r => r.ok).length + ' passed, ' + results.filter(r => !r.ok).length + ' failed');
  if (problems.length) console.log('Console/page errors:\n  ' + [...new Set(problems)].join('\n  '));
  require('fs').writeFileSync(OUT + '/results.json', JSON.stringify({ results, problems }, null, 1));
})();
