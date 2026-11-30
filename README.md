# Ecordiargus

Ecordiargus is the offline app for Ecordiatlas's Staff rubrics add-on (spec: *Ecordia Atmosphere – Spec*, 21 Nov 2026).
Staff use it to observe colleagues against the rubrics defined in Ecordiatlas, with no internet during the observation.
It is a web app that installs on a phone, tablet or computer (mobile first).

It was called Atmosphere until 24 Nov 2026. Everything people see now says Ecordiargus; names that devices or
Ecordiatlas depend on keep the old name so nothing breaks: the folder and project `Atmosphere.Web`, the device storage
`ecordia-atmosphere`, the API path `/api/v1/atmosphere/*`, the `atmosphere` client header and Ecordiatlas's `Atmosphere:Url` setting.

This repository is the app and a small web host for it. Everything else is Ecordiatlas's
([peter-ecordia/Ecordiatlas](https://github.com/peter-ecordia/Ecordiatlas)): sign-in, rubrics, observations, the
encryption keys and the API (`/api/v1/atmosphere/*`). Ecordiatlas's README, *Staff rubrics (add-on) → Ecordiargus*,
describes the server side.

## How it works

1. **Prepare** (online): sign in with the Ecordiatlas account and choose who you'll observe (planned observations for the
   next 7 days are listed, today's ticked), with a rubric for each that fits their role.
2. **Cache**: each person's name, role and rubric go onto the device. Ecordiatlas locks that rubric version, so the
   observation is always kept against the version it was done on.
3. **Observe** (offline): levels, comments, photos (shrunk, location removed), overall comments and actions, saved on
   the device as you go (IndexedDB).
4. **Submit**: checked first (a level for every criterion, the comments and evidence the rubric asks for), then sent at
   once or, with no signal, by background sync when the signal is back (iPhone and iPad have no background sync, so
   there it goes when Ecordiargus is next opened). It arrives in Ecordiatlas shared with the staff member.
5. **Clear**: once Ecordiatlas answers, the device deletes its copy.

Before submission an observation can only be changed here, on the device. After it, Ecordiatlas owns it: only the staff
member's manager can change it there, unless the manager lets the observer. Downloads and drafts stay on a device for up
to 14 days; a draft still there is sent to Ecordiatlas unfinished and the manager is emailed.

**On the device** everything is encrypted (AES-256-GCM) with a key only the observer's passcode opens (at least 6
characters; it locks after 5 minutes away). What is waiting to be sent is sealed to Ecordiatlas's public key, so the
phone can't read it back and the browser can send it in the background. *Forgotten your passcode?* unlocks after
signing in to Ecordiatlas again.

## Visit checks (safeguarding at work)

Ecordiargus also does **workplace visits** and **subcontractor audits** offline (Ecordiatlas: *Safeguarding at work*,
`Services/SafeguardingWorkService.cs`). *Download employers* on the home screen fetches the checklists, the employers of the
person's learners with their learners and, for admins, the subcontractors (`GET /api/v1/atmosphere/visit-pack`), kept encrypted
like rubric downloads. A visit is a draft on the device (saved as you go), then sealed and sent through the same outbox and
endpoint as observations, marked `Purpose: "visit"` (workplace: employer, apprentice, date, checks, notes; subcontractor:
date, checks, learners spoken to, findings, actions and due date). It arrives on the employer's page or the Safeguarding
page's Subcontractors in Ecordiatlas. No Staff rubrics add-on is needed for visits.

## Registers offline (attendance)

*Download my sessions* on the home screen fetches the person's sessions from yesterday to a week ahead (everyone's for
Admins and Editors) with their learners (`GET /api/v1/atmosphere/register-pack`). *Take the register* marks each learner
present, late, absent with a reason or absent with no reason, offline and encrypted; it is sent sealed through the same
outbox (`Purpose: "register"`) and saved in Ecordiatlas as the session's register (`SessionService.RegisterAsync`).

## Sign-in

Ecordiargus has no sign-in of its own: it calls Ecordiatlas's API with the person's Ecordiatlas sign-in. For that:

- **Ecordiargus and Ecordiatlas must share a parent domain**, e.g. `atmosphere.ecordia.co.uk` and `ilr.ecordia.co.uk`, so
  the sign-in cookie goes with Ecordiargus's calls. (On different domains it would also need Ecordiatlas's
  `EcordiaApp:CrossSiteCookies` and browsers that allow third-party cookies, so don't.)
- Ecordiatlas's `Atmosphere:Url` names this site: it lets only this site call the API (CORS) and sends people here
  after signing in (`/sso/atmosphere`).
- From the Ecordia app, the Menu's *Ecordiargus* opens it already signed in, with a one-time launch token
  (`/sso/ecordia-app`, `returnUrl=/atmosphere/`).
- From Ecordiatlas, Staff → Rubrics → *Observe offline (Ecordiargus)*.

## Files

| | |
|---|---|
| `src/Atmosphere.Web/Program.cs` | The host: serves the files with security headers (CSP allows only this site and Ecordiatlas), and `/config.json` with Ecordiatlas's address |
| `wwwroot/index.html`, `atmosphere.js` | The screens: set-up and unlock, today's observations, choosing who to observe, observing |
| `wwwroot/store.js` | Storage on the device and encryption; sends what is waiting (used by the page and the service worker) |
| `wwwroot/sw.js` | Service worker: keeps the app's files for offline use, background sync |
| `wwwroot/base.css` | A copy of Ecordiatlas's look (colours, controls, rubric levels); `atmosphere.css` is Ecordiargus's own layout |
| `wwwroot/manifest.json`, icons | Installing it |

## Settings

| Setting | |
|---|---|
| `Atlas:Url` | Ecordiatlas's address, e.g. `https://ilr.ecordia.co.uk` (required) |

And in Ecordiatlas: `Atmosphere:Url` = this site's address, e.g. `https://atmosphere.ecordia.co.uk`.

## Accessibility (WCAG 2.2 AA)

Ecordiargus is built to WCAG 2.2 AA, like Ecordiatlas, in light and dark (it follows the device) and down to 320px wide:

- skip link, one `h1` per screen, focus moved to it, and the tab title names the screen
- every control has a visible label (the people search, each person's rubric, each action and its due date); criteria
  are fieldsets with the criterion as the legend; level cards are radio buttons
- control edges are 2px and at least 3:1 in both themes: fields, buttons, the photo buttons, tick boxes and radio buttons
  (drawn by `base.css`, not the browser) and the rubric level cards
- status messages are announced: the signal, saving, how many people a search finds, and the overall result (only when
  it changes, not on every keystroke in a comment); errors stay on screen until closed (Close or Escape)
- the passcode boxes work with password managers and paste (`autocomplete`), so nothing has to be remembered
  and retyped (3.3.8)

`base.css` is a copy of Ecordiatlas's look, so a change to its controls there should be copied here too.

## Running it on this computer

1. Run Ecordiatlas with `Atmosphere__Url=http://localhost:5285` (its `appsettings.Development.json` already says so).
   The Claude preview entry `ilr-portal-atmosphere` runs it on http://localhost:5281.
2. `dotnet run --project src/Atmosphere.Web --launch-profile http` → http://localhost:5285 (`Atlas:Url` is
   http://localhost:5281 in `appsettings.Development.json`). Preview entry: `atmosphere`.
3. Sign in through Ecordiatlas's test page, http://localhost:5281/dev/ecordia-app, with return URL `/atmosphere/`
   (e.g. `team.manager@example.test`, organisation 10000001, which has the Staff rubrics add-on).

Both on `localhost` count as the same site, so the sign-in carries across as it will under ecordia.co.uk.

## Browser tests

`node tests/scripts-13-14.js <atlasUrl> <argusUrl>` runs Scripts 13 (observer) and 14 (admin) from the "Ecordiatlas
test scripts" Claude Doc at phone size, with a PASS/FAIL line per check and the Ecordiatlas read-back (the observation
shared with the staff member, the register on the session, the visit on the employer). It signs in through
`/dev/ecordia-app` as the guide test people (guide.observer, guide.admin, guide.quality) and needs a session today: set
them up as in Ecordiatlas's `docs/user-guides/README.md`. Uses Playwright from Ecordiatlas's `tests/e2e`. Last run
28 Nov 2026: 31 passed. When a screen changes, change its step in the Doc and its check here.

- `node tests/subcontractor-audit.js <atlasUrl> <argusUrl>`: a subcontractor audit with no signal, sent, and read back in
  Ecordiatlas with the auditor's name. Needs a subcontractor: `node tests/make-subcontractor.js <atlasUrl>` once per
  database makes EcordiaTraining (98765432) one of Test College's (10000001). Last run 28 Nov 2026: 10 passed.
- `node tests/android-phone.js <atlasPort> <argusPort>`: Chrome on an Android phone or emulator over adb (the
  `Ecordiactive_Pixel` emulator here), with a real loss of signal: Wi-Fi and data off and the adb port links removed.
  Observes and takes a register with no signal, opens Ecordiargus afresh with no signal, locks and unlocks, and sends
  when the signal is back. Last run 28 Nov 2026 on Android 16, Chrome 133: 9 passed.
- `node tests/from-ecordiapp.js <appUrl> <atlasUrl> <argusUrl>` (step 13.0): Ecordiapp's Menu › Ecordiargus end to end
  on this computer. Ecordiapp runs on its mock Ecordia server (ecordia-app `tests-mock`), which signs the one-time
  launch token with the development Ecordiatlas's signing key (`MOCK_ILR_KEY`) and names its address (`MOCK_ILR_URL`);
  Ecordiatlas (with `Atmosphere__Url`) checks the token and sends the person on; Ecordiargus (with `Atlas__Url`) opens
  signed in. The commands are in the file's first lines. It takes the mock's person out of Test College at the end.
  Last run 29 Nov 2026: 6 passed. With Ecordia's real test site this waits for a hosted Ecordiatlas that the test
  site's launch token is set up for.

## Which build is running

`GET /version.json` gives the time the build was made and its commit (`BuildVersion.cs`). A Release build is stamped by
`Directory.Build.targets`; a development copy says "development". Set `SOURCE_COMMIT` when building somewhere with no
`.git` folder. The guides-go-live check reads it to know what is live. Test: `node tests/version.js [argusUrl]`.

## Deploying

Any host for an ASP.NET Core 8 app (e.g. Azure App Service), HTTPS only, at a subdomain of the same parent domain as
Ecordiatlas. Set `Atlas:Url` here and `Atmosphere:Url` in Ecordiatlas. The service worker updates the app on the next
visit with a signal.

On Ecordia's test server (IIS, beside Ecordiatlas): the Claude Doc
[Setting up Ecordiatlas and Ecordiargus on the test server](https://claude.ai/artifact/WZfTHQ2iWtCZ2VYqbqFQxc) gives
the zip, the IIS site and its one setting. It needs the .NET 8 Hosting Bundle.

## Not built yet

- Going from Ecordiargus into the Ecordia app already signed in: its *Ecordia* link opens the app, which asks for its
  own sign-in if it has none on that device. That needs Ecordia's server to accept a sign-in from Ecordiatlas, which
  Ecordia has to agree against its security standards.
- Tested in desktop Chrome (offline drafts, submitting with Ecordiatlas unreachable, sending when back, the 14-day
  send, passcode recovery, phone width) and in Chrome on an Android 16 emulator (`tests/android-phone.js`); not yet on
  an iPhone or iPad (Safari has no background sync, so waiting items send when Ecordiargus is next opened).
