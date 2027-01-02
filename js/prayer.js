'use strict';
/* AlAdhan: method=5, Egyptian General Authority of Survey. No invented fallback. */
window.KhatwaPrayer=(()=>{
  const CACHE='khatwa-prayer-cache-v1', names=['Fajr','Sunrise','Dhuhr','Asr','Maghrib','Isha'];
  const key=(loc,date)=>JSON.stringify([loc.mode,loc.city,loc.country,loc.lat,loc.lon,date]);
  function read(){try{return JSON.parse(localStorage.getItem(CACHE)||'{}')||{}}catch{return {}}}
  function cached(loc,date){const x=read()[key(loc,date)];return valid(x)?x:null}
  function valid(x){return x&&typeof x.zone==='string'&&names.every(n=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x.times?.[n]))}
  async function fetchTimes(loc,date){
    const path=date.split('-').reverse().join('-');
    const params=new URLSearchParams({method:'5',school:'0'});
    if(loc.mode==='coords'){params.set('latitude',loc.lat);params.set('longitude',loc.lon)}
    else{params.set('city',loc.city);params.set('country',loc.country)}
    const endpoint=loc.mode==='coords'?'timings':'timingsByCity';
    const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),12000);
    try{
      const response=await fetch(`https://api.aladhan.com/v1/${endpoint}/${path}?${params}`,{signal:ctrl.signal,referrerPolicy:'no-referrer'});
      if(!response.ok)throw Error('network');const json=await response.json();
      if(json.code!==200||!json.data?.timings)throw Error('result');
      const times=Object.fromEntries(names.map(n=>[n,String(json.data.timings[n]).match(/^\d{2}:\d{2}/)?.[0]||'']));
      const entry={times,zone:json.data.meta?.timezone||'Africa/Cairo',saved:Date.now()};
      if(!valid(entry))throw Error('invalid');try{const c=read();c[key(loc,date)]=entry;const recent=Object.entries(c).sort((a,b)=>b[1].saved-a[1].saved).slice(0,60);localStorage.setItem(CACHE,JSON.stringify(Object.fromEntries(recent)))}catch{}
      return entry;
    }finally{clearTimeout(timeout)}
  }
  function localClock(entry,now=new Date()){
    if(!entry)return null;
    try{
      const parts=new Intl.DateTimeFormat('en-CA',{timeZone:entry.zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
      const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
      return {day:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};
    }catch{return null}
  }
  function next(entry,date,now=new Date()){
    const clock=localClock(entry,now);
    if(!clock||clock.day!==date)return null;
    return names.filter(n=>n!=='Sunrise').find(n=>entry.times[n]>clock.time)||null;
  }
  function afterMaghrib(entry,date,now=new Date()){
    const clock=localClock(entry,now);
    return !!clock&&clock.day===date&&clock.time>=entry.times.Maghrib;
  }
  return {cached,fetchTimes,next,afterMaghrib};
})();
