/** @OnlyCurrentDoc */
// ════════════════════════════════════════════════════════════════════════
// 生活記帳盤點（Google 試算表用的 Apps Script）
//
// 每天從「記帳助手」的資料庫讀支出，重新產生這份試算表裡的分頁：
//   「YYYY 盤點」：每個分類 × 12 個月的花費、預算、累計結餘；每月合計（固定／彈性／年度）、圖表、單筆大額支出
//   「YYYY 明細」：這一年的每一筆支出，可以篩選
//   「筆記」　　：只在第一次建立，之後不會被覆蓋——月份標記（過年、稅務…）與年度檢討寫在這裡
//   「補記」　　：只在第一次建立，之後不會被覆蓋——App 裡沒有、但要算進盤點的支出寫在這裡
// 只會改上面這幾個分頁，試算表裡其他分頁（例如舊的「花費_24」）不會動。只讀資料庫，不會寫入。
//
// 第一次設定：
//   1. 試算表選單「擴充功能 → Apps Script」，把編輯器裡原本的內容全部刪掉，貼上這整份程式，按儲存。
//   2. 上方的函式選單選「setup」，按「執行」，照畫面授權（會看到「Google 尚未驗證這個應用程式」→
//      進階 → 前往（不安全）→ 允許；因為這是你自己的程式、沒有送 Google 審核，屬正常）。
//   3. 回到試算表就會看到分頁；之後每天早上 6 點自動更新。重新整理試算表後，上方會多一個「記帳」選單可以立即更新。
// ════════════════════════════════════════════════════════════════════════

const CFG = {
  apiKey: 'AIzaSyAZwgJfZqiej9DOl42a2pLoN7sio3dr9vk',        // Firebase 的網頁金鑰（前端公開值，不是祕密）
  projectId: 'accounting-assistant-12f5f',
  ledgerPath: 'artifacts/finance-tracker-production/ledgers/Mick',
  firstYear: 2025,                                            // 從哪一年開始產生（2024 年只在舊的試算表裡）
  tz: 'Asia/Taipei',
  people: { myself: '士程', partner: '佳欣' },
  bigItem: 5000,                                              // 單筆多少以上列進「大額支出」
  flexDefault: 22000,                                         // App 沒設定彈性額度時的預設值（和 App 相同）
};
const NO_SPEND_NOTES = ['請客', '自煮', '沒吃', '請客/自煮', '減肥/斷食', '減肥/沒吃'];
const COLOR = {
  ink: '#2B2622', soft: '#8A8076', mute: '#A69C90', gold: '#F6E3B0', head: '#2E2925',
  section: '#EFE6D6', group: '#FBF6EC', over: '#B8432E',
  fixed: '#6C7EA0', flex: '#86A552', annual: '#D2A03F',
  fixedInk: '#4E5F80', flexInk: '#5F7A35', annualInk: '#8A6420',
};
const NOTES_SHEET = '筆記';
const EXTRA_SHEET = '補記';

// ─── 選單與設定 ─────────────────────────────────────────────────────────
function onOpen() {
  SpreadsheetApp.getUi().createMenu('記帳')
    .addItem('立即更新', 'refreshAll')
    .addItem('重新設定每天自動更新', 'setup')
    .addToUi();
}

// 第一次執行這個：設定每天早上 6 點自動更新，並馬上更新一次
function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => { if (t.getHandlerFunction() === 'refreshAll') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('refreshAll').timeBased().everyDays(1).atHour(6).inTimezone(CFG.tz).create();
  refreshAll();
}

function refreshAll() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;                           // 已經有一次在跑
  try {
    const ss = SpreadsheetApp.getActive();
    const now = new Date();
    const today = Utilities.formatDate(now, CFG.tz, 'yyyy-MM-dd');
    const stamp = Utilities.formatDate(now, CFG.tz, 'yyyy/MM/dd HH:mm');
    const thisYear = Number(today.slice(0, 4));
    const years = [];
    for (let y = thisYear; y >= CFG.firstYear; y--) years.push(y);
    const notes = readNotes_(ss, years);
    const extras = readExtras_(ss);
    const token = idToken_();
    let pos = 0;                                              // 新建的分頁放在哪裡：最新的年份排最前面
    const place = (name) => { const sh = sheetFor_(ss, name, pos); pos = sh.getIndex(); return sh; };
    years.forEach((year) => {
      const cfg = yearSettings_(token, year);
      const flex = fsGet_(token, `settings/budget_v2_${year}`);
      const txs = fsYear_(token, year).concat(extras.filter((t) => t.date.slice(0, 4) === String(year)));
      const model = buildYear_(year, txs, cfg, Number(flex && flex.flexMonthly) || CFG.flexDefault, today, notes);
      renderSummary_(place(`${year} 盤點`), model, stamp);
      renderLedger_(place(`${year} 明細`), model, stamp);
    });
    toast_(ss, `已更新到 ${stamp}`);
  } finally {
    lock.releaseLock();
  }
}

// ─── 讀資料庫（Firestore 的網頁介面；匿名身分，只讀） ─────────────────────
function idToken_() {
  const props = PropertiesService.getScriptProperties();
  const rt = props.getProperty('refreshToken');
  if (rt) {                                                   // 沿用同一個匿名身分，不要每天都新開一個
    const r = UrlFetchApp.fetch(`https://securetoken.googleapis.com/v1/token?key=${CFG.apiKey}`, {
      method: 'post', contentType: 'application/x-www-form-urlencoded',
      payload: `grant_type=refresh_token&refresh_token=${encodeURIComponent(rt)}`, muteHttpExceptions: true,
    });
    if (r.getResponseCode() === 200) {
      const d = JSON.parse(r.getContentText());
      props.setProperty('refreshToken', d.refresh_token); props.setProperty('uid', d.user_id);
      return d.id_token;
    }
  }
  const r = UrlFetchApp.fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${CFG.apiKey}`, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ returnSecureToken: true }), muteHttpExceptions: true,
  });
  if (r.getResponseCode() !== 200) throw new Error(`登入資料庫失敗（${r.getResponseCode()}）：${r.getContentText().slice(0, 300)}`);
  const d = JSON.parse(r.getContentText());
  props.setProperty('refreshToken', d.refreshToken); props.setProperty('uid', d.localId);
  return d.idToken;
}

const fsBase_ = () => `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents/${CFG.ledgerPath}`;

function fsGet_(token, path) {
  const r = UrlFetchApp.fetch(`${fsBase_()}/${path}`, { headers: { Authorization: `Bearer ${token}` }, muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() !== 200) throw new Error(`讀取 ${path} 失敗（${r.getResponseCode()}）：${r.getContentText().slice(0, 300)}`);
  return decodeFields_(JSON.parse(r.getContentText()).fields || {});
}

function fsYear_(token, year) {
  const cmp = (op, v) => ({ fieldFilter: { field: { fieldPath: 'date' }, op, value: { stringValue: v } } });
  const body = { structuredQuery: {
    from: [{ collectionId: 'transactions' }],
    where: { compositeFilter: { op: 'AND', filters: [cmp('GREATER_THAN_OR_EQUAL', `${year}-01-01`), cmp('LESS_THAN_OR_EQUAL', `${year}-12-31`)] } },
  } };
  const r = UrlFetchApp.fetch(`${fsBase_()}:runQuery`, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(body),
    headers: { Authorization: `Bearer ${token}` }, muteHttpExceptions: true,
  });
  if (r.getResponseCode() !== 200) throw new Error(`讀取 ${year} 年支出失敗（${r.getResponseCode()}）：${r.getContentText().slice(0, 300)}`);
  return JSON.parse(r.getContentText()).filter((x) => x.document).map((x) => decodeFields_(x.document.fields || {}));
}

// 這一年的設定；沒有分類設定的年份沿用前幾年的（App 在新的一年也是這樣接續）
function yearSettings_(token, year) {
  const out = { monthlyGroups: null, annualGroups: null, recurringItems: null };
  for (let y = year; y >= year - 3; y--) {
    const d = fsGet_(token, `settings/config_${y}`);
    if (!d) continue;
    Object.keys(out).forEach((k) => { if (!out[k] && Array.isArray(d[k]) && d[k].length) out[k] = d[k]; });
    if (out.monthlyGroups && out.annualGroups && out.recurringItems) break;
  }
  Object.keys(out).forEach((k) => { out[k] = out[k] || []; });
  return out;
}

function decodeValue_(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return decodeFields_(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue_);
  return null;
}
function decodeFields_(fields) {
  const o = {};
  Object.keys(fields).forEach((k) => { o[k] = decodeValue_(fields[k]); });
  return o;
}

// ─── 計算（純函式，不碰試算表） ───────────────────────────────────────────
// 和 App 同一套規則：type 是 annual → 年度；備註＋分類對上固定支出項目 → 固定；其餘 → 彈性。
// 年度預算 = 全年固定（逐月加）+ 彈性額度 × 12 + 年度項目預算（App 總覽上的「年度預算」）。
function buildYear_(year, txs, cfg, flexMonthly, today, notes) {
  const amt = (t) => Number(t.amount) || 0;
  const norm = (s) => String(s == null ? '' : s).trim();
  const todayYear = Number(today.slice(0, 4));
  const elapsed = year < todayYear ? 12 : year > todayYear ? 0 : Number(today.slice(5, 7));       // 已經過了幾個月（含本月）
  const fixedKeys = {};
  (cfg.recurringItems || []).forEach((i) => { fixedKeys[`${norm(i.name)}|${norm(i.category)}`] = true; });
  const bucketOf = (t) => (t.type === 'annual' ? 'annual' : fixedKeys[`${norm(t.note)}|${norm(t.category)}`] ? 'fixed' : 'flex');
  const annualBudget = (cfg.annualGroups || []).reduce((s, g) => s + (g.items || []).reduce((a, i) => a + (Number(i.budget) || 0), 0), 0);
  const zeros = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  // 固定支出可以設從幾月開始（from）、到幾月為止（until），所以每個月的預算可能不一樣；預算欄顯示最近一個月的
  const isOn = (i, ym) => i.active && (!i.from || String(i.from).slice(0, 7) <= ym) && (!i.until || ym <= String(i.until).slice(0, 7));
  const fixedByMonth = zeros().map((_, m) => (cfg.recurringItems || []).filter((i) => isOn(i, `${year}-${String(m + 1).padStart(2, '0')}`)).reduce((s, i) => s + (Number(i.amount) || 0), 0));
  const fixedMonthly = fixedByMonth[Math.max(0, elapsed - 1)];

  const list = txs.filter((t) => String(t.date || '').slice(0, 4) === String(year))
    .filter((t) => !(amt(t) === 0 && NO_SPEND_NOTES.indexOf(norm(t.note)) >= 0))                 // 「沒花錢」的標記不算
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.createdAt || '') < String(b.createdAt || '') ? -1 : 1));

  // 分類的列：先照設定的順序排，資料裡有、設定裡沒有的放到「其他」
  const rows = {};
  const mkRow = (key, name, budget) => { rows[key] = rows[key] || { name, budget, months: zeros(), total: 0 }; return rows[key]; };
  const monthlySection = { title: '每月的分類', budgetLabel: '每月預算', kind: 'monthly', groups: [] };
  const annualSection = { title: '年度項目', budgetLabel: '一年預算', kind: 'annual', groups: [] };
  const otherSection = { title: '其他（設定裡沒有的分類）', budgetLabel: '', kind: 'other', groups: [] };
  (cfg.monthlyGroups || []).forEach((g) => monthlySection.groups.push({ name: g.name, rows: (g.items || []).map((i) => mkRow(`m|${norm(i.name)}`, i.name, Number(i.budget) || 0)) }));
  (cfg.annualGroups || []).forEach((g) => annualSection.groups.push({ name: g.name, rows: (g.items || []).map((i) => mkRow(`a|${norm(g.name)}|${norm(i.name)}`, i.name, Number(i.budget) || 0)) }));

  const months = zeros();
  const buckets = { fixed: zeros(), flex: zeros(), annual: zeros() };
  const ledger = [];
  const otherGroups = {};
  list.forEach((t) => {
    const m = Number(String(t.date).slice(5, 7)) - 1;
    if (!(m >= 0 && m < 12)) return;
    const a = amt(t); const b = bucketOf(t);
    months[m] += a; buckets[b][m] += a;
    const key = t.type === 'annual' ? `a|${norm(t.group)}|${norm(t.category)}` : `m|${norm(t.category)}`;
    let row = rows[key];
    if (!row) {
      const gname = norm(t.group) || '（沒有群組）';
      row = mkRow(key, norm(t.category) || '（沒有分類）', 0);
      const sec = t.type === 'annual' ? annualSection : monthlySection;
      const home = sec.groups.find((x) => norm(x.name) === gname);
      if (home) home.rows.push(row);
      else {
        if (!otherGroups[gname]) { otherGroups[gname] = { name: gname, rows: [] }; otherSection.groups.push(otherGroups[gname]); }
        otherGroups[gname].rows.push(row);
      }
    }
    row.months[m] += a; row.total += a;
    ledger.push({ date: t.date, source: t.extra ? '補記' : 'App', payer: t.extra ? (t.payerName || '') : t.payer === 'partner' ? CFG.people.partner : CFG.people.myself, bucket: { fixed: '固定', flex: '彈性', annual: '年度' }[b], group: norm(t.group), category: norm(t.category), note: norm(t.note), amount: a });
  });

  const total = months.reduce((s, v) => s + v, 0);
  const extraTotal = ledger.filter((t) => t.source === '補記').reduce((s, t) => s + t.amount, 0);
  const yearBudget = fixedByMonth.reduce((s, v) => s + v, 0) + flexMonthly * 12 + annualBudget;
  const labels = zeros().map((_, i) => (notes[`${year}-${i + 1}`] || ''));
  const big = ledger.filter((t) => t.amount >= CFG.bigItem).sort((x, y) => y.amount - x.amount);
  const sections = [monthlySection, annualSection, otherSection].filter((s) => s.groups.length);
  return { year, elapsed, total, extraTotal, avg: elapsed ? total / elapsed : 0, yearBudget, fixedMonthly, fixedByMonth, flexMonthly, annualBudget, months, buckets, sections, big, ledger, labels };
}

// ─── 畫到試算表 ───────────────────────────────────────────────────────────
function sheetFor_(ss, name, pos) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name, pos);
  const f = sh.getFilter(); if (f) f.remove();
  sh.getCharts().forEach((c) => sh.removeChart(c));
  sh.clear();
  sh.setConditionalFormatRules([]);
  return sh;
}

// 整張表先在記憶體裡排好（值、底色、字色、粗細、數字格式），再一次寫上去
function grid_(width) {
  const g = { width, values: [], bg: [], fc: [], fw: [], nf: [], fs: [] };
  g.add = (cells, style) => {
    const s = style || {};
    const row = []; for (let i = 0; i < width; i++) row.push(cells[i] === undefined || cells[i] === null ? '' : cells[i]);
    g.values.push(row);
    g.bg.push(row.map(() => s.bg || '#ffffff'));
    g.fc.push(row.map((_, i) => (s.fcAt && s.fcAt[i]) || s.fc || COLOR.ink));
    g.fw.push(row.map(() => (s.bold ? 'bold' : 'normal')));
    g.nf.push(row.map((_, i) => (s.nfAt && s.nfAt[i]) || s.nf || '#,##0'));
    g.fs.push(row.map(() => (s.italic ? 'italic' : 'normal')));
    return g.values.length;                                   // 這一列的列號（從 1 起算）
  };
  g.write = (sh) => {
    const r = sh.getRange(1, 1, g.values.length, width);
    r.setNumberFormats(g.nf);                                 // 先設格式：純文字的格子才不會被轉成日期或數字
    r.setValues(g.values); r.setBackgrounds(g.bg); r.setFontColors(g.fc); r.setFontWeights(g.fw); r.setFontStyles(g.fs);
  };
  return g;
}
const blank0_ = (v) => (Math.round(v) === 0 ? '' : Math.round(v));
const comma_ = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const money_ = (v) => `$${comma_(v)}`;

function renderSummary_(sh, m, stamp) {
  const W = 16;                                               // A 名稱｜B 預算｜C–N 1–12 月｜O 合計｜P 結餘
  const g = grid_(W);
  const done = (i) => i < m.elapsed;
  const NF_REM = '#,##0;-#,##0';
  const remFc = (v) => (v < 0 ? COLOR.over : COLOR.ink);
  g.add([`${m.year} 年生活記帳盤點`], { bold: true });
  g.add([`年總花費 ${money_(m.total)}・每月平均 ${money_(m.avg)}（1–${m.elapsed || 12} 月）・年度預算 ${money_(m.yearBudget)}（已用 ${m.yearBudget ? Math.round((m.total / m.yearBudget) * 100) : 0}%）${m.extraTotal ? `・其中補記 ${money_(m.extraTotal)}` : ''}`]);
  g.add([`最後更新 ${stamp}・每天自動更新，請不要在這張表打字（月份標記與檢討寫在「${NOTES_SHEET}」分頁）`], { fc: COLOR.soft });
  const HEAD = 4;
  g.add(['', '預算', '1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月', '合計', '結餘'], { bg: COLOR.head, fc: COLOR.gold, bold: true });
  g.add(['標記', ''].concat(m.labels, ['', '']), { fc: COLOR.soft, italic: true, nf: '@' });
  g.add(['每月合計', ''].concat(m.months.map(blank0_), [Math.round(m.total), '']), { bold: true, bg: COLOR.group });
  const bucketRow = (label, key, budget, byMonth, ink) => {   // byMonth：每個月各自的預算（年度項目沒有）
    const tot = m.buckets[key].reduce((s, v) => s + v, 0);
    const rem = byMonth ? byMonth.reduce((s, v, i) => s + (done(i) ? v : 0), 0) - tot : budget - tot;
    const fcAt = {}; fcAt[0] = ink; fcAt[W - 1] = remFc(rem);
    if (byMonth) m.buckets[key].forEach((v, i) => { if (v > byMonth[i] && done(i)) fcAt[i + 2] = COLOR.over; });
    g.add([label, budget].concat(m.buckets[key].map(blank0_), [Math.round(tot), Math.round(rem)]), { fcAt, nfAt: { 15: NF_REM } });
  };
  bucketRow('　固定（每月）', 'fixed', m.fixedMonthly, m.fixedByMonth, COLOR.fixedInk);
  bucketRow('　彈性（每月額度）', 'flex', m.flexMonthly, m.months.map(() => m.flexMonthly), COLOR.flexInk);
  bucketRow('　年度（一整年）', 'annual', m.annualBudget, null, COLOR.annualInk);

  m.sections.forEach((sec) => {
    g.add([]);
    g.add([sec.title, sec.budgetLabel], { bold: true, bg: COLOR.section });
    sec.groups.forEach((grp) => {
      const sumM = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; let sumT = 0; let sumB = 0;
      grp.rows.forEach((r) => { r.months.forEach((v, i) => { sumM[i] += v; }); sumT += r.total; sumB += r.budget; });
      const gRem = sec.kind === 'monthly' ? sumB * m.elapsed - sumT : sec.kind === 'annual' ? sumB - sumT : '';
      g.add([grp.name, sec.kind === 'other' ? '' : sumB].concat(sumM.map(blank0_), [Math.round(sumT), gRem === '' ? '' : Math.round(gRem)]),
        { bold: true, bg: COLOR.group, fcAt: { 15: gRem === '' ? COLOR.ink : remFc(gRem) }, nfAt: { 15: NF_REM } });
      grp.rows.forEach((r) => {
        const rem = sec.kind === 'monthly' ? r.budget * m.elapsed - r.total : sec.kind === 'annual' ? r.budget - r.total : '';
        const fcAt = { 15: rem === '' ? COLOR.ink : remFc(rem) };
        if (sec.kind === 'monthly' && r.budget > 0) r.months.forEach((v, i) => { if (v > r.budget && done(i)) fcAt[i + 2] = COLOR.over; });
        g.add([`　${r.name}`, sec.kind === 'other' ? '' : r.budget].concat(r.months.map(blank0_), [Math.round(r.total), rem === '' ? '' : Math.round(rem)]), { fcAt, nfAt: { 15: NF_REM } });
      });
    });
  });

  g.add([]);
  g.add([`單筆 ${comma_(CFG.bigItem)} 以上`, '金額', '日期', '', '備註・群組・記帳人'], { bold: true, bg: COLOR.section });
  if (!m.big.length) g.add(['　（沒有）'], { fc: COLOR.mute });
  m.big.forEach((t) => g.add([`　${t.category}`, Math.round(t.amount), t.date.slice(5).replace('-', '/'), '', `${t.note || '（沒有備註）'}・${t.group}${t.payer ? `・${t.payer}` : ''}${t.source === '補記' ? '（補記）' : ''}`], { nfAt: { 2: '@' } }));
  g.write(sh);

  // 右邊：每月三桶的小表＋堆疊長條圖
  const tbl = [['月', '固定', '彈性', '年度']];
  for (let i = 0; i < 12; i++) tbl.push([`${i + 1}月`, Math.round(m.buckets.fixed[i]), Math.round(m.buckets.flex[i]), Math.round(m.buckets.annual[i])]);
  const tr = sh.getRange(HEAD, 18, 13, 4);
  tr.setValues(tbl); tr.setNumberFormat('#,##0'); tr.setFontColor(COLOR.ink);
  const th = sh.getRange(HEAD, 18, 1, 4); th.setBackground(COLOR.head); th.setFontColor(COLOR.gold); th.setFontWeight('bold');
  const chart = sh.newChart().setChartType(Charts.ChartType.COLUMN)
    .addRange(sh.getRange(HEAD, 18, 13, 4)).setNumHeaders(1)
    .setPosition(HEAD + 14, 18, 0, 0)
    .setOption('title', `${m.year} 每月花費`).setOption('isStacked', true)
    .setOption('colors', [COLOR.fixed, COLOR.flex, COLOR.annual]).setOption('legend', { position: 'bottom' })
    .setOption('width', 560).setOption('height', 320)
    .build();
  sh.insertChart(chart);

  sh.getRange(1, 1).setFontSize(15);
  sh.getRange(HEAD, 1, 1, W).setHorizontalAlignment('center');
  sh.setFrozenRows(HEAD); sh.setFrozenColumns(1);
  sh.setColumnWidth(1, 170); sh.setColumnWidth(2, 84); sh.setColumnWidths(3, 12, 64); sh.setColumnWidth(15, 88); sh.setColumnWidth(16, 88);
  sh.setColumnWidth(17, 24); sh.setColumnWidths(18, 4, 64);
  sh.setTabColor(COLOR.annual);
}

function renderLedger_(sh, m, stamp) {
  const W = 9;
  const g = grid_(W);
  const total = m.ledger.reduce((s, t) => s + t.amount, 0);
  g.add([`${m.year} 年明細`], { bold: true });
  g.add([`共 ${m.ledger.length} 筆・合計 ${money_(total)}・最後更新 ${stamp}・點標題列的篩選圖示可以只看某個分類、某個人或某個月`], { fc: COLOR.soft });
  const HEAD = 3;
  g.add(['日期', '月', '記帳人', '歸類', '群組', '分類', '備註', '金額', '來源'], { bg: COLOR.head, fc: COLOR.gold, bold: true });
  m.ledger.forEach((t) => g.add([t.date, `${Number(t.date.slice(5, 7))}月`, t.payer, t.bucket, t.group, t.category, t.note, Math.round(t.amount), t.source],
    { nfAt: { 0: '@', 1: '@', 6: '@' }, bg: t.source === '補記' ? COLOR.group : null }));
  g.write(sh);
  sh.getRange(1, 1).setFontSize(15);
  sh.getRange(HEAD, 1, Math.max(1, m.ledger.length + 1), W).createFilter();
  sh.setFrozenRows(HEAD);
  sh.setColumnWidth(1, 96); sh.setColumnWidth(2, 48); sh.setColumnWidth(3, 60); sh.setColumnWidth(4, 52); sh.setColumnWidth(5, 120); sh.setColumnWidth(6, 110); sh.setColumnWidth(7, 240); sh.setColumnWidth(8, 84); sh.setColumnWidth(9, 52);
  sh.setTabColor(COLOR.flex);
}

// 「筆記」分頁：沒有就建立（每年 12 列：年、月、標記、檢討）；有就只補上缺的年份，不動你寫的內容
function readNotes_(ss, years) {
  let sh = ss.getSheetByName(NOTES_SHEET);
  if (!sh) {
    sh = ss.insertSheet(NOTES_SHEET, ss.getSheets().length);
    sh.getRange(1, 1, 3, 4).setValues([
      ['筆記（這張表不會被自動更新覆蓋）', '', '', ''],
      ['「標記」會顯示在盤點表每月合計的上方，例如：過年、稅務、福岡。', '', '', ''],
      ['年', '月', '標記', '檢討／備註'],
    ]);
    sh.getRange(1, 1).setFontWeight('bold'); sh.getRange(1, 1).setFontSize(15); sh.getRange(2, 1).setFontColor(COLOR.soft);
    const h = sh.getRange(3, 1, 1, 4); h.setBackground(COLOR.head); h.setFontColor(COLOR.gold); h.setFontWeight('bold');
    sh.setFrozenRows(3); sh.setColumnWidth(1, 60); sh.setColumnWidth(2, 48); sh.setColumnWidth(3, 140); sh.setColumnWidth(4, 420);
    sh.setTabColor(COLOR.fixed);
  }
  const last = sh.getLastRow();
  const vals = last > 3 ? sh.getRange(4, 1, last - 3, 3).getValues() : [];
  const out = {}; const have = {};
  vals.forEach((r) => {
    const y = Number(r[0]); const mo = Number(r[1]);
    if (y) have[y] = true;
    if (y && mo && String(r[2]).trim()) out[`${y}-${mo}`] = String(r[2]).trim();
  });
  const add = [];
  years.slice().sort().forEach((y) => { if (!have[y]) for (let mo = 1; mo <= 12; mo++) add.push([y, mo, '', '']); });
  if (add.length) {
    const r = sh.getRange(Math.max(last, 3) + 1, 1, add.length, 4);
    r.setValues(add);
    sh.getRange(Math.max(last, 3) + 1, 1, add.length, 2).setNumberFormat('0');
  }
  return out;
}

// 「補記」分頁：沒有就建立；每次更新時讀出來，併進對應年份的盤點與明細。
// 日期可以只填到月（2026-06）；類型填「月度」或「年度」（空白當年度）；記帳人可以空白。
function readExtras_(ss) {
  let sh = ss.getSheetByName(EXTRA_SHEET);
  if (!sh) {
    sh = ss.insertSheet(EXTRA_SHEET, ss.getSheets().length);
    sh.getRange(1, 1, 1, 1).setValues([['補記（App 裡沒有、但要算進盤點的支出；這張表不會被自動更新覆蓋）']]);
    sh.getRange(3, 1, 1, 7).setValues([['日期', '類型', '群組', '分類', '備註', '金額', '記帳人']]);
    sh.getRange(1, 1).setFontWeight('bold'); sh.getRange(1, 1).setFontSize(15);
    const h = sh.getRange(3, 1, 1, 7); h.setBackground(COLOR.head); h.setFontColor(COLOR.gold); h.setFontWeight('bold');
    sh.setFrozenRows(3);
    sh.setColumnWidth(1, 96); sh.setColumnWidth(2, 52); sh.setColumnWidth(3, 110); sh.setColumnWidth(4, 110); sh.setColumnWidth(5, 300); sh.setColumnWidth(6, 84); sh.setColumnWidth(7, 60);
    sh.setTabColor(COLOR.annual);
  }
  const tz = ss.getSpreadsheetTimeZone();
  const last = sh.getLastRow();
  const vals = last > 3 ? sh.getRange(4, 1, last - 3, 7).getValues() : [];
  const out = []; const skipped = [];
  vals.forEach((r, i) => {
    if (r.every((v) => String(v).trim() === '')) return;
    let date = '';
    if (Object.prototype.toString.call(r[0]) === '[object Date]') date = Utilities.formatDate(r[0], tz, 'yyyy-MM-dd');      // 試算表的日期格子
    else { const mt = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?/.exec(String(r[0]).trim()); if (mt) date = `${mt[1]}-${('0' + mt[2]).slice(-2)}-${('0' + (mt[3] || '1')).slice(-2)}`; }
    const amount = typeof r[5] === 'number' ? r[5] : Number(String(r[5]).replace(/[,$\s]/g, ''));
    const month = Number(date.slice(5, 7));
    if (!date || !(month >= 1 && month <= 12) || !Number.isFinite(amount) || String(r[5]).trim() === '') { skipped.push(i + 4); return; }
    out.push({ extra: true, date, type: String(r[1]).trim() === '月度' ? 'monthly' : 'annual', group: String(r[2]).trim(), category: String(r[3]).trim(), note: String(r[4]).trim(), amount, payerName: String(r[6]).trim() });
  });
  sh.getRange(2, 1, 1, 1).setValues([[skipped.length
    ? `⚠️ 第 ${skipped.join('、')} 列的日期或金額沒填好，還沒算進盤點。日期可以只填到月，例如 2026-06。`
    : '日期可以只填到月（例如 2026-06）；類型填「月度」或「年度」（空白當年度）。改完按上方選單「記帳 → 立即更新」。']]);
  sh.getRange(2, 1).setFontColor(skipped.length ? COLOR.over : COLOR.soft);
  return out;
}

function toast_(ss, msg) {
  try { ss.toast(msg, '記帳', 5); } catch (e) { /* 排程執行時沒有畫面，略過 */ }
}
