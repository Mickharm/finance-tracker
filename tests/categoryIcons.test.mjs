import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getBucketTone, getCategoryIconId, registerCategories } from '../src/lib/categoryIcons.js';
import { CONCEPTS, listCategories } from '../src/lib/categoryAlias.js';
import { newSettings, oldSettings } from './helpers.mjs';

beforeEach(() => registerCategories({ ...newSettings(), year: 2027 }));

test('新舊名稱對到同一個代號', () => {
  const same = [['meal', '日常飲食'], ['grocery', '食材採買', '糧食補給'], ['fuel', '交通費', '交通油資', '交通/油資'], ['daily', '生活用品', '房屋雜支', '生活雜支'], ['utility', '水電費', '水/電費'], ['clothes', '服飾美容', '治裝/剪髮'], ['sport', '運動休閒', '運動/娛樂'], ['phone', '手機通訊', '手機話費'], ['subscription', '數位訂閱', '影視相關', '生產力工具', '各類會員'], ['mortgage', '房貸'], ['studentloan', '學貸'], ['carloan', '車貸'], ['misc', '其他', '雜支']];
  same.forEach(([id, ...names]) => names.forEach((n) => assert.equal(getCategoryIconId(n, '', 'monthly'), id, n)));
  const annual = [['incometax', '所得稅', '所得稅*2'], ['housetax', '房屋稅險'], ['cartax', '車輛稅險', '汽車保險'], ['carcare', '車輛保養', '汽機車維修'], ['carbuy', '購車', '買車'], ['community', '管理費', '管理/網路費'], ['insurance', '個人保險'], ['redpacket', '過年紅包'], ['gift', '送禮孝親', '生日禮物'], ['travel', '旅遊', '各類票券'], ['catfood', '阿奇吃用', '玩具/生活用品'], ['catcare', '阿奇照護', '洗澡/清潔'], ['study', '進修學費', '隨便哪裡的學費'], ['appliance', '家電修繕'], ['reserve', '預備金']];
  annual.forEach(([id, ...names]) => names.forEach((n) => assert.equal(getCategoryIconId(n, '', 'annual'), id, n)));
});

test('同名但每月、年度意思不同的要分開', () => {
  assert.equal(getCategoryIconId('醫療相關', '生活固定支出', 'monthly'), 'medical');
  assert.equal(getCategoryIconId('醫療相關', '阿奇的支出', 'annual'), 'catcare');
  assert.equal(getCategoryIconId('醫療相關', '阿奇的支出'), 'catcare'); // 沒給 type 時看群組
  assert.equal(getCategoryIconId('醫療相關'), 'medical');
});

test('舊標籤看備註分得更細；新標籤的圖示和名稱一致', () => {
  assert.equal(getCategoryIconId('所得稅務', '', 'annual', '範例房屋稅'), 'housetax');
  assert.equal(getCategoryIconId('房貸', '', 'monthly', '火災險'), 'housetax');
  assert.equal(getCategoryIconId('日常飲食', '', 'monthly', '母親節聚餐'), 'meal');
});

test('吃的看備註再分：便當、飲料、早餐；看不出來就用吃飯的圖', () => {
  const of = (note) => getCategoryIconId('日常飲食', '吃喝', 'monthly', note);
  assert.deepEqual(['範例便當', '逛夜市', '冰的飲料', '範例早餐店', '巷口麵店', '', undefined, null].map(of), ['bento', 'bento', 'drink', 'breakfast', 'meal', 'meal', 'meal', 'meal']);
  assert.equal(getCategoryIconId('食材採買', '吃喝', 'monthly', '範例飲料一箱'), 'grocery'); // 只有吃飯的分類會再分
});

test('對不到的分類是 unknown', () => {
  assert.equal(getCategoryIconId('自己取的名字', '自己取的群組', 'monthly'), 'unknown');
  assert.equal(getCategoryIconId(undefined), 'unknown');
  assert.equal(getCategoryIconId('自己加的電影類', '', 'monthly'), 'fun');
  [...listCategories(newSettings()), ...listCategories(oldSettings())].forEach((c) => assert.notEqual(getCategoryIconId(c.category, c.group, c.type), 'unknown', c.category));
  Object.entries(CONCEPTS).forEach(([id, c]) => assert.equal(getCategoryIconId(c.now[0], '', c.type), id));
});

test('每個代號都有畫好的圖，而且是 22×22 格', () => {
  [...Object.keys(CONCEPTS), 'bento', 'drink', 'breakfast', 'unknown'].forEach((id) => {
    const png = readFileSync(new URL(`../src/assets/art/icons/cat-${id}.png`, import.meta.url));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [22, 22], id);
  });
});

test('在 App 裡改過名的分類，圖示不變', () => {
  const cfg = newSettings();
  Object.assign(cfg.monthlyGroups[3].items[2], { name: '動一動', was: ['運動休閒'] });
  registerCategories({ ...cfg, year: 2027 });
  assert.equal(getCategoryIconId('動一動', '個人', 'monthly'), 'sport');
});

test('色調：年度、只放固定支出的、其他', () => {
  assert.equal(getBucketTone('annual', '旅遊', '旅遊'), 'annual');
  assert.equal(getBucketTone('monthly', '住家', '房貸'), 'fixed');
  assert.equal(getBucketTone('monthly', '學習', '學貸'), 'fixed');
  assert.equal(getBucketTone('monthly', '個人', '手機通訊'), 'flex'); // 有固定支出，但也有其他用途
  assert.equal(getBucketTone('monthly', '住家', '生活用品'), 'flex');
  assert.equal(getBucketTone('monthly', '房子固定支出', '水/電費'), 'fixed'); // 舊群組照舊
  assert.equal(getBucketTone('monthly', '住家'), 'flex'); // 沒給分類也不會壞
});
