// 測試共用的東西：編出來的設定與紀錄（沒有任何真實資料）、照 Firestore 規則運作的假資料庫

const item = (name, budget) => ({ name, budget });
const fixed = (id, name, amount, day, group, category, payer = 'myself', more = {}) => ({ id, name, amount, day, group, category, payer, active: true, ...more });

// 舊標籤的一年
export const oldSettings = () => ({
  monthlyGroups: [
    { name: '生活固定支出', items: [item('日常飲食', 9000), item('手機話費', 800), item('治裝/美容', 1000), item('運動/娛樂', 1500), item('交通/油資', 2000), item('醫療相關', 500)] },
    { name: '房子固定支出', items: [item('房貸', 8000), item('水/電費', 900), item('房屋雜支', 1000), item('糧食補給', 2000)] },
    { name: '網路會員', items: [item('影視相關', 300), item('生產力工具', 200)] },
  ],
  annualGroups: [
    { name: '保險/稅務', items: [item('所得稅務', 20000), item('汽機車稅務', 10000), item('汽車保險', 6000), item('學貸', 24000), item('汽車保養', 5000)] },
    { name: '節慶固定支出', items: [item('生日禮物', 5000), item('過年紅包', 12000)] },
    { name: '國內、外旅遊', items: [item('機票/飯店', 30000), item('各類票券', 8000)] },
    { name: '阿奇的支出', items: [item('洗澡/清潔', 4000), item('醫療相關', 3000), item('食物/貓砂', 7000)] },
    { name: '特殊支出', items: [item('範例進修學費', 16000)] },
  ],
  recurringItems: [
    fixed('r1', '範例房貸', 8000, '1', '房子固定支出', '房貸'),
    fixed('r2', '範例電信', 500, '15', '生活固定支出', '手機話費', 'partner'),
    fixed('r3', '範例影音', 200, '31', '網路會員', '影視相關'),
    fixed('r4', '停用的會員', 999, '5', '網路會員', '影視相關', 'myself', { active: false }),
  ],
  lastRecurringCheck: '2026-12',
});

// 新標籤的一年：群組改成照「花在誰身上」分，每月和年度會有同名的群組
export const newSettings = () => ({
  monthlyGroups: [
    { name: '吃喝', items: [item('日常飲食', 9000), item('食材採買', 2000)] },
    { name: '車', items: [item('交通油資', 2000)] },
    { name: '住家', items: [item('生活用品', 1000), item('水電費', 900), item('房貸', 8000)] },
    { name: '個人', items: [item('服飾美容', 1000), item('醫療保健', 500), item('運動休閒', 1500), item('手機通訊', 1300), item('數位訂閱', 500)] },
    { name: '學習', items: [item('學貸', 2000)] },
    { name: '其他', items: [item('其他', 300)] },
  ],
  annualGroups: [
    { name: '個人', items: [item('所得稅', 15000), item('個人保險', 9000)] },
    { name: '住家', items: [item('房屋稅險', 5000), item('管理費', 12000), item('家電修繕', 6000)] },
    { name: '車', items: [item('車輛稅險', 16000), item('車輛保養', 5000)] },
    { name: '人情', items: [item('過年紅包', 12000), item('送禮孝親', 9000)] },
    { name: '旅遊', items: [item('旅遊', 38000)] },
    { name: '學習', items: [item('進修學費', 16000)] },
    { name: '阿奇', items: [item('阿奇吃用', 6000), item('阿奇照護', 7000)] },
    { name: '其他', items: [item('預備金', 10000)] },
  ],
  recurringItems: [
    fixed('r1', '範例房貸', 8000, '1', '住家', '房貸'),
    fixed('r2', '範例電信', 500, '15', '個人', '手機通訊', 'partner'),
    fixed('r3', '範例影音', 200, '31', '個人', '數位訂閱'),
    fixed('r5', '範例學貸', 2000, '20', '學習', '學貸', 'partner'),
    fixed('r6', '第二支門號', 600, '23', '個人', '手機通訊', 'partner', { from: '2027-02' }),
  ],
  lastRecurringCheck: '',
});

// 一筆紀錄
export const row = (date, category, note, amount, more = {}) => ({ date, type: 'monthly', group: '', category, note, amount, payer: 'myself', ...more });
export const yearly = (date, category, note, amount, more = {}) => row(date, category, note, amount, { type: 'annual', ...more });

// 舊標籤的一年份紀錄：固定支出每月入帳，加上幾筆日常與年度支出
export const oldYearRows = (year = 2026) => {
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  return [
    ...months.flatMap((m) => [
      row(`${m}-01`, '房貸', '範例房貸', 8000),
      row(`${m}-15`, '手機話費', '範例電信', 500, { payer: 'partner' }),
      row(`${m}-28`, '影視相關', '範例影音', 200),
      row(`${m}-03`, '日常飲食', '巷口麵店', 120, { meal: 'lunch' }),
      row(`${m}-08`, '日常飲食', '巷口麵店', 120, { meal: 'dinner' }),
      row(`${m}-12`, '糧食補給', '範例賣場', 640),
    ]),
    row(`${year}-02-10`, '交通/油資', '範例加油站', 900),
    row(`${year}-05-10`, '日常飲食', '母親節聚餐', 3000),
    row(`${year}-07-07`, '房屋雜支', '洗冷氣', 1800),
    row(`${year}-06-05`, '房屋雜支', '範例衛生紙', 300),
    row(`${year}-11-20`, '治裝/美容', '範例剪髮', 400),
    row(`${year}-11-21`, '醫療相關', '範例診所', 200),
    yearly(`${year}-05-03`, '所得稅務', '範例所得稅', 9000),
    yearly(`${year}-05-04`, '所得稅務', '範例房屋稅', 2600),
    yearly(`${year}-04-08`, '汽機車稅務', '範例牌照稅', 7000),
    yearly(`${year}-07-01`, '學貸', '範例學貸', 2000, { payer: 'partner' }),
    yearly(`${year}-09-09`, '醫療相關', '範例動物醫院', 1700),
    yearly(`${year}-03-02`, '範例進修學費', '範例學費', 16000),
  ];
};

// ── 假資料庫：交易照 Firestore 的規則（要先讀完才能寫、讀過的文件被別人改了就整個重跑、不收 undefined）
const tick = () => new Promise((r) => { setTimeout(r, 0); });
const noUndefined = (v, path = '') => {
  if (v === undefined) throw new Error(`寫入了 undefined：${path}`);
  if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => noUndefined(x, `${path}.${k}`));
};
export const fakeDb = (seed = {}) => {
  const data = new Map(Object.entries(seed).map(([k, v]) => [k, structuredClone(v)]));
  const version = new Map();
  const log = { reads: 0, writes: [], reruns: 0 };
  const db = {
    log,
    offline: false,
    get: (id) => structuredClone(data.get(id)),
    ids: () => [...data.keys()],
    put: (id, value, { merge = false } = {}) => {
      noUndefined(value, id);
      data.set(id, structuredClone(merge ? { ...data.get(id), ...value } : value));
      version.set(id, (version.get(id) || 0) + 1);
      log.writes.push(id);
    },
    // 給 lib 用的 store
    store: {
      ref: (id) => `settings/${id}`,
      txRef: (id) => `transactions/${id}`,
      stamp: () => 'now',
      transact: async (fn) => {
        for (let tries = 0; tries < 5; tries++) {
          if (db.offline) throw new Error('離線');
          const seen = new Map(); const ops = [];
          const out = await fn({
            get: async (ref) => {
              await tick();
              if (ops.length) throw new Error('交易裡寫了之後就不能再讀');
              seen.set(ref, version.get(ref) || 0); log.reads++;
              const v = data.get(ref);
              return { exists: () => v !== undefined, data: () => structuredClone(v) };
            },
            set: (ref, value, opts) => { ops.push([ref, value, opts]); },
          });
          await tick();
          if ([...seen].every(([ref, v]) => (version.get(ref) || 0) === v)) { ops.forEach((o) => db.put(...o)); return out; }
          log.reruns++;
        }
        throw new Error('衝突太多次');
      },
    },
  };
  return db;
};
