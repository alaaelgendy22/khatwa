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
  const GROUPS=[
    {name:'الفجر',key:'Fajr',items:[['fajr-s','ركعتان سنة قبلية','سنة',true],['fajr-f','فرض الفجر','فرض',true]]},
    {name:'الظهر',key:'Dhuhr',items:[['dhuhr-s1','٤ ركعات سنة قبلية','سنة',true],['dhuhr-f','فرض الظهر','فرض',true],['dhuhr-s2','ركعتان سنة بعدية','سنة',true]]},
    {name:'العصر',key:'Asr',items:[['asr-s','٤ ركعات قبلية','اختياري',false],['asr-f','فرض العصر','فرض',true]]},
    {name:'المغرب',key:'Maghrib',items:[['maghrib-f','فرض المغرب','فرض',true],['maghrib-s','ركعتان سنة بعدية','سنة',true]]},
    {name:'العشاء',key:'Isha',items:[['isha-f','فرض العشاء','فرض',true],['isha-s','ركعتان سنة بعدية','سنة',true]]},
    {name:'عبادات إضافية',key:null,items:[['witr','الوتر','إضافي',false],['night','قيام الليل','إضافي',false],['duha','صلاة الضحى','إضافي',false]]}
  ];
  const PRAYERS=GROUPS.flatMap(g=>g.items), required=PRAYERS.filter(p=>p[3]), fards=PRAYERS.filter(p=>p[2]==='فرض');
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
      if(!Object.entries(d.prayers).every(([id,v])=>PRAYERS.some(p=>p[0]===id)&&typeof v==='boolean')||!Object.entries(d.habits).every(([id,v])=>s.habits.some(h=>h.id===id)&&typeof v==='boolean'))return false;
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
    const d=day(s,k), hs=habitsFor(s,k), goals=d.exempt?[]:required, prayerDone=goals.filter(p=>d.prayers[p[0]]).length, habitDone=hs.filter(h=>d.habits[h.id]).length;
    const qRatio=Math.min(1,d.quran.read/d.quran.target), total=goals.length+hs.length+1;
    return {percent:Math.round((prayerDone+habitDone+qRatio)/total*100),prayerDone,prayerTotal:goals.length,fardDone:fards.filter(p=>d.prayers[p[0]]).length,habitDone,habitTotal:hs.length,qRatio,optionalDone:PRAYERS.filter(p=>!p[3]&&d.prayers[p[0]]).length};
  }
  function setReading(s,k,n){const d=day(s,k),u=UNITS[d.quran.unit];if(!integer(n,0,u.total))throw Error('أدخلي مقدارًا صحيحًا.');const base=d.quran.roundStartRead||0,delta=Math.max(0,n-base)-Math.max(0,d.quran.read-base); d.quran.read=n;
    if(k===dateKey()&&d.quran.unit===s.quran.unit&&d.quran.round===s.quran.round)s.quran.position=Math.max(0,Math.min(u.total,s.quran.position+delta))}
  return {KEY,UNITS,GROUPS,PRAYERS,required,fards,dateKey,parseDate,shift,validDate,integer,uid,fresh,migrate,validate,scopeAccount,legacyAvailable,claimLegacy,read,save,day,habitsFor,stats,setReading};
})();
