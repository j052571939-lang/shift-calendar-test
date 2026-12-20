// V0.5.38 regression: day/night shift colors bright + legend in sync.
// User screenshot (formal V8.2.4 dark): calendar 早班 pill was dark brown
// #88540b while legend dot was bright orange; 夜班 pill dark purple #463a87
// vs bright legend purple. Fix: single source of truth --orange/--purple
// CSS vars shared by pills, legend swatches, preview, info pill and the
// share-image canvas (read via getComputedStyle).
const fs = require('fs'), assert = require('node:assert/strict'), path = require('path');
const src = fs.readFileSync(process.env.APP_FILE || path.join(__dirname, '../../app-v041.html'), 'utf8');
let count = 0;
const test = (n, f) => { f(); count++; console.log('PASS ' + n) };
const varOf = name => (src.match(new RegExp(name + ':(#[0-9a-fA-F]{3,6})')) || [])[1];
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] };
const contrast = (a, b) => { const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x); return (l1 + .05) / (l2 + .05) };
const hue = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx === mn) return 0; const d = mx - mn; return ((mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) };

test('shared vars: bright orange day, bright purple night', () => {
  assert.equal(varOf('--orange'), '#ff7a00');
  assert.equal(varOf('--purple'), '#8a4fff');
  assert.equal(varOf('--orange-text'), '#2b1600');
  assert.equal(varOf('--purple-text'), '#fff');
});
test('calendar pills use the shared vars, old dark hexes gone', () => {
  assert.match(src, /\.pill\.daywork\{background:var\(--orange\);color:var\(--orange-text\)/);
  assert.match(src, /\.pill\.night\{background:var\(--purple\);color:var\(--purple-text\)/);
  for (const old of ['#88540b', '#463a87', '#b66b12', '#6e58ad', '🟠', '🟣']) assert.ok(!src.includes(old), old);
});
test('legend swatches use same vars as pills (label color = legend color)', () => {
  assert.match(src, /class="sw" style="background:var\(--orange\)"><\/span>早班/);
  assert.match(src, /class="sw" style="background:var\(--purple\)"><\/span>夜班/);
});
test('text contrast >= 4.5 for both pills (presbyopia-readable)', () => {
  assert.ok(contrast('#ff7a00', '#2b1600') >= 4.5, contrast('#ff7a00', '#2b1600'));
  assert.ok(contrast('#8a4fff', '#ffffff') >= 4.5, contrast('#8a4fff', '#ffffff'));
});
test('day orange distinguishable from overtime yellow', () => {
  assert.match(src, /\.pill\.overtime\{background:#f5c842/);
  assert.ok(Math.abs(hue('#ff7a00') - hue('#f5c842')) >= 15, hue('#ff7a00') + ' vs ' + hue('#f5c842'));
});
test('share image reads same vars; preview + info reuse pill classes', () => {
  assert.match(src, /daywork:cs\.getPropertyValue\('--orange'\)/);
  assert.match(src, /night:cs\.getPropertyValue\('--purple'\)/);
  assert.ok(src.includes(`<span class="pill '+v.type+'">`));
  assert.match(src, /'<span class="pill '\+v\.type\+'">'\+esc\(v\.label\)/);
});
test('light mode / appearance themes do not override shift colors', () => {
  assert.ok(!/\.themeLight[^{]*\.pill\.(daywork|night)/.test(src));
  assert.ok(!/setProperty\('--(orange|purple)'/.test(src));
});
console.log(count + ' color tests passed');
