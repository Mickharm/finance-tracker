import {
  Utensils, Fuel, Dumbbell, Shirt, Smartphone, Stethoscope, House, Zap, Wrench, ShoppingBasket,
  Laptop, Tv, Package, ReceiptText, Receipt, ShieldCheck, Shield, GraduationCap, Car, Gift, Plane,
  Ticket, Bath, ToyBrick, Cat, Building2, Wallet, Globe, Star, HandCoins, CircleDashed,
  SprayCan, Clapperboard, LifeBuoy, HeartHandshake,
} from 'lucide-react';
import { CONCEPTS, baseConcept, conceptOf, listCategories, makeResolver, normName } from './categoryAlias.js';
import { fixedOnlyCategories } from './budget.js';

// ─── 分類圖示 ───────────────────────────────────────────────────────────────
// 圖示跟著「概念」走，不綁分類名稱（改名不用重畫）：getCategoryIconId 把新舊名稱對到概念代號，
// 畫好的圖是 cat-<代號>.png；還沒有圖時用 getCategoryIcon 的 Lucide 線條圖示。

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

// 分類 → Lucide 圖示。先比對分類名稱，再看概念，找不到再用群組名稱，最後用預設圖示。
// 分類名稱的「/」與「／」都接受（資料裡兩種寫法都有）。
const CATEGORY_ICONS = {
  '日常飲食': Utensils,
  '交通/油資': Fuel,
  '運動/娛樂': Dumbbell,
  '治裝/美容': Shirt,
  '手機話費': Smartphone,
  '醫療相關': Stethoscope,
  '房貸': House,
  '水/電費': Zap,
  '房屋雜支': Wrench,
  '糧食補給': ShoppingBasket,
  '生產力工具': Laptop,
  '影視相關': Tv,
  '雜支': Package,
  '所得稅務': ReceiptText,
  '汽機車稅務': Receipt,
  '汽車保險': ShieldCheck,
  '個人保險': Shield,
  '學貸': GraduationCap,
  '汽車保養': Car,
  '汽機車維修': Wrench,
  '生日禮物': Gift,
  '過年紅包': HandCoins,
  '機票/飯店': Plane,
  '各類票券': Ticket,
  '洗澡/清潔': Bath,
  '玩具/生活用品': ToyBrick,
  '食物/貓砂': Cat,
  '管理/網路費': Building2,
};

const CONCEPT_ICONS = {
  meal: Utensils, grocery: ShoppingBasket, fuel: Fuel, daily: SprayCan, utility: Zap, clothes: Shirt,
  medical: Stethoscope, sport: Dumbbell, fun: Clapperboard, phone: Smartphone, subscription: Tv,
  mortgage: House, studentloan: GraduationCap, misc: Package, incometax: ReceiptText, housetax: Receipt,
  cartax: ShieldCheck, carcare: Car, community: Building2, insurance: Shield, redpacket: HandCoins,
  gift: Gift, travel: Plane, catfood: Cat, catcare: Bath, study: GraduationCap, appliance: Wrench,
  reserve: LifeBuoy,
};

const GROUP_ICONS = {
  '生活固定支出': Wallet,
  '房子固定支出': House,
  '網路會員': Globe,
  '保險/稅務': Shield,
  '節慶固定支出': Gift,
  '國內、外旅遊': Plane,
  '阿奇的支出': Cat,
  '社區費用': Building2,
  '特殊支出': Star,
  '吃喝': Utensils,
  '交通': Car,
  '住家': House,
  '阿奇': Cat,
  '人情': HeartHandshake,
  '旅遊': Plane,
  '學習': GraduationCap,
};

// 舊設定裡「固定」性質的每月群組。新設定的群組不分固定、彈性，改看這個分類是不是只放固定支出
const OLD_FIXED_GROUPS = new Set(['房子固定支出', '網路會員']);

const getCategoryIcon = (category, group, type, note) => {
  const c = normName(category);
  const g = normName(group);
  // 阿奇的醫療仍用聽診器，其餘阿奇支出統一用貓
  if (g === '阿奇的支出' && c !== '醫療相關') return Cat;
  return CATEGORY_ICONS[c] || CONCEPT_ICONS[getCategoryIconId(category, group, type, note)] || GROUP_ICONS[g] || CircleDashed;
};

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

export { registerCategories, getCategoryIconId, getCategoryIcon, getBucketTone, BUCKET_TONE_CLASSES };
