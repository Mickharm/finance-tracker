// ─── 固定支出每月自動入帳 ───────────────────────────────────────────────────
// 只用「這一年自己的、完整的、已和伺服器核對過」的設定來入帳（由 App 把關，交易內再檢查一次）。
// 三道防線不會重複入帳：
//   1. lastRecurringCheck 記著入帳到哪個月，讀和寫在同一個交易裡：兩支手機同時開也只有一支成功
//   2. 每筆紀錄的文件代號固定是「月份＋誰＋名稱」：就算上面那個記號不見了，同一個月也不會多一筆
//   3. 離線時交易會失敗（不會先寫在手機裡），連上線再試
import { isRecurringOn } from './budget.js';
import { GLOBAL_ID, configId, fitRecurring, isComplete } from './yearConfig.js';

const monthNo = (ym) => { const [y, m] = String(ym || '').split('-').map(Number); return y && m ? y * 12 + m : 0; };

// 這個月已經入帳過了嗎。只多一個月也算：出國時手機退回上個月底，不可以再補一次上個月。
// 多更多是手機時間曾經調錯，不能因此擋住之後每個月的入帳
const isPosted = (last, month) => { const ahead = monthNo(last) - monthNo(month); return ahead === 0 || ahead === 1; };

// 這個月要入帳的紀錄：[{ id, data }]。設定不完整、已經入帳過、這個月沒有有效的項目 → 空的
const duePosts = (config, month) => {
  if (!isComplete(config) || isPosted(config.lastRecurringCheck, month)) return [];
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const ids = new Set();
  return fitRecurring(config).recurringItems.filter((i) => isRecurringOn(i, month)).map((i) => {
    const payer = i.payer || 'myself';
    const base = `auto-${month}-${payer}-${[...String(i.name ?? '').trim().replace(/\//g, '／')].slice(0, 80).join('')}`;
    let id = base;
    for (let k = 2; ids.has(id); k++) id = `${base}-${k}`; // 同一個人有兩筆同名的
    ids.add(id);
    const day = Math.min(Math.max(1, parseInt(i.day || 1, 10) || 1), daysInMonth);
    return { id, data: { amount: Number(i.amount) || 0, type: 'monthly', group: i.group ?? '', category: i.category ?? '', note: i.name ?? '', date: `${month}-${String(day).padStart(2, '0')}`, payer } };
  });
};

// 入帳。store：{ transact(fn), ref(設定代號), txRef(紀錄代號), stamp() }。
// 回傳 { count, total }；別台裝置已經做完、或這個月沒有要入帳的，回傳 null
const postRecurring = ({ transact, ref, txRef, stamp }, month) => transact(async (tx) => {
  const yearRef = ref(configId(month.slice(0, 4)));
  const snap = await tx.get(yearRef);
  const due = snap.exists() ? duePosts(snap.data(), month) : [];
  if (!due.length) return null;
  const fresh = [];
  for (const p of due) if (!(await tx.get(txRef(p.id))).exists()) fresh.push(p);
  fresh.forEach((p) => tx.set(txRef(p.id), { ...p.data, createdAt: stamp() }));
  tx.set(yearRef, { lastRecurringCheck: month }, { merge: true });
  tx.set(ref(GLOBAL_ID), { lastRecurringCheck: month }, { merge: true });
  return fresh.length ? { count: fresh.length, total: fresh.reduce((s, p) => s + p.data.amount, 0) } : null;
});

export { isPosted, duePosts, postRecurring };
