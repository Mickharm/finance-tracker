// 設定／更換開啟保護的密碼（見 src/lib/lock.js）。
// 密碼只從命令列帶進來、只把雜湊值寫進帳本 settings/app_lock，不會留在任何檔案或 git 裡。
//
// 用法（在專案資料夾）：
//   node tools/set-pin.mjs <士程的密碼> <佳欣的密碼>
//   node tools/set-pin.mjs --check <士程的密碼> <佳欣的密碼>   ← 只核對，不寫入
// 密碼必須是 4 位數字。換密碼後，已經解鎖的裝置不受影響（要重新驗證請在 App 裡「鎖上這台裝置」）。
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, serverTimestamp, terminate } from 'firebase/firestore';
import { firebaseConfig, appId, LEDGER_ID } from '../src/lib/firebaseConfig.js';
import { hashPin, PIN_LENGTH } from '../src/lib/pinHash.js';

const args = process.argv.slice(2);
const checkOnly = args[0] === '--check';
const [me, her] = checkOnly ? args.slice(1) : args;
const valid = (p) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(p || '');
if (!valid(me) || !valid(her)) {
  console.error(`用法：node tools/set-pin.mjs [--check] <士程的密碼> <佳欣的密碼>（各 ${PIN_LENGTH} 位數字）`);
  process.exit(1);
}

const app = initializeApp(firebaseConfig);
await signInAnonymously(getAuth(app));
const db = getFirestore(app);
const ref = doc(db, 'artifacts', appId, 'ledgers', LEDGER_ID, 'settings', 'app_lock');
const want = { myself: hashPin('myself', me), partner: hashPin('partner', her) };

if (!checkOnly) {
  await setDoc(ref, { pinHash: want, updatedAt: serverTimestamp() });
  console.log('已寫入 settings/app_lock（只有雜湊值）。');
}
const snap = await getDoc(ref);
const got = snap.data()?.pinHash || {};
const ok = got.myself === want.myself && got.partner === want.partner;
console.log(ok ? '核對結果：兩組密碼都正確。' : '核對結果：不一致！');
await terminate(db);
process.exit(ok ? 0 : 2);
