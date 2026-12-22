import { useEffect, useMemo, useRef, useState } from 'react';
import CategoryIcon from '../components/CategoryIcon';
import { UiIcon } from '../components/UiIcon';
import { Money, StackTube, Tube } from '../components/glass';
import { Card, Divided, Dot, Empty, PersonDot, Pill, Section, YearSwitch } from '../components/v2';
import { makeFixedMatcher, budgetPlan, yearByMonth, bucketOf } from '../lib/budget';
import { PEOPLE } from '../lib/format';
import { TxRow } from './LedgerView';

const fmt = (n) => `$${Math.round(n).toLocaleString()}`;
const k = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(Math.round(n)));
const amountOf = (t) => Number(t.amount) || 0;
const sumOf = (list) => list.reduce((s, t) => s + amountOf(t), 0);
const monthOf = (t) => Number(String(t.date).slice(5, 7)) - 1;
const catKeyOf = (t) => `${t.type}|${t.category}`;
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const BUCKETS = [
  { key: 'fixed', label: '固定', tone: 'indigo' },
  { key: 'flex', label: '彈性', tone: 'emerald' },
  { key: 'annual', label: '年度', tone: 'amber' },
];
const TONE_OF = { fixed: 'indigo', flex: 'emerald', annual: 'amber' };
const PAGE = 40; // 搜尋結果一次顯示幾筆
const budgetLine = (dir) => `repeating-linear-gradient(${dir}, var(--ink-2) 0 4px, transparent 4px 6px)`; // 圖上的預算虛線

// 把命中的字包成 <mark>，一眼看出是哪裡對上的
const highlight = (text, query) => {
  const src = String(text ?? '');
  if (!query) return src;
  const lower = src.toLowerCase();
  const needle = query.toLowerCase();
  if (!lower.includes(needle)) return src;
  const parts = [];
  let cursor = 0;
  let key = 0;
  for (let idx = lower.indexOf(needle, cursor); idx !== -1; idx = lower.indexOf(needle, cursor)) {
    if (idx > cursor) parts.push(src.slice(cursor, idx));
    parts.push(<mark key={key++} className="search-hit">{src.slice(idx, idx + needle.length)}</mark>);
    cursor = idx + needle.length;
  }
  if (cursor < src.length) parts.push(src.slice(cursor));
  return parts;
};

// 三格並排的數字：（圓點）小標＋18 的數字；只要有一格太長，三格一起縮小。預算設定也用
export const Stats = ({ items }) => {
  const long = items.some((i) => i.value.length > 9);
  return (
    <div className="grid grid-cols-3 gap-2 mt-4">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <div className="flex items-center gap-1.5 text-[12px] leading-tight font-semibold text-slate-500">{i.tone && <Dot tone={i.tone} />}{i.label}</div>
          <div className={`mt-1 font-num leading-tight font-bold tabular-nums whitespace-nowrap ${long ? 'text-[clamp(13px,4vw,15px)]' : 'text-[clamp(15px,4.8vw,18px)]'}`}>{i.value}</div>
        </div>
      ))}
    </div>
  );
};

// 分析（支出）：每月三色長條（點月份篩選）、兩人比例、分類排行。
// 最上面可以搜尋：打字（名稱、分類、金額）或點一個分類，整頁的圖表都只算符合的紀錄，最下面列出每一筆。
const BucketAnalysis = ({ transactions, settings, flexMonthly, onRequestHistory, onEdit }) => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [selMonth, setSelMonth] = useState(null);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState(null); // 選中的分類：`${type}|${category}`
  const [shown, setShown] = useState(PAGE);
  const isFixed = useMemo(() => makeFixedMatcher(settings), [settings]);
  // 每月預算用「正在看的那一年」的設定與額度；那一年沒有存過設定時才用手上這份
  const plan = budgetPlan(settings.byYear?.[year] || settings, settings.flexByYear?.[year] ?? flexMonthly, { year, month: selMonth });

  const yearAll = useMemo(() => transactions.filter((t) => String(t.date || '').startsWith(`${year}-`)), [transactions, year]);

  // 這一年用過的分類（給上方的分類小籤），花最多的排前面
  const catList = useMemo(() => {
    const m = new Map();
    for (const t of yearAll) {
      const key = catKeyOf(t);
      const e = m.get(key) || { key, type: t.type, group: t.group, category: t.category, sum: 0 };
      e.sum += amountOf(t);
      m.set(key, e);
    }
    return [...m.values()].sort((a, b) => b.sum - a.sum);
  }, [yearAll]);
  const catObj = cat ? catList.find((c) => c.key === cat) || null : null;

  // ── 搜尋：範圍＝上方選的年份。純數字同時比對金額；帶 - 或 / 才比對日期
  const trimmed = query.trim();
  const searching = !!trimmed || !!catObj;
  const matched = useMemo(() => {
    if (!trimmed && !catObj) return yearAll;
    const needle = trimmed.toLowerCase();
    const isAmountQuery = /^[\d.,$\s]+$/.test(trimmed);
    const digits = trimmed.replace(/[^\d]/g, '');
    const matchDate = /[-/]/.test(trimmed);
    const hits = [];
    for (const t of yearAll) {
      if (catObj && catKeyOf(t) !== catObj.key) continue;
      let exact = false;
      if (trimmed) {
        const amountStr = String(Math.round(amountOf(t)));
        const amountHit = isAmountQuery && digits.length > 0 && amountStr.includes(digits);
        const date = String(t.date || '');
        const text = `${t.category || ''} ${t.note || ''}${matchDate ? ` ${date} ${date.replace(/-/g, '/')} ${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : ''}`.toLowerCase();
        if (!amountHit && !text.includes(needle)) continue;
        exact = amountHit && amountStr === digits;
      }
      hits.push({ t, exact });
    }
    // 金額完全相符的排最前面，其餘依日期由新到舊
    return hits
      .sort((a, b) => (a.exact !== b.exact ? (a.exact ? -1 : 1) : String(b.t.date || '').localeCompare(String(a.t.date || ''))))
      .map((h) => h.t);
  }, [yearAll, trimmed, catObj]);

  const months = useMemo(() => yearByMonth(matched, year, isFixed), [matched, year, isFixed]);
  // 每個月的預算（固定＋彈性）。固定支出可能年中才開始或結束，所以線是一階一階的：每一階＝從第幾個月起、連續幾個月、多少錢
  const steps = plan.fixedByMonth.reduce((list, fixed, i) => {
    const prev = list[list.length - 1]; const sum = fixed + plan.flex;
    if (prev && prev.sum === sum) prev.n++; else list.push({ i, n: 1, sum });
    return list;
  }, []);
  const max = Math.max(1, ...months.map((m) => m.fixed + m.flex + m.annual), ...(searching ? [] : steps.map((s) => s.sum)));
  const budgetText = selMonth !== null ? [k(plan.fixed + plan.flex)] : steps.length === 1 ? [k(steps[0].sum)] : steps.map((s) => `${s.i + 1} 月${s.n > 1 ? '起' : ''} ${k(s.sum)}`);

  // 目前範圍內的紀錄（全年，或點了某個月）
  const scopeTx = useMemo(() => (selMonth === null ? matched : matched.filter((t) => monthOf(t) === selMonth)), [matched, selMonth]);
  const people = useMemo(() => {
    const r = { myself: { sum: 0, n: 0 }, partner: { sum: 0, n: 0 } };
    for (const t of scopeTx) { const p = t.payer === 'partner' ? 'partner' : 'myself'; r[p].sum += amountOf(t); r[p].n++; }
    return r;
  }, [scopeTx]);
  const peopleTotal = people.myself.sum + people.partner.sum;
  const cats = useMemo(() => {
    const m = new Map();
    for (const t of scopeTx) {
      const key = catKeyOf(t);
      const e = m.get(key) || { key, type: t.type, group: t.group, category: t.category, sum: 0, n: 0, bucket: bucketOf(t, isFixed) };
      e.sum += amountOf(t); e.n++;
      m.set(key, e);
    }
    return [...m.values()].sort((a, b) => b.sum - a.sum).slice(0, 8);
  }, [scopeTx, isFixed]);
  const catMax = Math.max(1, ...cats.map((c) => c.sum));
  const scopeLabel = selMonth === null ? `${year} 年` : `${year} 年 ${selMonth + 1} 月`;
  const scope = selMonth === null
    ? months.reduce((a, m) => ({ fixed: a.fixed + m.fixed, flex: a.flex + m.flex, annual: a.annual + m.annual }), { fixed: 0, flex: 0, annual: 0 })
    : months[selMonth];
  const scopeTotal = scope.fixed + scope.flex + scope.annual;
  // 搜尋時：佔同一段期間全部支出的比例
  const scopeAllTotal = sumOf(selMonth === null ? yearAll : yearAll.filter((t) => monthOf(t) === selMonth));
  const share = scopeAllTotal > 0 ? (scopeTotal / scopeAllTotal) * 100 : 0;
  const biggest = scopeTx.reduce((mx, t) => Math.max(mx, amountOf(t)), 0);

  const go = (d) => { const ny = year + d; setYear(ny); setSelMonth(null); setShown(PAGE); onRequestHistory && onRequestHistory(ny); };
  const changeQuery = (v) => { setQuery(v); setShown(PAGE); };
  const pickCat = (key) => { setCat(key === cat ? null : key); setShown(PAGE); };
  const pickMonth = (i) => { setSelMonth(selMonth === i ? null : i); setShown(PAGE); };
  const clearSearch = () => { setQuery(''); setCat(null); setShown(PAGE); };

  // 選了分類（可能是從下面的排行點的）：回到上面，選中的那顆籤捲到看得見的地方
  const chipsRef = useRef(null);
  useEffect(() => {
    if (cat) chipsRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center', inline: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [cat]);

  return (
    <div className="space-y-6 stagger">
      {/* ── 搜尋：打字，或點一個分類 */}
      <div>
        <div className="relative">
          <UiIcon name="search" tight className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500" />
          <input value={query} onChange={(e) => changeQuery(e.target.value)} placeholder={`搜尋 ${year} 年：名稱、分類、金額`} enterKeyHint="search"
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} className="field !pl-11 !pr-11 text-ellipsis" aria-label="搜尋支出" />
          {query && <button type="button" onClick={() => changeQuery('')} className="icon-btn absolute right-1.5 top-[7px]" aria-label="清除文字"><UiIcon name="close" tight /></button>}
        </div>
        {catList.length > 0 && (
          <div ref={chipsRef} className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 pt-3 pb-3 -mb-3" role="group" aria-label="依分類篩選">
            <button type="button" onClick={() => pickCat(cat)} aria-pressed={!catObj} className="chip chip-lg shrink-0">全部分類</button>
            {catList.map((c) => (
              <button key={c.key} type="button" onClick={() => pickCat(c.key)} aria-pressed={cat === c.key} className="chip chip-lg shrink-0">
                <CategoryIcon category={c.category} group={c.group} type={c.type} size="sm" />{c.category}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── 這一年（或點選的那個月）：右上角沒有按鈕時才放楓葉 */}
      <Card leaf={!searching && selMonth === null}>
        <div className="flex items-center justify-between gap-2 min-h-9 -mt-1">
          <div className="eyebrow min-w-0"><YearSwitch year={year} onChange={(ny) => go(ny - year)} suffix={`${selMonth === null ? ' 年' : ` 年 ${selMonth + 1} 月`}${trimmed ? '・搜尋結果' : '支出'}`} /></div>
          {searching
            ? <button type="button" onClick={clearSearch} className="btn btn-glass h-9 shrink-0 px-3.5 text-[14px]"><UiIcon name="close" tight />清除</button>
            : selMonth !== null && <button type="button" onClick={() => pickMonth(selMonth)} className="btn btn-glass h-9 shrink-0 px-3.5 text-[14px]">看全年</button>}
        </div>
        <div className="mt-1"><Money value={scopeTotal} animate id="analysis-total" className={`money-hero money-ink ${Math.round(scopeTotal).toLocaleString().length > 10 ? 'long' : ''}`} /></div>
        {searching && matched.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mt-2 text-[13px] leading-snug font-medium text-slate-500">
            {trimmed && <span className="tag tag-amber max-w-full"><span className="truncate">「{trimmed}」</span></span>}
            {catObj && <span className="tag tag-slate">{catObj.category}</span>}
            <span>佔{selMonth === null ? '全年' : '當月'}支出 <b className="font-num text-slate-900">{share.toFixed(1)}%</b></span>
          </div>
        )}

        {matched.length === 0 ? (
          <Empty bare>{searching ? `${year} 年找不到符合的支出` : `${year} 年還沒有紀錄`}</Empty>
        ) : (
          <>
            <Stats items={searching ? [
              { label: '筆數', value: scopeTx.length.toLocaleString() },
              { label: '平均每筆', value: fmt(scopeTx.length ? scopeTotal / scopeTx.length : 0) },
              { label: '最高一筆', value: fmt(biggest) },
            ] : BUCKETS.map((b) => ({ label: b.label, tone: b.tone, value: fmt(scope[b.key]) }))} />

            {/* 每月長條：點一根只看那個月 */}
            <div className="relative h-44 mt-5 grid grid-cols-12 gap-1.5">
              {months.map((m, i) => {
                const total = m.fixed + m.flex + m.annual;
                const on = selMonth === null || selMonth === i;
                return (
                  <button key={i} type="button" onClick={() => pickMonth(i)} aria-label={`${i + 1} 月 ${fmt(total)}`} aria-pressed={selMonth === i}
                    className={`h-full min-w-0 flex items-end transition-opacity duration-300 ${on ? '' : 'opacity-50'}`}>
                    {total > 0 && (
                      <span className="grow-y w-full min-h-[3px] flex flex-col-reverse gap-px overflow-hidden rounded-t-[4px]" style={{ height: `${(total / max) * 100}%`, '--i': i, transformOrigin: '50% 100%' }}>
                        {BUCKETS.filter((b) => m[b.key] > 0).map((b) => <span key={b.key} className={`vbar !rounded-none min-h-0 tone-${b.tone}`} style={{ flex: `${m[b.key]} 1 0px` }} />)}
                      </span>
                    )}
                  </button>
                );
              })}
              {/* 預算虛線：每個月一樣就是一條；年中有變就分階，中間用直的接起來 */}
              {!searching && (
                <span className="absolute inset-0 pointer-events-none" aria-hidden="true">
                  {steps.map((s, i) => {
                    const left = s.i ? `calc((100% + 6px) * ${s.i / 12} - 3px)` : 0;
                    const from = steps[i - 1]?.sum ?? s.sum;
                    return [
                      <i key={`h${s.i}`} className="absolute h-px" style={{ left, right: s.i + s.n < 12 ? `calc((100% + 6px) * ${1 - (s.i + s.n) / 12} - 3px)` : 0, bottom: `${(s.sum / max) * 100}%`, background: budgetLine('90deg') }} />,
                      from !== s.sum && <i key={`v${s.i}`} className="absolute w-px" style={{ left, bottom: `${(Math.min(from, s.sum) / max) * 100}%`, height: `${(Math.abs(s.sum - from) / max) * 100}%`, background: budgetLine('0deg') }} />,
                    ];
                  })}
                </span>
              )}
            </div>
            <div className="h-px" style={{ background: 'var(--hair)' }} />
            <div className="grid grid-cols-12 gap-1.5 mt-1.5">
              {months.map((m, i) => <span key={i} className={`font-num text-center text-[11px] leading-tight tabular-nums ${selMonth === i ? 'font-bold text-slate-900' : 'font-semibold text-slate-500'}`}>{i + 1}</span>)}
            </div>
            <div className="mt-3.5 pt-3 text-[13px] leading-normal font-medium text-slate-500" style={{ boxShadow: 'inset 0 0.5px 0 0 var(--hair)' }}>
              {!searching && (
                <div>
                  <span className="inline-block w-4 h-px align-middle mr-1.5" style={{ background: budgetLine('90deg') }} aria-hidden="true" />
                  {selMonth !== null ? `${selMonth + 1} 月` : '每月'}預算（固定＋彈性）{budgetText.map((s, i) => <span key={s} className="inline-block font-semibold">{s}{i < budgetText.length - 1 ? '、' : ''}</span>)}
                </div>
              )}
              點一根長條，只看那個月。{!searching && '年度支出集中在某個月是正常的，不代表那個月超支。'}
            </div>
          </>
        )}
      </Card>

      {scopeTx.length > 0 && (
        <Section title="兩個人" extra={<Pill>{scopeLabel}</Pill>}>
          <Card>
            <StackTube parts={[{ key: 'm', value: people.myself.sum, tone: 'blue' }, { key: 'p', value: people.partner.sum, tone: 'rose' }]} />
            <div className="grid grid-cols-2 gap-3 mt-4">
              {Object.entries(PEOPLE).map(([key, p]) => (
                <div key={key} className={`flex items-center gap-2.5 min-w-0 ${key === 'partner' ? 'flex-row-reverse text-right' : ''}`}>
                  <PersonDot owner={key} />
                  <div className="min-w-0">
                    <div className={`text-[13px] leading-tight font-bold ${p.text}`}>{p.name}・{peopleTotal ? Math.round((people[key].sum / peopleTotal) * 100) : 0}%</div>
                    <div className="font-num text-[18px] leading-tight font-bold tabular-nums whitespace-nowrap mt-0.5">{fmt(people[key].sum)}</div>
                    <div className="text-[12px] leading-tight font-medium text-slate-500 mt-0.5">{people[key].n.toLocaleString()} 筆</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3.5 pt-3 text-[13px] leading-normal font-medium text-slate-500" style={{ boxShadow: 'inset 0 0.5px 0 0 var(--hair)' }}>誰記的就算誰的。固定支出多半記在{PEOPLE.myself.name}名下。</div>
          </Card>
        </Section>
      )}

      {/* 已經選了單一分類時，排行只會有一列，就不顯示了 */}
      {!catObj && cats.length > 0 && (
        <Section title={searching ? '落在哪些分類' : '花最多的分類'} extra={<Pill>{scopeLabel}</Pill>}>
          <Card leaf className="!pb-2">
            <div className="eyebrow mb-1.5">點一個分類，整頁只看它</div>
            {cats.map((c, i) => (
              <button key={c.key} type="button" onClick={() => pickCat(c.key)} className="press w-full flex items-center gap-3 text-left py-2">
                <span className="font-num w-3 -mr-1 shrink-0 text-center text-[12px] font-semibold text-slate-500">{i + 1}</span>
                <CategoryIcon category={c.category} group={c.group} type={c.type} />
                <span className="flex-1 min-w-0">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate row-t">{highlight(c.category, trimmed)}<span className="ml-1.5 text-[12px] font-medium text-slate-500">{c.n.toLocaleString()} 筆</span></span>
                    <span className="row-n shrink-0">{fmt(c.sum)}</span>
                  </span>
                  <Tube value={c.sum} max={catMax} tone={TONE_OF[c.bucket]} height={6} className="mt-1" />
                </span>
              </button>
            ))}
          </Card>
        </Section>
      )}

      {/* ── 搜尋時：列出每一筆 */}
      {searching && matched.length > 0 && (
        <Section title="符合的紀錄" extra={<Pill>{scopeLabel}・{scopeTx.length.toLocaleString()} 筆</Pill>}>
          <Divided>
            {scopeTx.length === 0 && <Empty small bare>{selMonth + 1} 月沒有符合的紀錄</Empty>}
            {scopeTx.slice(0, shown).map((t) => {
              const d = String(t.date || '');
              return <TxRow key={t.id} t={t} bucket={bucketOf(t, isFixed)} mark={(s) => highlight(s, trimmed)} onEdit={onEdit} when={`${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} 週${WEEK[new Date(`${d}T00:00:00`).getDay()]}`} />;
            })}
            {scopeTx.length > shown && (
              <button type="button" onClick={() => setShown(shown + PAGE)} className="w-full h-12 flex items-center justify-center gap-2 text-[14px] font-semibold text-slate-700">
                再顯示 {Math.min(PAGE, scopeTx.length - shown)} 筆<UiIcon name="chevD" tight />
              </button>
            )}
          </Divided>
        </Section>
      )}
    </div>
  );
};

export default BucketAnalysis;
