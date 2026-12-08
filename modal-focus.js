/* Keep the existing sheets and photo viewer keyboard-accessible without changing their layout. */
(()=>{
 'use strict';
 const dialogs=['sheet','viewer'].map(id=>document.getElementById(id)).filter(Boolean);
 const savedInert=new Map();let current=null,returnFocus=null,returnSelector='';
 const visible=node=>node&&!node.hidden&&node.getClientRects().length>0;
 const controls=node=>[...node.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&visible(el)&&!el.closest('[hidden],[inert]'));
 function rememberFocus(){
  returnFocus=document.activeElement;returnSelector='';
  if(returnFocus?.id)returnSelector='#'+CSS.escape(returnFocus.id);
  else if(returnFocus?.matches('[data-action],[data-chat-action]'))returnSelector=returnFocus.tagName.toLowerCase()+['data-action','data-chat-action','data-id','data-sub','data-message','data-letter','data-tab','data-index'].filter(key=>returnFocus.hasAttribute(key)).map(key=>'['+key+'="'+CSS.escape(returnFocus.getAttribute(key))+'"]').join('');
 }
 function restoreFocus(){
  const candidates=[returnFocus,...(returnSelector?document.querySelectorAll(returnSelector):[]),document.querySelector('#nav [aria-current="page"]')];
  candidates.find(node=>node?.isConnected&&visible(node)&&!node.closest('[inert]'))?.focus({preventScroll:true});
  returnFocus=null;returnSelector='';
 }
 window.DumpModal={announce(text){
  const top=dialogs.filter(visible).at(-1);if(!top)return;
  let status=top.querySelector('[data-modal-status]');
  if(!status){status=document.createElement('div');status.dataset.modalStatus='';status.className='modal-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');top.append(status);}
  status.textContent=String(text);
 }};
 function sync(){
  const top=dialogs.filter(visible).at(-1)||null;
  if(!top){
   if(!current)return;
   for(const [node,value]of savedInert)node.inert=value;
   savedInert.clear();current=null;
   restoreFocus();return;
  }
  if(!current){rememberFocus();for(const node of document.body.children)savedInert.set(node,node.inert);}
  const changed=current!==top;current=top;
  for(const node of document.body.children){
   if(!savedInert.has(node))savedInert.set(node,node.inert);
   if(node.id==='shade'||['SCRIPT','STYLE','INPUT'].includes(node.tagName))continue;
   node.inert=node!==top&&!node.contains(top);
  }
  top.setAttribute('role','dialog');top.setAttribute('aria-modal','true');top.tabIndex=-1;
  const heading=top.querySelector('h2');
  if(heading){heading.id='dump-'+top.id+'-title';heading.tabIndex=-1;top.setAttribute('aria-labelledby',heading.id);top.removeAttribute('aria-label');}
  else top.setAttribute('aria-label',top.id==='viewer'?'사진 크게 보기':'메뉴');
  if(changed||!top.contains(document.activeElement))(heading||controls(top)[0]||top).focus({preventScroll:true});
 }
 for(const node of dialogs)new MutationObserver(sync).observe(node,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true});
 document.addEventListener('keydown',event=>{
  if(!current||!visible(current))return;
  if(event.key==='Escape'){
   const close=current.querySelector('[data-action="close-sheet"],[data-action="close-photo"]');
   if(close){event.preventDefault();event.stopImmediatePropagation();close.click();}return;
  }
  if(event.key!=='Tab')return;
  const list=controls(current),first=list[0],last=list.at(-1),active=document.activeElement;
  if(!first){event.preventDefault();current.focus();return;}
  if(!list.includes(active)||(event.shiftKey&&active===first)||(!event.shiftKey&&active===last)){
   event.preventDefault();(event.shiftKey?last:first).focus();
  }
 },true);
})();
