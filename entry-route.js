(function(root){
 'use strict';
 function landingTarget(address,cloud,signedIn){
  const url=new URL(address);
  if(!cloud||signedIn)return null;
  if(['demo','login','intro','welcome','guest','invite','code','error','error_code','deleteAccount','deleted'].some(key=>url.searchParams.has(key)))return null;
  const hash=new URLSearchParams(url.hash.slice(1));
  if(['access_token','refresh_token','error'].some(key=>hash.has(key))||hash.get('type')==='recovery')return null;
  return new URL('explore.html',url).href;
 }
 const api={landingTarget};
 if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
 root.DumpEntryRoute=api;
 let signedIn=false;try{signedIn=!!localStorage.getItem('dump-cloud-auth-v1');}catch{}
 const target=landingTarget(location.href,!!root.DUMP_CLOUD?.enabled,signedIn);
 if(target){document.documentElement.classList.add('landing-redirect');location.replace(target);}
})(typeof window!=='undefined'?window:globalThis);
