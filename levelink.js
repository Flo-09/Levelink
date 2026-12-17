/* Levelink • Browser entry point. All scripts and artwork are served locally. */
if(navigator.connection?.saveData||navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2){
  document.body.classList.add('low-perf');
}
// CONSTANTS
const ICONS=['⚔️','🧘','📚','🏃','💪','🎨','✍️','🎵','🌿','💤','🍎','🧹','💊','🐕','☀️','🧠','🔥','⚡','🎯','🏋️'];
const COLOR_NAMES=['Bleu','Rouge','Vert','Ambre','Violet','Rose','Cyan','Orange','Pourpre','Vert feuille'];
const COLORS=['#2979ff','#e53935','#00c853','#ffab40','#7c4dff','#e91e63','#00bcd4','#ff6d00','#9c27b0','#4caf50'];
const LEVELS=[
  {rank:'E',xp:0,color:'#607d8b'},{rank:'D',xp:100,color:'#2979ff'},
  {rank:'C',xp:300,color:'#00c853'},{rank:'B',xp:600,color:'#ffab40'},
  {rank:'A',xp:1000,color:'#e91e63'},{rank:'S',xp:1500,color:'#ff6d00'},
  {rank:'SS',xp:2500,color:'#9c27b0'},{rank:'SSS',xp:4000,color:'#ffd700'}
];
const SAO_COL=['#29b6f6','#00d4ff','#0099ff','#1a8fff','#2979ff','#7c4dff','#e040fb','#ff4081','#ff6d00','#ffd700'];
const FLOOR_TITLES=['Rang E','Rang D','Rang C','Rang B','Rang A','Rang S','Rang SS','Rang SSS','Monarque'];
function saoInfo(xp){
  const L=Math.min(100,Math.floor(xp/25)+1);
  const col=SAO_COL[Math.min(Math.floor((L-1)/10),9)];
  const base=(L-1)*25,pct=L<100?Math.round((xp-base)/25*100):100;
  return{isSAO:true,level:L,rank:'Nv.'+L,color:col,pct,xp,nextXp:L<100?L*25:Infinity,nextRank:L<100?'Nv.'+(L+1):'MAX',idx:L-1};
}
const BADGES=[
  {id:'first',name:'Premier Pas',icon:'⚔️',desc:'1 quête créée',chk:()=>habits.length>=1},
  {id:'three',name:'Triple Menace',icon:'💪',desc:'3 quêtes créées',chk:()=>habits.length>=3},
  {id:'five',name:'Légendaire',icon:'★',desc:'5 quêtes créées',chk:()=>habits.length>=5},
  {id:'week',name:'Semaine de Feu',icon:'🔥',desc:'7 jours consécutifs',chk:()=>habits.some(h=>streak(chainDates(h))>=7)},
  {id:'month',name:'Mois Parfait',icon:'⭐',desc:'30 jours consécutifs',chk:()=>habits.some(h=>streak(chainDates(h))>=30)},
  {id:'rankD',name:'Rang D',icon:'🔵',desc:'Atteindre le rang D',chk:()=>(pdata?.total_xp||0)>=100},
  {id:'rankS',name:'Rang S',icon:'🔴',desc:'Atteindre le rang S',chk:()=>(pdata?.total_xp||0)>=(getU()==='sao'?1475:1500)},
  {id:'perfect',name:'Journée Parfaite',icon:'✨',desc:'Toutes les quêtes du jour',chk:()=>habits.length>0&&habits.every(h=>dates(h).includes(TODAY))},
];

// STATE
/* The storage adapter keeps the current session usable after a failed write.
   Never overwrite a corrupt or concurrently replaced save. */
let storageBlocked = false;
function warnStorage(message) {
  const box=document.getElementById('storage-warning');
  box.querySelector('span').textContent=message;
  box.hidden=false;
}
const storage = (() => {
  const memory = new Map();
  function fail() {
    warnStorage('Sauvegarde indisponible. Exporte ta progression avant de fermer cette page.');
  }
  return {
    getItem(key){
      if(memory.has(key))return memory.get(key);
      try{return window.localStorage.getItem(key);}
      catch{fail();return null;}
    },
    setItem(key,value){
      if (!storageBlocked) {
        try{window.localStorage.setItem(key,value);memory.delete(key);return true;}
        catch{fail();}
      }
      memory.set(key,String(value));
      return false;
    }
  };
})();
function genId(){return Date.now().toString(36)+Math.random().toString(36).slice(2);}
function readStoredArray(key){
  const raw=storage.getItem(key);
  if(raw==null)return [];
  try{
    const rows=JSON.parse(raw);
    if(!Array.isArray(rows))throw Error();
    let players=0;
    const ids=new Set();
    for(const item of rows){
      if(!item||typeof item!=='object'||Array.isArray(item))throw Error();
      const types=[item.name,item.text,item.total_xp].filter(value=>value!=null).length;
      if(types!==1)throw Error();
      if(item.name!=null&&typeof item.name!=='string')throw Error();
      if(item.text!=null&&typeof item.text!=='string')throw Error();
      if(item.total_xp!=null){
        if(++players>1||!Number.isSafeInteger(item.total_xp)||item.total_xp<0)throw Error();
        const bet=item.active_bet;
        if(bet?.active&&(!Journey.validDay(bet.start_date)||!Number.isSafeInteger(bet.xp)||
           !Number.isInteger(bet.days)||bet.days<1||bet.days>365||bet.xp<0))throw Error();
      }
      for(const field of ['completed_dates','completed_timestamps','rest_days','resistance_log']){
        if(item[field]!=null&&typeof item[field]!=='string')throw Error();
      }
      if(item.completion_log!=null&&(!Array.isArray(item.completion_log)||
        item.completion_log.some(record=>!record||!Journey.validDay(record.date))))throw Error();
      if(!item.__id||!/^[a-zA-Z0-9_-]{1,120}$/.test(String(item.__id))||ids.has(String(item.__id)))item.__id=genId();
      item.__id=String(item.__id);
      ids.add(item.__id);
    }
    return rows;
  }catch{
    storageBlocked=true;
    warnStorage('Sauvegarde illisible. La copie d’origine est conservée. Importe une copie valide depuis les paramètres.');
    return [];
  }
}

const UK='lk_u';
const getU=()=>storage.getItem(UK)==='sao'?'sao':'sl';
const setU=u=>storage.setItem(UK,u);
const SKEY='hr2_settings';
const DATA_KEY='hr2_data';
const LEGACY_SAO_DATA_KEY='hr2_data_sao';
function DKEY(){return DATA_KEY;}
function mergeCsvValues(a,b){
  return [...new Set([...(a||'').split(','),...(b||'').split(',')].filter(Boolean))].sort().join(',');
}
function storedCompletionHistory(item){
  if(Array.isArray(item.completion_log))return item.completion_log.filter(entry=>entry&&entry.date).map(entry=>({...entry}));
  const completionDates=(item.completed_dates||'').split(',').filter(Boolean);
  const timestamps=(item.completed_timestamps||'').split(',').filter(Boolean);
  const resistance=(item.resistance_log||'').split(',').filter(Boolean);
  return completionDates.map((date,index)=>({
    date,
    completed_at:timestamps[index]||null,
    resistance:resistance[index]!=null&&resistance[index]!==''?Number(resistance[index]):null,
    xp:null,
    source:'legacy'
  }));
}
function mergeCompletionHistory(a,b){
  const byDate=new Map();
  [...storedCompletionHistory(a),...storedCompletionHistory(b)].forEach(entry=>{
    const previous=byDate.get(entry.date)||{};
    byDate.set(entry.date,{...previous,...Object.fromEntries(Object.entries(entry).filter(([,value])=>value!=null))});
  });
  return [...byDate.values()].sort((x,y)=>x.date.localeCompare(y.date));
}
(function migrateLegacyUniverseStore(){
  const migrationKey='lk_unified_store_v3';
  if(storage.getItem(migrationKey))return;
  try{
    const primary=readStoredArray(DATA_KEY);
    const legacy=readStoredArray(LEGACY_SAO_DATA_KEY);
    if(storageBlocked)return;
    if(!legacy.length){storage.setItem(migrationKey,'1');return;}

    const mergedHabits=[];
    [...primary.filter(i=>i&&i.name!=null),...legacy.filter(i=>i&&i.name!=null)].forEach(item=>{
      const key=String(item.name).trim().toLocaleLowerCase('fr-FR');
      const existing=mergedHabits.find(h=>String(h.name).trim().toLocaleLowerCase('fr-FR')===key);
      if(!existing){mergedHabits.push({...item});return;}
      const history=mergeCompletionHistory(existing,item);
      existing.completion_log=history;
      existing.completed_dates=history.map(entry=>entry.date).join(',');
      existing.completed_timestamps=history.map(entry=>entry.completed_at).filter(Boolean).join(',');
      existing.resistance_log=history.map(entry=>entry.resistance).filter(value=>value!=null).join(',');
      existing.rest_days=mergeCsvValues(existing.rest_days,item.rest_days);
    });

    const taskMap=new Map();
    [...primary.filter(i=>i&&i.text!=null),...legacy.filter(i=>i&&i.text!=null)].forEach(item=>{
      const key=item.__id||`${item.text}|${item.created_at||''}`;
      const existing=taskMap.get(key);
      if(!existing){taskMap.set(key,{...item});return;}
      const history=mergeCompletionHistory(existing,item);
      existing.completion_log=history;
      existing.completed_dates=history.map(entry=>entry.date).join(',');
      existing.completed_timestamps=history.map(entry=>entry.completed_at).filter(Boolean).join(',');
    });

    const p1=primary.find(i=>i&&i.total_xp!=null)||null;
    const p2=legacy.find(i=>i&&i.total_xp!=null)||null;
    let mergedProgress=null;
    if(p1||p2){
      const preferred=(p2?.total_xp||0)>(p1?.total_xp||0)?p2:p1;
      const secondary=preferred===p1?p2:p1;
      mergedProgress={...(secondary||{}),...(preferred||{})};
      mergedProgress.total_xp=Math.max(p1?.total_xp||0,p2?.total_xp||0);
      if(!mergedProgress.__id)mergedProgress.__id=Date.now().toString(36)+Math.random().toString(36).slice(2);
    }

    const merged=[...mergedHabits,...taskMap.values()];
    if(mergedProgress)merged.push(mergedProgress);
    if(!storage.setItem(DATA_KEY,JSON.stringify(merged)))return;
    storage.setItem(migrationKey,'1');
  }catch(error){
    console.warn('Levelink: migration de sauvegarde ignorée',error);
  }
})();
const load=()=>{
  return readStoredArray(DKEY());
};

const loadS=()=>{
  try{
    const parsed=JSON.parse(storage.getItem(SKEY)||'{}');
    return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};
  }catch{
    return{};
  }
};
const saveS=s=>storage.setItem(SKEY,JSON.stringify(s));

let rawData=load();
let habits=rawData.filter(i=>i.name!=null);
for(const h of habits){
  if(typeof h.icon!=='string'||!h.icon||h.icon.length>32||/[<>"'&]/.test(h.icon))h.icon=ICONS[0];
  if(!/^#[a-f0-9]{6}$/i.test(h.color))h.color=COLORS[0];
  h.duration_minutes=Math.min(120,Math.max(1,parseInt(h.duration_minutes)||5));
  h.sets=Math.min(20,Math.max(1,parseInt(h.sets)||1));
  h.rest_minutes=Math.min(30,Math.max(1,parseInt(h.rest_minutes)||1));
}
let subtasks=rawData.filter(i=>i.text!=null);
let pdata=rawData.find(i=>i.total_xp!=null)||null;
let settings=loadS();

function localDateKey(date=new Date()){
  const y=date.getFullYear();
  const m=String(date.getMonth()+1).padStart(2,'0');
  const d=String(date.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}
function dateFromKey(key){
  const [y,m,d]=String(key).split('-').map(Number);
  return new Date(y,m-1,d,12);
}
function daysBetween(fromKey,toKey){
  return Math.round((dateFromKey(toKey)-dateFromKey(fromKey))/86400000);
}
function escapeHTML(value){
  return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

let TODAY=localDateKey();
let questFilter='all';
let curTab='habits',searchQ='',delTarget=null,editId=null;
let selIcon=ICONS[0],selColor=COLORS[0],selEI=ICONS[0],selEC=COLORS[0];
const activeTimers=new Set();
let lastConf='';

const BACKUP_KEY='lk_before_import_v1';
let savedData=storage.getItem(DATA_KEY);
function records(){
  ensurePData();
  return [...habits,...subtasks,pdata];
}
function syncAll(){
  const raw=JSON.stringify(records());
  if(storage.getItem(DATA_KEY)!==savedData){
    storageBlocked=true;
    warnStorage('Progression modifiée dans un autre onglet. Exporte tes changements avant de recharger.');
    return false;
  }
  const ok=storage.setItem(DATA_KEY,raw);
  savedData=raw;
  return ok;
}
function exportJourney(){
  const json=JSON.stringify({format:'levelink',version:1,exportedAt:new Date().toISOString(),
    world:getU(), name:settings.playerName||'Joueur',records:records()});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  link.download='Levelink-'+localDateKey()+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function allowImport(){
  if(activeTimers.size)throw Error('Arrête les chronos avant de restaurer une sauvegarde.');
  if(window.localStorage.getItem(DATA_KEY)!==savedData) throw Error('Les données ont changé. Exporte ta progression puis recharge la page.');
}
function importError(error){
  document.getElementById('vault-status').textContent=error instanceof SyntaxError||error instanceof TypeError ?
    'Fichier invalide. Choisis une sauvegarde JSON exportée par Levelink.' :
    error.name==='QuotaExceededError'?'Espace insuffisant pour conserver une copie de secours.':error.message;
}
function clearTimersCache(){try{sessionStorage.removeItem('lk_sessions_v1');}catch{}}
document.getElementById('import-file').addEventListener('change',async event=>{
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file)return;
  try{
    if(file.size>10*1024*1024)throw Error('Le fichier dépasse 10 Mo.');
    const data=Journey.parseBackup(await file.text());
    allowImport();
    const count=data.records.filter(h=>h.name).length;
    const xp=data.records.find(h=>h.total_xp!=null).total_xp;
    if(!confirm('Remplacer la progression par celle de '+data.name+' ('+count+' quête(s), '+xp+' XP) ? Une copie de secours de la progression actuelle remplacera la précédente.'))return;
    const db=window.localStorage;
    const previous=[DATA_KEY,SKEY,UK].map(key=>db.getItem(key));
    Journey.commit(db,[[BACKUP_KEY,JSON.stringify(previous)],[DATA_KEY,JSON.stringify(data.records)],
      [SKEY,JSON.stringify({...settings,playerName:data.name})],[UK,data.world],['lk_unified_store_v3','1']]);
    clearTimersCache();
    location.reload();
  }catch(error){importError(error);}
});
const rollback=document.getElementById('rollback');
rollback.hidden=!storage.getItem(BACKUP_KEY);
rollback.addEventListener('click',()=>{
  try{
    allowImport();
    const before=JSON.parse(window.localStorage.getItem(BACKUP_KEY));
    if(!Array.isArray(before)||before.length!==3||!confirm('Revenir à la sauvegarde précédant le dernier import ? Les changements effectués depuis seront perdus.'))return;
    Journey.commit(window.localStorage,[[DATA_KEY,before[0]],[SKEY,before[1]],[UK,before[2]],[BACKUP_KEY,null]]);
    clearTimersCache();
    location.reload();
  }catch(error){importError(error);}
});
window.doReset=()=>{
  if(activeTimers.size){toast('Arrête tes chronos avant de réinitialiser.','error');return;}
  if(!confirm('Supprimer définitivement les quêtes, tâches, XP, défis et copies de secours sur cet appareil ? Le profil et les préférences seront conservés.'))return;
  try{
    allowImport();
    Journey.commit(window.localStorage,[[DATA_KEY,null],[LEGACY_SAO_DATA_KEY,null],[BACKUP_KEY,null]]);
    clearTimersCache();
    location.reload();
  }catch(error){importError(error);}
};


function ensurePData(){
  if(!pdata)pdata={__id:genId(),total_xp:0,level:1};
  if(typeof pdata.floor!=='number'||pdata.floor<1)pdata.floor=1;
  if(typeof pdata.floor_title_idx!=='number'||pdata.floor_title_idx<0)pdata.floor_title_idx=0;
  if(!pdata.floor_title)pdata.floor_title=FLOOR_TITLES[Math.min(pdata.floor_title_idx,FLOOR_TITLES.length-1)];
  if(typeof pdata.next_urgent_xp!=='number'||pdata.next_urgent_xp<=0){
    pdata.next_urgent_xp=(Math.floor((pdata.total_xp||0)/500)+1)*500;
  }
  if(!Number.isSafeInteger(pdata.boss_queue)||pdata.boss_queue<0)pdata.boss_queue=0;
  if(!pdata.build_stats||typeof pdata.build_stats!=='object'){
    pdata.build_stats={str:1,int:1,wil:1,agi:1,shield_charges:0,last_shield_day:''};
  }
  ['str','int','wil','agi'].forEach(k=>{
    const v=parseInt(pdata.build_stats[k]);
    pdata.build_stats[k]=Number.isFinite(v)&&v>0?v:1;
  });
  if(typeof pdata.build_stats.shield_charges!=='number'||pdata.build_stats.shield_charges<0)pdata.build_stats.shield_charges=0;
  if(typeof pdata.build_stats.last_shield_day!=='string')pdata.build_stats.last_shield_day='';
  if(typeof pdata.build_stats.last_shield_refresh!=='string')pdata.build_stats.last_shield_refresh='';
}
function bossData(){ensurePData();return pdata.floor_boss&&pdata.floor_boss.active?pdata.floor_boss:null;}
function showUrgentAlert(){
  if(window.LKMotion)window.LKMotion.celebrate('QUÊTE URGENTE','BOSS DE PALIER','Un nouveau défi t’attend dans tes quêtes.','#ff7f91');
  else toast('Quête urgente : Boss de Palier');
}
function activateFloorBoss(triggerXp){
  ensurePData();
  if(pdata.floor_boss&&pdata.floor_boss.active){pdata.boss_queue=(pdata.boss_queue||0)+1;return;}
  pdata.floor_boss={id:genId(),active:true,reward_xp:250,trigger_xp:triggerXp,floor:pdata.floor||1};
  showUrgentAlert();
  toast('⚠️ Quête urgente déclenchée : Boss de Palier');
}
function handleUrgentThresholds(prevXp,newXp){
  ensurePData();
  if(newXp<pdata.next_urgent_xp)return;
  const count=1+Math.floor((newXp-pdata.next_urgent_xp)/500);
  activateFloorBoss(pdata.next_urgent_xp);
  pdata.boss_queue+=count-1;
  pdata.next_urgent_xp+=count*500;
}
function applyXpGain(amount){
  ensurePData();
  amount=Math.max(0,Math.round(Number(amount)||0));
  if(!amount)return;
  const prev=pdata.total_xp||0;
  const old=lvlInfo(prev).idx;
  pdata.total_xp=prev+amount;
  const ni=lvlInfo(pdata.total_xp);
  if(ni.idx>old){
    const xfill=document.getElementById('xp-fill');
    const version=++xpBarAnimationVersion;
    if(xfill&&window.LKMotion?.canAnimate()){
      xpBarLevelUpAnimating=true;
      xfill.style.transition='width .26s linear';
      xfill.style.width='100%';
      setTimeout(()=>{
        if(version!==xpBarAnimationVersion)return;
        xfill.style.transition='none';xfill.style.width='0%';
        const finish=()=>{
          if(version!==xpBarAnimationVersion)return;
          xfill.style.transition='width .85s cubic-bezier(.16,1,.3,1)';
          xfill.style.width=`${lvlInfo(pdata.total_xp||0).pct.toFixed(2)}%`;
          xpBarLevelUpAnimating=false;
        };
        if(document.hidden)finish();
        else requestAnimationFrame(()=>requestAnimationFrame(finish));
      },280);
    }else{
      xpBarLevelUpAnimating=false;
      if(xfill)xfill.style.width=`${ni.pct.toFixed(2)}%`;
    }
  }
  if(ni.idx>old)showLevelUp(ni.isSAO?'NIVEAU '+ni.level:ni.rank,ni.color);
  handleUrgentThresholds(prev,pdata.total_xp);
}
function revokeXp(amount){
  ensurePData();
  amount=Math.max(0,Math.round(Number(amount)||0));
  const previous=pdata.total_xp||0;
  pdata.total_xp=Math.max(0,previous-amount);
  xpBarAnimationVersion++;xpBarLevelUpAnimating=false;
  return previous-pdata.total_xp;
}
function advanceFloorTitle(){
  ensurePData();
  const nextIdx=Math.min(FLOOR_TITLES.length-1,(pdata.floor_title_idx||0)+1);
  pdata.floor_title_idx=nextIdx;
  pdata.floor_title=FLOOR_TITLES[nextIdx];
}
window.defeatFloorBoss=function(){
  const boss=bossData();if(!boss)return;
  applyXpGain(boss.reward_xp||250);
  pdata.floor=(pdata.floor||1)+1;
  advanceFloorTitle();
  pdata.floor_boss=null;
  if((pdata.boss_queue||0)>0){
    pdata.boss_queue-=1;
    activateFloorBoss(pdata.next_urgent_xp-500);
  }
  syncAll();
  showXP(250,'BOSS');
  toast('Boss vaincu ! +250 XP · Palier supérieur débloqué');
  renderAll();
};

// HELPERS
function dates(h){return(h.completed_dates||'').split(',').filter(Boolean)}
function appendCompletionRecord(item,{protectedDay=null,date=TODAY,completedAt=new Date().toISOString(),resistance=null,xp=0,source='manual'}={}){
  if(!Array.isArray(item.completion_log))item.completion_log=[];
  if(item.completion_log.some(entry=>entry&&entry.date===date))return false;
  item.completion_log.push({date,completed_at:completedAt,resistance,xp,source,...(protectedDay?{protected_day:protectedDay}:{})});
  const timestamps=(item.completed_timestamps||'').split(',').filter(Boolean);
  timestamps.push(completedAt);
  item.completed_timestamps=timestamps.join(',');
  if(resistance!=null){
    const resistanceLog=(item.resistance_log||'').split(',').filter(Boolean);
    resistanceLog.push(Number(resistance).toFixed(2));
    item.resistance_log=resistanceLog.join(',');
  }
  return true;
}
function removeCompletionRecord(item,date=TODAY){
  const completionDates=dates(item);
  const dateIndex=completionDates.indexOf(date);
  if(dateIndex>=0){
    completionDates.splice(dateIndex,1);
    item.completed_dates=completionDates.join(',');
    const timestamps=(item.completed_timestamps||'').split(',').filter(Boolean);
    if(dateIndex<timestamps.length){timestamps.splice(dateIndex,1);item.completed_timestamps=timestamps.join(',');}
    const resistanceLog=(item.resistance_log||'').split(',').filter(Boolean);
    if(dateIndex<resistanceLog.length){resistanceLog.splice(dateIndex,1);item.resistance_log=resistanceLog.join(',');}
  }
  if(!Array.isArray(item.completion_log))return null;
  const logIndex=item.completion_log.findIndex(entry=>entry&&entry.date===date);
  if(logIndex<0)return null;
  return item.completion_log.splice(logIndex,1)[0]||null;
}
function currentDuration(h){
  const base=Math.max(1,parseInt(h.duration_minutes)||5);
  if((h.light_day||'')!==TODAY)return base;
  const reduced=parseInt(h.light_duration_minutes);
  return Number.isFinite(reduced)&&reduced>0?reduced:base;
}
function streak(ds){
  const s=[...new Set(ds)].sort().reverse();let c=0;const now=dateFromKey(TODAY);
  if(!s.includes(TODAY))now.setDate(now.getDate()-1);
  for(let i=0;i<s.length;i++){const e=new Date(now);e.setDate(e.getDate()-i);if(s[i]===localDateKey(e))c++;else break;}
  return c;
}
function lvlFromPoints(points){
  const raw=Math.floor((points||0)/40)+1;
  const level=Math.max(1,Math.min(99,raw));
  const next=level*40;
  const pct=Math.max(0,Math.min(100,Math.round((((points||0)-((level-1)*40))/40)*100)));
  return {level,pct,next};
}
function buildStatsSnapshot(){
  const completedHabits=habits.reduce((acc,h)=>acc+dates(h).length,0);
  const completedTasks=subtasks.reduce((acc,t)=>acc+dates(t).length,0);
  const distinctHabitDays=new Set(habits.flatMap(h=>dates(h))).size;
  const distinctTaskDays=new Set(subtasks.flatMap(t=>dates(t))).size;
  const weekDone=habits.reduce((acc,h)=>acc+dates(h).filter(d=>{const diff=daysBetween(d,TODAY);return diff>=0&&diff<7;}).length,0);
  const bestStreak=habits.length?Math.max(0,...habits.map(h=>streak(chainDates(h)))):0;
  return {
    str:lvlFromPoints(completedHabits*12+Math.round((pdata?.total_xp||0)/16)),
    int:lvlFromPoints(completedTasks*14+distinctTaskDays*5),
    wil:lvlFromPoints(bestStreak*22+distinctHabitDays*4),
    agi:lvlFromPoints(weekDone*10+Math.min(120,distinctHabitDays*3))
  };
}
function refreshBuildStats(){
  ensurePData();
  const snap=buildStatsSnapshot();
  pdata.build_stats.str=snap.str.level;
  pdata.build_stats.int=snap.int.level;
  pdata.build_stats.wil=snap.wil.level;
  pdata.build_stats.agi=snap.agi.level;
  const maxCharges=snap.wil.level>=45?2:snap.wil.level>=25?1:0;
  if(pdata.build_stats.last_shield_refresh!==TODAY){
    pdata.build_stats.shield_charges=maxCharges;
    pdata.build_stats.last_shield_refresh=TODAY;
  }
  const curCharges=Number.isFinite(pdata.build_stats.shield_charges)?pdata.build_stats.shield_charges:maxCharges;
  pdata.build_stats.shield_charges=Math.min(maxCharges,Math.max(0,curCharges));
  if(!pdata.build_stats.last_shield_day)pdata.build_stats.last_shield_day='';
  return {...snap,maxCharges,charges:pdata.build_stats.shield_charges};
}
// A shield bridges a gap in a streak. It never credits a missed session
// in the calendar, the challenge or the daily XP total.
function chainDates(h){
  const saved=(h.completion_log||[]).filter(entry=>entry.protected_day).map(entry=>entry.protected_day);
  return dates(h).concat(saved);
}
function shieldFor(h){
  if(!(pdata?.build_stats?.shield_charges>0))return null;
  const previous=dayOffset(TODAY,-1);
  if(wasDone(h,previous)||!wasDone(h,dayOffset(TODAY,-2)))return null;
  return previous;
}
function xpOf(h){
  const baseDur=Math.max(1,parseInt(h.duration_minutes)||5);
  const effectiveDur=currentDuration(h)||0;
  const sets=h.sets||1,rest=h.rest_minutes||1;
  const fullT=baseDur*sets+rest*Math.max(0,sets-1);
  const fullXp=Math.max(3,Math.round(Math.sqrt(fullT)*1.5));
  // Quête allégée → XP réduit proportionnellement
  if((h.light_day||'')===TODAY&&effectiveDur<baseDur){
    const ratio=effectiveDur/baseDur;
    return Math.max(2,Math.round(fullXp*ratio));
  }
  return fullXp;
}
function xpFinal(h,str){
  return Math.round(xpOf(h)*(1+Math.min(.5,str*.05))*(getU()==='sao'?1.2:1));
}
function projectedXP(h){
  const chain=streak([...chainDates(h),shieldFor(h),TODAY].filter(Boolean));
  return Math.round(xpFinal(h,chain)*autoResistance());
}
function lvlInfo(xp){
  if(getU()==='sao')return saoInfo(xp);
  let i=0;for(let j=LEVELS.length-1;j>=0;j--){if(xp>=LEVELS[j].xp){i=j;break}}
  const cur=LEVELS[i],nxt=LEVELS[i+1];
  const pct=nxt?Math.max(0,Math.min(100,((xp-cur.xp)/(nxt.xp-cur.xp))*100)):100;
  return{isSAO:false,rank:cur.rank,color:cur.color,pct,xp,nextXp:nxt?.xp??cur.xp,nextRank:nxt?.rank??'MAX',idx:i};
}
function fmtTime(s){return`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`}
function renderIcons(root=document){
  const ns='http://www.w3.org/2000/svg';
  root.querySelectorAll('i[data-lucide]').forEach(placeholder=>{
    const svg=document.createElementNS(ns,'svg');
    for(const attr of placeholder.attributes)svg.setAttribute(attr.name,attr.value);
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('fill','none');
    svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-width','1.8');
    svg.setAttribute('stroke-linecap','round');
    svg.setAttribute('stroke-linejoin','round');
    const use=document.createElementNS(ns,'use');
    use.setAttribute('href','#lk-icon-'+placeholder.dataset.lucide);
    svg.append(use);placeholder.replaceWith(svg);
  });
}
// Animate number counting
function countAnim(el,to,suf='',dur=650){
  if(!el)return;
  cancelAnimationFrame(el._lkCountRaf||0);
  const from=parseInt(el.textContent)||0;
  if(from===to||window.LKMotion?.quality()==='off'||document.hidden){el.textContent=to+suf;return;}
  let start=null;
  function step(ts){
    if(!el.isConnected)return;
    if(start===null)start=ts;
    const p=Math.min(1,(ts-start)/dur);
    el.textContent=Math.round(from+(to-from)*(1-Math.pow(1-p,3)))+suf;
    if(p<1&&!document.hidden)el._lkCountRaf=requestAnimationFrame(step);
    else{el.textContent=to+suf;el._lkCountRaf=0;}
  }
  el._lkCountRaf=requestAnimationFrame(step);
}

// SETTINGS
function hasThemeColorEntitlement(){
  const entitlement=settings?.entitlements?.theme_colors;
  if(entitlement!==true)return false;
  const expiresAt=settings?.entitlements?.theme_colors_expires_at;
  if(!expiresAt)return true;
  const expiry=Date.parse(expiresAt);
  return Number.isFinite(expiry)&&expiry>Date.now();
}
function applySettings(){
  const themeLocked=!hasThemeColorEntitlement();
  const t=themeLocked||!['purple','red','green','orange'].includes(settings.theme)?'blue':settings.theme;
  document.documentElement.setAttribute('data-t',t==='blue'?'':t);
  const themeSetting=document.getElementById('theme-color-setting');
  themeSetting?.classList.toggle('premium-locked',themeLocked);
  document.querySelectorAll('[data-tbtn]').forEach(b=>{
    const on=b.dataset.tbtn===t;
    b.disabled=themeLocked;
    b.setAttribute('aria-disabled',String(themeLocked));
    b.setAttribute('aria-pressed',String(on));
    b.title=themeLocked?'Abonnement Premium requis':'';
    b.style.opacity=themeLocked?'.2':(on?'1':'.5');
    b.style.borderColor=themeLocked?'transparent':(on?'currentColor':'transparent');
    b.style.transform=themeLocked?'none':(on?'scale(1.03)':'scale(1)');
  });
  const snd=settings.sound!==false;
  document.querySelectorAll('[data-sbtn]').forEach(b=>{
    const on=(b.dataset.sbtn==='on')===snd;
    b.setAttribute('aria-pressed',String(on));
    b.style.opacity=on?'1':'.45';
    b.style.borderColor=on?'currentColor':'transparent';
  });
  const name=String(settings.playerName||'Joueur');
  const el=document.getElementById('hero-name');if(el)el.textContent=name;
  const inp=document.getElementById('pname-input');
  if(inp&&document.activeElement!==inp)inp.value=settings.playerName||'';
}
window.setTheme=t=>{
  if(!hasThemeColorEntitlement()){
    toast('Couleurs disponibles avec l’abonnement Premium');
    applySettings();
    return;
  }
  settings.theme=t;saveS(settings);applySettings();
};
window.setSound=v=>{settings.sound=v;saveS(settings);applySettings()};
window.updateName=v=>{settings.playerName=v||'Joueur';saveS(settings);const el=document.getElementById('hero-name');if(el)el.textContent=v||'Joueur'};
window.openSettings=()=>{
  const ov=document.getElementById('settings-ov');
  ov.returnFocus=document.activeElement;
  ov.style.display='flex';applySettings();
  ov.querySelector('.settings-close').focus({preventScroll:true});
};
window.closeSettings=()=>{
  const ov=document.getElementById('settings-ov');
  if(ov.style.display==='none')return;
  ov.style.display='none';ov.returnFocus?.focus({preventScroll:true});ov.returnFocus=null;
};
// NAVIGATION — transitions améliorées
const PAGE_MAP={habits:'p-habits',tasks:'p-tasks',stats:'p-stats',badges:'p-badges',analyse:'p-analyse'};
const BTN_MAP={habits:'tb-habits',tasks:'tb-tasks',stats:'tb-stats',badges:'tb-badges',analyse:'tb-analyse'};
const TAB_ORDER=['habits','tasks','stats','badges','analyse'];

window.goTab=function(tab){
  if(!PAGE_MAP[tab]||tab===curTab)return;
  const dir=TAB_ORDER.indexOf(tab)>TAB_ORDER.indexOf(curTab)?1:-1;
  const oldPage=document.getElementById(PAGE_MAP[curTab]);
  const oldButton=document.getElementById(BTN_MAP[curTab]);
  oldButton?.classList.remove('active');
  oldButton?.removeAttribute('aria-current');
  curTab=tab;
  if(tab==='stats')requestAnimationFrame(renderStats);
  if(tab==='badges')renderBadges();
  if(tab==='analyse')renderAnalyse();
  if(oldPage){oldPage.classList.remove('active');oldPage.style.animation='';}
  const np=document.getElementById(PAGE_MAP[tab]);
  if(np){
    np.classList.add('active');
    window.LKMotion?.reveal(np,dir);
  }
  const nextButton=document.getElementById(BTN_MAP[tab]);
  nextButton?.classList.add('active');
  nextButton?.setAttribute('aria-current','page');
  const pageTitle=document.getElementById('topbar-page-title');
  if(pageTitle)pageTitle.textContent=({habits:'Journal de quêtes',tasks:'Tâches',stats:'Statistiques',badges:'Palmarès',analyse:'Rapport de mission'})[tab]||'Levelink';
  document.getElementById('scroll-area').scrollTo({top:0,behavior:'auto'});
};

// SHEETS
function openSheet(type,id=null,starter=null){
  const ov=document.getElementById('overlay'),wrap=document.getElementById('sheet-wrap');
  if(ov.style.display==='none')ov.returnFocus=document.activeElement;
  editId=id;ov.style.display='block';
  ov.dataset.closing='0';
  document.getElementById('ov-bg').style.opacity='1';
  document.getElementById('ov-bg').style.animation='fadeIn .22s ease-out both';
  if(type==='habit'){
    const h=id?habits.find(x=>x.__id===id):null;
    if(h){selEI=h.icon||ICONS[0];selEC=h.color||COLORS[0];}
    else{selIcon=starter?.icon||ICONS[0];selColor=starter?.color||COLORS[0];}
    wrap.innerHTML=habitSheet(h);
    if(starter&&!h){
      document.getElementById('hname').value=starter.name;
      document.getElementById('hdur').value=starter.minutes;
    }
    renderPickers(h?'e':'');updatePreview(h?'e':'');
  }else if(type==='task'){wrap.innerHTML=taskSheet();}
  wrap.setAttribute('aria-label',wrap.querySelector('h2').textContent);
  renderIcons(wrap);
  const formField=wrap.querySelector('input,textarea');
  formField?.focus({preventScroll:true});
  document.body.style.overflow='hidden';
  if(type==='habit'&&!id){
    setTimeout(()=>window.tutorialSignal?.('sheet-opened'),40);
  }
}
window.closeSheet=function(){
  const ov=document.getElementById('overlay');
  if(ov.dataset)ov.dataset.closing='1';
  const sw=document.getElementById('sheet-wrap').firstElementChild;
  if(sw){
    sw.style.transition='transform .18s ease-out, opacity .16s ease-out';
    sw.style.transform='translateY(24px)';sw.style.opacity='0';
  }
  const ovbg=document.getElementById('ov-bg');
  if(ovbg){ovbg.style.transition='opacity .3s ease-out';ovbg.style.opacity='0';}
  let cleaned=false;
  const cleanup=()=>{
    if(cleaned||document.getElementById('sheet-wrap').firstElementChild!==sw)return;
    cleaned=true;
    ov.style.display='none';
    if(ov.dataset)ov.dataset.closing='0';
    if(ovbg)ovbg.style.cssText='position:absolute;inset:0;background:rgba(2,5,14,.88);backdrop-filter:blur(14px)';
    document.getElementById('sheet-wrap').innerHTML='';
    document.body.style.overflow='';
    if(ov.returnFocus?.isConnected && ov.returnFocus.getClientRects().length)ov.returnFocus.focus({preventScroll:true});
    else document.querySelector?.('.page.active .journal-primary')?.focus({preventScroll:true});
    ov.returnFocus=null;
  };
  if(sw)sw.addEventListener('transitionend',cleanup,{once:true});
  setTimeout(cleanup,window.LKMotion?.quality()==='off'?0:220);
};

function sheetTitle(label){
  return `<div class="form-header"><h2>${label}</h2><button type="button" class="btn-icon" onclick="closeSheet()" aria-label="Fermer"><i data-lucide="x"></i></button></div>`;
}
function habitSheet(h){
  const edit=!!h,pfx=edit?'e':'';
  const number=(field,label,value,max)=>`<label>${label}
    <input id="${pfx}${field}" type="number" inputmode="numeric" min="1" max="${max}" value="${value}" required oninput="updatePreview('${pfx}')"></label>`;
  return `<div class="sheet">
    ${sheetTitle(edit?'Modifier la quête':'Nouvelle quête')}
    <form onsubmit="saveHabit(event,'${pfx}')">
      <label class="lbl" for="${pfx}hname">Nom de la quête</label>
      <input id="${pfx}hname" type="text" required maxlength="50" placeholder="Ex. Réviser mon anglais" value="${escapeHTML(h?.name||'')}">
      ${edit?'':`<details class="quick-models"><summary>Utiliser un modèle</summary>
        <div>${Object.entries(questStarters).map(([k,t])=>`<button type="button" onclick="useModel('${k}')"><i data-lucide="${t.symbol}"></i>${t.name}</button>`).join('')}</div>
      </details>`}
      <details class="sheet-appearance"><summary>Symbole et couleur</summary>
        <span class="lbl">Symbole</span><div id="${pfx}icon-picker" class="picker"></div>
        <span class="lbl">Couleur</span><div id="${pfx}color-picker" class="picker"></div>
      </details>
      <span class="lbl">Durée par série</span>
      <div class="preset-times">${[5,10,15,25,45].map(n=>`<button type="button" data-min="${n}" onclick="setDuration('${pfx}',${n})">${n} min</button>`).join('')}</div>
      <div class="time-fields">
        ${number('hsets','Séries',h?.sets||1,20)}
        ${number('hdur','Minutes',h?.duration_minutes||5,120)}
        ${number('hrest','Repos (min)',h?.rest_minutes||1,30)}
      </div>
      <div id="${pfx}hprev" aria-live="polite"></div>
      <button type="submit" class="btn-prim">${edit?'Enregistrer':'Créer la quête'}</button>
    </form>
  </div>`;
}
function setDuration(p,minutes){
  document.getElementById(p+'hdur').value=minutes;
  updatePreview(p);
}
function useModel(key){
  const starter=questStarters[key];
  const field=document.getElementById('hname');
  field.value=starter.name;
  selColor=starter.color;selIcon=starter.icon;
  renderPickers('');setDuration('',starter.minutes);
  document.querySelector('.quick-models').open=false;
  field.focus();field.select();
}
function taskSheet(){
  const item=subtasks.find(t=>t.__id===editId);
  return `<div class="sheet">
    ${sheetTitle(item?'Modifier la tâche':'Nouvelle tâche')}
    <form onsubmit="saveTask(event)">
      <label class="lbl" for="task-text">Description</label>
      <textarea id="task-text" required maxlength="100" placeholder="Ex. Préparer mon sac" rows="3">${escapeHTML(item?.text||'')}</textarea>
      <p class="form-tip">La tâche revient chaque jour. Tu peux la modifier ou la supprimer à tout moment.</p>
      <button type="submit" class="btn-prim">${item?'Enregistrer':'Créer la tâche'}</button>
    </form>
  </div>`;
}

window.selectIcon=(ic,p)=>{if(p==='e')selEI=ic;else selIcon=ic;renderPickers(p)};
window.selectColor=(c,p)=>{if(p==='e')selEC=c;else selColor=c;renderPickers(p)};
function renderPickers(p){
  const si=p==='e'?selEI:selIcon,sc=p==='e'?selEC:selColor;
  const ip=document.getElementById(p+'icon-picker'),cp=document.getElementById(p+'color-picker');
  if(ip)ip.innerHTML=ICONS.map(ic=>`<button type="button" aria-label="Symbole ${ic}" aria-pressed="${ic===si}" onclick="selectIcon('${ic}','${p}')" style="width:40px;height:40px;border-radius:11px;font-size:18px;display:flex;align-items:center;justify-content:center;transition:all .2s var(--out-expo);background:${ic===si?'rgba(41,121,255,.15)':'rgba(255,255,255,.04)'};border:1px solid ${ic===si?'var(--A)':'rgba(255,255,255,.07)'};transform:${ic===si?'scale(1.12)':'scale(1)'}">${ic}</button>`).join('');
  if(cp)cp.innerHTML=COLORS.map((c,i)=>`<button type="button" aria-label="${COLOR_NAMES[i]}" aria-pressed="${c===sc}" onclick="selectColor('${c}','${p}')" style="width:28px;height:28px;border-radius:50%;background:${c};border:2.5px solid ${c===sc?'#fff':'transparent'};box-shadow:${c===sc?`0 0 0 1px ${c},0 0 14px ${c}70`:'none'};transition:all .2s var(--out-expo);transform:${c===sc?'scale(1.22)':'scale(1)'}"></button>`).join('');
}
function updatePreview(p){
  const sets=parseInt(document.getElementById(p+'hsets')?.value)||1;
  const dur=parseInt(document.getElementById(p+'hdur')?.value)||5;
  const rest=parseInt(document.getElementById(p+'hrest')?.value)||1;
  const el=document.getElementById(p+'hprev');
  if(!el)return;
  const old=editId?habits.find(item=>item.__id===editId):null;
  const xp=projectedXP({...old,light_day:dur===old?.duration_minutes?old.light_day:'',duration_minutes:dur,sets,rest_minutes:rest});
  const total=sets*dur+(sets-1)*rest;
  const restField=document.getElementById(p+'hrest');
  restField.disabled=sets===1;
  for(const button of document.querySelectorAll('.preset-times button')){
    button.setAttribute('aria-pressed',String(Number(button.dataset.min)===dur));
  }
  el.textContent=total+' min au total · '+(old&&dates(old).includes(TODAY)?'déjà validée':('≈ '+xp+' XP'));
}

// RENDER ALL
let _renderAllRaf=0,_renderAllPending=false;
function renderAll(){
  if(_renderAllPending)return;
  _renderAllPending=true;
  if(_renderAllRaf) cancelAnimationFrame(_renderAllRaf);
  _renderAllRaf=requestAnimationFrame(()=>{
    _renderAllPending=false;
    ensurePData();renderHabits();renderTasks();updateWeekDots();updateLevel();
    updateHeroSummary();renderMissionBoard();renderTaskBoard();
    updateBetUI();
    if(curTab==='stats')renderStats();
    if(curTab==='analyse')renderAnalyse();
    if(curTab==='badges')renderBadges();
    window.LKMotion?.decorateQuests();
  });
}

function updateHeroSummary(){
  const build=refreshBuildStats();
  const total=habits.length,doneToday=habits.filter(h=>dates(h).includes(TODAY)).length;
  const bestStreak=Math.max(0,...habits.map(h=>streak(chainDates(h))));
  const totalXp=(pdata&&pdata.total_xp)||0;
  const el=id=>document.getElementById(id);
  const doneEl=el('hero-done');if(doneEl)doneEl.textContent=doneToday+'/'+(total||0);
  const stEl=el('hero-streak');if(stEl)countAnim(stEl,bestStreak,' j',620);
  const xpEl=el('hero-xp');if(xpEl)countAnim(xpEl,totalXp,' XP',760);
  el('journal-list-title').textContent=total?'Mes quêtes':'Ta première quête';
  el('journal-list-count').textContent=total?doneToday+' sur '+total+' aujourd’hui':'';
  if(!total)renderStarters();
  const remaining=total-doneToday;
  el('journal-brief').textContent=!total?'Une habitude, une quête. Commence ton aventure.':
    !remaining?'Toutes tes quêtes du jour sont accomplies.':
    remaining===1?'Il te reste une quête à accomplir aujourd’hui.':`Il te reste ${remaining} quêtes à accomplir aujourd’hui.`;
  const setBuild=(k,v)=>{
    const t=el('b-'+k),f=el('b-'+k+'-fill');
    if(t)t.textContent='Niv. '+v.level;
    if(f)f.style.width=v.pct+'%';
  };
  setBuild('str',build.str);setBuild('int',build.int);setBuild('wil',build.wil);setBuild('agi',build.agi);
  const shieldEl=el('wil-shield');
  if(shieldEl){
    const n=pdata.build_stats.shield_charges||0;
    shieldEl.textContent=n+' charge'+(n>1?'s':'');
  }

  _updateNegotiationHint(total, doneToday);
}

function _updateNegotiationHint(total, doneToday){
  const hintEl=document.getElementById('nego-hint');if(!hintEl)return;
  const h=new Date().getHours();
  const remaining=total-doneToday;
  // Afficher le hint le soir (après 19h) s'il reste des quêtes non faites
  if(h>=19&&remaining>0&&total>0){
    hintEl.style.display='flex';
    const lbl=hintEl.querySelector('.nego-hint-lbl');
    if(lbl)lbl.textContent=remaining+' quête'+(remaining>1?'s':'')+' restante'+(remaining>1?'s':'')+' — journée difficile ?';
  } else {
    hintEl.style.display='none';
  }
}
// ── Adaptive Mission Director ──
function recentCompletionRate(habit,days=14){
  const completed=new Set(dates(habit));
  let hits=0;
  for(let i=1;i<=days;i++){
    const day=new Date();day.setDate(day.getDate()-i);
    if(completed.has(localDateKey(day)))hits++;
  }
  return hits/days;
}
function missionDirectorPick(){
  const hour=new Date().getHours();
  const pending=habits.filter(h=>!dates(h).includes(TODAY)&&!activeTimers.has(h.__id));
  if(!pending.length)return null;
  return pending.map(h=>{
    const chain=streak(chainDates(h));
    const duration=Math.max(0,currentDuration(h));
    const rate=recentCompletionRate(h);
    let score=chain*13+(1-rate)*28+Math.min(18,xpFinal(h,chain)/4);
    if(hour>=20)score+=Math.max(0,18-duration)*1.1;
    if(hour<12&&duration>=20)score+=8;
    if((h.light_day||'')===TODAY)score+=14;
    return{h,chain,duration,rate,score};
  }).sort((a,b)=>b.score-a.score)[0];
}

function renderMissionBoard(){
  const board=document.getElementById('mission-board');
  const boss=bossData();
  board.innerHTML=boss?`<div class="command-card">
    <h3>Boss du palier ${pdata.floor}</h3>
    <p class="command-copy">Défi débloqué à ${boss.trigger_xp} XP · Récompense de 250 XP</p>
    <button type="button" class="journal-link" onclick="defeatFloorBoss()"><i data-lucide="swords"></i>Affronter le boss</button>
  </div>`:'';
  renderIcons(board);
}
function renderTaskBoard(){
  const board=document.getElementById('task-board');if(!board)return;
  const completed=subtasks.filter(s=>dates(s).includes(TODAY)).length;
  const pending=Math.max(subtasks.length-completed,0);
  if(!subtasks.length){board.innerHTML='';return;}
  const ratio=Math.round(completed/subtasks.length*100);
  board.innerHTML=`
    <div class="command-card">
      <span class="command-title">Tâches terminées</span>
      <div class="command-metric">${completed}<span style="font-size:14px;color:var(--t2)">/${subtasks.length||0}</span></div>
      <p class="command-copy">${subtasks.length?`${ratio}% des tâches traitées.`:'Aucune tâche créée.'}</p>
    </div>
    <div class="command-card">
      <span class="command-title">Tâches à faire</span>
      <div class="command-metric">${pending}</div>
      <p class="command-copy">${pending?`${pending} tâche${pending>1?'s':''} restante${pending>1?'s':''}.`:'Tout est fait pour aujourd’hui.'}</p>
    </div>`;
}

function renderHabitSection(title,count,items,startIndex){
  if(!items.length)return'';
  return`<section class="habit-section">
    <div class="habit-section-head">
      <strong>${title}</strong>
      <span>${count}</span>
    </div>
    ${items.map((h,i)=>habitCard(h,startIndex+i)).join('')}
  </section>`;
}

let suggestedQuest=null;
function renderHabits(){
  const list=document.getElementById('habits-list');
  const emptyEl=document.getElementById('empty-habits');
  const searchEl=document.getElementById('search-empty');
  if(!list)return;
  document.getElementById('quest-tools').hidden=!habits.length;
  document.querySelectorAll('#quest-filters button').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.filter===questFilter));
  });
  emptyEl.style.display=habits.length?'none':'block';
  const filtered=filterJournalQuests(habits,searchQ,questFilter);
  searchEl.style.display=habits.length&&!filtered.length?'block':'none';
  if(!filtered.length){list.innerHTML='';return;}
  suggestedQuest=habits.length>1?missionDirectorPick()?.h.__id:null;
  const active=filtered.filter(h=>activeTimers.has(h.__id));
  const ready=filtered.filter(h=>!activeTimers.has(h.__id)&&!dates(h).includes(TODAY));
  const done=filtered.filter(h=>dates(h).includes(TODAY));
  let cursor=0;
  list.innerHTML=[
    renderHabitSection('En cours',`${active.length} en cours`,active,cursor),
    (cursor+=active.length,renderHabitSection('À faire',`${ready.length} mission${ready.length>1?'s':''}`,ready,cursor)),
    (cursor+=ready.length,renderHabitSection('Terminées',`${done.length} validée${done.length>1?'s':''}`,done,cursor))
  ].join('');
  requestAnimationFrame(()=>{
    renderIcons(list);initDrag();initSwipe();
    // Libérer will-change après les animations d'entrée
    setTimeout(()=>{
      document.querySelectorAll('.card-in').forEach(el=>{
        el.classList.remove('card-in');
        el.style.willChange='';
      });
    },600);
  });
}

function habitCard(h,i){
  const days=dates(h),done=days.includes(TODAY),series=streak(chainDates(h));
  const record=done?h.completion_log?.find(entry=>entry?.date===TODAY):null;
  const xp=done?record?.xp:projectedXP(h);
  const minutes=currentDuration(h),sets=h.sets||1;
  const active=activeTimers.has(h.__id),timed=minutes>0;
  const light=h.light_day===TODAY&&minutes<(parseInt(h.duration_minutes)||5);
  const color=/^#[0-9a-f]{6}$/i.test(h.color)?h.color:'#9876d4';
  const id=escapeHTML(h.__id),name=escapeHTML(h.name);
  const timeLabel=sets>1?`${sets} × ${minutes} min · repos ${h.rest_minutes||1} min`:`${minutes} min`;
  const detail=done?(record?.source==='rest'?'Jour de repos':'Accomplie'):active?'Chrono en cours':timed?timeLabel:'À valider';
  let control;
  if(done){
    control=`<button type="button" class="quest-control completed" data-quest-action="undo" aria-label="Annuler la validation de ${name}" title="Annuler la validation"><i data-lucide="check"></i></button>`;
  }else if(timed){
    control=`<button type="button" class="quest-control tmr-btn" data-hid="${id}" ${active?'data-running':''} aria-label="${active?'Ouvrir':'Lancer'} le chrono de ${name}"><i data-lucide="${active?'clock':'play'}"></i></button>`;
  }else{
    control=`<button type="button" class="quest-control tog-btn" data-hid="${id}" aria-label="Valider la quête ${name}">${h.icon?escapeHTML(h.icon):'<i data-lucide="check"></i>'}</button>`;
  }
  const tools=active?'':`<details class="quest-options" name="quest-options">
    <summary aria-label="Options de la quête ${name}" title="Options de la quête"><span class="options-dots" aria-hidden="true"></span></summary>
    <div class="quest-tools-row">
      <button type="button" data-quest-action="edit"><i data-lucide="pencil"></i>Modifier</button>
      ${done?'':'<button type="button" class="neg-btn" data-quest-action="adapt"><i data-lucide="clock"></i>Adapter</button>'}
      <button type="button" data-quest-action="delete"><i data-lucide="trash-2"></i>Supprimer</button>
    </div>
  </details>`;
  return `<div class="hcw card-in atlas-quest" data-id="${id}" data-timer-active="${active?'1':'0'}" style="--quest-color:${color};animation-delay:${Math.min(i*40,300)}ms">
    <div class="card hcard${done?' hcard-done':active?' hcard-active':''}">
      <span class="drag-handle" aria-hidden="true"><i data-lucide="grip-vertical"></i></span>
      <span class="quest-symbol" aria-hidden="true">${questSymbol(h)}</span>
      <div class="quest-copy">
        <p class="hcard-name">${name}</p>
        <div class="quest-meta">
          <span><i data-lucide="${done?'check':'clock'}"></i>${detail}</span>
          ${Number.isFinite(xp)?`<span class="quest-award">${light&&!done?`<s>+${projectedXP({...h,light_day:''})}</s> `:''}+${xp} XP</span>`:''}
          ${light&&!done?'<span>Allégée</span>':''}
          ${series>0?`<span><i data-lucide="flame"></i>${series} j</span>`:''}
          ${!done&&typeof suggestedQuest!=='undefined'&&h.__id===suggestedQuest?'<span class="suggestion">Suggérée</span>':''}
        </div>
      </div>
      ${!done&&!active&&timed?`<button type="button" data-quest-action="complete" class="quest-control manual" title="Déjà fait" aria-label="Valider ${name} sans chrono"><i data-lucide="check"></i></button>`:''}
      ${control}
    </div>
    ${tools}
  </div>`;
}

// TASKS
function questSymbol(h){
  const starter=Object.values(questStarters).find(item=>item.icon===h.icon);
  if(starter)return `<i data-lucide="${starter.symbol}"></i>`;
  if(!h.icon||h.icon==='⚔️')return '<i data-lucide="swords"></i>';
  return escapeHTML(h.icon);
}
function renderTaskSection(title,count,items,startIndex){
  if(!items.length)return'';
  return`<section class="habit-section">
    <div class="habit-section-head"><strong>${title}</strong><span>${count}</span></div>
    ${items.map(s=>{
      const done=dates(s).includes(TODAY);
      const text=escapeHTML(s.text),id=escapeHTML(s.__id);
      return `<div class="card task-row" data-tid="${id}">
        <button type="button" class="task-tog" aria-label="${text}" aria-pressed="${done}" data-tid="${id}"><i data-lucide="${done?'check':'square'}"></i></button>
        <div class="task-copy"><p>${text}</p></div>
        <button type="button" class="btn-icon" data-task="edit" aria-label="Modifier la tâche ${text}"><i data-lucide="pencil"></i></button>
        <button type="button" class="btn-icon danger" data-task="delete" aria-label="Supprimer la tâche ${text}"><i data-lucide="trash-2"></i></button>
      </div>`;
    }).join('')}
  </section>`;
}
function renderTasks(){
  const list=document.getElementById('tasks-list'),empty=document.getElementById('empty-tasks');
  if(!list)return;
  if(!subtasks.length){list.innerHTML='';empty.style.display='block';return}
  empty.style.display='none';
  const pending=subtasks.filter(s=>!dates(s).includes(TODAY));
  const completed=subtasks.filter(s=>dates(s).includes(TODAY));
  let c=0;
  list.innerHTML=[
    renderTaskSection('À traiter',`${pending.length} ouverte${pending.length>1?'s':''}`,pending,c),
    (c+=pending.length,renderTaskSection('Terminées',`${completed.length} faite${completed.length>1?'s':''}`,completed,c))
  ].join('');
  renderIcons(list);
}

// PROGRESS / WEEK / LEVEL
let xpBarLevelUpAnimating=false;
let xpBarAnimationVersion=0;
let selectedDay=TODAY;
// The calendar and the 90-day analysis reuse each quest's completion index.
const completionIndex=new WeakMap();
function wasDone(h,key){
  let entry=completionIndex.get(h);
  if(!entry||entry.raw!==h.completed_dates){
    entry={raw:h.completed_dates,days:new Set(dates(h))};
    completionIndex.set(h,entry);
  }
  return entry.days.has(key);
}
function availableOn(h,key){
  if(!h.created_at || wasDone(h,key))return true;
  return localDateKey(new Date(h.created_at))<=key;
}
function daySummary(key){
  const possible=habits.filter(h=>availableOn(h,key));
  const finished=possible.filter(h=>wasDone(h,key));
  const done=finished.length,total=possible.length;
  const xp=finished.reduce((sum,h)=>sum+(h.completion_log?.find(r=>r.date===key)?.xp||0),0);
  return {total,done,xp,pct:total?done/total:0};
}
function dayOffset(key,delta){
  const date=dateFromKey(key);
  date.setDate(date.getDate()+delta);
  return localDateKey(date);
}
function updateWeekDots(){
  const ct=document.getElementById('week-dots');
  const days=['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
  const dow=(dateFromKey(TODAY).getDay()+6)%7;
  let perfect=0;
  ct.innerHTML=days.map((label,i)=>{
    const key=dayOffset(TODAY,i-dow),d=dateFromKey(key);
    const {total,done}=daySummary(key);
    const full=key<=TODAY && total>0 && done===total;
    if(full)perfect++;
    const desc=d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
    return `<button type="button" data-day="${key}" aria-label="${desc}" aria-pressed="${selectedDay===key}" class="week-day${full?' complete':''}" ${key===TODAY?'aria-current="date"':''}>
      <span>${label}</span><b>${full?'✓':d.getDate()}</b></button>`;
  }).join('');
  document.getElementById('week-score').textContent=perfect+' jour'+(perfect>1?'s':'')+' parfait'+(perfect>1?'s':'');
  showDayDetail();
}
function showDayDetail(){
  const {done,total,xp}=daySummary(selectedDay);
  const label=selectedDay===TODAY?'Aujourd’hui':dateFromKey(selectedDay).toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short'});
  const detail=selectedDay>TODAY?'À venir':!total?'Aucune quête':done+' / '+total+' quête'+(total>1?'s':'')+' · '+xp+' XP';
  document.getElementById('week-detail').textContent=label+' · '+detail;
}
document.getElementById('week-dots').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-day]'); if(!btn)return;
  selectedDay=btn.dataset.day;
  for(const node of btn.parentElement.children)node.setAttribute('aria-pressed',String(node===btn));
  showDayDetail();
});

function updateLevel(){
  if(!pdata)return;
  const info=lvlInfo(pdata.total_xp||0);
  const isSAO=info.isSAO;

  const rank=isSAO?String(info.level):info.rank;
  const rankText=document.getElementById('rank-txt');
  rankText.textContent=rank;
  rankText.classList.toggle('long',rank.length>=3);
  document.getElementById('rank-title').textContent=(isSAO?'Niveau ':'Rang ')+rank;
  const xlab=document.getElementById('xp-label');
  if(xlab){
    if(info.nextRank==='MAX')xlab.textContent=info.xp+' XP';
    else if(isSAO){const b=(info.level-1)*25;xlab.textContent=((pdata.total_xp||0)-b)+' / 25 XP';}
    else{const b=LEVELS[info.idx]?.xp||0;xlab.textContent=(info.xp-b)+' / '+((info.nextXp||0)-b)+' XP';}
  }
  const xfill=document.getElementById('xp-fill');
  xfill?.parentElement?.setAttribute('aria-valuenow',String(Math.round(info.pct)));
  if(xfill&&!xpBarLevelUpAnimating){
    const target=`${info.pct.toFixed(2)}%`;
    if(xfill.style.width!==target)xfill.style.width=target;
  }
  applyRankEvolution(info.rank);
  const rnext=document.getElementById('rank-next');
  if(rnext){if(info.nextRank==='MAX')rnext.textContent=isSAO?'NIVEAU MAX !':'RANG MAX !';else rnext.textContent=isSAO?'Niveau '+(info.level+1):'Rang '+info.nextRank;}
}

// FORMS
window.saveHabit=function(e,pfx){
  e.preventDefault();
  const name=(document.getElementById(pfx+'hname')?.value||'').trim();
  const dur=parseInt(document.getElementById(pfx+'hdur')?.value)||5;
  const sets=Math.max(1,parseInt(document.getElementById(pfx+'hsets')?.value)||1);
  const rest=Math.max(1,parseInt(document.getElementById(pfx+'hrest')?.value)||1);
  if(document.getElementById('overlay').dataset.closing==='1')return;
  if(!name){toast('Entre un nom','error');return;}
  if(habits.some(h=>h.__id!==editId&&foldQuestText(h.name)===foldQuestText(name))){
    toast('Une quête porte déjà ce nom.','error');return;
  }
  if(editId){
    const h=habits.find(x=>x.__id===editId);
    if(h){if(dur!==h.duration_minutes){delete h.light_day;delete h.light_duration_minutes;}h.name=name;h.duration_minutes=dur;h.sets=sets;h.rest_minutes=rest;h.icon=selEI;h.color=selEC;h.base_xp=xpOf(h);}
    syncAll();closeSheet();toast('Quête modifiée');renderAll();
  }else{
    if(!pdata)pdata={__id:genId(),total_xp:0,level:1};
    const ic=pfx?selEI:selIcon,col=pfx?selEC:selColor;
    const created={__id:genId(),name,icon:ic,color:col,duration_minutes:dur,sets,rest_minutes:rest,completed_dates:'',created_at:new Date().toISOString(),base_xp:0};
    created.base_xp=xpOf(created);
    habits.push(created);
    syncAll();questFilter='all';searchQ='';const si=document.getElementById('search-input');if(si)si.value='';
    closeSheet();toast(`"${name}" créée`);renderAll();
    setTimeout(()=>window.tutorialSignal?.('habit-created',{id:created.__id}),100);
  }
};
window.saveTask=function(e){
  e.preventDefault();
  const text=(document.getElementById('task-text')?.value||'').trim();
  if(!text){toast('Entre une description.','error');return;}
  if(document.getElementById('overlay').dataset.closing==='1')return;
  const old=subtasks.find(t=>t.__id===editId);
  if(old)old.text=text;
  else subtasks.push({__id:genId(),text,completed_dates:'',created_at:new Date().toISOString()});
  syncAll();closeSheet();toast(old?'Tâche modifiée':'Tâche créée');renderAll();
};

// TOGGLE ACTIONS
function toggleHabit(id,source='manual'){
  if(activeTimers.has(id))return;
  const h=habits.find(x=>x.__id===id);if(!h)return;
  const ds=dates(h),idx=ds.indexOf(TODAY);
  if(idx<0){
    window.LKMotion?.markQuest(id);
    const resistMult=autoResistance();
    const nowISO=new Date().toISOString();
    refreshBuildStats();
    const protectedDay=shieldFor(h);
    if(protectedDay){
      pdata.build_stats.shield_charges--;
      pdata.build_stats.last_shield_day=TODAY;
    }
    ds.push(TODAY);
    const str=streak([...chainDates(h),protectedDay,TODAY].filter(Boolean));
    const baseXp=xpFinal(h,str);
    const xp=Math.round(baseXp*resistMult);
    applyXpGain(xp);
    triggerHit();
    appendCompletionRecord(h,{protectedDay,completedAt:nowISO,resistance:resistMult,xp,source:h.light_day===TODAY?(source==='timer'?'light-timer':'light'):source});
    showXP(xp,resistMult>=1.3?resistanceLabel(resistMult).label:null);
    if(protectedDay)toast('🛡️ Bouclier de Volonté activé : série protégée');
    h.completed_dates=ds.join(',');syncAll();
    renderAll();checkAllDay();
  }else{
    const record=removeCompletionRecord(h,TODAY);
    if(record?.source==='rest')h.rest_days=(h.rest_days||'').split(',').filter(day=>day!==TODAY).join(',');
    if(record?.protected_day)pdata.build_stats.shield_charges=Math.min(2,pdata.build_stats.shield_charges+1);
    const removedXp=revokeXp(record?.xp||0);
    syncAll();
    toast(removedXp?`Décochée · −${removedXp} XP`:'Décochée ↩');
    renderAll();
  }
}
function triggerHit(){
  if(window.LKMotion?.canAnimate()&&navigator.vibrate)navigator.vibrate(18);
}
window.uncomplete=id=>{
  const h=habits.find(item=>item.__id===id);
  if(h&&wasDone(h,TODAY))toggleHabit(id);
};
function toggleTask(id){
  const s=subtasks.find(x=>x.__id===id);if(!s)return;
  const ds=dates(s),idx=ds.indexOf(TODAY);
  if(idx>=0)removeCompletionRecord(s,TODAY);
  else{
    window.LKMotion?.task([...document.querySelectorAll('.task-tog')].find(button=>button.dataset.tid===id));
    ds.push(TODAY);s.completed_dates=ds.join(',');
    appendCompletionRecord(s,{xp:0,source:'task'});
  }
  syncAll();
  requestAnimationFrame(()=>{renderTasks();renderTaskBoard();updateHeroSummary();});
}
function showJournalQuest(id){
  const rowSelector='.hcw[data-id="'+CSS.escape(id)+'"]';
  if(!document.querySelector(rowSelector)){
    questFilter='all';document.getElementById('search-input').value='';filterHabits('');
  }
  const row=document.querySelector(rowSelector);
  row?.scrollIntoView({behavior:window.LKMotion?.canAnimate()?'smooth':'auto',block:'center'});
  row?.querySelector('.tmr-btn,.tog-btn')?.focus({preventScroll:true});
}
function foldQuestText(value){
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr').trim();
}
function filterJournalQuests(items,query,filter){
  const term=foldQuestText(query);
  return items.filter(h=>{
    const done=dates(h).includes(TODAY);
    return (filter==='all'||(filter==='done')===done)&&foldQuestText(h.name).includes(term);
  });
}
window.filterHabits=q=>{searchQ=q;renderHabits();};
document.getElementById('quest-filters').addEventListener('click',event=>{
  const button=event.target.closest('button[data-filter]');
  if(button){questFilter=button.dataset.filter;renderHabits();}
});
document.getElementById('reset-quest-search').addEventListener('click',()=>{
  questFilter='all';
  const input=document.getElementById('search-input');input.value='';filterHabits('');input.focus();
});
const questStarters={
  read:{name:'Lire',minutes:15,icon:'📚',symbol:'book-open',color:'#9f78ff',tint:'#ba98ff'},
  train:{name:'S’entraîner',minutes:20,icon:'💪',symbol:'dumbbell',color:'#ff824b',tint:'#ffac7e'},
  focus:{name:'Se concentrer',minutes:25,icon:'🎯',symbol:'focus',color:'#439bff',tint:'#7dbbff'},
  breathe:{name:'Méditer',minutes:5,icon:'🧘',symbol:'leaf',color:'#28c697',tint:'#68dfbb'},
  write:{name:'Écrire',minutes:10,icon:'✍️',symbol:'pen',color:'#ed77ab',tint:'#ff98c6'},
  walk:{name:'Marcher',minutes:30,icon:'☀️',symbol:'sunrise',color:'#ffb13f',tint:'#ffd47e'}
};
function renderStarters(){
  const list=document.querySelector('.starter-list');
  list.innerHTML=Object.entries(questStarters).map(([key,q])=>{
    const xp=projectedXP({...q,duration_minutes:q.minutes,sets:1,completed_dates:''});
    return `<button type="button" data-starter="${key}" style="--sigil:${q.tint}">
      <span class="template-symbol"><i data-lucide="${q.symbol}"></i></span>
      <span><strong>${q.name}</strong><span class="template-info">${q.minutes} min <b>·</b> +${xp} XP</span></span>
      <i data-lucide="plus"></i></button>`;
  }).join('');
  renderIcons(list);
}
function refreshJournalDate(){
  const journalDate=document.getElementById('journal-date');
  journalDate.dateTime=TODAY;
  journalDate.textContent=dateFromKey(TODAY).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
}
function refreshDay(){
  const day=localDateKey();
  if(day===TODAY)return;
  TODAY=day; lastConf='';selectedDay=TODAY;
  refreshJournalDate();
  renderAll();
}
refreshJournalDate();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDay();});
window.addEventListener('pageshow',refreshDay);
window.addEventListener('focus',refreshDay);
document.addEventListener('click',refreshDay,true);
setInterval(()=>{if(!document.hidden)refreshDay();},15000);

document.querySelector('.starter-list').addEventListener('click',event=>{
  const starter=questStarters[event.target.closest('[data-starter]')?.dataset.starter];
  if(starter)openSheet('habit',null,starter);
});
document.getElementById('adapt-quest').addEventListener('click',()=>{
  const pick=missionDirectorPick();
  if(pick)openNegotiation(pick.h.__id);else toast('Tes chronos sont déjà lancés.');
});
// DELETE
window.askDel=(type,id)=>{
  const item=type==='habit'?habits.find(h=>h.__id===id):subtasks.find(task=>task.__id===id);
  const label=item?(type==='habit'?item.name:item.text):'Cet élément';
  delTarget={type,id,origin:document.activeElement};
  document.getElementById('del-label').textContent=`"${label}" sera supprimée définitivement.`;
  const m=document.getElementById('del-modal');m.style.display='flex';
  m.querySelector('.btn-ghost').focus();
  renderIcons();
};
window.cancelDel=()=>{document.getElementById('del-modal').style.display='none';delTarget?.origin?.focus();delTarget=null;};
window.confirmDel=()=>{
  if(!delTarget)return;
  if(delTarget.type==='habit')habits=habits.filter(h=>h.__id!==delTarget.id);
  else subtasks=subtasks.filter(s=>s.__id!==delTarget.id);
  syncAll();cancelDel();toast('Supprimée');renderAll();
};

/* Timers have one state and one scheduler. Only the view changes on minimise. */
const sessions=new Map();
let timerLoop=0;
function saveSessions(){
  try{
    if(!sessions.size)clearTimersCache();
    else sessionStorage.setItem('lk_sessions_v1',JSON.stringify([...sessions.values()]));
  }catch{toast('Les chronos ne pourront pas reprendre après rechargement.','error');}
}
function startTimer(id){
  refreshDay();
  const h=habits.find(item=>item.__id===id);
  if(!h||dates(h).includes(TODAY)||activeTimers.has(id)||document.getElementById('tm-card'))return;
  const seconds=currentDuration(h)*60;
  const state={id,tLeft:seconds,isRest:false,paused:false,cur:1,totalSets:h.sets||1,setS:seconds,
    restS:(h.rest_minutes||1)*60,end:Date.now()+seconds*1000};
  sessions.set(id,state);
  activeTimers.add(id);
  buildTimerModal(h,id,state);
  saveSessions();
  scheduleTimers();
  renderAll();
  setTimeout(()=>window.tutorialSignal?.('timer-opened',{id}),40);
}
function resumeSessions(){
  let stored;
  try{stored=JSON.parse(sessionStorage.getItem('lk_sessions_v1')||'[]');}catch{return;}
  if(!Array.isArray(stored))return;
  for(const s of stored){
    const h=habits.find(item=>item.__id===s?.id);
    if(!h||dates(h).includes(TODAY)||sessions.has(s.id))continue;
    if(![s.end,s.cur,s.totalSets,s.setS,s.restS,s.tLeft].every(Number.isFinite)||
       (s.paused&&(!Number.isFinite(s.remaining)||s.remaining<=0))||s.totalSets<1||s.totalSets>20||s.cur<1||s.cur>s.totalSets||s.setS<=0||s.restS<=0)continue;
    sessions.set(s.id,s);
    activeTimers.add(s.id);
    showPill(h,s);
  }
  tickTimers();saveSessions();
}
function scheduleTimers(){
  clearTimeout(timerLoop);
  if([...sessions.values()].some(s=>!s.paused))timerLoop=setTimeout(tickTimers,document.hidden?1000:250);
}
function tickTimers(){
  const now=Date.now();
  for(const s of sessions.values()){
    const prev=s.tLeft,phase=s.cur*2+Number(s.isRest);
    const finished=Journey.advance(s,now);
    if(finished||phase!==s.cur*2+Number(s.isRest)){
      playSound();if(navigator.vibrate)navigator.vibrate([40,60,40]);
    }
    if(finished){
      const habit=habits.find(h=>h.__id===s.id);
      endSession(s);
      if(habit)completedTimer(habit);
    }else if(prev!==s.tLeft||phase!==s.cur*2+Number(s.isRest)){
      drawSession(s);
    }
  }
  scheduleTimers();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tickTimers();});
function pauseSession(s){
  if(!sessions.has(s.id))return;
  if(s.paused){
    s.end=Date.now()+s.remaining;
    s.paused=false;
  }else{
    tickTimers();
    if(!sessions.has(s.id))return;
    s.remaining=Math.max(1,s.end-Date.now());
    s.paused=true;
  }
  saveSessions();drawSession(s);scheduleTimers();
}
function endSession(s){
  if(!sessions.delete(s.id))return;
  activeTimers.delete(s.id);
  document.getElementById('pill-'+s.id)?.remove();
  const modal=document.querySelector('.quest-timer-overlay');
  if(modal?.dataset.hid===s.id)modal.remove();
  saveSessions();scheduleTimers();renderAll();
}
function showPill(h,s){
  const pill=document.createElement('div');
  pill.id='pill-'+s.id;
  pill.className='timer-pill';
  pill.innerHTML=`<div><strong>${escapeHTML(h.name)}</strong><small></small></div><time></time>
    <button class="btn-icon pause" type="button"></button>
    <button class="btn-icon" type="button" aria-label="Agrandir le chrono"><i data-lucide="maximize-2"></i></button>
    <button class="btn-icon danger" type="button" aria-label="Arrêter le chrono"><i data-lucide="square"></i></button>`;
  const [pause,open,stop]=pill.querySelectorAll('button');
  pause.onclick=()=>pauseSession(s);
  open.onclick=()=>restoreTimer(s.id);
  stop.onclick=()=>endSession(s);
  pill.detachTimer=()=>{pill.remove();return s;};
  document.getElementById('tstack').appendChild(pill);
  renderIcons(pill);
  drawSession(s);
  return open;
}
function drawSession(s){
  const text=fmtTime(s.tLeft);
  const phase=s.isRest?'Repos':'Série';
  const label=phase+' '+s.cur+' / '+s.totalSets;
  const action=s.paused?'Reprendre':'Mettre en pause';
  const glyph=s.paused?'play':'pause';
  const pill=document.getElementById('pill-'+s.id);
  if(pill){
    pill.querySelector('small').textContent=s.paused?'En pause':label;
    pill.querySelector('time').textContent=text;
    const button=pill.querySelector('.pause');
    if(button.getAttribute('aria-label')!==action){
      button.setAttribute('aria-label',action);
      button.innerHTML='<i data-lucide="'+glyph+'"></i>';renderIcons(button);
    }
    return;
  }
  const modal=document.querySelector('.quest-timer-overlay');
  if(modal?.dataset.hid!==s.id)return;
  modal.querySelector('#tm-disp').textContent=text;
  modal.querySelector('#tm-unit').textContent=s.paused?'En pause':s.isRest?'Temps de repos':'Temps restant';
  modal.querySelector('#tm-lbl').textContent=label;
  modal.querySelector('#tm-pl').textContent=action;
  const icon=modal.querySelector('#tm-pi');
  if(icon.dataset.icon!==glyph){
    icon.dataset.icon=glyph;
    icon.innerHTML='<i data-lucide="'+glyph+'"></i>';renderIcons(icon);
  }
  const arc=modal.querySelector('#tm-arc');
  arc.style.strokeDashoffset=Number(arc.getAttribute('stroke-dasharray'))*(1-s.tLeft/(s.isRest?s.restS:s.setS));
  arc.style.setProperty('--timer-phase',s.isRest?'#50d5b6':'var(--accent)');
  modal.querySelectorAll('.timer-sets span').forEach((el,i)=>{
    el.style.background=i<s.cur?'var(--accent)':'var(--line)';
  });
}
function buildTimerModal(h,habitId,initState){
  const {tLeft,totalSets}=initState;
  const R=102,SW=10,VB=224,CC=112,CIRC=2*Math.PI*R,bw=410;
  const modal=document.createElement('div');
  modal.dataset.hid=habitId;
  modal.className='quest-timer-overlay';
  modal.innerHTML=`
    <div id="tm-card" role="dialog" aria-modal="true" aria-label="Chrono de quête" style="--timer-width:${bw}px;--dial-size:${VB}px">
      <div class="timer-heading">
        <div class="timer-heading-copy"><span id="tm-lbl"></span><strong>${escapeHTML(h.name)}</strong></div>
        <button type="button" id="tm-min" aria-label="Réduire le chrono" title="Réduire le chrono"><i data-lucide="minus"></i></button>
      </div>
      <div class="timer-sets" aria-hidden="true">${Array.from({length:totalSets},(_,i)=>`<span id="tb${i}"></span>`).join('')}</div>
      <div class="timer-dial">
        <svg viewBox="0 0 ${VB} ${VB}" aria-hidden="true">
          <circle cx="${CC}" cy="${CC}" r="${R}" stroke="var(--line)" stroke-width="${SW}"/>
          <circle id="tm-arc" cx="${CC}" cy="${CC}" r="${R}" stroke-width="${SW}" stroke-linecap="round" stroke-dasharray="${CIRC}"/>
        </svg>
        <div class="timer-reading"><div id="tm-disp">${fmtTime(tLeft)}</div><div id="tm-unit"></div></div>
      </div>
      <div class="timer-buttons">
        <button type="button" id="tm-pause"><span aria-hidden="true" id="tm-pi"></span><span id="tm-pl">Mettre en pause</span></button>
        <button type="button" id="tm-stop" aria-label="Arrêter le chrono" title="Arrêter le chrono"><i data-lucide="square"></i></button>
      </div>
    </div>`;

  document.body.appendChild(modal);
  requestAnimationFrame(()=>renderIcons());
  renderIcons(modal);
  const minimize=modal.querySelector('#tm-min'), pause=modal.querySelector('#tm-pause'), stop=modal.querySelector('#tm-stop');
  pause.onclick=()=>pauseSession(initState);
  stop.onclick=()=>endSession(initState);
  minimize.onclick=()=>{
    modal.remove();
    showPill(h,initState).focus({preventScroll:true});
    setTimeout(()=>window.tutorialSignal?.('timer-minimized',{id:habitId}),40);
  };
  modal.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();minimize.click();}
    if(event.key!=='Tab')return;
    if(event.shiftKey&&document.activeElement===minimize){event.preventDefault();stop.focus();}
    else if(!event.shiftKey&&document.activeElement===stop){event.preventDefault();minimize.focus();}
  });
  pause.focus({preventScroll:true});
  drawSession(initState);
}
window.restoreTimer=function(habitId){
  const pill=document.getElementById('pill-'+habitId);
  const habit=habits.find(item=>item.__id===habitId);
  if(!pill||!habit||document.getElementById('tm-card'))return;
  buildTimerModal(habit,habitId,pill.detachTimer());
};
function completedTimer(h){
  refreshDay();
  if(!dates(h).includes(TODAY))toggleHabit(h.__id,'timer');
}

// DRAG & DROP
let _dragSrc=null;
function initDrag(){
  const list=document.getElementById('habits-list');if(!list)return;
  list.querySelectorAll('.hcw').forEach(card=>{
    card.draggable=true;
    card.addEventListener('dragstart',e=>{_dragSrc=card;card.classList.add('dragging');e.dataTransfer.effectAllowed='move';});
    card.addEventListener('dragend',()=>{card.classList.remove('dragging');list.querySelectorAll('.drag-over').forEach(c=>c.classList.remove('drag-over'));_dragSrc=null;});
    card.addEventListener('dragover',e=>{e.preventDefault();if(_dragSrc&&_dragSrc!==card){list.querySelectorAll('.drag-over').forEach(c=>c.classList.remove('drag-over'));card.classList.add('drag-over');}});
    card.addEventListener('drop',e=>{
      e.preventDefault();if(!_dragSrc||_dragSrc===card)return;
      const fi=habits.findIndex(h=>h.__id===_dragSrc.dataset.id);
      const ti=habits.findIndex(h=>h.__id===card.dataset.id);
      if(fi<0||ti<0)return;
      const[m]=habits.splice(fi,1);habits.splice(ti,0,m);syncAll();
      card.classList.remove('drag-over');renderHabits();
    });
  });
  list.querySelectorAll('.drag-handle').forEach(handle=>{
    let sy,srcWrap=null,ghost=null,lastOver=null,isDrag=false;
    let srcLeft=0;
    handle.addEventListener('pointerdown',e=>{srcWrap=handle.closest('.hcw');if(!srcWrap)return;sy=e.clientY;srcLeft=srcWrap.getBoundingClientRect().left;isDrag=false;handle.setPointerCapture(e.pointerId);});
    handle.addEventListener('pointermove',e=>{
      if(!srcWrap)return;
      if(!isDrag&&Math.abs(e.clientY-sy)>6){
        isDrag=true;ghost=srcWrap.cloneNode(true);
        ghost.style.cssText=`position:fixed;z-index:9999;width:${srcWrap.offsetWidth}px;opacity:.62;pointer-events:none;transform:scale(1.03) rotate(.4deg);will-change:top,left;`;
        document.body.appendChild(ghost);srcWrap.classList.add('dragging');
      }
      if(!isDrag||!ghost)return;
      e.preventDefault();
      ghost.style.top=(e.clientY-32)+'px';ghost.style.left=srcLeft+'px';
      const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('.hcw');
      if(lastOver&&lastOver!==srcWrap)lastOver.classList.remove('drag-over');
      if(el&&el!==srcWrap){el.classList.add('drag-over');lastOver=el;}
    });
    const cleanup=()=>{ghost?.remove();ghost=null;srcWrap?.classList.remove('dragging');lastOver?.classList.remove('drag-over');isDrag=false;srcWrap=null;lastOver=null;};
    handle.addEventListener('pointerup',e=>{
      if(isDrag&&lastOver&&lastOver!==srcWrap){
        const fi=habits.findIndex(h=>h.__id===srcWrap.dataset.id);
        const ti=habits.findIndex(h=>h.__id===lastOver.dataset.id);
        if(fi>=0&&ti>=0){const[m]=habits.splice(fi,1);habits.splice(ti,0,m);syncAll();}
      }
      cleanup();renderHabits();
    });
    handle.addEventListener('pointercancel',cleanup);
  });
}

// SWIPE
let _swipeController=null;
function initSwipe(){
  if(_swipeController)_swipeController.abort();
  _swipeController=new AbortController();
  const sig={signal:_swipeController.signal};
  const listEl=document.getElementById('habits-list');if(!listEl)return;
  let start=null;
  listEl.addEventListener('touchstart',event=>{
    const options=event.target.closest('.hcw')?.querySelector('.quest-options');
    const finger=event.touches[0];
    start=options?{options,x:finger.clientX,y:finger.clientY}:null;
  },{passive:true,...sig});
  listEl.addEventListener('touchend',event=>{
    if(!start)return;
    const finger=event.changedTouches[0];
    const dx=finger.clientX-start.x,dy=finger.clientY-start.y;
    if(Math.abs(dx)>52&&Math.abs(dx)>Math.abs(dy)*1.4)start.options.open=dx<0;
    start=null;
  },{passive:true,...sig});
  listEl.addEventListener('touchcancel',()=>{start=null;},{passive:true,...sig});
}

// STATS
function renderStatsHero(){
  const card=document.getElementById('stats-hero-card');
  if(!card)return;
  const xp=pdata?.total_xp||0,level=lvlInfo(xp);
  const rank=level.isSAO?'Niveau '+level.level:'Rang '+level.rank;
  const next=level.nextRank==='MAX'?'Palier maximum atteint.':
    (level.nextXp-xp)+' XP avant '+(level.isSAO?'le niveau '+(level.level+1):'le rang '+level.nextRank)+'.';
  card.innerHTML=`<div class="stats-progress-title"><h3>${rank}</h3><strong>${xp} XP</strong></div>
    <progress max="100" value="${level.pct}" aria-label="Progression de rang"></progress><p>${next}</p>`;
}

function renderStats(){
  renderStatsHero();
  const today=new Date(),yr=today.getFullYear(),mo=today.getMonth(),dmax=today.getDate();
  const ds=(y,m,d)=>`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  const isDone=wasDone;
  const total=habits.length;
  const todayDone=habits.filter(h=>isDone(h,TODAY)).length;
  const best=Math.max(0,...habits.map(h=>recordStreak(chainDates(h))));
  let mDone=0,mPos=0;
  for(let d=1;d<=dmax;d++){const s=ds(yr,mo,d);const day=daySummary(s);mPos+=day.total;mDone+=day.done;}
  const pct=mPos>0?Math.round(mDone/mPos*100):0;

  countAnim(document.getElementById('s-total'),total,'',550);
  countAnim(document.getElementById('s-today'),todayDone,'',550);
  countAnim(document.getElementById('s-streak'),best,'j',650);
  countAnim(document.getElementById('s-month'),pct,'%',700);

  const days14=Array.from({length:14},(_,i)=>{const d=new Date(today);d.setDate(d.getDate()-13+i);return d;});
  const bv=days14.map(d=>{const s=localDateKey(d);const {done:n,total,pct}=daySummary(s);return{s,n,total,pct,d};});
  const tracked=bv.filter(v=>v.total);
  const avg=tracked.length?Math.round(tracked.reduce((a,v)=>a+v.pct,0)/tracked.length*100):0;
  const ae=document.getElementById('s-avg');if(ae)ae.textContent=`moy. ${avg}%`;
  const bc=document.getElementById('bar-chart');
  const bl=document.getElementById('bar-labels');
  if(bc)bc.innerHTML=bv.map(v=>{
    const day=v.d.toLocaleDateString('fr-FR',{day:'numeric',month:'long'});
    const label=day+' · '+v.n+'/'+v.total+' quêtes';
    return `<div class="activity-day" title="${label}">
      <span class="visually-hidden">${label}</span>
      <i class="activity-bar" style="height:${Math.round(v.pct*100)}%" aria-hidden="true"></i>
    </div>`;
  }).join('');
  if(bl)bl.innerHTML=bv.map(v=>`<span aria-hidden="true">${v.d.getDate()}</span>`).join('');

  const mNames=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  const dim=new Date(yr,mo+1,0).getDate();
  const cl=document.getElementById('cal-label');if(cl)cl.textContent=`Calendrier · ${mNames[mo]} ${yr}`;
  const cp2=document.getElementById('cal-pct');if(cp2)cp2.textContent=pct+'%';
  const leg=document.getElementById('cal-legend');
  if(leg)leg.innerHTML=habits.slice(0,5).map(h=>`<div style="width:7px;height:7px;border-radius:2px;background:${h.color};box-shadow:0 0 4px ${h.color}66"></div>`).join('');
  const hwd=habits.filter(h=>Array.from({length:dim},(_,i)=>i+1).some(d=>isDone(h,ds(yr,mo,d))));
  const cg=document.getElementById('cal-grid');if(!cg)return;
  if(!hwd.length){cg.innerHTML=`<p style="text-align:center;padding:22px;font-size:11px;color:var(--t3)">${!habits.length?'Crée une quête pour commencer ton calendrier.':'Aucune quête complétée ce mois'}</p>`;return;}
  const heading=Array.from({length:dim},(_,i)=>`<th scope="col"${i+1===dmax?' aria-current="date"':''}>${i+1}</th>`).join('');
  const rows=hwd.map(h=>{
    const completed=new Set(dates(h));
    const cells=Array.from({length:dim},(_,i)=>{
      const d=i+1,done=completed.has(ds(yr,mo,d));
      const label=done?'Accomplie':d>dmax?'À venir':availableOn(h,ds(yr,mo,d))?'Non accomplie':'Avant la création';
      return `<td class="${done?'calendar-done':''}" title="${d} ${mNames[mo]} · ${label}"><span class="visually-hidden">${label}</span><span aria-hidden="true">${done?'✓':'·'}</span></td>`;
    }).join('');
    return `<tr><th scope="row">${escapeHTML(h.name)}</th>${cells}</tr>`;
  }).join('');
  cg.innerHTML=`<table class="quest-calendar" aria-label="Quêtes accomplies par jour"><thead><tr><th scope="col">Quête</th>${heading}</tr></thead><tbody>${rows}</tbody></table>`;
  const cw=document.getElementById('cal-wrap'),current=cg.querySelector('[aria-current="date"]');
  if(cw&&current&&cw.clientWidth)cw.scrollLeft=Math.max(0,current.offsetLeft-cw.clientWidth*.65);
}

// BADGES
function renderBadgesHero(){
  const card=document.getElementById('badges-hero-card');
  if(!card)return;
  const unlocked=BADGES.filter(badge=>badge.chk()).length,total=BADGES.length;
  card.innerHTML=`<div class="stats-progress-title"><h3>Distinctions obtenues</h3><strong>${unlocked} / ${total}</strong></div>
    <progress max="${total}" value="${unlocked}" aria-label="Distinctions obtenues"></progress>`;
}

function renderBadges(){
  renderBadgesHero();
  const grid=document.getElementById('badges-grid');if(!grid)return;
  const isSAO=getU()==='sao';
  const nmap={rankD:'Niveau 5',rankS:'Niveau 60',perfect:'All Clear',first:'Première mission'};
  const dmap={rankD:'Atteindre le niveau 5',rankS:'Atteindre le niveau 60',perfect:'Toutes les missions du jour'};
  const bN=b=>isSAO?(nmap[b.id]||b.name):b.name;
  const bD=b=>isSAO?(dmap[b.id]||b.desc):b.desc;
  const sorted=[...BADGES.filter(b=>b.chk()),...BADGES.filter(b=>!b.chk())];

  const icons={first:'swords',three:'dumbbell',five:'trophy',week:'flame',month:'calendar',rankD:'gem',rankS:'bolt',perfect:'sunrise'};
  grid.innerHTML=sorted.map(b=>{
    const won=b.chk();
    return `<div class="badge-card ${won?'earned':'locked'}">
      <div class="badge-icon-wrap"><i data-lucide="${icons[b.id]}"></i></div>
      <p class="badge-name">${bN(b)}</p><p class="badge-desc">${bD(b)}</p>
      <span class="badge-tag">${won?'Débloqué':'À débloquer'}</span>
    </div>`;
  }).join('');
  renderIcons(grid);
}
// FX
function playSound(){
  if(settings.sound===false)return;
  try{
    const ctx=new(window.AudioContext||window.webkitAudioContext)();
    setTimeout(()=>ctx.close(),1200);
    [[880,.28],[660,.18],[440,.1]].forEach(([freq,vol],i)=>{
      const osc=ctx.createOscillator(),g=ctx.createGain();
      osc.connect(g);g.connect(ctx.destination);
      osc.frequency.setValueAtTime(freq,ctx.currentTime+i*.12);
      osc.frequency.exponentialRampToValueAtTime(freq*.8,ctx.currentTime+i*.12+.3);
      g.gain.setValueAtTime(vol,ctx.currentTime+i*.12);
      g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+i*.12+.45);
      osc.start(ctx.currentTime+i*.12);
      osc.stop(ctx.currentTime+i*.12+.45);
    });
  }catch(e){}
}

function showXP(xp,resistLabel){
  if(window.LKMotion)window.LKMotion.reward(xp,resistLabel);
  else toast('+'+xp+' XP');
}
function showLevelUp(rank,color){
  if(window.LKMotion)window.LKMotion.celebrate('ASCENSION',rank,getU()==='sao'?'Nouveau niveau atteint. Continue ton ascension.':'Nouveau rang atteint. Tes efforts prennent forme.',color);
  else toast('Nouveau rang : '+rank);
}

function toast(msg,type='ok'){
  const ct=document.getElementById('toast-ct');
  const t=document.createElement('div');t.className='toast';
  t.style.cssText+=`background:rgba(4,9,24,.97);border:1px solid ${type==='error'?'rgba(229,57,53,.3)':'rgba(74,222,128,.18)'};color:${type==='error'?'#e57373':'#4ade80'};box-shadow:0 10px 28px rgba(0,0,0,.45),0 0 18px ${type==='error'?'rgba(229,57,53,.08)':'rgba(74,222,128,.06)'}`;
  t.textContent=msg;ct.appendChild(t);
  setTimeout(()=>{t.style.opacity='0';t.style.transform='translateY(8px) scale(.94)';setTimeout(()=>t.remove(),280);},2400);
}

// ALL DAY CONFETTI
function checkAllDay(){
  if(!habits.length||lastConf===TODAY)return;
  if(habits.every(h=>dates(h).includes(TODAY))){lastConf=TODAY;allDayConfetti();}
}
function allDayConfetti(){
  if(window.LKMotion)window.LKMotion.celebrate('JOURNÉE PARFAITE','TOUTES LES QUÊTES ACCOMPLIES','Tu as tenu tes engagements. Savoure cette victoire.','#efc783');
  else toast('Journée parfaite : toutes les quêtes accomplies !');
}

// EVENT DELEGATION
document.getElementById('habits-list').addEventListener('click',e=>{
  const tmr=e.target.closest('.tmr-btn');
  if(tmr){(activeTimers.has(tmr.dataset.hid)?restoreTimer:startTimer)(tmr.dataset.hid);return;}
  const tog=e.target.closest('.tog-btn');
  if(tog){toggleHabit(tog.dataset.hid);return;}
  const action=e.target.closest('[data-quest-action]');
  if(!action)return;
  const id=action.closest('.hcw').dataset.id;
  switch(action.dataset.questAction){
    case 'complete': if(!dates(habits.find(h=>h.__id===id)).includes(TODAY))toggleHabit(id); break;
    case 'edit': openSheet('habit',id); break;
    case 'adapt': openNegotiation(id); break;
    case 'delete': askDel('habit',id); break;
    case 'undo': uncomplete(id); break;
  }
});
document.getElementById('tasks-list').addEventListener('click',e=>{
  const tog=e.target.closest('.task-tog');
  if(tog){toggleTask(tog.dataset.tid);return;}
  const button=e.target.closest('[data-task]');
  if(!button)return;
  const id=button.closest('.task-row').dataset.tid;
  if(button.dataset.task==='edit')openSheet('task',id);
  else askDel('task',id);
});
document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||!['Tab','Escape'].includes(event.key))return;
  const panel=[document.getElementById('del-modal'),document.getElementById('settings-ov'),document.getElementById('overlay')]
    .find(node=>node.style.display!=='none');
  if(!panel)return;
  if(event.key==='Escape'){
    event.preventDefault();
    if(panel.id==='del-modal')cancelDel();
    else if(panel.id==='settings-ov')closeSettings();
    else closeSheet();
    return;
  }
  // The interactive guide has its own controls outside the form.
  if(document.body.classList.contains('tutorial-active'))return;
  const controls=[...panel.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea,select,summary')].filter(el=>el.getClientRects().length);
  const first=controls[0],last=controls.at(-1);
  if(!first)return;
  if(!panel.contains(document.activeElement)||(event.shiftKey?document.activeElement===first:document.activeElement===last)){
    event.preventDefault();(event.shiftKey?last:first).focus();
  }
});

// INTRO — cinematic entry, keyboard navigation and safe replay
(function(){
  const intro=document.getElementById('intro');
  const app=document.getElementById('app');
  if(!intro||!app)return;
  const stored=(store,key)=>{try{return store.getItem(key);}catch{return null;}};
  let hadUniverse=!!stored(storage,UK);
  let selectedU=getU()==='sao'?'sao':'sl';
  let finished=false,entering=false;
  window.chooseUniverse=launch;
  const timers=[];
  const worldButtons=[...intro.querySelectorAll('.intro-world-option')];
  const enterButton=document.getElementById('intro-enter');
  const enterLabel=enterButton.querySelector('span');
  const skipButton=document.getElementById('intro-skip');
  const status=document.getElementById('intro-world-status');
  const prologue=document.getElementById('prologue');
  const prologueSkip=document.getElementById('prologue-skip');
  const prologueKey='lk_atlas_prologue_v1';
  let afterPrologue=null,prologueTimer=0;
  const reduced=()=>window.LKMotion?.quality()==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches;
  function finishPrologue(){
    if(!afterPrologue)return;
    const next=afterPrologue;
    afterPrologue=null;
    clearTimeout(prologueTimer);
    prologue.hidden=true;
    next(true);
  }
  function playPrologue(next,replay=false){
    if(reduced()||(!replay&&stored(storage,prologueKey))){next();return;}
    afterPrologue=next;
    try{storage.setItem(prologueKey,'1');}catch{/* playback still works for this visit */}
    app.inert=true;
    intro.style.display='none';
    prologue.dataset.world=getU()==='sao'?'sao':'sl';
    prologue.hidden=false;
    prologueSkip.focus({preventScroll:true});
    prologueTimer=setTimeout(finishPrologue,window.LKMotion?.quality()==='lite'?650:1550);
  }
  prologueSkip.addEventListener('click',finishPrologue);
  prologue.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();finishPrologue();}
    if(event.key==='Tab'){event.preventDefault();prologueSkip.focus();}
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',event=>{
    if(event.matches)finishPrologue();
  });
  function worldName(u){return u==='sao'?'Sword Art Online':'Solo Levelink';}
  function selectWorld(u,focus=false){
    if(entering)return;
    selectedU=u==='sao'?'sao':'sl';
    intro.dataset.introU=selectedU;
    worldButtons.forEach(button=>{
      const active=button.dataset.world===selectedU;
      button.classList.toggle('is-selected',active);
      button.setAttribute('aria-checked',String(active));
      button.tabIndex=active?0:-1;
      if(active&&focus){button.focus({preventScroll:true});window.LKMotion?.selectWorld(button);}
    });
    enterLabel.textContent='Entrer dans '+worldName(selectedU);
    status.textContent=selectedU==='sao'?'Niveaux 1 → 100 · Sword Art Online':'Rangs E → SSS · Solo Levelink';
  }
  function revealApp(immediate=false){
    if(finished)return;
    finished=true;
    timers.forEach(clearTimeout);timers.length=0;
    app.inert=false;
    app.style.visibility='visible';app.style.opacity='1';
    intro.inert=true;
    intro.setAttribute('aria-hidden','true');
    const hide=()=>{intro.style.display='none';};
    if(immediate||reduced())hide();
    else{
      intro.classList.add('is-exiting');
      timers.push(setTimeout(hide,550));
      window.LKMotion?.reveal(document.querySelector('.page.active'));
    }
    if(!immediate)document.querySelector('.tab-btn.active')?.focus({preventScroll:true});
  }
  function enterWorld(){
    if(entering||finished)return;
    entering=true;enterButton.disabled=true;
    worldButtons.forEach(button=>button.disabled=true);
    skipButton.disabled=true;
    enterLabel.textContent='Ouverture…';
    setU(selectedU);applyUniverse(selectedU);
    intro.classList.add('is-ready');
    window.LKMotion?.introImpact();
    timers.push(setTimeout(()=>{
      revealApp(false);
    },reduced()?0:420));
  }
  function launch(){
    timers.forEach(clearTimeout);timers.length=0;
    finished=false;entering=false;
    hadUniverse=!!stored(storage,UK);
    selectedU=getU()==='sao'?'sao':'sl';
    enterButton.disabled=false;skipButton.disabled=false;
    worldButtons.forEach(button=>button.disabled=false);
    skipButton.hidden=!hadUniverse;
    app.inert=true;
    intro.inert=false;intro.scrollTop=0;
    intro.style.display='grid';intro.setAttribute('aria-hidden','false');
    intro.classList.remove('is-exiting','is-ready','is-live');
    selectWorld(selectedU);
    // The intro stays usable immediately; the choreography never gates a click.
    requestAnimationFrame(()=>{
      if(finished||entering)return;
      intro.classList.add('is-live');
      worldButtons.find(button=>button.dataset.world===selectedU)?.focus({preventScroll:true});
    });
  }
  intro.addEventListener('keydown',event=>{
    if(finished||entering)return;
    if(event.key==='Escape'&&hadUniverse){event.preventDefault();revealApp(false);return;}
    if(event.target.closest('[role="radiogroup"]')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)){
      event.preventDefault();
      selectWorld(event.key==='Home'?'sl':event.key==='End'?'sao':selectedU==='sl'?'sao':'sl',true);
    }
    if(event.key==='Tab'){
      const focusable=[...intro.querySelectorAll('button:not([disabled]):not([hidden])')].filter(button=>button.tabIndex>=0);
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    }
  });
  worldButtons.forEach(button=>button.addEventListener('click',()=>{selectWorld(button.dataset.world);window.LKMotion?.selectWorld(button);}));
  enterButton.addEventListener('click',enterWorld);
  skipButton.addEventListener('click',()=>{if(!entering)revealApp(false);});
  window.replayLevelinkIntro=()=>{
    if(activeTimers.size){toast('Termine ou arrête ton chrono avant de revoir l’intro.');return;}
    closeSettings();closeTutorial(false);
    playPrologue(launch,true);
  };
  playPrologue(watched=>{
    if(!hadUniverse){launch();return;}
    revealApp(true);
    if(watched)document.querySelector('.tab-btn.active')?.focus({preventScroll:true});
  });
})();

// INIT

// ══ SYSTÈME UNIVERS ══
function applyUniverse(u, skipRender){
  document.documentElement.setAttribute('data-u',u||'sl');
  applySettings();
  var scan=document.querySelector('.sao-scan-line');
  if(scan)scan.style.display=u==='sao'?'block':'none';
  var lbl=document.getElementById('cur-u-lbl');
  if(lbl)lbl.textContent=u==='sao'?'Sword Art Online':'Solo Levelink';
  var appUniverseLabel=document.getElementById('app-universe-label');
  if(appUniverseLabel)appUniverseLabel.textContent=u==='sao'?'Sword Art Online':'Solo Levelink';
  var brandMark=document.querySelector('.app-brand-mark');
  if(brandMark){
    brandMark.classList.remove('world-arrival');
    void brandMark.offsetWidth;
    brandMark.classList.add('world-arrival');
    clearTimeout(brandMark._worldArrivalTimer);
    brandMark._worldArrivalTimer=setTimeout(function(){brandMark.classList.remove('world-arrival');},620);
  }

  if(!skipRender)renderAll();
}
function tryShowU(){
  if(activeTimers.size){toast('Termine ou arrête ton chrono avant de changer d’univers.');return;}
  closeSettings();
  window.chooseUniverse();
}
// ── RÉSISTANCE AUTO-DÉTECTÉE ──────────────────
// Facteurs : heure, fréquence d'ouverture, jour de semaine
function autoResistance(){
  const now=new Date();
  const h=now.getHours();
  const dow=now.getDay(); // 0=dim,6=sam
  let score=1.0; // multiplicateur XP base
  // Heure pénible : très tôt (5-7h) ou très tard (22h+)
  if(h>=5&&h<=7)score+=0.5;
  else if(h>=22||h<=4)score+=0.45;
  else if(h>=12&&h<=14)score+=0.1;
  // Vendredi soir / samedi soir : résistance sociale haute
  if((dow===5||dow===6)&&h>=18)score+=0.3;
  // Lundi matin : résistance de démarrage
  if(dow===1&&h>=6&&h<=9)score+=0.25;
  // Dimanche soir : résistance "fin de semaine"
  if(dow===0&&h>=19)score+=0.35;
  // Clamp entre 1.0 et 2.5
  return Math.min(2.5,Math.max(1.0,score));
}

// Label narratif du multiplicateur
function resistanceLabel(mult){
  if(mult>=2.2)return{label:'HÉROÏQUE',color:'#ff6b35',desc:'Effort exceptionnel détecté'};
  if(mult>=1.7)return{label:'DIFFICILE',color:'#ffab40',desc:'Résistance élevée vaincue'};
  if(mult>=1.3)return{label:'MODÉRÉ',color:'#fbbf24',desc:'Effort notable'};
  return{label:'STANDARD',color:'#4ade80',desc:'Conditions nominales'};
}

/* A day only counts after the quest has been created. A current streak
   includes yesterday until the player has had all of today to continue it. */
function recordStreak(days){
  let longest=0,run=0,prev;
  for(const key of [...new Set(days)].sort()){
    run=prev&&daysBetween(prev,key)===1?run+1:1;
    prev=key;
    longest=Math.max(longest,run);
  }
  return longest;
}
function analysePatterns(){
  if(!habits.length)return null;
  const days=Array.from({length:90},(_,i)=>{
    const date=dayOffset(TODAY,i-89);
    return {date,...daySummary(date),dow:dateFromKey(date).getDay()};
  });
  const recent=days.slice(-30);
  const average=list=>{
    const tracked=list.filter(d=>d.total);
    return tracked.length?Math.round(tracked.reduce((sum,d)=>sum+d.pct,0)*100/tracked.length):null;
  };
  const names=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  const weekdays=names.map((label,i)=>{
    const group=days.filter(d=>d.dow===i&&d.total>0);
    return {label,count:group.length,rate:average(group)};
  }).filter(day=>day.count>=2).sort((a,b)=>b.rate-a.rate);
  const rows=habits.map(h=>{
    const done=new Set(dates(h));
    const eligible=recent.filter(d=>availableOn(h,d.date));
    const n=eligible.filter(d=>done.has(d.date)).length;
    return {h,n,total:eligible.length,rate:eligible.length?Math.round(n*100/eligible.length):0};
  }).sort((a,b)=>b.rate-a.rate);
  const all=habits.flatMap(chainDates);
  return {days,recent,rows,weekdays,active:streak(all),best:recordStreak(all),
    week:average(days.slice(-7)),last:average(days.slice(-14,-7)),rate:average(recent)};
}
function renderAnalyse(){
  const p=analysePatterns();
  const el=id=>document.getElementById('analyse-'+id);
  for(const key of ['kpis','days-card','habits-card','heatmap-card','resistance-card','projection-card'])el(key).hidden=!p;
  const hero=el('hero');
  if(!p){
    hero.innerHTML='<h2>Ton activité en détail</h2><p>Crée ta première quête pour suivre ta régularité.</p><button class="journal-link" onclick="goTab(\'habits\')">Accéder aux quêtes</button>';
    return;
  }
  const done=p.days.filter(day=>day.done).length;
  const complete=p.days.filter(day=>day.total&&day.pct===1).length;
  const change=p.week-p.last;
  const trend=p.last===null?'La comparaison sera disponible après une semaine.':change===0?'Ton taux est stable par rapport aux 7 jours précédents.':
    (change>0?'En hausse de ':'En baisse de ')+Math.abs(change)+' point'+(Math.abs(change)>1?'s':'')+' par rapport aux 7 jours précédents.';
  hero.innerHTML=`<h2>${done} jour${done>1?'s':''} d’activité sur 90</h2>
    <p>${complete} journée${complete>1?'s':''} parfaite${complete>1?'s':''}. Tu as réalisé en moyenne ${p.week??0} % de tes quêtes quotidiennes sur les 7 derniers jours. ${trend}</p>`;
  el('kpis').innerHTML=[[p.active+' j','Série active'],[p.best+' j','Record de jours actifs'],[(p.rate??0)+' %','Sur 30 jours'],[(pdata?.total_xp||0)+' XP','Expérience totale']].map(([value,label])=>
    `<div class="stat-card"><span class="lbl">${label}</span><p>${value}</p></div>`).join('');
  const best=p.weekdays[0],last=p.weekdays.at(-1);
  el('days-card').innerHTML='<h3>Rythme de la semaine</h3><p>'+
    (p.weekdays.length<2?'Il faut au moins deux semaines de suivi pour comparer tes jours de la semaine.':
    best.rate===last.rate?'Ton taux de réussite est identique sur les jours comparables.':
    `Tu es le plus régulier le ${best.label} (${best.rate} %). Le ${last.label} (${last.rate} %), essaie une séance plus courte.`)+'</p>';
  el('habits-card').innerHTML='<h3>Régularité par quête · 30 jours</h3>'+p.rows.map(({h,n,total,rate})=>
    `<div class="habit-rate"><span>${escapeHTML(h.name)}</span><strong>${n} / ${total} · ${rate} %</strong>
    <progress max="100" value="${rate}" aria-label="${escapeHTML(h.name)}"></progress></div>`).join('');
  el('heatmap-card').innerHTML='<h3>Activité sur 30 jours</h3><div class="heatmap">'+p.recent.map(d=>{
    const label=dateFromKey(d.date).toLocaleDateString('fr-FR',{day:'numeric',month:'long'})+' · '+(d.total?d.done+' / '+d.total+' · '+d.xp+' XP':'Aucune quête');
    return `<button type="button" aria-label="${label}" title="${label}" aria-pressed="${d.date===TODAY}" ${d.pct>=.55?'data-bright':''} style="--pct:${Math.round(d.pct*100)}%">${dateFromKey(d.date).getDate()}</button>`;
  }).join('')+'</div><p id="heat-detail" role="status"></p>';
  const grid=el('heatmap-card').querySelector('.heatmap');
  const select=btn=>{
    for(const node of grid.children)node.setAttribute('aria-pressed',String(node===btn));
    document.getElementById('heat-detail').textContent=btn.title;
  };
  grid.onclick=e=>{if(e.target.matches('button'))select(e.target);};
  select(grid.lastElementChild);
  el('resistance-card').innerHTML=`<h3>Bonus horaire actuel · ×${autoResistance().toLocaleString('fr-FR')}</h3>
    <p>Le bonus dépend du jour et de l’heure de validation. Les estimations d’XP du journal l’incluent déjà.</p>`;
  const current=pdata?.total_xp||0, info=lvlInfo(current);
  const days=p.days.slice(-14).filter(d=>d.total);
  const average=days.reduce((sum,d)=>sum+d.xp,0)/(days.length||1);
  const targets=info.isSAO?[...new Set([info.level+1,10,25,50,75,100])].filter(l=>l<=100).map(l=>({name:'Niveau '+l,xp:(l-1)*25})):
    LEVELS.map(l=>({name:'Rang '+l.rank,xp:l.xp}));
  el('projection-card').innerHTML='<h3>Prochains paliers</h3>'+(info.nextRank==='MAX'?'<p>Palier maximum atteint.</p>':
    targets.filter(l=>l.xp>current).slice(0,3).map(l=>`<p>${l.name} · ${l.xp-current} XP à gagner${average?' · environ '+Math.ceil((l.xp-current)/average)+' j':''}</p>`).join('')+
    '<p>Cette estimation utilise l’XP des quêtes enregistrées sur les 14 derniers jours de suivi.</p>');
}

function openNegotiation(habitId){
  const h=habits.find(q=>q.__id===habitId);
  if(!h||activeTimers.has(habitId)||dates(h).includes(TODAY))return;
  const reduced=Math.max(1,Math.round(h.duration_minutes*.3));
  const xp=projectedXP({...h,light_day:TODAY,light_duration_minutes:reduced});
  const monday=dayOffset(TODAY,-((dateFromKey(TODAY).getDay()+6)%7));
  const rested=(h.rest_days||'').split(',').some(key=>key>=monday&&key<=TODAY);
  const ov=document.getElementById('overlay'),wrap=document.getElementById('sheet-wrap');
  ov.dataset.closing='0';
  ov.returnFocus=document.activeElement;
  ov.style.display='block';
  document.getElementById('ov-bg').style.opacity='1';
  document.body.style.overflow='hidden';
  wrap.setAttribute('aria-label','Adapter la quête');
  const short=h.light_day===TODAY;
  wrap.innerHTML=`<div class="sheet">
    ${sheetTitle('Adapter ma journée')}
    <p class="adapt-name">${escapeHTML(h.name)}</p>
    <button class="adapt-choice" type="button" data-mode="${short?'normal':'light'}" ${h.duration_minutes===1?'disabled':''}>
      <i data-lucide="clock"></i>
      <span><strong>${short?'Revenir à la durée normale':'Alléger la séance'}</strong>
      <small>${short?h.duration_minutes+' min par série':h.duration_minutes===1?'Durée minimale atteinte':reduced+' min par série · environ '+xp+' XP'}</small></span>
    </button>
    <button class="adapt-choice" type="button" data-mode="rest" ${rested?'disabled':''}>
      <i data-lucide="moon"></i><span><strong>Jour de repos</strong>
      <small>${rested?'Déjà utilisé cette semaine':'Garde ta série sans gagner d’XP. Une fois par semaine.'}</small></span>
    </button>
    <p class="form-tip">Demain, ta quête retrouvera son rythme habituel.</p></div>`;
  renderIcons(wrap);
  wrap.querySelector('.btn-icon').focus();
  for(const btn of wrap.querySelectorAll('[data-mode]'))btn.onclick=()=>{
    if(ov.dataset.closing==='1')return;
    if(btn.dataset.mode==='rest'){
      h.rest_days=mergeCsvValues(h.rest_days,TODAY);
      h.completed_dates=mergeCsvValues(h.completed_dates,TODAY);
      appendCompletionRecord(h,{xp:0,source:'rest'});
      toast('Jour de repos enregistré');
    }else if(btn.dataset.mode==='normal'){
      delete h.light_day;delete h.light_duration_minutes;
      toast('Durée initiale rétablie');
    }else{
      h.light_day=TODAY;h.light_duration_minutes=reduced;h.light_source_duration=h.duration_minutes;
      toast('Séance allégée pour aujourd’hui');
    }
    syncAll();closeSheet();renderAll();
  };
}

const TUTORIAL_KEY='lk_tutorial_v3_done';
const CONTEXTUAL_TUTORIAL_STEPS=[
  {
    id:'create',
    title:'Crée ta première quête',
    copy:'Appuie sur Nouvelle quête pour choisir une habitude à réaliser chaque jour.',
    action:'OUVRE LE FORMULAIRE',
    placement:'right',
    target:()=>document.querySelector('.mission-create-button')
  },
  {
    id:'name',
    title:'Donne-lui un objectif clair',
    copy:'Écris une action simple et précise, par exemple « Lire 20 minutes ». Tu pourras modifier le reste ensuite.',
    action:'ÉCRIS TON OBJECTIF',
    placement:'above',
    target:()=>document.getElementById('hname')
  },
  {
    id:'save',
    title:'Enregistre la mission',
    copy:'Valide pour ajouter la quête à ton tableau. Toutes les informations restent modifiables.',
    action:'VALIDE LA QUÊTE',
    placement:'above',
    target:()=>document.querySelector('#sheet-wrap form button[type="submit"]')
  },
  {
    id:'play',
    title:'Passe à l’action',
    copy:'Lance le chrono de ta nouvelle quête. Levelink suivra ta session jusqu’à la fin.',
    action:'LANCE LE CHRONO',
    placement:'right',
    target:s=>{
      const card=s.createdId&&document.querySelector(`.hcw[data-id="${s.createdId}"]`);
      return card?.querySelector('.tmr-btn,.tog-btn')||null;
    }
  },
  {
    id:'minimize',
    title:'Garde le chrono actif',
    copy:'Réduis la fenêtre : le chrono continue et reste accessible pendant que tu navigues.',
    action:'RÉDUIS LE CHRONO',
    placement:'left',
    target:()=>document.getElementById('tm-min')
  },
  {
    id:'xp',
    title:'Ta progression commence ici',
    copy:'Chaque quête terminée ajoute de l’XP, renforce tes statistiques et rapproche ton prochain rang.',
    action:'SYSTÈME CONFIGURÉ',
    placement:'below',
    target:()=>document.querySelector('.xp-track'),
    finish:true
  }
];
const TUTORIAL_ICONS={
  create:'<svg viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  name:'<svg viewBox="0 0 24 24" fill="none"><path d="m4 20 4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  save:'<svg viewBox="0 0 24 24" fill="none"><path d="M5 4h12l2 2v14H5V4Zm3 0v6h8V4M8 20v-6h8v6" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  play:'<svg viewBox="0 0 24 24" fill="none"><path d="m9 7 8 5-8 5V7Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
  minimize:'<svg viewBox="0 0 24 24" fill="none"><path d="M5 12h14M8 16h8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  xp:'<svg viewBox="0 0 24 24" fill="none"><path d="m13 2-7 11h5l-1 9 8-12h-5V2Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
};
let contextualTutorialState=null;

function tutorialBubbleHTML(step,index,inputReady){
  const dots=CONTEXTUAL_TUTORIAL_STEPS.map((_,i)=>`<span class="tutorial-dot${i===index?' is-active':''}"></span>`).join('');
  const pct=Math.round(((index+1)/CONTEXTUAL_TUTORIAL_STEPS.length)*100);
  let action=`<span class="tutorial-action">${step.action}</span>`;
  if(step.id==='name'){
    action=`<button type="button" class="tutorial-finish tutorial-next" ${inputReady?'':'disabled'}>CONTINUER</button>`;
  }else if(step.finish){
    action='<button type="button" class="tutorial-finish tutorial-done">COMMENCER</button>';
  }
  return`<div class="tutorial-step-head">
      <span class="tutorial-step-icon" aria-hidden="true">${TUTORIAL_ICONS[step.id]||TUTORIAL_ICONS.create}</span>
      <div class="tutorial-topline">
        <span class="tutorial-kicker">GUIDE · ${index+1}/${CONTEXTUAL_TUTORIAL_STEPS.length}</span>
        <button type="button" class="tutorial-skip">PASSER</button>
      </div>
    </div>
    <h2 class="tutorial-title">${step.title}</h2>
    <p class="tutorial-copy">${step.copy}</p>
    <div class="tutorial-progress" aria-hidden="true"><span style="width:${pct}%"></span></div>
    <div class="tutorial-foot"><div class="tutorial-dots" aria-hidden="true">${dots}</div>${action}</div>`;
}

function tutorialTarget(){
  const s=contextualTutorialState;
  if(!s)return null;
  return CONTEXTUAL_TUTORIAL_STEPS[s.index]?.target(s)||null;
}

function tutorialViewport(){
  const viewport=window.visualViewport;
  const left=viewport?.offsetLeft||0;
  const top=viewport?.offsetTop||0;
  const width=viewport?.width||window.innerWidth;
  const height=viewport?.height||window.innerHeight;
  return{left,top,width,height,right:left+width,bottom:top+height};
}

function scheduleTutorialPosition(delay=0){
  const s=contextualTutorialState;
  if(!s)return;
  if(delay){
    clearTimeout(s.retry);
    s.retry=setTimeout(()=>scheduleTutorialPosition(),delay);
    return;
  }
  if(s.raf)return;
  s.raf=requestAnimationFrame(()=>{
    if(contextualTutorialState!==s)return;
    s.raf=0;
    positionTutorial();
  });
}

function setTutorialGeometryVisible(state,visible){
  state.shades.forEach(el=>{el.style.display=visible?'block':'none'});
  state.focus.style.display=visible?'block':'none';
  state.bubble.style.visibility=visible?'visible':'hidden';
  state.root.style.pointerEvents=visible?'':'none';
}

function observeTutorialTarget(state,target){
  if(state.observedTarget===target)return;
  state.targetObserver?.disconnect();
  state.observedTarget=target;
  if(target&&state.targetObserver)state.targetObserver.observe(target);
}

function ensureTutorialTargetVisible(state,target,rect,viewport){
  const margin=8;
  const visible=rect.width>0&&rect.height>0&&
    rect.left>=viewport.left+margin&&rect.right<=viewport.right-margin&&
    rect.top>=viewport.top+margin&&rect.bottom<=viewport.bottom-margin;
  if(visible)return true;
  const now=performance.now();
  if(!state.lastEnsureAt||now-state.lastEnsureAt>240){
    state.lastEnsureAt=now;
    target.scrollIntoView?.({
      behavior:'auto',
      block:CONTEXTUAL_TUTORIAL_STEPS[state.index]?.id==='name'?'center':'nearest',
      inline:'nearest'
    });
  }
  setTutorialGeometryVisible(state,false);
  scheduleTutorialPosition(140);
  return false;
}

function chooseTutorialPlacement(step,rect,viewport,bw,bh,gap){
  const spaces={
    below:viewport.bottom-rect.bottom,
    above:rect.top-viewport.top,
    right:viewport.right-rect.right,
    left:rect.left-viewport.left
  };
  const fits={
    below:spaces.below>=bh+gap,
    above:spaces.above>=bh+gap,
    right:spaces.right>=bw+gap,
    left:spaces.left>=bw+gap
  };
  const sideAllowed=viewport.width>=760;
  const requested=sideAllowed?step.placement:(step.placement==='left'||step.placement==='right'?'below':step.placement);
  const order=[requested,'below','above',...(sideAllowed?['right','left']:[])].filter((item,index,array)=>array.indexOf(item)===index);
  const found=order.find(item=>fits[item]);
  if(found)return found;
  const targetCenter=(rect.top+rect.bottom)/2;
  return targetCenter>(viewport.top+viewport.height/2)?'dock-top':'dock-bottom';
}

function positionTutorial(){
  const s=contextualTutorialState;
  if(!s)return;
  clearTimeout(s.retry);
  const step=CONTEXTUAL_TUTORIAL_STEPS[s.index];
  const target=tutorialTarget();
  if(!target||!target.isConnected){
    setTutorialGeometryVisible(s,false);
    scheduleTutorialPosition(140);
    return;
  }
  observeTutorialTarget(s,target);
  const viewport=tutorialViewport();
  const rawRect=target.getBoundingClientRect();
  if(!ensureTutorialTargetVisible(s,target,rawRect,viewport))return;

  const pad=8;
  const rect={
    left:Math.max(viewport.left+4,rawRect.left-pad),
    top:Math.max(viewport.top+4,rawRect.top-pad),
    right:Math.min(viewport.right-4,rawRect.right+pad),
    bottom:Math.min(viewport.bottom-4,rawRect.bottom+pad)
  };
  rect.width=Math.max(1,rect.right-rect.left);
  rect.height=Math.max(1,rect.bottom-rect.top);

  const [shadeTop,shadeLeft,shadeRight,shadeBottom]=s.shades;
  Object.assign(shadeTop.style,{left:'0px',top:'0px',width:'100%',height:`${rect.top}px`});
  Object.assign(shadeBottom.style,{left:'0px',top:`${rect.bottom}px`,width:'100%',height:`${Math.max(0,window.innerHeight-rect.bottom)}px`});
  Object.assign(shadeLeft.style,{left:'0px',top:`${rect.top}px`,width:`${rect.left}px`,height:`${rect.height}px`});
  Object.assign(shadeRight.style,{left:`${rect.right}px`,top:`${rect.top}px`,width:`${Math.max(0,window.innerWidth-rect.right)}px`,height:`${rect.height}px`});

  const radius=getComputedStyle(target).borderRadius||'16px';
  Object.assign(s.focus.style,{
    transform:`translate3d(${rect.left}px,${rect.top}px,0)`,
    width:`${rect.width}px`,
    height:`${rect.height}px`,
    borderRadius:radius
  });

  s.bubble.style.visibility='visible';
  const bw=s.bubble.offsetWidth||318;
  const bh=s.bubble.offsetHeight||154;
  const gap=14;
  const placement=chooseTutorialPlacement(step,rect,viewport,bw,bh,gap);
  const centerX=(rect.left+rect.right)/2;
  const centerY=(rect.top+rect.bottom)/2;
  let bubbleLeft;
  let bubbleTop;

  if(placement==='below'){
    bubbleLeft=centerX-bw/2;
    bubbleTop=rect.bottom+gap;
  }else if(placement==='above'){
    bubbleLeft=centerX-bw/2;
    bubbleTop=rect.top-bh-gap;
  }else if(placement==='right'){
    bubbleLeft=rect.right+gap;
    bubbleTop=centerY-bh/2;
  }else if(placement==='left'){
    bubbleLeft=rect.left-bw-gap;
    bubbleTop=centerY-bh/2;
  }else{
    bubbleLeft=viewport.left+(viewport.width-bw)/2;
    bubbleTop=placement==='dock-top'?viewport.top+10:viewport.bottom-bh-10;
  }

  bubbleLeft=Math.max(viewport.left+9,Math.min(viewport.right-bw-9,bubbleLeft));
  bubbleTop=Math.max(viewport.top+9,Math.min(viewport.bottom-bh-9,bubbleTop));
  const tailX=Math.max(22,Math.min(bw-22,centerX-bubbleLeft));
  const tailY=Math.max(22,Math.min(bh-22,centerY-bubbleTop));
  s.bubble.dataset.placement=placement;
  s.bubble.style.setProperty('--tail-x',`${tailX}px`);
  s.bubble.style.setProperty('--tail-y',`${tailY}px`);
  s.bubble.style.setProperty('--bubble-y',placement==='above'||placement==='dock-top'?'-7px':'7px');
  Object.assign(s.bubble.style,{left:`${bubbleLeft}px`,top:`${bubbleTop}px`});
  setTutorialGeometryVisible(s,true);
  s.root.style.opacity='1';
}

function alignTutorialNameField(){
  const s=contextualTutorialState;
  const field=document.getElementById('hname');
  if(!s||CONTEXTUAL_TUTORIAL_STEPS[s.index]?.id!=='name'||!field)return;
  setTutorialGeometryVisible(s,false);
  field.scrollIntoView?.({behavior:'auto',block:'center',inline:'nearest'});
  clearTimeout(s.alignTimer);
  s.alignTimer=setTimeout(()=>{
    if(contextualTutorialState!==s)return;
    field.scrollIntoView?.({behavior:'auto',block:'center',inline:'nearest'});
    scheduleTutorialPosition(90);
  },180);
}

function renderTutorialStep(index){
  const s=contextualTutorialState;
  if(!s||index<0||index>=CONTEXTUAL_TUTORIAL_STEPS.length)return;
  clearTimeout(s.retry);
  s.index=index;
  s.lastEnsureAt=0;
  s.inputReady=CONTEXTUAL_TUTORIAL_STEPS[index].id==='name'&&!!document.getElementById('hname')?.value.trim();
  s.bubble.innerHTML=tutorialBubbleHTML(CONTEXTUAL_TUTORIAL_STEPS[index],index,s.inputReady);
  s.bubble.style.animation='none';
  void s.bubble.offsetWidth;
  s.bubble.style.animation='';
  observeTutorialTarget(s,null);
  setTutorialGeometryVisible(s,false);
  scheduleTutorialPosition();
  scheduleTutorialPosition(100);
}

function closeTutorial(completed=false){
  const s=contextualTutorialState;
  if(!s)return;
  storage.setItem(TUTORIAL_KEY,'1');
  clearTimeout(s.retry);
  clearTimeout(s.alignTimer);
  if(s.raf)cancelAnimationFrame(s.raf);
  s.observer?.disconnect();
  s.targetObserver?.disconnect();
  window.removeEventListener('resize',s.onViewportChange);
  window.removeEventListener('orientationchange',s.onViewportChange);
  window.removeEventListener('scroll',s.onViewportChange,true);
  window.visualViewport?.removeEventListener('resize',s.onViewportChange);
  window.visualViewport?.removeEventListener('scroll',s.onViewportChange);
  document.removeEventListener('keydown',s.onKey);
  document.removeEventListener('input',s.onInput,true);
  document.removeEventListener('focusin',s.onFocusIn,true);
  document.body.classList.remove('tutorial-active');
  s.root.style.transition='opacity .2s ease-out';
  s.root.style.opacity='0';
  setTimeout(()=>s.root.remove(),210);
  contextualTutorialState=null;
  if(completed)toast('Tutoriel terminé · système prêt');
}

function openTutorial(force=false){
  if(contextualTutorialState)return;
  if(!force&&storage.getItem(TUTORIAL_KEY))return;
  const intro=document.getElementById('intro');
  if(intro&&getComputedStyle(intro).display!=='none'){
    if(!force)setTimeout(()=>openTutorial(false),600);
    return;
  }

  document.getElementById('pres-ov')?.remove();
  if(curTab!=='habits')goTab('habits');
  document.getElementById('scroll-area')?.scrollTo({top:0,behavior:'auto'});

  const root=document.createElement('div');
  root.id='tutorial-layer';
  root.style.opacity='0';
  root.setAttribute('aria-live','polite');
  root.innerHTML=`<div class="tutorial-shade"></div><div class="tutorial-shade"></div><div class="tutorial-shade"></div><div class="tutorial-shade"></div>
    <div class="tutorial-focus"></div>
    <section class="tutorial-bubble" role="dialog" aria-label="Tutoriel interactif" data-placement="below"></section>`;
  document.body.appendChild(root);
  document.body.classList.add('tutorial-active');

  const state={
    root,index:0,createdId:null,inputReady:false,raf:0,retry:0,alignTimer:0,
    lastEnsureAt:0,observedTarget:null,
    shades:[...root.querySelectorAll('.tutorial-shade')],
    focus:root.querySelector('.tutorial-focus'),
    bubble:root.querySelector('.tutorial-bubble')
  };
  contextualTutorialState=state;

  state.onKey=event=>{if(event.key==='Escape')closeTutorial(false)};
  state.onInput=event=>{
    if(contextualTutorialState!==state||CONTEXTUAL_TUTORIAL_STEPS[state.index]?.id!=='name'||event.target.id!=='hname')return;
    const ready=!!event.target.value.trim();
    if(ready===state.inputReady)return;
    state.inputReady=ready;
    const next=state.bubble.querySelector('.tutorial-next');
    if(next)next.disabled=!ready;
    scheduleTutorialPosition();
  };
  state.onFocusIn=event=>{if(event.target.id==='hname')alignTutorialNameField()};
  state.onViewportChange=()=>scheduleTutorialPosition();
  root.addEventListener('click',event=>{
    if(event.target.closest('.tutorial-skip')){closeTutorial(false);return}
    const next=event.target.closest('.tutorial-next');
    if(next&&!next.disabled){renderTutorialStep(state.index+1);return}
    if(event.target.closest('.tutorial-done'))closeTutorial(true);
  });

  state.observer=new MutationObserver(()=>scheduleTutorialPosition());
  state.observer.observe(document.body,{childList:true,subtree:true});
  state.targetObserver=typeof ResizeObserver==='function'?new ResizeObserver(()=>scheduleTutorialPosition()):null;
  window.addEventListener('resize',state.onViewportChange);
  window.addEventListener('orientationchange',state.onViewportChange);
  window.addEventListener('scroll',state.onViewportChange,true);
  window.visualViewport?.addEventListener('resize',state.onViewportChange);
  window.visualViewport?.addEventListener('scroll',state.onViewportChange);
  document.addEventListener('keydown',state.onKey);
  document.addEventListener('input',state.onInput,true);
  document.addEventListener('focusin',state.onFocusIn,true);

  setTimeout(()=>renderTutorialStep(0),curTab==='habits'?40:180);
}

window.tutorialSignal=function(event,detail={}){
  const s=contextualTutorialState;
  if(!s)return;
  const step=CONTEXTUAL_TUTORIAL_STEPS[s.index]?.id;
  if(event==='sheet-opened'&&step==='create'){
    setTimeout(()=>renderTutorialStep(1),110);
  }else if(event==='habit-created'&&step==='save'){
    s.createdId=detail.id;
    setTimeout(()=>renderTutorialStep(3),360);
  }else if(event==='timer-opened'&&step==='play'){
    setTimeout(()=>renderTutorialStep(4),100);
  }else if(event==='timer-minimized'&&step==='minimize'){
    setTimeout(()=>renderTutorialStep(5),130);
  }
};
window.openTutorial=openTutorial;

/* Personal challenges settle once, after the last local day has closed. */
function getBet(){
  ensurePData();
  return pdata.active_bet||null;
}
function allQuestsMet(key){
  const summary=daySummary(key);
  return summary.total>0&&summary.done===summary.total;
}
function checkBetProgress(){
  const bet=getBet();
  if(!bet?.active)return;
  const result=Journey.completedChallenge(bet.start_date,TODAY,bet.days,dayOffset,allQuestsMet);
  if(result!==null)resolveBet(result);
}
function resolveBet(won){
  const bet=getBet();
  if(!bet?.active)return;
  Object.assign(bet,{active:false,resolved:true,won,resolved_date:TODAY});
  const amount=won?bet.xp*3:revokeXp(bet.xp);
  if(won)applyXpGain(amount);
  syncAll();
  const text=(won?'Défi réussi · +':'Défi terminé · −')+amount+' XP';
  if(won)window.LKMotion?.celebrate('DÉFI RÉUSSI','+'+amount+' XP','Toutes les journées ont été validées.','#79e5b9');
  toast(text);
  renderAll();
}
function challengeOptions(xp){
  if(xp<50)return [];
  const limit=Math.floor(xp/2);
  return [3,5,7].map((days,i)=>({days,xp:Math.min([100,200,500][i],limit)}));
}
function challengePanel(title,content){
  const ov=document.getElementById('overlay'),wrap=document.getElementById('sheet-wrap');
  ov.returnFocus=document.activeElement;
  ov.dataset.closing='0';
  ov.style.display='block';
  document.getElementById('ov-bg').style.opacity='1';
  wrap.setAttribute('aria-label',title);
  wrap.innerHTML=`<div class="sheet challenge">${sheetTitle(title)}${content}</div>`;
  renderIcons(wrap);
  document.body.style.overflow='hidden';
  wrap.querySelector('.btn-icon').focus();
  return wrap;
}
function openBetSheet(){
  if(getBet()?.active){openBetDetail();return;}
  if(!habits.length||pdata.total_xp<50)return;
  const options=challengeOptions(pdata.total_xp);
  const wrap=challengePanel('Défi personnel',`
    <p class="form-tip">Accomplis toutes tes quêtes chaque jour, à partir d’aujourd’hui. Choisis la durée de ton défi.</p>
    ${options.map(({xp,days},i)=>`<button type="button" class="adapt-choice" data-challenge="${i}">
      <i data-lucide="trophy"></i>
      <span><strong>${days} jours · ${xp} XP engagés</strong>
      <small>Réussite +${xp*3} XP · Échec ou abandon −${xp} XP</small></span></button>`).join('')}
    <p class="form-tip">Tu as ${pdata.total_xp} XP. Le résultat est calculé à la fin de chaque journée.</p>`);
  for(const button of wrap.querySelectorAll('[data-challenge]')){
    button.onclick=()=>{
      if(getBet()?.active||!habits.length||document.getElementById('overlay').dataset.closing==='1')return;
      const {xp,days}=options[button.dataset.challenge];
      if(pdata.total_xp<xp*2)return;
      if(!confirm(`Commencer le défi de ${days} jours ?\n\nTu gagneras ${xp*3} XP en cas de réussite. Tu perdras ${xp} XP en cas d’échec ou d’abandon.`))return;
      pdata.active_bet={id:genId(),active:true,xp,days,start_date:TODAY,resolved:false,won:null};
      syncAll();closeSheet();renderAll();toast('Défi de '+days+' jours lancé');
    };
  }
}
function openBetDetail(){
  checkBetProgress();
  const bet=getBet();
  if(!bet?.active)return;
  const days=Array.from({length:bet.days},(_,i)=>{
    const date=dayOffset(bet.start_date,i);
    return {date,done:date<=TODAY&&allQuestsMet(date)};
  });
  const full=days.filter(day=>day.done).length;
  const wrap=challengePanel('Défi en cours',`
    <p class="form-tip">${bet.xp} XP engagés · +${bet.xp*3} XP en cas de réussite</p>
    <div class="challenge-track">${days.map(({date,done})=>`
      <span class="${done?'complete':''}" ${date===TODAY?'aria-current="date"':''}>
        ${dateFromKey(date).toLocaleDateString('fr-FR',{weekday:'short'})}
        <b>${done?'✓':dateFromKey(date).getDate()}</b></span>`).join('')}</div>
    <strong>${full} / ${bet.days} jours validés</strong>
    <p class="form-tip">${allQuestsMet(TODAY)?'Toutes tes quêtes du jour sont faites.':'Termine tes quêtes avant minuit pour poursuivre le défi.'}</p>
    <button type="button" class="settings-action danger" data-stop-challenge>Arrêter le défi et perdre ${bet.xp} XP</button>`);
  wrap.querySelector('[data-stop-challenge]').onclick=()=>{
    checkBetProgress();
    if(!bet.active){closeSheet();return;}
    if(confirm('Arrêter le défi ? Tu perdras '+bet.xp+' XP.')){resolveBet(false);closeSheet();}
  };
}
function updateBetUI(){
  checkBetProgress();
  const bet=getBet(),chip=document.getElementById('bet-chip'),btn=document.getElementById('bet-btn');
  chip.style.display=bet?.active?'flex':'none';
  btn.style.display=!bet?.active&&pdata.total_xp>=50&&habits.length?'flex':'none';
  if(bet?.active){
    const current=Math.max(1,daysBetween(bet.start_date,TODAY)+1);
    chip.innerHTML=`<strong>Défi · Jour ${current}/${bet.days}</strong><span>${allQuestsMet(TODAY)?'Validé ✓':'Voir le détail'}</span>`;
  }
}

const RANK_PARTICLES = {
  canvas: null,
  ctx: null,
  particles: [],
  raf: null,
  running: false,
  currentRank: 'E',
  intensity: 0,
  targetIntensity: 0,

  // Particle configs per rank tier
  configs: {
    E:   { count: 0, colors: ['#607d8b'], speed: 0, size: 0 },
    D:   { count: 8, colors: ['#2979ff', '#29b6f6'], speed: .3, size: 1.5 },
    C:   { count: 15, colors: ['#00c853', '#69f0ae', '#2979ff'], speed: .4, size: 1.8 },
    B:   { count: 25, colors: ['#ffab40', '#ff6d00', '#ffd700'], speed: .5, size: 2 },
    A:   { count: 35, colors: ['#e91e63', '#ff4081', '#ff80ab'], speed: .6, size: 2.2 },
    S:   { count: 50, colors: ['#ff6d00', '#ffab40', '#ffd700', '#ff9100'], speed: .7, size: 2.5, fireMode: true },
    SS:  { count: 65, colors: ['#7c4dff', '#b388ff', '#e040fb', '#aa00ff'], speed: .8, size: 2.8, fireMode: true },
    SSS: { count: 85, colors: ['#ffd700', '#ffab40', '#fff8e1', '#ff6d00', '#ffffff'], speed: 1, size: 3.2, fireMode: true, divine: true }
  }
};

function initRankParticles() {
  const canvas = document.getElementById('rank-particles');
  if (!canvas) return;

  RANK_PARTICLES.canvas = canvas;
  RANK_PARTICLES.ctx = canvas.getContext('2d');

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });

  // Create initial particles
  function spawnParticles(rank) {
    const cfg = RANK_PARTICLES.configs[rank] || RANK_PARTICLES.configs.E;
    RANK_PARTICLES.particles = [];

    for (let i = 0; i < cfg.count; i++) {
      RANK_PARTICLES.particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * cfg.speed,
        vy: cfg.fireMode ? -(Math.random() * cfg.speed * 1.5 + 0.2) : (Math.random() - 0.5) * cfg.speed,
        size: Math.random() * cfg.size + 0.5,
        color: cfg.colors[Math.floor(Math.random() * cfg.colors.length)],
        alpha: Math.random() * 0.4 + 0.1,
        pulse: Math.random() * Math.PI * 2,
        pulseSpeed: Math.random() * 0.02 + 0.005,
        life: cfg.fireMode ? Math.random() * 200 + 100 : Infinity,
        maxLife: cfg.fireMode ? 300 : Infinity,
        divine: cfg.divine || false
      });
    }
  }

  function animateParticles(ts) {
    if(!RANK_PARTICLES.running||document.hidden||document.body.classList.contains('low-perf')||window.LKMotion?.quality()!=='full'){
      RANK_PARTICLES.running=false;RANK_PARTICLES.raf=null;return;
    }
    const ctx = RANK_PARTICLES.ctx;
    const W = canvas.width, H = canvas.height;
    const cfg = RANK_PARTICLES.configs[RANK_PARTICLES.currentRank] || RANK_PARTICLES.configs.E;

    // Smooth intensity transition
    RANK_PARTICLES.intensity += (RANK_PARTICLES.targetIntensity - RANK_PARTICLES.intensity) * 0.02;

    if (RANK_PARTICLES.intensity < 0.01&&RANK_PARTICLES.targetIntensity<0.01){
      ctx.clearRect(0,0,W,H);RANK_PARTICLES.running=false;RANK_PARTICLES.raf=null;return;
    }

    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = RANK_PARTICLES.intensity;

    RANK_PARTICLES.particles.forEach((p, i) => {
      // Update position
      p.x += p.vx;
      p.y += p.vy;
      p.pulse += p.pulseSpeed;

      // Fire mode: particles rise and fade
      if (cfg.fireMode) {
        p.life--;
        if (p.life <= 0) {
          // Respawn at bottom
          p.x = Math.random() * W;
          p.y = H + 10;
          p.life = Math.random() * p.maxLife;
          p.vx = (Math.random() - 0.5) * cfg.speed;
          p.vy = -(Math.random() * cfg.speed * 1.5 + 0.3);
        }
        // Horizontal drift
        p.vx += (Math.random() - 0.5) * 0.05;
        p.vx *= 0.99;
      }

      // Wrap around edges (non-fire mode)
      if (!cfg.fireMode) {
        if (p.x < -10) p.x = W + 10;
        if (p.x > W + 10) p.x = -10;
        if (p.y < -10) p.y = H + 10;
        if (p.y > H + 10) p.y = -10;
      }

      // Pulse alpha
      const pulseAlpha = p.alpha * (0.6 + 0.4 * Math.sin(p.pulse));
      const lifeAlpha = cfg.fireMode ? Math.min(1, p.life / (p.maxLife * 0.3)) : 1;

      // Draw particle
      ctx.save();
      ctx.globalAlpha = RANK_PARTICLES.intensity * pulseAlpha * lifeAlpha;
      ctx.fillStyle = p.color;
      ctx.shadowBlur = p.size * 4;
      ctx.shadowColor = p.color;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();

      // Divine mode: extra glow ring
      if (p.divine && Math.random() > 0.97) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 0.5;
        ctx.globalAlpha *= 0.3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    });

    // Draw connections for higher ranks (constellation effect)
    if (['S', 'SS', 'SSS'].includes(RANK_PARTICLES.currentRank)) {
      ctx.save();
      ctx.strokeStyle = cfg.colors[0];
      ctx.lineWidth = 0.3;

      const maxDist = RANK_PARTICLES.currentRank === 'SSS' ? 120 : 80;

      for (let i = 0; i < Math.min(RANK_PARTICLES.particles.length, 40); i++) {
        const a = RANK_PARTICLES.particles[i];
        for (let j = i + 1; j < Math.min(RANK_PARTICLES.particles.length, 40); j++) {
          const b = RANK_PARTICLES.particles[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxDist * maxDist) {
            const dist=Math.sqrt(distSq);
            ctx.globalAlpha = RANK_PARTICLES.intensity * (1 - dist / maxDist) * 0.15;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
    RANK_PARTICLES.raf=requestAnimationFrame(animateParticles);
  }

  function startParticles(){
    if(RANK_PARTICLES.running||document.hidden||document.body.classList.contains('low-perf')||window.LKMotion?.quality()!=='full')return;
    RANK_PARTICLES.running=true;
    RANK_PARTICLES.raf=requestAnimationFrame(animateParticles);
  }
  function stopParticles(){
    RANK_PARTICLES.running=false;
    if(RANK_PARTICLES.raf)cancelAnimationFrame(RANK_PARTICLES.raf);
    RANK_PARTICLES.raf=null;
    RANK_PARTICLES.ctx.clearRect(0,0,canvas.width,canvas.height);
  }

  RANK_PARTICLES.spawn = spawnParticles;
  RANK_PARTICLES.start=startParticles;
  RANK_PARTICLES.stop=stopParticles;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stopParticles();
    else if(RANK_PARTICLES.targetIntensity>0)startParticles();
  });
}

// ── Apply rank to DOM ──
function applyRankEvolution(rank) {
  if (!rank) return;

  // Normalize rank for SAO (map levels to rank tiers)
  let effectiveRank = rank;
  if (getU() === 'sao') {
    const lvl = parseInt(rank.replace('Nv.', '')) || 1;
    if (lvl >= 80) effectiveRank = 'SSS';
    else if (lvl >= 60) effectiveRank = 'SS';
    else if (lvl >= 45) effectiveRank = 'S';
    else if (lvl >= 30) effectiveRank = 'A';
    else if (lvl >= 20) effectiveRank = 'B';
    else if (lvl >= 10) effectiveRank = 'C';
    else if (lvl >= 5) effectiveRank = 'D';
    else effectiveRank = 'E';
  }

  const oldRank = document.documentElement.dataset.rank;
  if (oldRank === effectiveRank) return;

  // Set rank attribute on html element
  document.documentElement.dataset.rank = effectiveRank;

  // Update particle system
  const canvas = document.getElementById('rank-particles');
  if (canvas) {
    const cfg = RANK_PARTICLES.configs[effectiveRank];
    RANK_PARTICLES.currentRank = effectiveRank;
    RANK_PARTICLES.targetIntensity = cfg ? (cfg.count > 0 ? 1 : 0) : 0;

    if (cfg && cfg.count > 0) {
      canvas.classList.add('active');
      if (RANK_PARTICLES.spawn) RANK_PARTICLES.spawn(effectiveRank);
      if (RANK_PARTICLES.start) RANK_PARTICLES.start();
    } else {
      canvas.classList.remove('active');
      if (RANK_PARTICLES.stop) RANK_PARTICLES.stop();
    }
  }

  // Flash effect on rank change
  if (oldRank && oldRank !== effectiveRank && !window.LKMotion) {
    const flash = document.createElement('div');
    const rankColor = RANK_PARTICLES.configs[effectiveRank]?.colors?.[0] || '#2979ff';
    flash.style.cssText = `position:fixed;inset:0;z-index:200;pointer-events:none;
      background:radial-gradient(circle at center, ${rankColor}30, transparent 70%);
      animation:fadeIn .15s ease-out both`;
    document.body.appendChild(flash);
    setTimeout(() => {
      flash.style.transition = 'opacity .8s ease-out';
      flash.style.opacity = '0';
      setTimeout(() => flash.remove(), 850);
    }, 150);
  }
}

// Boot once. Hidden pages render lazily when the user requests them.
window.LKMotion?.boot();
initRankParticles();
window.LKMotion?.onModeChange(level=>{
  if(level!=='full')RANK_PARTICLES.stop?.();
  else if(RANK_PARTICLES.targetIntensity>0)RANK_PARTICLES.start?.();
});
applyUniverse(getU(),true);
ensurePData();
renderIcons();
resumeSessions();
renderAll();

if('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost')){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
      .catch(error=>console.warn('Levelink hors connexion indisponible',error));
  });
}
