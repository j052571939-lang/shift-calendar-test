// V0.5.34 / formal V8.2.1 regression: Google sign-in blocked by CSP.
// Firebase Auth dynamically loads https://apis.google.com/js/api.js; when CSP
// script-src omitted apis.google.com it threw auth/internal-error on iPhone.
const fs = require('fs'), assert = require('node:assert/strict'), path = require('path');
const root = path.join(__dirname, '../..');
const src = fs.readFileSync(process.env.APP_FILE || path.join(root, 'app-v041.html'), 'utf8');
let count = 0;
const test = (n, f) => { f(); count++; console.log('PASS ' + n) };

const csp = (src.match(/Content-Security-Policy" content="([^"]*)"/) || [])[1] || '';
const directive = name => (csp.split(';').map(x => x.trim()).find(x => x.startsWith(name + ' ')) || '');

test('csp: present with object-src none and default self', () => {
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("object-src 'none'"));
});
test('csp: script-src allows gstatic and apis.google.com (gapi loader)', () => {
  const d = directive('script-src');
  assert.ok(d.includes('https://www.gstatic.com'));
  assert.ok(d.includes('https://apis.google.com'));
  assert.ok(!d.includes('*'));
});
test('csp: frame-src allows auth handler, accounts and apis', () => {
  const d = directive('frame-src');
  assert.ok(d.includes('https://*.firebaseapp.com'));
  assert.ok(d.includes('https://accounts.google.com'));
  assert.ok(d.includes('https://apis.google.com'));
});
test('csp: connect-src allows googleapis/firebase/accounts/apis', () => {
  const d = directive('connect-src');
  for (const o of ['https://*.googleapis.com', 'https://*.firebaseio.com', 'https://*.firebaseapp.com', 'https://accounts.google.com', 'https://apis.google.com']) assert.ok(d.includes(o), o);
});
test('auth: imports popup, redirect and redirect-result', () => {
  assert.ok(src.includes('signInWithPopup,signInWithRedirect,getRedirectResult,onAuthStateChanged'));
});
test('auth: iOS standalone uses redirect, others popup', () => {
  assert.ok(src.includes('function isIOSStandalone()'));
  assert.ok(src.includes('navigator.standalone===true'));
  assert.ok(src.includes('display-mode: standalone'));
  assert.ok(src.includes('if(isIOSStandalone())'));
  assert.ok(src.includes('await signInWithRedirect(auth,provider)'));
  assert.ok(src.includes('else await signInWithPopup(auth,provider)'));
});
test('auth: redirect result handled on load with pending flag', () => {
  assert.ok(src.includes('getRedirectResult(auth).then'));
  assert.ok(src.includes('shift_assistant_auth_redirect_pending'));
  assert.ok(src.includes('登入完成，正在自動同步'));
});
test('auth: error messages classified, no blanket popup hint', () => {
  for (const code of ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/network-request-failed', 'auth/unauthorized-domain', 'auth/internal-error']) assert.ok(src.includes(code), code);
  assert.ok(!src.includes('請確認瀏覽器允許 Google 登入視窗'));
});
test('auth: error classifier returns distinct messages', () => {
  const m = src.match(/function authErrorMessage\(e\)\{.*\}/);
  assert.ok(m, 'authErrorMessage found');
  const fn = eval('(' + m[0].replace('function authErrorMessage', 'function') + ')');
  const msgs = ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/network-request-failed', 'auth/unauthorized-domain', 'auth/internal-error']
    .map(code => fn({ code, message: 'x' }));
  assert.equal(new Set(msgs).size, 5);
  assert.ok(msgs[4].includes('auth/internal-error'));
  assert.ok(!msgs[4].includes('允許'));
});
test('version: app version bumped and snapshot identical when present', () => {
  const v = (src.match(/const APP_VERSION='([^']+)'/) || [])[1];
  assert.ok(['0.5.34', '8.2.1'].includes(v), v);
  const snap = path.join(root, 'app-v0534.html');
  if (v === '0.5.34' && fs.existsSync(snap)) assert.equal(fs.readFileSync(snap, 'utf8'), src);
});
console.log(`test-auth-csp: ${count} passed`);
