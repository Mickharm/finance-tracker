import { afterEach, test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { backtestClassifier, buildNoteIndex, classifyNote, getSuggestions } from '../src/lib/quickAdd.js';
import { buildMemory } from '../src/lib/yearMemory.js';
import { newSettings, oldSettings, oldYearRows, row, yearly } from './helpers.mjs';

const today = (y, m, d) => mock.timers.enable({ apis: ['Date'], now: new Date(y, m - 1, d, 9).getTime() });
afterEach(() => mock.timers.reset());

const memory = (rows = oldYearRows()) => buildMemory(rows, oldSettings(), 2026, '2027-01-01');
const thisYear = (rows, { cfg = newSettings(), mem = memory() } = {}) => {
  const settings = { ...cfg, year: 2027, memory: mem };
  return { settings, index: buildNoteIndex(rows, settings) };
};
const guess = (note, { index, settings }, payer = 'myself') => { const c = classifyNote(note, payer, index, settings); return c && `${c.kind}:${c.type === 'annual' ? '年' : '月'}:${c.category}`; };

test('元旦：去年用過的備註，直接分到改名後的分類', () => {
  today(2027, 1, 1);
  const a = thisYear([]);
  assert.equal(guess('巷口麵店', a), 'rule:月:日常飲食');
  assert.equal(guess('範例賣場', a), 'rule:月:食材採買');
  assert.equal(guess('範例剪髮', a), 'rule:月:服飾美容');
  assert.equal(guess('範例牌照稅', a), 'rule:年:車輛稅險');
  assert.equal(guess('範例房屋稅', a), 'rule:年:房屋稅險');
  assert.equal(guess('範例學貸', a), 'rule:月:學貸'); // 每月和年度也跟著換
  assert.equal(guess('母親節聚餐', a), 'rule:年:送禮孝親');
  assert.equal(guess('巷口麵店', a, 'partner'), 'rule:月:日常飲食'); // 另一個人記過的也認得
  assert.equal(guess('從來沒記過的', a), null);
});

test('標籤沒改也一樣認得；沒有去年的記憶就和以前一樣要自己選', () => {
  today(2027, 1, 1);
  assert.equal(guess('範例賣場', thisYear([], { cfg: oldSettings() })), 'rule:月:糧食補給');
  assert.equal(guess('範例賣場', thisYear([], { mem: null })), null);
});

test('今年自己選過的，比去年的優先', () => {
  today(2027, 1, 5);
  const a = thisYear([row('2027-01-04', '生活用品', '範例賣場', 200)]);
  assert.equal(guess('範例賣場', a), 'rule:月:生活用品');
  const b = thisYear([row('2027-01-04', '生活用品', '範例賣場', 200, { payer: 'partner' })]);
  assert.equal(guess('範例賣場', b), 'rule:月:生活用品'); // 今年另一個人的，也比去年的準
});

test('去年的記憶還沒建好：用手上有的去年紀錄湊', () => {
  today(2027, 1, 1);
  const settings = { ...newSettings(), year: 2027, byYear: { 2026: oldSettings() } };
  const index = buildNoteIndex(oldYearRows().filter((t) => t.date >= '2026-11-01'), settings);
  assert.equal(guess('範例賣場', { index, settings }), 'rule:月:食材採買');
  assert.ok(getSuggestions(index, 'myself', null).length > 0);
});

test('常用建議：元旦和去年底差不多，之後隨今年的紀錄變多淡出', () => {
  const rows = [
    ...oldYearRows(),
    ...Array.from({ length: 20 }, (_, i) => row(`2026-12-${String(i + 1).padStart(2, '0')}`, '日常飲食', '公園咖啡', 55)),
    ...Array.from({ length: 6 }, (_, i) => row(`2026-12-${String(i + 1).padStart(2, '0')}`, '日常飲食', '晚餐的水餃', 90, { meal: 'dinner' })),
  ];
  const list = (settings, all) => getSuggestions(buildNoteIndex(all, settings), 'myself', null).map((s) => `${s.note} ${s.amount}`);
  today(2026, 12, 31);
  const before = list({ ...oldSettings(), year: 2026 }, rows);
  mock.timers.reset(); today(2027, 1, 1);
  const mem = memory(rows);
  assert.deepEqual(list({ ...newSettings(), year: 2027, memory: mem }, []), before);
  assert.equal(before[0], '公園咖啡 55');

  // 今年改喝別的：去年的越來越後面，三個月後只看今年的
  const now = Array.from({ length: 12 }, (_, i) => row(`2027-02-${String(i + 1).padStart(2, '0')}`, '日常飲食', '新開的茶店', 45));
  mock.timers.reset(); today(2027, 2, 20);
  const feb = list({ ...newSettings(), year: 2027, memory: mem }, now);
  assert.deepEqual([feb[0], feb.includes('公園咖啡 55')], ['新開的茶店 45', true]);
  mock.timers.reset(); today(2027, 4, 2);
  assert.deepEqual(list({ ...newSettings(), year: 2027, memory: mem }, now), ['新開的茶店 45']);
});

test('選了午餐或晚餐：去年標過同一餐的往前排；兩個人各看各的', () => {
  today(2027, 1, 1);
  const rows = [
    ...Array.from({ length: 9 }, (_, i) => row(`2026-12-0${i + 1}`, '日常飲食', '公園咖啡', 55)),
    ...Array.from({ length: 4 }, (_, i) => row(`2026-12-0${i + 1}`, '日常飲食', '晚餐的水餃', 90, { meal: 'dinner' })),
    ...Array.from({ length: 4 }, (_, i) => row(`2026-12-0${i + 1}`, '日常飲食', '她的沙拉', 80, { payer: 'partner' })),
  ];
  const { index } = thisYear([], { mem: memory(rows) });
  assert.equal(getSuggestions(index, 'myself', null)[0].note, '公園咖啡');
  assert.equal(getSuggestions(index, 'myself', 'dinner')[0].note, '晚餐的水餃');
  assert.deepEqual(getSuggestions(index, 'partner', null).map((s) => s.note), ['她的沙拉']);
});

test('常見金額沿用去年的；今年漲價了就不再帶出舊價', () => {
  today(2027, 1, 10);
  const price = (rows) => getSuggestions(thisYear(rows).index, 'myself', null).find((s) => s.note === '巷口麵店').amount;
  assert.equal(price([]), 120);
  assert.equal(price([row('2027-01-03', '日常飲食', '巷口麵店', 120)]), 120);
  assert.equal(price([row('2027-01-03', '日常飲食', '巷口麵店', 130)]), null);
  assert.equal(price(['03', '04', '05'].map((d) => row(`2027-01-${d}`, '日常飲食', '巷口麵店', 130))), 130);
});

test('關鍵字：新舊標籤都找得到設定裡存在的那一個', () => {
  today(2027, 1, 1);
  const a = thisYear([], { mem: null }); const b = thisYear([], { cfg: oldSettings(), mem: null });
  const cases = [
    ['去加油', '月:交通費', '月:交通/油資'], ['超充站充電', '月:交通費', '月:交通/油資'], ['買菜', '月:食材採買', '月:糧食補給'], ['繳電費', '月:水電費', '月:水/電費'], ['看醫生', '月:醫療保健', '月:醫療相關'], ['健身房', '月:運動休閒', '月:運動/娛樂'],
    ['看電影', '月:運動休閒', '月:運動/娛樂'], ['貓砂', '年:阿奇吃用', '年:食物/貓砂'], ['Netflix', '月:數位訂閱', '月:影視相關'], ['ChatGPT', '月:數位訂閱', '月:生產力工具'], ['訂飯店', '年:旅遊', '年:機票/飯店'],
    ['展覽門票', '年:旅遊', '年:各類票券'], ['吃火鍋', '月:日常飲食', '月:日常飲食'], ['母親節火鍋', '年:送禮孝親', '月:日常飲食'], // 舊標籤沒有孝親，照舊算吃飯
  ];
  cases.forEach(([note, next, old]) => {
    assert.equal(guess(note, a), `kw:${next}`, note);
    assert.equal(guess(note, b), `kw:${old}`, note);
  });
});

test('買車的東西：有「購車」標籤才猜；充電線、充電樁不是充電的錢', () => {
  today(2027, 1, 1);
  const cfg = newSettings();
  const without = thisYear([], { mem: null });
  ['車子隔熱紙', '充電樁安裝', '充電線'].forEach((note) => assert.equal(guess(note, without), null, note));
  cfg.annualGroups.find((g) => g.name === '車').items.push({ name: '購車', budget: 1 });
  const withTag = thisYear([], { cfg, mem: null });
  ['車子隔熱紙', '充電樁安裝'].forEach((note) => assert.equal(guess(note, withTag), 'kw:年:購車', note));
  assert.equal(guess('充電線', withTag), null);
});

test('關鍵字對到的分類已經刪掉：不會亂給一個不存在的', () => {
  today(2027, 1, 1);
  const cfg = newSettings();
  cfg.annualGroups = cfg.annualGroups.filter((g) => g.name !== '阿奇');
  assert.equal(guess('貓砂', thisYear([], { cfg, mem: null })), null);
  cfg.monthlyGroups[0].items[0].name = '三餐'; // 對照表沒有的名字
  assert.equal(guess('吃火鍋', thisYear([], { cfg, mem: null })), null);
});

test('回測：年中換過標籤的舊紀錄，用現在的名稱算', () => {
  today(2027, 8, 1);
  const rows = [row('2027-07-01', '食材採買', '範例賣場', 1), row('2027-02-01', '糧食補給', '範例賣場', 1), row('2027-01-01', '日常飲食', '巷口麵店', 1), yearly('2027-03-01', '車輛稅險', '範例牌照稅', 1)];
  const r = backtestClassifier(rows, { ...newSettings(), year: 2027, memory: memory() }, '2027-01-01');
  assert.deepEqual([r.total, r.rule, r.ruleOk, r.none], [4, 4, 4, 0]);
});
