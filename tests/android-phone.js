// Ecordiargus in Chrome on an Android phone (the Ecordiactive_Pixel emulator, or a real phone with USB debugging), driven
// over adb. "No signal" is real: Wi-Fi and mobile data off, and the adb port links to Ecordiatlas and Ecordiargus removed,
// so neither can be reached. Covers Script 13 (observe with no signal, send when back), opening Ecordiargus with no signal
// (from the phone's own copy), a register offline (Script 14.1), lock and unlock (14.3), and the page fitting the screen.
// Usage: node tests/android-phone.js [atlasPort] [argusPort]   (defaults 5411 5412; the ports must be the same on the
// phone, which adb reverse sets up here). Needs adb on PATH or ANDROID_SDK_ROOT / LOCALAPPDATA\Android\Sdk.
const { _android } = require(process.env.PLAYWRIGHT || 'C:/Users/peter/Documents/ilr-portal/tests/e2e/node_modules/playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const AP = process.argv[2] || '5411', GP = process.argv[3] || '5412';
const ATLAS = `http://localhost:${AP}`, ARGUS = `http://localhost:${GP}`;
const OUT = path.join(__dirname, 'out'); require('fs').mkdirSync(OUT, { recursive: true });
const sdk = process.env.ANDROID_SDK_ROOT || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const ADB = require('fs').existsSync(path.join(sdk, 'platform-tools', 'adb.exe')) ? path.join(sdk, 'platform-tools', 'adb.exe') : 'adb';
const adb = (...a) => execFileSync(ADB, a, { encoding: 'utf8' }).trim();
const results = [];
const check = (id, ok, d = '') => { results.push({ id, ok: !!ok, d }); console.log(`${ok ? 'PASS' : 'FAIL'} ${id}${d ? ' :: ' + d : ''}`); };
const link = on => { for (const p of [AP, GP]) { try { adb('reverse', on ? `tcp:${p}` : '--remove', ...(on ? [`tcp:${p}`] : [`tcp:${p}`])); } catch { /* already gone */ } } };
const signal = on => { adb('shell', 'svc', 'wifi', on ? 'enable' : 'disable'); adb('shell', 'svc', 'data', on ? 'enable' : 'disable'); link(on); };

(async () => {
  const [device] = await _android.devices();
  if (!device) throw new Error('No Android device or emulator found by adb.');
  console.log('Phone:', device.model(), 'Android', adb('shell', 'getprop', 'ro.build.version.release'));
  const before = adb('shell', 'dumpsys', 'activity', 'activities').match(/topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)\//)?.[1];
  signal(true);
  await device.shell('am force-stop com.android.chrome');
  await device.shell('pm clear com.android.chrome').catch(() => {});
  const ctx = await device.launchBrowser();
  const p = ctx.pages()[0] || await ctx.newPage();
  const dialogs = [];
  p.on('dialog', d => { dialogs.push(d.message()); d.accept().catch(() => {}); });
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  const shot = n => p.screenshot({ path: path.join(OUT, `android-${n}.png`) });
  const main = p.locator('main');
  try {
    await p.goto(ATLAS + '/dev/ecordia-app');
    await p.evaluate(() => { const f = document.querySelector('form'); f.removeAttribute('target'); f.email.value = 'guide.quality@example.test'; f.name.value = 'Morgan Ellis'; f.role.value = 'ilr_admin'; f.returnUrl.value = '/atmosphere/'; f.submit(); });
    await p.waitForURL(u => u.href.startsWith(ARGUS), { timeout: 30000 }); await p.getByRole('heading', { level: 1 }).waitFor();
    const fit = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    check('phone: page fits the screen (no sideways scroll)', fit[0] <= fit[1], `${fit[0]} wide in ${fit[1]}`);
    await p.getByLabel('New passcode', { exact: true }).fill('482915'); await p.getByLabel('The new passcode again').fill('482915');
    await p.getByRole('button', { name: 'Set up Ecordiargus' }).click(); await p.getByRole('heading', { name: "Today's observations" }).waitFor();
    await shot('1-home');
    // 13.2 choose and download
    await main.getByRole('button', { name: 'Choose who to observe' }).click(); await p.waitForTimeout(1000);
    await p.getByRole('searchbox').fill('Hannah'); await p.waitForTimeout(600);
    await p.getByRole('checkbox', { name: /Hannah Price/ }).first().check();
    await main.getByRole('button', { name: 'Download' }).click(); await p.waitForTimeout(2000);
    await main.getByRole('button', { name: 'Download my sessions' }).click().catch(() => {}); await p.waitForTimeout(1500);
    const sw = await p.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration())?.active);
    check('phone: offline copy installed (service worker active)', sw);
    // no signal: open Ecordiargus afresh from the phone's own copy
    signal(false); await p.waitForTimeout(2500);
    const status = await p.getByRole('banner').getByRole('status').first().textContent().catch(() => '');
    check('phone: shows No signal when the signal goes', /no signal/i.test(status), status);
    await p.goto(ARGUS + '/', { timeout: 20000 }).catch(e => console.log('reload offline:', e.message.split('\n')[0]));
    await p.waitForTimeout(2000);
    const opened = await p.getByLabel('Passcode', { exact: true }).count() || await p.getByRole('heading', { name: "Today's observations" }).count();
    check('phone: Ecordiargus opens with no signal', opened > 0, await p.getByRole('heading', { level: 1 }).textContent().catch(() => 'no heading'));
    await shot('2-opened-offline');
    if (await p.getByLabel('Passcode', { exact: true }).count()) { await p.getByLabel('Passcode', { exact: true }).fill('482915'); await p.getByRole('button', { name: /Unlock/ }).click(); }
    await p.getByRole('heading', { name: "Today's observations" }).waitFor({ timeout: 10000 });
    // 13.3-13.4 observe and submit with no signal
    const ready = p.getByRole('region', { name: 'Ready to observe' });
    await ready.getByRole('link').or(ready.getByRole('button')).first().click(); await p.waitForTimeout(1200);
    const groups = main.getByRole('group'); const n = await groups.count();
    for (let i = 0; i < n; i++) { const r = groups.nth(i).getByRole('radio'); if (await r.count()) await r.nth(Math.min(2, (await r.count()) - 1)).check({ force: true }); }
    await main.getByLabel('Overall comments').fill('Observed on an Android phone with no signal.');
    const target = await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).boundingBox();
    check('phone: Submit button at least 24px tall', target && target.height >= 24, target && `${Math.round(target.height)}px`);
    await shot('3-observing');
    await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).click(); await p.waitForTimeout(2000);
    const home = await main.innerText();
    check('phone: observation waiting to send', /Waiting to send[\s\S]{0,300}Hannah Price/.test(home), (home.match(/Waiting to send[\s\S]{0,120}/)?.[0] || '').replace(/\s+/g, ' '));
    // 14.1 register with no signal (the quality lead is an Admin with Staff quality: observes and sees everyone's sessions)
    const take = main.getByRole('button', { name: /Take the register/ }).first();
    if (await take.count()) {
      await take.click(); await p.waitForTimeout(1000);
      await main.getByRole('combobox', { name: /^Mark for/ }).first().selectOption('late');
      await main.getByRole('button', { name: 'Submit to Ecordiatlas' }).click(); await p.waitForTimeout(2000);
      check('phone: register waiting to send', /Waiting to send[\s\S]{0,500}Register/.test(await main.innerText()));
    } else console.log('SKIP register: no session for this person this week');
    await shot('4-waiting');
    // 14.3 lock and unlock
    await p.getByRole('button', { name: 'Lock' }).click(); await p.waitForTimeout(600);
    await p.getByLabel('Passcode', { exact: true }).fill('482915'); await p.getByRole('button', { name: /Unlock/ }).click();
    await p.getByRole('heading', { name: "Today's observations" }).waitFor();
    check('phone: lock and unlock with no signal', true);
    // signal back
    signal(true); await p.waitForTimeout(6000);
    const send = main.getByRole('button', { name: 'Send now' }); if (await send.count()) { await send.click(); await p.waitForTimeout(4000); }
    const after = await main.innerText();
    check('phone: sent when the signal is back', /Sent to Ecordiatlas[\s\S]{0,200}Observation/.test(after) && !/Waiting to send[\s\S]{0,200}Hannah/.test(after),
      (after.match(/Sent to Ecordiatlas[\s\S]{0,160}/)?.[0] || after.slice(0, 160)).replace(/\s+/g, ' '));
    await shot('5-sent');
    console.log('dialogs:', dialogs.join(' || '));
  } catch (e) {
    check('phone run', false, e.message.split('\n')[0]); await shot('fail').catch(() => {});
  } finally {
    signal(true);
    await ctx.close().catch(() => {});
    if (before && before !== 'com.android.chrome') await device.shell(`monkey -p ${before} -c android.intent.category.LAUNCHER 1`).catch(() => {});
    await device.close();
    console.log(`\n==== ${results.filter(r => r.ok).length} passed, ${results.filter(r => !r.ok).length} failed`);
  }
})();
