(()=>{
 'use strict';
 const config=window.DUMP_CLOUD,runtime=window.DumpRuntime;
 if(!config?.enabled||runtime.mode!=='workspace'||runtime.entryPreview)return;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let client,session=null,current=null,ready=false,timer,polling=false,lastRevision=-1,urls={},authBusy=false,route='login',needsConsent=false,deleting=false,deletingRequest=false,profileName='',spaceMode='';
 const pending=new Map(),params=new URLSearchParams(location.search);
 const callbackFailure=window.DumpAuthFeedback.callback(location.href);
 let authFailure=callbackFailure?.feedback||null;
 if(callbackFailure)history.replaceState(null,'',callbackFailure.cleanURL);
 const deleteReturn='dump_auth_return_delete';
 const authReturn=params.has('code')||!!callbackFailure;
 const returningToDelete=authReturn&&sessionStorage.getItem(deleteReturn)==='1';
 if(returningToDelete){
  sessionStorage.removeItem(deleteReturn);
  const url=new URL(location.href);
  url.searchParams.set('deleteAccount','1');
  history.replaceState(null,'',url);
  params.set('deleteAccount','1');
 }
 const deleteRequested=params.has('deleteAccount');
 let invite=params.get('invite')||sessionStorage.getItem('dump_pending_invite')||'';
 if(/^[A-Fa-f0-9]{16}$/.test(invite))sessionStorage.setItem('dump_pending_invite',invite);else invite='';
 const embedded=/(KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(|NAVER\/|Line\/)/i.test(navigator.userAgent);
 let inviteInfo=null,fullSyncAt=0,capacityWarned=false,mediaCapacityWarned=false;
 const retryDelays=[500,1000,2000];
 if(invite){spaceMode='join';document.body.classList.add('invite-flow');}
 const redirect=new URL('index.html',location.href);redirect.search='';redirect.hash='';
 function clearInvite(){
  invite='';inviteInfo=null;spaceMode='';document.body.classList.remove('invite-flow');sessionStorage.removeItem('dump_pending_invite');
  const url=new URL(location.href);url.searchParams.delete('invite');history.replaceState(null,'',url);
 }
 runtime.connection={connected:false,online:false};
 runtime.connectionLabel=()=>!session?'로그인 후 두 사람의 기록을 연결해요':!current?'상대와 연결할 공간을 선택해 주세요':current.partnerSafety?.paused?'새 대화가 중지됐어요 · 기존 기록은 볼 수 있어요':runtime.connection.online?(current.hasPartner?'두 사람의 기록이 연결됐어요':'내 기록 저장 중 · 상대를 초대해 보세요'):'연결을 확인해 주세요 · 입력은 그대로 보관 중';
 runtime.mediaURL=value=>/^media:/.test(value)?urls[value]||'':value;
 const note=()=>{const e=document.querySelector('.chat-local-note');if(e)e.textContent=runtime.connectionLabel();};
 async function api(path,payload,context){
  const {data,error}=await client.auth.getSession();if(error||!data.session)throw Error('다시 로그인해 주세요.');
  if(context&&(data.session.user.id!==context.user||current?.pairId!==context.pair))throw Error('계정이나 공간이 바뀌었어요. 원래 계정에서 다시 보내 주세요.');
  const apiSlug=config.apiSlug==='dump-api-next'?'dump-api-next':'dump-api';
  const response=await fetch(config.url+'/functions/v1/'+apiSlug+'/'+path,{method:payload===undefined?'GET':'POST',headers:{Authorization:'Bearer '+data.session.access_token,apikey:config.publishableKey,...(payload===undefined?{}:{'Content-Type':'application/json'})},body:payload===undefined?undefined:JSON.stringify(payload),cache:'no-store',signal:AbortSignal.timeout(30000)});
  const value=await response.json().catch(()=>null);
  if(!response.ok||!value)throw Object.assign(Error(value?.error||'요청을 처리하지 못했어요. 입력을 유지했으니 다시 시도해 주세요.'),{code:value?.code,status:response.status});
  if(value.needsConsent||value.needsDeletion){needsConsent=!!value.needsConsent;deleting=!!value.needsDeletion;current=null;lastRevision=-1;panel();if(!['session','state'].includes(path))throw Error(deleting?'계정 삭제를 마무리해 주세요.':'이용 안내를 먼저 확인해 주세요.');}return value;
 }
 function accept(view){
  if(view.needsSpace||view.needsConsent||view.needsDeletion)return false;
  if(view.unchanged)return true;
  if(current?.pairId===view.pairId&&view.revision<lastRevision)return true;
  const changed=view.revision!==lastRevision||view.pairId!==current?.pairId||current?.state?.data.today!==view.state.data.today;
  const oldURLs=urls;
  urls=view.mediaURLs||{};fullSyncAt=Date.now();
  if(!changed){
   const replacements=new Map(Object.entries(oldURLs).filter(([ref])=>urls[ref]).map(([ref,old])=>[old,urls[ref]]));
   for(const image of document.querySelectorAll('img[src]')){
    const fresh=replacements.get(image.getAttribute('src'));
    if(fresh&&fresh!==image.getAttribute('src'))image.src=fresh;
   }
  }
  const justConnected=!!current&&!current.hasPartner&&view.hasPartner;
  lastRevision=view.revision;current=view;runtime.connection={connected:true,online:true,pairId:view.pairId,role:view.role,userId:session.user.id,hasPartner:view.hasPartner,mediaUsage:view.mediaUsage,partnerSafety:view.partnerSafety};
  if(changed){window.DumpIntroduction?.remember();runtime.acceptShared(view);document.body.classList.remove('entry-open');}
  if(view.recordBytes>=720000&&!capacityWarned){
   capacityWarned=true;
   window.DumpApp?.toast('이 공간의 기록 용량을 80% 이상 사용했어요. 저장이 막히기 전에 마이에서 문의할 수 있어요.');
  }
  if(view.mediaUsage&&!mediaCapacityWarned&&(view.mediaUsage.bytes>=view.mediaUsage.maxBytes*.8||view.mediaUsage.files>=view.mediaUsage.maxFiles*.8)){
   mediaCapacityWarned=true;window.DumpApp?.toast('사진·음성 공간을 80% 이상 사용했어요. 마이의 설정에서 남은 공간을 확인해 주세요.');
  }
  note();if(justConnected){if(document.querySelector('#sheet:not([hidden]),#viewer:not([hidden]),#dump-introduction'))window.DumpApp?.toast('상대가 덤프에 들어왔어요.');else showConnected();}return true;
 }
 runtime.perform=async(type,payload,options={})=>{
  if(!ready||!session||!current)throw Error('먼저 로그인하고 두 사람의 공간을 연결해 주세요.');
  const user=options.context?.user||session.user.id,pair=options.context?.pair||current.pairId,key=JSON.stringify([user,pair,type,options.opId||payload]);if(!pending.has(key))pending.set(key,options.opId||crypto.randomUUID());
  try{const value=await write('actions',{type,payload,opId:pending.get(key),spaceId:pair},{user,pair});pending.delete(key);if(session?.user.id===user&&current?.pairId===pair)accept(value);return {id:value.id};}
  catch(e){if(e.code==='PAIR_BLOCKED'){try{accept(await api('state',undefined,{user,pair}));}catch{}}else runtime.connection.online=false;note();throw Error(e.name==='TimeoutError'?'응답이 늦어요. 입력은 그대로 두었으니 다시 시도해 주세요.':e.message);}
 };
 async function write(path,payload,context){
  for(let attempt=0;;attempt++){
   try{return await api(path,payload,context);}
   catch(error){
    if(error.code!=='SPACE_BUSY')throw error;
    if(attempt===retryDelays.length)throw Error('저장이 계속 지연되고 있어요. 다시 시도해도 같다면 마이의 개인정보처리방침에 있는 연락처로 문의해 주세요.');
    await new Promise(resolve=>setTimeout(resolve,retryDelays[attempt]));
   }
  }
 }
 async function poll(){
  clearTimeout(timer);
  if(session&&current&&!document.hidden&&!polling){polling=true;try{const canReuse=Date.now()-fullSyncAt<300000&&current.state?.data.today;
    const cursor=canReuse?current.pairId+':'+current.revision+':'+current.state.data.today:'';
    accept(await api(cursor?'state?after='+encodeURIComponent(cursor):'state'));runtime.connection.online=true;}catch{runtime.connection.online=false;}finally{polling=false;note();window.DumpChat?.markRead();}}
  timer=setTimeout(poll,8000);
 }
 function panel(message=''){
  if(document.getElementById('dump-introduction'))return;
  document.getElementById('dump-profile-entry')?.remove();
  const gate=document.createElement('section');gate.id='dump-profile-entry';gate.className='entry-flow cloud-gate'+(!session?' login-gate':'');gate.setAttribute('aria-label','덤프 계정 연결');
  gate.innerHTML=`<div class="cloud-panel"><div class="cloud-top"><div class="entry-brand" aria-hidden="true"></div>${invite?'':'<button class="cloud-about" data-intro="show">덤프 소개</button>'}</div><div class="cloud-content"></div><p class="cloud-status" role="status" aria-live="polite"></p></div>`;
  document.querySelector('.device').append(gate);document.body.classList.add('entry-open');
  for(const id of ['screen','nav'])document.getElementById(id)?.setAttribute('inert','');
  const content=gate.querySelector('.cloud-content'),status=gate.querySelector('[role=status]');status.textContent=message;
  if(!ready){content.innerHTML='<h2>기록을 연결하고 있어요.</h2><p>잠시만 기다려 주세요.</p>';return;}
  if(embedded&&!session){
   const link=new URL(location.href);
   if(invite)link.searchParams.set('invite',invite);
   content.innerHTML='<h2>기본 브라우저에서 열어 주세요.</h2><p>이 앱 안에서는 Google 로그인이 제한돼요. 우측 상단 메뉴에서 Safari 또는 Chrome으로 열어 주세요. 메뉴에 없다면 아래 주소를 복사해 기본 브라우저에 붙여넣으세요.</p><button class="primary" data-cloud="copy-browser-link">주소 복사</button><label class="field">열 주소<input readonly value="'+esc(link.href)+'"></label>';
  }else if(!session){
   const signup=route==='signup',reset=route==='reset',recovery=route==='recovery';
   content.innerHTML=`<div class="cloud-welcome-mark" aria-hidden="true"><img src="icons/dump-192.png" alt="" width="72" height="72"></div><h2>${recovery?'새 비밀번호':reset?'비밀번호 찾기':deleteRequested?'계정 삭제를 계속하려면':invite?'초대가 도착했어요.':'덤프 시작하기'}</h2><p>${deleteRequested?'삭제하려는 덤프 계정으로 로그인해 주세요.':invite?'로그인하면 받은 초대로 돌아가요.':'처음이라면 가입하고,<br>이미 계정이 있다면 내 덤프로 돌아가요.'}</p>${config.googleEnabled&&!reset&&!recovery?'<button class="secondary cloud-google" data-cloud="google"><span aria-hidden="true">G</span>Google로 계속하기</button>':''}${!reset&&!recovery&&window.DumpNative?.canSignIn?.('apple')?'<button class="secondary cloud-google" data-cloud="apple">Apple로 로그인</button>':''}${config.emailEnabled?`<form id="cloud-auth">${!recovery?'<label class="field">이메일<input type="email" name="email" autocomplete="email" required maxlength="254"></label>':''}${!reset?`<label class="field">비밀번호<input type="password" name="password" autocomplete="${signup||recovery?'new-password':'current-password'}" minlength="12" required maxlength="128" placeholder="12자 이상"></label>`:''}<button class="primary" type="submit">${recovery?'비밀번호 변경':reset?'재설정 메일 받기':signup?'가입하고 이메일 확인':'로그인'}</button></form><div class="cloud-links"><button data-cloud="${signup||reset?'login':'signup'}">${signup||reset?'로그인으로':'처음이라면 회원가입'}</button>${!reset&&!signup?'<button data-cloud="reset">비밀번호 찾기</button>':''}</div>`:''}${!config.googleEnabled&&!config.emailEnabled?'<p>지금은 로그인할 수 없어요. 잠시 후 다시 방문해 주세요.</p>':''}${config.googleEnabled&&!reset&&!recovery&&!deleteRequested?'<p class="cloud-login-note">이메일은 계정 확인에 쓰여요.<br>상대에게는 내가 정한 닉네임이 보여요.</p>':''}`;
  }else if(deleting){
   content.innerHTML='<h2>계정 삭제 처리 중</h2><p>계정 사용을 중단했어요. 남은 자료 삭제를 이어서 처리해 주세요.</p><button class="primary" data-cloud="delete-retry">삭제 계속하기</button><p><a href="mailto:redstar1492@gmail.com">오류가 계속되면 문의하기</a></p>';
  }else if(deleteRequested||route==='delete'){
   content.innerHTML=deletionMarkup();
  }else if(needsConsent){
   content.innerHTML=`<div class="cloud-step">02 · 이용 안내</div><h2>시작하기 전에</h2><p>덤프는 만 14세 이상부터 이용할 수 있어요.<br>시작하려면 아래 필수 항목을 확인해 주세요.</p><p class="cloud-account">계정 확인용 이메일 · ${esc(session.user.email)}</p><form id="cloud-legal"><label class="legal-check"><input type="checkbox" name="age14" required><span>만 14세 이상입니다. <small>필수</small></span></label><label class="legal-check"><input type="checkbox" name="terms" required><span><a href="legal.html?doc=terms" target="_blank" rel="noopener">이용약관</a>에 동의합니다. <small>필수</small></span></label><label class="legal-check"><input type="checkbox" name="privacy" required><span><a href="legal.html?doc=privacy" target="_blank" rel="noopener">개인정보처리방침</a>의 수집·공유·국외 저장·삭제 안내를 확인했습니다. <small>필수</small></span></label><button class="primary" type="submit">확인하고 계속</button></form><div class="cloud-links"><button data-cloud="logout">다른 계정으로 로그인</button></div>`;
  }else if(route==='recovery'){
   content.innerHTML='<h2>새 비밀번호</h2><form id="cloud-auth"><label class="field">비밀번호<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><button class="primary" type="submit">비밀번호 변경</button></form>';
  }else if(invite){
   if(inviteInfo?.available){
    content.innerHTML=`<h2>${esc(inviteInfo.inviterName)}님이 초대했어요.</h2><p>둘만 보는 공간에서 사진을 올리고, 톡을 보내고, 다음 약속을 함께 정할 수 있어요.</p><form id="cloud-invite-join"><label class="field">이름 또는 닉네임<input name="name" value="${esc(profileName)}" required maxlength="20" autocomplete="nickname" placeholder="상대에게 보일 이름"></label>${inviteInfo.solo?'<label class="cloud-check"><input type="checkbox" name="replaceSolo" required> 혼자 만든 덤프의 사진, 톡, 일정과 할 일을 삭제하고 합류할게요. 기존 기록은 복구할 수 없어요.</label>':''}<button class="primary" type="submit">함께 시작하기</button></form><div class="cloud-links"><button data-cloud="logout">다른 계정으로 로그인</button></div>`;
   }else if(inviteInfo){
    content.innerHTML='<h2>사용할 수 없는 초대예요.</h2><p>이미 사용됐거나 시간이 지났어요. 상대에게 새 초대 링크를 받아 주세요.</p><button class="secondary" data-cloud="discard-invite">초대 없이 계속하기</button>';
   }else{
    content.innerHTML='<h2>초대를 확인하고 있어요.</h2><button class="secondary" data-cloud="retry-invite">다시 확인하기</button>';
   }
  }else{
   content.innerHTML=`<div class="cloud-step">03 · 이름과 연결</div><h2>어떻게 불러드릴까요?</h2><p>사진과 대화에 표시할 이름이에요.<br>실명 대신 닉네임을 써도 좋아요.</p><form id="cloud-space"><label class="field">이름 또는 닉네임<input name="name" value="${esc(profileName)}" required maxlength="20" autocomplete="nickname" placeholder="1~20자"></label><p class="cloud-small">프로필 사진은 나중에 마이에서 추가할 수 있어요.</p><div class="cloud-space-choice" role="group" aria-label="연결 방법"><button type="button" data-cloud="choose-create" aria-pressed="${spaceMode!=='join'}">처음 공간 만들기</button><button type="button" data-cloud="choose-join" aria-pressed="${spaceMode==='join'}">초대받았어요</button></div>${spaceMode==='join'?`<label class="field">초대 코드<input name="code" required minlength="16" maxlength="16" pattern="[A-Fa-f0-9]{16}" value="${esc(invite)}" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="받은 16자리 코드"></label><p class="cloud-small">만료됐다면 상대에게 새 초대 링크를 받아 주세요.</p><button class="primary" type="submit">초대받은 공간에 들어가기</button>`:'<p class="cloud-choice-note">내 공간을 만든 다음 초대 링크를 보내세요.<br>상대가 들어오기 전에도 기록을 시작할 수 있어요.</p><button class="primary" type="submit">내 공간 만들기</button>'}</form><p class="cloud-account">${esc(session.user.email)}</p><div class="cloud-links"><button data-cloud="logout">다른 계정으로 로그인</button></div>`;
  }
  if(!needsConsent)content.insertAdjacentHTML('beforeend',`<div class="cloud-legal-links"><a href="legal.html?doc=terms" target="_blank" rel="noopener">이용약관</a><a href="legal.html?doc=privacy" target="_blank" rel="noopener">개인정보처리방침</a></div>`);
  if(ready&&!session&&authFailure){
   const heading=content.querySelector('h2');heading.textContent=authFailure.title;
   const intro=heading.nextElementSibling;if(intro?.tagName==='P')intro.remove();
   const alert=document.createElement('div');alert.className='cloud-auth-error';alert.setAttribute('role','alert');
   alert.innerHTML=`<p>${esc(authFailure.message)}</p><span>오류 코드 · ${esc(authFailure.code)}</span>`;
   heading.after(alert);
   const retry=content.querySelector('[data-cloud=google]');if(retry)retry.textContent='Google 로그인 다시 시도';
  }
  async function run(fn){
   if(authBusy)return;authBusy=true;gate.classList.add('cloud-busy');status.textContent='';
   try{await fn();}catch(e){status.textContent=e.message||'연결을 확인해 주세요.';}finally{authBusy=false;gate.classList.remove('cloud-busy');}
  }
  gate.querySelector('#cloud-legal')?.addEventListener('submit',e=>{e.preventDefault();run(async()=>{await api('legal/accept',{version:window.DumpLegal.version,terms:true,privacy:true,age14:true});needsConsent=false;await refresh();});});
  gate.querySelector('#cloud-delete-form')?.addEventListener('submit',e=>{e.preventDefault();run(()=>deleteAccount(gate));});
  gate.querySelector('#cloud-auth')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);run(async()=>{
   let response;
   if(route==='signup')response=await client.auth.signUp({email:f.get('email'),password:f.get('password'),options:{emailRedirectTo:redirect.href}});
   else if(route==='reset')response=await client.auth.resetPasswordForEmail(f.get('email'),{redirectTo:redirect.href});
   else if(route==='recovery')response=await client.auth.updateUser({password:f.get('password')});
   else response=await client.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});
   if(response.error)throw Error('인증하지 못했어요. 입력 내용과 인증 메일을 확인해 주세요.');
   if(route==='signup'&&!response.data.session){status.textContent='이메일로 보낸 확인 링크를 연 뒤 로그인해 주세요.';return;}
   if(route==='reset'){status.textContent='등록된 주소라면 재설정 메일이 도착해요.';return;}
   route='login';await refresh();
  });});
  gate.querySelector('#cloud-invite-join')?.addEventListener('submit',e=>{
   e.preventDefault();profileName=String(new FormData(e.currentTarget).get('name')||'').trim();
   if(!profileName){status.textContent='이름 또는 닉네임을 입력해 주세요.';return;}
   run(async()=>{
    const replaceSolo=gate.querySelector('[name=replaceSolo]')?.checked?inviteInfo.solo:null;
    let view;
    try{view=await write('join',{name:profileName,code:invite,replaceSolo});}
    catch(error){await refresh();const target=document.querySelector('.cloud-gate [role=status]');if(target&&inviteInfo?.available)target.textContent=error.message;return;}
    if(!accept(view))return;
    document.getElementById('dump-profile-entry')?.remove();
    clearInvite();window.dispatchEvent(new CustomEvent('dump:navigate',{detail:{tab:'feed',resetDate:true}}));await poll();showFirstSteps(true);
   });
  });
  gate.querySelector('#cloud-space')?.addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget);profileName=String(f.get('name')||'').trim();if(!profileName){status.textContent='이름 또는 닉네임을 입력해 주세요.';return;}run(async()=>{const joining=spaceMode==='join';accept(await api(joining?'join':'create',joining?{name:profileName,code:f.get('code')}:{name:profileName}));clearInvite();await poll();if(joining)showConnected();else showFirstSteps(true);});});
  gate.querySelectorAll('[data-cloud]').forEach(b=>b.onclick=()=>run(async()=>{
   const action=b.dataset.cloud;
   if(action==='copy-browser-link'){
    const input=gate.querySelector('input[readonly]');
    try{await navigator.clipboard.writeText(input.value);status.textContent='주소를 복사했어요.';}
    catch{input.focus();input.select();status.textContent='선택된 주소를 복사해 주세요.';}return;
   }
   if(action==='discard-invite'){clearInvite();await refresh();return;}
   if(action==='retry-invite'){await refresh();return;}
   if(['login','signup','reset'].includes(action)){route=action;panel();return;}
   if(action==='choose-create'||action==='choose-join'){profileName=gate.querySelector('[name=name]')?.value||profileName;if(action==='choose-create')clearInvite();spaceMode=action==='choose-join'?'join':'create';panel();return;}
   if(action==='logout'){await logout();return;}
   if(action==='delete-retry'){await deleteAccount(gate,true);return;}
   if(action==='apple'){
    try{await window.DumpNative.signIn(client,'apple');}
    catch{status.textContent='Apple 로그인을 시작하지 못했어요. 연결을 확인하고 다시 시도해 주세요.';}
    return;
   }
   if(action==='google'){
    if(deleteRequested)sessionStorage.setItem(deleteReturn,'1');else sessionStorage.removeItem(deleteReturn);
    try{const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:redirect.href,queryParams:{prompt:'select_account'}}});if(error)throw error;}
    catch(e){authFailure=window.DumpAuthFeedback.classify(e);panel();}return;
   }
   if(action==='create'){
    const field=gate.querySelector('[name=name]');if(!field.reportValidity())return;
    if(invite){status.textContent='받은 초대 코드로 먼저 연결해 주세요.';return;}
    accept(await api('create',{name:field.value}));await poll();showConnection();
   }
  }));
 }
 async function logout(){clearTimeout(timer);await client.auth.signOut({scope:'local'});location.replace(redirect.href);}
 async function refresh(){
  const {data,error}=await client.auth.getSession();if(error){session=null;ready=true;authFailure=window.DumpAuthFeedback.classify(error);panel();return;}
  session=data.session;ready=true;
  if(session){const checked=await client.auth.getUser();if(checked.error&&![400,401,403,404].includes(checked.error.status))throw Error('로그인 상태를 확인하지 못했어요. 연결을 확인하고 새로고침해 주세요.');if(checked.error||!checked.data.user){await client.auth.signOut({scope:'local'});session=null;}}
  if(session)authFailure=null;
  if(route==='recovery'){panel();return;}
  if(!session){panel(params.has('deleted')?'계정과 운영 서버의 내 데이터 삭제가 완료됐어요.':'');return;}
  if(deleteRequested){panel();return;}
  const view=await api('session');
  if(invite&&(view.needsSpace||(!view.hasPartner&&!view.connectionClosed&&view.role==='me'))&&!view.needsConsent&&!view.needsDeletion){
   clearTimeout(timer);
   try{inviteInfo=await api('invite/preview',{code:invite});}
   catch{inviteInfo=null;panel('초대를 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.');return;}
   panel();return;
  }
  if(!accept(view)){panel();return;}
  document.getElementById('dump-profile-entry')?.remove();
  document.body.classList.remove('entry-open');
  if(invite){clearInvite();window.DumpApp?.toast('이 계정에는 이미 사용 중인 덤프 공간이 있어요.');}
  poll();showFirstSteps();
 }
 function deletionMarkup(){return `<h2>계정을 삭제할까요?</h2><p>현재 계정: <strong>${esc(session?.user.email)}</strong></p><p>내 사진·음성·톡·댓글·예약 편지와 내가 만든 일정·할 일을 삭제합니다. 내 게시물의 댓글과 하위 자료도 함께 삭제될 수 있어요.</p><p>상대방 계정과 상대방 작성물은 남습니다. 이 공간에는 새 상대를 초대할 수 없어요. Google 계정 자체는 삭제하지 않습니다.</p><p><a href="delete-account.html" target="_blank" rel="noopener">삭제 범위 자세히 보기</a></p><form id="cloud-delete-form"><label class="field">계속하려면 ‘삭제’를 입력해 주세요<input name="confirm" required pattern="삭제" autocomplete="off" placeholder="삭제"></label><button type="submit" class="primary cloud-danger">계정과 내 데이터 삭제</button></form><div class="cloud-links"><a href="index.html">삭제하지 않고 돌아가기</a></div><p class="cloud-status" role="status"></p>`;}
 async function deleteAccount(container,retry=false){
  if(!retry&&!container.querySelector('#cloud-delete-form')?.reportValidity())return;
  clearTimeout(timer);deletingRequest=true;
  try{
   const value=await write('account/delete',{confirm:'DELETE'});if(!value.deleted)throw Error('삭제 결과를 확인하지 못했어요. 다시 시도해 주세요.');
   pending.clear();urls={};current=null;
   await client.auth.signOut({scope:'local'}).catch(()=>{});
   sessionStorage.removeItem('dump_pending_invite');
   for(const key of Object.keys(localStorage))if(key.startsWith('dump-cloud-auth-v1'))localStorage.removeItem(key);
   location.replace(new URL('index.html?deleted=1',redirect).href);
  }catch(e){deleting=true;current=null;route='delete';window.DumpApp?.closeSheet?.();panel(e.message);}
  finally{deletingRequest=false;}
 }
 function showDelete(){
  if(!session){location.href='index.html?deleteAccount=1';return;}
  window.DumpApp.sheet(`<div class="cloud-panel">${deletionMarkup()}</div>`,'계정 삭제');
  const container=document.querySelector('#sheet');container.querySelector('#cloud-delete-form').onsubmit=async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button');button.disabled=true;try{await deleteAccount(container);}finally{button.disabled=false;}};
 }
 function show(){if(!current)panel();}
 function showFirstSteps(again=false){
  if(!current||!session||!window.DumpApp||document.getElementById('dump-introduction'))return;
  const key='dump_first_steps_v1:'+session.user.id+':'+current.pairId;
  if(!again){
   const data=current.state.data;
   if(data.posts.length||data.events.length||data.tasks.length||Object.values(current.state.chatExtras||{}).some(messages=>messages.length))return;
   try{if(localStorage.getItem(key))return;}catch{}
   if(document.querySelector('#sheet:not([hidden])'))return;
  }
  try{localStorage.setItem(key,'1');}catch{}
  window.DumpApp.sheet(`<div class="cloud-first-steps"><h2>우리 기록을 시작해요.</h2><p>사진과 대화, 약속을 이렇게 남길 수 있어요.</p><ol><li><b>사진은 덤프에</b><span>사진을 올리고, 그 아래 댓글로 이야기해요.</span></li><li><b>대화는 톡에서</b><span>메시지와 사진, 짧은 목소리를 주고받아요.</span></li><li><b>약속은 일정에</b><span>각자의 일정과 함께할 약속을 적어요. 할 일도 나눠 챙길 수 있어요.</span></li></ol><button class="primary" data-action="new-post">첫 사진 올리기</button><button class="secondary" data-action="connect-devices">상대 초대하기</button><button class="cloud-guide-skip" data-action="close-sheet">먼저 둘러보기</button></div>`,'사용 안내');
 }
 function showConnected(){
  const people=runtime.state.data.people;
  window.DumpApp.sheet(`<div class="cloud-connected"><div class="cloud-connected-pair" aria-hidden="true"><span>${esc(people.me.name.slice(0,1))}</span><i></i><span>${esc(people.partner.name.slice(0,1))}</span></div><h2>같은 공간에 도착했어요.</h2><p>${esc(people.me.name)} · ${esc(people.partner.name)}<br>이제 사진과 대화, 약속을 함께 남겨 보세요.</p><button class="primary" data-action="close-sheet">우리 덤프 시작하기</button></div>`,'연결 완료');
 }
 function showPartnerBlock(){
  if(!current?.partnerSafety?.canManage||current.connectionClosed)return;
  const app=window.DumpApp,block=!current.partnerSafety.blockedByMe;
  const context={user:session.user.id,pair:current.pairId};
  const title=block?'상대를 차단할까요?':'내 차단을 해제할까요?';
  const description=block?'두 사람 모두 새 톡과 공유 기록을 남기거나 다시 연결할 수 없어요. 이미 남긴 기록은 계속 볼 수 있어요.':'상대도 차단을 설정했다면 새 대화는 중지된 상태로 유지돼요.';
  const area=app.sheet(`<div class="cloud-panel"><p>${description}</p><button class="primary" id="partner-block-confirm">${block?'차단하기':'해제하기'}</button><p class="cloud-status" role="status"></p></div>`,title);
  const confirm=area.querySelector('#partner-block-confirm'),status=area.querySelector('[role="status"]');
  confirm.onclick=async()=>{
   confirm.disabled=true;status.textContent='';
   try{
    const view=await write('partner/block',{spaceId:context.pair,block},context);
    if(session?.user.id!==context.user||current?.pairId!==context.pair)return;
    accept(view);app.closeSheet();app.toast(block?'상대를 차단했어요.':view.partnerSafety.paused?'내 차단을 해제했어요. 새 대화는 중지된 상태예요.':'차단을 해제했어요.');
   }catch(error){status.textContent=error.message;}finally{confirm.disabled=false;}
  };
 }
 function showReport(kind='user',targetId=''){
  if(!current?.partnerSafety?.canManage||current.connectionClosed)return;
  const app=window.DumpApp,context={user:session.user.id,pair:current.pairId};
  const labels={user:'상대',post:'게시글',message:'메시지'};
  const area=app.sheet(`<div class="cloud-panel"><p>선택한 사유와 신고 대상의 식별 정보가 운영자에게 전달돼요. 사진이나 대화 본문은 복사하지 않아요.</p><form id="partner-report-form"><label class="field">신고 사유<select name="reason" required><option value="">선택해 주세요</option><option value="harassment">괴롭힘 또는 위협</option><option value="private_media">동의 없이 공유한 사진이나 음성</option><option value="impersonation">사칭</option><option value="other">그 밖의 문제</option></select></label><button class="primary" type="submit">신고 접수하기</button></form><p class="cloud-status" role="status" aria-live="polite"></p></div>`,labels[kind]+' 신고');
  const form=area.querySelector('#partner-report-form'),status=area.querySelector('[role="status"]');
  let reportId=crypto.randomUUID(),lastReason='';
  form.onsubmit=async(event)=>{
   event.preventDefault();
   const reason=new FormData(form).get('reason'),button=form.querySelector('button');
   if(lastReason&&lastReason!==reason)reportId=crypto.randomUUID();
   lastReason=reason;button.disabled=true;status.textContent='';
   try{await write('partner/report',{spaceId:context.pair,kind,targetId,reason,reportId},context);form.hidden=true;status.textContent='신고가 접수됐어요.';}
   catch(error){status.textContent=error.message;}finally{button.disabled=false;}
  };
 }
 function showConnection(){
  if(!current){panel();return;}
  const app=window.DumpApp;
  app.sheet(`<div class="cloud-panel"><h2>${current.connectionClosed?'상대가 탈퇴했어요.':current.hasPartner?'함께 연결됐어요.':'상대를 초대하세요.'}</h2><p class="cloud-account">${esc(session?.user.email)}</p><p>${current.connectionClosed?'남아 있는 내 기록은 계속 볼 수 있어요. 이 공간에는 새 상대를 초대할 수 없어요.':current.hasPartner?'각자 계정으로 같은 사진과 톡을 볼 수 있어요.':'상대가 초대 링크를 열고 자기 계정으로 로그인하면 돼요.'}</p>${!current.connectionClosed&&!current.hasPartner&&current.role==='me'?'<button class="primary" id="cloud-invite">초대 링크 만들기</button>':''}<div id="cloud-invite-result"></div><p class="cloud-status" role="status"></p><button class="secondary" id="cloud-logout">로그아웃</button></div>`,'계정 · 상대 연결');
  document.querySelector('#cloud-logout').onclick=logout;
  const safety=current.partnerSafety;
  if(safety?.canManage&&!current.connectionClosed){
   const actions=document.querySelector('#cloud-invite-result');
   actions.insertAdjacentHTML('beforebegin',`${safety.paused?'<p role="status">새 대화가 중지됐어요. 이미 남긴 기록은 볼 수 있어요.</p>':''}<button class="secondary" id="partner-block">${safety.blockedByMe?'차단 해제':'상대 차단'}</button><button class="secondary" id="partner-report">상대 신고</button>`);
   document.querySelector('#partner-block').onclick=showPartnerBlock;
   document.querySelector('#partner-report').onclick=()=>showReport();
  }
  const button=document.querySelector('#cloud-invite');
  if(!button)return;
  const box=button.closest('.cloud-panel'),status=box.querySelector('.cloud-status'),result=box.querySelector('#cloud-invite-result');
  async function loadInvite(reissue=false,issue=false){
   button.disabled=true;status.textContent='';
   try{
    const value=await write('invite',{reissue,issue}),link=new URL(redirect);
    if(!result.isConnected)return;
    if(!value.code){
     if(value.legacy){button.textContent='새 초대 링크 만들기';button.dataset.reissue='1';status.textContent='기존 링크는 만료될 때까지 쓸 수 있어요. 새 링크를 만들면 이전 링크는 무효가 돼요.';}
     return;
    }
    link.searchParams.set('invite',value.code);button.hidden=true;
    result.innerHTML=`<p>만든 시점부터 24시간 동안 한 번만 사용할 수 있어요.</p><button class="primary" id="cloud-copy">초대 링크 복사</button>${navigator.share?'<button class="secondary" id="cloud-share">초대 링크 공유</button>':''}<input aria-label="초대 링크" readonly value="${esc(link.href)}"><details><summary>초대 코드 보기</summary><div class="cloud-code">${esc(value.code)}</div></details><button class="secondary" id="cloud-reissue">새 링크 만들기</button>`;
    result.querySelector('#cloud-reissue').onclick=()=>{if(window.confirm('새 링크를 만들면 이전 링크는 사용할 수 없어요. 새로 만들까요?'))loadInvite(true,true);};
    result.querySelector('#cloud-copy').onclick=async()=>{
     try{await navigator.clipboard.writeText(link.href);status.textContent='복사했어요. 카톡에 붙여넣어 보내세요.';}
     catch{const input=result.querySelector('input');input.focus();input.select();status.textContent='선택된 링크를 복사해서 보내 주세요.';}
    };
    const share=result.querySelector('#cloud-share');
    if(share)share.onclick=async()=>{try{await navigator.share({title:'덤프 초대',url:link.href});}catch(error){if(error.name!=='AbortError')status.textContent='초대 링크 복사 버튼으로 보내 주세요.';}};
   }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
  }
  button.onclick=()=>{const reissue=button.dataset.reissue==='1';if(!reissue||window.confirm('이전 링크를 무효로 하고 새로 만들까요?'))loadInvite(reissue,true);};
  loadInvite();
 }
 function bindSettings(area){
  const usage=current?.mediaUsage;
  if(usage)area.insertAdjacentHTML('beforeend',`<p class="cloud-storage-usage">사진·음성 공간 · ${(usage.bytes/1024/1024).toFixed(1)} / ${Math.round(usage.maxBytes/1024/1024)} MB<br>${usage.files} / ${usage.maxFiles}개 사용</p>`);
  area.insertAdjacentHTML('beforeend',`<div class="cloud-legal-links">${window.DumpLegal.links}</div><button class="menu-row cloud-delete-link" id="settings-delete">계정 삭제</button>`);
  area.querySelector('#settings-delete').onclick=showDelete;
  area.insertAdjacentHTML('beforeend','<button class="menu-row" id="settings-first-steps">사용 안내 다시 보기</button>');
  area.querySelector('#settings-first-steps').onclick=()=>showFirstSteps(true);
 }
 window.DumpCloud={show,showDelete,showReport,bindSettings,authReturn};window.DumpConnection={show:showConnection};
 window.addEventListener('visibilitychange',poll);window.addEventListener('pagehide',()=>clearTimeout(timer));
 window.addEventListener('DOMContentLoaded',async()=>{
  try{
   if(!window.supabase||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config.url)||!config.publishableKey)throw Error('서버 연결 설정을 확인해야 해요.');
   client=window.supabase.createClient(config.url,config.publishableKey,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'dump-cloud-auth-v1'}});
   client.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){route='recovery';setTimeout(()=>refresh().catch(e=>panel(e.message)),0);}else if(event==='SIGNED_OUT'&&current&&!deletingRequest){location.replace(redirect.href);}});
   await refresh();
  }catch(e){ready=true;panel(e.message||'서버에 연결하지 못했어요. 새로고침해 주세요.');}
 });
})();
