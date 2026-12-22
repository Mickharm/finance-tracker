import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carryRecurring, isComplete, resolveYear, writeYearConfig } from '../src/lib/yearConfig.js';
import { fakeDb, newSettings, oldSettings } from './helpers.mjs';

const on = (data) => ({ data, server: true });
const names = (groups) => groups.flatMap((g) => g.items.map((i) => i.name));
// 舊版提早寫進去的半份：只有過時的固定支出，沒有分類
const half = () => ({ recurringItems: oldSettings().recurringItems.slice(0, 1), lastRecurringCheck: '2026-01' });

test('設定完不完整：兩組分類都要在，而且不是都空的', () => {
  assert.equal(isComplete(oldSettings()), true);
  assert.equal(isComplete({ ...oldSettings(), annualGroups: [] }), true); // 只有每月分類也能用
  assert.equal(isComplete(half()), false);
  assert.equal(isComplete({ monthlyGroups: [], annualGroups: [] }), false);
  assert.equal(isComplete({ monthlyGroups: [{ name: '空的', items: [] }], annualGroups: [] }), false);
  assert.equal(isComplete(null), false);
});

test('自己的設定完整就直接用，不去讀別的年份', () => {
  const r = resolveYear(2027, { config_2027: on(newSettings()), budget_v2_2027: on({ flexMonthly: 18000 }) });
  assert.deepEqual([r.complete, r.ready, r.carriedFrom, r.flex, r.flexCarried], [true, true, null, 18000, false]);
  assert.deepEqual(r.needs, ['config_2027', 'budget_v2_2027']);
  assert.deepEqual(names(r.config.monthlyGroups), names(newSettings().monthlyGroups));
});

test('不完整、空的、不存在：都用前一年完整的那份，固定支出也用前一年的', () => {
  for (const own of [half(), { monthlyGroups: [], annualGroups: [], recurringItems: [] }, null]) {
    const r = resolveYear(2027, { config_2027: on(own), config_2026: on(oldSettings()), budget_v2_2027: on(null), budget_v2_2026: on({ flexMonthly: 19000 }) });
    assert.deepEqual([r.complete, r.ready, r.carriedFrom], [false, true, 2026]);
    assert.deepEqual(names(r.config.annualGroups), names(oldSettings().annualGroups));
    assert.equal(r.config.recurringItems.length, 4);
    assert.equal(r.config.lastRecurringCheck, ''); // 去年的入帳紀錄不能帶過來，一月才會入帳
    assert.deepEqual([r.flex, r.flexCarried], [19000, true]); // 彈性額度沿用前一年，不是跳回預設
  }
});

test('入帳紀錄屬於這一年的才保留', () => {
  const r = resolveYear(2027, { config_2027: on({ ...half(), lastRecurringCheck: '2027-01' }), config_2026: on(oldSettings()) });
  assert.equal(r.config.lastRecurringCheck, '2027-01');
});

test('前一年的還沒讀到就先等，不會跳過去用更舊的', () => {
  const r = resolveYear(2027, { config_2027: on(null), config_2025: on(oldSettings()), budget_v2_2027: on({ flexMonthly: 1 }) });
  assert.equal(r.ready, false);
  assert.equal(r.carriedFrom, null);
  assert.ok(r.needs.includes('config_2026'));
});

test('往前最多找 3 年，再來才是 config_v2，最後是空的', () => {
  const none = { config_2027: on(null), config_2026: on(half()), budget_v2_2027: on(null), budget_v2_2026: on(null) };
  assert.equal(resolveYear(2027, { ...none, config_2025: on(null), config_2024: on(oldSettings()) }).carriedFrom, 2024);

  const tooOld = { ...none, config_2025: on(null), config_2024: on(null), config_2023: on(oldSettings()) };
  const waiting = resolveYear(2027, tooOld);
  assert.deepEqual([waiting.carriedFrom, waiting.ready, waiting.needs.includes('config_v2')], [null, false, true]);

  const global = resolveYear(2027, { ...tooOld, config_v2: on({ recurringItems: oldSettings().recurringItems, lastRecurringCheck: '2026-12' }) });
  assert.deepEqual([global.ready, global.config.recurringItems.length, global.config.lastRecurringCheck], [true, 4, '']);

  const empty = resolveYear(2027, { ...tooOld, config_v2: on(null) });
  assert.equal(empty.ready, true);
  assert.deepEqual([empty.config.monthlyGroups, empty.config.annualGroups, empty.config.recurringItems], [[], [], []]);
  assert.equal(empty.flex, 22000);
});

test('不完整的那份裡，使用者已經加的分類要留著', () => {
  const own = { ...half(), monthlyGroups: [{ name: '其他', items: [{ name: '範例新分類', budget: 100 }, { name: '日常飲食', budget: 1 }] }] };
  const r = resolveYear(2027, { config_2027: on(own), config_2026: on(oldSettings()) });
  const list = names(r.config.monthlyGroups);
  assert.equal(list.filter((n) => n === '範例新分類').length, 1);
  assert.equal(list.filter((n) => n === '日常飲食').length, 1); // 前一年就有的不會變兩個
});

test('固定支出帶進新的一年：已經繳完的不帶，已經開始的不再限制起始月份', () => {
  const kept = carryRecurring([
    { id: 'a' }, { id: 'b', until: '2026-12' }, { id: 'c', until: '2027-01' }, { id: 'd', from: '2026-05', until: '2027-06' }, { id: 'e', from: '2027-02' }, { id: 'f', from: '', until: '' },
  ], 2027);
  assert.deepEqual(kept, [{ id: 'a' }, { id: 'c', until: '2027-01' }, { id: 'd', until: '2027-06' }, { id: 'e', from: '2027-02' }, { id: 'f', from: '', until: '' }]);
});

test('分類換過標籤，固定支出的分類跟著換', () => {
  const cfg = { ...newSettings(), recurringItems: oldSettings().recurringItems };
  const r = resolveYear(2027, { config_2027: on(cfg) });
  assert.deepEqual(r.config.recurringItems.map((i) => `${i.group}/${i.category}`), ['住家/房貸', '個人/手機通訊', '個人/數位訂閱', '個人/數位訂閱']);
});

test('寫回資料庫：補成完整的一份，連彈性額度一起', async () => {
  const db = fakeDb({ 'settings/config_2027': half(), 'settings/config_2026': oldSettings(), 'settings/budget_v2_2026': { flexMonthly: 19000 } });
  assert.equal(await writeYearConfig(db.store, 2027), true);
  const saved = db.get('settings/config_2027');
  assert.equal(isComplete(saved), true);
  assert.deepEqual([saved.recurringItems.length, saved.lastRecurringCheck], [4, '']);
  assert.equal(db.get('settings/budget_v2_2027').flexMonthly, 19000);
  assert.deepEqual(db.get('settings/config_2026'), oldSettings()); // 去年的不動
});

test('別台裝置已經寫好完整的：什麼都不寫', async () => {
  const db = fakeDb({ 'settings/config_2027': newSettings(), 'settings/config_2026': oldSettings(), 'settings/budget_v2_2027': { flexMonthly: 1 } });
  assert.equal(await writeYearConfig(db.store, 2027), false);
  assert.deepEqual(db.log.writes, []);
});

test('兩台裝置同時銜接：只有一台寫入，另一台重讀後不動', async () => {
  const db = fakeDb({ 'settings/config_2027': half(), 'settings/config_2026': oldSettings(), 'settings/budget_v2_2026': { flexMonthly: 19000 } });
  const done = await Promise.all([writeYearConfig(db.store, 2027), writeYearConfig(db.store, 2027)]);
  assert.deepEqual(done.sort(), [false, true]);
  assert.equal(db.log.reruns, 1);
  assert.deepEqual(db.log.writes, ['settings/config_2027', 'settings/budget_v2_2027']);
});

test('在明年按儲存：整份帶過來再加上這次的修改；已經有的只寫改到的欄位', async () => {
  const patch = { recurringItems: [{ id: 'x', name: '範例會費', amount: 100, active: true, category: '房貸', group: '房子固定支出' }] };
  const db = fakeDb({ 'settings/config_2026': oldSettings() });
  await writeYearConfig(db.store, 2027, { patch });
  assert.equal(isComplete(db.get('settings/config_2027')), true);
  assert.deepEqual(db.get('settings/config_2027').recurringItems, patch.recurringItems);

  await writeYearConfig(db.store, 2027, { patch: { monthlyGroups: newSettings().monthlyGroups } });
  assert.deepEqual(db.get('settings/config_2027').recurringItems, patch.recurringItems); // 沒改到的還在
  assert.deepEqual(names(db.get('settings/config_2027').monthlyGroups), names(newSettings().monthlyGroups));

  await writeYearConfig(db.store, 2027, { flex: 17000 });
  assert.equal(db.get('settings/budget_v2_2027').flexMonthly, 17000);
});

test('找不到任何一份完整的：不會把空的設定寫進去；離線時失敗，也不會寫一半', async () => {
  const lonely = fakeDb({ 'settings/config_v2': { recurringItems: [] } });
  assert.equal(await writeYearConfig(lonely.store, 2027), false);
  assert.deepEqual(lonely.log.writes, []);

  const db = fakeDb({ 'settings/config_2026': oldSettings() });
  db.offline = true;
  await assert.rejects(writeYearConfig(db.store, 2027));
  assert.deepEqual(db.log.writes, []);
});
