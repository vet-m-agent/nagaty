// شاشة المكالمة (صوت/فيديو)
import { h, ICON, initial, fmtDur } from './ui.js';

export function callView(s, deps) {
  const name = s.name || s.pid;
  const root = h('div', { class: 'callview' });

  const statusText = () => {
    if (s.state === 'ringing') return s.video ? 'مكالمة فيديو جاية' : 'مكالمة صوت جاية';
    if (s.state === 'calling') return 'بنتصل…';
    if (s.state === 'connecting') return 'بنتوصل…';
    if (s.state === 'active') return fmtDur((Date.now() - s.startedAt) / 1000);
    return 'انتهت المكالمة';
  };

  const top = h('div', { class: 'top' });
  const nameEl = h('div', { class: 'peer-name', text: name });
  const stateEl = h('div', { class: 'callstate', text: statusText() });
  const bigAv = h('div', { class: 'big-av', text: initial(name) });

  let remoteVid = null, localVid = null;
  // عنصر صوت دائم للطرف التاني (المكالمات الصوتية معندها فيديو، وiOS محتاج عنصر وسائط)
  const remoteAudio = h('audio', { autoplay: '', playsinline: '', 'webkit-playsinline': '' });
  root.appendChild(remoteAudio);
  if (s.video) {
    remoteVid = h('video', { class: 'remote', autoplay: '', playsinline: '', 'webkit-playsinline': '' });
    localVid = h('video', { class: 'local', autoplay: '', playsinline: '', 'webkit-playsinline': '', muted: '' });
    top.appendChild(remoteVid);
    top.appendChild(localVid);
    top.appendChild(h('div', { class: 'ovl' }, nameEl, stateEl));
  } else {
    top.appendChild(bigAv);
    top.appendChild(nameEl);
    top.appendChild(stateEl);
  }
  root.appendChild(top);

  const cbtn = (cls, icon, label, fn) =>
    h('button', { class: 'cbtn ' + cls, 'aria-label': label, title: label, onclick: fn },
      h('span', { class: 'ci', html: icon }),
      h('span', { class: 'cl', text: label }));

  const ctrls = h('div', { class: 'ctrls' });
  if (s.state === 'ringing') {
    ctrls.appendChild(cbtn('end', ICON.end, 'رفض', () => deps.decline()));
    ctrls.appendChild(cbtn('ans', s.video ? ICON.video : ICON.phone, 'قبول', () => deps.accept()));
  } else {
    ctrls.appendChild(cbtn(s.muted ? 'on' : '', s.muted ? ICON.micOff : ICON.mic, s.muted ? 'الصوت مقفول' : 'الصوت', () => deps.toggleMic()));
    if (s.video) ctrls.appendChild(cbtn(s.camOn ? '' : 'on', s.camOn ? ICON.cam : ICON.camOff, s.camOn ? 'الكاميرا' : 'الكاميرا مقفولة', () => deps.toggleCam()));
    ctrls.appendChild(cbtn('end', ICON.end, 'إنهاء', () => deps.end()));
  }
  root.appendChild(ctrls);

  root._setRemote = (stream) => {
    try { remoteAudio.srcObject = stream; remoteAudio.play().catch(() => {}); } catch (e) {}
    if (remoteVid) { remoteVid.srcObject = stream; remoteVid.play().catch(() => {}); }
  };
  root._setLocal = (stream) => {
    if (localVid) { localVid.srcObject = stream; localVid.play().catch(() => {}); }
  };
  root._tick = () => { stateEl.textContent = statusText(); };
  return root;
}
