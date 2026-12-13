// WebRTC: قناة بيانات للألعاب + مكالمات صوت/فيديو، والإشارات على Firestore
import { Sig } from './fb.js';

const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'turn:global.relay.metered.ca:80', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turn:global.relay.metered.ca:443', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' }
];

export class Rtc {
  constructor(chatId, myUid, h) {
    this.chatId = chatId;
    this.me = myUid;
    this.h = h || {};
    this.sig = new Sig(chatId, myUid);
    this.dcPc = null;
    this.dc = null;
    this.callPc = null;
    this.pending = [];
    this.callId = null;
    this.sig.on((m) => this._onSignal(m));
    this.sig.start();
  }

  /* ---------- قناة البيانات ---------- */
  async ensureData() {
    if (this.dc && this.dc.readyState === 'open') return this.dc;
    if (this.dcPc) return null;
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.dcPc = pc;
    pc.onicecandidate = (e) => { if (e.candidate) this.sig.send(null, { pc: 'dc', type: 'ice', candidate: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (this.h.onDataState) this.h.onDataState(pc.connectionState); };
    const dc = pc.createDataChannel('nagaty', { ordered: true });
    this._wireDc(dc);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sig.send(null, { pc: 'dc', type: 'offer', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
    return null;
  }

  _wireDc(dc) {
    this.dc = dc;
    dc.onopen = () => { if (this.h.onDataOpen) this.h.onDataOpen(); };
    dc.onclose = () => { if (this.h.onDataClose) this.h.onDataClose(); };
    dc.onmessage = (e) => {
      let d = null;
      try { d = JSON.parse(e.data); } catch (x) { return; }
      if (this.h.onData) this.h.onData(d);
    };
  }

  sendData(obj) {
    if (this.dc && this.dc.readyState === 'open') { try { this.dc.send(JSON.stringify(obj)); return true; } catch (e) {} }
    return false;
  }
  dataOpen() { return !!(this.dc && this.dc.readyState === 'open'); }

  /* ---------- الإشارات ---------- */
  async _onSignal(m) {
    if (!m || !m.pc) return;
    if (m.pc === 'dc') {
      if (m.type === 'offer') {
        if (!this.dcPc) {
          const pc = new RTCPeerConnection({ iceServers: ICE });
          this.dcPc = pc;
          pc.onicecandidate = (e) => { if (e.candidate) this.sig.send(null, { pc: 'dc', type: 'ice', candidate: e.candidate.toJSON() }); };
          pc.ondatachannel = (ev) => this._wireDc(ev.channel);
          await pc.setRemoteDescription(new RTCSessionDescription(m.sdp));
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          this.sig.send(null, { pc: 'dc', type: 'answer', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
          this._flush('dc');
        }
      } else if (m.type === 'answer' && this.dcPc) {
        await this.dcPc.setRemoteDescription(new RTCSessionDescription(m.sdp));
        this._flush('dc');
      } else if (m.type === 'ice') {
        this._addIce('dc', m.candidate);
      }
      return;
    }
    if (m.pc === 'call') {
      if (m.type === 'offer') {
        if (this.h.onIncomingCall) this.h.onIncomingCall({ sdp: m.sdp, video: !!m.video, callId: m.callId });
      } else if (m.type === 'answer' && this.callPc) {
        await this.callPc.setRemoteDescription(new RTCSessionDescription(m.sdp));
        this._flush('call');
      } else if (m.type === 'ice') {
        this._addIce('call', m.candidate);
      } else if (m.type === 'bye') {
        if (this.h.onCallEnded) this.h.onCallEnded();
      }
    }
  }

  _addIce(which, cand) {
    const pc = which === 'dc' ? this.dcPc : this.callPc;
    if (!pc || !pc.remoteDescription) { this.pending.push({ which, cand }); return; }
    try { pc.addIceCandidate(cand); } catch (e) {}
  }
  _flush(which) {
    const rest = [];
    for (const p of this.pending) {
      const pc = p.which === 'dc' ? this.dcPc : this.callPc;
      if (p.which === which && pc && pc.remoteDescription) { try { pc.addIceCandidate(p.cand); } catch (e) {} }
      else rest.push(p);
    }
    this.pending = rest;
  }

  /* ---------- المكالمات ---------- */
  async startCall(stream, video) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.callPc = pc;
    this.callId = 'k' + Date.now().toString(36);
    pc.onicecandidate = (e) => { if (e.candidate) this.sig.send(null, { pc: 'call', type: 'ice', candidate: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { if (this.h.onRemoteStream) this.h.onRemoteStream(e.streams[0] || new MediaStream([e.track])); };
    pc.onconnectionstatechange = () => { if (this.h.onCallState) this.h.onCallState(pc.connectionState); };
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sig.send(null, { pc: 'call', type: 'offer', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }, video: !!video, callId: this.callId });
  }

  async answerCall(sdp, stream) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.callPc = pc;
    pc.onicecandidate = (e) => { if (e.candidate) this.sig.send(null, { pc: 'call', type: 'ice', candidate: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { if (this.h.onRemoteStream) this.h.onRemoteStream(e.streams[0] || new MediaStream([e.track])); };
    pc.onconnectionstatechange = () => { if (this.h.onCallState) this.h.onCallState(pc.connectionState); };
    await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    if (stream) stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    const ans = await pc.createAnswer();
    await pc.setLocalDescription(ans);
    this.sig.send(null, { pc: 'call', type: 'answer', sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
    this._flush('call');
  }

  endCall(notify) {
    if (notify) this.sig.send(null, { pc: 'call', type: 'bye' });
    if (this.callPc) { try { this.callPc.close(); } catch (e) {} }
    this.callPc = null;
  }

  close() {
    this.endCall(false);
    if (this.dcPc) { try { this.dcPc.close(); } catch (e) {} }
    this.dcPc = null;
    this.sig.stop();
  }
}
