// V0.5.37 regression: lunar date + solar terms restored (lost in V8.2.0 overlay).
// Old formal V8.1.8 showed lunar date in each calendar cell + selected-date info
// and solar terms (e.g. 2027/7/1 五月廿七, 7/7 小暑, 7/23 大暑).
// Accuracy anchors: CWA/HKO (2027 CNY Feb 6, 2028 leap-5th month Jun 23-Jul 21,
// 2049 CNY Feb 2 no leap month, 2049 小暑 Jul 6 / 大暑 Jul 22 / 冬至 Dec 21).
// Supported range: solar 1900-01-31..2049-12-31 (lunar table 1900-2049).
process.env.TZ = 'Asia/Taipei';
const fs = require('fs'), assert = require('node:assert/strict'), path = require('path');
const { JSDOM } = require('jsdom');
const src = fs.readFileSync(process.env.APP_FILE || path.join(__dirname, '../../app-v041.html'), 'utf8');
const scripts = [...src.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x => x[1]);
let clock = Date.parse('2026-12-15T14:31:00+08:00'), count = 0;
const dom = new JSDOM(src, { url: 'https://example.invalid/app-v041.html', runScripts: 'outside-only' });
const w = dom.window, $ = id => w.document.getElementById(id);
w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
w.alert = () => {}; w.confirm = () => true;
w.fetch = () => Promise.reject(Error('offline'));
w.setInterval = () => 0; w.TextEncoder = TextEncoder;
const D = w.Date;
w.Date = class extends D { constructor(...a) { super(...(a.length ? a : [clock])) } static now() { return clock } };
const B = { mode: 'shift', team: 'B', first: 'night', base: '2026-01-02', rotationBase: '2026-01', on: '2', off: '2', rotation: '2', dayStart: '08:00', dayEnd: '20:10', nightStart: '20:00', nightEnd: '08:10', dayAlarm: '05:50', nightAlarm: '17:50', holidayOff: true, makeupWork: false, weekdays: [1, 2, 3, 4, 5] };
w.localStorage.setItem('shift_assistant_app_preview_01', JSON.stringify({ schedule: B, overrides: {}, notes: {} }));
w.eval(scripts[0] + "\nObject.assign(window,{lunarText,solarTermName,info,status,render})");
const test = (n, f) => { f(); count++; console.log('PASS ' + n) };
const cell = k => w.document.querySelector('[data-date="' + k + '"]');

try {
  test('screenshot month 2027/7: 7/1 五月廿七, 7/4 六月初一, cells render lunar', () => {
    assert.equal(w.lunarText('2027-07-01'), '五月廿七');
    assert.equal(w.lunarText('2027-07-04'), '六月初一');
    $('monthTitle').click(); $('jumpYear').value = '2027'; $('jumpMonth').value = '6'; $('jumpGo').click();
    assert.match(cell('2027-07-01').textContent, /五月廿七/);
    assert.match(cell('2027-07-04').textContent, /六月初一/);
    assert.equal(w.document.querySelectorAll('#calendar .lunar').length, 31);
  });
  test('solar terms 2027: 小暑 7/7, 大暑 7/23, 立秋 8/8 (not fixed 8/7)', () => {
    assert.equal(w.solarTermName('2027-07-07'), '小暑');
    assert.equal(w.solarTermName('2027-07-23'), '大暑');
    assert.equal(w.solarTermName('2027-08-08'), '立秋');
    assert.equal(w.solarTermName('2027-08-07'), '');
    assert.match(cell('2027-07-07').textContent, /小暑/);
    assert.match(cell('2027-07-23').textContent, /大暑/);
  });
  test('CNY anchors 2026/2027/2028/2029/2030/2035/2040 (CWA/HKO)', () => {
    for (const k of ['2026-02-17','2027-02-06','2028-01-26','2029-02-13','2030-02-03','2035-02-08','2040-02-12'])
      assert.equal(w.lunarText(k), '正月初一', k);
    assert.equal(w.lunarText('2027-02-05'), '臘月廿九');
  });
  test('leap months: 2025 閏六月, 2028 閏五月 boundaries', () => {
    assert.equal(w.lunarText('2025-07-25'), '閏六月初一');
    assert.equal(w.lunarText('2025-08-22'), '閏六月廿九');
    assert.equal(w.lunarText('2025-08-23'), '七月初一');
    assert.equal(w.lunarText('2028-06-22'), '五月三十');
    assert.equal(w.lunarText('2028-06-23'), '閏五月初一');
    assert.equal(w.lunarText('2028-07-21'), '閏五月廿九');
    assert.equal(w.lunarText('2028-07-22'), '六月初一');
  });
  test('2049 spot checks: CNY 2/2, no leap month, terms, year end', () => {
    assert.equal(w.lunarText('2049-02-02'), '正月初一');
    assert.equal(w.lunarText('2049-01-01'), '冬月廿八');
    assert.equal(w.lunarText('2049-07-06'), '六月初七');
    assert.equal(w.lunarText('2049-07-22'), '六月廿三');
    assert.equal(w.lunarText('2049-12-31'), '臘月初七');
    assert.equal(w.solarTermName('2049-02-03'), '立春');
    assert.equal(w.solarTermName('2049-07-06'), '小暑');
    assert.equal(w.solarTermName('2049-07-22'), '大暑');
    assert.equal(w.solarTermName('2049-12-21'), '冬至');
    for (let m = 1; m <= 12; m++) for (let d = 1; d <= 28; d++) {
      const k = '2049-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      assert.ok(!w.lunarText(k).startsWith('閏'), k + ' should not be leap month in 2049');
    }
  });
  test('every day 2026-2049 has a valid lunar date; 24 terms per year', () => {
    const re = /^閏?[正二三四五六七八九十冬臘]月(初[一二三四五六七八九十]|十[一二三四五六七八九]|二十|廿[一二三四五六七八九]|三十)$/;
    for (let y = 2026; y <= 2049; y++) {
      let terms = 0;
      for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 86400000) {
        const dt = new Date(t), k = dt.toISOString().slice(0, 10);
        assert.match(w.lunarText(k), re, k);
        if (w.solarTermName(k)) terms++;
      }
      assert.equal(terms, 24, y + ' solar terms');
    }
  });
  test('today/selected/sheet info include lunar + term', () => {
    $('today').click();
    assert.match($('actualTodayInfo').textContent, /農曆：冬月初七/); // 2026-12-15
    assert.match($('todayInfo').textContent, /農曆/);
    assert.match($('dateInfo').textContent, /農曆：冬月初七/);
    const html = w.info('2027-07-07', w.status('2027-07-07', B));
    assert.match(html, /農曆：六月初四/);
    assert.match(html, /節氣：小暑/);
  });
  test('share image draws lunar + term; legend has 節氣', () => {
    assert.match(src, /fillText\(fit\(lunarText\(k\)/);
    assert.match(src, /const term=solarTermName\(k\)/);
    assert.match(w.document.querySelector('.legend').textContent, /節氣/);
  });
  test('layout: lunar/term scale with font size, cell grows, light-mode term color', () => {
    assert.match(src, /\.day\{min-height:calc\(88px \* var\(--font-scale,1\)\)\}/);
    assert.match(src, /\.day \.lunar\{font-size:calc\(10px \* var\(--font-scale,1\)\)/);
    assert.match(src, /\.day \.term\{font-size:calc\(10px \* var\(--font-scale,1\)\)/);
    assert.match(src, /\.themeLight \.day \.term\{color:#047857\}/);
  });
  console.log('\n' + count + ' lunar/solar-term tests passed');
} catch (e) { console.error(e); process.exit(1) }
