(function(root){
  'use strict';
  const people=e=>e.scope==='personal'?[e.owner||'me']:[...new Set(e.people||(e.joined?['me','partner']:[e.owner||'me']))].filter(p=>p==='me'||p==='partner');
  const kind=e=>e.status==='cancelled'?'cancelled':e.scope==='personal'?'personal':people(e).length===2?'together':'pending';
  const onDate=(e,date)=>e.date<=date&&date<=(e.endDate||e.date);
  const visible=events=>events.filter(e=>!e.deletedAt);
  const live=events=>visible(events).filter(e=>e.status!=='cancelled');
  const sort=events=>events.slice().sort((a,b)=>(a.date+' '+a.time).localeCompare(b.date+' '+b.time));
  function counts(events){const out={together:0,personal:0,pending:0,cancelled:0};for(const e of visible(events))out[kind(e)]++;return out;}
  function groups(events,from){const map=new Map();for(const e of sort(live(events).filter(e=>e.date>=from))){if(!map.has(e.date))map.set(e.date,[]);map.get(e.date).push(e);}return [...map].map(([date,items])=>({date,items,counts:counts(items)}));}
  const after=(events,selectedDate)=>groups(events.filter(e=>e.date>selectedDate),selectedDate);
  const canManage=(e,actor)=>e.scope!=='personal'||e.owner===actor;
  const api={people,kind,onDate,visible,live,sort,counts,groups,after,canManage};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DumpAgenda=api;
})(typeof window!=='undefined'?window:globalThis);
