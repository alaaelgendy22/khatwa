const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const storage=new Map(),localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
const ctx=vm.createContext({window:{},localStorage,Intl,console});
for(const f of ['js/model.js','data/calendar.js','js/calendar.js'])vm.runInContext(fs.readFileSync(__dirname+'/../'+f,'utf8'),ctx);
const M=ctx.window.KhatwaModel,C=ctx.window.KhatwaCalendar;
assert.equal(C.available,true);
const old=M.fresh();old.version=1;delete old.profile;delete old.duas;
const day=M.day(old,'2027-01-01');day.prayers['fajr-f']=true;old.quran.position=25;old.habits.push({id:'habit-a',name:'عادة',created:'2027-01-01',archived:null});
localStorage.setItem(M.KEY,JSON.stringify(old));const s=M.read().state;
assert.equal(s.version,2);assert.equal(s.quran.position,25);assert.equal(s.days['2027-01-01'].prayers['fajr-f'],true);assert.equal(s.habits.length,1);
s.profile.name='اسم اختباري';s.profile.hijriOffset=1;s.duas.push({id:'dua-test',title:'دعاء',text:'نص شخصي'});
M.save(s);assert.equal(M.read().state.duas[0].text,'نص شخصي');
assert.equal(M.validate(M.migrate(old)),true);
let seen={};
for(let i=0;i<365;i++){const k=M.shift('2027-01-01',i),h=C.parts(k),e=C.events(k);if(!h)throw Error('missing hijri day');
 for(const id of e)seen[id]=true;
 if(h.month===12&&h.day===13){assert.ok(e.includes('tashriq'));assert.ok(!e.includes('white'));assert.ok(!e.includes('weekly'))}
 if(h.month===10&&h.day===1||h.month===12&&h.day===10){assert.ok(!e.includes('weekly'));assert.equal(C.kind(e),'no-fast')}
 if(h.month===9){assert.ok(e.includes('ramadan'));assert.ok(!e.includes('white'));assert.ok(!e.includes('weekly'));assert.equal(C.kind(e),'required');assert.equal(e.includes('lastTenStart'),h.day===20);assert.equal(e.includes('lastTen'),h.day>=21)}
 if(h.month===1&&h.day===10)assert.ok(e.includes('ashura'));
 if(h.month===12&&h.day===9)assert.ok(e.includes('arafa'));
 const g=C.grid(k,'hijri',0);assert.ok(g.days.length===29||g.days.length===30);assert.ok(g.days.includes(k));assert.ok(g.blanks>=0&&g.blanks<7);
}
for(const id of ['sacred','ramadan','ashura','arafa','fitr','adha','tashriq','white','weekly','friday','shawwal','shaaban','muharram','firstTen','lastTenStart','lastTen'])assert.ok(seen[id],id);
assert.equal(C.parts('2027-01-01',1).day,C.parts('2027-01-02',0).day);
assert.equal(C.grid('2027-01-01','gregorian',0).days.length,31);
console.log('PASS: v1 migration preserved prayer/Quran/habits; local name/duas; 365 dates; sacred months, seasons, fasting exceptions, Ramadan, calendar month boundaries and offset.');
