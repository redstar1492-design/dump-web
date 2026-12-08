(function(root){
  'use strict';
  const copy=value=>JSON.parse(JSON.stringify(value));
  const valid=value=>value&&value.version===1&&value.data&&Array.isArray(value.data.posts)&&Array.isArray(value.data.events)&&Array.isArray(value.data.tasks)&&value.data.people?.me&&value.data.people?.partner;
  function replace(target,source){
    for(const key of Object.keys(target))if(!(key in source))delete target[key];
    for(const [key,value] of Object.entries(source)){
      if(value&&typeof value==='object'&&!Array.isArray(value)&&target[key]&&typeof target[key]==='object'&&!Array.isArray(target[key]))replace(target[key],value);
      else if(Array.isArray(value)&&Array.isArray(target[key]))target[key].splice(0,target[key].length,...copy(value));
      else target[key]=value&&typeof value==='object'?copy(value):value;
    }
  }
  function create(storage,key,factory){
    let raw=null,blocked=false,problem='',state;
    try{raw=storage.getItem(key);state=raw===null?factory():JSON.parse(raw);if(!valid(state))throw Error('invalid');}
    catch(e){blocked=true;problem='저장된 기록을 읽지 못했어요. 원본은 그대로 보관하고 있어요.';state=factory();}
    let lastGood=copy(state);
    return {state,key,get problem(){return problem;},get blocked(){return blocked;},
      acceptShared(next){
        if(!valid(next))throw Error('공유 기록 형식을 확인하지 못했어요.');
        lastGood=copy(next);
        try{const encoded=JSON.stringify(next);storage.setItem(key,encoded);raw=encoded;blocked=false;problem='';return true;}
        catch{problem='공유 기록은 저장됐지만 이 기기에 보관하지 못했어요.';return false;}
      },
      save(next){
        try{
          if(blocked)throw Error(problem);
          if(storage.getItem(key)!==raw)throw Error('다른 화면에서 기록이 바뀌었어요. 새로고침한 뒤 이어주세요.');
          if(!valid(next))throw Error('기록 형식을 확인하지 못했어요. 저장하지 않았어요.');
          const encoded=JSON.stringify(next);storage.setItem(key,encoded);raw=encoded;lastGood=copy(next);problem='';return true;
        }catch(e){problem=e.name==='QuotaExceededError'?'저장 공간이 부족해 이번 변경을 저장하지 못했어요.':e.message||'저장하지 못했어요. 다시 시도해주세요.';replace(next,lastGood);return false;}
      }
    };
  }
  const api={create,replace};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DumpStorage=api;
})(typeof window!=='undefined'?window:globalThis);
