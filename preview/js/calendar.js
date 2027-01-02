'use strict';
window.KhatwaCalendar=(()=>{
 const M=window.KhatwaModel,D=window.KhatwaCalendarData;
 const fmt=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{year:'numeric',month:'numeric',day:'numeric'});
 const available=fmt.resolvedOptions().calendar==='islamic-umalqura';
 function parts(k,offset=0){if(!available)return null;const p=Object.fromEntries(fmt.formatToParts(M.parseDate(M.shift(k,offset))).map(x=>[x.type,x.value]));const h={year:+p.year,month:+p.month,day:+p.day};return h.month>=1&&h.month<=12&&h.day>=1&&h.day<=30?h:null}
 function events(k,offset=0){
 const h=parts(k,offset),w=M.parseDate(k).getDay();if(!h)return w===5?['friday']:[];
 const {month:m,day:d}=h,ids=[];
 let prohibited=m===10&&d===1||m===12&&d>=10&&d<=13;
 if([1,7,11,12].includes(m))ids.push('sacred');
 if(m===1)ids.push('muharram');if(m===8)ids.push('shaaban');
 if(m===9){ids.push('ramadan');if(d===20)ids.push('lastTenStart');else if(d>=21)ids.push('lastTen')}
 if(m===10&&d>1)ids.push('shawwal');if(m===12&&d<=10)ids.push('firstTen');
 if(m===1&&d===9)ids.push('tasua');if(m===1&&d===10)ids.push('ashura');if(m===12&&d===9)ids.push('arafa');
 if(m===10&&d===1)ids.push('fitr');if(m===12&&d===10)ids.push('adha');if(m===12&&d>=11&&d<=13)ids.push('tashriq');
 if(!prohibited&&m!==9&&d>=13&&d<=15)ids.push('white');
 if(!prohibited&&m!==9&&(w===1||w===4))ids.push('weekly');
 if(w===5)ids.push('friday');
 return ids;
 }
 function grid(k,mode,offset){
 let first=k;
 if(mode==='hijri'&&parts(k,offset)){const h=parts(k,offset);first=M.shift(k,-(h.day-1))}
 else{const d=M.parseDate(k);d.setDate(1);first=M.dateKey(d);mode='gregorian'}
 const firstH=parts(first,offset),firstG=M.parseDate(first),days=[];
 for(let i=0;i<32;i++){const key=M.shift(first,i),h=parts(key,offset),g=M.parseDate(key);if(i>0&&(mode==='hijri'?(h?.month!==firstH?.month||h?.year!==firstH?.year):g.getMonth()!==firstG.getMonth()))break;days.push(key)}
 return {days,first,last:days.at(-1),blanks:(M.parseDate(first).getDay()+1)%7};
 }
 function kind(ids){for(const k of ['no-fast','required','fast','virtue','season'])if(ids.some(id=>D.events[id]?.kind===k&&id!=='sacred'&&id!=='friday'))return k;return ''}
 return {parts,events,grid,kind,months:D.months,info:D.events,available};
})();
