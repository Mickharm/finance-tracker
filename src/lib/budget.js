// ─── 2.0 預算三桶 ───────────────────────────────────────────────────────
// 固定：每月自動入帳的固定支出（設定裡的 recurringItems，啟用中的加總；可以設從幾月開始、到幾月為止）
// 彈性：每月一個總額度（不再細分到每個分類），存在 settings/budget_v2_{year}.flexMonthly
// 年度：一年一次或不定期的支出（設定裡的 annualGroups，每項一個年度金額）
// 年度總預算 = 全年固定（12 個月逐月加）+ 彈性 × 12 + 年度
//
// 交易歸桶：type === 'annual' → 年度；備註＋分類對上某個固定支出項目 → 固定；其餘 → 彈性。
import { conceptOf, makeResolver } from './categoryAlias.js';

const FLEX_DEFAULT = 22000; // 沒有設定過、前一年也沒有時的每月額度

const norm = (s) => String(s ?? '').trim();
const amt = (t) => Number(t.amount) || 0;
const pad = (n) => String(n).padStart(2, '0');
const monthsOf = (year) => Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`);

const fixedItems = (settings) => (settings?.recurringItems || []).filter((i) => i.active);

// 固定支出在某個月（YYYY-MM）有沒有效：啟用中，而且在起訖月之內。
// from／until 都是選填，格式也是 YYYY-MM；沒有或空字串＝不限制
const isRecurringOn = (item, ym) => {
  const from = String(item?.from || '').slice(0, 7);
  const until = String(item?.until || '').slice(0, 7);
  return !!item?.active && (!from || from <= ym) && (!until || ym <= until);
};
const fixedOn = (items, ym) => items.filter((i) => isRecurringOn(i, ym)).reduce((s, i) => s + (Number(i.amount) || 0), 0);

// 一份設定的固定支出比對：備註＋分類都相同才算。分類已經不在這份設定裡的紀錄（換過標籤），
// 用新舊對照再比一次；分類還在設定裡的就只認原本的名稱，不會因為對照而多算。
const matcherFor = (settings) => {
  const items = settings?.recurringItems || [];
  const resolve = makeResolver(settings);
  const names = new Set(items.map((i) => `${norm(i.name)}|${norm(i.category)}`));
  const aliases = new Set(items.flatMap((i) => {
    const t = { type: 'monthly', group: i.group, category: i.category, note: i.name };
    return [`${norm(i.name)}|${norm(resolve(t).category)}`, `${norm(i.name)}#${conceptOf(t)}`];
  }));
  return (t) => {
    if (names.has(`${norm(t.note)}|${norm(t.category)}`)) return true;
    if (resolve.has(t)) return false;
    const id = conceptOf(t);
    return aliases.has(`${norm(t.note)}|${norm(resolve(t).category)}`) || (!!id && aliases.has(`${norm(t.note)}#${id}`));
  };
};

// 哪些是固定支出，用「紀錄那一年自己的設定」判斷（settings.byYear，見 yearConfig.js）：
// 今年新增或改名的固定支出，不會回頭改變去年的三桶合計。那一年的設定還沒讀到時才用手上這份。
const makeFixedMatcher = (settings) => {
  const made = new Map();
  return (t) => {
    const cfg = settings?.byYear?.[String(t.date || '').slice(0, 4)] || settings;
    if (!made.has(cfg)) made.set(cfg, matcherFor(cfg));
    return made.get(cfg)(t);
  };
};

const bucketOf = (t, isFixed) => (t.type === 'annual' ? 'annual' : isFixed(t) ? 'fixed' : 'flex');

const annualItems = (settings) => {
  const out = [];
  (settings?.annualGroups || []).forEach((g) => (g.items || []).forEach((i) => out.push({ group: g.name, category: i.name, budget: Number(i.budget) || 0 })));
  return out;
};

// 每月分類的參考金額（monthlyGroups 裡每一項的 budget）是「這個分類一個月的總額，含固定支出」。
// 扣掉這個分類的固定支出，剩下的才是彈性；各分類的彈性加起來＝彈性配置合計。
// 固定支出有起訖月時，看一年裡最多的那個月（年中才開始的也要先留位子；換約時新舊兩筆不會重複扣）
const monthlyAllocation = (settings) => {
  const months = monthsOf(settings?.year || new Date().getFullYear());
  const rows = (settings?.monthlyGroups || []).flatMap((g) => (g.items || []).map((i) => {
    const mine = fixedItems(settings).filter((r) => norm(r.category) === norm(i.name));
    const budget = Number(i.budget) || 0;
    const fixed = Math.max(...months.map((ym) => fixedOn(mine, ym)));
    return { type: 'monthly', group: g.name, category: i.name, budget, fixed, flex: Math.max(0, budget - fixed) };
  }));
  return { rows, flex: rows.reduce((s, r) => s + r.flex, 0) };
};

// 只放固定支出的每月分類（例如房貸）：有啟用中的固定支出，而且參考金額扣掉它之後幾乎沒有剩
// （留一成的空間，月付金額微調時不會跟著變來變去）
const fixedOnlyCategories = (settings) => new Set(monthlyAllocation(settings).rows
  .filter((r) => r.fixed > 0 && r.flex <= r.budget * 0.1).map((r) => norm(r.category)));

// 三桶的預算。fixed 是「檢視的那個月」有效的固定支出合計，fixedByMonth 是 1～12 月各自的，fixedYear 是全年合計。
// year、month（0–11）選填：沒給年份用設定自己的年份；沒給月份時，今年看這個月、過去的年看 12 月、未來的年看 1 月
const budgetPlan = (settings, flexMonthly, { year, month } = {}) => {
  const now = new Date();
  const y = Number(year ?? settings?.year ?? now.getFullYear());
  const m = month ?? (y === now.getFullYear() ? now.getMonth() : y < now.getFullYear() ? 11 : 0);
  const ym = `${y}-${pad(m + 1)}`;
  const items = fixedItems(settings);
  const fixed = fixedOn(items, ym);
  const ranged = items.some((i) => i.from || i.until);
  const fixedByMonth = monthsOf(y).map((k) => fixedOn(items, k));
  const fixedYear = fixedByMonth.reduce((s, n) => s + n, 0);
  const flex = Number(flexMonthly) || FLEX_DEFAULT;
  const annual = annualItems(settings).reduce((s, i) => s + i.budget, 0);
  return { ym, fixed, fixedByMonth, fixedYear, ranged, flex, annual, yearTotal: fixedYear + flex * 12 + annual };
};

const monthKey = (d) => String(d || '').slice(0, 7);

// 某年每個月三桶的花費
const yearByMonth = (transactions, year, isFixed) => {
  const months = Array.from({ length: 12 }, () => ({ fixed: 0, flex: 0, annual: 0 }));
  for (const t of transactions) {
    if (!String(t.date || '').startsWith(`${year}-`)) continue;
    const m = Number(String(t.date).slice(5, 7)) - 1;
    if (m < 0 || m > 11) continue;
    months[m][bucketOf(t, isFixed)] += amt(t);
  }
  return months;
};

const monthBuckets = (transactions, year, monthIdx, isFixed) => {
  const key = `${year}-${pad(monthIdx + 1)}`;
  const out = { fixed: 0, flex: 0, annual: 0 };
  for (const t of transactions) if (monthKey(t.date) === key) out[bucketOf(t, isFixed)] += amt(t);
  return out;
};

// 這一年每個分類用了幾筆、多少錢：key 是「type|分類名稱」（設定裡的名稱；年中換過標籤的舊紀錄算到新名稱）
const categoryUsage = (transactions, settings, year) => {
  const resolve = makeResolver(settings);
  const used = new Map();
  for (const t of transactions) {
    if (!String(t.date || '').startsWith(`${year}-`)) continue;
    const c = resolve(t);
    const k = `${c.type}|${norm(c.category)}`;
    const e = used.get(k) || { n: 0, sum: 0 };
    e.n++; e.sum += amt(t);
    used.set(k, e);
  }
  return used;
};

export { FLEX_DEFAULT, isRecurringOn, makeFixedMatcher, bucketOf, budgetPlan, yearByMonth, monthBuckets, annualItems, monthlyAllocation, fixedOnlyCategories, categoryUsage };
