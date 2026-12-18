// شاشة المكالمة (صوت/فيديو) — الهوية الجديدة: دايرة على النار
import { h, ICON, initial, fmtDur, FIRE, FIRE_SCENE } from './ui.js';

const hasSpeakerBridge = () => {
  try { return !!(typeof window !== 'undefined' && window.AndroidCallAudio && typeof window.AndroidCallAudio.speaker === 'function'); } catch (e) { return false; }
};

export function callView(s, deps) {
  const name = s.name || s.pid;
  const root = h('div', { class: 'callview' });
  const isVideo = !!s.video;

  const statusText = () => {
    if (s.state === 'ringing') return s.video ? 'مكالمة فيديو جاية' : 'مكالمة صوت جاية';
    if (s.state === 'calling') return 'بنتصل…';
    if (s.state === 'connecting') return 'بنتوصل…';
    if (s.state === 'active') return fmtDur((Date.now() - s.startedAt) / 1000);
    return 'انتهت المكالمة';
  };

  // عنصر صوت دائم للطرف التاني (المكالمات الصوتية معندها فيديو، وiOS محتاج عنصر وسائط)
  const remoteAudio = h('audio', { class: 'sink-a', autoplay: '', playsinline: '', 'webkit-playsinline': '' });
  // بعض نسخ WebView بتسمع الصوت من عنصر فيديو بس، فبنحط الاتنين
  const remoteSink = h('video', { class: 'sink', autoplay: '', playsinline: '', 'webkit-playsinline': '' });
  root.appendChild(remoteAudio);
  root.appendChild(remoteSink);

  function tryPlay(el) {
    try { el.muted = false; el.volume = 1; const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  function armRetry(el) {
    const once = () => {
      tryPlay(el);
      ['pointerdown', 'touchstart', 'click'].forEach((ev) => document.removeEventListener(ev, once, true));
    };
    ['pointerdown', 'touchstart', 'click'].forEach((ev) => document.addEventListener(ev, once, true));
    setTimeout(() => tryPlay(el), 900);
  }

  // لو المتصفح/الويب فيو رفض التشغيل التلقائي، الزرار ده بيدي المستخدم لمسة يشغّل بيها الصوت
  const sndHint = h('button', { class: 'snd-hint hidden', text: 'مش سامع؟ اضغط هنا لتشغيل الصوت' });
  root.appendChild(sndHint);

  let remoteVid = null, localVid = null;
  let timerEl = null, stateEl = null;

  const cbtn = (cls, icon, label, fn) =>
    h('button', { class: 'cbtn ' + cls, 'aria-label': label, title: label, onclick: fn },
      h('span', { class: 'ci', html: icon }),
      h('span', { class: 'cl', text: label }));

  if (isVideo) {
    // فيديو: الفيديو بعرض الشاشة + نفس ستايل الأزرار الجديد
    const top = h('div', { class: 'top' });
    remoteVid = h('video', { class: 'remote', autoplay: '', playsinline: '', 'webkit-playsinline': '' });
    localVid = h('video', { class: 'local', autoplay: '', playsinline: '', 'webkit-playsinline': '', muted: '' });
    stateEl = h('div', { class: 'callstate', text: statusText() });
    top.appendChild(remoteVid);
    top.appendChild(localVid);
    top.appendChild(h('div', { class: 'ovl' }, h('div', { class: 'peer-name', text: name }), stateEl));
    root.appendChild(top);
  } else {
    // صوت: دايرة فيها النار في النص وأصحاب اللمة حوالينها
    const seatPeer = h('div', { class: 'seat', style: 'left:50%;top:12%' },
      h('div', { class: 'av' }, initial(name)),
      h('div', { class: 'lbl', text: name }));
    const seatMe = h('div', { class: 'seat me', style: 'left:50%;top:85%' },
      h('div', { class: 'av' }, initial(me_name_hint(s))),
      h('div', { class: 'lbl you', text: 'أنت' }));
    timerEl = h('b', { text: s.state === 'active' ? fmtDur((Date.now() - s.startedAt) / 1000) : '' });
    const badge = h('div', { class: 'cv-badge' }, h('i'),
      h('span', { text: s.state === 'active' ? 'كول صوتي شغال · ' : statusText() }),
      timerEl);
    stateEl = badge;
    root.appendChild(h('div', { class: 'cv-top' },
      h('div', { class: 'cv-name', text: name }),
      badge));
    const rs = Math.round(Math.min(window.innerWidth * 0.84, 320, window.innerHeight * 0.44));
    root.appendChild(h('div', { class: 'ring', style: 'width:' + rs + 'px;height:' + rs + 'px;flex:0 0 auto' },
      h('div', { class: 'dash' }),
      h('div', { class: 'dash2' }),
      h('div', { class: 'fire', html: FIRE }),
      seatPeer,
      seatMe));
  }

  const ctrls = h('div', { class: 'cv-ctrls' });
  if (s.state === 'ringing') {
    ctrls.appendChild(cbtn('end', ICON.end, 'رفض', () => deps.decline()));
    ctrls.appendChild(cbtn('ans', s.video ? ICON.video : ICON.phone, 'قبول', () => deps.accept()));
  } else {
    ctrls.appendChild(cbtn(s.muted ? 'on' : '', s.muted ? ICON.micOff : ICON.mic, s.muted ? 'مكتوم' : 'اكتم', () => deps.toggleMic()));
    // زرار السبيكر بيظهر بس لما التطبيق الأصلي يدعمه؛ على المتصفح والآيفون مش بنعرضه
    if (hasSpeakerBridge()) {
      ctrls.appendChild(cbtn(s.speaker ? 'on' : '', ICON.speaker, s.speaker ? 'السبيكر شغال' : 'السبيكر مقفول', () => deps.toggleSpeaker()));
    }
    if (s.video) ctrls.appendChild(cbtn(s.camOn ? 'on' : '', s.camOn ? ICON.cam : ICON.camOff, s.camOn ? 'الكاميرا' : 'الكاميرا مقفولة', () => deps.toggleCam()));
    ctrls.appendChild(cbtn('end', ICON.end, 'اخرج', () => deps.end()));
  }
  root.appendChild(ctrls);

  const sinks = () => {
    const els = [remoteAudio, remoteSink];
    if (remoteVid) els.push(remoteVid);
    return els;
  };
  const playAll = () => {
    let any = false;
    for (const el of sinks()) { try { el.muted = false; el.volume = 1; el.play(); } catch (e) {} if (!el.paused) any = true; }
    if (any) sndHint.classList.add('hidden');
    return any;
  };
  sndHint.onclick = () => { playAll(); };

  root._setRemote = (stream) => {
    const els = [remoteAudio, remoteSink];
    if (remoteVid) els.push(remoteVid);
    for (const el of els) {
      try {
        if (el.srcObject !== stream) el.srcObject = stream;
        el.muted = false;
        el.volume = 1;
        const p = el.play();
        if (p && p.catch) p.catch(() => armRetry(el));
      } catch (e) {}
    }
    setTimeout(() => {
      const playing = sinks().some((el) => !el.paused && el.srcObject);
      if (!playing) sndHint.classList.remove('hidden');
    }, 1400);
  };
  root._setLocal = (stream) => {
    if (localVid) { localVid.srcObject = stream; localVid.play().catch(() => {}); }
  };
  root._tick = () => {
    if (timerEl) {
      if (s.state === 'active') {
        timerEl.textContent = fmtDur((Date.now() - s.startedAt) / 1000);
      } else {
        timerEl.textContent = '';
        const sp = stateEl.querySelector('span');
        if (sp) sp.textContent = statusText();
      }
    } else if (stateEl) {
      stateEl.textContent = statusText();
    }
  };
  return root;
}

function me_name_hint(s) {
  try { return (s.me && s.me.name) || 'أنا'; } catch (e) { return 'أنا'; }
}
