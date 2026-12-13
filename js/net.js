// الاتصال: PeerJS على البروكر العام المجاني (0.peerjs.com) — بدون حساب ولا سيرفر
// ICE: STUN جوجل + TURN عام مجاني (عشان يعدي شبكات الموبايل)
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'turn:global.relay.metered.ca:80', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turn:global.relay.metered.ca:443', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' }
];

export const newId = () =>
  'ngt-' + Math.random().toString(36).slice(2, 6) + Math.random().toString(36).slice(2, 6);

export class Net {
  constructor(h) {
    this.h = h || {};
    this.peer = null;
    this.conns = new Map();
    this.myId = '';
  }

  get online() { return !!(this.peer && !this.peer.destroyed && this.peer.open); }

  start(id, tries = 0) {
    return new Promise((resolve, reject) => {
      let p;
      try {
        p = new Peer(id, { config: { iceServers: ICE }, debug: 0 });
      } catch (e) { reject(e); return; }
      this.peer = p;
      let opened = false;
      p.on('open', (pid) => { opened = true; this.myId = pid; resolve(pid); });
      p.on('error', (e) => {
        const t = e && e.type;
        if (!opened) {
          if (t === 'unavailable-id' && tries < 4) {
            try { p.destroy(); } catch (x) {}
            this.start(newId(), tries + 1).then(resolve, reject);
            return;
          }
          reject(e);
          return;
        }
        if (t === 'peer-unavailable') {
          const m = String((e && e.message) || '');
          const pid = m.split(' ').pop();
          if (this.h.onPeerUnavailable) this.h.onPeerUnavailable(pid);
        } else if (this.h.onNetError) {
          this.h.onNetError(e);
        }
      });
      p.on('disconnected', () => { try { p.reconnect(); } catch (e) {} });
      p.on('connection', (conn) => this._wire(conn));
      p.on('call', (call) => { if (this.h.onIncomingCall) this.h.onIncomingCall(call); });
    });
  }

  _wire(conn) {
    const pid = conn.peer;
    if (!pid) return;
    conn.on('data', (d) => { if (this.h.onData) this.h.onData(pid, d); });
    conn.on('close', () => {
      if (this.conns.get(pid) === conn) {
        this.conns.delete(pid);
        if (this.h.onClose) this.h.onClose(pid);
      }
    });
    conn.on('error', (e) => { if (this.h.onNetError) this.h.onNetError(e, pid); });
    const prev = this.conns.get(pid);
    if (prev && prev !== conn && prev.open) { try { prev.close(); } catch (e) {} }
    this.conns.set(pid, conn);
    if (conn.open) { if (this.h.onOpen) this.h.onOpen(pid); }
    else conn.on('open', () => { if (this.h.onOpen) this.h.onOpen(pid); });
  }

  connect(pid) {
    const ex = this.conns.get(pid);
    if (ex && ex.open) return Promise.resolve(ex);
    if (!this.peer || this.peer.destroyed) return Promise.reject(new Error('offline'));
    return new Promise((resolve, reject) => {
      let conn;
      try {
        conn = this.peer.connect(pid, { reliable: true, serialization: 'json' });
      } catch (e) { reject(e); return; }
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        reject(new Error('timeout'));
      }, 15000);
      conn.on('open', () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this._wire(conn);
        resolve(conn);
      });
      conn.on('error', (e) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  send(pid, obj) {
    const c = this.conns.get(pid);
    if (c && c.open) {
      try { c.send(obj); return true; } catch (e) { return false; }
    }
    return false;
  }

  isOpen(pid) {
    const c = this.conns.get(pid);
    return !!(c && c.open);
  }

  call(pid, stream, meta) {
    return this.peer.call(pid, stream, { metadata: meta || {} });
  }
}
