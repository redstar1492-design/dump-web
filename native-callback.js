(()=>{
 'use strict';
 const current=new URL(location.href),params=current.searchParams,code=params.get('code');
 // An authorization code is never kept in the visible address, storage or analytics.
 history.replaceState(null,'',current.pathname);
 const message=document.getElementById('message'),button=document.getElementById('open-app');
 if(params.has('error')){message.textContent='로그인을 마치지 않았어요. 덤프 앱에서 다시 시작해 주세요.';return;}
 if(current.hash||params.getAll('code').length!==1||!code||code.length>2048||/[\s\u0000-\u001f]/.test(code)||['access_token','refresh_token'].some(key=>params.has(key)))return;
 if(!/Android/i.test(navigator.userAgent)){message.textContent='덤프 앱으로 돌아가 로그인을 이어가 주세요. 다시 시작해야 한다면 앱의 로그인 버튼을 눌러 주세요.';return;}
 const callback=new URL('https://redstar1492-design.github.io/dump-web/auth/native');callback.searchParams.set('code',code);
 button.href='intent://'+callback.host+callback.pathname+callback.search+'#Intent;scheme=https;package=com.blueno.dump;S.browser_fallback_url='+encodeURIComponent("https://redstar1492-design.github.io/dump-web/explore")+';end';button.hidden=false;
 message.textContent='앱에서 시작한 로그인이에요. 아래 버튼을 눌러 Android 앱으로 돌아가세요.';
})();
