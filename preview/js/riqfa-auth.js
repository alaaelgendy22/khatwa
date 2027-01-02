'use strict';
(() => {
  const $=id=>document.getElementById(id), gate=$('authGate'), shell=$('appShell'), nav=$('mainNav');
  const VERIFIED='khatwa-riqfa-verified', config=window.KhatwaConfig, M=window.KhatwaModel;
  const status=$('authStatus'), login=$('googleLogin'), migration=$('legacyChoice');
  let client, activeUser=null, started=false;
  function lock(message, showLogin=false) {
    shell.hidden=true;nav.hidden=true;gate.hidden=false;
    login.hidden=!showLogin; migration.hidden=true;status.textContent=message;
  }
  function localVerified(id) { try{return localStorage.getItem(VERIFIED)===id}catch{return false} }
  function remember(id){ try{localStorage.setItem(VERIFIED,id)}catch{} }
  function forget(){try{localStorage.removeItem(VERIFIED)}catch{}}
  function openApp(){
    if(started)return;started=true;
    gate.hidden=true;shell.hidden=false;nav.hidden=false;
    const script=document.createElement('script');script.src='./js/app.js?v=4';
    script.onerror=()=>{lock('تعذر تحميل التطبيق. اتصلي بالإنترنت وأعيدي المحاولة.');};
    document.body.append(script);
  }
  async function signOut() {
    if(!client||!activeUser)return;
    if(!navigator.onLine)throw Error('اتصلي بالإنترنت لتسجيل الخروج بأمان.');
    const {error}=await client.auth.signOut({scope:'local'});
    if(error)throw Error('تعذّر تسجيل الخروج. حاولي مرة أخرى.');
    forget();lock('تم تسجيل الخروج.',true);location.reload();
  }
  function valid(session){return session?.user?.id && session.user.is_anonymous!==true}
  async function start() {
    if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
    if(!window.supabase?.createClient||!config?.publishableKey){lock('تعذّر تحميل خدمة الحسابات. حدّثي الصفحة عند توفر الإنترنت.');return}
    client=window.supabase.createClient(config.url,config.publishableKey,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const next=new URL(location.href);
    if(next.searchParams.has('error')||next.searchParams.has('error_description')){
      history.replaceState(null,'',new URL('./',location.href));lock('لم يكتمل تسجيل الدخول. يمكنك المحاولة مرة أخرى.',true);
    }
    login.addEventListener('click',async()=>{
      if(!navigator.onLine){status.textContent='تسجيل الدخول يحتاج إلى الإنترنت.';return}
      login.disabled=true;status.textContent='جاري فتح صفحة جوجل…';
      try{
        const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:new URL('./',location.href).href}});
        if(error)throw error;
      }catch{status.textContent='لم نتمكن من فتح تسجيل الدخول. حاولي مرة أخرى.';login.disabled=false}
    });
    client.auth.onAuthStateChange((event,session)=>{
      // Do not call Auth methods from inside this callback.
      if(activeUser&&(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==activeUser.id))){
        forget();lock('تغير الحساب. جاري تحديث الصفحة…');setTimeout(()=>location.reload(),0);
      }
    });
    try{
      const {data,error}=await client.auth.getSession();
      const session=data?.session;
      if(error||!valid(session)){lock('تسجيل الدخول بحسابك يحفظ خصوصيتك ويفتح رفقة.',true);return}
      if(navigator.onLine){
        const userResult=await client.auth.getUser();
        if(userResult.error||!userResult.data?.user||userResult.data.user.id!==session.user.id||userResult.data.user.is_anonymous===true){
          lock('تعذر التحقق من الحساب. أعيدي تسجيل الدخول.',true);return;
        }
        activeUser=userResult.data.user;remember(activeUser.id);
      }else{
        if(!localVerified(session.user.id)||!session.expires_at||session.expires_at*1000<=Date.now()){
          lock('اتصلي بالإنترنت للتحقق من حسابك أولًا.',true);return;
        }
        activeUser=session.user;
      }
      M.scopeAccount(activeUser.id);
      window.KhatwaAuth=Object.freeze({client,user:activeUser,signOut});
      if(M.legacyAvailable()){
        lock('وجدنا سجل خطوة السابق على هذا الجهاز.');
        migration.hidden=false;
        $('legacyImport').onclick=async()=>{
          $('legacyImport').disabled=true;$('legacySkip').disabled=true;
          try{await M.claimLegacy();openApp()}catch(err){status.textContent=err.message;$('legacyImport').disabled=false;$('legacySkip').disabled=false}
        };
        $('legacySkip').onclick=openApp;
      }else openApp();
    }catch{lock('تعذر التحقق من الحساب. تحققي من الإنترنت وحاولي مرة أخرى.',true)}
  }
  start();
})();
