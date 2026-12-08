(()=>{
  'use strict';
  if(window.DUMP_CLOUD?.enabled&&window.DumpRuntime.mode==='workspace'&&!window.DumpRuntime.entryPreview)return;
  const runtime=window.DumpRuntime,base=new URL('api/',location.href),localPerform=runtime.perform;
  let current=null,tag='',polling=false,lastRevision=-1,timer;const pending=new Map();
  runtime.connection={connected:false,online:true};
  runtime.connectionLabel=()=>runtime.entryPreview?'가입 흐름 화면 체험 · 계정·기록 저장 안 함':runtime.mode==='demo'?'가상 두 사람의 대화예요 · 체험 기록은 이 기기에만 저장돼요':current?(runtime.connection.online?'두 기기 연결됨 · 실제 기록을 주고받는 중':'연결을 확인해주세요 · 새 작업은 재시도 필요'):runtime.state.sharedPairId?'공유 기록 연결 확인 중 · PC와 Tailscale을 확인해주세요.':'이 기기에 저장 중 · 설정에서 두 기기 연결';
  const updateNote=()=>{const e=document.querySelector('.chat-local-note');if(e)e.textContent=runtime.connectionLabel();};
  function accepted(view){
    if(view.revision<lastRevision)return;lastRevision=view.revision;current=view;runtime.connection={connected:true,online:true,pairId:view.pairId,role:view.role,hasPartner:view.hasPartner};
    const cached=runtime.acceptShared(view);updateNote();if(!cached)window.DumpApp?.toast('공유 기록은 저장됐지만 이 기기 보관 공간을 확인해주세요.');
  }
  async function call(route,value,options={}){
    const response=await fetch(new URL(route,base),{method:value===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:{...(value===undefined?{}:{'Content-Type':'application/json'}),...(options.etag?{'If-None-Match':options.etag}:{})},body:value===undefined?undefined:JSON.stringify(value),signal:AbortSignal.timeout(15000)});
    if(response.status===304)return null;
    if(options.optional&&response.status===401)return null;
    const data=await response.json();if(!response.ok)throw Error(data.error||'연결을 확인해주세요.');
    const nextTag=response.headers.get('ETag');if(nextTag)tag=nextTag;return data;
  }
  const boot=runtime.mode==='demo'||runtime.entryPreview?Promise.resolve():call('session',undefined,{optional:true}).then(view=>{if(view)accepted(view)}).catch(()=>{});
  runtime.perform=async(type,payload)=>{
    await boot;if(!current){if(runtime.state.sharedPairId)throw Error('PC 연결을 확인해주세요. 공유 기록을 기기 기록으로 바꾸지 않았어요.');return localPerform(type,payload);}
    const key=JSON.stringify([type,payload]);if(!pending.has(key)){pending.set(key,crypto.randomUUID());if(pending.size>5)pending.delete(pending.keys().next().value);}
    try{const response=await call('actions',{type,payload,opId:pending.get(key)});pending.delete(key);accepted(response);return {id:response.id};}
    catch(error){runtime.connection.online=false;updateNote();throw Error(error.name==='TimeoutError'?'연결이 느려요. 입력은 그대로 두었으니 다시 시도해주세요.':error.message||'PC 연결을 확인해주세요.');}
  };
  runtime.mediaURL=value=>/^media:[a-f0-9]{32}$/.test(value)?new URL('media/'+value.slice(6),base).href:value;
  async function poll(){
    clearTimeout(timer);if(current&&!document.hidden&&!polling){polling=true;try{const view=await call('state',undefined,{etag:tag});if(view)accepted(view);runtime.connection.online=true;}catch{runtime.connection.online=false;}finally{polling=false;updateNote()}}
    timer=setTimeout(poll,4000);
  }
  function show(){
    if(!window.DumpApp)return;
    const {sheet,state,toast}=window.DumpApp,esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    if(runtime.entryPreview){toast('가입 흐름 화면 체험에서는 실제 기기를 연결하지 않아요.');return;}if(runtime.mode==='demo'){toast('내 덤프에서 두 기기를 연결할 수 있어요.');return;}
    const name=state.data.people[state.me]?.name||'나';
    sheet(`<div class="connection-panel"><h3>${current?'두 기기가 이어졌어요':'둘의 기기를 연결해요'}</h3><p>${current?esc(name)+'의 기기 · '+(current.hasPartner?'상대 기기 연결됨':'상대 기기 연결을 기다리는 중'):'한 사람이 연결 코드를 만들고, 상대가 자신의 기기에 입력하면 돼요.'}</p>${!current?'<button class="primary" data-connection="create">연결 코드 만들기</button><form id="connection-join"><label class="field">이 기기에서 쓸 이름<input name="name" maxlength="20" value="'+esc(name)+'" required></label><label class="field">상대의 연결 코드<input name="code" placeholder="10자리 코드" maxlength="10" autocapitalize="characters" autocomplete="off" required></label><button class="secondary" type="submit">코드로 연결하기</button></form>':!current.hasPartner&&current.role==='me'?'<button class="primary" data-connection="invite">연결 코드 받기</button>':''}<div class="connection-code" hidden></div><p class="connection-error" role="alert"></p><small>연결 직전의 이 기기 기록은 별도로 보관합니다.<br>현재는 대표님의 PC가 켜져 있어야 함께 사용할 수 있어요.</small></div>`,'두 기기 연결');
    const panel=document.querySelector('.connection-panel');
    const doConnect=async(kind,values,button)=>{
      button.disabled=true;panel.querySelector('[role="alert"]').textContent='';
      try{
        if(kind!=='invite')runtime.backupBeforePair();
        const response=await call(kind==='create'?'pairs':kind==='join'?'join':'invite',values);
        if(response.state)accepted(response);
        if(response.code){const el=panel.querySelector('.connection-code');el.hidden=false;el.textContent=response.code;panel.querySelector('h3').textContent='상대 기기에 이 코드를 입력해주세요';panel.querySelector('p').textContent='15분 안에 상대 기기의 마이 → 설정 → 두 기기 연결에서 입력해주세요.';panel.querySelector('form')?.remove();panel.querySelector('[data-connection="create"]')?.remove();}
        else{window.DumpApp.closeSheet();window.DumpApp.render();toast('두 기기가 연결됐어요.');}
      }catch(error){panel.querySelector('[role="alert"]').textContent=error.message||'연결을 확인해주세요.';}finally{button.disabled=false;}
    };
    panel.querySelector('[data-connection="create"]')?.addEventListener('click',e=>doConnect('create',{state:runtime.state},e.currentTarget));
    panel.querySelector('[data-connection="invite"]')?.addEventListener('click',e=>doConnect('invite',{},e.currentTarget));
    panel.querySelector('form')?.addEventListener('submit',e=>{e.preventDefault();const v=new FormData(e.currentTarget);doConnect('join',{code:v.get('code'),name:v.get('name')},e.submitter);});
  }
  window.DumpConnection={show};
  window.addEventListener('visibilitychange',poll);window.addEventListener('pagehide',()=>clearTimeout(timer));
  boot.finally(poll);
})();
