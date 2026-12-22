import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONCEPTS, catKey, conceptOf, labelsOf, listCategories, makeResolver } from '../src/lib/categoryAlias.js';
import { newSettings, oldSettings, row, yearly } from './helpers.mjs';

const toNew = makeResolver(newSettings());
const toOld = makeResolver(oldSettings());
const past = labelsOf(oldSettings()); // 去年用的是舊標籤
const name = (c) => `${c.type === 'annual' ? '年' : '月'}:${c.category}`;

test('舊名換成新名，每月和年度也跟著換', () => {
  const pairs = [
    ['日常飲食', '月:日常飲食'], ['糧食補給', '月:食材採買'], ['交通/油資', '月:交通費'], ['交通／油資', '月:交通費'], ['交通油資', '月:交通費'], ['房屋雜支', '月:生活用品'], ['生活雜支', '月:生活用品'],
    ['水/電費', '月:水電費'], ['治裝/美容', '月:服飾美容'], ['治裝/剪髮', '月:服飾美容'], ['醫療相關', '月:醫療保健'], ['運動/娛樂', '月:運動休閒'], ['手機話費', '月:手機通訊'],
    ['影視相關', '月:數位訂閱'], ['生產力工具', '月:數位訂閱'], ['各類會員', '月:數位訂閱'], ['房貸', '月:房貸'], ['雜支', '月:其他'],
  ];
  pairs.forEach(([from, to]) => assert.equal(name(toNew(row('2026-03-03', from, '', 1))), to, from));
  const annual = [
    ['所得稅務', '年:所得稅'], ['所得稅*2', '年:所得稅'], ['汽機車稅務', '年:車輛稅險'], ['汽、機車稅務', '年:車輛稅險'], ['汽車保險', '年:車輛稅險'], ['汽車保養', '年:車輛保養'], ['汽機車維修', '年:車輛保養'], ['汽車保養*2', '年:車輛保養'],
    ['管理/網路費', '年:管理費'], ['個人保險', '年:個人保險'], ['過年紅包', '年:過年紅包'], ['生日禮物', '年:送禮孝親'], ['機票/飯店', '年:旅遊'], ['各類票券', '年:旅遊'],
    ['食物/貓砂', '年:阿奇吃用'], ['玩具/生活用品', '年:阿奇吃用'], ['洗澡/清潔', '年:阿奇照護'], ['醫療相關', '年:阿奇照護'],
    ['學貸', '月:學貸'], // 從年度移到每月固定
    ['任何學校的學費', '年:進修學費'],
  ];
  annual.forEach(([from, to]) => assert.equal(name(toNew(yearly('2026-03-03', from, '', 1))), to, from));
});

test('新名也換得回舊名（在明年的畫面看去年、在一月編輯去年的紀錄）', () => {
  const pairs = [[row, '食材採買', '月:糧食補給'], [row, '交通費', '月:交通/油資'], [row, '交通油資', '月:交通/油資'], [row, '醫療保健', '月:醫療相關'], [row, '學貸', '年:學貸'], [yearly, '阿奇照護', '年:洗澡/清潔'], [yearly, '車輛稅險', '年:汽機車稅務'], [yearly, '進修學費', '年:範例進修學費'], [yearly, '房屋稅險', '年:所得稅務']];
  pairs.forEach(([make, from, to]) => assert.equal(name(toOld(make('2027-01-02', from, '', 1))), to, from));
});

test('兩個方向都不會有分類不見', () => {
  for (const [from, resolve] of [[oldSettings(), toNew], [newSettings(), toOld]]) {
    const lost = listCategories(from).filter((c) => !resolve.has(resolve({ ...c, note: '' })));
    assert.deepEqual(lost.map(name).filter((n) => !['年:預備金', '年:個人保險', '年:管理費', '月:其他'].includes(n)), []); // 舊的那份範例本來就沒有這幾項
  }
});

test('看備註才能拆的：只搬去年的紀錄', () => {
  const splits = [
    [row('2026-05-10', '日常飲食', '母親節聚餐', 1), '年:送禮孝親'], [row('2026-08-08', '日常飲食', '父親節蛋糕', 1), '年:送禮孝親'], [row('2026-02-02', '交通/油資', '洗車', 1), '年:車輛保養'],
    [row('2026-02-02', '房屋雜支', '洗冷氣', 1), '年:家電修繕'], [row('2026-02-02', '房貸', '火災險', 1), '年:房屋稅險'], [row('2026-02-02', '運動/娛樂', '手機殼', 1), '月:手機通訊'],
    [yearly('2026-05-02', '所得稅務', '範例房屋稅', 1), '年:房屋稅險'], [yearly('2026-05-02', '所得稅務', '範例地價稅', 1), '年:房屋稅險'], [yearly('2026-05-02', '各類票券', '範例電影票', 1), '月:運動休閒'], [yearly('2026-05-02', '洗澡/清潔', '範例罐頭', 1), '年:阿奇吃用'],
  ];
  splits.forEach(([t, to]) => assert.equal(name(toNew(t, { past })), to, t.note));
  // 沒說是去年的：日常飲食、房貸 在新設定裡還在，使用者自己選的就是答案
  assert.equal(name(toNew(row('2027-05-09', '日常飲食', '母親節聚餐', 1))), '月:日常飲食');
  assert.equal(name(toNew(row('2027-02-02', '房貸', '火災險', 1))), '月:房貸');
  // 去年已經有新標籤的，去年的人就是自己選的，也不搬
  assert.equal(name(toNew(row('2027-05-09', '日常飲食', '母親節聚餐', 1), { past: labelsOf(newSettings()) })), '月:日常飲食');
});

test('設定裡有這個分類就用原本的；都對不上就原樣保留', () => {
  assert.deepEqual(toNew({ type: 'monthly', group: '舊的群組', category: '日常飲食', note: '' }), { type: 'monthly', group: '吃喝', category: '日常飲食' });
  const mine = { type: 'monthly', group: '我的群組', category: '自己取的名字', note: '' };
  assert.deepEqual(toNew(mine), { type: 'monthly', group: '我的群組', category: '自己取的名字' });
  assert.equal(toNew.has(mine), false);
  // 自己取的名字從每月搬到年度，也跟得上
  const cfg = newSettings(); cfg.annualGroups[0].items.push({ name: '自己取的名字', budget: 1 });
  assert.equal(name(makeResolver(cfg)(mine)), '年:自己取的名字');
});

test('候選清單：名稱微調成另一個候選，照樣對得到', () => {
  const cfg = newSettings();
  cfg.monthlyGroups[0].items[1].name = '超市採買';
  assert.equal(name(makeResolver(cfg)(row('2026-01-01', '糧食補給', '', 1))), '月:超市採買');
});

test('在 App 裡自己改名的分類（was）：舊紀錄跟著新名字', () => {
  const cfg = newSettings();
  Object.assign(cfg.monthlyGroups[3].items[2], { name: '動一動', was: ['運動休閒'] });
  const resolve = makeResolver(cfg);
  assert.equal(name(resolve(row('2027-01-01', '運動休閒', '', 1))), '月:動一動');
  assert.equal(name(resolve(row('2026-01-01', '運動/娛樂', '', 1))), '月:動一動'); // 更舊的名字也一起
  assert.equal(name(resolve.find('sport')), '月:動一動');
  // 對照表沒有的名字，改名後一樣跟得上
  cfg.monthlyGroups[5].items.push({ name: '毛小孩', budget: 1, was: ['我家的狗', '寵物狗'] });
  assert.equal(name(makeResolver(cfg)(row('2026-01-01', '我家的狗', '', 1))), '月:毛小孩');
});

test('以後自己加的娛樂類分類，會被認成娛樂', () => {
  const cfg = newSettings();
  assert.equal(name(makeResolver(cfg).find('fun', 'sport')), '月:運動休閒'); // 沒有娛樂類時用運動休閒
  cfg.monthlyGroups[3].items.push({ name: '遊戲與電影', budget: 1 });
  assert.equal(name(makeResolver(cfg).find('fun', 'sport')), '月:遊戲與電影');
  assert.equal(conceptOf(row('2027-01-01', '遊戲與電影', '', 1)), 'fun');
});

test('每月和年度有同名的群組：分類的代號不會撞在一起', () => {
  const keys = listCategories(newSettings()).map(catKey);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(toNew({ type: 'annual', group: '個人', category: '所得稅務', note: '' }), { type: 'annual', group: '個人', category: '所得稅' });
  assert.deepEqual(toNew({ type: 'monthly', group: '其他', category: '預備金', note: '' }), { type: 'annual', group: '其他', category: '預備金' });
});

test('對照表本身：同一個名稱不會同時屬於兩個概念', () => {
  const seen = new Map();
  Object.entries(CONCEPTS).forEach(([id, c]) => [...c.now, ...(c.old || [])].forEach((n) => {
    assert.ok(!seen.has(n), `${n} 同時在 ${seen.get(n)} 和 ${id}`);
    seen.set(n, id);
  }));
});
