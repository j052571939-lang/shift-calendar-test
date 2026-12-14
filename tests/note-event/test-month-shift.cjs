// V0.5.33 regression: month prev/next navigation + shift type decided by work-block start.
// Bug 1 (formal V8.1.8 report): prev-month returned to current month instead of -1 month.
// Bug 2: a work block crossing a day/night rotation month flipped type mid-block
//        (e.g. B team 2027-06-30 night, 2027-07-01 wrongly day). The whole block must
//        keep the type of its first day; the next block uses the new month type.
process.env.TZ = 'Asia/Taipei';
const fs = require('fs'), assert = require('node:assert/strict'), path = require('path');
const { JSDOM } = require('jsdom');
const src = fs.readFileSync(process.env.APP_FILE || path.join(__dirname, '../../app-v041.html'), 'utf8');
const scripts = [...src.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x => x[1]);
let clock = Date.parse('2026-12-14T11:40:00+08:00'), count = 0;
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
w.eval(scripts[0] + "\nObject.assign(window,{shift,status,render,setSaved:s=>{saved=s},setOverrides:o=>{overrides=o},getView:()=>[viewYear,viewMonth]})");
const test = (n, f) => { f(); count++; console.log('PASS ' + n) };
const type = (k, s = B) => w.shift(k, s).type;
const cfg = over => ({ ...B, ...over });

try {
  // ---- Bug 1: month navigation ----
  test('nav: next crosses year 2026/12 -> 2027/1 -> 2027/2', () => {
    assert.equal($('monthTitle').textContent, '2026 年 12 月');
    $('nextMonth').click(); assert.equal($('monthTitle').textContent, '2027 年 1 月');
    $('nextMonth').click(); assert.equal($('monthTitle').textContent, '2027 年 2 月');
  });
  test('nav: prev steps back one month each click, never jumps to current month', () => {
    $('prevMonth').click(); assert.equal($('monthTitle').textContent, '2027 年 1 月');
    $('prevMonth').click(); assert.equal($('monthTitle').textContent, '2026 年 12 月');
    $('prevMonth').click(); assert.equal($('monthTitle').textContent, '2026 年 11 月');
    $('prevMonth').click(); assert.equal($('monthTitle').textContent, '2026 年 10 月');
  });
  test('nav: prev from 2027/7 goes 6,5,4 (screenshot month)', () => {
    $('monthTitle').click(); $('jumpYear').value = '2027'; $('jumpMonth').value = '6'; $('jumpGo').click();
    assert.equal($('monthTitle').textContent, '2027 年 7 月');
    $('prevMonth').click(); assert.equal($('monthTitle').textContent, '2027 年 6 月');
    $('prevMonth').click(); assert.equal($('monthTitle').textContent, '2027 年 5 月');
    $('nextMonth').click(); assert.equal($('monthTitle').textContent, '2027 年 6 月');
  });
  test('nav: prev crosses year backwards 2027/1 -> 2026/12', () => {
    $('monthTitle').click(); $('jumpYear').value = '2027'; $('jumpMonth').value = '0'; $('jumpGo').click();
    $('prevMonth').click(); assert.equal($('monthTitle').textContent, '2026 年 12 月');
  });
  test('nav: today button (only) returns to current month', () => {
    $('monthTitle').click(); $('jumpYear').value = '2030'; $('jumpMonth').value = '5'; $('jumpGo').click();
    assert.equal($('monthTitle').textContent, '2030 年 6 月');
    $('today').click(); assert.equal($('monthTitle').textContent, '2026 年 12 月');
  });

  // ---- Bug 2: block-start decides day/night ----
  test('screenshot case: 2027-06-30 + 07-01 both night, 07-04/05 day', () => {
    assert.equal(type('2027-06-30'), 'night');
    assert.equal(type('2027-07-01'), 'night');
    assert.equal(type('2027-07-02'), 'off'); assert.equal(type('2027-07-03'), 'off');
    assert.equal(type('2027-07-04'), 'daywork'); assert.equal(type('2027-07-05'), 'daywork');
  });
  test('screenshot case: 07-01 alarm/time follow night, 07-04 follow day', () => {
    const v = w.shift('2027-07-01', B);
    assert.equal(v.alarm, '17:50'); assert.ok(v.time.startsWith('20:00'));
    const d = w.shift('2027-07-04', B);
    assert.equal(d.alarm, '05:50'); assert.ok(d.time.startsWith('08:00'));
  });
  test('calendar render shows night pill on 2027-07-01', () => {
    $('monthTitle').click(); $('jumpYear').value = '2027'; $('jumpMonth').value = '6'; $('jumpGo').click();
    const cell = w.document.querySelector('[data-date="2027-07-01"]');
    assert.ok(cell.textContent.includes('夜班'), cell.textContent);
    assert.ok(w.document.querySelector('[data-date="2027-07-04"]').textContent.includes('早班'));
  });
  test('reverse day->night block crossing month keeps day, next block night', () => {
    const s = cfg({ first: 'day', base: '2027-08-31', rotationBase: '2027-07' }); // Jul-Aug day, Sep-Oct night
    assert.equal(type('2027-08-31', s), 'daywork'); assert.equal(type('2027-09-01', s), 'daywork');
    assert.equal(type('2027-09-04', s), 'night'); assert.equal(type('2027-09-05', s), 'night');
  });
  test('cross-year block keeps old type, next block new type', () => {
    const s = cfg({ first: 'day', base: '2026-12-31', rotationBase: '2026-11' }); // Nov-Dec day, Jan-Feb night
    assert.equal(type('2026-12-31', s), 'daywork'); assert.equal(type('2027-01-01', s), 'daywork');
    assert.equal(type('2027-01-04', s), 'night');
  });
  test('on=3 block crossing rotation month keeps start type for all 3 days', () => {
    const s = cfg({ base: '2027-06-29', rotationBase: '2027-05', on: '3', off: '2' }); // May-Jun night, Jul day
    for (const k of ['2027-06-29', '2027-06-30', '2027-07-01']) assert.equal(type(k, s), 'night', k);
    for (const k of ['2027-07-04', '2027-07-05', '2027-07-06']) assert.equal(type(k, s), 'daywork', k);
  });
  test('on=4 block crossing rotation month keeps start type for all 4 days', () => {
    const s = cfg({ base: '2027-06-29', rotationBase: '2027-05', on: '4', off: '2' });
    for (const k of ['2027-06-29', '2027-06-30', '2027-07-01', '2027-07-02']) assert.equal(type(k, s), 'night', k);
    assert.equal(type('2027-07-05', s), 'daywork');
  });
  test('block crossing month without rotation change is unchanged', () => {
    const s = cfg({ base: '2027-05-31', rotationBase: '2027-05' }); // May-Jun both night
    assert.equal(type('2027-05-31', s), 'night'); assert.equal(type('2027-06-01', s), 'night');
    assert.equal(type('2027-06-04', s), 'night');
  });
  test('rotation=1 monthly flip also respects block start', () => {
    const s = cfg({ base: '2027-06-30', rotationBase: '2027-06', rotation: '1' }); // Jun night, Jul day
    assert.equal(type('2027-07-01', s), 'night'); assert.equal(type('2027-07-04', s), 'daywork');
    const s2 = cfg({ base: '2027-07-31', rotationBase: '2027-06', rotation: '1' }); // Jul day, Aug night
    assert.equal(type('2027-08-01', s2), 'daywork'); assert.equal(type('2027-08-04', s2), 'night');
  });
  test('rotation=0 fixed type unaffected', () => {
    const s = cfg({ base: '2027-06-30', rotationBase: '2027-05', rotation: '0' });
    assert.equal(type('2027-07-01', s), 'night'); assert.equal(type('2027-07-04', s), 'night');
  });
  test('dates before base: earlier block also keeps its start type', () => {
    const s = cfg({ base: '2027-07-04', rotationBase: '2026-01' });
    assert.equal(type('2027-06-30', s), 'night'); assert.equal(type('2027-07-01', s), 'night');
    assert.equal(type('2027-07-04', s), 'daywork');
  });
  test('no rotationBase: anchor falls back to base month, block rule still applies', () => {
    const s = cfg({ base: '2026-01-02', rotationBase: '' });
    assert.equal(type('2027-07-01', s), 'night'); assert.equal(type('2027-07-04', s), 'daywork');
  });
  test('weekday mode unaffected by block rule', () => {
    const s = cfg({ mode: 'weekday', weekdays: [1, 2, 3, 4, 5] });
    assert.equal(type('2027-07-01', s), 'weekday'); // Thursday
    assert.equal(type('2027-07-03', s), 'off');     // Saturday
  });
  test('manual leave/overtime/restore on boundary day still win', () => {
    w.setSaved(B);
    w.setOverrides({ '2027-07-01': 'leave' });
    assert.equal(w.status('2027-07-01', B).type, 'leave');
    w.setOverrides({ '2027-07-01': { type: 'overtime', shift: 'day' } });
    const o = w.status('2027-07-01', B); assert.equal(o.type, 'overtime'); assert.equal(o.alarm, '05:50');
    w.setOverrides({});
    assert.equal(w.status('2027-07-01', B).type, 'night'); // restored to corrected base rule
  });
  test('sweep 2026-2028: every B work block is single-type', () => {
    let blocks = 0, cur = null;
    for (let d = new Date(2026, 0, 1); d < new Date(2029, 0, 1); d.setDate(d.getDate() + 1)) {
      const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const t = type(k);
      if (t === 'off') { cur = null; continue; }
      if (cur === null) { cur = t; blocks++; } else assert.equal(t, cur, k);
    }
    assert.ok(blocks > 250, 'blocks=' + blocks);
  });
  test('sweep on=3/on=4 configs: every block single-type across rotation boundaries', () => {
    for (const s of [cfg({ base: '2026-01-02', on: '3', off: '3' }), cfg({ base: '2026-01-02', on: '4', off: '2' }), cfg({ base: '2026-01-02', on: '4', off: '4', rotation: '1' })]) {
      let cur = null;
      for (let d = new Date(2026, 0, 1); d < new Date(2029, 0, 1); d.setDate(d.getDate() + 1)) {
        const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const t = type(k, s);
        if (t === 'off') { cur = null; continue; }
        if (cur === null) cur = t; else assert.equal(t, cur, k);
      }
    }
  });
  console.log(count + ' month-navigation / block-shift checks passed');
} catch (e) { console.error(e); process.exitCode = 1 } finally { setImmediate(() => dom.window.close()) }
