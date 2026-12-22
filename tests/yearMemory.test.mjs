import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEMORY_VERSION, buildMemory, buildYearMemory, flexAverage, isStale, memoryTotals, steadyAmount } from '../src/lib/yearMemory.js';
import { makeResolver, labelsOf } from '../src/lib/categoryAlias.js';
import { newSettings, oldSettings, oldYearRows, row, yearly } from './helpers.mjs';

const size = (v) => new TextEncoder().encode(JSON.stringify(v)).length;
const memory = () => buildMemory(oldYearRows(2026), oldSettings(), 2026, '2027-01-02');

test('濃縮一年：分類合計、三桶、每則備註', () => {
  const m = memory();
  assert.deepEqual([m.v, m.year, m.n, m.months, m.builtOn], [MEMORY_VERSION, 2026, oldYearRows().length, 12, '2027-01-02']);
  assert.deepEqual(m.cats['monthly|糧食補給'], { n: 12, s: 7680 }); // 用當時的名稱存
  assert.deepEqual(m.cats['annual|所得稅務'], { n: 2, s: 11600 });
  assert.equal(m.buckets.fixed, 8700 * 12);
  assert.equal(m.buckets.annual, 9000 + 2600 + 7000 + 2000 + 1700 + 16000);
  assert.equal(m.buckets.fixed + m.buckets.flex + m.buckets.annual, oldYearRows().reduce((s, t) => s + t.amount, 0));
  assert.deepEqual(m.notes.find((e) => e.t === '巷口麵店'), { t: '巷口麵店', w: 'm', c: { 'monthly|日常飲食': [24, 2880] }, l: '12-08', r: 6, a: 120, u: 12, d: 12 });
  assert.deepEqual(m.notes.find((e) => e.t === '範例電信').w, 'p');
  assert.deepEqual(JSON.parse(JSON.stringify(m)), m); // 沒有 undefined，可以直接寫進資料庫
});

test('同一則備註兩個人各一列；別年的、沒有備註的不放', () => {
  const m = buildMemory([row('2026-01-01', '日常飲食', ' 巷口  麵店 ', 100), row('2026-01-02', '日常飲食', '巷口 麵店', 100, { payer: 'partner' }), row('2026-01-03', '日常飲食', '', 50), row('2025-12-31', '日常飲食', '前年的', 1)], oldSettings(), 2026);
  assert.deepEqual(m.notes.map((e) => `${e.w}:${e.t}`), ['m:巷口 麵店', 'p:巷口 麵店']);
  assert.deepEqual([m.n, m.cats['monthly|日常飲食'].s], [3, 250]);
});

test('常見金額：至少 3 次、占六成以上才算；$0 也算', () => {
  const of = (...pairs) => steadyAmount(new Map(pairs));
  assert.equal(of([80, 2]), null);
  assert.equal(of([80, 3], [90, 1]), 80);
  assert.equal(of([80, 3], [90, 3]), null);
  assert.equal(of([0, 9], [50, 2]), 0);
});

test('換成今年的分類：合計和逐筆換算的結果一樣，總數不變', () => {
  const cfg = newSettings();
  const resolve = makeResolver(cfg); const past = labelsOf(oldSettings());
  const want = new Map();
  oldYearRows().forEach((t) => {
    const c = resolve(t, { past }); const k = `${c.type}|${c.category}`; const e = want.get(k) || { n: 0, sum: 0 };
    want.set(k, { n: e.n + 1, sum: e.sum + t.amount });
  });
  const got = memoryTotals(memory(), cfg);
  assert.deepEqual([...got].sort(), [...want].sort());
  assert.deepEqual(got.get('annual|房屋稅險'), { n: 1, sum: 2600 }); // 從所得稅務拆出來的
  assert.deepEqual(got.get('annual|所得稅'), { n: 1, sum: 9000 });
  assert.deepEqual(got.get('annual|家電修繕'), { n: 1, sum: 1800 });
  assert.deepEqual(got.get('monthly|學貸'), { n: 1, sum: 2000 });
  assert.equal(memoryTotals(null, cfg).size, 0);
});

test('平均每月的彈性：只記總數、固定和彈性分不開的那一年不算', () => {
  const m = memory();
  assert.equal(flexAverage(m), m.buckets.flex / 12);
  const lump = buildMemory([row('2025-01-31', '日常飲食', '', 9000), row('2025-01-31', '房貸', '', 8000)], oldSettings(), 2025);
  assert.equal(lump.mixed, true);
  assert.equal(flexAverage(lump), null);
  assert.equal(flexAverage(null), null);
  assert.equal(flexAverage(buildMemory([], oldSettings(), 2025)), null);
});

test('太大時先丟每月分類裡只出現一次的舊備註，年度支出最後才丟', () => {
  const day = (i) => `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`;
  const rows = [
    ...Array.from({ length: 1500 }, (_, i) => row(day(i), '日常飲食', `只買過一次的很長的品名第 ${i} 項`, 10)),
    ...Array.from({ length: 200 }, (_, i) => [1, 2, 3].map(() => row(day(i), '日常飲食', `常買的 ${i}`, 10))).flat(),
    ...Array.from({ length: 60 }, (_, i) => yearly(day(i), '汽機車稅務', `一年一次的 ${i}`, 10)),
  ];
  const m = buildMemory(rows, oldSettings(), 2026, '2027-01-02');
  assert.ok(size(m) <= 70000, `${size(m)} bytes`);
  assert.equal(m.n, rows.length); // 合計不受影響
  assert.equal(m.notes.filter((e) => e.t.startsWith('常買的')).length, 200);
  assert.equal(m.notes.filter((e) => e.t.startsWith('一年一次的')).length, 60);
  const once = m.notes.filter((e) => e.t.startsWith('只買過'));
  assert.ok(once.length > 0 && once.length < 1500);
  const kept = new Set(once.map((e) => e.t));
  const dropped = rows.filter((t) => t.note.startsWith('只買過') && !kept.has(t.note)).map((t) => t.date.slice(5)).sort();
  assert.ok(dropped.at(-1) <= once.map((e) => e.l).sort()[0]); // 丟掉的都比留下的舊
});

test('一年份的正常量：文件遠小於 80 KB', () => {
  const rows = Array.from({ length: 1400 }, (_, i) => row(`2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, '日常飲食', `範例品名 ${i % 600}`, i % 300, { payer: i % 2 ? 'partner' : 'myself', meal: 'lunch' }));
  assert.ok(size(buildMemory(rows, oldSettings(), 2026, '2027-01-02')) < 70000);
});

test('該不該重建：格式換版，或是一月初建的、現在過了 1/15', () => {
  const at = (builtOn, today, v = MEMORY_VERSION) => isStale({ v, year: 2026, builtOn }, today);
  assert.equal(at('2027-01-01', '2027-01-10'), false);
  assert.equal(at('2027-01-01', '2027-01-15'), true);
  assert.equal(at('2027-01-15', '2027-12-31'), false);
  assert.equal(at('2027-03-01', '2027-12-31', MEMORY_VERSION - 1), true);
});

// ── 建立時的讀取次數
const tools = ({ cache, server, full = true, online = true }) => {
  const log = { server: 0, count: 0, saved: [], draft: [] };
  const net = () => { if (!online) throw new Error('離線'); };
  return {
    log,
    cached: async () => cache,
    count: async () => { net(); log.count++; return server.length; },
    server: async () => { net(); log.server += server.length; return server; },
    mayRead: () => full,
    save: async (m) => { net(); log.saved.push(m); },
    onDraft: (m) => log.draft.push(m),
  };
};

test('手機快取和伺服器筆數一樣：只問一次筆數，不讀整年', async () => {
  const rows = oldYearRows(); const t = tools({ cache: rows, server: rows });
  const m = await buildYearMemory(t, 2026, oldSettings(), '2027-01-02');
  assert.deepEqual([t.log.count, t.log.server, t.log.saved.length], [1, 0, 1]);
  assert.deepEqual(m, memory());
});

test('筆數不一樣：整年讀一次，用伺服器的', async () => {
  const rows = oldYearRows(); const t = tools({ cache: rows.slice(5), server: rows });
  await buildYearMemory(t, 2026, oldSettings(), '2027-01-02');
  assert.deepEqual([t.log.count, t.log.server], [1, rows.length]);
  assert.equal(t.log.saved[0].n, rows.length);
});

test('今天已經整年讀過：這次不讀也不寫，先用快取算的那份', async () => {
  const rows = oldYearRows(); const t = tools({ cache: rows.slice(5), server: rows, full: false });
  assert.equal(await buildYearMemory(t, 2026, oldSettings(), '2027-01-02'), null);
  assert.deepEqual([t.log.server, t.log.saved.length, t.log.draft.length], [0, 0, 1]);
});

test('離線或額度用完：丟出錯誤、不寫入，但手上的快取先拿來用', async () => {
  const rows = oldYearRows(); const t = tools({ cache: rows, server: rows, online: false });
  await assert.rejects(buildYearMemory(t, 2026, oldSettings(), '2027-01-02'));
  assert.deepEqual([t.log.saved.length, t.log.draft.length], [0, 1]);
});
