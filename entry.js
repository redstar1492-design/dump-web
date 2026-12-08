(function(root){
  'use strict';
  const dates=typeof module!=='undefined'&&module.exports?require('./dates.js'):root.DumpDates;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const emailValid=value=>typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  const previewCodeValid=value=>String(value)==='246810';
  function profileValues(values,today){
    const name=String(values.name||'').trim(),partner=String(values.partner||'').trim(),start=String(values.start||'');
    if(!name||name.length>20||partner.length>20)throw Error('이름을 1~20자로 입력해 주세요.');
    if(start){try{dates.addMonths(start,0);if(start>today)throw Error();}catch{throw Error('함께한 시작일을 확인해 주세요.');}}
    return {name,partner:partner||'상대',start:start||today,avatar:values.avatar||''};
  }
  let active;
  const arrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>';
  const back='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg>';
  const camera='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h4l2-3h4l2 3h4v13H4Z"/><circle cx="12" cy="13" r="3"/></svg>';
  const icon='<img class="entry-app-icon" src="icons/dump-192.png" alt="덤프 앱 아이콘" width="40" height="40">';
  function mount({runtime,onProfile,onDone,onError}){
    if(active)return active;
    const gate=document.createElement('section');gate.id='dump-profile-entry';gate.className='entry-flow';gate.setAttribute('aria-label','덤프 시작하기');
    const preview=runtime.entryPreview,today=root.DumpModel.clock(Date.now()).date;
    let route=runtime.state.entryPairPending?'pair':'welcome',history=[],intent='signup',provider='',email='',code='',message='',pictureRevision=0,profile={name:runtime.state.entryPairPending?runtime.state.data.people.me.name:'',partner:runtime.state.entryPairPending?runtime.state.data.people.partner.name:'',start:runtime.state.entryPairPending?runtime.state.data.startDate:'',avatar:runtime.state.entryPairPending?runtime.state.data.people.me.avatarURL||'':''};
    const device=document.querySelector('.device');device.append(gate);
    for(const id of ['screen','nav'])document.getElementById(id)?.setAttribute('inert','');
    document.body.classList.add('entry-open');
    const image=key=>esc(root.DUMP_ASSETS?.[key]?.src||'');
    const primary=(label,action,extra='')=>`<button class="entry-primary" ${action?`type="button" data-entry="${action}"`:'type="submit"'} ${extra}><span>${label}</span>${arrow}</button>`;
    const status=()=>`<p class="entry-dev-note">${preview?'가입 흐름 화면 체험 · 실제 계정은 생성되지 않아요.':'계정 인증 연결 전입니다. 지금은 기기에 기록할 수 있어요.'}</p>`;
    const head=()=>`<div class="entry-top">${route==='welcome'?`<div class="entry-brand">${icon}<span>dump</span></div>`:`<button class="entry-back" data-entry="back" aria-label="이전 화면">${back}</button><span class="entry-small-brand">dump</span>`}${preview?'<span class="entry-preview-badge">화면 체험</span>':''}</div>`;
    const progress=step=>`<div class="entry-progress" aria-label="${step}/3단계">${[1,2,3].map(n=>`<i class="${n<=step?'is-done':''}"></i>`).join('')}<span>${step} / 3</span></div>`;
    const footer=`<div class="entry-error" role="alert" aria-live="polite">${esc(message)}</div>`;
    function welcome(){return `<div class="entry-welcome-art" aria-label="사진에서 댓글과 약속으로 이어지는 덤프"><div class="entry-orbit"></div><div class="entry-memory back"><img src="${image('wall')}" alt="함께 찍은 사진"></div><div class="entry-memory front"><img src="${image('coast')}" alt="바다에서 찍은 사진"><span>100일 여행에서 찍은 우리 사진</span></div><div class="entry-mini-comment"><img src="${image('man')}" alt="">둘레길에서 찍은 사진 잘 나왔다!<i>↗</i></div><div class="entry-mini-plan"><span class="entry-plan-date">SAT<b>31</b></span><span>다음엔 노을 볼까?<small>두 사람의 약속</small></span><span class="entry-plan-check">✓</span></div></div><div class="entry-welcome-copy"><span class="entry-eyebrow">PHOTO. TALK. TOGETHER.</span><h1>같이 찍고,<br>같이 남겨.</h1><p>사진, 대화, 다음 약속까지.<br>둘만의 공간에 모아 두세요.</p></div><div class="entry-welcome-bottom">${primary('덤프 시작하기','signup')}<p class="entry-switch">이미 계정이 있나요? <button data-entry="login">로그인</button></p><button class="entry-sample" data-entry="sample">준영과 아정의 100일 먼저 보기 <span>↗</span></button></div>`;}
    function methods(){return `<div class="entry-content entry-methods">${icon}<span class="entry-eyebrow">${intent==='signup'?'GET STARTED':'WELCOME BACK'}</span><h1>${intent==='signup'?'이제, 둘의 덤프.':'다시 만나서<br>반가워요.'}</h1><p class="entry-lead">${intent==='signup'?'쓰던 계정으로 가볍게 시작하세요.':'남겨 둔 사진과 이야기를 이어가세요.'}</p><div class="entry-auth-methods"><button class="entry-provider kakao" data-entry="provider" data-provider="카카오"><span class="provider-kakao" aria-hidden="true"></span>카카오로 ${intent==='signup'?'시작':'로그인'}하기</button><button class="entry-provider google" data-entry="provider" data-provider="Google"><span class="provider-google" aria-hidden="true">G</span>Google로 ${intent==='signup'?'시작':'로그인'}하기</button><div class="entry-or"><span></span>또는<span></span></div><button class="entry-provider email" data-entry="email"><span aria-hidden="true">＠</span>이메일로 ${intent==='signup'?'시작':'로그인'}하기</button></div>${status()}<div class="entry-auth-bottom"><p class="entry-switch">${intent==='signup'?'이미 계정이 있나요?':'처음 오셨나요?'} <button data-entry="${intent==='signup'?'login':'signup'}">${intent==='signup'?'로그인':'회원가입'}</button></p></div></div>`;}
    function providerView(){return `<div class="entry-content">${progress(1)}<div class="entry-provider-symbol ${provider==='카카오'?'kakao':'google'}">${provider==='카카오'?'<span class="provider-kakao"></span>':'G'}</div><h1>${esc(provider)}로<br>${intent==='signup'?'시작하기':'로그인하기'}</h1><p class="entry-lead">${esc(provider)} 인증을 마치면<br>덤프의 프로필 설정으로 이어집니다.</p><div class="entry-info-card"><b>로그인 연결 준비 중</b><p>아직 ${esc(provider)} 계정에 연결하지 않았어요.<br>계정 정보나 비밀번호를 요청하지 않습니다.</p></div>${footer}<div class="entry-bottom">${preview?primary('다음 화면 체험하기','profile'):primary('가입 흐름 미리보기','preview')}<button class="entry-text-link" data-entry="back">다른 방법으로 시작하기</button>${status()}</div></div>`;}
    function emailView(){return `<form class="entry-content" data-entry-form="email">${progress(1)}<span class="entry-eyebrow">${intent==='signup'?'SIGN UP':'LOG IN'} WITH EMAIL</span><h1>이메일로<br>시작할게요.</h1><p class="entry-lead">비밀번호 대신 이메일 확인 코드로<br>간편하게 들어올 수 있도록 준비합니다.</p><label class="entry-field">이메일<input type="email" name="email" placeholder="name@example.com" value="${esc(email)}" autocomplete="email" inputmode="email" maxlength="254" required></label>${footer}<div class="entry-bottom">${preview?primary('이메일 확인 화면 체험하기','',emailValid(email)?'':'disabled'):primary('인증 이메일 받기','','disabled')}<p class="entry-input-note">${preview?'입력한 이메일은 저장하거나 전송하지 않아요.':'실제 인증 메일 발송은 서버 연결 후 사용할 수 있어요.'}</p>${!preview?'<button type="button" class="entry-text-link" data-entry="preview">가입 흐름 미리보기</button>':''}</div></form>`;}
    function verify(){return `<form class="entry-content" data-entry-form="verify">${progress(1)}<div class="entry-mail-symbol" aria-hidden="true">✉</div><h1>이메일을<br>확인해 주세요.</h1><p class="entry-lead"><b>${esc(email)}</b><br>확인 코드 입력 화면입니다.</p><label class="entry-field code-label">확인 코드<input name="code" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" value="${esc(code)}" placeholder="000000" aria-label="6자리 확인 코드" required></label><div class="entry-trial-code"><span>화면 체험용 코드</span><strong>246810</strong><small>실제 인증 메일은 발송되지 않았어요.</small></div>${footer}<div class="entry-bottom">${primary('확인하고 계속','',code.length===6?'':'disabled')}<button type="button" class="entry-text-link" data-entry="email">이메일 다시 입력하기</button>${status()}</div></form>`;}
    function profileView(){return `<form class="entry-content entry-profile" data-entry-form="profile">${progress(2)}<span class="entry-eyebrow">YOUR PROFILE</span><h1>어떻게<br>불러드릴까요?</h1><p class="entry-lead">사진과 대화에 표시할 이름을 알려주세요.</p><button type="button" class="entry-avatar-picker" data-entry="avatar" aria-label="내 프로필 사진 고르기">${profile.avatar?`<img src="${esc(profile.avatar)}" alt="선택한 내 프로필 사진">`:'<span>'+esc(profile.name?.slice(0,1)||'나')+'</span>'}<i>${camera}</i></button><span class="entry-avatar-note">프로필 사진 · 선택</span><input type="file" id="entry-avatar-file" accept="image/*" hidden><label class="entry-field">내 이름<input name="name" value="${esc(profile.name)}" maxlength="20" placeholder="이름 또는 닉네임" autocomplete="nickname" required><small>최대 20자</small></label><label class="entry-field">함께한 시작일 <em>선택</em><input name="start" type="date" max="${today}" value="${esc(profile.start)}"></label><label class="entry-field entry-partner-field">상대 이름 <em>선택</em><input name="partner" maxlength="20" placeholder="연결할 때 알려줘도 괜찮아요" value="${esc(profile.partner)}"></label>${footer}<div class="entry-bottom">${primary('이 이름으로 시작하기','',profile.name.trim()?'':'disabled')}<p class="entry-input-note">${preview?'이 프로필도 이번 화면 체험에서만 사용해요.':'프로필은 나중에 마이에서 바꿀 수 있어요.'}</p></div></form>`;}
    function pairView(){return `<div class="entry-content entry-pair">${progress(3)}<span class="entry-eyebrow">ONE SPACE FOR TWO</span><h1>함께 쓸 사람을<br>연결해 주세요.</h1><p class="entry-lead">한 사람이 초대하고, 한 사람이 들어오면<br>같은 사진과 대화가 모이기 시작해요.</p><div class="entry-pair-people"><div>${profile.avatar?`<img src="${esc(profile.avatar)}" alt="">`:`<i>${esc(profile.name.slice(0,1)||'나')}</i>`}<b>${esc(profile.name||'나')}</b><small>나</small></div><span class="entry-pair-link"><i></i><i></i><b>＋</b><i></i><i></i></span><div class="entry-partner-empty"><i>?</i><b>${esc(profile.partner||'상대방')}</b><small>연결을 기다리는 중</small></div></div><div class="entry-connection-card"><span>하나의 공간, 두 사람의 기록</span><div>사진 <i></i> 일정 <i></i> 톡 <i></i> 할 일</div></div>${footer}<div class="entry-bottom">${primary(preview?'상대 연결 화면 보기':'상대와 기기 연결하기','connect')}<button class="entry-text-link" data-entry="finish">나중에 연결하고 먼저 시작하기</button>${status()}</div></div>`;}
    function pairPreview(){return `<div class="entry-content">${progress(3)}<span class="entry-eyebrow">INVITE YOUR PERSON</span><h1>둘만의 공간에<br>초대할게요.</h1><p class="entry-lead">실제로 연결할 때는 한 기기에서 만든 코드를<br>상대 기기에서 입력하게 됩니다.</p><div class="entry-invite-card"><span>초대 코드가 표시될 자리</span><b aria-label="아직 발급하지 않은 초대 코드">· · · · · · · · · ·</b><small>아직 발급한 코드가 없어요.</small></div><div class="entry-info-card"><b>연결 방식 미리보기</b><p>지금은 실제 상대에게 초대하지 않아요.<br>기존 두 기기 연결 기능은 내 덤프에서 사용할 수 있습니다.</p></div><div class="entry-bottom">${primary('내 덤프 화면 보기','finish')}<button class="entry-text-link" data-entry="back">연결 안내로 돌아가기</button></div></div>`;}
    function render(){
      ++pictureRevision;gate.dataset.photoBusy='';gate.dataset.page=route;gate.innerHTML=head()+(route==='welcome'?welcome():route==='methods'?methods():route==='provider'?providerView():route==='email'?emailView():route==='verify'?verify():route==='profile'?profileView():route==='pair'?pairView():pairPreview());gate.scrollTop=0;
      gate.querySelector('h1')?.setAttribute('tabindex','-1');
    }
    function go(next){message='';if(next!==route)history.push(route);route=next;render();}
    function goBack(){if(!history.length)return false;message='';route=history.pop();render();return true;}
    function fail(error){message=error.message||String(error);const node=gate.querySelector('[role="alert"]');if(node)node.textContent=message;onError?.(message);}
    function finish(connect=false){
      try{if(!runtime.state.profileComplete)throw Error('먼저 이름을 입력해 주세요.');onDone(connect);dispose();}catch(error){fail(error);}
    }
    function dispose(){++pictureRevision;gate.remove();document.body.classList.remove('entry-open');for(const id of ['screen','nav'])document.getElementById(id)?.removeAttribute('inert');active=null;email=code='';}
    gate.addEventListener('input',event=>{
      const {name,value}=event.target;
      if(name==='email'){email=value;const b=gate.querySelector('[type="submit"]');if(b&&preview)b.disabled=!emailValid(email);}
      if(name==='code'){code=value.replace(/\D/g,'').slice(0,6);event.target.value=code;gate.querySelector('[type="submit"]').disabled=code.length!==6;}
      if(route==='profile'&&['name','partner','start'].includes(name)){profile[name]=value;const b=gate.querySelector('[type="submit"]');b.disabled=!profile.name.trim()||gate.dataset.photoBusy==='1';}
    });
    gate.addEventListener('submit',event=>{
      event.preventDefault();const form=event.target.dataset.entryForm;
      try{
        if(form==='email'){if(!preview)throw Error('실제 이메일 인증은 아직 연결되지 않았어요.');if(!emailValid(email))throw Error('이메일 주소를 확인해 주세요.');code='';go('verify');}
        if(form==='verify'){if(!preview||!previewCodeValid(code))throw Error('화면 체험용 코드 246810을 입력해 주세요.');go('profile');}
        if(form==='profile'){if(gate.dataset.photoBusy==='1')throw Error('사진을 준비하고 있어요. 잠시만 기다려 주세요.');const clean=profileValues(profile,today);onProfile(clean);profile={...profile,...clean};go('pair');}
      }catch(error){fail(error);}
    });
    gate.addEventListener('click',event=>{
      const button=event.target.closest('[data-entry]');if(!button||button.disabled)return;
      switch(button.dataset.entry){
        case'signup':intent='signup';go('methods');break;
        case'login':intent='login';go('methods');break;
        case'provider':provider=button.dataset.provider;go('provider');break;
        case'email':go('email');break;
        case'profile':if(preview)go('profile');break;
        case'back':goBack();break;
        case'connect':if(preview)go('pair-preview');else finish(true);break;
        case'finish':finish();break;
        case'avatar':gate.querySelector('#entry-avatar-file').click();break;
        case'preview':{const url=new URL(location.href);url.searchParams.delete('demo');url.searchParams.delete('intro');url.searchParams.set('welcome','1');location.assign(url);break;}
        case'sample':{const url=new URL(location.href);url.searchParams.delete('welcome');url.searchParams.delete('intro');url.searchParams.set('demo','1');location.assign(url);break;}
      }
    });
    gate.addEventListener('change',async event=>{
      if(event.target.id!=='entry-avatar-file'||!event.target.files?.length)return;
      const revision=++pictureRevision,button=gate.querySelector('[data-entry="avatar"]');button.disabled=true;gate.dataset.photoBusy='1';gate.querySelector('[type="submit"]').disabled=true;
      try{const uri=await root.DumpMedia.image(event.target.files[0],{maxSize:600,maxLength:250000});if(revision!==pictureRevision||!gate.isConnected||route!=='profile')return;profile.avatar=uri;render();}catch(error){if(revision===pictureRevision)fail(error);}finally{if(button.isConnected){button.disabled=false;gate.dataset.photoBusy='';const submit=gate.querySelector('[type="submit"]');if(submit)submit.disabled=!profile.name.trim();}}
    });
    active={back:goBack,dispose};render();return active;
  }
  const api={mount,emailValid,previewCodeValid,profileValues,back:()=>active?.back()||false};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DumpEntry=api;
})(typeof window!=='undefined'?window:globalThis);
