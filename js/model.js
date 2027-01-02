'use strict';
/* البيانات المحلية والمنطق المستقل عن الواجهة. */
window.KhatwaModel = (() => {
  const KEY='khatwa-v1', LEGACY_OWNER=KEY+':legacy-owner';
  let activeAccount=null, activeKey=KEY;
  // Called only after the authentication gate verifies an account.
  function scopeAccount(id){
    if(typeof id!=='string'||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))throw Error('معرّف الحساب غير صالح.');
    activeAccount=id.toLowerCase();
    activeKey=KEY+':account:'+activeAccount;
  }
  const UNITS={pages:{label:'صفحة',plural:'صفحات',total:604,note:'مصحف المدينة (٦٠٤ صفحات)'},verses:{label:'آية',plural:'آيات',total:6236,note:'العدّ الكوفي (٦٢٣٦ آية)'},juz:{label:'جزء',plural:'أجزاء',total:30,note:'٣٠ جزءًا'}};
  // The twelve daily rawatib form five recorded sets; they are not obligatory.
  // Keep the original fourteen identifiers in prayers; new items use extraPrayers
  // so older backups and already-installed copies can still read the original record.
  const GROUPS=[
    {name:'الفجر',key:'Fajr',items:[['fajr-s','ركعتان سنة قبلية','راتبة',true],['fajr-f','فرض الفجر · ركعتان','فرض',true]]},
    {name:'الظهر',key:'Dhuhr',items:[['dhuhr-s1','٤ ركعات سنة قبلية','راتبة',true],['dhuhr-f','فرض الظهر · ٤ ركعات','فرض',true],['dhuhr-s2','ركعتان سنة بعدية','راتبة',true]]},
    {name:'العصر',key:'Asr',items:[['asr-f','فرض العصر · ٤ ركعات','فرض',true]]},
    {name:'المغرب',key:'Maghrib',items:[['maghrib-f','فرض المغرب · ٣ ركعات','فرض',true],['maghrib-s','ركعتان سنة بعدية','راتبة',true]]},
    {name:'العشاء',key:'Isha',items:[['isha-f','فرض العشاء · ٤ ركعات','فرض',true],['isha-s','ركعتان سنة بعدية','راتبة',true]]},
    {name:'السنن الأخرى والنوافل',key:null,items:[
      ['asr-s','٤ ركعات قبل العصر','غير مؤكدة',false],
      ['maghrib-pre','ركعتان قبل المغرب','نفل',false],
      ['witr','الوتر','مؤكدة*',false],['night','قيام الليل','نفل',false],['duha','صلاة الضحى','مستحبة',false]]}
  ];
  const JUMUAH={name:'الجمعة',key:'Dhuhr',items:[
    ['jumuah-f','فرض الجمعة جماعةً · ركعتان','فرض',true],
    ['jumuah-s','ركعتان أو أربع بعد الجمعة','سنة',false]]};
  const NEW_IDS=new Set(['maghrib-pre','jumuah-f','jumuah-s']);
  const EXCUSE_KEYS=['Fajr','Dhuhr','Asr','Maghrib','Isha'];
  const PRAYERS=[...GROUPS.flatMap(g=>g.items),...JUMUAH.items];
  const required=GROUPS.flatMap(g=>g.items).filter(p=>p[3]);
  const fards=required.filter(p=>p[2]==='فرض');
  function isFriday(k){return parseDate(k).getDay()===5}
  function fridayMode(d,k){return isFriday(k)&&d.fridayMode==='jumuah'?'jumuah':'dhuhr'}
  function groupsFor(d,k){return GROUPS.map(g=>g.key==='Dhuhr'&&fridayMode(d,k)==='jumuah'?JUMUAH:g)}
  function excusedKeys(d){return d.exempt?[...EXCUSE_KEYS]:(d.excused||[])}
  function setExcuses(d,keys){
    const unique=[...new Set(keys)];
    if(!unique.every(key=>EXCUSE_KEYS.includes(key)))throw Error('اختاري صلوات صحيحة.');
    d.exempt=unique.length===EXCUSE_KEYS.length;
    d.excused=d.exempt?[]:unique;
  }
  function prayerChecked(d,id){return !!(NEW_IDS.has(id)?d.extraPrayers?.[id]:d.prayers[id])}
  function prayerExcused(d,k,id){
    if(d.exempt)return true;
    const group=groupsFor(d,k).find(g=>g.items.some(p=>p[0]===id));
    const key=group?.key||(id==='asr-s'?'Asr':id==='maghrib-pre'?'Maghrib':null);
    return !!key&&excusedKeys(d).includes(key);
  }
  function togglePrayer(d,k,id){
    if(!groupsFor(d,k).some(g=>g.items.some(p=>p[0]===id))||prayerExcused(d,k,id))return false;
    if(NEW_IDS.has(id)){d.extraPrayers=d.extraPrayers||{};d.extraPrayers[id]=!prayerChecked(d,id)}
    else d.prayers[id]=!prayerChecked(d,id);
    return true;
  }
  function setFridayMode(d,k,mode){
    if(!isFriday(k)||!['jumuah','dhuhr'].includes(mode))throw Error('اختيار الجمعة متاح يوم الجمعة فقط.');
    d.fridayMode=mode;
  }
  const pad=n=>String(n).padStart(2,'0');
  const dateKey=(d=new Date())=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const parseDate=k=>new Date(...k.split('-').map((n,i)=>+n-(i===1?1:0)),12);
  const shift=(k,n)=>{let d=parseDate(k);d.setDate(d.getDate()+n);return dateKey(d)};
  const validDate=k=>typeof k==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&dateKey(parseDate(k))===k;
  const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  const str=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
  const uid=()=>globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
  function fresh(){return {version:2,profile:{name:'',hijriOffset:0},duas:[],theme:'system',location:{mode:'city',city:'Alexandria',country:'Egypt',label:'الإسكندرية، مصر'},quran:{unit:'pages',target:5,position:0,round:1},habits:[],days:{}}}
  function validLocation(l){return l&&str(l.label,100)&&(l.mode==='city'&&str(l.city,80)&&str(l.country,80)||l.mode==='coords'&&Number.isFinite(l.lat)&&Math.abs(l.lat)<=90&&Number.isFinite(l.lon)&&Math.abs(l.lon)<=180)}
  function validate(s){
    if(!s||s.version!==2||!s.profile||typeof s.profile.name!=='string'||s.profile.name.length>60||!integer(s.profile.hijriOffset,-2,2)||!Array.isArray(s.duas)||s.duas.length>500||new Set(s.duas.map(d=>d?.id)).size!==s.duas.length||!s.duas.every(d=>d&&str(d.id,100)&&/^[a-zA-Z0-9-]+$/.test(d.id)&&str(d.title,100)&&str(d.text,5000))||!['system','light','dark'].includes(s.theme)||!validLocation(s.location))return false;
    const q=s.quran,u=q&&UNITS[q.unit]; if(!u||!integer(q.target,1,u.total)||!integer(q.position,0,u.total)||!integer(q.round,1,999999))return false;
    if(!Array.isArray(s.habits)||s.habits.length>2000||new Set(s.habits.map(h=>h?.id)).size!==s.habits.length)return false;
    for(const h of s.habits)if(!h||!str(h.id,100)||!/^[a-zA-Z0-9-]+$/.test(h.id)||!str(h.name,100)||!validDate(h.created)||!(h.archived===null||validDate(h.archived)&&h.archived>=h.created))return false;
    if(!s.days||typeof s.days!=='object'||Array.isArray(s.days)||Object.keys(s.days).length>20000)return false;
    for(const [k,d] of Object.entries(s.days)){
      if(!validDate(k)||!d||typeof d.exempt!=='boolean'||(d.fasting!==undefined&&typeof d.fasting!=='boolean')||!d.prayers||Array.isArray(d.prayers)||!d.habits||Array.isArray(d.habits))return false;
      if(d.fridayMode!==undefined&&(!isFriday(k)||!['dhuhr','jumuah'].includes(d.fridayMode)))return false;
      if(d.excused!==undefined&&(!Array.isArray(d.excused)||new Set(d.excused).size!==d.excused.length||!d.excused.every(x=>EXCUSE_KEYS.includes(x))))return false;
      if(d.extraPrayers!==undefined&&(!d.extraPrayers||typeof d.extraPrayers!=='object'||Array.isArray(d.extraPrayers)||!Object.entries(d.extraPrayers).every(([id,v])=>NEW_IDS.has(id)&&typeof v==='boolean')))return false;
      if(!Object.entries(d.prayers).every(([id,v])=>!NEW_IDS.has(id)&&PRAYERS.some(p=>p[0]===id)&&typeof v==='boolean')||!Object.entries(d.habits).every(([id,v])=>s.habits.some(h=>h.id===id)&&typeof v==='boolean'))return false;
      const dq=d.quran,du=dq&&UNITS[dq.unit]; if(!du||!integer(dq.target,1,du.total)||!integer(dq.read,0,du.total)||!integer(dq.round,1,999999)||(dq.roundStartRead!==undefined&&!integer(dq.roundStartRead,0,du.total)))return false;
    } return true;
  }
  function migrate(s){if(s&&s.version===1)return {...s,version:2,profile:{name:'',hijriOffset:0},duas:[]};return s}
  function read(){try{const raw=localStorage.getItem(activeKey); if(!raw)return {state:fresh(),error:null}; const s=migrate(JSON.parse(raw)); if(!validate(s))throw Error(); return {state:s,error:null};}catch{return {state:fresh(),error:'تعذر قراءة البيانات المحفوظة. احفظي نسخة احتياطية قبل أي تعديل أو استعيدي نسخة سليمة.'}}}
  function save(s){if(!validate(s))throw Error('بيانات غير صالحة');localStorage.setItem(activeKey,JSON.stringify(s))}
  function legacyAvailable(){
    if(!activeAccount)return false;
    try {
      const owner=localStorage.getItem(LEGACY_OWNER),raw=localStorage.getItem(KEY);
      return (!owner||owner===activeAccount)&&!localStorage.getItem(activeKey)&&!!raw&&validate(migrate(JSON.parse(raw)));
    }catch{return false}
  }
  // Explicit, one-time import. Keep the original intact and serialize concurrent tabs.
  async function claimLegacy(){
    if(!activeAccount)throw Error('سجّلي الدخول أولًا.');
    if(!globalThis.navigator?.locks?.request)throw Error('انقلي نسخة احتياطية يدويًا؛ الاستيراد الآمن المباشر غير متاح في هذا المتصفح.');
    const id=activeAccount,key=activeKey;
    return navigator.locks.request(KEY+':claim-legacy',async()=>{
      if(activeAccount!==id||activeKey!==key||!legacyAvailable())throw Error('لا يوجد سجل قديم متاح للنقل إلى هذا الحساب.');
      const s=migrate(JSON.parse(localStorage.getItem(KEY)));
      if(!validate(s))throw Error('السجل القديم غير صالح.');
      // Reserve before writing. If storage is full, the same account may retry.
      localStorage.setItem(LEGACY_OWNER,id);
      localStorage.setItem(key,JSON.stringify(s));
      return true;
    });
  }
  function day(s,k){return s.days[k]||(s.days[k]={prayers:{},habits:{},exempt:false,quran:{unit:s.quran.unit,target:s.quran.target,read:0,round:s.quran.round}})}
  function habitsFor(s,k){return s.habits.filter(h=>h.created<=k&&(!h.archived||h.archived>k))}
  function stats(s,k){
    const d=day(s,k), hs=habitsFor(s,k);
    const items=groupsFor(d,k).flatMap(g=>g.items).filter(p=>!prayerExcused(d,k,p[0]));
    const obligatory=items.filter(p=>p[2]==='فرض'), rawatib=items.filter(p=>p[2]==='راتبة'), other=items.filter(p=>!p[3]);
    const count=ps=>ps.filter(p=>prayerChecked(d,p[0])).length;
    const fardDone=count(obligatory), sunnahDone=count(rawatib), optionalDone=count(other);
    const habitDone=hs.filter(h=>d.habits[h.id]).length,qRatio=Math.min(1,d.quran.read/d.quran.target);
    // No combined worship score. 'percent' is only personal habit and Quran goals.
    return {percent:Math.round((habitDone+qRatio)/(hs.length+1)*100),
      fardDone,fardTotal:obligatory.length,fardPercent:obligatory.length?Math.round(fardDone/obligatory.length*100):null,
      sunnahDone,sunnahTotal:rawatib.length,optionalDone,
      prayerDone:fardDone+sunnahDone,prayerTotal:obligatory.length+rawatib.length,
      habitDone,habitTotal:hs.length,qRatio};
  }
  function setReading(s,k,n){const d=day(s,k),u=UNITS[d.quran.unit];if(!integer(n,0,u.total))throw Error('أدخلي مقدارًا صحيحًا.');const base=d.quran.roundStartRead||0,delta=Math.max(0,n-base)-Math.max(0,d.quran.read-base); d.quran.read=n;
    if(k===dateKey()&&d.quran.unit===s.quran.unit&&d.quran.round===s.quran.round)s.quran.position=Math.max(0,Math.min(u.total,s.quran.position+delta))}
  return {KEY,UNITS,GROUPS,PRAYERS,required,fards,EXCUSE_KEYS,isFriday,fridayMode,groupsFor,excusedKeys,setExcuses,prayerChecked,prayerExcused,togglePrayer,setFridayMode,dateKey,parseDate,shift,validDate,integer,uid,fresh,migrate,validate,scopeAccount,legacyAvailable,claimLegacy,read,save,day,habitsFor,stats,setReading};
})();
