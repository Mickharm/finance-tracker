import { useEffect, useMemo, useRef, useState } from 'react';
import CategoryIcon from '../components/CategoryIcon';
import { Seal } from '../components/Seal';
import { UiIcon } from '../components/UiIcon';
import { Money, Segmented } from '../components/glass';
import { Empty, GroupHead, Hero, IconDot, PersonName, Tile } from '../components/v2';
import { getTodayString, toLocalISOString } from '../lib/utils';
import { isNoSpend } from '../lib/meals';
import { budgetPlan, bucketOf, makeFixedMatcher, monthBuckets } from '../lib/budget';

const fmt = (n) => `$${Math.round(n).toLocaleString()}`;
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const BUCKET = { fixed: ['固定', 'text-indigo-700'], flex: ['彈性', 'text-emerald-700'], annual: ['年度', 'text-amber-700'] };
const amountOf = (t) => Number(t.amount) || 0;
const sumOf = (list) => list.reduce((s, t) => s + amountOf(t), 0);
const weekdayOf = (date) => `週${WEEK[new Date(`${date}T00:00:00`).getDay()]}`;

// 一筆支出（明細、分析的搜尋結果共用）：備註在上（最多兩行），下面是誰記的、分類、屬於哪一桶。
// when：右邊金額下面的日期（同一張卡裡不是同一天的時候給）；mark：把字包起來標示搜尋命中的地方；
// 給 onDelete 才有最右邊的「✕」
export const TxRow = ({ t, bucket, when, mark = (s) => s, onEdit, onDelete }) => {
  const free = isNoSpend(t);
  return (
    <div onClick={() => onEdit && onEdit(t)} className={`row cursor-pointer transition-colors active:bg-[rgba(58,46,38,.055)] ${onDelete ? '!pr-2' : ''}`}>
      {free ? <IconDot icon="minus" /> : <CategoryIcon category={t.category} group={t.group} type={t.type} note={t.note} />}
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-1.5">
          <span className="row-t line-clamp-2 [overflow-wrap:anywhere]">{mark(t.note || t.category)}</span>
          {t.together && <span className="tag tag-slate shrink-0 mt-px">一起</span>}
        </div>
        <div className="row-s flex items-center gap-2 min-w-0">
          <PersonName owner={t.payer} className="shrink-0" />
          <span className="truncate">{mark(t.category)}{bucket && <span className={`font-semibold ${BUCKET[bucket][1]}`}>・{BUCKET[bucket][0]}</span>}</span>
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className={free ? 'text-[14px] font-medium text-slate-500' : 'row-n'}>{free ? '沒花錢' : fmt(amountOf(t))}</div>
        {when && <div className="row-d">{when}</div>}
      </div>
      {onDelete && (
        <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(t.id); }} className="icon-btn shrink-0 -ml-2 !text-[rgba(58,46,38,.36)] active:!text-red-700" aria-label="刪除"><UiIcon name="close" tight /></button>
      )}
    </div>
  );
};

// 月曆的深淺：和這個月其他有花錢的日子比。平常的日子照四分位分四階（抹茶）；
// 含年度支出的日子只分兩階（山吹），排在整個月前四分之一的比較深
const shadesOf = (byDay) => {
  const days = [...byDay].map(([date, list]) => ({ date, total: sumOf(list), annual: list.some((t) => t.type === 'annual') })).filter((d) => d.total > 0);
  const plain = days.filter((d) => !d.annual);
  const rank = (pool, total) => pool.filter((d) => d.total < total).length / pool.length;      // 花得比幾成的日子多（0–1）
  return new Map(days.map((d) => [d.date, d.annual ? { y: rank(days, d.total) >= 0.75 ? 2 : 1 } : { q: Math.min(4, 1 + Math.floor(rank(plain, d.total) * 4)) }]));
};

// 已經過完的月份：彈性額度沒有超支就蓋「守住」（kept），超支的只寫超支多少（over）；超出不到 0.5% 兩個都沒有
const verdictOf = (monthTx, settings, y, m, isFixed) => {
  const quota = settings.flexByYear?.[y];
  if (!quota || !monthTx.length || new Date(y, m + 1, 1) > new Date()) return {};
  const { flex } = budgetPlan(settings.byYear?.[y] || settings, quota, { year: y, month: m });
  const spent = monthBuckets(monthTx, y, m, isFixed).flex;
  return { kept: spent <= flex, over: spent > flex * 1.005 ? spent - flex : 0 };
};

// 明細：月曆每格顯示當天金額（顏色深淺＝花多少），點一天在下面看那天的每一筆；也可切成卡片（一天一張）＋搜尋
const LedgerView = ({ transactions, settings, focusDate, onFocusConsumed, deleteTransaction, onEdit, onAddExpense, onRequestHistory }) => {
  // 每次進明細都從「這個月」開始（不跟總覽翻到的月份走）；從總覽點某天進來則跳到那天
  const [viewDate, setViewDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(null);
  const [asList, setAsList] = useState(false);
  const [query, setQuery] = useState('');
  const calendarRef = useRef(null);
  const dayRef = useRef(null);

  // 從總覽點某一天進來：跳到那天並打開當日明細
  const [prevFocus, setPrevFocus] = useState(null);
  if (focusDate !== prevFocus) {
    setPrevFocus(focusDate);
    if (focusDate) {
      const d = new Date(`${focusDate}T00:00:00`);
      setViewDate(d);
      setSelectedDay(d.getDate());
      setAsList(false);
    }
  }
  useEffect(() => { if (focusDate && onFocusConsumed) onFocusConsumed(); }, [focusDate, onFocusConsumed]);

  const isFixed = useMemo(() => makeFixedMatcher(settings), [settings]);
  const y = viewDate.getFullYear();
  const m = viewDate.getMonth();
  const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
  const monthTx = useMemo(() => transactions.filter((t) => String(t.date || '').startsWith(prefix)), [transactions, prefix]);
  const byDay = useMemo(() => {
    const map = new Map();
    for (const t of monthTx) { const k = t.date; if (!map.has(k)) map.set(k, []); map.get(k).push(t); }
    return map;
  }, [monthTx]);
  const monthTotal = sumOf(monthTx);
  const shades = useMemo(() => shadesOf(byDay), [byDay]);

  const changeMonth = (dir) => {
    const d = new Date(y, m + dir, 1);
    setViewDate(d);
    setSelectedDay(null);
    onRequestHistory && onRequestHistory(d.getFullYear());
  };

  const todayStr = getTodayString();
  const startDay = new Date(y, m, 1).getDay();
  const days = Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1);

  const verdict = verdictOf(monthTx, settings, y, m, isFixed);

  const selectedStr = selectedDay ? toLocalISOString(new Date(y, m, selectedDay)) : null;
  const selectedTx = selectedStr ? (byDay.get(selectedStr) || []) : [];
  const groupsOfDay = [
    ['lunch', '午餐', 'sun', selectedTx.filter((t) => t.meal === 'lunch')],
    ['dinner', '晚餐', 'moon', selectedTx.filter((t) => t.meal === 'dinner')],
    ['other', '其他', 'bag', selectedTx.filter((t) => t.meal !== 'lunch' && t.meal !== 'dinner')],
  ].filter(([, , , list]) => list.length);

  // 點了某一天：那天的明細接在月曆下面，常常被導覽列或舞台擋住，所以往上捲到看得見。
  // 太長就只捲到月曆貼著頁首（差一點點就整張看得完的話，星期那一列可以讓出來），月曆還在畫面上，才能接著點別天。
  // 位置用版面的座標量（offsetTop），不會受卡片進場的動畫影響
  useEffect(() => {
    if (!selectedStr) return undefined;
    const id = requestAnimationFrame(() => {
      const day = dayRef.current; const calendar = calendarRef.current; const main = day?.closest('main');
      if (!main || !calendar) return;
      const top = main.scrollTop; const end = main.scrollHeight - main.clientHeight - top;      // end：離最底下還有多少
      const bar = document.querySelector('.tabbar')?.offsetTop ?? main.clientHeight;
      const under = day.offsetTop + day.offsetHeight + 16 - top - bar;      // 被導覽列蓋住多少
      const room = calendar.offsetTop - top - parseFloat(getComputedStyle(main).paddingTop) - 20;      // 還能捲多少，月曆才不會跑到頁首後面（頁首的霧往下多蓋 20 左右）
      let move = Math.max(0, under <= room + 40 ? under : room);
      // 停在離最上面或最下面 40 以內，小人會站在卡片前面，後面的按鈕看不到也按不到；這時直接捲到底，整張卡就在小人上面
      if (Math.min(top + move, end - move) <= 48 && end <= room + 40) move = end;
      if (move > 0) main.scrollBy({ top: move, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(id);
  }, [selectedStr]);

  // 清單＋搜尋（備註、分類、金額）
  const trimmed = query.trim().toLowerCase();
  const listTx = useMemo(() => {
    if (!trimmed) return monthTx;
    const num = Number(trimmed.replace(/[$,]/g, ''));
    return transactions.filter((t) => {
      if (Number.isFinite(num) && trimmed.replace(/[$,]/g, '') !== '' && Number(t.amount) === num) return true;
      return `${t.note || ''} ${t.category || ''}`.toLowerCase().includes(trimmed);
    }).slice(0, 200);
  }, [trimmed, monthTx, transactions]);
  const listByDate = useMemo(() => {
    const map = new Map();
    for (const t of listTx) { if (!map.has(t.date)) map.set(t.date, []); map.get(t.date).push(t); }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [listTx]);

  return (
    <div className="space-y-4 stagger">
      <Hero label={`${y} 年 ${m + 1} 月支出`} amount={monthTotal} id={`ledger-${prefix}`}
        sub={<>{monthTx.length ? `${monthTx.length} 筆・有記帳 ${byDay.size} 天` : '還沒有紀錄'}{verdict.over > 0 && <span className="block mt-0.5 font-semibold text-red-700">彈性已超支 <span className="font-num">{fmt(verdict.over)}</span></span>}</>}
        seal={verdict.kept && <Seal text="守住" />}
        action={(
          <div className="flex gap-2 shrink-0">
            <button type="button" onClick={() => changeMonth(-1)} className="icon-btn btn-glass" aria-label="上個月"><UiIcon name="chevL" tight /></button>
            <button type="button" onClick={() => changeMonth(1)} className="icon-btn btn-glass" aria-label="下個月"><UiIcon name="chevR" tight /></button>
          </div>
        )} />

      <Segmented options={[[false, '月曆', 'calendar'], [true, '卡片', 'cards']]} value={asList} onChange={setAsList} label="用什麼方式看" />

      {asList ? (
        <div className="space-y-4">
          <div className="relative">
            <UiIcon name="search" tight className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋備註、分類或金額" enterKeyHint="search"
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} className="field !pl-11 !pr-11" />
            {query && <button type="button" onClick={() => setQuery('')} className="icon-btn absolute right-1.5 top-[7px]" aria-label="清除搜尋"><UiIcon name="close" tight /></button>}
          </div>
          {listTx.length === 0 && <Empty>{trimmed ? `找不到「${query.trim()}」` : `${m + 1} 月還沒有紀錄`}</Empty>}
          {trimmed && listTx.length > 0 && (
            <Tile className="flex items-center justify-between gap-3">
              <span className="min-w-0 text-[16px] leading-tight font-semibold">找到 {listTx.length} 筆{listTx.length >= 200 && <span className="block mt-1 text-[12px] font-medium text-slate-500">只列出最近 200 筆</span>}</span>
              <span className="shrink-0 flex items-baseline gap-1.5 text-[13px] font-medium text-slate-500">合計<Money value={sumOf(listTx)} className="text-[22px] leading-none text-slate-900" /></span>
            </Tile>
          )}
          {listByDate.map(([date, list]) => (
            <div key={date} className="glass-card list">
              <GroupHead title={`${date.slice(0, 4) !== String(y) ? `${date.slice(0, 4)}/` : ''}${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`} sub={weekdayOf(date)} right={fmt(sumOf(list))} />
              <div>{list.map((t) => <TxRow key={t.id} t={t} bucket={bucketOf(t, isFixed)} onEdit={onEdit} onDelete={deleteTransaction} />)}</div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div ref={calendarRef} className="glass-card px-2.5 pt-3 pb-3.5">
            <div className="grid grid-cols-7 gap-[3px]">
              {WEEK.map((d) => <span key={d} className="mb-0.5 text-center text-[12px] leading-tight font-semibold text-slate-500">{d}</span>)}
              {startDay > 0 && <span style={{ gridColumn: `span ${startDay}` }} />}
              {days.map((d) => {
                const ds = toLocalISOString(new Date(y, m, d));
                const total = sumOf(byDay.get(ds) || []);
                const shade = shades.get(ds);
                return (
                  <button key={d} type="button" onClick={() => setSelectedDay(d)} aria-pressed={selectedDay === d} aria-label={`${m + 1} 月 ${d} 日${ds === todayStr ? '，今天' : ''}${total > 0 ? `，${fmt(total)}` : ''}`}
                    data-q={shade?.q} data-y={shade?.y} className={`cal-cell ${ds === todayStr ? 'today' : ''} ${selectedDay === d ? 'sel' : ''} ${ds > todayStr ? 'later' : ''}`}>
                    <span className="font-num leading-tight">{d}</span>
                    {total > 0 && <span className="amt">{total >= 10000 ? `${(total / 1000).toFixed(0)}k` : total.toLocaleString()}</span>}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-center gap-5 mt-2.5 text-[12px] leading-none font-semibold text-slate-500">
              <span className="flex items-center gap-1.5">花得少<span className="flex gap-0.5">{[1, 2, 3, 4].map((q) => <i key={q} className="cal-key" data-q={q} />)}</span>花得多</span>
              <span className="flex items-center gap-1.5"><i className="cal-key" data-y="2" />含年度支出</span>
            </div>
          </div>

          {selectedDay && (
            <section key={selectedStr} ref={dayRef} className="glass-card list fade-up">
              <div className="flex items-center justify-between gap-3 px-4 pt-2 pb-2.5">
                <h3 className="min-w-0 text-[18px] leading-snug font-bold">{m + 1} 月 {selectedDay} 日<span className="ml-2 text-[13px] font-medium text-slate-500 whitespace-nowrap">{weekdayOf(selectedStr)}・{selectedTx.length ? `${selectedTx.length} 筆` : '沒有紀錄'}</span></h3>
                {selectedTx.length > 0 && <Money value={sumOf(selectedTx)} className="text-[22px] leading-none" />}
              </div>
              {groupsOfDay.map(([k, label, icon, list]) => (
                <div key={k} className={groupsOfDay.length > 1 ? 'pt-2.5' : ''}>
                  {groupsOfDay.length > 1 && <div className="flex items-center gap-1.5 h-[18px] px-4 text-[12px] font-semibold text-slate-500"><UiIcon name={icon} tight />{label}</div>}
                  {list.map((t) => <TxRow key={t.id} t={t} bucket={bucketOf(t, isFixed)} onEdit={onEdit} onDelete={deleteTransaction} />)}
                </div>
              ))}
              <div className="px-4 py-3">
                <button type="button" onClick={() => onAddExpense && onAddExpense(selectedStr)} className="btn btn-glass w-full h-11 text-[15px]"><UiIcon name="plus" tight />在這天記一筆</button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default LedgerView;
