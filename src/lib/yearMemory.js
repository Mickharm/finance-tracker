// ─── 去年的記憶 ─────────────────────────────────────────────────────────────
// App 只訂閱「正在看的那一年＋今年」的支出，所以一月時自動分類和常用建議幾乎是空的，也沒有去年可以比。
// 每年把前一年濃縮成一份文件 settings/year_memory_{年}（約 50 KB，讀一次算 1 次讀取）：
//   buckets  固定／彈性／年度的合計（用那一年自己的設定分）；months＝有紀錄的月份數，算每月平均用；
//            mixed＝那一年有固定支出，卻沒有一筆對得上（例如只記了每月總數），固定和彈性分不開
//   cats     { 'type|分類': { n 筆數, s 合計 } }，保留當時的分類名稱，讀的時候才套新舊對照（見 memoryTotals）
//   notes    每個人的每則備註一列：t 備註、w 誰（m／p）、c 各分類的 [筆數, 合計]、l 最後日期（MM-DD）、
//            r 年底前 90 天的次數、a 常見金額、u 午餐次數、d 晚餐次數（0 或沒有的不寫）
// 歷史紀錄本身不改寫。
import { makeResolver, normNote } from './categoryAlias.js';
import { bucketOf, makeFixedMatcher } from './budget.js';

const MEMORY_VERSION = 1;
const memoryId = (year) => `year_memory_${year}`;
const MAX_BYTES = 70000; // 文件上限訂 80 KB，留一點給 Firestore 自己的欄位
const RECENT_FROM = '10-02'; // 年底前 90 天
const LATE_DAY = '01-15'; // 一月頭幾天還會補記去年的，這天之後再重建一次就不再動

const amt = (t) => Number(t.amount) || 0;
const bytes = (v) => new TextEncoder().encode(JSON.stringify(v)).length;

// 這則備註的金額幾乎固定（≥3 次、占 60% 以上）才算「常見金額」。$0 也算進去：平常不花錢的
// 備註，常見金額就是 0，不會被偶爾有花錢的那幾次帶偏
const steadyAmount = (amounts) => {
  let top = 0; let topN = 0; let total = 0;
  amounts.forEach((n, a) => { total += n; if (n > topN) { topN = n; top = a; } });
  return topN >= 3 && topN / total >= 0.6 ? top : null;
};

// 太大時才刪備註：先刪每月分類裡只出現一次、日期最早的，再刪次數少、很久沒出現的。
// 年度支出一年本來就只有一次（牌照稅、保險），明年還要靠它認分類，最後才輪到
const trimNotes = (notes, room) => {
  let size = bytes(notes);
  if (size <= room) return notes;
  const isAnnual = (e) => Object.keys(e.c).some((k) => k.startsWith('annual|'));
  const times = (e) => Object.values(e.c).reduce((n, [x]) => n + x, 0);
  const order = notes.map((e) => ({ e, a: isAnnual(e) ? 1 : 0, n: times(e) }))
    .sort((x, y) => x.a - y.a || x.n - y.n || (x.e.l < y.e.l ? -1 : 1));
  const drop = new Set();
  for (const { e } of order) { if (size <= room) break; drop.add(e); size -= bytes(e) + 1; }
  return notes.filter((e) => !drop.has(e));
};

// 把一年的紀錄濃縮成一份。settings 是那一年自己的設定；today（YYYY-MM-DD）記下建立日期
const buildMemory = (rows, settings, year, today = '') => {
  const isFixed = makeFixedMatcher(settings);
  const buckets = { fixed: 0, flex: 0, annual: 0 };
  const cats = {}; const notes = new Map(); const months = new Set();
  let n = 0;
  for (const t of rows) {
    const date = String(t.date || '');
    if (!date.startsWith(`${year}-`)) continue;
    n++; months.add(date.slice(0, 7));
    buckets[bucketOf(t, isFixed)] += amt(t);
    const k = `${t.type}|${t.category}`;
    const c = (cats[k] ||= { n: 0, s: 0 });
    c.n++; c.s += amt(t);
    const note = normNote(t.note);
    if (!note) continue;
    const w = t.payer === 'partner' ? 'p' : 'm';
    const id = `${w}|${note}`;
    if (!notes.has(id)) notes.set(id, { t: note, w, c: {}, l: '', r: 0, u: 0, d: 0, amounts: new Map() });
    const e = notes.get(id);
    const at = (e.c[k] ||= [0, 0]);
    at[0]++; at[1] += amt(t);
    const day = date.slice(5);
    if (day > e.l) e.l = day;
    if (day >= RECENT_FROM) e.r++;
    if (t.meal === 'lunch') e.u++;
    if (t.meal === 'dinner') e.d++;
    if (amt(t) >= 0) e.amounts.set(amt(t), (e.amounts.get(amt(t)) || 0) + 1);
  }
  const list = [...notes.values()].map(({ t, w, c, l, r, u, d, amounts }) => {
    const a = steadyAmount(amounts);
    return { t, w, c, l, ...(r ? { r } : {}), ...(a !== null ? { a } : {}), ...(u ? { u } : {}), ...(d ? { d } : {}) };
  });
  const mixed = n > 0 && !buckets.fixed && (settings?.recurringItems || []).some((i) => i.active);
  const head = { v: MEMORY_VERSION, year, n, months: months.size, builtOn: today, buckets, ...(mixed ? { mixed } : {}), cats };
  return { ...head, notes: trimNotes(list, MAX_BYTES - bytes(head)) };
};

const catOf = (key) => { const i = key.indexOf('|'); return { type: key.slice(0, i), category: key.slice(i + 1) }; };
// 那一年用過的分類名稱（新舊對照要知道那一年換過標籤了沒，見 makeResolver 的 past）
const memoryLabels = (memory) => new Set(Object.keys(memory?.cats || {}).map((k) => catOf(k).category));

// 換成「這份設定」的分類：Map('type|分類' → { n, sum })。看備註才能拆的（例如所得稅務裡的房屋稅），
// 先把那則備註的部分搬到新分類，剩下的整個分類一起換
const memoryTotals = (memory, settings) => {
  const out = new Map();
  if (!memory) return out;
  const past = memoryLabels(memory);
  const resolve = makeResolver(settings);
  const keyOf = (c) => `${c.type}|${c.category}`;
  const add = (k, n, sum) => { const e = out.get(k) || { n: 0, sum: 0 }; e.n += n; e.sum += sum; out.set(k, e); };
  const left = new Map(Object.entries(memory.cats || {}).map(([k, c]) => [k, { n: c.n, s: c.s }]));
  const home = new Map([...left.keys()].map((k) => [k, keyOf(resolve(catOf(k), { past }))]));
  (memory.notes || []).forEach((e) => Object.entries(e.c || {}).forEach(([k, [n, s]]) => {
    const to = keyOf(resolve({ ...catOf(k), note: e.t }, { past }));
    if (!left.has(k) || to === home.get(k)) return;
    add(to, n, s);
    left.get(k).n -= n; left.get(k).s -= s;
  }));
  left.forEach((c, k) => { if (c.n || c.s) add(home.get(k), c.n, c.s); });
  return out;
};

// 那一年平均每月花多少彈性；沒有紀錄、或固定和彈性分不開時是 null
const flexAverage = (memory) => (memory?.months && !memory.mixed ? memory.buckets.flex / memory.months : null);

// 這份記憶還能用嗎：格式換版了，或是在補記去年的那幾天建的、現在已經過了
const isStale = (memory, today) => {
  const late = `${memory.year + 1}-${LATE_DAY}`;
  return memory.v !== MEMORY_VERSION || (String(memory.builtOn || '') < late && today >= late);
};

// 建立去年的記憶。讀取次數是硬限制（免費額度每天 5 萬次，整年約 1,400 筆）：先用手機裡的快取，
// 再問伺服器「去年有幾筆」（約 2 次讀取），筆數一樣就用快取；不一樣才整年讀一次。
// tools（測試用假的）：cached()、count()、server() 讀紀錄；mayRead() 今天還能不能整年讀；save(memory) 寫入。
// 還沒核對就先用 onDraft 交出快取算的那一份，離線時也能自動分類。
const buildYearMemory = async ({ cached, count, server, mayRead, save, onDraft }, year, settings, today) => {
  let rows = await cached();
  if (rows.length) onDraft?.(buildMemory(rows, settings, year, today));
  if ((await count()) !== rows.length) {
    if (!mayRead()) return null;
    rows = await server();
  }
  const memory = buildMemory(rows, settings, year, today);
  await save(memory);
  return memory;
};

export { MEMORY_VERSION, memoryId, steadyAmount, buildMemory, memoryLabels, memoryTotals, flexAverage, isStale, buildYearMemory };
