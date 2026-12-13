import { initializeApp } from 'firebase/app';
import {
  connectFirestoreEmulator, disableNetwork, doc, enableNetwork, getDocFromServer, initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore';
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { useEffect, useState } from 'react';

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});

// Long polling forțat: pe date mobile și pe unele Wi-Fi-uri, conexiunea „streaming”
// e ținută în buffer de rețea și o schimbare ajunge abia când vine următoarea.
// Cache local (IndexedDB): la reîncărcare se citesc de la server doar documentele schimbate.
export const db = initializeFirestore(app, {
  experimentalForceLongPolling: true,
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// Reconectare gratuită: dacă un ascultător rămâne pe datele din cache (conexiune moartă) cât timp
// pagina e vizibilă, refacem conexiunea. Nu costă citiri decât dacă s-a schimbat ceva între timp.
let staleTimer = null;
function watchFresh(fromCache) {
  if (!fromCache) { clearTimeout(staleTimer); staleTimer = null; return; }
  if (staleTimer) return;
  staleTimer = setTimeout(() => {
    staleTimer = null;
    if (document.visibilityState === 'visible' && navigator.onLine) disableNetwork(db).then(() => enableNetwork(db)).catch(() => {});
  }, 8000);
}

// Când telefonul revine din standby sau din alt tab, refacem conexiunea imediat,
// ca să prindă pe loc schimbările de lumini / pași (altfel poate întârzia zeci de secunde).
if (typeof document !== 'undefined') {
  let last = Date.now();
  const kick = () => {
    if (document.visibilityState !== 'visible') { last = Date.now(); return; }
    if (Date.now() - last < 3000) return;
    last = Date.now();
    disableNetwork(db).then(() => enableNetwork(db)).catch(() => {});
  };
  document.addEventListener('visibilitychange', kick);
  window.addEventListener('online', () => enableNetwork(db).catch(() => {}));
}
export const auth = getAuth(app);
// Doar pentru teste locale (VITE_EMULATOR=1 npm run dev): emulatorul Firebase, nu baza reală
if (import.meta.env.VITE_EMULATOR === '1') {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}
export const ADMIN_EMAILS = ['bishackathlon@gmail.com'];
// Intrarea demo în panou, fără parolă (pentru juriu): cont anonim + semn salvat în browser.
// Regulile Firestore dau drepturi de panou oricărui cont anonim; emailurile fanilor rămân doar la contul echipei.
const DEMO_KEY = 'bis-admin-demo';
export function isDemoAdmin(user) {
  try { return !!user && user.isAnonymous && localStorage.getItem(DEMO_KEY) === '1'; } catch { return false; }
}
export function setDemoAdmin(on) {
  try { if (on) localStorage.setItem(DEMO_KEY, '1'); else localStorage.removeItem(DEMO_KEY); } catch { /* fără stocare: demo-ul ține până la reîncărcare */ }
}
export function canUsePanel(user) {
  return !!user && ((!user.isAnonymous && ADMIN_EMAILS.includes(user.email)) || isDemoAdmin(user));
}

// Utilizatorul curent; pentru fani pornește automat o sesiune anonimă
export function useUser({ anonymous = false } = {}) {
  const [user, setUser] = useState(undefined);
  useEffect(() => onAuthStateChanged(auth, (u) => {
    if (!u && anonymous) { signInAnonymously(auth).catch(console.error); return; }
    setUser(u || null);
  }), [anonymous]);
  return user;
}

// Un document ascultat live (path ca text, ex. "concerts/abc").
// REGULĂ (planul gratuit = 50.000 de citiri/zi): fără verificări periodice pe telefoane.
// poll (ms) doar pe ecranul mare (un singur exemplar), ca plasă de siguranță rară.
export function useDocData(path, { poll = 0 } = {}) {
  const [state, setState] = useState({ loading: true, data: null });
  useEffect(() => {
    if (!path) { setState({ loading: true, data: null }); return undefined; }
    const ref = doc(db, path);
    let last = '';
    const put = (d) => {
      const data = d.exists() ? { id: d.id, ...d.data() } : null;
      const key = JSON.stringify(data);
      if (key === last) return;
      last = key;
      setState({ loading: false, data });
    };
    const unsub = onSnapshot(ref, { includeMetadataChanges: true }, (d) => { watchFresh(d.metadata.fromCache); put(d); },
      (e) => { console.error(path, e); setState({ loading: false, data: null, error: e }); });
    let timer;
    if (poll) {
      timer = setInterval(() => {
        if (document.visibilityState === 'visible') getDocFromServer(ref).then(put).catch(() => {});
      }, poll);
    }
    return () => { unsub(); if (timer) clearInterval(timer); };
  }, [path, poll]);
  return state;
}

// O interogare ascultată live; key se schimbă când trebuie refăcută
export function useQueryData(key, makeQuery) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    if (!key) { setRows([]); return undefined; }
    return onSnapshot(makeQuery(),
      (snap) => setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => console.error(key, e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return rows;
}

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}
