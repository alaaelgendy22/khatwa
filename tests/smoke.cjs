/* Run with a local server at 127.0.0.1:8765 and Playwright installed. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,serviceWorkers:'allow',acceptDownloads:true,timezoneId:'Africa/Cairo'});
 await context.addInitScript(()=>{
   const user={id:'11111111-1111-4111-8111-111111111111',is_anonymous:false};
   const mock={createClient:()=>({auth:{getSession:async()=>({data:{session:{user,expires_at:Math.floor(Date.now()/1000)+3600}}}),getUser:async()=>({data:{user}}),onAuthStateChange:()=>{},signInWithOAuth:async()=>({})}})};
   Object.defineProperty(window,'supabase',{configurable:true,get:()=>mock,set:()=>{}});
 });
 const page=await context.newPage(); const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let apiCalls=0;
 await context.route('https://api.aladhan.com/**',route=>{
   apiCalls++;assert.equal(new URL(route.request().url()).searchParams.get('method'),'5');
   return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({code:200,data:{timings:{Fajr:'05:25',Sunrise:'06:55',Dhuhr:'12:05',Asr:'15:00',Maghrib:'17:10',Isha:'18:36'},meta:{timezone:'Africa/Cairo'}}})});
 });
 await page.goto('http://127.0.0.1:8765/');await page.waitForFunction(()=>document.querySelector('.time')?.textContent!=='—');
 assert.equal(await page.locator('[data-action=toggle-prayer]').count(),15);
 await page.locator('[data-id=fajr-f]').click();assert.equal(await page.locator('[data-id=fajr-f]').getAttribute('aria-checked'),'true');
 const before=await page.locator('.ring').getAttribute('aria-label');
 await page.locator('[data-id=witr]').click();assert.equal(await page.locator('.ring').getAttribute('aria-label'),before);
 await page.locator('[data-action=q-add]').click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('khatwa-v1:account:11111111-1111-4111-8111-111111111111')).quran.position===1);
 await page.locator('[data-action=add-habit]').click();await page.locator('[name=name]').fill('قراءة كتاب');await page.locator('#dialogSave').click();
 await page.locator('[data-action=toggle-habit]').click();assert.equal(await page.locator('[data-action=toggle-habit]').getAttribute('aria-checked'),'true');
 await page.reload();await page.waitForSelector('[data-id=fajr-f]');assert.equal(await page.locator('[data-id=fajr-f]').getAttribute('aria-checked'),'true');
 await page.locator('[data-action=edit-habit]').click();await page.locator('[name=name]').fill('قراءة عشر دقائق');await page.locator('#dialogSave').click();assert.equal(await page.locator('[data-action=toggle-habit]').innerText().then(x=>x.includes('قراءة عشر دقائق')),true);
 await page.locator('[data-action=exempt]').click();await page.locator('[name=excused][value=Fajr]').check();await page.locator('#dialogSave').click();assert.equal(await page.locator('[data-id=fajr-f]').isDisabled(),true);
 await page.locator('[data-action=exempt]').click();await page.locator('[name=excused][value=Fajr]').uncheck();await page.locator('#dialogSave').click();assert.equal(await page.locator('[data-id=fajr-f]').isDisabled(),false);
 await page.locator('[data-tab=quran]').click();await page.locator('[data-action=q-settings]').click();await page.locator('[name=unit]').selectOption('verses');await page.locator('[name=target]').fill('20');await page.locator('[name=position]').fill('100');await page.locator('[name=read]').fill('5');await page.locator('#dialogSave').click();
 await page.locator('[data-action=q-add]').click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('khatwa-v1:account:11111111-1111-4111-8111-111111111111')).quran.position),101);
 await page.locator('[data-action=prev]').click();await page.locator('[data-action=q-add]').click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('khatwa-v1:account:11111111-1111-4111-8111-111111111111')).quran.position),101);
 await page.locator('[data-action=today]').click();
 await page.locator('[data-action=new-round]').click();await page.locator('#dialogSave').click();await page.locator('[data-action=q-add]').click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('khatwa-v1:account:11111111-1111-4111-8111-111111111111')).quran.position),1);
 await page.locator('[data-action=q-reading]').click();await page.locator('[name=read]').fill('0');await page.locator('#dialogSave').click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('khatwa-v1:account:11111111-1111-4111-8111-111111111111')).quran.position),0);
 await page.locator('[data-tab=settings]').click();let downloadPromise=page.waitForEvent('download');await page.locator('[data-action=export]').click();const download=await downloadPromise;assert.match(download.suggestedFilename(),/^khatwa-backup-/);const backup=await download.path();
 await page.locator('#themeButton').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 await page.locator('#importFile').setInputFiles(backup);await page.locator('#dialogSave').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 await page.locator('[data-tab=today]').click();await page.locator('[data-action=edit-habit]').click();await page.locator('[data-action=archive-habit]').click();await page.locator('#dialogSave').click();assert.equal(await page.locator('[data-action=toggle-habit]').count(),0);
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.reload();await page.waitForSelector('[data-id=fajr-f]');assert.equal(await page.locator('[data-id=fajr-f]').getAttribute('aria-checked'),'true');await page.locator('[data-id=fajr-f]').click();assert.equal(await page.locator('[data-id=fajr-f]').getAttribute('aria-checked'),'false');
 await context.setOffline(false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.setViewportSize({width:320,height:700});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);assert.ok(apiCalls>0);
 console.log('PASS: 15 prayer items, optional excluded, Quran unit/goal/bookmark, past reading, new round, habit CRUD, backup/restore, theme, offline, viewport, no JS errors.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
