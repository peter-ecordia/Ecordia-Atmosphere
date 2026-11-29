// The version file: Ecordiargus says when its build was made and which commit it came from, at /version.json, so
// that what is live can be told from outside (the guides-go-live check reads it). A development copy says
// "development"; a Release build gives "<time built>-<commit>". Usage: node tests/version.js [argusUrl]
const ARGUS = (process.argv[2] || process.env.ARGUS_URL || 'http://localhost:5412').replace(/\/$/, '');
const check = (id, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${id}${d ? ' :: ' + d : ''}`); if (!ok) process.exitCode = 1; };
(async () => {
  const r = await fetch(ARGUS + '/version.json');
  check('V1 version.json answers', r.status === 200, String(r.status));
  check('V2 it is never cached', (r.headers.get('cache-control') || '').includes('no-store'));
  const v = await r.json();
  check('V3 only version, built and commit', Object.keys(v).sort().join() === 'built,commit,version', Object.keys(v).join());
  check('V4 the commit is 7 characters or empty', /^([0-9a-f]{7})?$/.test(v.commit), v.commit);
  check('V5 the version is the time built and the commit', v.built ? v.version === (v.commit ? `${v.built}-${v.commit}` : v.built) && !Number.isNaN(Date.parse(v.built)) : v.version === 'development', v.version);
})().catch(e => { console.log('FAIL ' + e.message); process.exitCode = 1; });
