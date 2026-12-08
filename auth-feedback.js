(function(root){
 'use strict';
 function classify(error={}){
  const code=String(error.code||error.error_code||error.error||'');
  const detail=String(error.message||error.error_description||'');
  if(code==='access_denied')return {title:'로그인을 완료하지 않았어요.',message:'Google에서 계속을 눌러야 덤프에 연결돼요. 원할 때 다시 시작해 주세요.',code:'LOGIN_CANCELLED'};
  if(/invalid_client|Unable to exchange external code/i.test(code+' '+detail))return {title:'Google 로그인 연결을 완료하지 못했어요.',message:'덤프의 Google 인증 연결 설정을 확인해야 해요. 계정이나 비밀번호를 바꾸실 필요는 없어요. 설정이 수정된 뒤 다시 시도해 주세요.',code:'GOOGLE_CONNECTION'};
  if(/flow_state|code_verifier|pkce|expired/i.test(code+' '+detail))return {title:'로그인 연결 시간이 지났어요.',message:'로그인을 시작한 브라우저에서 다시 진행해 주세요.',code:'LOGIN_EXPIRED'};
  return {title:'로그인을 완료하지 못했어요.',message:'연결 상태를 확인하고 다시 시도해 주세요. 같은 문제가 계속되면 운영자에게 아래 오류 코드를 알려 주세요.',code:'LOGIN_FAILED'};
 }
 function callback(href){
  const url=new URL(href),hash=new URLSearchParams(url.hash.slice(1));
  const get=k=>url.searchParams.get(k)||hash.get(k)||'';
  if(!get('error')&&!get('error_code')&&!get('error_description'))return null;
  const feedback=classify({error:get('error'),code:get('error_code')||get('error'),message:get('error_description')});
  for(const key of ['error','error_code','error_description','code','sb']){url.searchParams.delete(key);hash.delete(key);}
  url.hash=hash.toString();
  return {feedback,cleanURL:url.href};
 }
 const api={classify,callback};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.DumpAuthFeedback=api;
})(typeof window==='object'?window:globalThis);
