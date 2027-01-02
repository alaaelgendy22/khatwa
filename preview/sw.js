'use strict';
const CACHE='khatwa-preview-shell-v4';
const ASSETS=['./','./index.html','./style.css?v=4','./js/model.js?v=4','./js/prayer.js?v=4','./data/prayer-guide.js?v=4','./data/calendar.js?v=4','./js/calendar.js?v=4','./js/app.js?v=4','./vendor/supabase-2.121.0.js','./js/riqfa-config.js?v=4','./js/riqfa-auth.js?v=4','./js/riqfa.js?v=4','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./data/content.json?v=4'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('khatwa-preview-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==self.location.origin||!r.url.startsWith(self.registration.scope))return;
  if(r.mode==='navigate'){e.respondWith(fetch(r).catch(()=>caches.match('./index.html')));return}
  e.respondWith(caches.match(r).then(c=>c||fetch(r)));
});
