// Firebase: مصادقة + Firestore + إشارات WebRTC
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc,
  onSnapshot, query, where, serverTimestamp, updateDoc, arrayUnion,
  runTransaction, orderBy, limit
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export const FB = {
  apiKey: 'AIzaSyC5vdQ2XMP-du_s08IRZzEPG8v7-ibXWx4',
  authDomain: 'hamlagaa.firebaseapp.com',
  projectId: 'hamlagaa',
  storageBucket: 'hamlagaa.firebasestorage.app',
  messagingSenderId: '385459965113',
  appId: '1:385459965113:web:d2614ef81d632171b01f68'
};

const app = initializeApp(FB);
export const auth = getAuth(app);
export const db = getFirestore(app);
export { onAuthStateChanged, signOut, updateProfile, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, collection, doc, query, where, serverTimestamp, arrayUnion, runTransaction, orderBy, limit };

/* ---------- الكود السري ---------- */
export const genCode = () => {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += a[Math.floor(Math.random() * a.length)];
  return s.slice(0, 4) + '-' + s.slice(4);
};
export const normCode = (c) => String(c || '').trim().toLowerCase().replace(/[\s\-_.]+/g, '');
export async function hashCode(code) {
  const raw = 'nagaty1|' + normCode(code);
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
  } catch (e) {
    let h = 0x811c9dc5;
    for (let i = 0; i < raw.length; i++) h = ((h ^ raw.charCodeAt(i)) * 16777619) >>> 0;
    return 'f' + h.toString(16).padStart(8, '0') + raw.length;
  }
}
export const chatIdOf = (a, b) => 'c_' + [a, b].sort().join('_');

export async function signUp(email, pass, name, code) {
  const cred = await createUserWithEmailAndPassword(auth, email, pass);
  const uid = cred.user.uid;
  await setDoc(doc(db, 'users', uid), { name, code, email, photo: '', createdAt: serverTimestamp() });
  await setDoc(doc(db, 'codes', await hashCode(code)), { uid, name });
  return uid;
}
export async function signIn(email, pass) {
  const cred = await signInWithEmailAndPassword(auth, email, pass);
  return cred.user.uid;
}

/* ---------- محادثات ---------- */
export async function myProfile(uid) {
  const d = await getDoc(doc(db, 'users', uid));
  return d.exists() ? d.data() : null;
}
export async function uidFromCode(code) {
  const d = await getDoc(doc(db, 'codes', await hashCode(code)));
  return d.exists() ? d.data() : null;
}
export async function ensureChat(a, b, nameA, nameB) {
  const id = chatIdOf(a, b);
  const ref = doc(db, 'chats', id);
  let cur = null;
  try { cur = await getDoc(ref); } catch (e) { cur = null; }
  if (!cur || !cur.exists()) {
    await setDoc(ref, {
      members: [a, b].sort(),
      names: { [a]: nameA, [b]: nameB },
      photos: {},
      createdBy: a,
      state: 'pending',
      createdAt: Date.now(),
      lastRead: {}
    });
    return { id, created: true, state: 'pending' };
  }
  return { id, created: false, state: (cur.data().state || '') };
}

export async function approveChat(chatId) {
  await updateDoc(doc(db, 'chats', chatId), { state: 'approved' });
}
export async function rejectChat(chatId) {
  await updateDoc(doc(db, 'chats', chatId), { state: 'rejected' });
}
export function watchChats(uid, cb) {
  const q = query(collection(db, 'chats'), where('members', 'array-contains', uid));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => Object.assign({ id: d.id }, d.data())));
  }, (err) => { console.error('watchChats', err); });
}
export function watchMessages(chatId, cb) {
  return onSnapshot(collection(db, 'chats', chatId, 'messages'), (snap) => {
    const list = snap.docs.map((d) => {
      const v = d.data();
      return { mid: d.id, uid: v.uid, text: v.text || '', sticker: v.sticker || '', stk: v.stk || null, media: v.media || null, name: v.name || '', photo: v.photo || '', ts: (v.ts && v.ts.toMillis) ? v.ts.toMillis() : (v.at || Date.now()) };
    });
    list.sort((x, y) => x.ts - y.ts);
    cb(list);
  }, (err) => { console.error('watchMessages', err); });
}
export async function sendMessage(chatId, uid, text, extra) {
  return addDoc(collection(db, 'chats', chatId, 'messages'),
    Object.assign({ uid, text, ts: serverTimestamp(), at: Date.now() }, extra || {}));
}
export async function markRead(chatId, uid) {
  try { await updateDoc(doc(db, 'chats', chatId), { ['lastRead.' + uid]: Date.now() }); } catch (e) {}
}
export async function setTyping(chatId, uid) {
  try { await updateDoc(doc(db, 'chats', chatId), { ['typing.' + uid]: Date.now() }); } catch (e) {}
}

/* ---------- بلوك ---------- */
export function watchBlocked(uid, cb) {
  return onSnapshot(collection(db, 'users', uid, 'blocked'), (snap) => {
    cb(snap.docs.map((d) => d.id));
  }, () => {});
}
export async function blockUser(uid, other) {
  await setDoc(doc(db, 'users', uid, 'blocked', other), { at: Date.now() });
}
export async function unblockUser(uid, other) {
  await deleteDoc(doc(db, 'users', uid, 'blocked', other));
}

/* ---------- إشارات WebRTC ---------- */
export class Sig {
  constructor(chatId, myUid) {
    this.chatId = chatId;
    this.me = myUid;
    this.unsub = null;
    this.handlers = [];
  }
  on(fn) { this.handlers.push(fn); }
  start() {
    this.stopped = false;
    const col = collection(db, 'chats', this.chatId, 'signal');
    this.unsub = onSnapshot(col, (snap) => {
      this.tries = 0;
      snap.docChanges().forEach(async (ch) => {
        if (ch.type !== 'added') return;
        const v = ch.doc.data();
        if (!v || v.from === this.me) return;
        if (v.to && v.to !== this.me) return;
        try { await deleteDoc(ch.doc.ref); } catch (e) {}
        this.handlers.forEach((h) => { try { h(v); } catch (e) {} });
      });
    }, (e) => {
      // لو الاستماع اتفصل (مثلاً المحادثة لسه مش معتمدة وقت الإنشاء) نعيد المحاولة
      if (this.stopped) return;
      this.tries = (this.tries || 0) + 1;
      if (this.tries > 8) { console.error('sig', (e && e.code) || '', (e && e.message) || ''); return; }
      try { if (this.unsub) this.unsub(); } catch (x) {}
      this.unsub = null;
      setTimeout(() => { if (!this.stopped && !this.unsub) this.start(); }, 1500);
    });
  }
  async send(to, payload) {
    await addDoc(collection(db, 'chats', this.chatId, 'signal'),
      Object.assign({ from: this.me, to, at: Date.now() }, payload));
  }
  stop() { this.stopped = true; if (this.unsub) { try { this.unsub(); } catch (e) {} } this.unsub = null; }
}


/* ---------- صورة البروفايل ---------- */
export async function setPhoto(uid, photo) {
  await updateDoc(doc(db, 'users', uid), { photo: photo || '' });
}
export async function putPhotoInChat(chatId, uid, photo) {
  try { await updateDoc(doc(db, 'chats', chatId), { ['photos.' + uid]: photo || '' }); } catch (e) {}
}
export async function putPhotoInGroup(gid, uid, photo) {
  try { await updateDoc(doc(db, 'groups', gid), { ['photos.' + uid]: photo || '' }); } catch (e) {}
}

/* ---------- جروبات بمفتاح ---------- */
export const groupHash = (key) => hashCode('group|' + key);

export async function createGroup(name, key, me) {
  const hash = await groupHash(key);
  const taken = await getDoc(doc(db, 'groupKeys', hash));
  if (taken.exists()) {
    const e = new Error('key-taken');
    e.code = 'key-taken';
    throw e;
  }
  const ref = await addDoc(collection(db, 'groups'), {
    name,
    owner: me.uid,
    keyHash: hash,
    members: [me.uid],
    names: { [me.uid]: me.name },
    photos: { [me.uid]: me.photo || '' },
    status: { [me.uid]: 'approved' },
    createdAt: Date.now()
  });
  await setDoc(doc(db, 'groupKeys', hash), { gid: ref.id, name });
  return ref.id;
}

// بيرجّع gid لو المفتاح صح، وnull لو مفيش جروب بالمفتاح ده
export async function joinGroup(key, me) {
  const hash = await groupHash(key);
  const kd = await getDoc(doc(db, 'groupKeys', hash));
  if (!kd.exists()) return null;
  const gid = kd.data().gid;
  try {
    const cur = await getDoc(doc(db, 'groups', gid));
    if (cur.exists() && (cur.data().members || []).indexOf(me.uid) >= 0) {
      return { gid, state: ((cur.data().status || {})[me.uid]) || '' };
    }
  } catch (e) {}
  await updateDoc(doc(db, 'groups', gid), {
    members: arrayUnion(me.uid),
    ['names.' + me.uid]: me.name,
    ['photos.' + me.uid]: me.photo || '',
    ['status.' + me.uid]: 'pending',
    joinedWith: hash
  });
  return { gid, state: 'pending' };
}

export async function setMemberState(gid, uid, state) {
  await updateDoc(doc(db, 'groups', gid), { approvedUid: uid, ['status.' + uid]: state });
}

export function watchGroups(uid, cb) {
  const q = query(collection(db, 'groups'), where('members', 'array-contains', uid));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => Object.assign({ id: d.id }, d.data())));
  }, (err) => { console.error('watchGroups', err); });
}

export function watchGroupDoc(gid, cb) {
  return onSnapshot(doc(db, 'groups', gid), (d) => { if (d.exists()) cb(Object.assign({ id: d.id }, d.data())); }, () => {});
}

export function watchGroupMessages(gid, cb) {
  return onSnapshot(collection(db, 'groups', gid, 'messages'), (snap) => {
    const list = snap.docs.map((d) => {
      const v = d.data();
      return {
        mid: d.id, uid: v.uid, text: v.text || '', sticker: v.sticker || '', stk: v.stk || null, media: v.media || null,
        name: v.name || '', photo: v.photo || '',
        ts: (v.ts && v.ts.toMillis) ? v.ts.toMillis() : (v.at || Date.now())
      };
    });
    list.sort((x, y) => x.ts - y.ts);
    cb(list);
  }, (err) => { console.error('watchGroupMessages', err); });
}

export async function sendGroupMessage(gid, uid, text, extra, me) {
  await addDoc(collection(db, 'groups', gid, 'messages'),
    Object.assign({ uid, text, name: (me && me.name) || '', photo: (me && me.photo) || '', ts: serverTimestamp(), at: Date.now() }, extra || {}));
  try {
    const md = (extra && extra.media) || null;
    const sk = (extra && extra.stk) || null;
    const pv = sk ? '🎨 استيكر' : md ? (md.kind === 'audio' ? '🎤 رسالة صوتية' : '📷 صورة') : text;
    await updateDoc(doc(db, 'groups', gid), { lastMsg: { text: pv, uid, at: Date.now(), sticker: (extra && extra.sticker) || '' } });
  } catch (e) {}
}

export async function markGroupRead(gid, uid) {
  try { await updateDoc(doc(db, 'groups', gid), { ['lastRead.' + uid]: Date.now() }); } catch (e) {}
}


/* ---------- ترحيل المحادثات القديمة (قبل الموافقة) ---------- */
export async function migrateChat(chatId) {
  try { await updateDoc(doc(db, 'chats', chatId), { state: 'approved' }); } catch (e) {}
}
export async function migrateGroup(gid, uid) {
  try { await updateDoc(doc(db, 'groups', gid), { ['status.' + uid]: 'approved' }); } catch (e) {}
}

/* ---------- جروبات: إنشاء بأعضاء + شيل عضو ---------- */
export async function createGroupWithMembers(name, members, names, photos, me) {
  const status = {};
  const nm = {};
  const ph = {};
  for (const u of members) {
    status[u] = u === me.uid ? 'approved' : 'approved';
    nm[u] = (names && names[u]) || (u === me.uid ? me.name : 'عضو');
    ph[u] = (photos && photos[u]) || '';
  }
  const ref = await addDoc(collection(db, 'groups'), {
    name,
    owner: me.uid,
    members,
    names: nm,
    photos: ph,
    status,
    createdAt: Date.now()
  });
  return ref.id;
}

export async function removeMember(gid, uid) {
  const d = await getDoc(doc(db, 'groups', gid));
  if (!d.exists()) return;
  const v = d.data();
  const members = (v.members || []).filter((u) => u !== uid);
  await updateDoc(doc(db, 'groups', gid), {
    members,
    ['status.' + uid]: 'removed'
  });
}
