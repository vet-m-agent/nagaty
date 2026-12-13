// Firebase: مصادقة + Firestore + إشارات WebRTC
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc,
  onSnapshot, query, where, serverTimestamp, updateDoc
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
export { onAuthStateChanged, signOut, updateProfile, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, collection, doc, query, where, serverTimestamp };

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
  await setDoc(doc(db, 'users', uid), { name, code, email, createdAt: serverTimestamp() });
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
  const cur = await getDoc(ref);
  if (!cur.exists()) {
    await setDoc(ref, { members: [a, b].sort(), names: { [a]: nameA, [b]: nameB }, createdAt: Date.now(), lastRead: {} });
  }
  return id;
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
      return { mid: d.id, uid: v.uid, text: v.text || '', ts: (v.ts && v.ts.toMillis) ? v.ts.toMillis() : (v.at || Date.now()) };
    });
    list.sort((x, y) => x.ts - y.ts);
    cb(list);
  }, (err) => { console.error('watchMessages', err); });
}
export async function sendMessage(chatId, uid, text) {
  return addDoc(collection(db, 'chats', chatId, 'messages'), { uid, text, ts: serverTimestamp(), at: Date.now() });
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
    const col = collection(db, 'chats', this.chatId, 'signal');
    this.unsub = onSnapshot(col, (snap) => {
      snap.docChanges().forEach(async (ch) => {
        if (ch.type !== 'added') return;
        const v = ch.doc.data();
        if (!v || v.from === this.me) return;
        if (v.to && v.to !== this.me) return;
        try { await deleteDoc(ch.doc.ref); } catch (e) {}
        this.handlers.forEach((h) => { try { h(v); } catch (e) {} });
      });
    }, (e) => console.error('sig', e));
  }
  async send(to, payload) {
    await addDoc(collection(db, 'chats', this.chatId, 'signal'),
      Object.assign({ from: this.me, to, at: Date.now() }, payload));
  }
  stop() { if (this.unsub) { try { this.unsub(); } catch (e) {} } }
}
