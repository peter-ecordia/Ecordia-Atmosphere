// Step 13.0 of the "Ecordiatlas test scripts" (Ecordiargus): opening Ecordiargus from Ecordiapp's Menu, end to end on
// this computer. Ecordiapp runs on the mock Ecordia server (ecordia-app tests-mock), which signs the one-time launch
// token as Ecordia's server does, with the same key as a development Ecordiatlas; Ecordiatlas checks the token, signs
// the person in and sends them on to Ecordiargus, which opens signed in, on its set-up screen.
// Needs, all on this computer:
//   - Ecordiatlas (a development copy) with Atmosphere__Url = the Ecordiargus address below, and EcordiaApp:SigningKey
//   - Ecordiargus with Atlas__Url = that Ecordiatlas
//   - the mock:  set MOCK_PORT=5446&& set MOCK_ILR_KEY=<the same key>&& node tests-mock/windows/mockrun.mjs   (in ecordia-app)
//   - the app:   set MOCK_PORT=5446&& set ATLAS_URL=<Ecordiatlas>&& node node_modules/vite/bin/vite.js --config tests-mock/windows/vite.mock-atlas.config.mjs --port 5447
// Usage: node tests/from-ecordiapp.js [appUrl] [atlasUrl] [argusUrl]   (defaults 5447, 5440, 5442)
const { chromium } = require(process.env.PLAYWRIGHT_TEST || 'C:/Users/peter/Documents/ilr-portal/tests/e2e/node_modules/@playwright/test');
const APP = process.argv[2] || process.env.APP_URL || 'http://localhost:5447';
const ATLAS = process.argv[3] || process.env.ATLAS_URL || 'http://localhost:5440';
const ARGUS = process.argv[4] || process.env.ARGUS_URL || 'http://localhost:5442';
const OUT = __dirname + '/out';
require('fs').mkdirSync(OUT, { recursive: true });
const results = [];
const check = (id, ok, detail = '') => { results.push({ id, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${id}${detail ? ' :: ' + detail : ''}`); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'en-GB', timezoneId: 'Europe/London' });
  const problems = [];
  ctx.on('page', p => { p.on('pageerror', e => problems.push(`${new URL(p.url()).host}: ${e.message}`)); });
  const app = await ctx.newPage();
  app.on('pageerror', e => problems.push(`app: ${e.message}`));
  app.on('dialog', d => { problems.push(`app said: ${d.message()}`); console.log('  app said:', d.message()); d.dismiss().catch(() => {}); });
  try {
    // Ecordiapp: an assessor with Ecordia's ILR admin role (the mock's "ilradmin"; the mock takes any password).
    await app.goto(APP);
    await app.getByLabel('Username').fill('ilradmin');
    await app.getByLabel('Password', { exact: true }).fill('mock');
    await app.getByRole('radio', { name: /Yes, it.s my own device/ }).check();
    await app.getByRole('button', { name: 'Sign in', exact: true }).click();
    await app.getByLabel('Username').waitFor({ state: 'detached', timeout: 20_000 });
    for (const close of ['Close', 'Not now', 'Skip']) { const c = app.getByRole('button', { name: close, exact: true }).first(); if (await c.isVisible().catch(() => false)) await c.click().catch(() => {}); }
    await app.getByRole('button', { name: /^Menu/ }).first().click();
    const item = app.getByRole('button', { name: /^Ecordiargus/ });
    check('13.0a', await item.isVisible(), 'Ecordiapp\'s Menu has Ecordiargus (observations, opens in a new tab)');

    // Menu › Ecordiargus: a tab of its own, signed in through Ecordiatlas.
    // (every page load in any tab from here on, with how it was asked for: the sign-in is a POST to Ecordiatlas)
    const hops = [];
    ctx.on('request', r => { if (r.isNavigationRequest()) hops.push({ url: r.url(), method: r.method() }); });
    const [tab] = await Promise.all([ctx.waitForEvent('page'), item.click()]);
    await tab.waitForURL(u => u.href.startsWith(ARGUS), { timeout: 30_000 });
    await tab.getByRole('heading', { level: 1 }).waitFor({ timeout: 30_000 });
    const heading = (await tab.getByRole('heading', { level: 1 }).textContent()).trim();
    check('13.0b', /^Choose a passcode$|^Unlock Ecordiargus$|^Today's observations$|^Which organisation\?$/.test(heading), `Ecordiargus opens signed in: "${heading}"`);
    check('13.0c', hops.every(h => !/token=/i.test(h.url)), 'the launch token is never in an address (it is posted)');
    check('13.0d', hops.some(h => h.url.startsWith(ATLAS + '/sso/ecordia-app') && h.method === 'POST'), `went through Ecordiatlas: ${hops.map(h => `${h.method} ${new URL(h.url).host}${new URL(h.url).pathname}`).join(' → ')}`);
    // Who Ecordiargus thinks it is: the person Ecordia's server named in the token (the mock's Isla Records).
    const me = await tab.evaluate(async (atlas) => { try { const r = await fetch(atlas + '/api/v1/me', { credentials: 'include' }); return r.ok ? r.json() : { status: r.status }; } catch (e) { return { error: String(e) }; } }, ATLAS);
    check('13.0e', /^isla\.records@example\.org$/i.test(me.Actor || '') && me.FromEcordiaApp === true && me.CurrentUkprn === 10000001,
      `signed in to Ecordiatlas from Ecordiapp as ${me.Actor}, at ${me.CurrentTenantName} (UKPRN ${me.CurrentUkprn})`);
    await tab.screenshot({ path: `${OUT}/from-ecordiapp.png` });
    check('13.0f', problems.length === 0, problems.join(' | ') || 'no script errors');
  } catch (e) {
    check('13.0', false, 'threw: ' + e.message.split('\n')[0]);
    await app.screenshot({ path: `${OUT}/from-ecordiapp-fail.png` }).catch(() => {});
  } finally {
    // Tidy: the mock's person joined Test College when they first signed in; take them out again (as the dev admin).
    try {
      const admin = await (await b.newContext()).newPage();
      await admin.goto(ATLAS + '/dev/ecordia-app');
      await admin.evaluate(() => { const f = document.querySelector('form'); f.removeAttribute('target'); f.email.value = 'ilr.admin@example.test'; f.name.value = 'Test ILR Admin'; f.role.value = 'ilr_admin'; f.returnUrl.value = '/app/my-work'; f.submit(); });
      await admin.waitForURL(u => u.pathname.startsWith('/app/'));
      await admin.waitForFunction(() => typeof api === 'function');
      await admin.evaluate(async () => {
        const users = await api('GET', '/api/v1/tenant/users');
        for (const u of (users.filter ? users : users.Users || []).filter(x => /^isla\.records@example\.org$/i.test(x.Email || ''))) await api('DELETE', `/api/v1/tenant/users/${u.UserId}`);
      });
    } catch (e) { console.log('(tidy: ' + e.message.split('\n')[0] + ')'); }
    await b.close();
  }
  const failed = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
