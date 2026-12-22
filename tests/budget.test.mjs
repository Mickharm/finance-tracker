import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bucketOf, budgetPlan, categoryUsage, fixedOnlyCategories, isRecurringOn, makeFixedMatcher, monthBuckets, monthlyAllocation, yearByMonth } from '../src/lib/budget.js';
import { newSettings, oldSettings, oldYearRows, row, yearly } from './helpers.mjs';

const sum = (rows, settings) => {
  const isFixed = makeFixedMatcher(settings);
  const out = { fixed: 0, flex: 0, annual: 0 };
  rows.forEach((t) => { out[bucketOf(t, isFixed)] += t.amount; });
  return out;
};
const withRange = (range) => { const s = oldSettings(); Object.assign(s.recurringItems[1], range); return { ...s, year: 2027 }; }; // 範例電信，每月 500

test('固定支出的起訖月', () => {
  const on = (item, ym) => isRecurringOn({ active: true, ...item }, ym);
  assert.deepEqual([on({}, '2027-01'), on({ from: '', until: '' }, '2027-01')], [true, true]);
  assert.deepEqual(['2027-01', '2027-02', '2028-01'].map((ym) => on({ from: '2027-02' }, ym)), [false, true, true]);
  assert.deepEqual(['2026-12', '2027-06', '2027-07'].map((ym) => on({ until: '2027-06' }, ym)), [true, true, false]);
  assert.deepEqual(['2027-01', '2027-02', '2027-06', '2027-07'].map((ym) => on({ from: '2027-02', until: '2027-06' }, ym)), [false, true, true, false]);
  assert.equal(isRecurringOn({ active: false }, '2027-01'), false);
  assert.equal(isRecurringOn(undefined, '2027-01'), false);
});

test('沒有起訖月：預算和原本的算法完全一樣（固定 × 12）', () => {
  const s = oldSettings();
  const annual = s.annualGroups.flatMap((g) => g.items).reduce((n, i) => n + i.budget, 0);
  for (const at of [undefined, { year: 2026 }, { year: 2027, month: 5 }]) {
    const p = budgetPlan(s, 20000, at);
    assert.deepEqual([p.fixed, p.fixedYear, p.ranged, p.flex, p.annual, p.yearTotal], [8700, 8700 * 12, false, 20000, annual, 8700 * 12 + 20000 * 12 + annual]);
  }
  assert.deepEqual(budgetPlan(s, 1).fixedByMonth, Array(12).fill(8700));
  assert.equal(budgetPlan(s, undefined).flex, 22000);
  assert.equal(budgetPlan(undefined, 0).yearTotal, 22000 * 12);
});

test('2 月起、6 月止：每月看當月有效的，全年逐月加', () => {
  const from = withRange({ from: '2027-02' });
  assert.deepEqual([0, 1, 11].map((month) => budgetPlan(from, 1, { month }).fixed), [8200, 8700, 8700]);
  assert.deepEqual([budgetPlan(from, 1).fixedYear, budgetPlan(from, 1).ranged], [8200 * 12 + 500 * 11, true]);
  assert.deepEqual(budgetPlan(from, 1).fixedByMonth, [8200, ...Array(11).fill(8700)]);
  const until = withRange({ until: '2027-06' });
  assert.deepEqual([5, 6].map((month) => budgetPlan(until, 1, { month }).fixed), [8700, 8200]);
  assert.equal(budgetPlan(until, 1).fixedYear, 8200 * 12 + 500 * 6);
  assert.equal(budgetPlan(until, 1000).yearTotal, budgetPlan(until, 1000).fixedYear + 12000 + budgetPlan(until, 1000).annual);
});

test('沒指定月份：過去的年看 12 月，未來的年看 1 月', () => {
  const y = new Date().getFullYear();
  assert.equal(budgetPlan(oldSettings(), 1, { year: y - 1 }).ym, `${y - 1}-12`);
  assert.equal(budgetPlan(oldSettings(), 1, { year: y + 1 }).ym, `${y + 1}-01`);
  assert.equal(budgetPlan(oldSettings(), 1, { year: y }).ym, `${y}-${String(new Date().getMonth() + 1).padStart(2, '0')}`);
});

test('固定支出比對：備註和分類都要對；分類改名後，新舊名稱都認得', () => {
  const isOld = makeFixedMatcher(oldSettings()); const isNew = makeFixedMatcher(newSettings());
  assert.equal(isOld(row('2026-03-15', '手機話費', '範例電信', 500)), true);
  assert.equal(isOld(row('2026-03-15', '手機話費', '換電池', 500)), false);
  assert.equal(isOld(row('2026-03-15', '日常飲食', '範例電信', 500)), false);
  assert.equal(isNew(row('2026-03-15', '手機話費', '範例電信', 500)), true); // 新設定看舊紀錄
  assert.equal(isNew(row('2027-03-15', '手機通訊', '範例電信', 500)), true);
  assert.equal(isOld(row('2027-03-15', '手機通訊', '範例電信', 500)), true); // 舊設定看新紀錄
  assert.equal(isNew(row('2027-03-15', '運動休閒', '範例電信', 500)), false);
  assert.equal(isNew(row('2026-03-31', '生產力工具', '範例影音', 200)), true); // 兩個舊分類併成一個
  assert.equal(isOld(row('2026-03-31', '生產力工具', '範例影音', 200)), false); // 分類還在的那一年，只認原本的名稱
});

test('去年的三桶合計：用今年的新設定看，和用去年自己的設定看完全一樣', () => {
  const rows = [...oldYearRows(2026), row('2026-10-23', '手機話費', '第二支門號', 600)]; // 今年才列入固定支出的，去年仍然是彈性
  const before = sum(rows, oldSettings());
  const viewed = { ...newSettings(), byYear: { 2026: oldSettings(), 2027: newSettings() } };
  assert.deepEqual(sum(rows, viewed), before);
  assert.deepEqual(yearByMonth(rows, 2026, makeFixedMatcher(viewed)), yearByMonth(rows, 2026, makeFixedMatcher(oldSettings())));
  assert.deepEqual(monthBuckets(rows, 2026, 9, makeFixedMatcher(viewed)), { fixed: 8700, flex: 1480, annual: 0 });
  assert.equal(before.fixed, 8700 * 12);
  // 去年的設定還沒讀到的那一瞬間，用對照表也不會把固定支出算成彈性
  assert.equal(sum(oldYearRows(2026), newSettings()).fixed, 8700 * 12);
});

test('彈性配置合計：每個分類的參考金額扣掉固定支出，不會扣成負的', () => {
  const s = newSettings();
  const { rows, flex } = monthlyAllocation({ ...s, year: 2027 });
  const of = (n) => rows.find((r) => r.category === n);
  assert.deepEqual([of('房貸').fixed, of('房貸').flex], [8000, 0]);
  assert.deepEqual([of('手機通訊').fixed, of('手機通訊').flex], [1100, 200]); // 2 月才開始的也先留位子
  assert.deepEqual([of('數位訂閱').fixed, of('數位訂閱').flex], [200, 300]);
  assert.equal(flex, 9000 + 2000 + 2000 + 1000 + 900 + 0 + 1000 + 500 + 1500 + 200 + 300 + 0 + 300);
  s.recurringItems[0].amount = 9500; // 固定支出比參考金額還多
  assert.equal(monthlyAllocation({ ...s, year: 2027 }).flex, flex);
});

test('年中換約：前後兩筆不會同時扣', () => {
  const s = { ...newSettings(), year: 2027 };
  s.recurringItems = [{ ...s.recurringItems[1], until: '2027-06' }, { ...s.recurringItems[1], id: 'n', amount: 700, from: '2027-07' }];
  assert.equal(monthlyAllocation(s).rows.find((r) => r.category === '手機通訊').fixed, 700);
});

test('只放固定支出的分類', () => {
  assert.deepEqual([...fixedOnlyCategories({ ...newSettings(), year: 2027 })].sort(), ['學貸', '房貸'].sort());
});

test('各分類用了多少：年中換過標籤的算在一起，別年的不算', () => {
  const rows = [row('2027-01-02', '糧食補給', 'a', 100), row('2027-07-02', '食材採買', 'b', 50), row('2026-12-31', '食材採買', 'c', 999), yearly('2027-02-02', '機票/飯店', 'd', 4000)];
  const used = categoryUsage(rows, newSettings(), 2027);
  assert.deepEqual(used.get('monthly|食材採買'), { n: 2, sum: 150 });
  assert.deepEqual(used.get('annual|旅遊'), { n: 1, sum: 4000 });
});
