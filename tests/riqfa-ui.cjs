const {chromium}=require('playwright'),assert=require('node:assert/strict');
const url='http://127.0.0.1:8765/';
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const c=await browser.newContext({viewport:{width:360,height:800},isMobile:true,serviceWorkers:'block'});
 const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url);await p.locator('#googleLogin').waitFor({state:'visible'});
 assert.equal(await p.locator('#appShell').isVisible(),false);
 assert.equal(await p.locator('#mainNav').isVisible(),false);
 await c.route('**/vendor/supabase-2.121.0.js',route=>route.fulfill({contentType:'application/javascript',body:`
 window.supabase={createClient(){let on=()=>{};let session=()=>{let id=localStorage.getItem('test-account');return id?{user:{id,is_anonymous:false},expires_at:Math.floor(Date.now()/1000)+3600}:null};
 const names={};let invites=[];return {auth:{
 getSession:async()=>({data:{session:session()}}),getUser:async()=>({data:{user:session()?.user}}),
 onAuthStateChange(fn){on=fn},signInWithOAuth:async()=>({}),
 signOut:async()=>{localStorage.removeItem('test-account');on('SIGNED_OUT',null);return {}}
 },rpc:async(name,args)=>{
 const id=session()?.user.id;if(!id)throw Error('missing session');
 if(name==='riqfa_set_profile')names[id]=args.p_name;
 if(name==='riqfa_make_invite')invites.push({code:'99999999-9999-4999-8999-999999999999',group_id:null,expires_at:'2027-01-03T00:00:00Z'});
 if(name==='riqfa_network')return {data:{profile_name:names[id]||null,friends:[],groups:[],invites}};
 return {data:true};}}}};
 `}));
 await p.evaluate(({id})=>{const old=window.KhatwaModel.fresh();old.profile.name='آلاء';old.days[window.KhatwaModel.dateKey()]={prayers:{'fajr-f':true},habits:{},exempt:false,quran:{unit:'pages',target:5,read:0,round:1}};localStorage.setItem('khatwa-v1',JSON.stringify(old));localStorage.setItem('test-account',id)},{id:ids[0]});
 await p.reload();await p.locator('#legacyImport').waitFor({state:'visible'});assert.equal(await p.locator('#appShell').isVisible(),false);
 await p.locator('#legacyImport').click();await p.locator('[data-id=fajr-f]').waitFor();
 assert.equal(await p.locator('[data-id=fajr-f]').getAttribute('aria-checked'),'true');
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await p.locator('[data-tab=riqfa]').click();await p.locator('[data-rq-form=profile]').waitFor();
 await p.locator('[data-rq-form=profile] input').fill('آلاء');await p.locator('[data-rq-form=profile] button').click();
 await p.locator('[data-rq=friend-invite]').click();await p.locator('.rq-code').waitFor();
 assert.equal(await p.locator('.rq-code').inputValue(),'99999999-9999-4999-8999-999999999999');
 await p.locator('[data-tab=settings]').click();p.once('dialog',d=>d.accept());
 await p.locator('[data-action=logout]').click();await p.locator('#googleLogin').waitFor();assert.equal(await p.locator('#appShell').isVisible(),false);
 await p.evaluate(id=>localStorage.setItem('test-account',id),ids[1]);await p.reload();await p.locator('[data-id=fajr-f]').waitFor();
 assert.equal(await p.locator('#legacyImport').isVisible(),false);
 assert.equal(await p.locator('[data-id=fajr-f]').getAttribute('aria-checked'),'false');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('khatwa-v1')).profile.name),'آلاء');
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS: real SDK logged-out gate; mocked verified session, explicit migration, social profile/invite UI, logout, second-account isolation, mobile layout.');
})().catch(e=>{console.error(e);process.exit(1)});
