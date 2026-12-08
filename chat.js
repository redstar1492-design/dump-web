(function () {
  let host, ctx, replyTimer, tasteTimer, sealTimer, playingId, playingAudio, speechTimer;
  let letterDraft, tasteRound, voiceDraft, photoDraft, voiceCapture, activePointer, voiceRead = 0, holding = false;
  const photos = ['coast', 'couple', 'shadows', 'train', 'sea', 'mirror', 'flowers', 'cafe', 'picnic', 'rain'];
  const questions = [
    { title: '아무 약속 없는 토요일, 나는?', a: ['늦잠 자고 느긋한 브런치', '일찍 일어나 바다로 출발'], actual: 1, note: '늦게 가면 차 막혀서.' },
    { title: '우리 여행의 마지막 한 장은?', a: ['둘이 나란히 나온 셀카', '너 몰래 찍은 자연스러운 모습'], actual: 1, note: '셀카 말고 그냥 찍은 사진이 좋더라.' },
    { title: '조금 지친 날, 내가 듣고 싶은 말은?', a: ['오늘도 정말 잘했어', '일단 맛있는 거 먹으러 가자'], actual: 0, note: '일단 좀 쉬고 싶어서.' }
  ];
  const esc = value => ctx.esc(String(value == null ? '' : value));
  const icon = (name, size) => ctx.icon(name, size || 20);
  const currentUser = () => ctx.state.me === 'partner' ? 'partner' : 'me';
  const otherUser = () => currentUser() === 'me' ? 'partner' : 'me';
  const pad = n => String(n).padStart(2, '0');
  function iso(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
  function today() { return window.DumpModel.clock(Date.now()).date; }
  function dateText(value, withYear) {
    const d = new Date(`${String(value).slice(0, 10)}T12:00:00`);
    if (isNaN(d.getTime())) return value;
    return `${withYear ? d.getFullYear() + '년 ' : ''}${d.getMonth() + 1}월 ${d.getDate()}일 ${['일', '월', '화', '수', '목', '금', '토'][d.getDay()]}요일`;
  }
  function save() { return ctx.save(); }
  async function commit(type,payload,button){if(button)button.disabled=true;try{return await window.DumpRuntime.perform(type,payload)}catch(e){ctx?.toast(e.message||'저장하지 못했어요.');return null}finally{if(button)button.disabled=false}}
  const real=()=>window.DumpRuntime.mode==='workspace';
  const pairPaused=()=>!!window.DumpRuntime.connection?.partnerSafety?.paused;
  const canReport=()=>real()&&!!window.DumpRuntime.connection?.partnerSafety?.canManage;
  const audition=()=>!real()&&['1','qwen','reply'].includes(new URLSearchParams(location.search).get('voices'));
  const photoReplyReview=()=>audition()&&['qwen','reply'].includes(new URLSearchParams(location.search).get('voices'));
  const selectedTake=()=>!real()&&window.DUMP_PHOTO_REPLY_SAMPLE;
  let auditionEntered=false, auditionJump=false, forceLatest=false;
  const scrollMemory=new WeakMap();
  let chatQueue=null;
  function queueView(){
    let item=chatQueue?.read().item;const box=host?.querySelector('.chat-pending');
    if(!box)return;
    if(item&&!chatQueue.busy()&&messages().some(message=>message.id==='m'+item.id&&message.from===currentUser()&&message.text===item.text)){chatQueue.finish(item.id);item=null;}
    box.innerHTML=item?`<p>${esc(item.text)}</p><span>${chatQueue.busy()?'보내는 중…':'전송을 확인하지 못했어요. 이미 전달됐을 수 있어요.'}</span><button type="button" data-chat-action="retry-text" ${chatQueue.busy()?'disabled':''}>다시 보내기</button><button type="button" data-chat-action="discard-text" ${chatQueue.busy()?'disabled':''}>재시도 그만하기</button>`:'';
    const previous=chatQueue?.previous()||[];
    if(previous.length)box.insertAdjacentHTML('beforeend',`<details><summary>이전 공간에 남은 메시지 확인</summary><span>다른 공간으로 보내지 않아요. 필요한 내용은 따로 보관해 주세요.</span>${previous.map(value=>(value.item?`<p>전송 미확인 · ${esc(value.item.text)}</p>`:'')+(value.draft?`<p>작성 중 · ${esc(value.draft)}</p>`:'')).join('')}</details>`);
    box.hidden=!item&&!previous.length;
    const paused=pairPaused(),send=host.querySelector('.chat-send');if(send)send.disabled=!!item||paused;
    const retry=box.querySelector('[data-chat-action="retry-text"]');if(retry&&paused)retry.disabled=true;
  }
  async function flushText(queue=chatQueue){
    if(!queue||queue.busy()||pairPaused())return;
    const runtime=window.DumpRuntime,context=ctx;
    try{const operation=queue.send(item=>runtime.perform('chat.send',{text:item.text},{opId:item.id,context:queue.context}));queueView();if(await operation&&ctx===context){forceLatest=true;render();}}
    catch(error){if(ctx===context)ctx?.toast(error.message||'메시지를 보내지 못했어요.');}
    finally{if(chatQueue?.key===queue.key)queueView();}
  }
  function voiceScene(){if(photoReplyReview())return window.DumpDemoUpdates.voiceScenes[0];const key=new URLSearchParams(location.search).get('clip');return window.DumpDemoUpdates.voiceScenes.find(s=>s.key===key)||window.DumpDemoUpdates.voiceScenes[0];}
  function voiceSceneNav(){if(!audition())return '';if(photoReplyReview())return '<div class="chat-voice-audition chat-voice-selected"><p>준영이 보낸 사진과 목소리 <small>아정의 톡 화면</small></p></div>';return '<div class="chat-voice-audition"><p>사진을 눌러 들어보세요 <small>이전 샘플 · 사용 제외</small></p><div>'+window.DumpDemoUpdates.voiceScenes.map((s,i)=>{const url=new URL(location.href);url.searchParams.set('demo','1');url.searchParams.set('tab','talk');url.searchParams.set('voices','1');url.searchParams.set('clip',s.key);url.searchParams.delete('intro');return '<a href="'+esc(url.href)+'" '+(ctx.state.chatDate===s.date?'aria-current="page"':'')+'><span>0'+(i+1)+'</span> '+s.label+' <small>'+window.DUMP_SAMPLE_AUDIO[s.clip].seconds+'초</small></a>';}).join('')+'</div></div>';}


  function groups() {
    const take=selectedTake(),scene={
      'chat-100-1':{from:'partner',text:'아까 찍은 거 보내줘ㅋㅋ'},
      'chat-100-2':{from:'me',text:'이거 잘 나왔더라'},
      'chat-100-3':{from:'me',audioUrl:take?.url,duration:take?.seconds,sampleTake:'보이스 포토',text:''},
      'chat-100-4':{from:'partner',text:'ㅋㅋㅋ 이거 원본도 보내줘'}
    };
    return window.DumpModel.chatTimeline(ctx.state).map(group=>({...group,messages:group.messages.filter(m=>!photoReplyReview()||!['chat-100-5','chat-100-6'].includes(m.id)).map(m=>take&&group.date===window.DumpDemoUpdates.voiceScenes[0].date&&scene[m.id]?{...m,...scene[m.id]}:m)}));
  }
  function allDates(){return groups().map(group=>group.date);}
  function messages(){return groups().flatMap(group=>group.messages);}
  function timelineHTML(){return groups().map(group=>'<section class="chat-day-group" data-chat-date="'+esc(group.date)+'"><div class="chat-date-separator"><time datetime="'+esc(group.date)+'">'+esc(dateText(group.date,true))+'</time></div><div class="chat-messages">'+group.messages.map(renderMessage).join('')+'</div></section>').join('')||'<div class="chat-empty"><span>♡</span><p>아직 대화가 없어요</p></div>';}
  function rememberScroll(){
    const area=host?.querySelector('.chat-timeline');if(!area||!ctx)return;
    const y=area.getBoundingClientRect().top,anchor=[...area.querySelectorAll('[data-message-id]')].find(el=>el.getBoundingClientRect().bottom>y);
    const draft=host.querySelector('[name="message"]')?.value||'';
    try{chatQueue?.draft(draft);}catch{ctx.toast('작성 중인 메시지를 이 브라우저에 보관하지 못했어요.');}
    scrollMemory.set(ctx.state,{bottom:area.scrollHeight-area.scrollTop-area.clientHeight<80,top:area.scrollTop,id:anchor?.dataset.messageId,draft,offset:anchor?anchor.getBoundingClientRect().top-y:0});
  }
  function allLetters() { return [...(Array.isArray(ctx.data.letters) ? ctx.data.letters : []), ...(ctx.state.letters || [])]; }
  function findLetter(id) { return allLetters().find(letter => String(letter.id) === String(id)); }
  function picture(key, className, extra) {
    if (/^(blob:|data:image\/)/.test(key || '')) return `<div class="${esc(className || '')}" style="background-image:url('${esc(key)}')" ${extra || ''}></div>`;
    return ctx.photo(key || (real()?'':'coast'), className || '', extra || '');
  }
  function wave(count = 25) { return `<span class="chat-wave" aria-hidden="true">${Array.from({ length: count }, (_, i) => `<i style="--h:${[7, 12, 9, 20, 15, 26, 10, 18, 24, 12, 28, 18, 9, 22, 14, 25, 17, 10, 20, 14, 24, 11, 18, 8, 13][i % 25]}px;--i:${i}"></i>`).join('')}</span>`; }
  function renderMessage(message, index, list) {
    const mine = message.from === currentUser(), id = message.id || `message-${index}`;
    let content;
    const voiceLabel=message.sampleTake||(!real()&&Object.values(window.DUMP_SAMPLE_AUDIO).some(c=>c.url===message.audioUrl&&c.reviewStatus==='rejected')?'기존 샘플 · 사용 제외':'보이스 포토');
    if(real()&&['photo','voicePhoto'].includes(message.type)&&!message.photo){
      content='<div class="chat-text-bubble">사진을 볼 수 없어요.</div>';
    }else if (message.type === 'photo' || message.type === 'voicePhoto') {
      const excludedSample=!real()&&(Object.values(window.DUMP_SAMPLE_AUDIO).some(c=>c.url===message.audioUrl&&c.reviewStatus==='rejected')||(message.audioUrl===window.DUMP_PHOTO_REPLY_SAMPLE?.url&&window.DUMP_PHOTO_REPLY_SAMPLE.status!=='accepted'));
      const voice = message.type === 'voicePhoto'&&!excludedSample&&(!real()||!!message.audioUrl);
      content = `<div class="chat-photo-message ${voice ? 'chat-photo-voice' : ''}"><button class="chat-image-button" data-chat-action="open-photo" data-photo="${esc(message.photo || 'coast')}" data-voice="${voice}" aria-label="${voice ? '목소리가 담긴 사진 크게 보기' : '사진 크게 보기'}"${voice?' aria-describedby="voice-hint-'+esc(id)+'"':''}>${picture(message.photo, 'chat-message-photo')}<span class="chat-image-expand">${icon(voice?'volume':'photo', 15)}</span>${voice?`<span class="chat-image-voice-hint" id="voice-hint-${esc(id)}">${icon('volume',13)} 사진을 누르면 음성 재생 · ${message.duration || 7}초</span>`:''}</button>${voice ? `<div class="chat-photo-caption"><span>${icon('volume', 12)} ${esc(voiceLabel)}</span><span>${message.duration || 7}초</span></div><button class="chat-voice-player ${playingId === String(id) ? 'is-playing' : ''}" data-chat-action="play-voice" data-voice-id="${esc(id)}" aria-label="목소리 ${playingId === String(id) ? '멈추기' : '재생'}"><span class="chat-play-circle">${icon(playingId === String(id) ? 'pause' : 'play', 17)}</span>${wave()}<span class="chat-voice-time">0:${pad(message.duration || 7)}</span></button>` : ''}${message.text ? `<div class="chat-photo-note">${esc(message.text)}</div>` : ''}</div>`;
    } else if (message.type === 'letter') {
      const letter = findLetter(message.letterId), unlocked = letter && String(letter.openAt).slice(0, 10) <= (!real()&&ctx.state.demoNowISO || today());
      content = `<button class="letter-chat-card ${message.justSealed ? 'is-sealed' : ''}" data-chat-action="open-letter" data-letter="${esc(message.letterId)}"><span class="letter-card-top"><span class="letter-tiny-label">TO. ${mine ? '미래의 너에게' : '미래의 나에게'}</span>${icon(unlocked ? 'mail' : 'lock', 17)}</span><span class="letter-envelope"><span class="letter-envelope-fold"></span><span class="letter-seal">${icon('heart', 17)}</span></span><strong>${unlocked ? '열어볼 수 있는 편지' : '조금 뒤에, 열어봐'}</strong><span class="letter-open-date">${letter ? dateText(letter.openAt).replace(/ [일월화수목금토]요일$/, '') : '미래의 우리에게'} ${unlocked ? '· 열어보기' : '공개'}</span><span class="letter-card-bottom">정한 날짜에 열어봐요 ${icon('chevron', 14)}</span></button>`;
    } else if (message.type === 'taste') {
      const completed=message.results||ctx.state.tasteRounds?.find(round=>round.id===message.roundId)?.results;
      const score=message.score??(completed?completed.filter(result=>result.match).length:null);
      content = `<button class="chat-taste-card" data-chat-action="taste-summary" data-message="${esc(id)}"><span class="chat-taste-eyebrow">${icon('sparkle', 15)} 취향 퀴즈</span><strong>${esc(message.title || '내가 뭘 골랐을까?')}</strong><span>${esc(message.text || '내가 어느 쪽을 골랐을까?')}</span><span class="chat-taste-score">${score == null ? (real() ? (mine ? '상대의 답을 기다리고 있어요' : '답해보기') : '예시 답 맞혀보기') : `${score} / 3 취향 일치`} ${icon('heart', 15)}</span></button>`;
    } else {
      content = `<div class="chat-text-bubble">${esc(message.text || '').replace(/\n/g, '<br>')}</div>`;
    }
    const previous = list[index - 1], showAvatar = !mine && (!previous || previous.from !== message.from);
    return `<div class="chat-message ${mine ? 'is-mine' : 'is-theirs'}" data-message-id="${esc(id)}">${!mine ? `<span class="chat-message-avatar ${showAvatar ? '' : 'is-spacer'}">${ctx.avatar(message.from || otherUser(), 29)}</span>` : ''}<div class="chat-message-content">${showAvatar ? '<span class="chat-sender-name">'+esc(ctx.data.people[message.from || otherUser()].name)+'</span>' : ''}${content}</div>${real()&&mine&&['text','photo','voicePhoto'].includes(message.type)?'<button class="cloud-inline-delete" type="button" data-chat-action="delete-message" data-message="'+esc(id)+'" aria-label="내 메시지 삭제">삭제</button>':''}${canReport()&&!mine&&message.id?'<button class="chat-message-report" type="button" data-chat-action="report-message" data-message="'+esc(id)+'" aria-label="메시지 신고">신고</button>':''}${message.time ? `<span class="chat-message-time">${esc(message.time)}</span>` : ''}</div>`;
  }
  let readInFlight=false;
  async function markRead(){
    const runtime=window.DumpRuntime,area=host?.querySelector('.chat-timeline');
    if(readInFlight||pairPaused()||!runtime.connection?.hasPartner||!area||document.hidden||document.body.matches('.entry-open,.intro-open')||document.querySelector('#sheet:not([hidden]),#viewer:not([hidden])'))return;
    if(area.scrollHeight-area.scrollTop-area.clientHeight>24)return;
    const latest=window.DumpModel.unreadMessages(ctx.state,currentUser()).at(-1);
    if(!latest||!Array.from(area.querySelectorAll('[data-message-id]')).some(el=>el.dataset.messageId===latest.id))return;
    readInFlight=true;
    try{await runtime.perform('chat.read',{messageId:latest.id});}catch{/* A later sync or scroll retries the receipt. */}
    finally{readInFlight=false;}
  }
  function render() {
    if (!host || !ctx) return;
    rememberScroll();const draft=chatQueue?.read().draft??host.querySelector('[name="message"]')?.value??scrollMemory.get(ctx.state)?.draft??'';
    host.innerHTML = `<section class="chat-experience">${voiceSceneNav()}<div class="chat-timeline" aria-label="전체 대화 · 위로 스크롤해 이전 대화 보기">${timelineHTML()}<div class="chat-bottom-space"></div></div><form class="chat-compose" autocomplete="off"><button type="button" class="chat-plus" data-chat-action="tools" aria-label="함께 할 것 더 보기">${icon('plus', 23)}</button><div class="chat-compose-field"><input name="message" aria-label="메시지" placeholder="메시지 보내기" maxlength="1500"><button type="button" class="chat-quick-voice" data-chat-action="voice-tool" aria-label="사진에 목소리 담기">${icon('mic', 19)}</button></div><button type="submit" class="chat-send" aria-label="메시지 보내기">${icon('arrow', 20)}</button></form><div class="chat-local-note"><span></span> ${window.DumpRuntime.connectionLabel()}</div></section>`;
    host.querySelector('form').addEventListener('submit', sendText);host.querySelector('[name="message"]').value=draft;
    if(pairPaused())for(const field of host.querySelector('.chat-compose').elements)field.disabled=true;
    host.querySelector('form').insertAdjacentHTML('beforebegin','<div class="chat-pending" role="status" hidden></div>');
    host.querySelector('[name="message"]').addEventListener('input',event=>{try{chatQueue?.draft(event.target.value);}catch{ctx.toast('메시지를 보관하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');}});queueView();
    host.querySelector('.chat-timeline').addEventListener('scroll',markRead,{passive:true});
    scrollBottom();
  }
  function scrollBottom(){
    const container=host,memory=scrollMemory.get(ctx.state),latest=forceLatest,jump=auditionJump;forceLatest=false;auditionJump=false;
    requestAnimationFrame(()=>{if(host!==container)return;const area=host?.querySelector('.chat-timeline');if(!area)return;
      const target=jump&&host.querySelector('[data-message-id="'+voiceScene().messageId+'"]');
      if(target){area.scrollTop+=target.getBoundingClientRect().top-area.getBoundingClientRect().top-12;return;}
      if(latest||!memory||memory.bottom){area.scrollTop=area.scrollHeight;markRead();return;}
      const anchor=memory.id&&[...area.querySelectorAll('[data-message-id]')].find(el=>el.dataset.messageId===memory.id);
      area.scrollTop=anchor?area.scrollTop+anchor.getBoundingClientRect().top-area.getBoundingClientRect().top-memory.offset:memory.top;
    });
  }
  async function append(message, date) {
    if(real()){ctx.state.chatDate=today();const result=await commit(message.type==='voicePhoto'?'voice.send':'chat.send',message);if(result){forceLatest=true;render();return true}return false;}
    date = date || today();ctx.state.chatDate=date;
    ctx.state.chatExtras = ctx.state.chatExtras || {};
    ctx.state.chatExtras[date] = ctx.state.chatExtras[date] || [];
    ctx.state.chatExtras[date].push({ id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, from: currentUser(), time:window.DumpModel.clock(Date.now()).time, createdAt:new Date().toISOString(), ...message });
    if(save()===false)return false; forceLatest=message.from!==otherUser();render();return true;
  }
  async function sendText(event) {
    event.preventDefault();
    if(pairPaused())return;
    const input = host.querySelector('[name="message"]'), text = input.value.trim();
    if (!text) return;
    if(real()&&window.DUMP_CLOUD?.enabled&&!chatQueue){ctx.toast('메시지를 안전하게 보관할 수 없어요. 브라우저 저장 설정을 확인해 주세요.');return;}
    if(chatQueue){
      try{chatQueue.begin(text,crypto.randomUUID());input.value='';await flushText();}catch(error){ctx?.toast(error.message);}
      return;
    }
    const form=event.currentTarget;if(form.dataset.sending)return;form.dataset.sending='true';const send=form.querySelector('[type="submit"]');send.disabled=true;
    input.value='';const date = today();let sent;try{sent=await append({ type: 'text', text })}finally{if(form.isConnected){form.dataset.sending='';send.disabled=false}}
    if(!sent){if(input.isConnected)input.value=text;return;}
    if(real())return;
    clearTimeout(replyTimer);
    const responses = ['응ㅋㅋ 이따 얘기하자', '나도 지금 봤어ㅋㅋ', '좋아. 이따 전화할게'];
    replyTimer = setTimeout(() => { if (ctx) append({ type: 'text', text: responses[Math.floor(Math.random() * responses.length)], from: otherUser() }, date); }, 1400);
  }
  function sheet(html, title) { ctx.sheet(`<div class="chat-sheet">${html}</div>`, title); if (document.querySelector('.chat-voice-compose')) prepareVoiceUI(); }
  function showTools() {
    sheet(`<div class="chat-tools"><button data-chat-action="photo-tool"><span class="chat-tool-icon is-photo">${icon('photo', 24)}</span><span><strong>사진 보내기</strong><small>사진을 골라 바로 보내요</small></span>${icon('chevron', 17)}</button><button data-chat-action="letter-tool"><span class="chat-tool-icon is-letter">${icon('mail', 24)}</span><span><strong>타임캡슐</strong><small>정한 날에 열리는 메시지</small></span>${icon('chevron', 17)}</button><button data-chat-action="taste-tool"><span class="chat-tool-icon is-taste">${icon('sparkle', 24)}</span><span><strong>취향 퀴즈</strong><small>서로 고른 답을 맞혀보세요</small></span>${icon('chevron', 17)}</button><button data-chat-action="voice-tool"><span class="chat-tool-icon is-voice">${icon('mic', 24)}</span><span><strong>보이스 포토</strong><small>사진과 짧은 음성을 함께 보내요</small></span>${icon('chevron', 17)}</button></div><p class="chat-sheet-footnote">${real()?(window.DumpRuntime.connection?.connected?'연결한 상대에게 전달돼요.':'두 기기를 연결하면 상대에게도 이어져요.'):'이 체험의 기록은 이 기기에만 남아요.'}</p>`, '더하기');
  }
  function showPhotoCompose(reset=true) {
    if(reset)photoDraft={photos:[],text:'',busy:false};
    const draft=photoDraft;if(!draft)return;
    sheet(`<div class="chat-photo-compose"><p class="chat-photo-help">사진만 가볍게 보내요. 한 번에 최대 10장.</p><div class="chat-photo-selection">${draft.photos.map((photo,i)=>`<div class="chat-photo-selected">${picture(photo,'chat-picker-photo')}<button data-chat-action="remove-photo" data-index="${i}" aria-label="${i+1}번째 사진 빼기" ${draft.busy?'disabled':''}>${icon('close',16)}</button></div>`).join('')}</div><input id="chat-photo-file" type="file" accept="image/*" multiple hidden><button class="chat-photo-choose" data-chat-action="photo-file" ${draft.busy||draft.photos.length>=10?'disabled':''}>${icon('photo',22)} ${draft.photos.length?'사진 더 고르기':'사진 고르기'}</button><label class="chat-field-label" for="chat-photo-caption">메시지 <span>선택</span></label><textarea id="chat-photo-caption" maxlength="500" placeholder="사진에 덧붙일 말" ${draft.busy?'disabled':''}>${esc(draft.text)}</textarea><p class="chat-photo-status" role="status">${draft.busy?'사진을 준비하고 있어요…':draft.photos.length?draft.photos.length+'장 선택됨':''}</p><button class="chat-primary-button" data-chat-action="send-photos" ${draft.busy||!draft.photos.length?'disabled':''}>${draft.photos.length?draft.photos.length+'장 보내기':'사진 보내기'}</button></div>`, '사진 보내기');
  }
  function rememberPhotoCaption(){if(photoDraft)photoDraft.text=document.getElementById('chat-photo-caption')?.value??photoDraft.text;}
  async function sendPhotos(){
    const draft=photoDraft,context=ctx;if(!draft||draft.busy||!draft.photos.length)return;
    rememberPhotoCaption();draft.busy=true;showPhotoCompose(false);
    const result=await commit('chat.photos',{photos:[...draft.photos],text:draft.text});
    draft.busy=false;if(ctx!==context||photoDraft!==draft)return;
    if(result){forceLatest=true;ctx.closeSheet();photoDraft=null;render();ctx.toast('사진을 보냈어요.');}
    else if(document.getElementById('chat-photo-file'))showPhotoCompose(false);
  }
  function futureDate(months) { return window.DumpDates.addMonths(today(), months); }
  function showLetterCompose() {
    letterDraft = { period: '6m', openAt: futureDate(6), photo: '' };
    sheet(`<div class="letter-compose-head"><span class="letter-compose-envelope">${icon('mail', 31)}</span><span class="chat-eyebrow">A LITTLE TIME CAPSULE</span><h2>나중에 같이<br>읽을 편지.</h2><p>언제 열어볼지 정하고 편지를 써요.</p></div><label class="chat-field-label" for="chat-letter-body">편지 내용</label><textarea id="chat-letter-body" class="letter-textarea" maxlength="1000" placeholder="나중에 이 편지 열면 같이 해 보고 싶은 일은?"></textarea><button class="letter-add-photo" data-chat-action="letter-photo">${icon('photo', 17)} 사진 한 장 함께 넣기 <span>선택</span></button><input id="chat-letter-file" type="file" accept="image/*" hidden><div class="letter-photo-options" hidden>${photos.slice(0, 6).map(key => `<button data-chat-action="letter-photo-pick" data-photo="${key}" aria-label="${key} 사진 선택">${picture(key, 'chat-picker-photo')}</button>`).join('')}</div><label class="chat-field-label">언제 열어볼까요?</label><div class="letter-date-options"><button class="is-active" data-chat-action="letter-period" data-period="6m">6개월 뒤</button><button data-chat-action="letter-period" data-period="1y">1년 뒤</button><button data-chat-action="letter-period" data-period="custom">날짜 선택</button></div><input id="chat-letter-date" aria-label="편지 공개일" class="letter-custom-date" type="date" min="${today()}" value="${letterDraft.openAt}" hidden><p class="letter-date-hint" id="chat-letter-hint">${dateText(letterDraft.openAt)}에 열려요</p><button class="chat-primary-button letter-seal-button" data-chat-action="seal-letter">${icon('lock', 17)} 편지 보관하기</button><p class="chat-sheet-footnote">${real()?'선택한 날짜부터 톡에서 열어볼 수 있어요.':'실제 예약 발송 없이, 미래 열기 체험으로 저장돼요.'}</p>`, '타임캡슐');
  }
  async function sealLetter(button) {
    const body = document.getElementById('chat-letter-body').value.trim();
    if (!body) { ctx.toast('미래의 너에게 한마디 남겨주세요.'); return; }
    if (letterDraft.period === 'custom') letterDraft.openAt = document.getElementById('chat-letter-date').value;
    if (!letterDraft.openAt || letterDraft.openAt < today()) { ctx.toast('오늘 이후의 날짜를 골라주세요.'); return; }
    ctx.state.chatDate=today();forceLatest=true;
    const result=await commit('letter.create',{body,openAt:letterDraft.openAt,photo:letterDraft.photo},button);
    if(!result||!ctx)return;ctx.closeSheet();render();ctx.toast('편지를 보관했어요. 정한 날짜부터 열 수 있어요.');
  }

  function showLetter(id) {
    const letter = findLetter(id);
    if (!letter) { ctx.toast('이 편지를 아직 찾을 수 없어요.'); return; }
    const unlocked = String(letter.openAt).slice(0, 10) <= (!real()&&ctx.state.demoNowISO || today());
    if (!unlocked) {
      sheet(`<div class="letter-locked"><span class="letter-large-envelope"><span></span>${icon('heart', 25)}</span><span class="chat-eyebrow">SOME WORDS ARE WORTH THE WAIT</span><h2>아직 열 수<br>없는 편지예요.</h2><p>${dateText(letter.createdAt || today())}에 담은 편지예요.<br>${dateText(letter.openAt)}에 열어볼 수 있어요.</p><div class="letter-lock-note">${icon('lock', 16)} 정한 날짜 전에는 열 수 없어요</div>${real()?'':`<button class="chat-primary-button" data-chat-action="preview-future" data-letter="${esc(id)}">${icon('sparkle', 17)} ${letter.openAt === futureDate(12) ? '1년' : '6개월'} 뒤로 가보기</button><small>기다림을 건너뛰는 데모 미리보기예요.<br>실제 시간이나 예약 발송에는 영향을 주지 않아요.</small>`}</div>`, '봉인된 편지');
    } else {
      sheet(`<article class="letter-opened"><span class="letter-opened-label">${icon('mail', 17)} ${ctx.state.demoNowISO ? '시간 여행 미리보기' : '열어볼 수 있는 편지'}</span><div class="letter-opened-date">${dateText(letter.createdAt || today(), true)}</div><h2>${esc(letter.title || '미래의 너에게')}</h2>${letter.photo ? picture(letter.photo, 'letter-body-photo') : ''}<p class="letter-body">${esc(letter.body || '').replace(/\n/g, '<br>')}</p><div class="letter-signature">그날의 ${letter.from === currentUser() ? '나' : '너'}로부터 ${icon('heart', 15)}</div><div class="letter-paper-bottom">그때 쓴 편지를 다시 읽어보세요.</div></article>`, '타임캡슐');
    }
  }
  function realTasteStart(){tasteRound={real:true,index:0,answers:[],roundId:null,questions:window.DumpModel.BANK};realTasteQuestion();}
  function realTasteQuestion(){const r=tasteRound,q=r.questions[r.index],chosen=r.answers[r.index];sheet(`<div class="chat-taste-progress">${r.questions.map((_,i)=>'<span class="'+(i<=r.index?'is-active':'')+'"></span>').join('')}</div><div class="chat-taste-question"><span class="chat-eyebrow">HOW WELL DO YOU KNOW ME?</span><span class="chat-taste-number">0${r.index+1}<span> / 03</span></span><h2>${esc(q.title)}</h2><p>${r.roundId?'상대가 고른 쪽을 맞혀봐요.':'먼저 내 취향을 골라서 상대에게 보내요.'}</p></div><div class="chat-taste-options">${q.a.map((answer,i)=>'<button class="'+(chosen===i?'is-selected':'')+'" data-chat-action="taste-guess" data-choice="'+i+'"><span>'+(i?'B':'A')+'</span><strong>'+esc(answer)+'</strong></button>').join('')}</div><button class="chat-primary-button" data-chat-action="real-taste-next" ${chosen===undefined?'disabled':''}>${r.index<2?'다음':r.roundId?'두 사람의 답 확인하기':'내 취향 보내기'}</button>`,'너라면?');}
  function realTasteOpen(id){const r=(ctx.state.tasteRounds||[]).find(r=>r.id===id);if(!r){ctx.toast('취향을 다시 불러와주세요.');return}if(r.results){tasteRound={results:r.results};tasteFinish();document.querySelector('[data-chat-action="taste-share"]')?.remove();return}if(r.from===currentUser()){sheet('<div class="chat-taste-question"><span class="chat-eyebrow">YOUR TURN, WHENEVER</span><h2>상대방의 선택을<br>기다리는 중이에요.</h2><p>답이 모이면 두 사람의 취향을 함께 볼 수 있어요.</p></div>','너라면?');return}tasteRound={real:true,index:0,answers:[],roundId:id,questions:r.questions};realTasteQuestion();}
  function startTaste() { if(real()){realTasteStart();return}tasteRound = { index: 0, results: [], busy: false }; showTasteQuestion(); }
  function showTasteQuestion() {
    const q = questions[tasteRound.index];
    sheet(`<div class="chat-taste-progress">${questions.map((_, i) => `<span class="${i <= tasteRound.index ? 'is-active' : ''}"></span>`).join('')}</div><div class="chat-taste-question"><span class="chat-eyebrow">HOW WELL DO YOU KNOW ME?</span><span class="chat-taste-number">0${tasteRound.index + 1}<span> / 03</span></span><h2>${q.title}</h2><p>너라면 어떤 걸 고를지 맞혀볼래?</p></div><div class="chat-taste-options">${q.a.map((answer, i) => `<button data-chat-action="taste-guess" data-choice="${i}"><span>${i ? 'B' : 'A'}</span><strong>${answer}</strong><i>${icon('heart', 18)}</i></button>`).join('')}</div><p class="chat-sheet-footnote">데모에 준비된 상대의 취향으로 가볍게 즐겨보세요.</p>`, '취향 퀴즈');
  }
  function guessTaste(choice, button) {
    if(tasteRound?.real){tasteRound.answers[tasteRound.index]=choice;realTasteQuestion();return;}
    if (!tasteRound || tasteRound.busy) return;
    tasteRound.busy = true;
    button.classList.add('is-selected');
    const q = questions[tasteRound.index];
    tasteRound.results.push({ question: q.title, guess: q.a[choice], actual: q.a[q.actual], match: choice === q.actual });
    tasteTimer = setTimeout(() => {
      if (!ctx) return;
      const match = choice === q.actual;
      sheet(`<div class="chat-taste-reveal"><span class="chat-taste-reveal-icon">${icon(match ? 'heart' : 'sparkle', 35)}</span><span class="chat-eyebrow">${match ? 'WE HAVE A LITTLE CONNECTION' : 'ONE MORE THING ABOUT YOU'}</span><h2>${match ? '역시, 나를 잘 아네.' : '오늘 너를 하나 더 알았네.'}</h2><p>상대가 고른 답은</p><strong class="chat-taste-actual">${q.a[q.actual]}</strong><blockquote>“${q.note}”</blockquote><span class="chat-demo-answer">데모에 준비된 답변</span><button class="chat-primary-button" data-chat-action="${tasteRound.index < 2 ? 'taste-next' : 'taste-finish'}">${tasteRound.index < 2 ? '하나 더 맞혀볼까?' : '우리의 취향 모아보기'} ${icon('arrow', 18)}</button></div>`, '취향 발견');
    }, 650);
  }
  function tasteFinish() {
    const score = tasteRound.results.filter(r => r.match).length;
    sheet(`<div class="chat-taste-finish"><span class="chat-taste-big-heart">${icon('heart', 45)}</span><span class="chat-eyebrow">OUR LITTLE DISCOVERIES</span><h2>${score >= 2 ? '꽤 잘 아네ㅋㅋ' : '다르게 골랐네ㅋㅋ'}</h2><p>오늘은 서로의 취향을 ${score}개 맞혔어요.</p><div class="chat-taste-result-list">${tasteRound.results.map((r, i) => `<div><span>0${i + 1}</span><p><small>${r.question}</small><strong>${r.actual}</strong></p><i class="${r.match ? 'is-match' : ''}">${icon(r.match ? 'heart' : 'sparkle', 17)}</i></div>`).join('')}</div><button class="chat-primary-button" data-chat-action="taste-share">${icon('send', 17)} 결과를 톡에 보내기</button></div>`, '우리의 취향');
  }
  function showVoiceTool(reset = true) {
    stopPlayback();
    if (voiceCapture && ['preparing', 'starting', 'recording', 'stopping'].includes(voiceCapture.state)) voiceCapture.cancel();
    if (reset || !voiceDraft) voiceDraft = { photo: real()?'':'coast', duration: 0, audioUrl: '' };
    sheet(`<div class="chat-voice-compose"><span class="chat-eyebrow">A MOMENT WITH YOUR VOICE</span><h2>사진에<br>한마디 붙이기.</h2><p>버튼을 누르는 동안, 최대 10초를 담아요.</p><div class="chat-voice-preview">${voiceDraft.photo?picture(voiceDraft.photo, 'chat-voice-preview-image'):'<button class="chat-voice-preview-image upload-placeholder" data-chat-action="voice-file">'+icon('photo',30)+'<span>내 사진 고르기</span></button>'}<span>${icon('volume', 14)} ${voiceDraft.audioUrl ? '목소리를 담았어요' : '녹음 버튼을 눌러보세요'}</span></div><div class="chat-voice-photo-picker">${(real()?[]:photos.slice(0, 5)).map(key => `<button class="${voiceDraft.photo === key ? 'is-selected' : ''}" data-chat-action="voice-photo-pick" data-photo="${key}" aria-label="${key} 사진 선택">${picture(key, 'chat-picker-photo')}</button>`).join('')}<button class="chat-upload-photo" data-chat-action="voice-file" aria-label="내 사진 선택">${icon('plus', 24)}</button></div><input id="chat-voice-file" type="file" accept="image/*" hidden><div class="chat-record-area"><span class="chat-record-status">${voiceDraft.audioUrl ? `${voiceDraft.duration}초 녹음했어요` : '사진을 고른 뒤 꾹 눌러 녹음해요'}</span><div class="chat-record-controls">${voiceDraft.audioUrl ? `<button class="chat-replay-record" data-chat-action="preview-record" aria-label="녹음 다시 듣기">${icon('play', 23)}</button>` : '<span class="chat-record-side-spacer"></span>'}<button class="chat-record-button" data-chat-record aria-label="누르고 있는 동안 녹음">${icon('mic', 28)}</button>${voiceDraft.audioUrl ? `<button class="chat-delete-record" data-chat-action="discard-record" aria-label="녹음 지우기">${icon('close', 20)}</button>` : '<span class="chat-record-side-spacer"></span>'}</div><span class="chat-record-instruction">${voiceDraft.audioUrl ? '다시 누르고 있으면 새로 녹음해요' : '꾹 누르고 말해보세요'}</span><div class="chat-record-track"><span></span></div></div><button class="chat-primary-button" data-chat-action="send-voice" ${voiceDraft.audioUrl ? '' : 'disabled'}>${icon('send', 17)} 목소리와 함께 보내기</button><p class="chat-sheet-footnote">마이크 사용 준비에서 연결을 확인해요.<br>녹음은 버튼을 누르는 동안만, 최대 10초까지 진행돼요.<br>${window.DumpRuntime.connection?.connected?'연결된 상대에게 사진과 목소리를 함께 전해요.':'기기에 보관하며, 두 기기를 연결하면 함께 볼 수 있어요.'}</p></div>`, '보이스 포토');
  }
  function recordUI(value) {
    const view = document.querySelector('.chat-voice-compose');
    if (!view) return;
    const busy = ['preparing', 'starting', 'recording', 'stopping'].includes(value.state);
    view.dataset.recording = String(busy);
    const button = view.querySelector('[data-chat-record]'), prepare = view.querySelector('[data-chat-action="prepare-mic"]');
    if (button) { button.disabled = !value.ready || value.state === 'preparing' || value.state === 'stopping'; button.classList.toggle('is-recording', value.state === 'recording'); }
    if (prepare) { prepare.hidden = value.ready; prepare.disabled = value.state === 'preparing'; prepare.textContent = value.state === 'preparing' ? '마이크 연결 중…' : '마이크 사용 준비'; }
    const labels = { idle: '먼저 마이크 사용 준비를 눌러주세요', preparing: '브라우저 안내에서 마이크를 허용해주세요', ready: voiceDraft?.audioUrl ? `${voiceDraft.duration}초의 목소리를 담았어요` : '준비됐어요. 버튼을 꾹 누르고 말해주세요', starting: '마이크를 연결하고 있어요…', recording: `녹음 중 · ${(value.seconds || 0).toFixed(1)} / 10초`, stopping: '목소리를 담고 있어요…' };
    const status = view.querySelector('.chat-record-status'); if (status) status.textContent = labels[value.state] || '';
    const progress = view.querySelector('.chat-record-track span'); if (progress) progress.style.width = `${(value.seconds || 0) * 10}%`;
    view.querySelector('[data-chat-action="send-voice"]').disabled = busy || !voiceDraft?.audioUrl || !voiceDraft?.photo;
  }
  function prepareVoiceUI() {
    if (!voiceCapture) voiceCapture = window.DumpVoiceRecorder.create({
      onState: recordUI,
      onError: message => { const status = document.querySelector('.chat-record-status'); if (status) status.textContent = message; ctx?.toast(message); },
      onClip: (blob, duration) => {
        const draft = voiceDraft, context = ctx, revision = ++voiceRead;
        if (!draft || !context) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (revision !== voiceRead || voiceDraft !== draft || ctx !== context || !document.querySelector('.chat-voice-compose')) return;
          if (draft.audioUrl.startsWith('blob:')) URL.revokeObjectURL(draft.audioUrl);
          draft.audioUrl = reader.result; draft.duration = duration;
          showVoiceTool(false);
        };
        reader.onerror = () => context === ctx && ctx.toast('목소리를 저장하지 못했어요. 다시 녹음해주세요.');
        reader.readAsDataURL(blob);
      }
    });
    const area = document.querySelector('.chat-record-area'), prepare = document.createElement('button');
    const capability=window.DumpVoiceRecorder.support();
    if(!capability.supported){const url=window.DumpVoiceRecorder.browserURL(location.href);area.innerHTML='<p class="voice-support-note">'+esc(capability.message)+'</p><button type="button" class="chat-mic-prepare" data-chat-action="copy-browser-link">주소 복사</button><label class="field">브라우저에서 열 주소<input readonly value="'+esc(url)+'"></label>';return;}
    prepare.type = 'button'; prepare.className = 'chat-mic-prepare'; prepare.dataset.chatAction = 'prepare-mic'; prepare.textContent = '마이크 사용 준비';
    area.insertBefore(prepare, area.querySelector('.chat-record-controls'));
    area.querySelector('.chat-record-status').setAttribute('role', 'status');
    recordUI({ state: voiceCapture.state, ready: voiceCapture.ready, seconds: 0 });
  }
  function startRecording() { if (ctx && voiceDraft) { ++voiceRead; voiceCapture?.press(); } }
  function stopRecording(cancel) { holding = false; activePointer = null; if (cancel === true) voiceCapture?.cancel(); else voiceCapture?.release(); }
  function sheetClosed() { stopRecording(true); stopPlayback(); requestAnimationFrame(markRead); }
  function blurred() { if (voiceCapture && ['preparing', 'starting', 'recording', 'stopping'].includes(voiceCapture.state)) stopRecording(true); }
  function visibilityChanged() { if(document.hidden)blurred();markRead(); }
  function stopPlayback() {
    clearTimeout(speechTimer);
    if (playingAudio) { playingAudio.pause(); playingAudio = null; }
    if (playingId && window.speechSynthesis) window.speechSynthesis.cancel();
    playingId = null;
    updatePlayback();
  }
  function updatePlayback() {
    document.querySelectorAll('[data-voice-id]').forEach(button => {
      const active = button.dataset.voiceId === playingId;
      button.classList.toggle('is-playing', active);
      const circle = button.querySelector('.chat-play-circle');
      if (circle) circle.innerHTML = icon(active ? 'pause' : 'play', 17);
      button.setAttribute('aria-label', active ? '목소리 멈추기' : '목소리 재생');
    });
  }
  function playVoice(id) {
    if (playingId === id) { stopPlayback(); return; }
    stopPlayback();
    const message = messages().find((m, i) => String(m.id || `message-${i}`) === id);
    if (!message) return;
    if (message.audioUrl) playAudio(window.DumpRuntime.mediaURL(message.audioUrl), id);
    else if(!real()){const clip=window.DumpAudio.sample();if(clip)playAudio(clip.url,id);else ctx.toast('연결된 샘플 음성이 없어요.');}
    else ctx.toast('저장된 목소리가 없어요. 보이스 포토에서 다시 녹음해주세요.');
  }
  function playAudio(url, id) {
    stopPlayback(); playingId = id || 'record-preview'; updatePlayback();
    const audio = window.DumpAudio.create(url); playingAudio = audio;
    audio.onended = () => { if (playingAudio === audio) stopPlayback(); };
    audio.onerror = () => { if (playingAudio !== audio) return; if (ctx) ctx.toast(url.startsWith('blob:') ? '이전 임시 녹음은 다시 열 수 없어요. 새로 녹음해 보내주세요.' : '목소리를 불러오지 못했어요. 다시 재생해주세요.'); stopPlayback(); };
    audio.play().catch(() => { if (playingAudio !== audio) return; if (ctx) ctx.toast('목소리를 재생할 수 없어요.'); stopPlayback(); });
  }
  async function click(event) {
    const button = event.target.closest('[data-chat-action]');
    if (!button || !ctx) return;
    const action = button.dataset.chatAction;
    if (button.disabled) return;
    if(action==='report-message'){window.DumpCloud?.showReport('message',button.dataset.message);return;}
    if (action === 'journey') ctx.emit('journey');

    else if (action === 'tools') showTools();
    else if (action === 'retry-text') await flushText();
    else if (action === 'discard-text') {if(!chatQueue.busy()&&window.confirm('이미 전달된 메시지는 삭제되지 않아요. 이 기기의 재시도 목록에서만 지울까요?')){chatQueue.finish(chatQueue.read().item.id);queueView();}}
    else if (action === 'photo-tool') {stopPlayback();showPhotoCompose();}
    else if (action === 'photo-file') document.getElementById('chat-photo-file').click();
    else if (action === 'remove-photo' && photoDraft && !photoDraft.busy) {rememberPhotoCaption();photoDraft.photos.splice(Number(button.dataset.index),1);showPhotoCompose(false);}
    else if (action === 'send-photos') await sendPhotos();
    else if (action === 'open-photo') { const id = button.closest('[data-message-id]')?.dataset.messageId; const message = messages().find((m, i) => String(m.id || `message-${i}`) === id); stopPlayback();ctx.emit('photo', { key: button.dataset.photo, voice: button.dataset.voice === 'true', audioUrl: message?.audioUrl, duration: message?.duration, autoplay:true }); }
    else if (action === 'play-voice') playVoice(button.dataset.voiceId);
    else if (action === 'letter-tool') showLetterCompose();
    else if (action === 'letter-photo' && real()) document.getElementById('chat-letter-file').click();
    else if (action === 'letter-photo') { const picker = document.querySelector('.letter-photo-options'); picker.hidden = !picker.hidden; }
    else if (action === 'letter-photo-pick') { letterDraft.photo = button.dataset.photo; document.querySelectorAll('.letter-photo-options button').forEach(b => b.classList.toggle('is-selected', b === button)); document.querySelector('.letter-add-photo').innerHTML = `${icon('check', 17)} 사진 한 장을 함께 담았어요`; }
    else if (action === 'letter-period') { letterDraft.period = button.dataset.period; if (letterDraft.period !== 'custom') letterDraft.openAt = futureDate(letterDraft.period === '6m' ? 6 : 12); document.querySelectorAll('.letter-date-options button').forEach(b => b.classList.toggle('is-active', b === button)); const input = document.getElementById('chat-letter-date'); input.hidden = letterDraft.period !== 'custom'; input.value = letterDraft.openAt; document.getElementById('chat-letter-hint').textContent = `${dateText(letterDraft.openAt)}에 열려요`; }
    else if (action === 'seal-letter') sealLetter(button);
    else if (action === 'open-letter') showLetter(button.dataset.letter);
    else if (action === 'preview-future' && !real()) { const letter = findLetter(button.dataset.letter); ctx.state.demoNowISO = String(letter.openAt).slice(0, 10); save(); showLetter(letter.id); render(); }
    else if (action === 'taste-tool') startTaste();
    else if (action === 'taste-guess') guessTaste(Number(button.dataset.choice), button);
    else if (action === 'real-taste-next') {if(tasteRound.answers[tasteRound.index]===undefined)return;if(tasteRound.index<2){tasteRound.index++;realTasteQuestion()}else{ctx.state.chatDate=today();const result=await commit(tasteRound.roundId?'taste.answer':'taste.create',tasteRound.roundId?{roundId:tasteRound.roundId,answers:tasteRound.answers}:{answers:tasteRound.answers},button);if(result){forceLatest=true;ctx.closeSheet();render();ctx.toast(tasteRound.roundId?'두 사람의 답이 모였어요.':'내 취향을 대화에 남겼어요.');}}}
    else if (action === 'taste-next') { tasteRound.index++; tasteRound.busy = false; showTasteQuestion(); }
    else if (action === 'taste-finish') tasteFinish();
    else if (action === 'taste-share') { const score = tasteRound.results.filter(r => r.match).length; ctx.closeSheet(); append({ type: 'taste', score, title: '취향 맞추기 결과', text: '세 가지 답을 비교해 봤어', results: tasteRound.results }); ctx.toast('결과를 톡에 보냈어요.'); }
    else if (action === 'taste-summary' && messages().find(m=>String(m.id)===button.dataset.message)?.roundId) realTasteOpen(messages().find(m=>String(m.id)===button.dataset.message).roundId);
    else if (action === 'taste-summary') { const message = messages().find(m => String(m.id) === button.dataset.message); if (message?.results) { tasteRound = { results: message.results }; tasteFinish(); } else startTaste(); }
    else if (action === 'voice-tool') { stopPlayback(); showVoiceTool(); }
    else if (action === 'prepare-mic') voiceCapture?.prepare();
    else if (action === 'copy-browser-link') {try{await navigator.clipboard.writeText(window.DumpVoiceRecorder.browserURL(location.href));ctx.toast('주소를 복사했어요. Chrome이나 Safari에 붙여넣으세요.');}catch{ctx.toast('아래 주소를 길게 눌러 복사해 주세요.');}}
    else if (action === 'voice-photo-pick') { voiceDraft.photo = button.dataset.photo; showVoiceTool(false); }
    else if (action === 'voice-file') document.getElementById('chat-voice-file').click();
    else if (action === 'preview-record') { if (playingId === 'record-preview') stopPlayback(); else playAudio(voiceDraft.audioUrl); }
    else if (action === 'discard-record') { stopPlayback(); if (voiceDraft.audioUrl) URL.revokeObjectURL(voiceDraft.audioUrl); voiceDraft.audioUrl = ''; voiceDraft.duration = 0; showVoiceTool(false); }
    else if(action==='delete-message'&&window.confirm('이 메시지를 삭제할까요?')){if(await commit('chat.delete',{messageId:button.dataset.message},button))render();}
    else if (action === 'send-voice' && voiceDraft?.audioUrl && voiceDraft?.photo) {stopPlayback();ctx.state.chatDate=today();const draft={...voiceDraft};const result=await commit('voice.send',draft,button);if(result){forceLatest=true;ctx.closeSheet();render();voiceDraft=null;ctx.toast('사진과 음성을 보냈어요.');}}
  }
  async function change(event) {
    if(event.target.id==='chat-photo-file'){
      const files=Array.from(event.target.files||[]),draft=photoDraft,context=ctx;
      if(!files.length||!draft||draft.busy)return;
      if(draft.photos.length+files.length>10){event.target.value='';ctx.toast('사진은 한 번에 최대 10장까지 보내요.');return;}
      rememberPhotoCaption();draft.busy=true;showPhotoCompose(false);
      try{
        const selected=[];for(const file of files)selected.push(await window.DumpMedia.image(file,{maxLength:850000}));
        if(ctx!==context||photoDraft!==draft||!document.getElementById('chat-photo-file'))return;
        draft.photos=[...new Set([...draft.photos,...selected])];
      }catch(error){ctx?.toast(error.message||'사진을 준비하지 못했어요.');}
      finally{draft.busy=false;if(ctx===context&&photoDraft===draft&&document.getElementById('chat-photo-file'))showPhotoCompose(false);}
      return;
    }
    if(event.target.id==='chat-letter-date'){letterDraft.openAt=event.target.value;document.getElementById('chat-letter-hint').textContent=dateText(letterDraft.openAt)+'에 열려요';}
    if(['chat-voice-file','chat-letter-file'].includes(event.target.id)){
      const file=event.target.files[0];if(!file)return;const voice=event.target.id==='chat-voice-file',draft=voice?voiceDraft:letterDraft,context=ctx;
      try{const photo=await window.DumpMedia.image(file);if(!event.target.isConnected||ctx!==context||draft!==(voice?voiceDraft:letterDraft))return;draft.photo=photo;if(voice)showVoiceTool(false);else{document.querySelector('.letter-add-photo').innerHTML=icon('check',17)+' 사진을 담았어요';}}
      catch(error){ctx?.toast(error.message)}
    }
  }

  function pointerDown(event) { const button = event.target.closest('[data-chat-record]'); if (button && !button.disabled && (event.button == null || event.button === 0)) { event.preventDefault(); if (holding) return; holding = true; activePointer = event.pointerId; try { button.setPointerCapture(event.pointerId); } catch (_) {} startRecording(); } }
  function pointerUp(event) { if (holding && (activePointer == null || event.pointerId == null || activePointer === event.pointerId)) stopRecording(); }
  function pointerCancel(event) { if (holding && (activePointer == null || event.pointerId == null || activePointer === event.pointerId)) stopRecording(true); }
  function keyDown(event) { if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat && event.target.closest('[data-chat-record]')) { event.preventDefault(); holding = true; startRecording(); } }
  function keyUp(event) { if ((event.code === 'Space' || event.code === 'Enter') && holding) { event.preventDefault(); stopRecording(); } }
  function dispose() {
    rememberScroll();
    clearTimeout(replyTimer); clearTimeout(tasteTimer); clearTimeout(sealTimer);
    stopRecording(true); stopPlayback();
    document.removeEventListener('click', click);
    document.removeEventListener('change', change);
    document.removeEventListener('pointerdown', pointerDown);
    document.removeEventListener('pointerup', pointerUp);
    document.removeEventListener('pointercancel', pointerCancel);
    document.removeEventListener('keydown', keyDown);
    document.removeEventListener('keyup', keyUp);
    document.removeEventListener('dump:sheet-close', sheetClosed);
    document.removeEventListener('visibilitychange',visibilityChanged);
    window.removeEventListener('blur', blurred);
    host = null; ctx = null; chatQueue=null;
  }
  window.DumpChat = {
    mount(container, context) {
      if (ctx) dispose();
      host = container; ctx = context;
      const connection=window.DumpRuntime.connection;
      if(real()&&connection?.pairId&&connection.userId){
        try{chatQueue=window.DumpChatOutbox.create(sessionStorage,connection.userId+':'+connection.pairId,{user:connection.userId,pair:connection.pairId});chatQueue.read();}
        catch{ctx.toast('작성 중인 메시지 보관을 사용할 수 없어요. 브라우저 저장 설정을 확인해 주세요.');}
      }
      if(audition()&&!auditionEntered){ctx.state.chatDate=voiceScene().date;auditionEntered=true;auditionJump=true;}
      if (!ctx.state.chatDate) ctx.state.chatDate = allDates().at(-1) || today();
      document.addEventListener('click', click);
      document.addEventListener('change', change);
      document.addEventListener('pointerdown', pointerDown);
      document.addEventListener('pointerup', pointerUp);
      document.addEventListener('pointercancel', pointerCancel);
      document.addEventListener('keydown', keyDown);
      document.addEventListener('keyup', keyUp);
      document.addEventListener('dump:sheet-close', sheetClosed);
      document.addEventListener('visibilitychange',visibilityChanged);
      window.addEventListener('blur', blurred);
      render();
    },
    openLetters(){const list=allLetters();if(!list.length){showLetterCompose();return}sheet(list.slice().reverse().map(letter=>'<button class="menu-row" data-chat-action="open-letter" data-letter="'+esc(letter.id)+'">'+icon('mail',20)+' '+esc(dateText(letter.openAt))+' · '+(letter.openAt<=today()?'열어보기':'봉인 중')+'</button>').join(''),'보관한 편지');},
    refresh(){if(!host)return;rememberScroll();const area=host.querySelector('.chat-timeline');if(area)area.innerHTML=timelineHTML()+'<div class="chat-bottom-space"></div>';const note=host.querySelector('.chat-local-note');if(note)note.textContent=window.DumpRuntime.connectionLabel();queueView();scrollBottom();},
    markRead,dispose
  };
})();
