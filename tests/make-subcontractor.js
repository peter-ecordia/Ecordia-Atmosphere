// Once per database: makes EcordiaTraining (UKPRN 98765432) an active subcontractor of Test College (10000001), the guide
// test organisation, by inviting it as guide.admin and accepting as an EcordiaTraining admin. Usage: node tests/make-subcontractor.js [atlasUrl]
const { chromium } = require(process.env.PLAYWRIGHT_TEST || 'C:/Users/peter/Documents/ilr-portal/tests/e2e/node_modules/@playwright/test');
const ATLAS = process.argv[2] || process.env.ATLAS_URL || 'http://localhost:5411';
async function as(b, email, name, ukprn, role = 'ilr_admin') {
  const p = await (await b.newContext()).newPage();
  await p.goto(ATLAS + '/dev/ecordia-app');
  await p.evaluate(([e, n, u, r]) => { const f = document.querySelector('form'); f.removeAttribute('target'); f.email.value = e; f.name.value = n; f.ukprn.value = u; f.role.value = r; f.returnUrl.value = '/app/'; f.submit(); }, [email, name, ukprn, role]);
  await p.waitForURL(u => u.pathname.startsWith('/app/'), { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1200);
  p.call = (m, u, body) => p.evaluate(async ([m, u, body]) => { try { return await api(m, u, body); } catch (e) { return { error: String(e) }; } }, [m, u, body]);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const prime = await as(b, 'guide.admin@example.test', 'Alex Morgan', '10000001');
  const made = await prime.call('POST', '/api/v1/tenant/subcontractors', { Ukprn: 98765432 });
  console.log('invite', JSON.stringify(made));
  if (made.Id) {
    const sub = await as(b, 'guide.subadmin@example.test', 'Priya Shah', '98765432');
    console.log('sub at', sub.url());
    console.log('accept', JSON.stringify(await sub.call('POST', `/api/v1/tenant/agreements/${made.Id}/accept`)));
  }
  console.log('subs now', JSON.stringify(await prime.call('GET', '/api/v1/safeguarding/subcontractors')).slice(0, 400));
  await b.close();
})();
