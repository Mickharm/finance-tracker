// 開啟保護：一台裝置（手機／瀏覽器）第一次打開時，要選記帳人並輸入 4 位數密碼。
// 這是「門鎖」不是加密——目的是讓拿到網址的陌生人看不到內容。
// - 密碼不寫在程式碼裡（repo 是公開的），帳本的 settings/app_lock 只存雜湊值
//   （用 tools/set-pin.mjs 設定）。
// - 解鎖成功後這台裝置會記住（localStorage），之後每天打開都不用再輸入；
//   預算設定頁可以「鎖上這支手機」。正式版與預覽版同網域，解鎖一次兩邊都通。
import { signInAnonymously } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, appId, LEDGER_ID } from './firebase';
import { setDevicePayer } from './quickAdd';
import { hashPin } from './pinHash';

const UNLOCK_KEY = 'ft-unlocked';
const FAIL_KEY = 'ft-unlock-fails';
const MAX_TRIES = 5;          // 連錯幾次就要等
const WAIT_MS = 30000;        // 要等多久

const isUnlocked = () => {
  try {
    const v = JSON.parse(localStorage.getItem(UNLOCK_KEY) || 'null');
    return !!v && (v.who === 'myself' || v.who === 'partner');
  } catch { return false; }
};

const markUnlocked = (who) => {
  try {
    localStorage.setItem(UNLOCK_KEY, JSON.stringify({ who, at: Date.now() }));
    localStorage.removeItem(FAIL_KEY);
  } catch { /* 無痕模式等情況：這次照樣進去，下次再問 */ }
  setDevicePayer(who); // 解鎖的人＝這支手機的記帳人，記帳抽屜就不用再問一次
};

const lockDevice = () => { try { localStorage.removeItem(UNLOCK_KEY); } catch { /* ignore */ } };

// 連錯的紀錄：{ n: 次數, until: 等到什麼時候 }（重新整理也不會歸零）
const readFails = () => { try { return JSON.parse(localStorage.getItem(FAIL_KEY) || 'null') || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } };
const recordFail = () => {
  const f = readFails();
  const n = f.n + 1;
  const next = n >= MAX_TRIES ? { n: 0, until: Date.now() + WAIT_MS } : { n, until: 0 };
  try { localStorage.setItem(FAIL_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
};

// 回傳 'ok'｜'wrong'｜'unset'（還沒設定密碼）｜'offline'（第一次解鎖需要網路）
const verifyPin = async (who, pin) => {
  try {
    await auth.authStateReady();                 // 先等既有的登入狀態還原，避免多開一個匿名帳號
    if (!auth.currentUser) await signInAnonymously(auth);
    const snap = await getDoc(doc(db, 'artifacts', appId, 'ledgers', LEDGER_ID, 'settings', 'app_lock'));
    const stored = snap.exists() ? snap.data()?.pinHash?.[who] : null;
    if (!stored) return 'unset';
    return hashPin(who, pin) === stored ? 'ok' : 'wrong';
  } catch (e) {
    console.warn('Unlock check failed:', e);
    return 'offline';
  }
};

export { isUnlocked, markUnlocked, lockDevice, readFails, recordFail, verifyPin };
