import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duePosts, isPosted, postRecurring } from '../src/lib/recurring.js';
import { writeYearConfig } from '../src/lib/yearConfig.js';
import { fakeDb, newSettings, oldSettings } from './helpers.mjs';

const posted = (db) => db.ids().filter((id) => id.startsWith('transactions/')).map((id) => db.get(id));
const total = (rows) => rows.reduce((s, r) => s + r.amount, 0);

test('只入帳當月有效的項目：2 月才開始的，1 月不入帳', () => {
  const cfg = newSettings();
  assert.deepEqual(duePosts(cfg, '2027-01').map((p) => p.data.note), ['範例房貸', '範例電信', '範例影音', '範例學貸']);
  assert.equal(duePosts(cfg, '2027-02').length, 5);
  cfg.recurringItems[3].until = '2027-06';
  assert.equal(duePosts(cfg, '2027-06').length, 5);
  assert.equal(duePosts(cfg, '2027-07').some((p) => p.data.note === '範例學貸'), false);
});

test('沒有起訖月的舊資料：啟用中的全部入帳，內容和原本一樣', () => {
  const due = duePosts(oldSettings(), '2027-02');
  assert.deepEqual(due.map((p) => p.data), [
    { amount: 8000, type: 'monthly', group: '房子固定支出', category: '房貸', note: '範例房貸', date: '2027-02-01', payer: 'myself' },
    { amount: 500, type: 'monthly', group: '生活固定支出', category: '手機話費', note: '範例電信', date: '2027-02-15', payer: 'partner' },
    { amount: 200, type: 'monthly', group: '網路會員', category: '影視相關', note: '範例影音', date: '2027-02-28', payer: 'myself' }, // 31 號遇到 2 月
  ]);
  assert.equal(duePosts(oldSettings(), '2028-02')[2].data.date, '2028-02-29');
});

test('設定不完整、已經入帳過：不入帳', () => {
  assert.deepEqual(duePosts({ recurringItems: oldSettings().recurringItems, lastRecurringCheck: '' }, '2027-01'), []);
  assert.deepEqual(duePosts({ ...oldSettings(), lastRecurringCheck: '2027-01' }, '2027-01'), []);
  assert.deepEqual([isPosted('2026-12', '2027-01'), isPosted('2027-01', '2027-01'), isPosted('2027-02', '2027-01'), isPosted('2027-03', '2027-01'), isPosted('', '2027-01')], [false, true, true, false, false]);
});

test('入帳一次就記下月份，再跑不會重複', async () => {
  const db = fakeDb({ 'settings/config_2027': newSettings() });
  assert.deepEqual(await postRecurring(db.store, '2027-01'), { count: 4, total: 10700 });
  assert.equal(db.get('settings/config_2027').lastRecurringCheck, '2027-01');
  assert.equal(await postRecurring(db.store, '2027-01'), null);
  assert.equal(posted(db).length, 4);
  assert.deepEqual(await postRecurring(db.store, '2027-02'), { count: 5, total: 11300 });
});

test('兩台裝置同時開：只入帳一次', async () => {
  const db = fakeDb({ 'settings/config_2027': newSettings() });
  const done = await Promise.all([postRecurring(db.store, '2027-01'), postRecurring(db.store, '2027-01'), postRecurring(db.store, '2027-01')]);
  assert.equal(done.filter(Boolean).length, 1);
  assert.equal(posted(db).length, 4);
  assert.equal(total(posted(db)), 10700);
});

test('兩台裝置同時跨年：銜接和入帳交錯進行，也只有一份', async () => {
  const db = fakeDb({ 'settings/config_2027': { recurringItems: [], lastRecurringCheck: '2026-01' }, 'settings/config_2026': oldSettings() });
  const phone = async () => { await writeYearConfig(db.store, 2027); return postRecurring(db.store, '2027-01'); };
  const done = await Promise.all([phone(), phone()]);
  assert.equal(done.filter(Boolean).length, 1);
  assert.equal(posted(db).length, 3);
  assert.equal(db.get('settings/config_2027').lastRecurringCheck, '2027-01');
});

test('入帳的記號不見了：同一個月也不會多一筆，缺的才補', async () => {
  const db = fakeDb({ 'settings/config_2027': newSettings() });
  await postRecurring(db.store, '2027-01');
  const [first] = db.ids().filter((id) => id.startsWith('transactions/'));
  db.put(first, { ...db.get(first), amount: 1 }); // 使用者改過金額
  db.put('settings/config_2027', { lastRecurringCheck: '' }, { merge: true });
  assert.equal(await postRecurring(db.store, '2027-01'), null);
  assert.equal(posted(db).length, 4);
  assert.equal(db.get(first).amount, 1);
});

test('這個月沒有要入帳的：不寫入任何東西', async () => {
  const cfg = newSettings();
  cfg.recurringItems = [cfg.recurringItems[4]]; // 只有 2 月才開始的
  const db = fakeDb({ 'settings/config_2027': cfg });
  assert.equal(await postRecurring(db.store, '2027-01'), null);
  assert.deepEqual(db.log.writes, []);
  assert.equal(db.get('settings/config_2027').lastRecurringCheck, '');
});

test('離線：失敗、什麼都不寫，連上線再來一次就好', async () => {
  const db = fakeDb({ 'settings/config_2027': newSettings() });
  db.offline = true;
  await assert.rejects(postRecurring(db.store, '2027-01'));
  assert.deepEqual(db.log.writes, []);
  db.offline = false;
  assert.equal((await postRecurring(db.store, '2027-01')).count, 4);
});

test('同名的兩筆各自入帳；名稱有斜線、缺欄位也不會壞', async () => {
  const cfg = newSettings();
  cfg.recurringItems = [
    { id: 'a', name: '範例/會費', amount: 100, category: '其他', group: '其他', active: true },
    { id: 'b', name: '範例/會費', amount: 200, category: '其他', group: '其他', active: true },
    { id: 'c', name: '範例/會費', amount: 300, active: true, payer: 'partner' },
  ];
  const db = fakeDb({ 'settings/config_2027': cfg });
  assert.deepEqual(await postRecurring(db.store, '2027-03'), { count: 3, total: 600 });
  assert.ok(db.ids().every((id) => id.split('/').length === 2)); // 代號裡不可以有斜線
});
