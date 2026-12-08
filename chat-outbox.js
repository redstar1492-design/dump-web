(function(root){
  'use strict';
  const active=new Set();
  function create(storage,scope,context){
    const key='dump_chat_outbox_v1:'+scope;
    const read=()=>{const value=JSON.parse(storage.getItem(key)||'{}');return {draft:typeof value.draft==='string'?value.draft:'',item:value.item||null};};
    const write=value=>storage.setItem(key,JSON.stringify(value));
    return {
      key,
      context:context&&Object.freeze({...context}),
      read,
      previous(){
        if(!context?.user)return [];
        const prefix='dump_chat_outbox_v1:'+context.user+':',items=[];
        for(let i=0;i<storage.length;i++){
          const oldKey=storage.key(i);if(!oldKey?.startsWith(prefix)||oldKey===key)continue;
          try{const value=JSON.parse(storage.getItem(oldKey)||'{}');if(value.item||value.draft)items.push(value);}catch{/* An invalid old draft is never submitted. */}
        }
        return items;
      },
      draft(text){const value=read();value.draft=text;write(value);},
      begin(text,id){const value=read();if(value.item)throw Error('먼저 보내지 못한 메시지를 확인해 주세요.');value.item={text,id};value.draft='';write(value);return value.item;},
      finish(id){const value=read();if(value.item?.id===id){value.item=null;write(value);}},
      busy:()=>active.has(key),
      async send(perform){
        const item=read().item;if(!item||active.has(key))return false;
        active.add(key);
        try{await perform(item);this.finish(item.id);return true;}finally{active.delete(key);}
      }
    };
  }
  const api={create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DumpChatOutbox=api;
})(typeof globalThis!=='undefined'?globalThis:this);
