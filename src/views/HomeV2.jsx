import { useEffect, useMemo, useState } from 'react';
import CategoryIcon from '../components/CategoryIcon';
import { Brush, Seal } from '../components/Seal';
import { UiIcon } from '../components/UiIcon';
import { Money, Vessel, Segmented, StackTube } from '../components/glass';
import { Card, Dot, PersonDot, Section, Tile } from '../components/v2';
import { getTodayString, toLocalISOString } from '../lib/utils';
import { makeFixedMatcher, bucketOf, budgetPlan, yearByMonth } from '../lib/budget';
import { mealStatusFor, isNoSpend } from '../lib/meals';
import { PEOPLE, short } from '../lib/format';

const fmt = (n) => `$${Math.round(n).toLocaleString()}`;
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

// 今年已經過了多少（0–1）
const yearProgress = (d) => {
  const y = d.getFullYear();
  const days = new Date(y, 1, 29).getMonth() === 1 ? 366 : 365;
  return (Math.floor((d - new Date(y, 0, 1)) / 86400000) + 1) / days;
};

// 一餐的狀態：紅筆圈起來＝有交代（有記／沒花／一起），虛線圈＝還沒記
const MEAL_TEXT = { paid: '有記', nospend: '沒花', together: '一起' };
const Meal = ({ label, status }) => (
  <span className="flex items-center gap-1.5">
    <Brush on={!!status}>{label}</Brush>
    <span className={`text-[12px] font-semibold whitespace-nowrap ${status ? 'text-slate-700' : 'text-slate-500'}`}>{MEAL_TEXT[status] || '未記'}</span>
  </span>
);

const Stat = ({ label, children, tone = 'text-slate-900' }) => (
  <div className="min-w-0">
    <div className="text-[12px] leading-tight font-semibold text-slate-500 truncate">{label}</div>
    <div className={`font-num text-[18px] leading-tight font-bold tabular-nums mt-1 truncate ${tone}`}>{children}</div>
  </div>
);

// 總覽：照「多常看」由上往下排 ——
// 本月還能花多少（玻璃球）→ 今天兩個人記了什麼、每餐有沒有交代 → 這週 → 今年三桶。
// 這一頁是其他頁的樣板：主卡與圖表卡放楓葉，小磚與有內容在右上角的卡不放。
const HomeV2 = ({ transactions, settings, flexMonthly, selectedDate, onOpenDay, onOpenBudget, onEdit }) => {
  const [dayMode, setDayMode] = useState(0); // 0 今天、1 昨天
  const isFixed = useMemo(() => makeFixedMatcher(settings), [settings]);
  const plan = useMemo(() => budgetPlan(settings, flexMonthly, { year: selectedDate.getFullYear(), month: selectedDate.getMonth() }), [settings, flexMonthly, selectedDate]);

  const year = selectedDate.getFullYear();
  const monthIdx = selectedDate.getMonth();
  const now = new Date();
  const isCurrentMonth = year === now.getFullYear() && monthIdx === now.getMonth();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const dayOfMonth = isCurrentMonth ? now.getDate() : daysInMonth;
  const yearPct = year === now.getFullYear() ? yearProgress(now) : null; // 今年已過的比例（看別的年份時不顯示）

  const months = useMemo(() => yearByMonth(transactions, year, isFixed), [transactions, year, isFixed]);
  const mb = months[monthIdx];
  const flexLeft = plan.flex - mb.flex;
  const pace = mb.flex / dayOfMonth * daysInMonth;
  // 「今天應剩」看今天一開始的時間進度（今天的額度還沒用）：30 天的月份在第 30 天應剩 1/30，不是 0
  const timePct = isCurrentMonth ? ((dayOfMonth - 1) / daysInMonth) * 100 : 100;
  const leftPct = plan.flex > 0 ? Math.max(0, flexLeft) / plan.flex : 0;
  const daysLeft = isCurrentMonth ? daysInMonth - dayOfMonth + 1 : 0; // 含今天
  const perDay = daysLeft > 0 ? Math.max(0, flexLeft) / daysLeft : 0;
  const status = flexLeft < 0 ? 'over' : isCurrentMonth && pace > plan.flex ? 'warn' : 'ok';
  const tone = { over: 'red', warn: 'orange', ok: 'emerald' }[status];        // 抹茶→柿→朱
  const longAmount = Math.abs(Math.round(flexLeft)).toLocaleString().length > 7;
  // 告訴下面的小人這個月夠不夠用（只看這個月，翻到以前的月份不算）
  useEffect(() => { if (isCurrentMonth) window.dispatchEvent(new CustomEvent('pixel:mood', { detail: status })); }, [isCurrentMonth, status]);

  // ── 今天／昨天
  const dayStr = (() => { const d = new Date(); d.setDate(d.getDate() - dayMode); return toLocalISOString(d); })();
  const dayTx = useMemo(() => transactions.filter((t) => t.date === dayStr), [transactions, dayStr]);

  // ── 這週（最近 7 天，到今天為止）
  const week = useMemo(() => {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const ds = toLocalISOString(d);
      const list = transactions.filter((t) => t.date === ds);
      out.push({
        ds, wd: WEEK[d.getDay()], day: d.getDate(),
        flex: list.filter((t) => bucketOf(t, isFixed) === 'flex').reduce((s, t) => s + (Number(t.amount) || 0), 0),
        who: { myself: list.some((t) => t.payer !== 'partner'), partner: list.some((t) => t.payer === 'partner') },
        isToday: ds === getTodayString(),
      });
    }
    return out;
  }, [transactions, isFixed]);
  const weekMax = Math.max(1, ...week.map((d) => d.flex));
  const weekTotal = week.reduce((s, d) => s + d.flex, 0);

  // ── 今年
  const ytd = months.reduce((a, m) => ({ fixed: a.fixed + m.fixed, flex: a.flex + m.flex, annual: a.annual + m.annual }), { fixed: 0, flex: 0, annual: 0 });
  const ytdTotal = ytd.fixed + ytd.flex + ytd.annual;
  const bucketRows = [
    { key: 'fixed', label: '固定', used: ytd.fixed, budget: plan.fixedYear, tone: 'indigo' },
    { key: 'flex', label: '彈性', used: ytd.flex, budget: plan.flex * 12, tone: 'emerald' },
    { key: 'annual', label: '年度', used: ytd.annual, budget: plan.annual, tone: 'amber' },
  ];
  // 這一年已經結束，而且沒有超過預算
  const keptYear = getTodayString() > `${year}-12-31` && ytdTotal > 0 && ytdTotal <= plan.yearTotal;

  return (
    <div className="space-y-6 stagger">
      {/* 最上面留給後面的風景（清水寺、三重塔、鹿），這一段不放任何字 */}
      <div className="scene-gap !mb-0" aria-hidden="true" />

      {/* ── 本月還能花：大數字＋裝著「剩餘額度」的玻璃球。
             矮的手機（short:）間距收一點，下面「今天」兩個人的金額才不會被舞台蓋到 */}
      <Card leaf tint={status === 'over' ? 'tint-red' : status === 'warn' ? 'tint-orange' : ''} className="short:mb-4 tiny:mb-10">
        <div className="flex items-center gap-1.5 text-[13px] leading-none font-semibold">
          <span className={flexLeft < 0 ? 'text-red-700' : 'text-slate-500'}>{flexLeft < 0 ? (isCurrentMonth ? '本月已超支' : `${monthIdx + 1} 月超支`) : isCurrentMonth ? '本月還能花' : `${monthIdx + 1} 月彈性結餘`}</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <button type="button" onClick={onOpenBudget} className="press flex items-center gap-1.5 -my-2.5 py-2.5 pr-3 text-blue-700">額度 {fmt(plan.flex)}<UiIcon name="chevR" tight /></button>
        </div>

        <div className="flex items-start justify-between gap-3 mt-2 short:mt-1">
          <div className="min-w-0 flex-1 pt-3">
            {/* 超支時不顯示負號：標題換成「本月已超支」，數字是朱色的正數 */}
            <Money value={Math.abs(flexLeft)} animate id={`home-left-${year}-${monthIdx}`} className={`money-hero ${longAmount ? 'long' : ''} ${flexLeft < 0 ? 'text-red-700' : 'money-ink'}`} />
            <div className={`mt-2.5 flex items-start gap-1.5 text-[13px] leading-snug font-semibold ${status === 'over' ? 'text-red-700' : status === 'warn' ? 'text-orange-700' : 'text-slate-500'}`}>
              <UiIcon name={status === 'ok' ? 'sparkle' : status === 'warn' ? 'rise' : 'bang'} tight className={`shrink-0 ${status === 'ok' ? 'text-emerald-700' : ''}`} />
              <span>
                {!isCurrentMonth ? (status === 'over' ? `這個月超出 ${fmt(-flexLeft)}` : `這個月用了額度的 ${Math.round((mb.flex / plan.flex) * 100)}%`)
                  : status === 'over' ? `已超出額度，還有 ${daysLeft} 天`
                    : status === 'warn' ? <>照這速度月底會超出 <span className="font-num font-bold">{fmt(pace - plan.flex)}</span></>
                      : <>剩 {daysLeft} 天，每天可花 <span className="font-num font-bold text-slate-900">{fmt(perDay)}</span></>}
              </span>
            </div>
          </div>
          <div className="shrink-0 flex flex-col items-center">
            <Vessel pct={leftPct} tone={tone} mark={isCurrentMonth ? 1 - timePct / 100 : null} value={Math.round(leftPct * 100)} unit="%" caption="剩餘" />
            {isCurrentMonth && (
              <div className="mt-3 short:mt-2 flex items-center gap-1.5 text-[11px] leading-none font-semibold text-slate-500 whitespace-nowrap">
                <span className="w-3.5" style={{ borderTop: '1.5px dashed var(--gold)' }} />今天應剩 <span className="font-num font-bold text-slate-700">{Math.round(100 - timePct)}%</span>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 short:mt-2.5 short:pt-3" style={{ boxShadow: 'inset 0 0.5px 0 0 var(--hair)' }}>
          <Stat label="彈性已花">{fmt(mb.flex)}</Stat>
          {isCurrentMonth
            ? <Stat label="月底預估" tone={pace > plan.flex ? 'text-red-700' : undefined}>{fmt(pace)}</Stat>
            : <Stat label="每天平均">{fmt(mb.flex / daysInMonth)}</Stat>}
          <Stat label={mb.annual > 0 ? '固定＋年度' : '固定支出'}>{fmt(mb.fixed + mb.annual)}</Stat>
        </div>
      </Card>

      {/* ── 今天：兩個人、每一餐 */}
      <Section className="short:[&>.sec-head]:mb-1.5"
        title={<span className="flex items-baseline gap-2">{dayMode === 0 ? '今天' : '昨天'}<span className="font-num text-[15px] font-semibold tracking-normal">{Number(dayStr.slice(5, 7))}/{Number(dayStr.slice(8, 10))}</span></span>}
        extra={<Segmented size="sm" options={[[0, '今天'], [1, '昨天']]} value={dayMode} onChange={setDayMode} label="看哪一天" />}>
        <div className="grid grid-cols-2 gap-3">
          {Object.entries(PEOPLE).map(([key, p]) => {
            const mine = dayTx.filter((t) => (t.payer === 'partner' ? 'partner' : 'myself') === key);
            const st = mealStatusFor(dayTx, key);
            const total = mine.reduce((s, t) => s + (Number(t.amount) || 0), 0);
            return (
              <Tile key={key} tint={p.tint} className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <PersonDot owner={key} />
                  <span className="min-w-0">
                    <span className={`block text-[14px] leading-tight font-bold ${p.text}`}>{p.name}</span>
                    <Money value={total} className={`leading-tight text-slate-900 ${total >= 100000 ? 'text-[18px]' : 'text-[22px]'}`} />
                  </span>
                </div>
                <div className="grid grid-cols-2 mt-3">
                  <Meal label="午" status={st.lunch} />
                  <Meal label="晚" status={st.dinner} />
                </div>
                <div className="mt-2">
                  {mine.length === 0 && <div className="pt-3 pb-1.5 text-[13px] leading-tight font-medium text-center text-slate-500" style={{ boxShadow: 'inset 0 0.5px 0 0 var(--hair)' }}>還沒有紀錄</div>}
                  {mine.slice(0, 4).map((t) => (
                    <button key={t.id} type="button" onClick={() => onEdit && onEdit(t)} className="press w-full flex items-center gap-1 h-10 text-[14px] leading-tight font-semibold" style={{ boxShadow: 'inset 0 0.5px 0 0 var(--hair)' }}>
                      {isNoSpend(t) ? <span className="shrink-0 grid place-items-center w-[33px] h-[33px] text-slate-500"><UiIcon name="minus" tight /></span> : <CategoryIcon category={t.category} group={t.group} type={t.type} note={t.note} size="sm" />}
                      <span className={`truncate flex-1 min-w-0 text-left ${isNoSpend(t) ? 'text-slate-500' : 'text-slate-900'}`}>{t.note || t.category}</span>
                      <span className="font-num tabular-nums text-slate-900 shrink-0">{fmt(Number(t.amount) || 0)}</span>
                    </button>
                  ))}
                  {mine.length > 4 && <button type="button" onClick={() => onOpenDay(dayStr)} className="press w-full h-8 -mb-2 text-[13px] font-semibold text-center text-slate-500" style={{ boxShadow: 'inset 0 0.5px 0 0 var(--hair)' }}>還有 {mine.length - 4} 筆</button>}
                </div>
              </Tile>
            );
          })}
        </div>
      </Section>

      {/* ── 這週：今天那一根是山吹，其他天是抹茶；下面兩個點＝誰有記帳 */}
      <Section title="這週">
        <Card leaf>
          <div className="flex items-baseline gap-2 text-[13px] leading-none font-semibold text-slate-500">近 7 天彈性<Money value={weekTotal} className="text-[18px] leading-none text-slate-900" /></div>
          <div className="grid grid-cols-7 mt-3">
            {week.map((d, i) => (
              <button key={d.ds} type="button" onClick={() => onOpenDay(d.ds)} className="press flex flex-col items-center" aria-label={`${d.day} 日 ${fmt(d.flex)}`}>
                <span className="flex flex-col items-center justify-end h-[108px] w-7">
                  <span className={`mb-1 font-num text-[11px] leading-none font-semibold tabular-nums ${d.isToday ? 'text-amber-700' : 'text-slate-500'}`}>{d.flex ? (d.flex >= 1000 ? `${(d.flex / 1000).toFixed(1)}k` : d.flex) : ''}</span>
                  <span className={`vbar grow-y ${d.isToday ? 'tone-amber' : 'tone-emerald soft'}`} style={{ height: `${Math.max(3, (d.flex / weekMax) * 88)}px`, '--i': i }} />
                </span>
                <span className="self-stretch h-px" style={{ background: 'var(--hair)' }} />
                <span className={`mt-1.5 w-[26px] h-[26px] grid place-items-center rounded-full text-[13px] leading-none font-semibold ${d.isToday ? 'ring-on' : 'text-slate-500'}`}>{d.wd}</span>
                <span className="mt-1.5 flex gap-1">
                  <i className={`pip tone-blue ${d.who.myself ? '' : 'off'}`} />
                  <i className={`pip tone-rose ${d.who.partner ? '' : 'off'}`} />
                </span>
              </button>
            ))}
          </div>
          <div className="flex justify-center gap-4 mt-3 text-[12px] leading-none font-semibold text-slate-500">
            <span className="flex items-center gap-1.5"><i className="pip tone-blue" />士程有記帳</span>
            <span className="flex items-center gap-1.5"><i className="pip tone-rose" />佳欣有記帳</span>
          </div>
        </Card>
      </Section>

      {/* ── 今年：三桶各是一顆玻璃球；水的顏色只看狀態，哪一桶看名字前面的圓點 */}
      <Section title={`${year} 年`}>
        <Card>
          <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
            <div>
              <div className="eyebrow">今年已花</div>
              <Money value={ytdTotal} animate id={`home-ytd-${year}`} className={`mt-1 leading-none money-ink ${ytdTotal >= 1e6 ? 'text-[28px]' : 'text-[34px]'}`} />
            </div>
            <div className="ml-auto text-right">
              <div className="figure !leading-none">{plan.yearTotal > 0 ? Math.round((ytdTotal / plan.yearTotal) * 100) : 0}<span className="text-[12px] ml-px">%</span></div>
              <button type="button" onClick={onOpenBudget} className="press flex items-center gap-1.5 -mb-2 pt-2 pb-2 text-[13px] leading-none font-semibold text-blue-700">年度預算 <span className="font-num">{fmt(plan.yearTotal)}</span><UiIcon name="chevR" tight /></button>
            </div>
          </div>
          <StackTube className="mt-3.5" parts={bucketRows.map((b) => ({ key: b.key, value: b.used, tone: b.tone }))} total={Math.max(plan.yearTotal, ytdTotal)} marker={yearPct} />
          {yearPct !== null && <div className="text-[12px] leading-tight font-medium text-slate-500 mt-2 text-right">刻度＝今年已過 {Math.round(yearPct * 100)}% 的時間</div>}

          <div className="grid grid-cols-3 gap-2 mt-4">
            {bucketRows.map((b) => {
              const p = b.budget > 0 ? b.used / b.budget : 0;
              const over = b.used > b.budget * 1.005;      // 超出不到 0.5% 當作剛好用完，不亮紅色
              const tight = !over && b.key !== 'fixed' && yearPct !== null && p >= 0.9 && p > yearPct;      // 快用完了，而且走在時間前面（固定支出本來就會剛好用完，不提醒）
              return (
                <div key={b.key} className="min-w-0 flex flex-col items-center">
                  <Vessel tone={over ? 'red' : tight ? 'orange' : 'emerald'} pct={p} size={84} value={Math.round(p * 100)} unit="%" caption="已用" />
                  <div className="mt-3 text-[14px] leading-tight font-semibold text-slate-900 flex items-center gap-1.5"><Dot tone={b.tone} />{b.label}</div>
                  <div className="font-num text-[12px] leading-tight font-medium tabular-nums mt-1 text-center text-slate-500"><span className="inline-block">{short(b.used)}／</span><span className="inline-block">{short(b.budget)}</span></div>
                  {over && <div className="text-[12px] leading-tight font-semibold mt-1 text-red-700 whitespace-nowrap">已超支 <span className="font-num tabular-nums">{b.used - b.budget < 1e4 ? fmt(b.used - b.budget) : short(b.used - b.budget)}</span></div>}
                </div>
              );
            })}
          </div>
          {keptYear && <div className="flex items-center justify-end gap-2 mt-2 text-[13px] font-medium text-slate-500">這一年沒有超支<Seal text="守住" /></div>}
        </Card>
      </Section>
    </div>
  );
};

export default HomeV2;
