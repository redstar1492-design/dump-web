(function (root) {
  'use strict';
  function create(hooks = {}) {
    let ready = false, state = 'idle', request = 0, take = null;
    const notify = (next, seconds = 0) => { state = next; hooks.onState?.({ state, ready, seconds }); };
    const tracksOff = stream => { stream?.getTracks().forEach(track => track.stop()); };
    const clear = t => { clearInterval(t?.tick); clearTimeout(t?.limit); };
    const error = e => {
      const messages = {
        NotAllowedError: '마이크 사용을 허용해주세요. 앱 안에서 연 화면이라면 이 HTTPS 주소를 Chrome이나 Safari에서 열어주세요.',
        NotFoundError: '연결된 마이크를 찾지 못했어요. 마이크를 연결한 뒤 다시 준비해주세요.',
        NotReadableError: '마이크를 사용할 수 없어요. 다른 녹음 앱을 닫고 다시 시도해주세요.',
        NotSupportedError: '이 브라우저는 음성 녹음을 지원하지 않아요. 최신 Chrome이나 Safari에서 열어주세요.',
        SecurityError: '마이크를 사용할 수 없는 환경이에요. 이 주소를 Chrome이나 Safari에서 열고 마이크 권한을 확인해 주세요.'
      };
      hooks.onError?.(messages[e?.name] || '녹음을 시작하지 못했어요. 마이크 연결을 확인하고 다시 준비해주세요.');
    };
    function available() {
      const capability=support();if(!capability.supported){hooks.onError?.(capability.message);return false;}
      return true;
    }
    async function prepare() {
      if (state === 'preparing' || state === 'recording' || state === 'starting' || state === 'stopping') return;
      if (!available()) return;
      const token = ++request;
      notify('preparing');
      try {
        const stream = await root.navigator.mediaDevices.getUserMedia({ audio: true });
        tracksOff(stream);
        if (token !== request) return;
        ready = true; notify('ready');
      } catch (e) { if (token === request) { ready = false; notify('idle'); error(e); } }
    }
    async function press() {
      if (!ready) { hooks.onError?.('먼저 마이크 사용 준비를 눌러주세요. 준비가 끝나면 버튼을 꾹 누르고 말해주세요.'); return; }
      if (!available() || take || state === 'starting' || state === 'preparing') return;
      const token = ++request;
      const t = { token, stream: null, media: null, chunks: [], started: 0, ended: 0, cancelled: false };
      take = t; notify('starting');
      try {
        const stream = await root.navigator.mediaDevices.getUserMedia({ audio: true });
        t.stream = stream;
        if (t.cancelled || token !== request || take !== t) { tracksOff(stream); return; }
        const formats = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
        const format = root.MediaRecorder.isTypeSupported && formats.find(type => root.MediaRecorder.isTypeSupported(type));
        const media = format ? new root.MediaRecorder(stream, { mimeType: format }) : new root.MediaRecorder(stream);
        t.media = media;
        media.ondataavailable = e => { if (e.data?.size && !t.cancelled) t.chunks.push(e.data); };
        media.onerror = e => {
          if (t !== take) return;
          t.cancelled = true; ++request; clear(t); tracksOff(stream); take = null; ready = false;
          try { if (media.state !== 'inactive') media.stop(); } catch (_) {}
          notify('idle'); error(e.error || e);
        };
        media.onstop = () => {
          clear(t); tracksOff(stream);
          if (t.cancelled || token !== request || take !== t) return;
          take = null; notify('ready');
          const ms = (t.ended || Date.now()) - t.started;
          if (ms < 250 || !t.chunks.length) { hooks.onError?.('녹음이 너무 짧아요. 버튼을 누른 채 한마디 남겨주세요.'); return; }
          const blob = new root.Blob(t.chunks, { type: media.mimeType || t.chunks[0].type || 'audio/webm' });
          if (!blob.size) { hooks.onError?.('녹음한 소리가 없어요. 다시 한마디 남겨주세요.'); return; }
          hooks.onClip?.(blob, Math.min(10, Math.max(1, Math.ceil(ms / 1000))));
        };
        media.start(); t.started = Date.now(); notify('recording');
        t.tick = setInterval(() => { if (take === t) hooks.onState?.({ state: 'recording', ready, seconds: Math.min(10, (Date.now() - t.started) / 1000) }); }, 100);
        t.limit = setTimeout(release, 10000);
      } catch (e) {
        clear(t); tracksOff(t.stream);
        if (take === t && token === request) { take = null; ready = false; notify('idle'); error(e); }
      }
    }
    function release() {
      const t = take;
      if (!t) return;
      if (!t.media) { t.cancelled = true; ++request; take = null; tracksOff(t.stream); notify(ready ? 'ready' : 'idle'); return; }
      if (t.media.state !== 'recording') return;
      t.ended = Date.now(); clear(t); notify('stopping');
      try { t.media.stop(); } catch (e) { t.cancelled = true; tracksOff(t.stream); take = null; notify('ready'); error(e); }
    }
    function cancel() {
      ++request;
      const t = take; take = null;
      if (t) { t.cancelled = true; clear(t); try { if (t.media?.state === 'recording') t.media.stop(); } catch (_) {} tracksOff(t.stream); }
      notify(ready ? 'ready' : 'idle');
    }
    return { prepare, press, release, cancel, get state() { return state; }, get ready() { return ready; } };
  }
  function support(){
    if(root.isSecureContext===false)return {supported:false,reason:'https',message:'녹음은 HTTPS 연결에서 사용할 수 있어요. 아래 보안 주소로 열어주세요.'};
    if(!root.navigator?.mediaDevices?.getUserMedia||!root.MediaRecorder)return {supported:false,reason:'browser',message:'이 앱 안의 브라우저에서는 녹음할 수 없어요. 아래 주소를 Chrome 또는 Safari에서 열어주세요.'};
    return {supported:true};
  }
  function browserURL(href){
    const url=new URL(href);
    for(const key of ['code','error','error_code','error_description','sb','access_token','refresh_token','token','token_hash'])url.searchParams.delete(key);
    url.hash='';
    return url.href;
  }
  root.DumpVoiceRecorder = { create, support, browserURL };
})(typeof window === 'undefined' ? globalThis : window);
