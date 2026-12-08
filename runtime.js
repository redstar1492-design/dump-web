(()=>{
  'use strict';
  const query=new URLSearchParams(location.search),entryPreview=!window.DUMP_CLOUD?.enabled&&query.get('welcome')==='1';
  const mode=!entryPreview&&query.get('demo')==='1'?'demo':'workspace';
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  function initial(){
    const data=structuredClone(window.DUMP_DATA);
    if(mode==='workspace'){
      data.today=data.startDate=today();data.people={me:{name:'나',avatar:'man'},partner:{name:'상대',avatar:'woman'}};
      for(const key of ['posts','events','tasks','chatDays','milestones','letters'])data[key]=[];
    }
    return {version:1,tab:'feed',date:data.today,chatDate:data.today,me:'me',feedMode:'feed',filter:'all',month:data.today.slice(0,7),selectedDate:data.today,taskMode:'open',sounds:false,data,chatExtras:{},letters:[],coupleNames:'junyoung-ajeong',profileComplete:mode==='demo',sampleRevision:mode==='demo'?window.DumpDemoUpdates.revision:undefined,samplePolish:mode==='demo'?window.DumpDemoUpdates.polishRevision:undefined};
  }
  const cloud=!!window.DUMP_CLOUD?.enabled&&mode==='workspace'&&!entryPreview;
  let storage;if(entryPreview||cloud){const memory=new Map();storage={getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value)};}else try{storage=localStorage}catch{storage={getItem(){throw Error('Storage unavailable')},setItem(){throw Error('Storage unavailable')}}}
  const store=window.DumpStorage.create(storage,entryPreview?'dump_next_entry_preview_v1':mode==='demo'?'dump_next_demo_v1':'dump_next_workspace_v1',initial);
  if(mode==='demo'&&!store.blocked)window.DumpDemoUpdates.upgrade(store.state,window.DUMP_SAMPLE_AUDIO);
  const runtime=window.DumpRuntime={mode,entryPreview,state:store.state,key:store.key,problem:store.problem,save(state,onError){const ok=store.save(state);if(!ok)onError?.(store.problem);return ok;}};
  function refreshToday(next=today()){
    const old=runtime.state.data.today;
    for(const key of ['date','chatDate','selectedDate'])if(runtime.state[key]===old)runtime.state[key]=next;
    if(runtime.state.month===old?.slice(0,7))runtime.state.month=next.slice(0,7);
    runtime.state.data.today=next;
  }
  refreshToday();
  runtime.refreshToday=refreshToday;
  runtime.perform=async(type,payload)=>{
    refreshToday();
    const id=window.DumpModel.perform(runtime.state,runtime.state.me,type,payload,{demo:mode==='demo'});
    if(!runtime.save(runtime.state))throw Error(store.problem);
    return {id};
  };
  runtime.mediaURL=value=>value;
  runtime.acceptShared=view=>{
    refreshToday(view.state.data.today);
    const favorites=new Set(runtime.state.data.posts.filter(p=>p.favorite).map(p=>p.id));
    for(const key of ['data','letters','tasteRounds','chatExtras','chatRead']){
      const source=view.state[key]||(['chatExtras','chatRead'].includes(key)?{}:[]);
      if(key==='data')window.DumpStorage.replace(runtime.state.data,source);else runtime.state[key]=structuredClone(source);
    }
    runtime.state.data.posts.forEach(p=>p.favorite=favorites.has(p.id));runtime.state.me=view.role;runtime.state.profileComplete=true;runtime.state.sharedPairId=view.pairId;
    const cached=store.acceptShared(runtime.state);document.getElementById('dump-profile-entry')?.remove();document.getElementById('screen')?.removeAttribute('inert');document.getElementById('nav')?.removeAttribute('inert');
    window.dispatchEvent(new CustomEvent('dump:updated'));return cached;
  };
  runtime.backupBeforePair=()=>{
    const raw=JSON.stringify(runtime.state);storage.setItem(runtime.key+'_before_pair_'+Date.now(),raw);
  };
  runtime.completeProfile=values=>{
    const p=window.DumpEntry.profileValues(values,today());
    runtime.state.data.people.me.name=p.name;runtime.state.data.people.partner.name=p.partner;
    runtime.state.data.startDate=p.start;if(p.avatar)runtime.state.data.people.me.avatarURL=p.avatar;
    runtime.state.profileComplete=true;runtime.state.entryPairPending=true;
    if(!runtime.save(runtime.state))throw Error(store.problem);
  };
  function entry(){
    if(cloud){window.DumpCloud?.show();return;}
    if(mode==='demo'||runtime.state.profileComplete&&!runtime.state.entryPairPending||document.getElementById('dump-profile-entry'))return;
    window.DumpEntry.mount({runtime,onProfile:runtime.completeProfile,onDone(connect){
      runtime.state.entryPairPending=false;if(!runtime.save(runtime.state))throw Error(store.problem);
      window.dispatchEvent(new CustomEvent('dump:navigate',{detail:{tab:'feed',resetDate:true}}));
      if(connect)queueMicrotask(()=>window.DumpConnection.show());
    },onError:message=>window.DumpApp?.toast(message)});
  }
  window.addEventListener('dump:entry',entry);
  window.addEventListener('DOMContentLoaded',()=>{
    if(mode==='demo'){
      document.querySelector('.preview-pill')?.remove();
      const bar=document.createElement('div');bar.className='demo-return';bar.setAttribute('aria-label','100일 체험 안내');
      bar.innerHTML='<div><span>100일 체험</span><small>가상 두 사람의 예시 · 이 기기에만 저장돼요</small></div><a href="explore.html">소개로</a><a href="index.html?login=1">내 덤프 시작하기 →</a>';
      document.querySelector('.device').prepend(bar);
    }
    if(mode==='workspace'){
      document.body.classList.add('workspace-mode');
      const side=document.querySelector('.preview-side');if(side)side.innerHTML='<div class="wordmark side-logo">dump</div><div class="eyebrow">사진과 대화가 함께 쌓이는 곳</div><h1>사진 한 장에서,<br><span>다음 약속까지.</span></h1><p class="side-copy">같이 찍은 사진을 모으고,<br>대화와 약속을 한곳에서 이어가세요.</p><a class="workspace-demo-link" href="?demo=1">준영과 아정의 100일 체험 ↗</a><p class="prototype-note">각자의 계정으로 함께 쓰는 다이어리.<br>체험 기록은 내 공간에 들어오지 않아요.</p>';
      document.querySelector('.preview-pill')?.remove();
      if(!document.getElementById('dump-introduction'))entry();
      if(store.blocked&&runtime.state.profileComplete)runtime.state.profileComplete=false;
    }
  });
})();
