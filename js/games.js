// ركن الترفيه: ألعاب هنجمة، بتتلعب بين الاتنين على نفس قناة الشات
import xo from './games/xo.js';
import dominoes from './games/dominoes.js';
import snakes from './games/snakes.js';
import ludo from './games/ludo.js';
import chess from './games/chess.js';
import tawla from './games/tawla.js';
import tarneeb from './tarneeb.js';
import autobus from './autobus.js';
import jasees from './jasees.js';

// الجاسوس متوقف مؤقتًا: حالة الدور السري بتتقرأ من مستند الغرفة المشترك، فالغش ممكن
// لحد ما الحالة السرية تتنقل لمستندات لكل لاعب مع انتقالات محسومة على السيرفر
export const GAMES = [xo, dominoes, snakes, ludo, chess, tawla, tarneeb, autobus];

// أيقونات كروت الألعاب: SVG جوه التطبيق (مش إيموجي الخط)
const sv = (d) => '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
export const GAME_ICON = {
  xo: sv('<circle cx="8" cy="12" r="4.2"/><path d="M14.4 8.2l5.4 7.6M19.8 8.2l-5.4 7.6"/>'),
  dominoes: sv('<rect x="6.5" y="2.8" width="11" height="18.4" rx="2.6"/><path d="M6.5 12h11"/><circle cx="9.8" cy="7.3" r=".9" fill="currentColor"/><circle cx="14.2" cy="7.3" r=".9" fill="currentColor"/><circle cx="12" cy="16.6" r=".9" fill="currentColor"/>'),
  snakes: sv('<path d="M6.5 21V5M11.5 21V5M6.5 9.5h5M6.5 14h5M6.5 18.5h5"/><path d="M16 4c2.6 0 2.6 3.2 0 3.2s-2.6 3.2 0 3.2 2.6 3.2 0 3.2"/><circle cx="16" cy="18.6" r="1.7"/>'),
  ludo: sv('<rect x="3" y="3" width="18" height="18" rx="3.4"/><path d="M12 3v18M3 12h18"/><circle cx="7.5" cy="7.5" r="1.5" fill="currentColor"/><circle cx="16.5" cy="16.5" r="1.5" fill="currentColor"/>'),
  chess: sv('<circle cx="12" cy="6.6" r="2.7"/><path d="M9.4 11.4h5.2l-1 5.2h-3.2z"/><path d="M6.8 20.4h10.4"/><path d="M9.4 16.6h5.2"/>'),
  jasees: sv('<circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c0-3.6 2.9-6.2 6.5-6.2s6.5 2.6 6.5 6.2"/><path d="M16.4 4.6l2.2 2.2M18.6 4.6l-2.2 2.2"/>'),
  autobus: sv('<rect x="3" y="6" width="18" height="12" rx="2.6"/><circle cx="7.6" cy="19" r="1.6"/><circle cx="16.4" cy="19" r="1.6"/><path d="M3 13.6h18"/><path d="M8 6V4.4h8V6"/>'),
  estmish: sv('<rect x="2.6" y="5" width="10.4" height="14" rx="2"/><path d="M9.4 9.4l5.2 2.4M9.4 14.6l5.2-2.4"/><path d="M17 7.6l4 2.2-4 2.2z" fill="currentColor"/>'),
  tarneeb: sv('<rect x="3.2" y="4" width="8.6" height="12.6" rx="1.8"/><path d="M12.6 8.4l6.2-1.9 3.2 10.2-6.2 1.9z"/><circle cx="7.5" cy="10.3" r="1" fill="currentColor"/>'),
  tawla: sv('<path d="M4 4v16M20 4v16"/><path d="M4 8.5h16M4 15.5h16"/><circle cx="9" cy="6.4" r="1.3" fill="currentColor"/><circle cx="9" cy="12" r="1.3" fill="currentColor"/><circle cx="15" cy="17.6" r="1.3" fill="currentColor"/>')
};

export const gameById = (id) => GAMES.find((g) => g.id === id);

// seat 0 = اللي بعت الدعوة (هو اللي بيحسب الحالة)، seat 1 = اللي قبل
export class GameHost {
  constructor(h) {
    this.h = h;
    this.cur = null;
  }

  invite(gameId, pid) {
    const g = gameById(gameId);
    if (!g || !pid) return;
    this.cur = {
      gameId, pid, seat: 0, host: true, state: null,
      names: [this.h.myName(), this.h.nameOf(pid)], waiting: true
    };
    this.h.send(pid, { t: 'game', op: 'invite', gameId });
    this.h.onChange();
  }

  accept(pid, gameId) {
    const g = gameById(gameId);
    if (!g) return;
    this.cur = {
      gameId, pid, seat: 1, host: false, state: null,
      names: [this.h.nameOf(pid), this.h.myName()], waiting: true
    };
    this.h.send(pid, { t: 'game', op: 'accept', gameId });
    this.h.onChange();
  }

  decline(pid, gameId) {
    this.h.send(pid, { t: 'game', op: 'decline', gameId });
    this.cur = null;
    this.h.onChange();
  }

  handle(pid, m) {
    if (!m || m.t !== 'game') return;
    if (m.op === 'invite') {
      if (this.h.onInvite) this.h.onInvite(pid, m.gameId);
      return;
    }
    if (m.op === 'accept') {
      if (!this.cur || !this.cur.host || this.cur.pid !== pid) return;
      const g = gameById(this.cur.gameId);
      this.cur.state = g.init();
      this.cur.names = [this.h.myName(), this.h.nameOf(pid)];
      this.cur.waiting = false;
      this.h.send(pid, {
        t: 'game', op: 'start', gameId: this.cur.gameId,
        state: this.cur.state, names: this.cur.names
      });
      this.h.onChange();
      return;
    }
    if (m.op === 'decline') {
      if (this.cur && this.cur.pid === pid) { this.cur = null; this.h.onChange(); }
      return;
    }
    if (m.op === 'start') {
      this.cur = {
        gameId: m.gameId, pid, seat: 1, host: false, state: m.state,
        names: m.names || [this.h.nameOf(pid), this.h.myName()], waiting: false
      };
      this.h.onChange();
      return;
    }
    if (m.op === 'act' && this.cur && this.cur.host && this.cur.state) {
      const g = gameById(this.cur.gameId);
      const res = g.apply(this.cur.state, m.action, 1);
      if (res && res.error) return;
      this.cur.state = res.state;
      this.h.send(pid, { t: 'game', op: 'state', state: this.cur.state });
      this.h.onChange();
      return;
    }
    if (m.op === 'state' && this.cur && !this.cur.host) {
      this.cur.state = m.state;
      this.h.onChange();
      return;
    }
    if (m.op === 'end') {
      this.cur = null;
      this.h.onChange();
    }
  }

  act(action) {
    const c = this.cur;
    if (!c || !c.state) return;
    const g = gameById(c.gameId);
    if (c.host) {
      const res = g.apply(c.state, action, 0);
      if (res && res.error) { this.h.toast(res.error); return; }
      c.state = res.state;
      this.h.send(c.pid, { t: 'game', op: 'state', state: c.state });
      this.h.onChange();
    } else {
      this.h.send(c.pid, { t: 'game', op: 'act', action });
    }
  }

  leave() {
    if (this.cur && this.cur.state) this.h.send(this.cur.pid, { t: 'game', op: 'end' });
    this.cur = null;
    this.h.onChange();
  }
}
