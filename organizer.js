(function(root){
  'use strict';
  const agenda=typeof module!=='undefined'&&module.exports?require('./agenda.js'):root.DumpAgenda;
  function create(c){
    const {data,state,esc,icon,photo,avatar,avatars,name,day,header,sheet,closeSheet,act,toast,render}=c;
    let draftPhoto='';
    const completedHere=new Set();
    async function taskAction(type,payload,button){
      const task=data.tasks.find(t=>t.id===payload.taskId),wasRetained=completedHere.has(task.id);
      const finishing=type==='task.toggle'?!task.done:!task.subtasks.find(s=>s.id===payload.subtaskId)?.done&&task.subtasks.every(s=>s.done||s.id===payload.subtaskId);
      if(finishing)completedHere.add(task.id);
      const result=await act(type,payload,button);
      if(!result&&!wasRetained)completedHere.delete(task.id);
      return result;
    }
    const labels={together:'함께',personal:'개인',pending:'함께 제안',cancelled:'취소'};
    const chip=e=>`<span class="event-kind is-${agenda.kind(e)}">${labels[agenda.kind(e)]}</span>`;
    const breakdown=items=>Object.entries(agenda.counts(items)).filter(([,n])=>n).map(([k,n])=>`${labels[k]} ${n}`).join(' · ');
    const eventsOn=date=>agenda.sort(agenda.visible(data.events).filter(e=>agenda.onDate(e,date)));
    const peopleFor=agenda.people;
    function calendarPeople(date){return [...new Set(agenda.live(data.events).filter(e=>agenda.onDate(e,date)).flatMap(peopleFor))];}
    function calendarCell(date,number){
      const items=agenda.live(eventsOn(date)),ps=calendarPeople(date),joint=items.find(e=>agenda.kind(e)==='together');
      return `<button class="cal-day ${date===data.today?'today':''} ${date===state.selectedDate?'selected':''} ${ps.length?'has-people':''}" data-action="select-day" data-date="${date}" aria-label="${day(date)}${items.length?' · 일정 '+items.length+'개 · '+breakdown(items):''}"><span class="cal-number">${number}</span><i class="cal-people ${joint?'is-together':''}" aria-hidden="true">${ps.length?avatars(joint?peopleFor(joint):ps,16):''}</i>${items.length>1?`<em class="cal-count">${items.length}</em>`:''}</button>`;
    }
    function joinHTML(e){
      const kind=agenda.kind(e),ps=peopleFor(e);
      if(kind==='cancelled')return chip(e);
      if(kind==='personal')return `<span class="event-personal">${avatars(ps,25)} ${esc(name(e.owner))}만</span>`;
      if(kind==='together')return `<button class="joined-label" data-action="event" data-id="${e.id}">${avatars(ps,28)} 함께</button>`;
      return `${avatars(ps,27)}${ps.includes(state.me)?'<span class="join-wait">상대방을<br>기다리는 중</span>':`<button class="join-button" data-action="join" data-id="${e.id}">함께하기</button>`}`;
    }
    function eventCard(e){
      const kind=agenda.kind(e),ps=peopleFor(e);
      return `<article class="day-event is-${kind}"><button class="day-event-open" data-action="event" data-id="${e.id}"><time>${esc(e.time)}</time><span class="day-event-copy"><span class="day-event-heading"><b>${esc(e.title)}</b>${chip(e)}</span><small>${esc(name(e.owner))} 등록 · ${esc(e.place||'장소 미정')}</small>${e.endDate?`<span class="event-detail-hint">${period(e)}</span>`:''}${e.details?'<span class="event-detail-hint">준비·이동 메모 있음</span>':''}</span>${e.photo?photo(e.photo,'day-event-thumb'):icon('chevron',15)}</button><div class="day-event-footer"><span>${avatars(ps,23)}<small>${ps.map(p=>esc(name(p))).join(' · ')}</small></span>${kind==='pending'?(ps.includes(state.me)?'<small>함께하기 기다리는 중</small>':`<button class="join-button" data-action="join" data-id="${e.id}">함께하기</button>`):`<small>${kind==='together'?'둘 다 참여':kind==='personal'?'개인 일정':'취소된 일정'}</small>`}</div></article>`;
    }
    function upcomingRow(group){return `<button class="upcoming-row upcoming-day" data-action="calendar-go" data-date="${group.date}"><span class="mini-date">${group.date.slice(5).replace('-','/')}</span><span class="upcoming-date-copy"><b>${day(group.date)} <em>일정 ${group.items.length}</em></b>${group.items.slice(0,3).map(e=>`<span class="upcoming-event-line"><time>${esc(e.time)}</time><span>${esc(e.title)}</span>${chip(e)}</span>`).join('')}${group.items.length>3?`<small>외 ${group.items.length-3}개 · 날짜를 눌러 모두 보기</small>`:''}</span>${icon('chevron',15)}</button>`;}
    function calendar(){
      const [y,m]=state.month.split('-').map(Number),first=new Date(y,m-1,1),n=new Date(y,m,0).getDate(),blank=(first.getDay()+6)%7;
      const cells=Array(blank).fill('<span></span>');for(let d=1;d<=n;d++)cells.push(calendarCell(`${state.month}-${String(d).padStart(2,'0')}`,d));
      const sampleDate=root.DumpRuntime?.mode==='demo'?[...new Set(agenda.visible(data.events).map(e=>e.date))].sort().at(-1):null;
      const sampleJump=sampleDate?`<button class="ghost sample-calendar-jump" data-action="calendar-go" data-date="${sampleDate}">예시 일정 있는 날 보기</button>`:'';
      const emptyDay=`<div class="empty${sampleDate?' sample-calendar-empty':''}">등록된 일정이 없어요.<br>${sampleJump}<button class="ghost" data-action="new-event">${icon('plus',16)} 일정 추가</button></div>`;
      const all=eventsOn(state.selectedDate),groups=agenda.after(data.events,state.selectedDate),trash=data.events.filter(e=>e.deletedAt&&agenda.canManage(e,state.me));
      return `${header('일정','new-event')}<div class="heading-context calendar-sub">${avatars(['partner','me'],26)} <span>둘의 일정, 각자의 하루</span></div></header><div class="month-heading"><button data-action="month" data-dir="-1" aria-label="이전 달">${icon('back')}</button><div><b>${m}월</b><small>${y}</small></div><button data-action="month" data-dir="1" aria-label="다음 달">${icon('chevron')}</button></div><div class="calendar-grid">${['월','화','수','목','금','토','일'].map(x=>`<span class="weekday">${x}</span>`).join('')}${cells.join('')}</div><div class="selected-day"><b>${day(state.selectedDate)}</b><small>일정 ${all.length}</small></div>${all.length?`<p class="day-breakdown">${breakdown(all)}</p>`:''}${all.length?`<div class="day-event-list">${all.map(eventCard).join('')}</div><button class="day-add" data-action="new-event">${icon('plus',15)} 이 날짜에 일정 추가</button>`:emptyDay}<div class="upcoming-list"><div class="section-label">다가오는 약속 <small>${state.selectedDate.slice(5).replace('-','/')} 이후</small></div>${groups.slice(0,3).map(upcomingRow).join('')||'<p class="form-note">선택한 날짜 이후의 일정이 없어요.</p>'}${groups.length>3?'<button class="ghost" data-action="agenda-upcoming">다가오는 날짜 모두 보기 '+icon('chevron',14)+'</button>':''}${trash.length?`<button class="ghost" data-action="agenda-trash">삭제한 일정 ${trash.length}</button>`:''}</div>`;
    }
    const period=e=>day(e.date)+(e.endDate&&e.endDate!==e.date?' ~ '+day(e.endDate):'');
    function eventSheet(id){
      const e=data.events.find(e=>e.id===id&&!e.deletedAt);if(!e)return;
      const ps=peopleFor(e),kind=agenda.kind(e),manage=agenda.canManage(e,state.me);
      let participation='';
      if(kind==='pending'&&!ps.includes(state.me))participation=`<button class="primary" data-action="join" data-id="${id}" data-in-sheet="1">함께하기 ${icon('arrow',18)}</button>`;
      if(kind==='together'&&e.owner!==state.me)participation=`<button class="secondary" data-action="agenda-leave" data-id="${id}">내 참여 취소</button>`;
      sheet(`${e.photo?photo(e.photo,'join-event-photo wide'):''}<div class="event-sheet-head">${chip(e)}<small>${esc(name(e.owner))} 등록</small></div><h3 class="event-sheet-title">${esc(e.title)}</h3><div class="event-meta">${icon('calendar',17)} ${period(e)} · ${esc(e.time)}</div><div class="event-meta">${icon('location',17)} ${esc(e.place||'장소 미정')}</div>${e.note?`<p class="event-sheet-note">${esc(e.note)}</p>`:''}${e.details?`<section class="event-detail-notes"><h4>준비·이동 메모</h4><ul>${e.details.split(/\n/).filter(x=>x.trim()).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>`:''}<div class="event-meta">${avatars(ps,38)} <span>${kind==='personal'?esc(name(e.owner))+'의 개인 일정':kind==='cancelled'?'취소된 일정':kind==='together'?'함께하는 일정':'상대방의 함께하기를 기다리는 중'}</span></div>${participation}${manage?`<div class="event-actions"><button class="secondary" data-action="agenda-edit" data-id="${id}">${icon('edit',16)} 일정 수정</button><button class="secondary" data-action="${kind==='cancelled'?'agenda-restore':'agenda-cancel'}" data-id="${id}">${kind==='cancelled'?'취소 되돌리기':'일정 취소'}</button></div><button class="event-delete" data-action="agenda-delete" data-id="${id}">일정 삭제</button>`:'<p class="form-note">개인 일정은 등록한 사람만 수정할 수 있어요.</p>'}${e.updatedBy?`<p class="form-note">${esc(name(e.updatedBy))}님이 수정한 일정이에요.</p>`:''}`,'일정 상세');
    }
    function editEvent(id,range){
      const e=data.events.find(e=>e.id===id),start=range?.start||e?.date||state.selectedDate;
      if(e&&!agenda.canManage(e,state.me))return toast('개인 일정은 등록한 사람만 수정할 수 있어요.');draftPhoto=e?.photo||'';
      sheet(`<form data-form="event" data-id="${id||''}"><label class="field">어떤 일정인가요?<input name="title" placeholder="일정 이름" value="${esc(e?.title||'')}" required maxlength="60"></label><label class="field">일정 종류<select name="scope"><option value="personal" ${!e||e.scope==='personal'?'selected':''}>내 개인 일정</option><option value="together" ${e&&e.scope!=='personal'?'selected':''}>함께할 일정 제안</option></select></label><div class="event-date-fields"><label class="field">시작일<input type="date" name="date" value="${esc(start)}" required></label><label class="field">종료일 <small>선택</small><input type="date" name="endDate" value="${esc(range?.end||e?.endDate||'')}" min="${esc(start)}"></label><label class="field">시간<input type="time" name="time" value="${e?.time||'17:30'}" required></label></div><label class="field">장소<input name="place" placeholder="장소를 남겨주세요" value="${esc(e?.place||'')}" maxlength="80"></label><label class="field">메모 <small>선택</small><textarea name="note" placeholder="일정에 대해 남길 말" maxlength="500">${esc(e?.note||'')}</textarea></label><label class="field">준비·이동 메모 <small>선택</small><textarea name="details" placeholder="09:50까지 수리점 도착&#10;카메라 본체와 배터리 챙기기" maxlength="1000" rows="3">${esc(e?.details||'')}</textarea><span class="field-hint">준비물이나 도착 시간을 한 줄씩 적어요. 이 일정 안에만 표시돼요.</span></label><div id="event-compose-photo">${draftPhoto?photo(draftPhoto,'event-draft-photo'):''}</div><label class="event-photo-label" for="event-photo-file">${icon('photo',17)} 일정 사진 ${draftPhoto?'바꾸기':'추가'} <small>선택</small></label><input id="event-photo-file" type="file" accept="image/*" hidden><button class="primary" type="submit">${e?'변경 저장':'일정 추가'}</button></form>`,e?'일정 수정':'새 일정');
      const input=document.getElementById('event-photo-file');
      const form=input.form,end=form.elements.endDate;
      form.elements.date.addEventListener('input',()=>{end.min=form.elements.date.value;});input.addEventListener('change',async()=>{if(!input.files[0])return;try{const image=await root.DumpMedia.image(input.files[0]);if(!input.isConnected)return;draftPhoto=image;document.getElementById('event-compose-photo').innerHTML=photo(image,'event-draft-photo');}catch(error){toast(error.message)}});
    }
    function eventPayload(fd,id){return {title:String(fd.get('title')||''),date:String(fd.get('date')||''),endDate:String(fd.get('endDate')||''),time:String(fd.get('time')||''),scope:String(fd.get('scope')||'personal'),place:String(fd.get('place')||''),note:String(fd.get('note')||''),details:String(fd.get('details')||''),photo:draftPhoto,...(id?{eventId:id}:{})};}
    function taskCard(t){
      const subs=t.subtasks||[],completed=subs.filter(s=>s.done).length,open=state.expandedTaskId===t.id;
      return `<article class="task-card ${t.done?'is-done':''} ${open?'is-open':''}"><div class="task-card-head"><button class="check-circle ${t.done?'checked':''}" data-action="task-done" data-id="${t.id}" aria-label="${esc(t.title)} ${t.done?'다시 진행':'완료하기'}" aria-pressed="${t.done}">${t.done?icon('check',18):''}</button><button class="task-open" data-action="task-details" data-id="${t.id}" aria-expanded="${open}" aria-controls="detail-${t.id}"><b>${esc(t.title)}</b><small>${t.due?day(t.due):'기한 없음'}${subs.length?(t.done?' · 세부 모두 완료':' · 세부 '+completed+'/'+subs.length+' 완료'):t.done?' · 완료':''}</small></button>${avatars(t.who?.length?t.who:['me'],28)}${open&&!subs.length?`<button class="task-edit-empty" data-action="edit-task" data-id="${t.id}" aria-label="${esc(t.title)} 수정">${icon('edit',15)}</button>`:''}<button class="task-expand" data-action="task-details" data-id="${t.id}" aria-label="${esc(t.title)} 세부 내용 ${open?'접기':'보기'}">${icon(open?'down':'chevron',15)}</button></div>${!open&&subs.length?`<button class="task-preview" data-action="task-details" data-id="${t.id}">${subs.slice(0,2).map(s=>`<span class="${s.done?'done':''}">${icon(s.done?'check':'task',12)} ${esc(s.text)}</span>`).join('')}${subs.length>2?`<small>외 ${subs.length-2}개 · 펼쳐보기</small>`:''}</button>`:''}${open?`<div class="task-detail${subs.length?'':' is-empty'}" id="detail-${t.id}">${subs.length?`<div class="task-detail-label"><b>세부 할 일</b><span>${completed} / ${subs.length}</span><button data-action="edit-task" data-id="${t.id}">${icon('edit',14)} 할 일 수정</button></div><div class="task-progress"><i style="width:${completed/subs.length*100}%"></i></div>`:''}${subs.map(s=>`<div class="subtask ${s.done?'done':''}"><button class="check-circle ${s.done?'checked':''}" data-action="subtask" data-id="${t.id}" data-sub="${s.id}" aria-label="${esc(s.text)} 완료 상태" aria-pressed="${s.done}">${s.done?icon('check',18):''}</button><button class="subtask-text" data-action="edit-subtask" data-id="${t.id}" data-sub="${s.id}" aria-label="${esc(s.text)} 이름 수정"><span class="subtask-label">${esc(s.text)}</span><span class="subtask-edit-icon" aria-hidden="true">${icon('edit',14)}</span></button></div>`).join('')}<form class="subtask-input" data-form="subtask" data-id="${t.id}">${icon('plus',19)}<input name="text" placeholder="세부 할 일 추가" aria-label="${esc(t.title)} 세부 할 일 추가" maxlength="200" autocomplete="off"><button type="submit" aria-label="세부 할 일 추가">${icon('arrow',17)}</button></form></div>`:''}</article>`;
    }
    function tasks(){const list=data.tasks.filter(t=>state.taskMode==='done'?t.done:!t.done||completedHere.has(t.id)).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));return `${header('할 일','new-task')}<div class="task-controls"><button class="text-tab ${state.taskMode==='open'?'active':''}" data-action="task-mode" data-mode="open">진행 중 ${data.tasks.filter(t=>!t.done).length}</button><button class="text-tab ${state.taskMode==='done'?'active':''}" data-action="task-mode" data-mode="done">완료 ${data.tasks.filter(t=>t.done).length}</button></div></header><p class="task-help">할 일을 누르면 세부 목록을 펼쳐볼 수 있어요.</p><section class="task-cards">${list.map(taskCard).join('')||'<div class="empty">'+(state.taskMode==='done'?'완료한 일이 아직 없어요.':'진행 중인 할 일이 없어요.')+'</div>'}</section>`;}
    function editSubtask(taskId,subtaskId){const task=data.tasks.find(t=>t.id===taskId),sub=task?.subtasks?.find(s=>s.id===subtaskId);if(!sub){toast('세부 할 일을 찾지 못했어요. 다시 열어주세요.');return;}sheet(`<form data-form="subtask-edit" data-id="${taskId}" data-sub="${subtaskId}"><label class="field">세부 할 일<input name="text" value="${esc(sub.text)}" maxlength="200" required autocomplete="off"></label><button class="primary" type="submit">변경 저장</button></form>`,'세부 할 일 수정');}
    async function eventAction(type,id,button){if(!await act(type,{eventId:id},button))return;closeSheet();render(true);toast(type==='event.delete'?'일정을 삭제했어요. 아래 삭제한 일정에서 되돌릴 수 있어요.':type==='event.cancel'?'일정을 취소했어요. 기록은 남겨두었어요.':type==='event.leave'?'내 참여를 취소했어요.':'일정을 되돌렸어요.');}
    function confirmEvent(id,type){const e=data.events.find(e=>e.id===id);if(!e)return;sheet(`<div class="organizer-confirm"><h3>${esc(e.title)}</h3><p>${type==='delete'?'달력에서 숨기고 삭제한 일정에 보관할까요?':'일정을 취소할까요? 취소 기록은 남아 있어요.'}</p><button class="primary" data-action="agenda-confirm-${type}" data-id="${id}">${type==='delete'?'일정 삭제':'일정 취소'}</button><button class="ghost" data-action="event" data-id="${id}">돌아가기</button></div>`,type==='delete'?'일정 삭제':'일정 취소');}
    async function handle(action,el){
      const id=el.dataset.id;
      switch(action){
        case'calendar-go':closeSheet();state.selectedDate=el.dataset.date;state.month=el.dataset.date.slice(0,7);render();return true;
        case'event':eventSheet(id);return true;
        case'new-event':editEvent();return true;
        case'agenda-edit':editEvent(id);return true;
        case'agenda-delete':confirmEvent(id,'delete');return true;
        case'agenda-cancel':confirmEvent(id,'cancel');return true;
        case'agenda-confirm-delete':await eventAction('event.delete',id,el);return true;
        case'agenda-confirm-cancel':await eventAction('event.cancel',id,el);return true;
        case'agenda-restore':await eventAction('event.restore',id,el);return true;
        case'agenda-leave':await eventAction('event.leave',id,el);return true;
        case'join':if(await act('event.join',{eventId:id},el)){render(true);if(el.dataset.inSheet)eventSheet(id);toast('두 사람의 함께할 일정이 되었어요.');}return true;
        case'agenda-upcoming':sheet(agenda.after(data.events,state.selectedDate).map(upcomingRow).join(''),'다가오는 날짜');return true;
        case'agenda-trash':sheet(data.events.filter(e=>e.deletedAt&&agenda.canManage(e,state.me)).map(e=>`<div class="trash-row"><span><b>${esc(e.title)}</b><small>${day(e.date)}</small></span><button data-action="agenda-restore" data-id="${e.id}">되돌리기</button></div>`).join(''),'삭제한 일정');return true;
        case'task-details':state.expandedTaskId=state.expandedTaskId===id?null:id;render(true);return true;
        case'task-delete': {
          const task=data.tasks.find(task=>task.id===id&&task.owner===state.me);
          if(!task)return true;
          sheet(`<div class="organizer-confirm"><h3>${esc(task.title)}</h3><p>이 할 일과 세부 목록을 삭제할까요?</p><button class="primary" data-action="task-confirm-delete" data-id="${id}">할 일 삭제</button><button class="ghost" data-action="edit-task" data-id="${id}">돌아가기</button></div>`,'할 일 삭제');
          return true;
        }
        case'task-confirm-delete':
          if(await act('task.delete',{taskId:id},el)){completedHere.delete(id);state.expandedTaskId=null;closeSheet();render(true);toast('할 일을 삭제했어요.');}
          return true;
        case'edit-subtask':editSubtask(id,el.dataset.sub);return true;
        case'task-done':{const t=data.tasks.find(t=>t.id===id),remaining=t.subtasks?.filter(s=>!s.done).length||0;if(!t.done&&remaining){sheet(`<div class="organizer-confirm"><h3>${esc(t.title)}</h3><p>남은 세부 할 일 ${remaining}개도 함께 완료할까요?</p><button class="primary" data-action="task-complete-all" data-id="${id}">세부 할 일까지 모두 완료</button><button class="ghost" data-action="close-sheet">아직 진행할게요</button></div>`,'할 일 완료');return true;}if(await taskAction('task.toggle',{taskId:id},el)){render(true);toast(data.tasks.find(x=>x.id===id).done?'완료했어요.':'다시 진행 중으로 바꿨어요.');}return true;}
        case'task-complete-all':if(await taskAction('task.toggle',{taskId:id,completeChildren:true},el)){closeSheet();state.expandedTaskId=id;render(true);toast('세부 할 일까지 모두 완료했어요.');}return true;
        case'subtask':{if(!await taskAction('subtask.toggle',{taskId:id,subtaskId:el.dataset.sub},el))return true;const t=data.tasks.find(t=>t.id===id);render(true);if(t.done)toast('세부 할 일을 모두 완료했어요.');return true;}
        default:return false;
      }
    }
    let drag,suppressClick=false;
    const dragDay=e=>e.target.closest?.('.calendar-grid .cal-day');
    function resetDrag(){
      drag?.grid.querySelectorAll('.range-preview').forEach(cell=>cell.classList.remove('range-preview'));
      drag=null;
    }
    function mountRangeSelection(){
      document.addEventListener('pointerdown',e=>{
        suppressClick=false;resetDrag();
        const cell=dragDay(e);
        if(cell&&e.pointerType==='mouse'&&e.button===0)drag={pointer:e.pointerId,grid:cell.parentElement,start:cell.dataset.date};
      });
      document.addEventListener('pointermove',e=>{
        if(!drag||drag.pointer!==e.pointerId)return;
        const cell=dragDay(e),end=cell?.parentElement===drag.grid?cell.dataset.date:null;
        if(end&&end!==drag.start)drag.moved=true;
        const [from,to]=[drag.start,end||drag.start].sort();
        drag.grid.querySelectorAll('.cal-day').forEach(day=>day.classList.toggle('range-preview',!!end&&drag.moved===true&&day.dataset.date>=from&&day.dataset.date<=to));
      });
      document.addEventListener('pointerup',e=>{
        if(!drag||drag.pointer!==e.pointerId)return;
        const {grid,start,moved}=drag,cell=dragDay(e);
        resetDrag();
        if(!moved)return;
        suppressClick=true;
        if(cell?.parentElement!==grid||cell.dataset.date===start)return;
        const [from,end]=[start,cell.dataset.date].sort();
        editEvent(undefined,{start:from,end});
      });
      document.addEventListener('click',e=>{
        if(!suppressClick||!e.detail||!dragDay(e))return;
        suppressClick=false;e.preventDefault();e.stopImmediatePropagation();
      },true);
      document.addEventListener('pointercancel',resetDrag);
      document.addEventListener('keydown',e=>{if(e.key==='Escape')resetDrag();});
      root.addEventListener('blur',resetDrag);
    }
    const actions=new Set(['event','new-event','join','calendar-go','task-done','subtask','edit-subtask','task-details','task-delete','task-confirm-delete','task-complete-all','agenda-edit','agenda-delete','agenda-cancel','agenda-confirm-delete','agenda-confirm-cancel','agenda-restore','agenda-leave','agenda-upcoming','agenda-trash']);
    return {calendar,calendarCell,calendarPeople,peopleFor,joinHTML,tasks,eventSheet,editEvent,eventPayload,handle,mountRangeSelection,rangeSelecting:()=>drag?.moved===true,leaveTasks(){completedHere.clear()},handles:action=>actions.has(action)};
  }
  const api={create};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.DumpOrganizer=api;
})(typeof window!=='undefined'?window:globalThis);
