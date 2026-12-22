// ─── 分類名稱的新舊對照 ─────────────────────────────────────────────────────
// 交易是用「type＋分類名稱」的文字去對設定，分類一改名，舊紀錄就脫鉤。這裡把分類歸到「概念」
// （代號同時是圖示的檔名 cat-<代號>），每個概念列出新舊名稱，兩個方向都對得到：
//   去年的「交通/油資」→ 今年設定裡的「交通費」；今年的「交通費」→ 去年設定裡的「交通/油資」。
// 名稱是候選清單，取「設定裡存在的第一個」：名稱微調時在 now 多加一個候選就好。
// 不方便一個個列的用 PATTERNS（看名稱裡的字）。
// 在 App 裡自己改的名字不用加在這裡，設定的項目會記住舊名（was，見 BudgetView）。
// 歷史紀錄本身不改寫，只在讀的時候對照；對不到的名稱原樣保留，任何名稱都能正常運作。

const normName = (s) => String(s ?? '').replace(/／/g, '/').trim();
const normNote = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');

// type＝新標籤放在每月還是年度；now＝新名稱候選；old＝舊名稱；
// part＝只有「一部分」屬於這個概念的舊分類（要看備註，見 SPLITS），只用在新 → 舊的方向。
// 寫成「annual|名稱」的只認那一種：每月與年度有同名、但意思不同的分類。
const CONCEPTS = {
  meal: { type: 'monthly', now: ['日常飲食'] },
  grocery: { type: 'monthly', now: ['食材採買', '超市採買'], old: ['糧食補給'] },
  fuel: { type: 'monthly', now: ['交通費', '交通油資'], old: ['交通/油資'] },   // 加油、充電、停車、搭車
  daily: { type: 'monthly', now: ['生活用品'], old: ['房屋雜支', '房子雜支', '生活雜支'] },
  utility: { type: 'monthly', now: ['水電費'], old: ['水/電費', '公共水/電費'] },
  clothes: { type: 'monthly', now: ['服飾美容'], old: ['治裝/美容', '治裝/剪髮'] },
  medical: { type: 'monthly', now: ['醫療保健'], old: ['monthly|醫療相關'] },
  sport: { type: 'monthly', now: ['運動休閒', '運動健身'], old: ['運動/娛樂'] },
  fun: { type: 'monthly', now: ['休閒娛樂'] },
  phone: { type: 'monthly', now: ['手機通訊'], old: ['手機話費'] },
  subscription: { type: 'monthly', now: ['數位訂閱'], old: ['影視相關', '生產力工具', '各類會員'] },
  mortgage: { type: 'monthly', now: ['房貸'] },
  studentloan: { type: 'monthly', now: ['學貸'] },
  carloan: { type: 'monthly', now: ['車貸'] },
  misc: { type: 'monthly', now: ['其他'], old: ['雜支', '各類品項'] },
  incometax: { type: 'annual', now: ['所得稅'], old: ['所得稅務', '所得稅*2'] },
  housetax: { type: 'annual', now: ['房屋稅險'], part: ['所得稅務'] },
  cartax: { type: 'annual', now: ['車輛稅險'], old: ['汽機車稅務', '汽車保險', '汽、機車稅務'] },
  carcare: { type: 'annual', now: ['車輛保養'], old: ['汽車保養', '汽機車維修', '汽車保養*2', '汽、機車維修'] },
  carbuy: { type: 'annual', now: ['購車', '買車'] },
  community: { type: 'annual', now: ['管理費'], old: ['管理/網路費', '網路費'] },
  insurance: { type: 'annual', now: ['個人保險'] },
  redpacket: { type: 'annual', now: ['過年紅包'] },
  gift: { type: 'annual', now: ['送禮孝親'], old: ['生日禮物'] },
  travel: { type: 'annual', now: ['旅遊'], old: ['機票/飯店', '各類票券'] },
  catfood: { type: 'annual', now: ['阿奇吃用'], old: ['食物/貓砂', '玩具/生活用品', 'annual|各類品項'] },
  catcare: { type: 'annual', now: ['阿奇照護'], old: ['洗澡/清潔', 'annual|醫療相關'] },
  study: { type: 'annual', now: ['進修學費'] },
  appliance: { type: 'annual', now: ['家電修繕'], part: ['房屋雜支', '房子雜支'] },
  reserve: { type: 'annual', now: ['預備金'] },
};

// 名稱不在表裡時，看名稱裡的字：什麼學校的學費都是學費；使用者以後自己加的娛樂類分類
const PATTERNS = [[/學費$/, 'study'], [/娛樂|遊戲|電影/, 'fun']];

// 同一個舊分類裡，看備註就知道該搬到別的概念的：{ 原本的概念: [[備註, 新概念], …] }。
// 只放一般性的詞（repo 是公開的，不放人名、公司、學校，也不放只對得到某一筆紀錄的詞）。
const SPLITS = {
  meal: [[/母親節|父親節/, 'gift']],
  fuel: [[/^洗車/, 'carcare']],
  daily: [[/洗冷氣/, 'appliance'], [/安全帽/, 'fuel']],
  sport: [[/手機殼/, 'phone'], [/紅包袋/, 'redpacket']],
  mortgage: [[/火災險/, 'housetax']],
  incometax: [[/房屋稅|地價稅/, 'housetax']],
  travel: [[/電影/, 'sport']],
  catcare: [[/罐頭/, 'catfood']],
};

const parseName = (raw) => { const i = raw.indexOf('|'); return i < 0 ? [null, raw] : [raw.slice(0, i), raw.slice(i + 1)]; };
const TYPED = new Map();   // 「type|名稱」→ 概念
const ANY = new Map();     // 名稱 → 概念
Object.entries(CONCEPTS).forEach(([id, c]) => [...c.now, ...(c.old || [])].forEach((raw) => {
  const [type, name] = parseName(raw);
  if (type) TYPED.set(raw, id); else ANY.set(name, id);
}));

// 對照表裡有寫的名稱；type 沒給時看群組：阿奇的項目都在年度
const listedConcept = ({ type, group, category }) => {
  const name = normName(category);
  const kind = type || (/阿奇/.test(group || '') ? 'annual' : 'monthly');
  return TYPED.get(`${kind}|${name}`) || ANY.get(name) || null;
};
// 分類（不看備註）屬於哪個概念；對不到回傳 null
const baseConcept = (c) => listedConcept(c) || PATTERNS.find(([re]) => re.test(normName(c.category)))?.[1] || null;
const splitConcept = (base, note) => (base && note && (SPLITS[base] || []).find(([re]) => re.test(note))?.[1]) || null;
// 一筆紀錄（含備註）屬於哪個概念
const conceptOf = (t) => { const base = baseConcept(t); return splitConcept(base, normNote(t.note)) || base; };

// 設定中所有有效分類（月度在前，年度在後）
const listCategories = (settings) => {
  const out = [];
  (settings?.monthlyGroups || []).forEach((g) => (g.items || []).forEach((i) => out.push({ type: 'monthly', group: g.name, category: i.name })));
  (settings?.annualGroups || []).forEach((g) => (g.items || []).forEach((i) => out.push({ type: 'annual', group: g.name, category: i.name })));
  return out;
};
const catKey = (c) => `${c.type}|${c.group}|${c.category}`;
// 某一份設定用過的分類名稱（判斷「那一年是不是已經換成新標籤」用）
const labelsOf = (settings) => new Set(listCategories(settings).map((c) => normName(c.category)));

// 把一筆紀錄的分類換成「這份設定裡存在的那一個」。回傳 resolve(t, { past })：
//   1. 設定裡就有這個分類 → 用原本的（群組以設定為準）
//   2. 在 App 裡改過名的（was）→ 新名字
//   3. 對照表；type 可能跟著變（例如 學貸 從年度移到每月）
//   4. 都沒有 → 原樣保留
// past＝這筆紀錄那一年用過的分類名稱（Set）。給了就表示是跨年的舊紀錄：備註明顯屬於別的分類、
// 而且那一年還沒有那個新分類時，先搬過去（例如 日常飲食 裡的母親節大餐 → 送禮孝親）。
// 同一年的紀錄不搬，使用者自己選的分類就是答案。
const makeResolver = (settings) => {
  const cats = [];
  const collect = (groups, type) => (groups || []).forEach((g) => (g.items || []).forEach((i) => {
    const was = (Array.isArray(i.was) ? i.was : []).map(normName).filter(Boolean);
    const c = { type, group: g.name, category: i.name, name: normName(i.name), was };
    // 自己改過名的（was）跟著舊名的概念走
    c.via = listedConcept(c) ? null : was.map((name) => baseConcept({ type, group: g.name, category: name })).find(Boolean) || null;
    c.concept = c.via || baseConcept(c);
    cats.push(c);
  }));
  collect(settings?.monthlyGroups, 'monthly');
  collect(settings?.annualGroups, 'annual');

  const out = (c) => ({ type: c.type, group: c.group, category: c.category });
  const byType = (hits, type, home) => hits.find((c) => c.type === type) || hits.find((c) => c.type === home) || hits[0] || null;
  // 依候選順序找設定裡存在的第一個
  const pick = (names, type, home) => {
    for (const raw of names || []) {
      const [only, name] = parseName(raw);
      const hit = byType(cats.filter((c) => c.name === name && (!only || c.type === only)), type, home);
      if (hit) return hit;
    }
    return null;
  };
  // 概念 → 設定裡的分類：先找在 App 裡改過名的（was），再照候選清單，最後才是看字認出來的
  const findConcept = (id, type) => {
    const c = CONCEPTS[id];
    if (!c) return null;
    return byType(cats.filter((x) => x.via === id), type, c.type)
      || pick([...c.now, ...(c.old || []), ...(c.part || [])], type, c.type)
      || byType(cats.filter((x) => x.concept === id), type, c.type);
  };

  const resolve = (t, { past = null } = {}) => {
    const name = normName(t.category);
    const base = baseConcept(t);
    const split = splitConcept(base, normNote(t.note));
    if (past && split && !CONCEPTS[split].now.some((n) => past.has(n))) {
      const hit = pick(CONCEPTS[split].now, null, CONCEPTS[split].type);
      if (hit) return out(hit);
    }
    const same = cats.filter((c) => c.type === t.type && c.name === name);
    if (same.length) return out(same.find((c) => c.group === t.group) || same[0]);
    const renamed = byType(cats.filter((c) => c.was.includes(name) && (c.type === t.type || !base)), t.type);
    if (renamed) return out(renamed);
    const hit = (split && findConcept(split, t.type)) || (base && findConcept(base, t.type));
    if (hit) return out(hit);
    // 自己取的名字從每月搬到年度（或反過來）；有概念的不這樣找，免得每月的醫療對到阿奇的醫療
    const moved = base ? null : cats.find((c) => c.name === name);
    return moved ? out(moved) : { type: t.type, group: t.group, category: t.category };
  };
  resolve.has = (t) => cats.some((c) => c.type === t.type && c.name === normName(t.category));
  // 關鍵字猜分類用：依序給候選（概念代號，或直接寫分類名稱），回傳設定裡找得到的第一個
  resolve.find = (...wants) => {
    for (const w of wants) { const hit = CONCEPTS[w] ? findConcept(w, null) : pick([w]); if (hit) return out(hit); }
    return null;
  };
  resolve.conceptByName = (type, category) => cats.find((c) => c.type === type && c.name === normName(category))?.concept || null;
  return resolve;
};

export { CONCEPTS, normName, normNote, baseConcept, conceptOf, listCategories, catKey, labelsOf, makeResolver };
