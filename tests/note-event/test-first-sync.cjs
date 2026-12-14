const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.env.APP_FILE||__dirname+'/../../app-v041.html','utf8');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
for(const s of scripts)new vm.Script(s.replace(/^import .*;$/gm,''));
let checks=0;function test(name,f){f();checks++;console.log('PASS '+name)}
const syncScript=scripts.find(s=>s.includes('function unionMerge'));
assert.ok(syncScript,'sync script with unionMerge present');
const core=syncScript.slice(syncScript.indexOf('function canonicalize'),syncScript.indexOf('function retryCloudCheck'));
const c=vm.createContext({TextEncoder,setTimeout:()=>0,clearTimeout:()=>{},el:()=>null,console});
vm.runInContext(core,c);
const J=x=>JSON.stringify(x);
const sched={mode:'shift',team:'B',first:'night',base:'2026-01-02',rotationBase:'2026-01',on:'2',off:'2',rotation:'2',dayStart:'08:00',dayEnd:'20:10',nightStart:'20:00',nightEnd:'08:10',dayAlarm:'05:50',nightAlarm:'17:50',holidayOff:true,makeupWork:false,weekdays:[1,2,3,4,5]};
const empty={schedule:null,overrides:{},notes:{}};
const local={schedule:sched,overrides:{'2026-12-20':'leave'},notes:{'2026-12-20':'本機記事'}};
const remote={schedule:sched,overrides:{'2026-12-22':'overtime'},notes:{'2026-12-22':'雲端記事'}};

test('cloud empty: isEmpty + union keeps local (upload establishes baseline)',()=>{
  assert.equal(c.isEmptySyncData(empty),true);
  const m=c.unionMerge(J(local),J(empty));
  assert.equal(m.data.notes['2026-12-20'],'本機記事');
  assert.equal(m.data.schedule.team,'B');
});
test('local empty: isEmpty + union keeps remote (download establishes baseline)',()=>{
  assert.equal(c.isEmptySyncData(local),false);
  const m=c.unionMerge(J(empty),J(remote));
  assert.equal(m.data.notes['2026-12-22'],'雲端記事');
  assert.equal(m.data.overrides['2026-12-22'],'overtime');
});
test('identical both sides: diff summary says schedule same, union equals',()=>{
  const s=c.diffSummary(J(local),J(local));
  assert.match(s,/班表規則：相同/);
  assert.match(s,/同一天不同 0 筆/);
  assert.equal(c.stableJSON(c.unionMerge(J(local),J(local)).data),c.stableJSON(local));
});
test('both differ different dates: union preserves both notes and overrides',()=>{
  const m=c.unionMerge(J(local),J(remote));
  assert.equal(m.data.notes['2026-12-20'],'本機記事');
  assert.equal(m.data.notes['2026-12-22'],'雲端記事');
  assert.equal(m.data.overrides['2026-12-20'],'leave');
  assert.equal(m.data.overrides['2026-12-22'],'overtime');
});
test('check diff without baseline: summary shows counts and differing dates',()=>{
  const s=c.diffSummary(J(local),J(remote));
  assert.match(s,/本機：B班/);
  assert.match(s,/雲端：B班/);
  assert.match(s,/記事僅本機 1 筆（2026-12-20）/);
  assert.match(s,/僅雲端 1 筆（2026-12-22）/);
});
test('same-date note conflict stops merge',()=>{
  const r=JSON.parse(J(remote));r.notes={'2026-12-20':'雲端改的'};r.overrides={};
  const m=c.unionMerge(J(local),J(r));
  assert.equal(m.data,undefined);
  assert.match(m.conflicts.join('；'),/記事 2026-12-20/);
});
test('same-date override conflict stops merge',()=>{
  const r=JSON.parse(J(remote));r.notes={};r.overrides={'2026-12-20':'overtime'};
  const m=c.unionMerge(J(local),J(r));
  assert.equal(m.data,undefined);
  assert.match(m.conflicts.join('；'),/請假\/加班 2026-12-20/);
});
test('schedule conflict stops merge',()=>{
  const r=JSON.parse(J(remote));r.schedule={...sched,team:'A'};
  const m=c.unionMerge(J(local),J(r));
  assert.equal(m.data,undefined);
  assert.match(m.conflicts.join('；'),/班表規則不同/);
});
test('note event metadata travels with its note in union',()=>{
  const l=JSON.parse(J(local));l.notes['@event:2026-12-20']='{"time":"09:00"}';
  const m=c.unionMerge(J(l),J(remote));
  assert.equal(m.data.notes['@event:2026-12-20'],'{"time":"09:00"}');
});
test('first-sync UI and dead-end guards present in HTML',()=>{
  for(const id of['cloudFirstSync','cloudFirstSyncSummary','cloudMergeFirst','cloudUseLocal','cloudUseRemote'])
    assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(html.includes('showFirstSync(uid,local,remote'));
  assert.ok(html.includes('首次同步尚未建立基準：請在上方資料同步區選合併'));
  assert.ok(!html.includes('尚無可確認的同步基準，已停止手動上傳'));
  assert.ok(html.includes('檢查差異失敗（階段：讀取雲端，錯誤碼：'));
});
console.log(checks+' first-sync checks passed; Firebase live and iPhone UI not tested.');
