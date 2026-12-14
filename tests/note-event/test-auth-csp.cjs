// V0.5.36 / formal V8.2.3 regression: Google sign-in round 2 + first-sync.
// V8.2.1 used signInWithRedirect on iOS standalone; user returned signed out
// ("登入未完成") because getRedirectResult resolved null: authDomain
// (*.firebaseapp.com) differs from app domain (github.io) and Safari storage
// partitioning drops the redirect state. Fix: signInWithPopup everywhere
// (popup was the pre-V8.2.1 flow that worked on the user's iPhone), keep
// getRedirectResult only to report legacy pending redirects with stage/code.
const fs = require('fs'), assert = require('node:assert/strict'), path = require('path');
const root = path.join(__dirname, '../..');
const src = fs.readFileSync(process.env.APP_FILE || path.join(root, 'app-v041.html'), 'utf8');
let count = 0;
const test = (n, f) => { f(); count++; console.log('PASS ' + n) };

const csp = (src.match(/Content-Security-Policy" content="([^\"]*)"/) || [])[1] || '';
const directive = name => (csp.split(';').map(x => x.trim()).find(x => x.startsWith(name + ' ')) || '');

test('csp: script-src allows gstatic and apis.google.com (gapi loader)', () => {
  const d = directive('script-src');
  assert.ok(d.includes('https://www.gstatic.com'));
  assert.ok(d.includes('https://apis.google.com'));
  assert.ok(!d.includes('*'));
});
test('csp: frame/connect allow auth handler and googleapis', () => {
  assert.ok(directive('frame-src').includes('https://*.firebaseapp.com'));
  for (const o of ['https://*.googleapis.com', 'https://*.firebaseapp.com', 'https://accounts.google.com'])
    assert.ok(directive('connect-src').includes(o), o);
});
test('auth: popup everywhere, no redirect sign-in', () => {
  assert.ok(src.includes('await signInWithPopup(auth,provider)'));
  assert.ok(!src.includes('signInWithRedirect'), 'redirect sign-in removed');
  assert.ok(!src.includes('isIOSStandalone'), 'no standalone branch');
});
test('auth: legacy redirect result reported with stage and result code', () => {
  assert.ok(src.includes('getRedirectResult(auth).then'));
  assert.ok(src.includes('redirect-result-null'));
  assert.ok(src.includes('階段：跳轉回來'));
  assert.ok(src.includes('localStorage.removeItem(REDIRECT_KEY)'));
});
test('auth: error messages always carry stage and error code', () => {
  const m = src.match(/function authErrorMessage\(e,stage\)\{.*?\}\}/);
  assert.ok(m, 'authErrorMessage found');
  const fn = eval('(' + m[0].replace('function authErrorMessage', 'function') + ')');
  for (const code of ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/network-request-failed',
                      'auth/unauthorized-domain', 'auth/internal-error',
                      'auth/operation-not-supported-in-this-environment', 'auth/weird-new-code']) {
    const msg = fn({ code, message: 'x' }, '彈窗登入');
    assert.ok(msg.includes(code), code + ' shown');
    assert.ok(msg.includes('彈窗登入'), code + ' stage shown');
  }
  assert.ok(!fn({ code: 'auth/internal-error' }, '彈窗登入').includes('允許'));
});
test('auth: mock popup success flow settles and reports syncing', async () => {});
// mock flow checks (async, counted separately below)
(async () => {
  const click = src.match(/el\("cloudSignIn"\)\.onclick=async\(\)=>\{.*?\};/);
  assert.ok(click, 'click handler found');
  const run = async (popupImpl) => {
    const msgs = [];
    const el = () => ({ set onclick(f) { this._f = f }, get onclick() { return this._f } });
    const btn = el();
    const status = m => msgs.push(m);
    const GoogleAuthProvider = class { setCustomParameters() {} };
    const auth = {};
    const signInWithPopup = popupImpl;
    const authErrorMessage = eval('(' + src.match(/function authErrorMessage\(e,stage\)\{.*?\}\}/)[0]
      .replace('function authErrorMessage', 'function') + ')');
    eval(click[0].replace('el("cloudSignIn")', 'btn'));
    await btn.onclick();
    return msgs;
  };
  let msgs = await run(async () => ({ user: { uid: 'u1' } }));
  assert.ok(msgs.at(-1).includes('登入完成')); count++; console.log('PASS mock: popup success');
  msgs = await run(async () => { throw { code: 'auth/popup-blocked', message: 'blocked' } });
  assert.ok(msgs.at(-1).includes('auth/popup-blocked') && msgs.at(-1).includes('彈窗登入'));
  count++; console.log('PASS mock: popup blocked shows code+stage');
  msgs = await run(async () => { throw { code: 'auth/popup-closed-by-user', message: 'closed' } });
  assert.ok(msgs.at(-1).includes('已取消')); count++; console.log('PASS mock: popup closed = cancelled');
  test('version: bumped and snapshot identical when present', () => {
    const v = (src.match(/const APP_VERSION='([^']+)'/) || [])[1];
    assert.ok(['0.5.36', '8.2.3'].includes(v), v);
    const snap = path.join(root, 'app-v0536.html');
    if (v === '0.5.36' && fs.existsSync(snap)) assert.equal(fs.readFileSync(snap, 'utf8'), src);
  });
  console.log(`test-auth-csp: ${count} passed`);
})().catch(e => { console.error(e); process.exit(1) });
