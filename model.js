(function(root){
  'use strict';
  const dates=typeof module!=='undefined'&&module.exports?require('./dates.js'):root.DumpDates;
  const agenda=typeof module!=='undefined'&&module.exports?require('./agenda.js'):root.DumpAgenda;
  const BANK=[
    {title:'아무 약속 없는 토요일, 나는?',a:['늦잠 자고 느긋한 브런치','일찍 일어나 바다로 출발']},
    {title:'우리 여행의 마지막 한 장은?',a:['둘이 나란히 나온 셀카','너 몰래 찍은 자연스러운 모습']},
    {title:'조금 지친 날, 내가 듣고 싶은 말은?',a:['오늘도 정말 잘했어','일단 맛있는 거 먹으러 가자']}
  ];
  const clone=v=>JSON.parse(JSON.stringify(v));
  const MAX_POST_PHOTOS=10;
  function text(v,max,required=true){if(typeof v!=='string')v='';v=v.trim();if(v.length>max||required&&!v||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))throw Error('입력한 내용을 확인해주세요.');return v;}
  function date(v){try{dates.addMonths(v,0);return v}catch{throw Error('날짜를 확인해주세요.')}}
  function clock(now){const p={};for(const x of new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(now)))p[x.type]=x.value;return {date:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};}
  function photo(v,optional=false,assets=false){if(optional&&!v)return '';if(typeof v!=='string'||v.length>2200000||!(/^(?:media:[a-f0-9]{32}|data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+)$/.test(v)||assets&&/^[a-zA-Z]{2,24}$/.test(v)))throw Error('먼저 사진을 골라주세요.');return v;}
  const person=v=>['me','partner'].includes(v);
  const find=(list,id)=>{const it=list.find(x=>x.id===id);if(!it)throw Error('기록을 찾지 못했어요. 새로고침해주세요.');return it;};
  function perform(state,actor,type,p={},options={}){
    if(!person(actor))throw Error('사용자를 확인해주세요.');
    const now=options.now??Date.now(),at=clock(now),id=options.id||globalThis.crypto.randomUUID(),createdAt=new Date(now).toISOString(),data=state.data;
    if(!/^[a-zA-Z0-9-]{6,100}$/.test(id))throw Error('요청을 확인해주세요.');
    const message=(value,day=at.date)=>{state.chatExtras||={};state.chatExtras[day]||=[];const m={id:'m'+id,from:actor,time:at.time,createdAt,...value};state.chatExtras[day].push(m);return m;};
    let item;
    const eventValues=(existing)=>{
      if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time))throw Error('시간을 확인해주세요.');
      if(p.scope!==undefined&&!['personal','together'].includes(p.scope))throw Error('일정 종류를 확인해주세요.');
      const start=date(p.date),end=p.endDate===undefined?(existing?.endDate>=start?existing.endDate:''):p.endDate?date(p.endDate):'';
      if(end&&end<start)throw Error('종료일은 시작일과 같거나 이후여야 해요.');
      return {date:start,...(end>start?{endDate:end}:existing?.endDate?{endDate:''}:{}),time:p.time,title:text(p.title,60),place:text(p.place,80,false),note:text(p.note,500,false),...(p.details!==undefined?{details:text(p.details,1000,false)}:{}),scope:p.scope||(existing?existing.scope||'together':'personal')};
    };
    const manageEvent=()=>{const e=find(data.events,p.eventId);if(!agenda.canManage(e,actor))throw Error('개인 일정은 등록한 사람만 변경할 수 있어요.');return e;};
    switch(type){
      case'post.add': {const photos=postInputPhotos(p,options);item={id:'p'+id,date:date(p.date||at.date),time:at.time,createdAt,author:actor,photo:photos[0],photos,text:text(p.text,1200,false),comments:[],favorite:false};data.posts.push(item);return item.id;}
      case'comment.add': item=find(data.posts,p.postId);item.comments||=[];if(item.comments.length>=500)throw Error('이 사진의 댓글을 더 남길 수 없어요.');item.comments.push({id:'c'+id,author:actor,text:text(p.text,500),time:at.time,createdAt});return item.id;
      case'post.delete': {
        item=find(data.posts,p.postId);
        if(item.author!==actor)throw Error('내가 올린 게시물만 삭제할 수 있어요.');
        data.posts=data.posts.filter(post=>post!==item);return item.id;
      }
      case'comment.delete': {
        const post=find(data.posts,p.postId);
        item=find(post.comments||[],p.commentId);
        if(item.author!==actor)throw Error('내가 쓴 댓글만 삭제할 수 있어요.');
        post.comments=post.comments.filter(comment=>comment!==item);return item.id;
      }
      case'chat.delete': {
        const group=Object.values(state.chatExtras||{}).find(messages=>messages.some(message=>message.id===p.messageId));
        item=find(group||[],p.messageId);
        if(item.from!==actor||!['text','photo','voicePhoto'].includes(item.type))throw Error('내가 보낸 톡과 사진만 삭제할 수 있어요.');
        if(state.chatRead){
          const incoming=chatTimeline(state).flatMap(day=>day.messages).filter(message=>message.from===actor);
          const index=incoming.findIndex(message=>message.id===item.id);
          const other=actor==='me'?'partner':'me';
          if(state.chatRead[other]===item.id)state.chatRead[other]=incoming[index-1]?.id||'';
        }
        group.splice(group.indexOf(item),1);return item.id;
      }
      case'event.add': item={id:'e'+id,...eventValues(),photo:p.photo?photo(p.photo,false,options.demo):'',owner:actor,people:[actor],joined:false,status:'active',createdAt};data.events.push(item);return item.id;
      case'event.update': {item=manageEvent();if(item.deletedAt)throw Error('삭제한 일정은 먼저 되돌려주세요.');const values=eventValues(item),changed=values.scope!==(item.scope||'together'),image=p.photo!==undefined?photo(p.photo,true,options.demo):item.photo;Object.assign(item,values,{photo:image,updatedAt:createdAt,updatedBy:actor});if(changed||values.scope==='personal'){item.people=[item.owner];item.joined=false;}return item.id;}
      case'event.cancel': item=manageEvent();if(item.deletedAt)throw Error('이미 삭제한 일정이에요.');Object.assign(item,{status:'cancelled',cancelledAt:createdAt,cancelledBy:actor});return item.id;
      case'event.restore': item=manageEvent();item.status=item.deletedAt?(item.deletedStatus||'active'):'active';delete item.deletedAt;delete item.deletedBy;delete item.deletedStatus;if(item.status==='active'){delete item.cancelledAt;delete item.cancelledBy;}return item.id;
      case'event.delete': item=manageEvent();item.deletedStatus=item.status||'active';item.deletedAt=createdAt;item.deletedBy=actor;return item.id;
      case'event.join': item=find(data.events,p.eventId);if(item.deletedAt||item.status==='cancelled'||item.scope==='personal')throw Error('함께 참여할 수 없는 일정이에요.');item.people=agenda.people(item);if(!item.people.includes(actor))item.people.push(actor);item.joined=item.people.length===2;return item.id;
      case'event.leave': item=find(data.events,p.eventId);if(item.deletedAt||item.status==='cancelled'||item.scope==='personal')throw Error('참여 상태를 바꿀 수 없는 일정이에요.');if(item.owner===actor)throw Error('등록한 일정은 취소하거나 수정할 수 있어요.');item.people=agenda.people(item).filter(p=>p!==actor);item.joined=false;return item.id;
      case'chat.read': {
        const unread=unreadMessages(state,actor);
        const last=unread.find(m=>m.id===p.messageId);
        if(!last)return actor;
        state.chatRead||={};state.chatRead[actor]=last.id;return last.id;
      }
      case'chat.send':return message({type:'text',text:text(p.text,1500)}).id;
      case'chat.photos': {
        const photos=postInputPhotos(p,options),caption=text(p.text,500,false);
        const sent=photos.map((image,index)=>message({id:'m'+id+'-'+index,type:'photo',photo:image,text:index===0?caption:''}));
        return sent[0].id;
      }
      case'letter.create': date(p.openAt);if(p.openAt<at.date)throw Error('오늘 이후의 날짜를 골라주세요.');state.letters||=[];item={id:'l'+id,from:actor,to:actor==='me'?'partner':'me',createdAt:at.date,openAt:p.openAt,title:'미래의 너에게',body:text(p.body,1000),photo:photo(p.photo,true,options.demo)};state.letters.push(item);message({type:'letter',letterId:item.id});return item.id;
      case'taste.create': if(!Array.isArray(p.answers)||p.answers.length!==BANK.length||p.answers.some(x=>x!==0&&x!==1))throw Error('내 취향을 세 가지 모두 골라주세요.');state.tasteRounds||=[];item={id:'q'+id,from:actor,createdAt,questions:clone(BANK),answers:[...p.answers],guesses:null,results:null};state.tasteRounds.push(item);message({type:'taste',roundId:item.id,title:'내 취향, 맞혀볼래?',text:'내가 뭘 골랐는지 맞혀봐',score:null});return item.id;
      case'taste.answer': item=find(state.tasteRounds||[],p.roundId);if(item.from===actor)throw Error('상대방이 맞혀볼 차례예요.');if(item.guesses)throw Error('이미 답한 취향이에요. 결과를 확인해주세요.');if(!Array.isArray(p.answers)||p.answers.length!==BANK.length||p.answers.some(x=>x!==0&&x!==1))throw Error('세 가지를 모두 골라주세요.');item.guesses=[...p.answers];item.results=item.questions.map((q,i)=>({question:q.title,guess:q.a[p.answers[i]],actual:q.a[item.answers[i]],match:p.answers[i]===item.answers[i]}));message({type:'taste',roundId:item.id,title:'취향 맞추기 결과',text:'답이 다른 것도 있네. 왜 골랐어?',score:item.results.filter(x=>x.match).length});return item.id;
      case'voice.send':if(!Number.isFinite(p.duration)||p.duration<=0||p.duration>10)throw Error('목소리는 최대 10초까지 담을 수 있어요.');if(typeof p.audioUrl!=='string'||p.audioUrl.length>3000000||!(/^(?:media:[a-f0-9]{32}|data:audio\/(?:webm|mp4|ogg|aac|mpeg)(?:;codecs=[\w.-]+)?;base64,[a-zA-Z0-9+/=]+)$/.test(p.audioUrl)))throw Error('녹음한 목소리를 확인해주세요.');return message({type:'voicePhoto',photo:photo(p.photo,false,options.demo),audioUrl:p.audioUrl,duration:p.duration}).id;
      case'task.save':{const who=Array.isArray(p.who)?[...new Set(p.who)]:[];if(!who.length||who.some(x=>!person(x)))throw Error('함께할 사람을 골라주세요.');const values={title:text(p.title,100),due:p.due?date(p.due):'',who};if(p.taskId){item=find(data.tasks,p.taskId);Object.assign(item,values)}else{item={id:'t'+id,...values,done:false,subtasks:[],owner:actor};data.tasks.unshift(item)}return item.id;}
      case'task.delete': {
        item=find(data.tasks,p.taskId);
        if(item.owner!==actor)throw Error('내가 등록한 할 일만 삭제할 수 있어요.');
        data.tasks=data.tasks.filter(task=>task!==item);
        return item.id;
      }
      case'task.toggle':item=find(data.tasks,p.taskId);if(!item.done&&item.subtasks?.some(s=>!s.done)){if(!p.completeChildren)throw Error('남은 세부 할 일도 함께 완료할지 확인해주세요.');item.subtasks.forEach(s=>s.done=true);}item.done=!item.done;return item.id;
      case'subtask.add':item=find(data.tasks,p.taskId);item.subtasks||=[];item.subtasks.push({id:'s'+id,text:text(p.text,200),done:false,author:actor});item.done=false;return item.id;
      case'subtask.update':{const task=find(data.tasks,p.taskId);item=find(task.subtasks||[],p.subtaskId);item.text=text(p.text,200);return item.id;}
      case'subtask.toggle':{const task=find(data.tasks,p.taskId);item=find(task.subtasks,p.subtaskId);item.done=!item.done;task.done=task.subtasks.every(s=>s.done);return item.id;}
      case'profile.save':Object.assign(data.people[actor],{name:text(p.name,20),bio:text(p.bio,80,false)});if(p.avatarURL!==undefined)data.people[actor].avatarURL=photo(p.avatarURL);return actor;
      default:throw Error('지원하지 않는 작업이에요.');
    }
  }
  function view(state,actor,now=Date.now()){
    const out=clone(state),today=clock(now).date;out.data.today=today;
    if(out.chatRead)out.chatRead=out.chatRead[actor]?{[actor]:out.chatRead[actor]}:{};
    for(const letter of [...(out.letters||[]),...(out.data.letters||[])])if(letter.from!==actor&&letter.openAt>today){letter.body='';letter.photo='';letter.locked=true;}
    for(const round of out.tasteRounds||[])if(round.from!==actor&&!round.guesses)delete round.answers;
    return out;
  }
  function photoPosts(posts){const seen=new Set();return posts.filter(post=>{if(!post.photo||seen.has(post.photo))return false;seen.add(post.photo);return true;});}
  function postInputPhotos(p,options={}){const values=p.photos!==undefined?p.photos:p.photo?[p.photo]:[];if(!Array.isArray(values)||!values.length)throw Error('먼저 사진을 골라주세요.');if(values.length>MAX_POST_PHOTOS)throw Error('사진은 최대 10장까지 올릴 수 있어요.');if(values.some(v=>typeof v!=='string')||values.reduce((n,v)=>n+v.length,0)>9000000)throw Error('사진 용량이 커요. 몇 장을 빼고 다시 시도해주세요.');return [...new Set(values.map(v=>photo(v,false,options.demo)))];}
  function postPhotos(post){return [...new Set((Array.isArray(post.photos)&&post.photos.length?post.photos:post.photo?[post.photo]:[]).filter(v=>typeof v==='string'&&v))];}
  function postDate(post){const at=Date.parse(post.createdAt);return Number.isFinite(at)?clock(at).date:post.date;}
  function photoItems(posts,identity=v=>v){const seen=new Set(),items=[];for(const post of posts)postPhotos(post).forEach((photo,photoIndex)=>{const key=identity(photo);if(seen.has(key))return;seen.add(key);items.push({...post,photo,photoIndex,date:postDate(post)});});return items;}
  function chatTimeline(state){const byDate=new Map(),raw=state.data.chatDays||[],days=Array.isArray(raw)?raw:Object.entries(raw).map(([date,value])=>({date,messages:Array.isArray(value)?value:value.messages||[]}));const add=(date,list)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Array.isArray(list))return;byDate.set(date,[...(byDate.get(date)||[]),...list]);};for(const day of days)add(day.date,day.messages);for(const [date,list]of Object.entries(state.chatExtras||{}))add(date,list);return [...byDate].sort(([a],[b])=>a.localeCompare(b)).map(([date,list])=>{const seen=new Set();return {date,messages:list.filter(m=>{if(!m.id)return true;if(seen.has(m.id))return false;seen.add(m.id);return true;}).map(m=>({...m,chatDate:date})).sort((a,b)=>String(a.time||'00:00').localeCompare(String(b.time||'00:00')))};}).filter(day=>day.messages.length);}
  function unreadMessages(state,actor){
    const incoming=chatTimeline(state).flatMap(group=>group.messages).filter(m=>m.id&&person(m.from)&&m.from!==actor);
    const cursor=incoming.findIndex(m=>m.id===state.chatRead?.[actor]);
    return incoming.slice(cursor+1);
  }
  const api={unreadMessages,perform,view,clock,BANK,photoPosts,postPhotos,postDate,photoItems,postInputPhotos,chatTimeline,MAX_POST_PHOTOS};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DumpModel=api;
})(typeof window!=='undefined'?window:globalThis);
