import { CONCEPTS, baseConcept, conceptOf, listCategories, makeResolver, normName } from './categoryAlias.js';
import { fixedOnlyCategories } from './budget.js';

// ─── 分類圖示 ───────────────────────────────────────────────────────────────
// 圖示跟著「概念」走，不綁分類名稱（改名不用重畫）：getCategoryIconId 把新舊名稱對到概念代號，
// 圖是 assets/art/icons/cat-<代號>.png，對不到的用 cat-unknown（吊牌）。

// 今年設定裡的分類（讀到設定時登記）：在 App 裡改過名的、只放固定支出的，要看設定才知道
let known = { concepts: new Map(), fixedOnly: new Set() };
const registerCategories = (settings) => {
  const resolve = makeResolver(settings);
  known = {
    concepts: new Map(listCategories(settings).map((c) => [`${c.type}|${normName(c.category)}`, resolve.conceptByName(c.type, c.category)])),
    fixedOnly: new Set([...fixedOnlyCategories(settings)].map(normName)),
  };
};

// 吃的再看備註分細一點（每一筆前面的小圖用）。小吃沒有自己的圖，和便當共用
const MEAL_ICONS = [
  [/早餐|早點|早午餐|豆漿|蛋餅/, 'breakfast'],
  [/便當|餐盒|自助餐|小吃|夜市|滷味|雞排|鹹酥雞/, 'bento'],
  [/飲料|咖啡|拿鐵|奶茶|紅茶|綠茶|青茶|果汁|手搖/, 'drink'],
];

// 分類 → 概念代號；對不到是 'unknown'。同名但每月／年度意思不同的（醫療相關）要給 type 才分得開。
// note 選填：吃的會分成便當、飲料、早餐；舊標籤裡要看備註才知道是什麼的也會分開
// （所得稅務的房屋稅、房貸的火災險、房屋雜支的洗冷氣）。
// 其他新標籤不看備註，圖示和名稱才會一致；房貸新舊同名，所以另外列出來
const getCategoryIconId = (category, group, type, note = '') => {
  const cat = /阿奇/.test(group || ''); // 沒給 type 時：阿奇的項目都在年度
  const c = { type: type || (cat ? 'annual' : 'monthly'), group, category };
  const name = normName(category);
  const id = known.concepts.get(`${c.type}|${name}`) || baseConcept(c);
  if (!id) return cat ? 'catfood' : 'unknown';
  if (id === 'meal') return MEAL_ICONS.find(([re]) => re.test(note || ''))?.[1] || id;
  const splitsByNote = id === 'mortgage' || !CONCEPTS[id].now.includes(name);
  return (note && splitsByNote && id === baseConcept(c) && conceptOf({ ...c, note })) || id;
};

// 舊設定裡「固定」性質的每月群組。新設定的群組不分固定、彈性，改看這個分類是不是只放固定支出
const OLD_FIXED_GROUPS = new Set(['房子固定支出', '網路會員']);

// 三桶色調：年度＝琥珀（amber）、固定＝靛紫（indigo）、彈性＝薄荷綠（emerald）
const getBucketTone = (type, group, category) => {
  if (type === 'annual') return 'annual';
  if (OLD_FIXED_GROUPS.has(normName(group)) || known.fixedOnly.has(normName(category))) return 'fixed';
  return 'flex';
};

// 圖示球的樣式（index.css 的 .orb-*）
const BUCKET_TONE_CLASSES = {
  flex: 'orb-emerald',
  fixed: 'orb-indigo',
  annual: 'orb-amber',
};

export { registerCategories, getCategoryIconId, getBucketTone, BUCKET_TONE_CLASSES };
