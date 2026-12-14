// شاشة المحادثة (فردية أو جروب)
import { h, ICON, avatar, fmtTime, fmtWhen, fmtDur, toast } from './ui.js';
import * as DB from './store.js';
import { brandMark } from './brand.js';
import { STICKERS, stickerById, playStickerSound } from './stickers.js';
import { Recorder, MAX_AUDIO_SEC, MAX_B64, b64Of, compressImage } from './media.js';
import { stickerPanel, playStickerAudio } from './stickpacks.js';

export function ChatScreen(deps) {
  let root = null, list = null, inp = null, sendBtn = null, subEl = null, pid = null, tray = null, trayBtn = null, nameEl = null;
  let micBtn = null, imgBtn = null, recBar = null, recTime = null, cancelBtn = null, inpWrap = null;
  let stkBtn = null, stkPanel = null;
  let rec = null, recTimer = null;
  let player = null, playerBtn = null, playerFill = null;

  function build() {
    const c = DB.chatOf(pid) || { name: pid, msgs: [] };
    const grp = deps.isGroup(pid);
    subEl = h('div', { class: 's', text: deps.statusOf(pid) });
    nameEl = h('div', { class: 'n' });
    list = h('div', { class: 'msgs' });
    inp = h('input', {
      type: 'text', placeholder: 'رسالة', autocomplete: 'off',
      oninput: () => { deps.onTyping(pid); sendBtn.disabled = !inp.value.trim(); },
      onkeydown: (e) => { if (e.key === 'Enter') send(); }
    });
    sendBtn = h('button', { class: 'send', disabled: true, html: ICON.send, onclick: () => send() });
    trayBtn = h('button', { class: 'iconbtn smile', html: ICON.smile, onclick: () => toggleTray() });
    micBtn = h('button', { class: 'iconbtn micbtn', html: ICON.mic, title: 'تسجيل صوتي', onclick: () => toggleRec() });
    imgBtn = h('button', { class: 'iconbtn imgbtn', html: ICON.camera, title: 'صورة', onclick: () => pickImage() });
    recTime = h('span', { class: 'rt', text: '0:00' });
    cancelBtn = h('button', { class: 'iconbtn cancelrec hidden', html: ICON.x, title: 'إلغاء', onclick: () => stopRec(false) });
    recBar = h('div', { class: 'recbar hidden' }, h('span', { class: 'dot' }), recTime, h('span', { class: 'hint', text: 'جاري التسجيل…' }));
    inpWrap = h('div', { class: 'inp' }, inp);

    tray = h('div', { class: 'tray hidden' });
    for (const s of STICKERS) {
      tray.appendChild(h('button', { class: 'stk-pick', title: s.label, onclick: () => { hideTray(); deps.onSticker(pid, s.id); } },
        h('span', { class: 'em', text: s.emoji })));
    }

    stkBtn = h('button', { class: 'iconbtn stkbtn', html: ICON.sticker, title: 'استيكرات', onclick: () => toggleStk() });
    stkPanel = stickerPanel(DB.state().me.uid, (stk) => { hideStk(); deps.onStickerImage(pid, stk); sync(); });

    const bar = DB.isBlocked(pid)
      ? h('div', { class: 'composer' }, h('div', { class: 'inp', style: 'justify-content:center;color:#ffb4bd', text: 'محظور' }))
      : h('div', { class: 'composer' }, trayBtn, stkBtn, inpWrap, recBar, micBtn, imgBtn, cancelBtn, sendBtn);

    const head = grp
      ? h('div', { class: 'hdr' },
        h('button', { class: 'iconbtn', html: ICON.back, onclick: () => deps.onBack() }),
        avatar(c.name, 'grp'),
        h('div', { class: 'who', style: 'flex:1;min-width:0' },
          nameEl,
          subEl
        ),
        h('button', { class: 'iconbtn', html: ICON.users, onclick: () => deps.onMembers(pid) }),
        h('button', { class: 'iconbtn', html: ICON.ban, onclick: () => deps.onMenu(pid) })
      )
      : h('div', { class: 'hdr' },
        h('button', { class: 'iconbtn', html: ICON.back, onclick: () => deps.onBack() }),
        avatar(c.name, '', deps.photoOf(pid)),
        h('div', { class: 'who', style: 'flex:1;min-width:0' },
          nameEl,
          subEl
        ),
        h('button', { class: 'iconbtn', html: ICON.phone, onclick: () => deps.onCall(pid, false) }),
        h('button', { class: 'iconbtn', html: ICON.video, onclick: () => deps.onCall(pid, true) }),
        h('button', { class: 'iconbtn', html: ICON.game, onclick: () => deps.onGame(pid) }),
        h('button', { class: 'iconbtn', html: ICON.ban, onclick: () => deps.onMenu(pid) })
      );

    return h('div', { class: 'screen' }, h('div', { class: 'wm-in', html: brandMark('B') }), head, list, tray, stkPanel, bar);
  }

  function toggleStk() {
    if (!stkPanel) return;
    if (stkPanel.__isOpen()) { hideStk(); return; }
    hideTray();
    stkBtn.classList.add('on');
    stkPanel.__open().then(() => { if (list) list.scrollTop = list.scrollHeight; });
  }
  function hideStk() {
    if (stkPanel) stkPanel.__close();
    if (stkBtn) stkBtn.classList.remove('on');
  }
  function toggleTray() {
    hideStk();
    const hidden = tray.classList.toggle('hidden');
    trayBtn.classList.toggle('on', !hidden);
    if (!hidden) requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  }
  function hideTray() { tray.classList.add('hidden'); trayBtn.classList.remove('on'); }

  function send() {
    const text = (inp.value || '').trim();
    if (!text) return;
    inp.value = '';
    sendBtn.disabled = true;
    deps.onSend(pid, text);
    sync();
  }

  /* ---------- تسجيل صوتي ---------- */
  function recUI(on) {
    if (inpWrap) inpWrap.classList.toggle('hidden', on);
    if (recBar) recBar.classList.toggle('hidden', !on);
    if (cancelBtn) cancelBtn.classList.toggle('hidden', !on);
    if (sendBtn) sendBtn.classList.toggle('hidden', on);
    if (micBtn) {
      micBtn.classList.toggle('rec', on);
      micBtn.innerHTML = on ? ICON.send : ICON.mic;
    }
  }

  async function toggleRec() {
    if (rec) { await stopRec(true); return; }
    const r = new Recorder();
    try {
      await r.start();
    } catch (e) {
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      toast(denied ? 'محتاج إذن المايك من المتصفح' : 'مش قادر أسجل صوت على الجهاز ده');
      return;
    }
    rec = r;
    recUI(true);
    if (recTime) recTime.textContent = '0:00';
    clearInterval(recTimer);
    recTimer = setInterval(() => {
      if (!rec) return;
      const s = Math.min(MAX_AUDIO_SEC, rec.elapsed);
      if (recTime) recTime.textContent = fmtDur(s);
      if (rec.elapsed >= MAX_AUDIO_SEC) stopRec(true);
    }, 250);
  }

  async function stopRec(sendIt) {
    clearInterval(recTimer);
    recTimer = null;
    const r = rec;
    rec = null;
    recUI(false);
    if (!r) return;
    if (!sendIt) { r.cancel(); return; }
    const out = await r.stop();
    if (!out || !out.blob || out.blob.size < 900) { toast('التسجيل قصير جدًا'); return; }
    let b64 = '';
    try { b64 = await b64Of(out.blob); } catch (e) { toast('مش قادر أقرا التسجيل'); return; }
    if (b64.length > MAX_B64) { toast('التسجيل كبير — جرّب تسجيل أقصر'); return; }
    deps.onAudio(pid, { b64, mime: out.mime, dur: Math.max(1, Math.min(MAX_AUDIO_SEC, Math.round(out.dur))) });
    sync();
  }

  /* ---------- صورة ---------- */
  function pickImage() {
    const f = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
    document.body.appendChild(f);
    f.onchange = async () => {
      const file = f.files && f.files[0];
      f.remove();
      if (!file) return;
      toast('بجهّز الصورة…');
      try {
        const im = await compressImage(file);
        deps.onImage(pid, im);
        sync();
      } catch (e) {
        toast(e && e.message === 'too-big' ? 'الصورة كبيرة جدًا — جرّب صورة تانية' : 'مش قادر أقرا الصورة دي');
      }
    };
    f.click();
  }

  /* ---------- عرض الوسائط ---------- */
  function stopPlayer() {
    if (player) { try { player.pause(); } catch (e) {} }
    player = null;
    playerBtn = null;
    playerFill = null;
  }

  function audioBubble(media) {
    const fill = h('div', { class: 'audfill' });
    const btn = h('button', { class: 'audplay', html: ICON.play });
    const time = h('span', { class: 'audtime', text: fmtDur(media.dur || 0) });
    btn.onclick = () => {
      if (player && playerBtn === btn) {
        if (player.paused) { player.play().catch(() => toast('مش قادر يشغّل الصوت')); btn.innerHTML = ICON.pause; }
        else { player.pause(); btn.innerHTML = ICON.play; }
        return;
      }
      stopPlayer();
      const src = 'data:' + (media.mime || 'audio/webm') + ';base64,' + media.b64;
      const a = new Audio();
      a.preload = 'auto';
      a.src = src;
      player = a;
      playerBtn = btn;
      playerFill = fill;
      const total = media.dur || 0;
      a.ontimeupdate = () => {
        const d = (a.duration && isFinite(a.duration)) ? a.duration : total;
        const pct = d ? Math.min(100, (a.currentTime / d) * 100) : 0;
        fill.style.width = pct + '%';
        if (d) time.textContent = fmtDur(Math.max(0, d - a.currentTime));
      };
      a.onended = () => { btn.innerHTML = ICON.play; fill.style.width = '0%'; time.textContent = fmtDur(total); };
      a.onerror = () => { toast('الصوت مش قابل للتشغيل'); btn.innerHTML = ICON.play; };
      a.play().then(() => { btn.innerHTML = ICON.pause; }).catch(() => {
        toast('اضغط تاني عشان يشتغل الصوت');
        btn.innerHTML = ICON.play;
      });
    };
    return h('div', { class: 'aud' }, btn, h('div', { class: 'audtrack' }, fill), time);
  }

  function openImage(media) {
    const img = h('img', { src: 'data:' + (media.mime || 'image/jpeg') + ';base64,' + media.b64, alt: '' });
    const ov = h('div', { class: 'imgview' }, img, h('button', { class: 'imgclose', html: ICON.x }));
    ov.addEventListener('click', () => ov.remove());
    document.body.appendChild(ov);
  }

  function imageBubble(media) {
    const img = h('img', { class: 'imgmsg', src: 'data:' + (media.mime || 'image/jpeg') + ';base64,' + media.b64, alt: '' });
    img.addEventListener('click', () => openImage(media));
    return img;
  }

  function stickerBubble(stk) {
    const img = h('img', { class: 'stkmsg-img', src: 'data:' + (stk.mime || 'image/webp') + ';base64,' + stk.img, alt: 'استيكر' });
    const box = h('div', { class: 'stkmsg' }, img, stk.aud ? h('span', { class: 'stk-snd', html: ICON.speaker }) : null);
    if (stk.aud) box.addEventListener('click', () => playStickerAudio(stk.aud));
    return box;
  }

  function bubble(m) {
    const out = m.from === 'me';
    const meta = h('div', { class: 'meta' }, h('span', { text: fmtTime(m.ts) }));
    if (out) {
      const tick = h('span', { class: 'tick' + (m.state === 'read' ? ' read' : '') + (m.state === 'failed' ? ' fail' : '') });
      tick.innerHTML = m.state === 'failed' ? ICON.warn : m.state === 'pending' ? ICON.clock : m.state === 'read' ? ICON.check2 : ICON.check;
      meta.appendChild(tick);
    }
    const st = m.sticker ? stickerById(m.sticker) : null;
    let body;
    let cls = '';
    if (m.stk && m.stk.img) { body = stickerBubble(m.stk); cls = ' stkimg'; }
    else if (m.media && m.media.kind === 'image' && m.media.b64) { body = imageBubble(m.media); cls = ' pic'; }
    else if (m.media && m.media.kind === 'audio' && m.media.b64) { body = audioBubble(m.media); cls = ' audmsg'; }
    else if (st) { body = h('div', { class: 'sticker', text: st.emoji, title: st.label, onclick: () => playStickerSound(m.sticker) }); cls = ' stk'; }
    else if (m.media) body = h('div', { class: 'fbmsg', text: 'وسيط مش مدعوم' });
    else if (m.sticker) body = h('div', { class: 'fbmsg', text: 'استيكر مش مدعوم' });
    else if (m.text) body = h('div', { text: m.text });
    else body = h('div', { class: 'fbmsg', text: 'رسالة مش مدعومة' });

    const wrap = h('div', { class: 'msg ' + (out ? 'out' : 'in') + cls, data: { mid: m.mid } }, body, meta);
    if (m.state === 'failed' && m.payload) {
      wrap.appendChild(h('button', { class: 'retry', text: 'ماوصلتش — إعادة المحاولة', onclick: () => deps.onRetry(pid, m) }));
    }

    if (deps.isGroup(pid) && !out) {
      const info = deps.memberOf(pid, m.uid) || {};
      return h('div', { class: 'gline' },
        avatar(info.name || m.name || '؟', 'sm', info.photo || m.photo),
        h('div', { class: 'gcol' },
          h('div', { class: 'gnm', text: info.name || m.name || 'عضو' }),
          wrap));
    }
    return wrap;
  }

  function sync() {
    if (!root) return;
    const c = DB.chatOf(pid);
    if (!c) return;
    if (subEl) subEl.textContent = deps.statusOf(pid);
    if (nameEl) nameEl.textContent = c.name || pid;
    const stick = list.scrollTop + list.clientHeight >= list.scrollHeight - 40;
    list.replaceChildren();
    list.appendChild(h('div', { class: 'sysline', text: deps.isGroup(pid)
      ? 'الرسايل بتوصل لكل أعضاء اللمّة بس — اللي برّه اللمّة مش بيشوفها.'
      : 'الرسايل بتوصل مشفّرة من جهازك لجهازه ومش بتتخزن على سيرفر.' }));
    let day = '';
    const today = new Date().toDateString();
    for (const m of c.msgs) {
      const d = new Date(m.ts).toDateString();
      if (d !== day) {
        day = d;
        list.appendChild(h('div', { class: 'sysline', text: d === today ? 'النهاردة' : fmtWhen(m.ts) }));
      }
      list.appendChild(bubble(m));
    }
    if (deps.isTyping(pid)) list.appendChild(h('div', { class: 'typing', text: 'بيكتب…' }));
    requestAnimationFrame(() => { if (stick) list.scrollTop = list.scrollHeight; });
  }

  return {
    open(p) {
      pid = p;
      root = build();
      document.getElementById('app').appendChild(root);
      sync();
      setTimeout(() => { try { inp && inp.focus(); } catch (e) {} }, 120);
    },
    close() {
      clearInterval(recTimer);
      recTimer = null;
      if (rec) { rec.cancel(); rec = null; }
      stopPlayer();
      if (root) root.remove();
      root = null;
    },
    sync,
    pid: () => pid,
    alive: () => !!root
  };
}
