// ─── 快速記帳：自動分類（第 1、2 層）＋依人分開的常用建議 ─────────────────
// 第 1 層「規則」：同一則備註過去被歸到哪個分類（先看今年自己的、今年兩人的，再看去年的）。
//   兩人過去的紀錄中，同備註→同分類的一致率約 99.5%，所以完全相同的備註直接採用。
// 第 2 層「關鍵字」：備註包含已知備註，或命中關鍵字表 → 只當「猜測」，畫面上標「？」。
// 都對不上 → 不猜，請使用者自己選（不會默默歸錯）。
// 第 3 層（Gemini）在 lib/gemini.js：前兩層都對不上時才問，只當建議。
// 分類換過標籤的舊紀錄，一律先換成現在的名稱再算（見 categoryAlias.js）。
import { catKey, listCategories, makeResolver, normNote } from './categoryAlias.js';
import { buildMemory, memoryLabels, steadyAmount } from './yearMemory.js';

// 「沒花錢」的 $0 紀錄：不算常用建議
const ZERO_NOTES = new Set(['請客/自煮', '減肥/斷食', '減肥/沒吃', '請客', '自煮', '沒吃']);
const NO_SPEND_OPTIONS = ['請客', '自煮', '沒吃'];

const FOOD_CATEGORY = '日常飲食';

const parseKey = (k) => {
  const [type, group, category] = k.split('|');
  return { type, group, category };
};

const daysAgoStr = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// 去年的常用建議隨時間淡出：元旦幾乎照舊，90 天後完全看今年的紀錄（和「近 90 天」的算法接得起來）
const FADE_DAYS = 90;
const fadeOf = (memory) => {
  if (!memory) return 0;
  const days = (Date.parse(daysAgoStr(0)) - Date.parse(`${memory.year}-12-31`)) / 86400000;
  return Math.min(1, Math.max(0, 1 - days / FADE_DAYS));
};

// 建立備註索引：每個人各一份，再加一份兩人合併。每則備註分成今年（now）和去年（old）兩半：
// 今年的從紀錄算，去年的來自 settings.memory（見 yearMemory.js；還沒建好時，用手上有的去年紀錄湊）。
// cats、count 是兩半加起來的，給「包含已知備註」的比對和 Gemini 的範例用
const buildNoteIndex = (transactions, settings) => {
  const resolve = makeResolver(settings);
  const valid = new Set(listCategories(settings).map(catKey));
  const recentCut = daysAgoStr(90);
  const index = { all: new Map(), myself: new Map(), partner: new Map(), valid, resolve, fade: 0 };
  const entryOf = (map, note) => {
    let e = map.get(note);
    if (!e) {
      e = {
        note, count: 0, cats: new Map(),
        now: { n: 0, recent: 0, cats: new Map(), amounts: new Map(), meals: { lunch: 0, dinner: 0 } },
        old: { n: 0, recent: 0, cats: new Map(), amount: null, meals: { lunch: 0, dinner: 0 } },
      };
      map.set(note, e);
    }
    return e;
  };
  const count = (e, half, k, n) => {
    e.count += n; half.n += n;
    if (!valid.has(k)) return;
    e.cats.set(k, (e.cats.get(k) || 0) + n);
    half.cats.set(k, (half.cats.get(k) || 0) + n);
  };

  const year = Number(settings?.year) || 0;
  const yearOf = (t) => Number(String(t.date || '').slice(0, 4));
  const before = [];
  for (const t of transactions || []) {
    const note = normNote(t.note);
    if (!note) continue;
    if (year && yearOf(t) < year) { before.push(t); continue; }
    const k = catKey(resolve(t));
    const amt = Number(t.amount) || 0;
    for (const map of [index.all, index[t.payer === 'partner' ? 'partner' : 'myself']]) {
      const e = entryOf(map, note);
      count(e, e.now, k, 1);
      if (t.date >= recentCut) e.now.recent++;
      if (amt >= 0) e.now.amounts.set(amt, (e.now.amounts.get(amt) || 0) + 1);
      if (t.meal === 'lunch' || t.meal === 'dinner') e.now.meals[t.meal]++;
    }
  }

  const memory = settings?.memory || (before.length ? buildMemory(before, settings?.byYear?.[year - 1] || settings, year - 1) : null);
  const past = memoryLabels(memory);
  index.fade = fadeOf(memory);
  (memory?.notes || []).forEach((m) => {
    for (const map of [index.all, index[m.w === 'p' ? 'partner' : 'myself']]) {
      const e = entryOf(map, m.t);
      Object.entries(m.c).forEach(([key, [n]]) => {
        const [type, category] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)];
        count(e, e.old, catKey(resolve({ type, category, note: m.t }, { past })), n);
      });
      e.old.recent += m.r || 0;
      e.old.meals.lunch += m.u || 0;
      e.old.meals.dinner += m.d || 0;
      e.old.amount = m.a ?? null;
    }
  });
  return index;
};

const bestCat = (cats) => {
  let best = null, n = 0, total = 0;
  cats.forEach((c, k) => { total += c; if (c > n) { n = c; best = k; } });
  return best ? { ...parseKey(best), share: n / total, n } : null;
};

// 關鍵字表（只用來猜，標「？」）：[關鍵字, 候選…]。候選是概念代號（新舊名稱都認得，見 categoryAlias.js）
// 或分類名稱，用設定裡找得到的第一個；都沒有就往下一列找。
const KEYWORDS = [
  [/充電樁|充電座|隔熱紙|領牌|行車紀錄器/, 'carbuy'],
  [/加油|油錢|充電(?!線|器|頭|寶|盒|樁|座)|超充|停車|高鐵|台鐵|捷運|計程車|uber|etag|悠遊卡|公車/i, 'fuel'],
  [/全聯|家樂福|好市多|costco|大潤發|美聯社|超市|買菜|水果/i, 'grocery'],
  [/電費|水費|瓦斯/, 'utility'],
  [/剪頭髮|理髮|衣服|褲|鞋|美容|保養品|化妝/, 'clothes'],
  [/診所|醫院|藥|看醫生|牙醫|掛號/, 'medical'],
  [/話費|電信|中華電信|台哥大|遠傳/, 'phone'],
  [/健身/, 'sport'],
  [/電影|ktv|遊戲|steam|switch/i, 'fun', 'sport'],
  [/貓砂|飼料|罐罐|貓糧/, 'catfood'],
  [/youtube|netflix|disney|spotify|kkbox/i, 'subscription'],
  [/gemini|chatgpt|claude|notion|icloud|google one/i, '生產力工具', 'subscription'],
  [/紅包/, 'redpacket'],
  [/禮物/, 'gift'],
  [/機票|飯店|住宿|訂房/, 'travel'],
  [/門票|車票|票券/, '各類票券', 'travel'],
  [/便當|餐|飯|麵|飲料|咖啡|早餐|午餐|晚餐|夜市|超商|7-11|全家|麥當勞|肯德基|火鍋|壽司|水餃|小吃|雞排|甜點|可麗露/i, 'meal'],
];

const NEVER_USED = new Set();

// 回傳 { kind: 'rule' | 'kw', type, group, category } 或 null
// exclude（回測用）：把某一筆自己的紀錄從統計中扣掉，模擬「還沒記這筆時」會怎麼分
const classifyNote = (rawNote, payer, index, settings, exclude = null) => {
  const note = normNote(rawNote);
  if (!note || !index) return null;
  const who = payer === 'partner' ? 'partner' : 'myself';
  const exKey = exclude ? catKey(index.resolve(exclude)) : null;
  const without = (cats) => {
    if (!exKey || !cats.has(exKey)) return cats;
    const next = new Map(cats);
    const n = next.get(exKey) - 1;
    if (n > 0) next.set(exKey, n); else next.delete(exKey);
    return next;
  };

  // 第 1 層：完全相同的備註（自己的紀錄優先）；今年沒記過的才看去年
  const same = [index[who].get(note), index.all.get(note)].filter(Boolean);
  for (const cats of [...same.map((e) => without(e.now.cats)), ...same.map((e) => e.old.cats)]) {
    const b = bestCat(cats);
    if (b && b.share >= 0.6) return { kind: 'rule', type: b.type, group: b.group, category: b.category };
  }

  // 猜的分類再看一次備註：新標籤裡有更適合的就換過去（例如 餐費裡的母親節 → 送禮孝親）
  const guess = (c) => ({ kind: 'kw', ...index.resolve({ type: c.type, group: c.group, category: c.category, note }, { past: NEVER_USED }) });

  // 第 2 層 a：輸入包含某個已知備註（取最長的那個），例如「便當 加蛋」⊃「便當」
  if (note.length >= 2) {
    let hit = null;
    index.all.forEach((e) => {
      if (e.note.length < 2 || e.count < 2 || e.note === note) return;
      if (note.includes(e.note) && (!hit || e.note.length > hit.note.length)) hit = e;
    });
    if (hit) {
      const b = bestCat(hit.cats);
      if (b && b.share >= 0.8) return guess(b);
    }
  }

  // 第 2 層 b：關鍵字表
  for (const [re, ...wants] of KEYWORDS) {
    if (!re.test(note)) continue;
    const c = index.resolve.find(...wants);
    if (c) return guess(c);
  }
  return null;
};

// 回測：拿過去每一筆有備註的紀錄，假裝還沒記過它，看自動分類會給什麼，和實際分類比對
const backtestClassifier = (transactions, settings, since = '') => {
  const index = buildNoteIndex(transactions, settings);
  const r = { total: 0, rule: 0, ruleOk: 0, kw: 0, kwOk: 0, none: 0, misses: new Map() };
  for (const t of transactions) {
    const note = normNote(t.note);
    if (!note || (since && String(t.date) < since)) continue;
    const want = index.resolve(t);
    if (!index.valid.has(catKey(want))) continue; // 分類已不在設定中的舊紀錄不計
    r.total++;
    const c = classifyNote(note, t.payer, index, settings, t);
    if (!c) { r.none++; continue; }
    r[c.kind]++;
    if (catKey(c) === catKey(want)) r[c.kind + 'Ok']++;
    else {
      const k = `${note} → ${c.category}（實際 ${t.category}）`;
      r.misses.set(k, (r.misses.get(k) || 0) + 1);
    }
  }
  return { ...r, misses: [...r.misses.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8) };
};

// 某則備註的金額幾乎固定時帶出金額，一鍵填好。今年的紀錄還不夠判斷時沿用去年的，
// 除非今年已經比較常是別的金額（例如漲價了），免得一直帶出舊價
const usualAmount = (e, fade) => {
  const now = steadyAmount(e.now.amounts);
  if (now !== null || !fade || e.old.amount === null) return now;
  const same = e.now.amounts.get(e.old.amount) || 0;
  return e.now.n - same <= same ? e.old.amount : null;
};

// 常用建議：只看「這個人」自己的紀錄。近 90 天的次數為主、全部次數為輔；
// 選了午餐／晚餐時，過去標過同一餐的備註往前排（標記資料會隨使用越來越準）。
// 去年的次數照 fade 打折，一月初的建議才會和去年年底差不多。
const getSuggestions = (index, payer, meal, limit = 10) => {
  if (!index) return [];
  const who = payer === 'partner' ? 'partner' : 'myself';
  const { fade } = index;
  const list = [];
  index[who].forEach((e) => {
    if (ZERO_NOTES.has(e.note)) return;
    const recent = e.now.recent + e.old.recent * fade;
    const count = e.now.n + e.old.n * fade;
    if (recent === 0 && count < 3) return;
    let score = recent * 1 + count * 0.15;
    if (meal === 'lunch' || meal === 'dinner') score += (e.now.meals[meal] + e.old.meals[meal] * fade) * 4;
    list.push({ note: e.note, amount: usualAmount(e, fade), score });
  });
  return list.sort((a, b) => b.score - a.score).slice(0, limit);
};

// 這支手機預設的記帳人（第一次使用時詢問）
const DEVICE_PAYER_KEY = 'ft-device-payer';
const getDevicePayer = () => {
  try {
    const v = localStorage.getItem(DEVICE_PAYER_KEY);
    return v === 'myself' || v === 'partner' ? v : null;
  } catch { return null; }
};
const setDevicePayer = (v) => { try { localStorage.setItem(DEVICE_PAYER_KEY, v); } catch { /* 無痕模式等情況忽略 */ } };

export {
  normNote, listCategories, buildNoteIndex, classifyNote, getSuggestions, backtestClassifier,
  getDevicePayer, setDevicePayer, NO_SPEND_OPTIONS, FOOD_CATEGORY,
};
