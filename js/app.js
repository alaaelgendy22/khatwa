'use strict';
(()=>{
const M=window.KhatwaModel,P=window.KhatwaPrayer,C=window.KhatwaCalendar,G=window.KhatwaPrayerGuide, $=sel=>document.querySelector(sel);
// The authenticated entrypoint scopes storage before this script runs.
if(!window.KhatwaAuth) return;
const initial=M.read();let state=initial.state, storageError=initial.error, date=M.dateKey(), tab='today', installEvent=null, timer, dialogHandler, prayerEntry=null, prayerStatus='loading', requestId=0;
let renderedClock='',currentDay=M.dateKey(), calDate=M.dateKey(), calMode=C.available?'hijri':'gregorian', religiousContent=[];
const names={Fajr:'الفجر',Sunrise:'الشروق',Dhuhr:'الظهر',Asr:'العصر',Maghrib:'المغرب',Isha:'العشاء'};
const ar=n=>Number(n).toLocaleString('ar-EG',{maximumFractionDigits:0});
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate=k=>new Intl.DateTimeFormat('ar-EG',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(M.parseDate(k));
const today=()=>M.dateKey();
const offset=()=>state.profile.hijriOffset;
const hijri=k=>{const h=C.parts(k,offset());return h?ar(h.day)+' '+C.months[h.month-1]+' '+Number(h.year).toLocaleString('ar-EG',{useGrouping:false})+' هـ':'التاريخ الهجري غير متاح'};
const greg=k=>fmtDate(k)+' م';
const eventIds=k=>C.events(k,offset());
const eventLabels={fast:'صيام مستحب',required:'صيام رمضان',virtue:'فضل',season:'موسم عبادة','no-fast':'لا صيام'};

const isToday=()=>date===today();
const d=()=>M.day(state,date);
const fmtTime=t=>t?t.split(':').map(n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[+d])).join(':'):'—';
function notice(msg){const el=$('#notice');el.textContent=msg;el.hidden=false;clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,3800)}
function persist(){try{M.save(state);storageError=null;return true}catch{storageError='لم يتم حفظ التغييرات على الجهاز. صدّري نسخة احتياطية الآن.';notice(storageError);return false}}
function commit(){persist();render()}
function applyTheme(){const dark=state.theme==='dark'||state.theme==='system'&&matchMedia('(prefers-color-scheme:dark)').matches;document.documentElement.dataset.theme=dark?'dark':'light';$('#themeButton').textContent=dark?'☀':'☾';$('#themeButton').setAttribute('aria-label',dark?'الوضع الفاتح':'الوضع الليلي');$('meta[name=theme-color]').content=dark?'#111c18':'#244c40'}
function header(title,sub){return `<h1 class="page-title">${title}</h1><p class="page-subtitle">${sub}</p>`}
function section(title,button='',action=''){return `<div class="section-title"><h2>${title}</h2>${button?`<button data-action="${action}">${button}</button>`:''}</div>`}
function bar(percent){return `<div class="q-progress" role="progressbar" aria-label="التقدم" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><div style="width:${percent}%"></div></div>`}
function sourceLinks(sources){return `<div class="source-links">${sources.map(([label,url])=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`).join('')}</div>`}
function guidance(ids,label='الحكم والدليل'){return `<details class="prayer-guide"><summary>${label}</summary>${ids.map(id=>`<p>${esc(G[id].text)}</p>${sourceLinks(G[id].sources)}`).join('')}</details>`}
function nightLabel(k){return k===today()&&P.afterMaghrib(prayerEntry,k)&&C.parts(M.shift(k,1),offset())?`<small class="night-label">بعد المغرب: ليلة ${hijri(M.shift(k,1))} (تقديريًا)</small>`:''}
function datebar(){return `<div class="datebar"><div><h1>${isToday()?(state.profile.name?'أهلاً، '+esc(state.profile.name):'يومي بخطوة'):'سجل اليوم'}</h1><small>${greg(date)}</small><small class="hijri-date">${hijri(date)} (نهارًا، تقديري)</small>${nightLabel(date)}</div><div class="date-controls"><button data-action="prev" title="اليوم السابق" aria-label="اليوم السابق">‹</button>${!isToday()?'<button class="today-link" data-action="today">اليوم</button>':''}<button data-action="next" aria-label="اليوم التالي" ${isToday()?'disabled':''}>›</button><button data-action="pick-date" aria-label="اختيار تاريخ">▦</button></div></div>`}
function task(label,id,checked,tag='',disabled=false,type='prayer'){return `<button class="task ${checked?'checked':''}" data-action="toggle-${type}" data-id="${esc(id)}" role="checkbox" aria-checked="${!!checked}" ${disabled?'disabled':''}><span class="check" aria-hidden="true">✓</span><span class="task-label">${esc(label)}</span>${tag?`<span class="task-tag ${tag==='فرض'?'fard':''}">${tag}</span>`:''}</button>`}
function hero(){const s=M.stats(state,date),total=s.fardTotal, ward=d().quran;return `<div class="hero"><div class="hero-copy"><small>متابعتك الشخصية</small><h2>صلواتي المسجلة</h2><p>${total?ar(s.fardDone)+' / '+ar(total)+' فرائض':'لا فرائض مطلوبة للتسجيل حسب العذر المحدد'}</p><p>الرواتب: ${ar(s.sunnahDone)} / ${ar(s.sunnahTotal)} مجموعات · السنن الأخرى والنوافل: ${ar(s.optionalDone)}</p><p>ورد القرآن: ${ar(ward.read)} / ${ar(ward.target)} · العادات: ${ar(s.habitDone)} / ${ar(s.habitTotal)}</p></div><div class="ring" style="--p:${s.fardPercent??0}" role="img" aria-label="تسجيل الفرائض ${ar(s.fardDone)} من ${ar(total)}"><div class="ring-inner"><strong>${total?ar(s.fardDone)+'/'+ar(total):'—'}</strong><small>الفرائض</small></div></div></div>`}
function prayerInfo(){const next=P.next(prayerEntry,date), status=prayerStatus==='loading'?'جاري تحديث المواقيت…':prayerStatus==='error'?(prayerEntry?'مواقيت محفوظة لهذا اليوم':'تعذر جلب المواقيت. حاولي مرة أخرى عند الاتصال.'):next?'الصلاة القادمة: '+names[next]:prayerEntry?'مواقيت هذا اليوم متاحة':'المواقيت غير متاحة';return `<div class="prayer-status"><div class="status-text"><b>${esc(state.location.label)}</b><small>${status}</small></div><button class="text-button" data-action="${prayerStatus==='error'?'refresh-prayer':'location'}">${prayerStatus==='error'?'إعادة المحاولة':'تغيير'}</button></div>`}
function prayers(){const day=d(),excused=M.excusedKeys(day),mode=M.fridayMode(day,date);return section('صلواتي',excused.length?'تعديل العذر':'عذر شرعي','exempt')+prayerInfo()+(excused.length?`<p class="helper">عذر شرعي محدد: ${excused.map(k=>names[k]).join('، ')}. العلامات السابقة محفوظة.</p>`:'')+(M.isFriday(date)?`<article class="panel"><h3>صلاة يوم الجمعة</h3><p class="helper">اختاري ما أدّيتِه: الظهر أو الجمعة مع الجماعة.</p><div class="segment friday-mode"><button data-action="friday-mode" data-mode="dhuhr" class="${mode==='dhuhr'?'selected':''}" aria-pressed="${mode==='dhuhr'}">الظهر</button><button data-action="friday-mode" data-mode="jumuah" class="${mode==='jumuah'?'selected':''}" aria-pressed="${mode==='jumuah'}">الجمعة</button></div>${guidance(['friday'])}</article>`:'')+M.groupsFor(day,date).map(g=>`<article class="panel prayer-group"><div class="prayer-head"><h3>${g.name}</h3>${g.key?`<span class="time">${g.name==='الجمعة'?'دخول وقت الظهر: ':''}${fmtTime(prayerEntry?.times[g.key])}</span>`:'<span class="tiny">لا تدخل في عدّ الفرائض</span>'}</div>${g.items.map(([id,label,tag])=>task(label,id,M.prayerChecked(day,id),tag,M.prayerExcused(day,date,id))+(g.key?'':guidance([id]))).join('')}${g.key?guidance(g.name==='الجمعة'?['fard','jumuah-s']:g.key==='Asr'?['fard','asr']:['fard','rawatib']):''}</article>`).join('')+`<p class="helper">المواقيت محسوبة بطريقة الهيئة المصرية العامة للمساحة (AlAdhan، الطريقة ٥)، وقد تختلف دقائق عن التوقيت الرسمي أو المسجد. ${prayerEntry?'الشروق: '+fmtTime(prayerEntry.times.Sunrise)+'.':''} الأعداد للتسجيل الشخصي، وليست مقياسًا للإيمان أو قبول العبادة.</p>`}
function exemptionDialog(){const selected=M.excusedKeys(d());openDialog('عذر شرعي',`<p class="helper">${esc(G.excuse.text)}</p>${sourceLinks(G.excuse.sources)}<p>حددي الصلوات التي سقط وجوبها شرعًا. لإلغاء العذر أزيلي التحديد عن الجميع.</p>${M.EXCUSE_KEYS.map(k=>`<label class="excuse-choice"><input type="checkbox" name="excused" value="${k}" ${selected.includes(k)?'checked':''}> ${names[k]}</label>`).join('')}<p class="helper">لا يُحذف أي تسجيل سابق، ولا يُحفظ سبب العذر.</p>`,fd=>{M.setExcuses(d(),fd.getAll('excused'));return true})}
function quranCard(full=false){const q=d().quran,u=M.UNITS[q.unit],current=state.quran,cu=M.UNITS[current.unit],pct=Math.round(Math.min(1,q.read/q.target)*100),kp=Math.round(current.position/cu.total*100);return `<article class="panel"><div class="row"><h3>ورد ${isToday()?'اليوم':'هذا اليوم'}</h3><span class="pill">${pct===100?'اكتمل الورد':'الهدف: '+ar(q.target)+' '+u.label}</span></div><div class="row"><strong class="q-count">${ar(q.read)} / ${ar(q.target)}</strong><span class="muted">${u.plural}</span></div>${bar(pct)}${guidance(['quran'],'عن هدف الورد')}<div class="buttons"><button class="primary" data-action="q-add" ${q.read>=u.total?'disabled':''}>+ ١ ${u.label}</button><button class="secondary" data-action="q-reading">تسجيل مقدار</button></div></article><article class="panel"><div class="row"><h3>الختمة الحالية</h3><span class="pill">${ar(kp)}٪</span></div><p class="muted">تمت قراءة ${ar(current.position)} من ${ar(cu.total)} ${cu.label} · الختمة ${ar(current.round)}</p>${bar(kp)}<p class="helper">${cu.note} · ${isToday()?'تتقدم الختمة مع تعديل ورد اليوم.':'تعديل ورد تاريخ سابق لا يغيّر موضع الختمة الحالي.'}</p><div class="buttons"><button class="secondary" data-action="q-settings">الهدف والموضع</button>${current.position===cu.total||full?'<button class="secondary" data-action="new-round">ختمة جديدة</button>':''}</div></article>`}
function habitList(){const hs=M.habitsFor(state,date);return `<article class="panel">${hs.length?hs.map(h=>`<div class="habit-row">${task(h.name,h.id,d().habits[h.id],'',false,'habit')}${isToday()?'<button class="habit-edit" data-action="edit-habit" data-id="'+esc(h.id)+'" aria-label="تعديل '+esc(h.name)+'">⋯</button>':''}</div>`).join(''):'<div class="empty">مساحة لعاداتك الصغيرة. أضيفي عادة تناسبك.</div>'}${isToday()?'<button class="secondary wide" data-action="add-habit" style="margin-top:13px">+ إضافة عادة</button>':''}</article>`}

function eventCard(id){const e=C.info[id];return `<div class="event-detail"><div class="row"><strong>${e.title}</strong><span class="event-tag ${e.kind}">${eventLabels[e.kind]}</span></div><p>${e.text}</p><div class="source-links">${e.sources.map(([label,url])=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`).join('')}</div></div>`}
function fastButton(k){const ids=eventIds(k);if(k>today())return '';const logged=!!state.days[k]?.fasting,blocked=ids.some(id=>C.info[id].kind==='no-fast');if(blocked&&!logged)return '';return `<button class="secondary wide" data-action="fast-log" data-date="${k}" aria-pressed="${logged}">${logged?(blocked?'إلغاء تسجيل صيام سابق':'✓ تم تسجيل الصيام — إلغاء التسجيل'):(ids.includes('ramadan')?'تسجيل صيام رمضان':'تسجيل الصيام')}</button>`}
function todayExtras(){const ids=eventIds(date),h=C.parts(date,offset()),special=ids.filter(id=>id!=='sacred'&&id!=='friday'),show=ids.length>0;
return `<article class="panel compact-panel"><div class="row"><div><h3>${h?'التاريخ الهجري التقديري':'التقويم'}</h3><span class="hijri-date">${hijri(date)}</span></div><button class="secondary" data-action="goto-calendar">عرض التقويم</button></div>${show?`<div class="event-chips">${ids.map(id=>`<button data-action="goto-calendar" class="event-tag ${C.info[id].kind}">${C.info[id].title}</button>`).join('')}</div>`:''}${special.length?'<p class="helper">'+esc(C.info[special.find(id=>C.info[id].kind==='no-fast')||special[0]].text)+'</p>':''}${ids.includes('friday')?'<p class="helper">'+esc(C.info.friday.text)+'</p>':''}${fastButton(date)}</article><article class="panel compact-panel"><div class="row"><div><h3>أدعيتي</h3><span class="muted">${state.duas.length?'لديكِ '+ar(state.duas.length)+' دعاء شخصيًا':'مساحة خاصة لدعواتك'}</span></div><button class="secondary" data-action="goto-duas">${state.duas.length?'افتحي أدعيتك':'أضيفي دعاء'}</button></div></article>${!state.profile.name?'<article class="panel compact-panel"><div class="row"><span>خلّي خطوة يناديكِ باسمك</span><button class="secondary" data-action="profile">إضافة الاسم</button></div></article>':''}`}
function calendarPage(){
 const grid=C.grid(calDate,calMode,offset()),h=C.parts(grid.first,offset()),month=calMode==='hijri'&&h?C.months[h.month-1]+' '+Number(h.year).toLocaleString('ar-EG',{useGrouping:false})+' هـ':new Intl.DateTimeFormat('ar-EG',{month:'long',year:'numeric'}).format(M.parseDate(grid.first))+' م';
 const cells=grid.days.map(k=>{const p=C.parts(k,offset()),g=M.parseDate(k),ids=eventIds(k),kind=C.kind(ids),selected=k===calDate,primary=calMode==='hijri'&&p?p.day:g.getDate(),secondary=calMode==='hijri'?ar(g.getDate())+'م':p?ar(p.day)+'هـ':'';return `<button class="calendar-cell ${selected?'chosen':''} ${k===today()?'is-today':''}" data-action="cal-select" data-date="${k}" aria-pressed="${selected}" aria-label="${esc(greg(k)+'، '+hijri(k))}"><b>${ar(primary)}</b><small>${secondary}</small><span class="cal-indicator ${kind}">${state.days[k]?.fasting?'✓':''}</span></button>`}).join('');
 const ids=eventIds(calDate);
 return header('التقويم','هجري وميلادي • تصفحي الأيام والمواسم')+`<article class="panel calendar-panel"><div class="segment"><button data-action="cal-mode" data-mode="hijri" class="${calMode==='hijri'?'selected':''}" ${!C.available?'disabled':''}>هجري</button><button data-action="cal-mode" data-mode="gregorian" class="${calMode==='gregorian'?'selected':''}">ميلادي</button></div><div class="row calendar-head"><button class="icon-button" aria-label="الشهر السابق" data-action="cal-prev">‹</button><h3>${month}</h3><button class="icon-button" aria-label="الشهر التالي" data-action="cal-next">›</button></div><div class="calendar-grid weekdays">${['س','ح','ن','ث','ر','خ','ج'].map(w=>`<b>${w}</b>`).join('')}</div><div class="calendar-grid">${'<span></span>'.repeat(grid.blanks)}${cells}</div><div class="calendar-legend"><span><i class="cal-indicator fast"></i> صيام مستحب</span><span><i class="cal-indicator required"></i> رمضان</span><span><i class="cal-indicator no-fast"></i> لا صيام</span><span><i class="cal-indicator virtue"></i> فضل / موسم</span></div><button class="text-button" data-action="cal-today">العودة إلى اليوم</button></article>
 <article class="panel"><h3>${hijri(calDate)}</h3><p class="muted">${greg(calDate)}</p>${ids.length?ids.map(eventCard).join(''):'<p class="muted">لا توجد مناسبة خاصة مضافة لهذا اليوم.</p>'}${fastButton(calDate)}${calDate<=today()?'<button class="text-button" data-action="cal-open-day">افتحي سجل هذا اليوم</button>':''}</article>
 <article class="panel"><div class="row"><h3>شهور السنة الهجرية</h3><span class="pill">٤ أشهر حرم</span></div><div class="months-list">${C.months.map((n,i)=>`<span class="${[1,7,11,12].includes(i+1)?'sacred-month':''}">${ar(i+1)}. ${n}${[1,7,11,12].includes(i+1)?' • حرام':''}</span>`).join('')}</div>${eventCard('sacred')}</article>
 <article class="panel"><h3>دليل المواسم والصيام</h3><p class="muted">الأيام والمواسم الثابتة بالمصادر، بغض النظر عن الشهر المعروض.</p>${['muharram','tasua','ashura','shaaban','ramadan','lastTenStart','lastTen','fitr','shawwal','firstTen','arafa','adha','tashriq','white','weekly','friday'].map(id=>`<details class="season-detail"><summary>${C.info[id].title}</summary>${eventCard(id)}</details>`).join('')}</article>
 <article class="panel"><h3>حول التاريخ الهجري</h3><p class="helper">التواريخ تقريبية بحساب أم القرى على الجهاز وليست إعلانًا رسميًا للهلال. راجعي إعلان دار الإفتاء المصرية خصوصًا قبل الصيام والأعياد. التعديل الحالي: ${offset()>0?'+':''}${ar(offset())} يوم. بداية الليلة في التقويم الديني من المغرب، بينما سجل التطبيق يتبع اليوم الميلادي.</p>${sourceLinks(G.moon.sources)}<button class="secondary wide" data-action="hijri-adjust">ضبط فرق التاريخ الهجري</button></article>`;
}
function duasPage(){return header('أدعيتي','ادعي بما في قلبك؛ هذه المساحة لكِ.')+`<article class="panel"><div class="row"><h3>دعواتي الشخصية</h3><button class="primary" data-action="add-dua">+ إضافة دعاء</button></div><p class="helper">أدعيتك الخاصة محفوظة على الجهاز وتظهر هنا كل مرة. لا ينسب التطبيق هذه النصوص للقرآن أو السنة ولا يحكم على مصدرها.</p>${state.duas.length?state.duas.map(x=>`<div class="dua-item"><div class="row"><strong>${esc(x.title)}</strong><button class="habit-edit" data-action="edit-dua" data-id="${esc(x.id)}" aria-label="تعديل الدعاء">⋯</button></div><p class="dua-text">${esc(x.text)}</p></div>`).join(''):'<div class="empty">أضيفي أول دعاء تحبين تكراره.</div>'}</article><article class="panel"><h3>أدعية من القرآن</h3>${religiousContent.length?religiousContent.map(x=>`<div class="dua-item"><strong>${esc(x.title)}</strong><p class="dua-text">${esc(x.text)}</p><a class="source-links" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.source)}</a></div>`).join(''):'<p class="muted">جاري تحميل الأدعية الموثقة.</p>'}</article>`}
function editDua(id){const dua=state.duas.find(x=>x.id===id);openDialog(dua?'تعديل دعاء':'إضافة دعاء',f('عنوان الدعاء','title','text',dua?.title||'','maxlength="100" required placeholder="مثلاً: دعاء الرزق"')+`<label class="field">نص الدعاء<textarea name="text" rows="6" maxlength="5000" required placeholder="اكتبي دعاءك هنا">${esc(dua?.text||'')}</textarea></label><p class="helper">سيبقى نصًا شخصيًا من إدخالك، دون نسبته للنبي ﷺ.</p>${dua?`<button type="button" class="danger wide" data-action="delete-dua" data-id="${esc(id)}">حذف الدعاء</button>`:''}`,fd=>{const title=fd.get('title').trim(),text=fd.get('text').trim();if(!title||!text)throw Error('اكتبي العنوان ونص الدعاء.');if(dua){dua.title=title;dua.text=text}else{if(state.duas.length>=500)throw Error('وصلتِ إلى الحد الأقصى للأدعية.');state.duas.push({id:M.uid(),title,text})}return true})}
function profileDialog(){openDialog('اسمك',f('كيف تحبين أن يناديكِ خطوة؟','name','text',state.profile.name,'maxlength="60" required autocomplete="given-name" placeholder="اسمك"')+'<p class="helper">سوف يُحفظ اسمك على هذا الجهاز فقط.</p>',fd=>{const name=fd.get('name').trim();if(!name)throw Error('اكتبي اسمك.');state.profile.name=name;return true})}
function hijriDialog(){openDialog('ضبط التاريخ الهجري',`<p class="helper">اختاري فرق الأيام الذي يجعل التاريخ موافقًا لإعلان رؤية الهلال في مصر. لا يتغير التاريخ الميلادي أو سجلك.</p><label class="field">فرق الأيام<select name="offset">${[-2,-1,0,1,2].map(v=>`<option value="${v}" ${offset()===v?'selected':''}>${v>0?'+':''}${v} يوم</option>`).join('')}</select></label>`,fd=>{state.profile.hijriOffset=Number(fd.get('offset'));return true})}
function settings(){return header('الإعدادات','اختاري ما يناسبكِ، وسجلك الشخصي يبقى على جهازك.')+`<article class="panel"><h3>التخصيص</h3><div class="settings-item row"><div><b>اسمك</b><small>${esc(state.profile.name||"لم يُسجّل بعد")}</small></div><button class="secondary" data-action="profile">تعديل</button></div><div class="settings-item row"><div><b>التاريخ الهجري</b><small>ضبط رؤية الهلال (${offset()})</small></div><button class="secondary" data-action="hijri-adjust">تعديل</button></div><div class="settings-item row"><div><b>المظهر</b><small>${state.theme==='dark'?'ليلي':state.theme==='light'?'فاتح':'حسب الجهاز'}</small></div><button class="secondary" data-action="theme-mode">تغيير</button></div><div class="settings-item row"><div><b>موقع مواقيت الصلاة</b><small>${esc(state.location.label)}</small></div><button class="secondary" data-action="location">تعديل</button></div><div class="settings-item row"><div><b>ورد القرآن</b><small>${ar(state.quran.target)} ${M.UNITS[state.quran.unit].label} يوميًا</small></div><button class="secondary" data-action="q-settings">تعديل</button></div></article>
<article class="panel"><h3>الحساب</h3><p class="helper">أنتِ مسجلة الدخول. اسم رفقة مستقل عن اسمكِ الشخصي.</p><button class="secondary wide" data-action="logout">تسجيل الخروج</button></article><article class="panel"><h3>البيانات والخصوصية</h3><p class="helper">حساب رفقة يحفظ اسم العرض والصداقة والمجموعات في Supabase. سجل الصلاة والقرآن والعادات والأدعية الشخصية محفوظ في متصفح هذا الجهاز، منفصل لكل حساب، ولا تتم مزامنته بين الأجهزة. يتم إرسال المدينة والدولة (أو إحداثياتك التقريبية عند موافقتك) فقط لخدمة المواقيت، وليس سجل عباداتك. حذف بيانات المتصفح قد يمسح سجلك.</p><div class="buttons"><button class="primary" data-action="export">تصدير نسخة</button><button class="secondary" data-action="import">استرجاع نسخة</button></div><p class="helper">النسخة الاحتياطية ملف خاص غير مشفّر؛ احفظيه في مكان آمن. لا ترفعيه إلى GitHub. الاسترجاع يستبدل البيانات الحالية بعد تأكيدك.</p></article>
<article class="panel"><h3>التثبيت على الموبايل</h3><p class="helper">في Chrome على Android: افتحي قائمة ⋮ ثم اختاري «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». يعمل السجل دون إنترنت بعد أول زيارة ناجحة؛ تحديث المواقيت يحتاج اتصالًا.</p><button data-action="install" class="secondary wide">تثبيت خطوة</button></article>
<p class="helper">خطوة • الإصدار ١.٣ — مراجعة المحتوى الديني بالرجوع إلى القرآن والأحاديث وبيان الخلاف الفقهي حيث يلزم. ليس التطبيق جهة إفتاء أو اعتمادًا شرعيًا.</p>`}
function render(keepScroll=true){
 const y=scrollY;renderedClock=String(P.next(prayerEntry,date))+':'+P.afterMaghrib(prayerEntry,date);applyTheme();document.title='خطوة | '+({today:'يومي',quran:'القرآن',habits:'عاداتي',settings:'الإعدادات',calendar:'التقويم',duas:'أدعيتي',riqfa:'رفقة'}[tab]);
 document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.toggleAttribute('aria-current',b.dataset.tab===tab)});
 let html=storageError?`<article class="panel error">${esc(storageError)} <button class="secondary" data-action="export">تصدير</button></article>`:'';
 if(tab==='today')html+=datebar()+hero()+todayExtras()+prayers()+section('وردي من القرآن','التفاصيل','goto-quran')+quranCard()+section('عاداتي','إدارة','goto-habits')+habitList();
 else if(tab==='quran')html+=header('وردي من القرآن','حافظي على وردٍ يناسب يومك.')+datebar()+quranCard(true)+`<article class="panel"><h3>كيف تحسبين الختمة؟</h3><p class="helper">يمكنكِ اختيار الصفحات أو الآيات أو الأجزاء. الموضع هو عدد الوحدات التي أتممتِ قراءتها بدءًا من أول المصحف، وليس رقم الصفحة التي ستقرئينها بعد ذلك. عند تغيير الوحدة أدخلي الموضع والمقدار يدويًا حتى لا نخمّن التحويل.</p></article>`;
 else if(tab==='habits')html+=header('عاداتي','عادات صغيرة، أثر كبير.')+datebar()+habitList()+`<p class="helper">تعديل الاسم يحدّث الاسم في السجل. حذف عادة يوقف ظهورها من اليوم ويحافظ على تسجيلات الأيام السابقة.</p>`;
 else if(tab==='calendar')html+=calendarPage();else if(tab==='duas')html+=duasPage();else if(tab==='riqfa')html+=header('رفقة','خطوات صغيرة مع صحبة طيبة.')+'<div id="riqfaView"></div>';else html+=settings();
 $('#view').innerHTML=html;if(tab==='riqfa')window.KhatwaRiqfa.mount($('#riqfaView'));if(keepScroll)window.scrollTo(0,y);else window.scrollTo(0,0);
}
async function loadPrayer(force=false){
 const id=++requestId,loc={...state.location},k=date;prayerEntry=P.cached(loc,k);prayerStatus=prayerEntry&&!force?'ok':'loading';render();
 if(prayerEntry&&!force)return;
 try{const entry=await P.fetchTimes(loc,k);if(id!==requestId)return;prayerEntry=entry;prayerStatus='ok'}catch{if(id!==requestId)return;prayerStatus='error'}render();
}
function openDialog(title,body,handler,save='حفظ'){
 $('#dialogTitle').textContent=title;$('#dialogBody').innerHTML=body;$('#dialogError').textContent='';$('#dialogSave').textContent=save;dialogHandler=handler;$('#dialog').showModal();
}
function closeDialog(){if($('#dialog').open)$('#dialog').close();dialogHandler=null}
const f=(label,name,type,value,extra='')=>`<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
function confirmDialog(title,msg,handler,save='تأكيد'){openDialog(title,`<p>${esc(msg)}</p>`,handler,save)}
function qSettings(){
 const q=state.quran,day=M.day(state,today()),oldUnit=q.unit;
 openDialog('إعدادات القرآن',`<label class="field">وحدة القراءة<select name="unit">${Object.entries(M.UNITS).map(([k,u])=>`<option value="${k}" ${q.unit===k?'selected':''}>${u.plural}</option>`).join('')}</select></label>${f('الهدف اليومي','target','number',q.target,'min="1" required step="1"')}${f('موضع الختمة (عدد الوحدات المقروءة)','position','number',q.position,'min="0" required step="1"')}${f('مقدار ورد اليوم المقروء','read','number',day.quran.read,'min="0" required step="1"')}<p id="unitHint" class="helper">${M.UNITS[q.unit].note}. تغيير الوحدة يتطلب إدخال القيم من جديد، ولا يتم تحويلها بالتخمين.</p>`,fd=>{
 const unit=fd.get('unit'),u=M.UNITS[unit],target=Number(fd.get('target')),position=Number(fd.get('position')),read=Number(fd.get('read'));
 if(!u||!M.integer(target,1,u.total)||!M.integer(position,0,u.total)||!M.integer(read,0,u.total))throw Error('تأكدي من إدخال قيم صحيحة في حدود هذه الوحدة.');
 state.quran={...q,unit,target,position};day.quran={unit,target,read,round:q.round};return true;
 });
 const form=$('#dialogForm');const update=()=>{const u=M.UNITS[form.elements.unit.value];for(const name of ['target','position','read'])form.elements[name].max=u.total;$('#unitHint').textContent=u.note+' — الموضع هو عدد الوحدات المكتملة.'};update();
 form.elements.unit.addEventListener('change',()=>{if(form.elements.unit.value===oldUnit){form.elements.target.value=q.target;form.elements.position.value=q.position;form.elements.read.value=day.quran.read}else{for(const name of ['target','position','read'])form.elements[name].value=''}update()});
}
function editHabit(id){
 const h=state.habits.find(x=>x.id===id);
 openDialog(h?'تعديل العادة':'عادة جديدة',f('اسم العادة','name','text',h?.name||'','maxlength="100" required placeholder="مثلاً: قراءة ١٠ دقائق"')+(h?'<button type="button" class="danger wide" data-action="archive-habit" data-id="'+esc(id)+'">حذف العادة من اليوم</button>':''),fd=>{
 const name=fd.get('name').trim();if(!name||name.length>100)throw Error('اكتبي اسمًا مناسبًا للعادة.');
 if(h)h.name=name;else state.habits.push({id:M.uid(),name,created:today(),archived:null});return true;
 });
}
function locationDialog(){
 const loc=state.location;
 openDialog('موقع مواقيت الصلاة',`${f('المدينة (بالإنجليزية)','city','text',loc.city||'Alexandria','maxlength="80" required')}${f('الدولة (بالإنجليزية)','country','text',loc.country||'Egypt','maxlength="80" required')}<button type="button" class="secondary wide" data-action="geo">استخدام موقعي الحالي</button><p class="helper">سيطلب الهاتف إذنك للوصول للموقع. نرسل إحداثيات تقريبية فقط إلى AlAdhan لحساب المواقيت؛ لا نرسل سجلّك. يمكنك اختيار مدينة بدل الموقع الدقيق.</p><button type="button" class="text-button" data-action="reset-location">العودة إلى الإسكندرية</button>`,fd=>{
 const city=fd.get('city').trim(),country=fd.get('country').trim();if(!city||!country)throw Error('المدينة والدولة مطلوبتان.');
 state.location={mode:'city',city,country,label:city.toLowerCase()==='alexandria'&&country.toLowerCase()==='egypt'?'الإسكندرية، مصر':city+'، '+country};setTimeout(()=>loadPrayer(true),0);return true;
 });
}
async function restore(file){try{if(file.size>5*1024*1024)throw Error('الملف أكبر من الحد المسموح.');const s=M.migrate(JSON.parse(await file.text()));if(!M.validate(s))throw Error('الملف ليس نسخة صالحة من خطوة.');
 confirmDialog('استرجاع البيانات','سيتم استبدال بياناتك الحالية بهذه النسخة. يفضل تصدير نسخة منها أولًا. هل تريدين المتابعة؟',()=>{state=s;date=today();setTimeout(()=>loadPrayer(true),0);notice('تم استرجاع النسخة.');return true},'استرجاع');
 }catch(e){notice(e.message||'تعذر قراءة النسخة.')} }
function exportState(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='khatwa-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);notice('تم تجهيز نسخة احتياطية للتحميل.')}
function goDate(next){if(!M.validDate(next)||next>today())return;date=next;loadPrayer()}
function setTab(t){tab=t;render(false)}
function act(action,el){
 switch(action){
 case 'close':closeDialog();return;
 case 'prev':goDate(M.shift(date,-1));return;
 case 'next':goDate(M.shift(date,1));return;
 case 'today':goDate(today());return;
 case 'pick-date':openDialog('اختيار اليوم',f('التاريخ','date','date',date,`max="${today()}" required`),fd=>{const k=fd.get('date');if(!M.validDate(k)||k>today())throw Error('اختاري يومًا سابقًا أو اليوم.');setTimeout(()=>goDate(k),0);return true});return;
 case 'profile':profileDialog();return;
 case 'hijri-adjust':hijriDialog();return;
 case 'goto-calendar':calDate=date;setTab('calendar');return;
 case 'goto-duas':setTab('duas');return;
 case 'cal-mode':calMode=el.dataset.mode;render();return;
 case 'cal-select':calDate=el.dataset.date;render();return;
 case 'cal-prev':calDate=M.shift(C.grid(calDate,calMode,offset()).first,-1);render();return;
 case 'cal-next':calDate=M.shift(C.grid(calDate,calMode,offset()).last,1);render();return;
 case 'cal-today':calDate=today();render();return;
 case 'cal-open-day':date=calDate;setTab('today');loadPrayer();return;
 case 'fast-log':{const k=el.dataset.date;if(!M.validDate(k)||k>today())return;const day=M.day(state,k);if(!day.fasting&&eventIds(k).some(id=>C.info[id].kind==='no-fast'))return;day.fasting=!day.fasting;commit();return}
 case 'add-dua':editDua(null);return;
 case 'edit-dua':editDua(el.dataset.id);return;
 case 'delete-dua':{const id=el.dataset.id;closeDialog();confirmDialog('حذف الدعاء','هل تريدين حذف هذا الدعاء من قائمتك؟',()=>{state.duas=state.duas.filter(x=>x.id!==id);return true},'حذف');return}
 case 'goto-quran':setTab('quran');return;
 case 'goto-habits':setTab('habits');return;
 case 'toggle-prayer':if(M.togglePrayer(d(),date,el.dataset.id))commit();return;
 case 'friday-mode':if(M.isFriday(date)){M.setFridayMode(d(),date,el.dataset.mode);commit()}return;
 case 'toggle-habit':if(M.habitsFor(state,date).some(h=>h.id===el.dataset.id)){d().habits[el.dataset.id]=!d().habits[el.dataset.id];commit()}return;
 case 'exempt':exemptionDialog();return;
 case 'q-add':M.setReading(state,date,Math.min(d().quran.read+1,M.UNITS[d().quran.unit].total));commit();return;
 case 'q-reading':openDialog('مقدار قراءة اليوم',f('إجمالي ما قرأتِه في هذا اليوم ('+M.UNITS[d().quran.unit].plural+')','read','number',d().quran.read,`min="0" max="${M.UNITS[d().quran.unit].total}" required step="1"`),fd=>{M.setReading(state,date,Number(fd.get('read')));return true});return;
 case 'q-settings':qSettings();return;
 case 'new-round':confirmDialog('بداية ختمة جديدة','سيتم إعادة موضع الختمة إلى صفر، مع الحفاظ على سجلات الأيام السابقة. ورد اليوم سيظل محفوظًا.',()=>{state.quran.position=0;state.quran.round++;const td=M.day(state,today());td.quran.round=state.quran.round;td.quran.roundStartRead=td.quran.read;return true});return;
 case 'add-habit':if(isToday())editHabit(null);return;
 case 'edit-habit':if(isToday())editHabit(el.dataset.id);return;
 case 'archive-habit':{const h=state.habits.find(x=>x.id===el.dataset.id);if(!h)return;closeDialog();confirmDialog('حذف العادة','لن تظهر هذه العادة ابتداءً من اليوم، لكن تسجيلاتها السابقة ستظل محفوظة.',()=>{h.archived=today();return true},'حذف');return}
 case 'refresh-prayer':loadPrayer(true);return;
 case 'location':locationDialog();return;
 case 'reset-location':closeDialog();state.location=M.fresh().location;commit();loadPrayer(true);return;
 case 'geo':if(!navigator.geolocation){$('#dialogError').textContent='الموقع غير متاح على هذا المتصفح.';return}
   $('#dialogError').textContent='في انتظار إذن الموقع…';navigator.geolocation.getCurrentPosition(pos=>{if(!$('#dialog').open||$('#dialogTitle').textContent!=='موقع مواقيت الصلاة')return;state.location={mode:'coords',lat:Math.round(pos.coords.latitude*1000)/1000,lon:Math.round(pos.coords.longitude*1000)/1000,label:'موقعي الحالي (تقريبي)'};closeDialog();commit();loadPrayer(true)},()=>{if($('#dialog').open)$('#dialogError').textContent='لم نتمكن من تحديد موقعك. استخدمي المدينة بدلًا منه.'},{enableHighAccuracy:false,timeout:10000,maximumAge:600000});return;
 case 'theme-mode':openDialog('مظهر التطبيق',`<label class="field">اختيار المظهر<select name="theme">${[['system','حسب الجهاز'],['light','فاتح'],['dark','ليلي']].map(([v,l])=>`<option value="${v}" ${state.theme===v?'selected':''}>${l}</option>`).join('')}</select></label>`,fd=>{state.theme=fd.get('theme');return true});return;
 case 'logout':if(confirm('تسجيل الخروج من الحساب؟ سيبقى سجلك محفوظًا على هذا الجهاز.'))window.KhatwaAuth.signOut().catch(err=>notice(err.message));return;
 case 'export':exportState();return;
 case 'import':$('#importFile').click();return;
 case 'install':if(installEvent){installEvent.prompt();installEvent=null}else notice('من قائمة Chrome ⋮ اختاري تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية.');return;
 }
}
document.addEventListener('click',e=>{const btn=e.target.closest('button');if(!btn||btn.disabled)return;if(btn.dataset.tab)setTab(btn.dataset.tab);else if(btn.dataset.action)act(btn.dataset.action,btn)});
$('#themeButton').addEventListener('click',()=>{state.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';commit()});
$('#dialogForm').addEventListener('submit',e=>{e.preventDefault();try{if(dialogHandler?.(new FormData(e.currentTarget))){closeDialog();commit()}}catch(err){$('#dialogError').textContent=err.message||'تحققي من البيانات.'}});
$('#dialog').addEventListener('cancel',()=>{dialogHandler=null});
$('#importFile').addEventListener('change',e=>{const file=e.target.files[0];if(file)restore(file);e.target.value=''});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',applyTheme);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
window.addEventListener('appinstalled',()=>notice('تم تثبيت خطوة.'));
function rollover(){const now=today();if(currentDay!==now){if(date===currentDay){date=now;loadPrayer()}currentDay=now}else if(tab==='today'&&!$('#dialog').open&&renderedClock!==String(P.next(prayerEntry,date))+':'+P.afterMaghrib(prayerEntry,date))render()}
setInterval(rollover,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)rollover()});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
render(false);loadPrayer();
fetch('./data/content.json?v=4').then(r=>r.ok?r.json():Promise.reject()).then(data=>{religiousContent=data.duas||[];if(tab==='duas')render()}).catch(()=>{});
})();
