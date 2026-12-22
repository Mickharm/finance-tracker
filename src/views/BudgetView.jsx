import { useMemo, useState } from 'react';
import { lockDevice } from '../lib/lock';
import { budgetPlan, categoryUsage, isRecurringOn, monthlyAllocation } from '../lib/budget';
import { buildMemory, flexAverage, memoryTotals } from '../lib/yearMemory';
import { getTodayString } from '../lib/utils';
import { backtestClassifier, getDevicePayer, setDevicePayer, FOOD_CATEGORY } from '../lib/quickAdd';
import { getCategoryIconId } from '../lib/categoryIcons';
import { fmt, PEOPLE } from '../lib/format';
import { getGeminiKey, setGeminiKey, backtestGemini } from '../lib/gemini';
import CategoryIcon from '../components/CategoryIcon';
import { Segmented, StackTube } from '../components/glass';
import { UiIcon } from '../components/UiIcon';
import { ViewLoader } from '../components/ui';
import { AddButton, Card, Chips, Divided, Dot, Empty, Field, Hero, IconDot, MoneyInput, PersonPick, Pill, Row, Section, Sheet, SmallInput, TextInput } from '../components/v2';
import { Stats } from './BucketAnalysis';

const pctOf = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');
// 新增的分類放進這個（畫面上看不到的）底層群組；舊資料的群組維持原樣，正式版才讀得到
const NEW_GROUP = '其他';

// 設定裡的分類攤平成一層：[{ type, group, name, budget }]
const flatCats = (groups, type) => (groups || []).flatMap((g) => (g.items || []).map((i) => ({ type, group: g.name, name: i.name, budget: Number(i.budget) || 0 })));

const addCat = (groups, name, budget) => {
  const next = (groups || []).map((g) => ({ ...g, items: [...(g.items || [])] }));
  let g = next.find((x) => x.name === NEW_GROUP);
  if (!g) { g = { name: NEW_GROUP, items: [] }; next.push(g); }
  g.items.push({ name, budget: Number(budget) || 0 });
  return next;
};
// 改名時記下舊名（was），去年用舊名記的紀錄才對得到（見 lib/categoryAlias.js）
const updateCat = (groups, group, oldName, patch) => (groups || []).map((g) => (g.name !== group ? g : {
  ...g,
  items: g.items.map((i) => (i.name !== oldName ? i : { ...i, ...patch, ...(patch.name !== oldName ? { was: [...new Set([...(i.was || []), oldName])] } : {}) })),
}));
const removeCat = (groups, group, name) => (groups || [])
  .map((g) => (g.name !== group ? g : { ...g, items: g.items.filter((i) => i.name !== name) }))
  .filter((g) => g.items.length > 0);

// 一列的小字分成幾段：放不下時整段換到下一行，金額不會被切開。
// 「・」畫在每一段的前面，再把每一行的第一個藏到左邊外面，換行的地方才不會留下一個孤零零的點
const Parts = ({ items }) => (
  <span className="block overflow-hidden whitespace-normal">
    <span className="block -ml-[1em]">{items.map((x, i) => <span key={i} className="inline-block before:inline-block before:w-[1em] before:text-center before:content-['・']">{x}</span>)}</span>
  </span>
);

// 起訖月的寫法：和正在看的同一年只寫月份
const monthText = (ym, year) => `${String(ym).startsWith(`${year}-`) ? '' : `${Number(String(ym).slice(0, 4))} 年 `}${Number(String(ym).slice(5, 7))} 月`;

// 和前一年比：看今年時用去年的記憶；看明年時，前一年就是今年，直接用今年的紀錄（平均只算過完的月份）
const lastYearOf = (transactions, settings, year, thisYear) => {
  if (year === thisYear) return settings.memory ? { year: year - 1, all: settings.memory, whole: settings.memory, until: 12 } : null;
  if (year !== thisYear + 1) return null;
  const cfg = settings.byYear?.[thisYear] || settings;
  const month = getTodayString().slice(0, 7);
  const mine = transactions.filter((t) => String(t.date || '').startsWith(`${thisYear}-`));
  return { year: thisYear, all: buildMemory(mine, cfg, thisYear), whole: buildMemory(mine.filter((t) => t.date.slice(0, 7) < month), cfg, thisYear), until: Number(month.slice(5)) - 1 };
};

// 說明小字（卡片、抽屜裡）
const Note = ({ tone = 'text-slate-500', children }) => <p className={`mt-1.5 text-[13px] leading-normal font-medium ${tone}`}>{children}</p>;
const RULE = { boxShadow: 'inset 0 0.5px 0 0 var(--hair)' }; // 卡片裡的細線

// 分類抽屜（新增／修改／刪除）。名稱只在「還沒有任何紀錄」時能改，避免舊紀錄對不上
const CategorySheet = ({ initial, yearName, usedCount, existing, fixed = 0, hint, onSave, onDelete, onClose }) => {
  const annual = initial.type === 'annual';
  const [name, setName] = useState(initial.name || '');
  const [budget, setBudget] = useState(initial.budget || '');
  const isNew = !initial.name;
  const isMeal = !annual && initial.name === FOOD_CATEGORY;
  const canRename = isNew || (usedCount === 0 && !isMeal);
  const clash = name.trim() && name.trim() !== initial.name && existing.includes(name.trim());
  const flex = (Number(budget) || 0) - fixed;
  return (
    <Sheet title={isNew ? (annual ? '新增年度項目' : '新增分類') : name} onClose={onClose}
      submitDisabled={!name.trim() || clash} onSubmit={() => onSave(name.trim(), Number(budget) || 0)}
      onDelete={!isNew ? onDelete : undefined}>
      <Field label="名稱">
        <TextInput value={name} onChange={setName} disabled={!canRename} autoFocus={isNew} placeholder={annual ? '例如：車險' : '例如：寵物'} />
        {clash && <Note tone="text-red-700">已經有這個名稱了</Note>}
        {!canRename && <Note>{isMeal ? '午餐、晚餐的選項跟著這個分類，名稱不能改。' : `${yearName}已有 ${usedCount.toLocaleString()} 筆紀錄用這個分類，名稱不能改。`}</Note>}
      </Field>
      <Field label={annual ? '一年的預算' : '每月參考金額'}>
        <MoneyInput value={budget} onChange={setBudget} />
        {!annual && fixed > 0 && <Note>{flex >= 0 ? `裡面有固定支出 ${fmt(fixed)}，其餘 ${fmt(flex)} 算在彈性額度。` : `固定支出就有 ${fmt(fixed)}，比這個金額多 ${fmt(-flex)}。`}</Note>}
        {hint && <Note>{hint}</Note>}
      </Field>
      {!isNew && usedCount > 0 && <Note>刪除後，舊紀錄還會保留原本的分類名稱。</Note>}
    </Sheet>
  );
};

// 選月份（可以清空）：畫面上顯示自己的字，點下去開系統的月份選擇器
const MonthPick = ({ label, value, empty, year, onChange }) => (
  <Field label={label}>
    <div className="field field-row relative">
      <span className={`flex-1 min-w-0 truncate ${value ? 'font-semibold' : 'text-[color:var(--ink-3)]'}`}>{value ? monthText(value, year) : empty}</span>
      <input type="month" value={value || ''} aria-label={label} className="absolute inset-0 w-full !h-full opacity-0"
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* 不支援的瀏覽器點了本來就會開 */ } }}
        onChange={(e) => { if (/^(\d{4}-\d{2})?$/.test(e.target.value)) onChange(e.target.value); }} />
      {value && <button type="button" onClick={() => onChange('')} className="icon-btn relative shrink-0 -mr-2.5" aria-label={`清除${label}`}><UiIcon name="close" tight /></button>}
    </div>
  </Field>
);

// 固定支出抽屜：每月自動入帳的項目
const FixedSheet = ({ initial, year, monthlyCats, onSave, onDelete, onClose }) => {
  const [f, setF] = useState(() => {
    const base = { name: '', day: '1', payer: 'myself', active: true, ...initial };
    return { ...base, amount: initial.amount === undefined || initial.amount === '' ? '' : Number(initial.amount) };
  });
  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const catKey = f.category ? `${f.group}|${f.category}` : '';
  const backwards = !!f.from && !!f.until && f.until < f.from;
  const ok = f.name.trim() && Number(f.amount) > 0 && f.category && !backwards;
  const submit = () => {
    const { from, until, ...rest } = f; // 沒設起訖月就不留空的欄位
    onSave({ ...rest, ...(from ? { from } : {}), ...(until ? { until } : {}), id: initial.id || String(Date.now()), name: f.name.trim(), amount: Number(f.amount), day: String(Math.min(31, Math.max(1, Number(f.day) || 1))) });
  };
  return (
    <Sheet title={initial.id ? '編輯固定支出' : '新增固定支出'} onClose={onClose} submitDisabled={!ok}
      onSubmit={submit}
      onDelete={initial.id ? onDelete : undefined}>
      <Field label="名稱（也是自動入帳時的備註）">
        <TextInput value={f.name} onChange={(name) => set({ name })} autoFocus={!initial.id} placeholder="例如：房貸、電信費" />
      </Field>
      <Field label="每月金額"><MoneyInput value={f.amount} onChange={(amount) => set({ amount })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <SmallInput label="每月幾號入帳" inputMode="numeric" value={f.day} onChange={(e) => set({ day: e.target.value.replace(/[^\d]/g, '').slice(0, 2) })} suffix="號" />
        <Field label="狀態"><Segmented className="!h-[50px]" options={[[true, '啟用'], [false, '暫停']]} value={!!f.active} onChange={(active) => set({ active })} /></Field>
      </div>
      <div>
        <div className="grid grid-cols-2 gap-3">
          <MonthPick label="從幾月開始" empty="不限" year={year} value={f.from} onChange={(from) => set({ from })} />
          <MonthPick label="到幾月為止" empty="不限" year={year} value={f.until} onChange={(until) => set({ until })} />
        </div>
        {backwards && <Note tone="text-red-700">結束的月份比開始的早</Note>}
      </div>
      <Field label="記在誰名下"><PersonPick value={f.payer === 'partner' ? 'partner' : 'myself'} onChange={(payer) => set({ payer })} /></Field>
      <Field label="分類">
        <Chips options={monthlyCats.map((c) => [`${c.group}|${c.name}`, c.name])} value={catKey}
          onChange={(k) => { const c = monthlyCats.find((x) => `${x.group}|${x.name}` === k); set({ group: c.group, category: c.name }); }} />
      </Field>
    </Sheet>
  );
};

const StatLine = ({ label, children }) => (
  <div className="flex items-baseline justify-between gap-3 text-[14px] leading-normal"><span className="font-medium text-slate-500">{label}</span><span className="font-num font-semibold tabular-nums text-right">{children}</span></div>
);
// 分錯的例子：備註 → 猜的分類（實際的分類）
const Misses = ({ title, items }) => (
  <div className="pt-3 !mt-3" style={RULE}>
    <div className="eyebrow mb-1">{title}</div>
    {items.map(([text, n]) => <div key={text} className="flex items-baseline justify-between gap-3 text-[13px] leading-[1.7] font-medium text-slate-500"><span className="min-w-0 truncate">{text}</span>{n && <span className="font-num tabular-nums shrink-0">{n} 次</span>}</div>)}
  </div>
);

// AI 分類（Gemini）：金鑰只存在這支手機；可以用今年的紀錄測試準確度
const GeminiPanel = ({ transactions, settings, year }) => {
  const [key, setKey] = useState(() => getGeminiKey());
  const [draft, setDraft] = useState('');
  const [test, setTest] = useState(null); // { loading } | { error } | result
  const save = () => { const k = draft.trim(); if (!k) return; setGeminiKey(k); setKey(k); setDraft(''); setTest(null); };
  const clear = () => { setGeminiKey(''); setKey(''); setTest(null); };
  const run = async () => {
    setTest({ loading: true });
    try { setTest(await backtestGemini(transactions, settings, key, `${year}-01-01`)); } catch (e) { setTest({ error: e.message }); }
  };
  const acc = test && test.total ? test.ok / (test.total - test.unsure || 1) : null;
  return (
    <Card>
      <p className="text-[14px] leading-normal font-medium text-slate-500">備註沒記過、也猜不出分類時，請 Gemini 給一個建議。只是建議，要你點一下才會採用。</p>
      {key ? (
        <>
          <div className="mt-3.5 flex items-center gap-3">
            <IconDot icon="key" tone="emerald" />
            <span className="flex-1 min-w-0"><span className="block row-t">已設定金鑰</span><span className="block row-s font-num tabular-nums">••••{key.slice(-4)}</span></span>
            <button type="button" onClick={clear} className="btn btn-danger h-9 px-3.5 text-[14px] shrink-0">移除</button>
          </div>
          <div className="mt-3.5 pt-3.5" style={RULE}>
            {!test || test.error ? (
              <>
                {test?.error && <p className="mb-2.5 text-[14px] leading-normal font-medium text-red-700">{test.error}</p>}
                <button type="button" onClick={run} className="btn btn-glass w-full h-11 text-[15px]">測試 AI 分類（順便檢查金鑰）</button>
                <Note>拿今年猜不出分類的備註（最多 40 則）問 Gemini 一次，和你們實際選的比對。</Note>
              </>
            ) : test.loading ? <p className="flex items-center justify-center gap-2.5 h-11 text-[14px] font-medium text-slate-500" role="status">Gemini 測試中<span className="wait-dots" aria-hidden="true"><i /><i /><i /></span></p> : test.total === 0 ? (
              <p className="text-[14px] leading-normal font-medium text-slate-500">今年每一則備註都分得出來，可以之後再測。</p>
            ) : (
              <div className="space-y-2">
                <StatLine label="測試備註">{test.total} 則</StatLine>
                <StatLine label="AI 有給答案的正確率"><span className={acc >= 0.97 ? 'text-emerald-700' : 'text-amber-700'}>{pctOf(test.ok, test.total - test.unsure)}</span></StatLine>
                <StatLine label="AI 說沒把握">{test.unsure} 則</StatLine>
                {test.misses.length > 0 && <Misses title="AI 分錯的" items={test.misses.map((m) => [m])} />}
                <Note>{acc >= 0.97 ? '準確度達 97%，但仍維持「點一下才採用」。' : '準確度未達 97%，所以只當建議，不會自動填入。'}</Note>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="mt-3.5 flex items-center gap-2.5">
            <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="貼上 Gemini API 金鑰" autoComplete="off" className="field flex-1" />
            <button type="button" onClick={save} disabled={!draft.trim()} className="btn btn-glass h-12 px-5 text-[15px] shrink-0">儲存</button>
          </div>
          <div className="mt-3.5 pt-3 text-[13px] leading-normal font-medium text-slate-500" style={RULE}>到 Google AI Studio（aistudio.google.com）登入後按「Get API key」取得。金鑰只存在這支手機的瀏覽器，不會進帳本，兩支手機要各貼一次。建議在 Google 後台把金鑰限制成只能從 mickharm.github.io 使用，並設定用量上限。</div>
        </>
      )}
    </Card>
  );
};

const BucketTitle = ({ tone, children }) => <span className="flex items-center gap-2"><Dot tone={tone} />{children}</span>;
// 清單說明的最後一句，不從中間折行
const TapHint = () => <span className="inline-block">點一列改金額。</span>;

// 標題右邊：合計＋「＋」
const HeadExtra = ({ total, label, onAdd }) => (
  <span className="flex items-center gap-2 shrink-0"><Pill className="font-num tabular-nums">{total}</Pill><AddButton label={label} onClick={onAdd} /></span>
);

// 預算設定：（切年份）→ 總預算 → 彈性 → 固定 → 年度 → 每月分類 → 分類準確度 → 這支手機
// carriedFrom：這一年的設定還沒存過，畫面上是從哪一年帶過來的；loaded：這一年的設定讀到了沒
const BudgetView = ({ year, thisYear, onYearChange, loaded, carriedFrom, settings, flexMonthly, transactions, onSaveFlex, onSaveGroups, onSaveRecurring, requestDelete, requestConfirmation }) => {
  const plan = budgetPlan(settings, flexMonthly, { year });
  const [flexDraft, setFlexDraft] = useState(null);
  const [bt, setBt] = useState(null);
  const [devicePayer, setDp] = useState(getDevicePayer());
  const [sheet, setSheet] = useState(null);

  const monthlyCats = useMemo(() => flatCats(settings.monthlyGroups, 'monthly'), [settings.monthlyGroups]);
  const annualCats = useMemo(() => flatCats(settings.annualGroups, 'annual'), [settings.annualGroups]);
  const recurring = settings.recurringItems || [];

  // 這一年用了多少、前一年花了多少（都換成這一年的分類名稱再比）
  const usage = useMemo(() => categoryUsage(transactions, settings, year), [transactions, settings, year]);
  const usedOf = (c) => usage.get(`${c.type}|${c.name}`) || { n: 0, sum: 0 };
  const last = useMemo(() => lastYearOf(transactions, settings, year, thisYear), [transactions, settings, year, thisYear]);
  const lastSums = useMemo(() => (last ? { all: memoryTotals(last.all, settings), whole: memoryTotals(last.whole, settings) } : null), [last, settings]);
  const lastSpent = (c) => lastSums?.all.get(`${c.type}|${c.name}`)?.sum || 0;
  const lastMonthly = (c) => (last?.whole.months ? (lastSums.whole.get(`${c.type}|${c.name}`)?.sum || 0) / last.whole.months : 0);
  const lastFlex = last ? flexAverage(last.whole) : null;
  const thisName = year === thisYear ? '今年' : `${year} 年`;
  const lastName = year === thisYear ? '去年' : `${year - 1} 年`;

  const allocation = useMemo(() => monthlyAllocation(settings), [settings]);
  const fixedIn = (c) => allocation.rows.find((r) => r.category === c.name)?.fixed || 0;
  const flexGap = allocation.flex - plan.flex;

  const changeYear = (y) => { setFlexDraft(null); setBt(null); setSheet(null); onYearChange(y); };

  const saveFlex = () => {
    const n = Number(String(flexDraft).replace(/,/g, ''));
    if (Number.isFinite(n) && n > 0) onSaveFlex(Math.round(n));
    setFlexDraft(null);
  };

  const groupsOf = (type) => (type === 'annual' ? settings.annualGroups : settings.monthlyGroups);
  const saveCat = (c, name, budget) => {
    const groups = groupsOf(c.type);
    onSaveGroups(c.name ? updateCat(groups, c.group, c.name, { name, budget }) : addCat(groups, name, budget), c.type);
    setSheet(null);
  };
  const deleteCat = (c) => {
    setSheet(null);
    requestDelete(`刪除「${c.name}」這個分類？`, () => onSaveGroups(removeCat(groupsOf(c.type), c.group, c.name), c.type));
  };
  const saveFixed = (item) => {
    onSaveRecurring(recurring.some((r) => r.id === item.id) ? recurring.map((r) => (r.id === item.id ? item : r)) : [...recurring, item]);
    setSheet(null);
  };
  const deleteFixed = (item) => {
    setSheet(null);
    requestDelete(`刪除固定支出「${item.name}」？之後不會再自動入帳。`, () => onSaveRecurring(recurring.filter((r) => r.id !== item.id)));
  };
  const fixedNote = (i) => [
    `每月 ${i.day || 1} 號`, i.category, PEOPLE[i.payer === 'partner' ? 'partner' : 'myself'].name,
    ...(i.from ? [`${monthText(i.from, year)}起`] : []), ...(i.until ? [`到 ${monthText(i.until, year)}`] : []), ...(i.active ? [] : ['暫停中']),
  ];

  const parts = [
    { key: 'fixed', label: plan.ranged ? '固定（全年）' : '固定 × 12', value: plan.fixedYear, tone: 'indigo' },
    { key: 'flex', label: '彈性 × 12', value: plan.flex * 12, tone: 'emerald' },
    { key: 'annual', label: '年度', value: plan.annual, tone: 'amber' },
  ];
  const yearOptions = [...new Set([Math.min(year, thisYear), thisYear, thisYear + 1])].map((y) => [y, `${y} 年`]);

  return (
    <div className="space-y-6 stagger">
      <div className="space-y-4">
        <Segmented float label="看哪一年的預算" options={yearOptions} value={year} onChange={changeYear} />
        {!loaded ? <ViewLoader label={`正在讀取 ${year} 年的設定`} /> : (
          <Hero label={`${year} 年總預算`} amount={plan.yearTotal} id="budget-year"
            sub={carriedFrom && (year > thisYear ? `從 ${carriedFrom} 年帶過來，儲存後才會生效。改任何一項，都會把整份存成 ${year} 年的設定。` : `從 ${carriedFrom} 年帶過來，連上網路後會自動存好。`)}>
            <StackTube parts={parts} />
            <Stats items={parts.map((p) => ({ label: p.label, tone: p.tone, value: fmt(p.value) }))} />
          </Hero>
        )}
      </div>

      {loaded && (
      <>
      <Section title={<BucketTitle tone="emerald">彈性（每月）</BucketTitle>}>
        <Card tint="tint-emerald">
          <p className="text-[13px] leading-normal font-medium text-slate-500">吃飯、交通、購物等日常花費共用一個額度。</p>
          <div className="flex items-center gap-2.5 mt-2.5">
            <label className="field field-row field-big flex-1">
              <span className="font-num text-[20px] font-semibold text-slate-500">$</span>
              <input inputMode="numeric" value={flexDraft ?? plan.flex.toLocaleString()} aria-label="彈性每月額度"
                onChange={(e) => { const d = e.target.value.replace(/[^\d]/g, ''); setFlexDraft(d ? Number(d).toLocaleString() : ''); }}
                className="font-num !text-[34px] font-bold tracking-tight tabular-nums" />
            </label>
            {flexDraft !== null && <button type="button" onClick={saveFlex} className="btn btn-glass h-[52px] px-5 text-[16px] shrink-0">儲存</button>}
          </div>
          {lastFlex !== null && <p className="mt-2.5 text-[13px] leading-normal font-medium text-slate-500">{last.year} 年平均每月 <span className="font-num font-semibold">{fmt(lastFlex)}</span>{last.until < 12 ? `（1 到 ${last.until} 月）` : ''}</p>}
        </Card>
      </Section>

      <Section title={<BucketTitle tone="indigo">固定（每月）</BucketTitle>} extra={<HeadExtra total={fmt(plan.fixed)} label="新增固定支出" onAdd={() => setSheet({ kind: 'fixed', initial: {} })} />}>
        <Divided foot="每月自動入帳，金額就是預算。暫停的不算進預算。">
          {recurring.length === 0 && <Empty small bare>還沒有固定支出</Empty>}
          {recurring.map((i) => {
            const on = isRecurringOn(i, plan.ym);
            return (
              <Row key={i.id || i.name} muted={!on} title={String(i.name).trim()} sub={<Parts items={fixedNote(i)} />} right={fmt(Number(i.amount) || 0)}
                left={<span className={on ? '' : 'opacity-50'}><IconDot art={`cat-${getCategoryIconId(i.category, i.group, 'monthly')}`} tone="indigo" /></span>}
                onClick={() => setSheet({ kind: 'fixed', initial: i })} />
            );
          })}
        </Divided>
      </Section>

      <Section title={<BucketTitle tone="amber">年度</BucketTitle>} extra={<HeadExtra total={fmt(plan.annual)} label="新增年度項目" onAdd={() => setSheet({ kind: 'cat', initial: { type: 'annual' } })} />}>
        <Divided foot={<>一年一次或不定期的支出，不算進每個月的進度。<TapHint /></>}>
          {annualCats.length === 0 && <Empty small bare>還沒有年度項目</Empty>}
          {annualCats.map((c) => {
            const used = usedOf(c).sum;
            const before = lastSpent(c);
            const spent = [
              ...(before ? [`${lastName} ${fmt(before)}`] : []),
              ...(year > thisYear ? [] : [used ? `${thisName}${before ? '' : '已用'} ${fmt(used)}` : year < thisYear ? `${thisName}沒有用到` : '今年還沒用到']),
            ];
            return (
              <Row key={`${c.group}|${c.name}`} left={<CategoryIcon category={c.name} group={c.group} type="annual" />} title={c.name}
                sub={<Parts items={spent.length ? spent : [`${lastName}沒有紀錄`]} />} right={fmt(c.budget)}
                rightSub={used > c.budget * 1.005 && <span className="text-red-700">超支 {fmt(used - c.budget)}</span>}
                onClick={() => setSheet({ kind: 'cat', initial: c })} />
            );
          })}
        </Divided>
      </Section>

      <Section title="每月分類" extra={<HeadExtra total={`彈性合計 ${fmt(allocation.flex)}`} label="新增分類" onAdd={() => setSheet({ kind: 'cat', initial: { type: 'monthly' } })} />}>
        <Divided foot={<>右邊是一個月的參考金額（含固定支出），只用來分配彈性額度，不會各自算超支。<TapHint /></>}>
          {allocation.flex > 0 && flexGap !== 0 && (
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0 text-[13px] leading-snug font-medium text-slate-500">彈性合計比每月額度{flexGap > 0 ? '多' : '少'} <span className="font-num font-bold text-slate-900 whitespace-nowrap">{fmt(Math.abs(flexGap))}</span></span>
              <button type="button" onClick={() => onSaveFlex(Math.round(allocation.flex))} className="btn btn-glass h-9 px-3.5 text-[14px] shrink-0">額度改成 {fmt(allocation.flex)}</button>
            </div>
          )}
          {monthlyCats.length === 0 && <Empty small bare>還沒有每月分類</Empty>}
          {monthlyCats.map((c) => {
            const spent = [
              ...(year <= thisYear ? [`${thisName} ${usedOf(c).n.toLocaleString()} 筆`] : []),
              ...(lastMonthly(c) ? [`${lastName}每月 ${fmt(lastMonthly(c))}`] : []),
            ];
            return (
              <Row key={`${c.group}|${c.name}`} left={<CategoryIcon category={c.name} group={c.group} type="monthly" />} title={c.name}
                sub={<Parts items={spent.length ? spent : [`${lastName}沒有紀錄`]} />} right={c.budget ? fmt(c.budget) : <span className="text-slate-500">未設定</span>}
                rightSub={fixedIn(c) > 0 && (fixedIn(c) >= c.budget ? '固定支出' : `含固定 ${fmt(fixedIn(c))}`)}
                onClick={() => setSheet({ kind: 'cat', initial: c })} />
            );
          })}
        </Divided>
      </Section>

      {/* 下面這幾項和年份無關，只在看今年時顯示 */}
      {year === thisYear && (
      <>
      <Section title="自動分類準確度">
        <Card>
          <p className="text-[14px] leading-normal font-medium text-slate-500">拿今年每一筆有備註的紀錄，假裝還沒記過它，看自動分類會選什麼，再和你們實際選的比對。</p>
          {!bt ? (
            <button type="button" onClick={() => setBt(backtestClassifier(transactions, settings, `${year}-01-01`))} className="btn btn-glass mt-3.5 w-full h-11 text-[15px]">測一次準確度</button>
          ) : (
            <div className="mt-3.5 pt-3.5 space-y-2 fade-up" style={RULE}>
              <StatLine label="測了幾筆">{bt.total.toLocaleString()}</StatLine>
              <StatLine label="記過同樣的備註">{pctOf(bt.rule, bt.total)}・正確 <span className={bt.rule && bt.ruleOk / bt.rule >= 0.97 ? 'text-emerald-700' : 'text-red-700'}>{pctOf(bt.ruleOk, bt.rule)}</span></StatLine>
              <StatLine label="用猜的（標「？」）">{pctOf(bt.kw, bt.total)}・猜對 {pctOf(bt.kwOk, bt.kw)}</StatLine>
              <StatLine label="沒有把握，請你選">{pctOf(bt.none, bt.total)}</StatLine>
              {bt.misses.length > 0 && <Misses title="分錯最多的" items={bt.misses} />}
            </div>
          )}
        </Card>
      </Section>

      <Section title="AI 分類（Gemini）"><GeminiPanel transactions={transactions} settings={settings} year={year} /></Section>

      <Section title="這支手機是誰在記帳">
        <Card>
          <PersonPick value={devicePayer} onChange={(k) => { setDevicePayer(k); setDp(k); }} />
          {/* 開啟保護（lib/lock.js）：這台裝置解鎖過就不再問密碼；手機要借人或換人用時可以鎖回去 */}
          <button type="button" onClick={() => requestConfirmation({ title: '鎖上這支手機？', message: '鎖上之後，下次打開要重新選人並輸入密碼。', confirmText: '鎖上', onConfirm: () => { lockDevice(); window.location.reload(); } })}
            className="btn btn-glass w-full h-11 mt-3.5 text-[15px]"><UiIcon name="lock" tight />鎖上這支手機</button>
        </Card>
      </Section>
      </>
      )}
      </>
      )}

      {sheet?.kind === 'cat' && (
        <CategorySheet key={`${sheet.initial.type}|${sheet.initial.group}|${sheet.initial.name}`} initial={sheet.initial} yearName={thisName} usedCount={sheet.initial.name ? usedOf(sheet.initial).n : 0}
          existing={(sheet.initial.type === 'annual' ? annualCats : monthlyCats).map((c) => c.name)}
          fixed={sheet.initial.type === 'monthly' && sheet.initial.name ? fixedIn(sheet.initial) : 0}
          hint={!last || !sheet.initial.name ? null : sheet.initial.type === 'annual' ? (lastSpent(sheet.initial) ? `${last.year} 年花了 ${fmt(lastSpent(sheet.initial))}。` : null) : (lastMonthly(sheet.initial) ? `${last.year} 年平均每月 ${fmt(lastMonthly(sheet.initial))}。` : null)}
          onSave={(name, budget) => saveCat(sheet.initial, name, budget)} onDelete={() => deleteCat(sheet.initial)} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'fixed' && (
        <FixedSheet key={sheet.initial.id || 'new'} initial={sheet.initial} year={year} monthlyCats={monthlyCats}
          onSave={saveFixed} onDelete={() => deleteFixed(sheet.initial)} onClose={() => setSheet(null)} />
      )}
    </div>
  );
};

export default BudgetView;
