'use strict';
window.KhatwaRiqfa=(()=>{
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const btn=(action,label,id='',extra='')=>`<button type="button" class="secondary" data-rq="${action}" data-id="${esc(id)}" ${extra}>${label}</button>`;
  async function rpc(name,args={}){
    const {data,error}=await window.KhatwaAuth.client.rpc('riqfa_'+name,args);
    if(error)throw error;
    return data;
  }
  function mount(node){
    if(!node)return;let busy=false, network=null;
    const message=(msg)=>{const el=node.querySelector('[data-rq-status]');if(el)el.textContent=msg};
    function paint(){
      if(!node.isConnected)return;
      const profile=network?.profile_name;
      const groups=network?.groups||[],friends=network?.friends||[],invites=network?.invites||[];
      node.innerHTML=`<article class="panel riqfa-intro"><h3>صحبة على الخير</h3><p>أضيفي صديقاتكِ بدعوة خاصة. لا تُشارك الصلاة أو القرآن أو الأدعية الشخصية مع أي أحد تلقائيًا.</p><p class="helper" data-rq-status role="status"></p></article>
        <article class="panel"><h3>اسمك في رفقة</h3><form data-rq-form="profile"><label class="field">اسم العرض للصديقات وأعضاء المجموعات<input name="name" maxlength="60" value="${esc(profile||'')}" required placeholder="مثلاً: آلاء"></label><button class="primary wide">حفظ الاسم</button></form><p class="helper">لا يظهر بريدك الإلكتروني للآخرين.</p></article>`+
        (!profile?`<p class="helper">احفظي اسم العرض أولًا لفتح الدعوات والمجموعات.</p>`:
        `<article class="panel"><div class="row"><h3>صديقاتي</h3>${btn('friend-invite','دعوة صديقة')}</div>
          ${friends.length?friends.map(f=>`<div class="row settings-item"><b>${esc(f.name)}</b>${btn('remove-friend','إزالة',f.id)}</div>`).join(''):'<p class="helper">لسه ما أضفتِش صديقات. أرسلي دعوة لصديقة.</p>'}</article>
        <article class="panel"><h3>قبول دعوة</h3><form data-rq-form="redeem"><label class="field">كود الدعوة<input name="code" required maxlength="36" dir="ltr" autocomplete="off" placeholder="الصقي الكود هنا"></label><button class="primary wide">قبول الدعوة</button></form></article>
        <article class="panel"><h3>مجموعاتي</h3><form data-rq-form="group"><label class="field">اسم المجموعة<input name="name" maxlength="80" required placeholder="مثلاً: صحبة الخير"></label><button class="primary wide">إنشاء مجموعة</button></form>
        ${groups.map(g=>`<div class="rq-group"><div class="row"><b>${esc(g.name)}</b>${g.owner?btn('group-invite','دعوة عضو',g.id):btn('leave-group','مغادرة',g.id)}</div><p class="helper">${g.members.length} عضو</p>
          ${g.members.map(m=>`<div class="row settings-item"><span>${esc(m.name)}${m.owner?' · المالكة':''}</span>${g.owner&&!m.owner?btn('remove-member','إزالة',m.id,`data-group="${esc(g.id)}"`):''}</div>`).join('')}</div>`).join('')}</article>
        <article class="panel"><h3>الدعوات الخاصة بي</h3><p class="helper">الكود صالح لمدة ٤٨ ساعة ولمرة واحدة. أرسليه فقط للشخص الذي تختارينه.</p>
        ${invites.length?invites.map(i=>`<div class="rq-invite"><b>${i.group_id?'دعوة مجموعة: '+esc(groups.find(g=>g.id===i.group_id)?.name||''):'دعوة صداقة'}</b><input class="rq-code" dir="ltr" readonly value="${esc(i.code)}" aria-label="كود الدعوة"><div class="buttons">${btn('copy','نسخ الكود',i.code)}${btn('revoke','إلغاء الدعوة',i.code)}</div></div>`).join(''):'<p class="helper">لا توجد دعوات نشطة.</p>'}</article>`);
    }
    async function refresh(){
      if(!navigator.onLine){node.innerHTML='<article class="panel"><h3>رفقة تحتاج الإنترنت</h3><p>سجلك الشخصي متاح من التبويبات الأخرى عند توفر جلسة محلية صالحة.</p></article>';return}
      try{network=await rpc('network');paint()}catch{if(node.isConnected)node.innerHTML='<article class="panel"><h3>تعذر الاتصال برفقة</h3><p>حاولي مرة أخرى.</p><button type="button" class="secondary" data-rq="refresh">إعادة المحاولة</button></article>'}
    }
    async function operation(fn,done){
      if(busy)return;busy=true;node.querySelectorAll('button').forEach(b=>b.disabled=true);
      message('جاري التنفيذ…');
      try{await fn();await refresh();message(done)}catch{message('لم تنجح العملية. تحققي من الكود والاتصال والصلاحية، ثم حاولي مجددًا.')}
      finally{busy=false;node.querySelectorAll('button').forEach(b=>b.disabled=false)}
    }
    node.addEventListener('submit',e=>{
      const form=e.target.closest('[data-rq-form]');if(!form)return;e.preventDefault();
      const data=new FormData(form),name=String(data.get('name')||'').trim(),code=String(data.get('code')||'').trim();
      if(form.dataset.rqForm==='profile'&&name)operation(()=>rpc('set_profile',{p_name:name}),'تم حفظ اسم العرض.');
      if(form.dataset.rqForm==='group'&&name)operation(()=>rpc('create_group',{p_name:name}),'تم إنشاء المجموعة.');
      if(form.dataset.rqForm==='redeem'){
        if(!uuid.test(code)){message('اكتبي كود الدعوة كاملًا.');return}
        operation(()=>rpc('redeem_invite',{p_code:code}),'تم قبول الدعوة.');
      }
    });
    node.addEventListener('click',e=>{
      const b=e.target.closest('[data-rq]');if(!b||b.disabled)return;const id=b.dataset.id;
      switch(b.dataset.rq){
        case 'refresh':refresh();break;
        case 'friend-invite':operation(()=>rpc('make_invite',{}),'تم إنشاء دعوة خاصة. انسخي الكود أدناه.');break;
        case 'group-invite':operation(()=>rpc('make_invite',{p_group_id:id}),'تم إنشاء دعوة المجموعة.');break;
        case 'copy':if(!navigator.clipboard){message('اختاري الكود من الحقل وانسخيه يدويًا.');break}navigator.clipboard.writeText(id).then(()=>message('تم نسخ الكود.'),()=>message('اختاري الكود من الحقل وانسخيه يدويًا.'));break;
        case 'revoke':if(confirm('إلغاء هذه الدعوة؟'))operation(()=>rpc('revoke_invite',{p_code:id}),'تم إلغاء الدعوة.');break;
        case 'remove-friend':if(confirm('إزالة الصديقة من رفقة؟'))operation(()=>rpc('remove_friend',{p_friend_id:id}),'تمت إزالة الصديقة.');break;
        case 'leave-group':if(confirm('مغادرة المجموعة؟'))operation(()=>rpc('leave_group',{p_group_id:id}),'تمت المغادرة.');break;
        case 'remove-member':if(confirm('إزالة العضو من المجموعة؟'))operation(()=>rpc('remove_member',{p_group_id:b.dataset.group,p_user_id:id}),'تمت إزالة العضو.');break;
      }
    });
    node.innerHTML='<article class="panel"><p role="status">جاري تحميل رفقة…</p></article>';refresh();
  }
  return {mount};
})();
