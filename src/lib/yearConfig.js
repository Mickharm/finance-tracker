// ─── 年度設定的銜接 ─────────────────────────────────────────────────────────
// 分類、年度預算、固定支出每年各存一份 settings/config_{年}，彈性額度在 settings/budget_v2_{年}。
// 新的一年第一次打開時那一份通常還沒有（或只有舊版寫進去的半份），直接拿來用會沒有分類可選、
// 不能記帳、固定支出不入帳。所以：
//   ・不完整或不存在 → 往前最多找 3 年，用最近一份完整的；都沒有才用 config_v2，再不行才是空的
//   ・今年的會把帶過來的結果寫回資料庫（交易內重讀，別台裝置已經寫好就不動）
//   ・其他年份只放在記憶體裡顯示，使用者在那一年按了儲存才寫，而且寫完整的一份
import { makeResolver } from './categoryAlias.js';
import { FLEX_DEFAULT } from './budget.js';
import { DEFAULT_SETTINGS } from './constants.js';

const LOOK_BACK = 3;
const GLOBAL_ID = 'config_v2';

const configId = (year) => `config_${year}`;
const flexId = (year) => `budget_v2_${year}`;

const countItems = (groups) => (groups || []).reduce((n, g) => n + (g?.items || []).length, 0);
// 完整＝每月、年度兩組分類都在，而且不是都空的
const isComplete = (cfg) => Array.isArray(cfg?.monthlyGroups) && Array.isArray(cfg?.annualGroups)
  && countItems(cfg.monthlyGroups) + countItems(cfg.annualGroups) > 0;

// 不完整的那份裡，使用者已經自己加的分類要留著：來源沒有的就補在同名的群組後面
const mergeGroups = (base, extra) => {
  const next = (base || []).map((g) => ({ ...g, items: [...(g.items || [])] }));
  const names = new Set(next.flatMap((g) => g.items.map((i) => i.name)));
  (extra || []).forEach((g) => (g.items || []).forEach((i) => {
    if (names.has(i.name)) return;
    names.add(i.name);
    const home = next.find((x) => x.name === g.name);
    if (home) home.items.push(i); else next.push({ ...g, items: [i] });
  }));
  return next;
};

// 固定支出帶進新的一年：去年就繳完的（until 早於新年度 1 月）不帶；起始月份已經過了的，不用再限制
const carryRecurring = (items, year) => {
  const jan = `${year}-01`;
  return (items || []).filter((i) => !i.until || String(i.until).slice(0, 7) >= jan).map((i) => {
    if (!i.from || String(i.from).slice(0, 7) >= jan) return i;
    const { from: _started, ...rest } = i;
    return rest;
  });
};

// 把 source（前一份完整的設定）帶到 year；raw 是那一年原本不完整的文件（可能是 null）
const carryConfig = (raw, source, year) => ({
  monthlyGroups: mergeGroups(source?.monthlyGroups, raw?.monthlyGroups),
  annualGroups: mergeGroups(source?.annualGroups, raw?.annualGroups),
  recurringItems: carryRecurring(source?.recurringItems, year),
  // 只有屬於這一年的入帳紀錄才保留，不然一月會以為已經入帳過
  lastRecurringCheck: String(raw?.lastRecurringCheck || '').startsWith(`${year}-`) ? raw.lastRecurringCheck : '',
});

// 固定支出的分類已經改名（不在這一年的分類裡）時，換成新名字；入帳、預算配置才對得到
const fitRecurring = (cfg) => {
  const resolve = makeResolver(cfg);
  const fit = (i) => {
    const t = { type: 'monthly', group: i.group, category: i.category, note: i.name };
    const c = resolve(t);
    return c.type === 'monthly' && (c.group !== i.group || c.category !== i.category) ? { ...i, group: c.group, category: c.category } : i;
  };
  return { ...DEFAULT_SETTINGS, ...cfg, recurringItems: (cfg.recurringItems || []).map(fit) };
};

// 從已經讀到的文件算出某一年要用的設定。docs：{ 文件代號: { data（沒有文件是 null）, server（和伺服器核對過） } }，
// 還沒讀到的沒有那個 key；needs 會列出還要去讀哪些。
//   config       可以直接用的設定（三個清單一定都在）
//   complete     這一年自己的文件就是完整的（才可以拿來入帳）
//   carriedFrom  內容是從哪一年帶過來的（還沒寫進資料庫）；自己有完整的就是 null
//   loaded       這一年自己的文件讀到了沒；ready：有東西可以顯示了
const resolveYear = (year, docs) => {
  const own = docs[configId(year)];
  const needs = [configId(year), flexId(year)];
  let config = null; let carriedFrom = null; let ready = false;
  if (isComplete(own?.data)) { config = own.data; ready = true; }
  else {
    let waiting = false;
    for (let y = year - 1; y >= year - LOOK_BACK && !config; y--) {
      if (own) needs.push(configId(y));
      const d = docs[configId(y)];
      if (!d) { waiting = true; break; } // 還沒讀到就先等，不跳過去用更舊的
      if (isComplete(d.data)) { config = carryConfig(own?.data, d.data, year); carriedFrom = y; ready = true; }
    }
    if (!config && !waiting && own) {
      needs.push(GLOBAL_ID);
      const d = docs[GLOBAL_ID];
      config = carryConfig(own.data, d?.data, year);
      ready = !!d;
    }
  }
  // 彈性額度：自己的 → 前一年的 → 預設
  const flexOf = (y) => Number(docs[flexId(y)]?.data?.flexMonthly) || 0;
  const flexLoaded = !!docs[flexId(year)];
  if (flexLoaded && !flexOf(year)) needs.push(flexId(year - 1));
  const flexReady = flexLoaded && (!!flexOf(year) || !!docs[flexId(year - 1)]);
  return {
    year, needs, carriedFrom,
    config: fitRecurring(config || DEFAULT_SETTINGS),
    flex: flexOf(year) || flexOf(year - 1) || FLEX_DEFAULT,
    flexCarried: flexLoaded && !flexOf(year) && !!flexOf(year - 1),
    complete: isComplete(own?.data),
    fromServer: !!own?.server,
    loaded: !!own,
    ready: ready && flexReady,
  };
};

// 寫入：把這一年的設定補成完整的一份，順便寫進這次的修改。交易內重讀每一份，所以：
//   ・別台裝置已經寫好完整的 → 沒有 patch 就什麼都不寫；有 patch 就丟錯（code 是 STALE_YEAR）：
//     那是照帶過來的舊清單改的，整組寫下去會蓋掉新的，要請使用者看到新的之後再改一次
//   ・patch、flex 都沒給、也找不到前一份完整的 → 不寫（不可以把空的設定寫進去）
// store 由外面給（測試用假的）：{ transact(fn), ref(文件代號), stamp() }。離線時 transact 會失敗，由呼叫的人處理。
const STALE_YEAR = 'stale-year';
const writeYearConfig = ({ transact, ref, stamp }, year, { patch = null, flex = null } = {}) => transact(async (tx) => {
  const read = async (id) => { const s = await tx.get(ref(id)); return s.exists() ? s.data() : null; };
  const own = await read(configId(year));
  if (patch && isComplete(own)) throw Object.assign(new Error('這一年的設定剛剛更新過'), { code: STALE_YEAR });
  let next = null;
  if (!isComplete(own)) {
    let source = null;
    for (let y = year - 1; y >= year - LOOK_BACK && !source; y--) { const d = await read(configId(y)); if (isComplete(d)) source = d; }
    if (!source && patch) source = await read(GLOBAL_ID);
    next = source || patch ? { ...carryConfig(own, source, year), ...patch } : null;
  }
  let nextFlex = flex;
  if (nextFlex === null && !Number((await read(flexId(year)))?.flexMonthly)) nextFlex = Number((await read(flexId(year - 1)))?.flexMonthly) || null;
  if (next) tx.set(ref(configId(year)), next, { merge: true });
  if (nextFlex) tx.set(ref(flexId(year)), { flexMonthly: nextFlex, updatedAt: stamp() }, { merge: true });
  return !!(next || nextFlex);
});

export { GLOBAL_ID, STALE_YEAR, configId, flexId, isComplete, carryRecurring, carryConfig, fitRecurring, resolveYear, writeYearConfig };
