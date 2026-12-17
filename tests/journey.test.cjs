const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Journey = require('../journey.js');
const source = fs.readFileSync(path.join(__dirname,'../levelink.js'),'utf8');
function section(first, last) {
  const start = source.indexOf(first);
  const end = source.indexOf(last, start);
  assert.ok(start >= 0 && end > start, first);
  return source.slice(start, end);
}
const yesterday='2026-12-17', today='2026-12-18';

function session() {
  return {cur:1, totalSets:3, isRest:false, end:60000, setS:60, restS:15, tLeft:60};
}
test('a session rounds up to the very last millisecond of the deadline', () => {
  const s = {...session(),totalSets:1};
  assert.equal(Journey.advance(s,59999),false);
  assert.equal(s.tLeft,1);
  assert.equal(Journey.advance(s,60000),true);
  assert.equal(s.tLeft,0);
});
test('a delayed clock catches up over multiple work and rest phases without drifting', () => {
  const s=session();
  assert.equal(Journey.advance(s,60111),false);
  assert.deepEqual([s.isRest,s.cur,s.tLeft,s.end],[true,2,15,75000]);
  assert.equal(Journey.advance(s,152700),false);
  assert.deepEqual([s.isRest,s.cur,s.tLeft,s.end],[false,3,58,210000]);
  assert.equal(Journey.advance(s,210000),true);
  assert.equal(Journey.advance(session(),999000),true);
});
test('a paused session does not progress during a long sleep', () => {
  const s={...session(),paused:true};
  assert.equal(Journey.advance(s,10000000),false);
  assert.deepEqual(s,{...session(),paused:true});
});

function profile() {
  return {format:'levelink',version:1,world:'sao',name:'Alex',records:[
    {__id:'a',name:'Lire',icon:'📚',color:'#9f78ff',sets:2,duration_minutes:15,rest_minutes:1,
      completed_dates:yesterday,completion_log:[{date:yesterday,xp:10,source:'timer'}],
      light_day:today,light_duration_minutes:5,created_at:'2026-12-17T10:00:00Z'},
    {__id:'t',text:'Préparer mon sac',completed_dates:today},
    {__id:'player',total_xp:500,active_bet:{id:'b',active:true,start_date:yesterday,xp:100,days:3},
      floor_boss:{id:'boss',active:true,trigger_xp:500,reward_xp:250}}
  ]};
}
const parse=value=>Journey.parseBackup(JSON.stringify(value));
test('the backup round-trip retains XP, quests, tasks, timers history, challenges and the world', () => {
  const backup=profile();
  backup.settings={entitlements:{theme_colors:true}};
  backup.records[2].entitlements={theme_colors:true};
  const verified=parse(backup);
  assert.equal(verified.world,'sao');
  assert.equal(verified.name,'Alex');
  const [quest,task,player]=verified.records;
  assert.equal(quest.completion_log[0].xp,10);
  assert.equal(quest.completion_log[0].source,'timer');
  assert.equal(quest.light_duration_minutes,5);
  assert.equal(task.text,backup.records[1].text);
  assert.equal(player.total_xp,500);
  assert.equal(player.floor_boss.reward_xp,250);
  assert.equal(player.active_bet.start_date,yesterday);
  assert.ok(!('entitlements' in player) && !('settings' in verified));
  assert.deepEqual(parse({...verified,format:'levelink',version:1}),verified);
});
test('malformed saves never become progress', () => {
  assert.throws(()=>Journey.parseBackup('not-json'));
  for(const change of [
    b=>b.version++,b=>b.records.pop(),b=>b.records.push({__id:'two',total_xp:1}),
    b=>b.records[0].__id='t',b=>b.records[0].__id='" onclick="foo',
    b=>b.records[0].color='#12',b=>b.records[0].icon='<b>',
    b=>b.records[0].duration_minutes=0,b=>b.records[0].sets=3500,
    b=>b.records[0].completed_dates='2026-02-29',
    b=>b.records[0].completion_log[0].date=today,
    b=>b.records[0].completion_log.push(b.records[0].completion_log[0]),
    b=>b.records[2].total_xp=-1,b=>b.records[2].active_bet.days=0
  ]) {
    const backup=profile(); change(backup);
    assert.throws(()=>parse(backup),String(change));
  }
  assert.equal(Journey.validDay('2028-02-29'),true);
});

function memory(initial){
  const values = new Map(Object.entries(initial));
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
}
test('if local storage fills up during import, previous progress and the previous backup are restored', () => {
  const db=memory({data:'old',backup:'oldest'});
  const write=db.setItem;
  db.setItem=(key,value)=>{if(key==='settings')throw Error('quota');write(key,value);};
  assert.throws(()=>Journey.commit(db,[['backup','old'],['new','data'],['data','edited'],['settings','name']]),/quota/);
  assert.equal(db.getItem('data'),'old');
  assert.equal(db.getItem('new'),null);
  assert.equal(db.getItem('backup'),'oldest');
  Journey.commit(db,[['data','edited'],['backup',null]]);
  assert.equal(db.getItem('data'),'edited');
  assert.equal(db.getItem('backup'),null);
});
function legacy(initial){
  const db=memory(initial), warning={querySelector:()=>warning,hidden:true};
  const c=vm.createContext({Journey,document:{getElementById:()=>warning},window:{localStorage:db}});
  vm.runInContext(section('const ICONS=', 'function exportJourney(')+
    section('function ensurePData()', 'function bossData()'),c);
  return {db,warning,c};
}
test('saved worlds merge only once and preserve independently earned histories',()=>{
  const q=profile().records[0];
  const initial={
    hr2_data:JSON.stringify([q,{total_xp:21}]),
    hr2_data_sao:JSON.stringify([{...q,completed_dates:today,completion_log:[{date:today,xp:5}]},{total_xp:50}])
  };
  const {db,c}=legacy(initial);
  assert.ok(c.syncAll());
  const merged=JSON.parse(db.getItem('hr2_data'));
  assert.equal(merged.length,2);
  assert.equal(merged[0].completed_dates,[yesterday,today].join(','));
  assert.equal(merged[1].total_xp,50);
  assert.ok(merged[1].__id);
  db.setItem('hr2_data_sao',JSON.stringify([{total_xp:80}]));
  const next=legacy({hr2_data:db.getItem('hr2_data'),hr2_data_sao:db.getItem('hr2_data_sao'),lk_unified_store_v3:db.getItem('lk_unified_store_v3')});
  assert.equal(next.c.records().at(-1).total_xp,50);
});
test('a corrupt save and progress from another tab are never silently overwritten',()=>{
  for(const raw of ['{','[3]','[{"completed_dates":[],"name":"X"}]','[{"total_xp":"invalid"}]']){
    const {db,warning,c}=legacy({hr2_data:raw});
    assert.equal(c.syncAll(),false);
    assert.equal(db.getItem('hr2_data'),raw);
    assert.equal(warning.hidden,false);
  }
  const {db,c,warning}=legacy({hr2_data:'[]'});
  db.setItem('hr2_data','[{"total_xp":1}]');
  assert.equal(c.syncAll(),false);
  assert.equal(db.getItem('hr2_data'),'[{"total_xp":1}]');
  assert.match(warning.textContent,/onglet/);
});

function calendar(habits=[]) {
  const c=vm.createContext({TODAY:today,habits, Journey});
  vm.runInContext(section('function localDateKey','function escapeHTML')+
    section('function dates(', 'function appendCompletionRecord')+
    section('function streak(', 'function lvlFromPoints')+
    section('function chainDates(', 'function xpOf(')+
    section('const completionIndex=', 'function updateWeekDots')+
    section('function recordStreak(', 'function renderAnalyse')+
    section('function challengeOptions(', 'function challengePanel('),c);
  return c;
}
test('new quests do not lower previous scores, and undo invalidates the calendar index',()=>{
  const q=profile().records[0];
  const c=calendar([q,{name:'Sport',created_at:'2026-12-18T12:00:00',completed_dates:''}]);
  assert.deepEqual({...c.daySummary(yesterday)},{total:1,done:1,xp:10,pct:1});
  assert.equal(c.daySummary(today).total,2);
  assert.equal(c.analysePatterns().rate,50);
  assert.equal(c.analysePatterns().last,null);
  q.completed_dates='';
  assert.equal(c.daySummary(yesterday).xp,0);
  assert.equal(c.daySummary(yesterday).done,0);
});
test('current streak survives until the next midnight and best streak survives gaps',()=>{
  const c=calendar();
  const dates=['2026-12-09','2026-12-08','2026-12-10',yesterday,yesterday,'2026-12-16'];
  assert.equal(c.streak(dates),2);
  assert.equal(c.recordStreak(dates),3);
  assert.equal(c.streak(['2026-12-16']),0);
  assert.equal(c.streak([...dates,today]),3);
  assert.equal(c.dayOffset('2026-12-31',1),'2027-01-01');
  assert.equal(c.daysBetween('2026-03-28','2026-03-30'),2);
  assert.equal(c.daysBetween('2026-10-24','2026-10-26'),2);
});
test('a local date change triggers one refresh even after multiple wake events',()=>{
  let renders=0;
  const c=vm.createContext({TODAY:yesterday,lastConf:yesterday,selectedDay:yesterday,localDateKey:()=>today,
    refreshJournalDate(){},renderAll(){renders++;}});
  vm.runInContext(section('function refreshDay(){','\nrefreshJournalDate();'),c);
  c.refreshDay();c.refreshDay();
  assert.equal(renders,1);assert.equal(c.selectedDay,today);assert.equal(c.lastConf,'');
});
test('all challenge days must have closed and succeeded, even when returning several days late',()=>{
  const c=calendar();
  const check=(day,failed)=>Journey.completedChallenge('2026-12-15',day,3,c.dayOffset,date=>date!==failed);
  assert.equal(check(yesterday),null);
  assert.equal(check(today),true);
  assert.equal(check('2026-12-22',yesterday),false);
  assert.equal(check(yesterday,'2026-12-15'),false);
  assert.equal(c.challengeOptions(49).length,0);
  for(const xp of [50,70,99,100,4500]){
    const options=c.challengeOptions(xp);
    assert.equal(options.length,3);
    assert.ok(options.every(option=>option.xp>0 && option.xp<=xp/2));
  }
});
test('shield days bridge the chain but do not grant an extra completion or XP',()=>{
  const q=profile().records[0];
  q.completed_dates='2026-12-15,2026-12-17';
  q.completion_log[0].protected_day='2026-12-16';
  const c=calendar([q]);
  assert.equal(c.streak(c.chainDates(q)),3);
  assert.equal(c.daySummary('2026-12-16').done,0);
  assert.equal(c.daySummary('2026-12-16').xp,0);
  const backup=profile();backup.records[0]=q;
  assert.equal(parse(backup).records[0].completion_log[0].protected_day,'2026-12-16');
});
