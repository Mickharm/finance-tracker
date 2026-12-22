import { useState, useEffect, useMemo } from 'react';
import { ViewLoader } from '../components/ui';
import { FINNHUB_API_KEY, getCachedPrices, getTodayString, setCachedPrices } from '../lib/utils';
import { fmt, fmtSigned, short } from '../lib/format';
import { Money, Tube, useWidth } from '../components/glass';
import { Brush } from '../components/Seal';
import {
  AddButton, Card, DateInput, Divided, Empty, Field, Figure, Hero, IconDot, LinkButton, MoneyInput, Pill, Row, Section, Sheet, SmallInput, TextInput, Tile,
} from '../components/v2';

// 新青安房貸（2025-02 撥款）。依青安 3.0「3+3」：2023/8/1 後撥款的案件自撥款日起享滿 3 年 2 碼補貼，
// 之後每年少半碼，第 7 年回到原利率。原利率＝郵局二年期定儲機動利率＋0.555%：1.72% 的時候是 2.275%，
// 2026-12-23 起郵局調成 1.845%，原利率變 2.4%。前 5 年寬限期只繳息，之後 420 期本息平均攤還，每次利率變動重算月付。
// 本金由實際月付反推：6,880,000 × 1.775% ÷ 12 = 10,177。郵局再調利率時，加一段、後面每一段都跟著加減。
const MORTGAGE_LOAN = {
  principal: 6880000,
  startDate: '2025-02-01',
  totalMonths: 480,
  graceMonths: 60,
  rateSteps: [ // fromPeriod：第幾期起適用（第 1 期 = 撥款當月）
    { fromPeriod: 1, rate: 1.775 },
    { fromPeriod: 24, rate: 1.9 },       // 2027-01：郵局利率 +0.125
    { fromPeriod: 37, rate: 2.025 },
    { fromPeriod: 49, rate: 2.15 },
    { fromPeriod: 61, rate: 2.275 },
    { fromPeriod: 73, rate: 2.4 },
  ],
};

const buildMortgageSchedule = ({ principal, startDate, totalMonths, graceMonths, rateSteps }) => {
  const rows = [];
  const [startY, startM] = startDate.split('-').map(Number);
  const today = new Date();
  let balance = principal;
  let payment = 0;
  let prevRate = null;
  let cumulative = 0;
  for (let period = 1; period <= totalMonths; period++) {
    const rate = rateSteps.filter(s => s.fromPeriod <= period).pop().rate;
    const r = rate / 100 / 12;
    let amount;
    if (period <= graceMonths) {
      amount = Math.round(balance * r); // 寬限期：只繳利息
    } else {
      if (rate !== prevRate || period === graceMonths + 1) {
        const remaining = totalMonths - period + 1;
        payment = balance * r / (1 - Math.pow(1 + r, -remaining));
      }
      balance -= payment - balance * r;
      amount = Math.round(payment);
    }
    prevRate = rate;
    cumulative += amount;
    const date = new Date(startY, startM - 1 + period - 1, 1);
    const isPaid = date.getFullYear() < today.getFullYear() || (date.getFullYear() === today.getFullYear() && date.getMonth() < today.getMonth());
    rows.push({ id: period, date, amount, cumulative, rate, isPaid, balance: Math.max(0, Math.round(balance)) });
  }
  return rows;
};

const n = (v) => Number(v) || 0;
const ymLabel = (d) => `${d.getFullYear()}/${d.getMonth() + 1}`;
const slashDate = (d) => String(d || '').replace(/-/g, '/');
const HAIR = { boxShadow: 'inset 0 0.5px 0 0 var(--hair)' };
const fundingTotal = (it) => n(it.amount) * (n(it.shares) > 0 ? n(it.shares) : 1) * (n(it.rate) > 0 ? n(it.rate) : 1);
const COL = { down_payment: 'mortgage_expenses', misc_appliances: 'mortgage_expenses', analysis: 'mortgage_analysis', funding: 'mortgage_funding' };

// 房產相關紀錄的編輯抽屜（四種資料共用）
const RecordSheet = ({ kind, initial, onSave, onDelete, onClose }) => {
  const [f, setF] = useState(initial);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const titles = { down_payment: '頭期雜支', misc_appliances: '家電雜支', analysis: '划算試算項目', funding: '頭期款來源' };
  let ok; let data;
  if (kind === 'funding') {
    ok = (f.source || '').trim() && n(f.amount) > 0;
    data = { source: (f.source || '').trim(), symbol: (f.symbol || '').trim().toUpperCase(), amount: n(f.amount), shares: n(f.shares) || '', rate: n(f.rate) || '', date: f.date || getTodayString(), note: f.note || '' };
  } else if (kind === 'analysis') {
    ok = (f.name || '').trim() && n(f.amount) !== 0;
    data = { name: (f.name || '').trim(), amount: n(f.amount) };
  } else {
    ok = (f.name || '').trim() && n(f.amount) > 0;
    data = { name: (f.name || '').trim(), amount: n(f.amount), date: f.date || getTodayString(), note: f.note || '', brand: f.brand || '', type: kind };
  }
  return (
    <Sheet title={`${f.id ? '編輯' : '新增'}${titles[kind]}`} onClose={onClose} submitDisabled={!ok} onSubmit={() => onSave(data, f.id)} onDelete={f.id ? () => onDelete(f.id) : undefined}>
      {kind === 'funding' ? (
        <>
          <Field label="資金來源"><TextInput value={f.source} onChange={set('source')} placeholder="例如：賣股票、定存解約" autoFocus={!f.id} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <SmallInput label="金額／賣出單價" inputMode="decimal" value={f.amount ?? ''} onChange={(e) => set('amount')(e.target.value.replace(/[^\d.]/g, ''))} />
            <SmallInput label="股數（可不填）" inputMode="decimal" value={f.shares ?? ''} onChange={(e) => set('shares')(e.target.value.replace(/[^\d.]/g, ''))} suffix="股" />
            <SmallInput label="匯率（台幣填 1）" inputMode="decimal" value={f.rate ?? ''} onChange={(e) => set('rate')(e.target.value.replace(/[^\d.]/g, ''))} placeholder="1" />
            <SmallInput label="股票代碼（可不填）" value={f.symbol || ''} onChange={(e) => set('symbol')(e.target.value.toUpperCase())} placeholder="VOO" />
          </div>
          <div className="flex items-baseline justify-end gap-2 text-[13px] font-medium text-slate-500">合計<Money value={fundingTotal(f)} className="text-[22px] leading-none text-slate-900" /></div>
        </>
      ) : (
        <>
          <Field label="項目"><TextInput value={f.name} onChange={set('name')} placeholder={kind === 'misc_appliances' ? '例如：冰箱' : kind === 'analysis' ? '例如：契稅' : '例如：代書費'} autoFocus={!f.id} /></Field>
          <Field label="金額"><MoneyInput value={f.amount ?? ''} onChange={set('amount')} /></Field>
          {kind === 'misc_appliances' && <Field label="品牌（可不填）"><TextInput value={f.brand} onChange={set('brand')} /></Field>}
        </>
      )}
      {kind !== 'analysis' && (
        <>
          <Field label="日期"><DateInput value={f.date || getTodayString()} onChange={set('date')} /></Field>
          <Field label="備註（可不填）"><TextInput value={f.note} onChange={set('note')} /></Field>
        </>
      )}
    </Sheet>
  );
};

// 月付金額隨時間的階梯圖：綠色那一段是寬限期，圓點是現在。畫法和 v2.jsx 的 LineChart 一樣（線寬、格線、終點、字級）
const PaymentSteps = ({ schedule, current }) => {
  const [box, W] = useWidth();
  const H = 136; const padT = 34; const padB = 20;
  const max = Math.max(...schedule.map((r) => r.amount));
  const X = (i) => 6 + (i / (schedule.length - 1)) * (W - 12);
  const Y = (v) => padT + (1 - v / max) * (H - padT - padB);
  let d = `M${X(0)},${Y(schedule[0].amount).toFixed(1)}`;
  schedule.forEach((r, i) => { if (i && r.amount !== schedule[i - 1].amount) d += ` H${X(i).toFixed(1)} V${Y(r.amount).toFixed(1)}`; });
  d += ` H${X(schedule.length - 1)}`;
  const graceEnd = X(MORTGAGE_LOAN.graceMonths);
  const cx = X(current.id - 1); const cy = Y(current.amount);
  const text = { fontSize: 11, fontWeight: 600, fill: 'var(--color-slate-500)' };
  return (
    <div ref={box} style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block overflow-visible" role="img" aria-label={`月付金額，${schedule[0].date.getFullYear()} 到 ${schedule[schedule.length - 1].date.getFullYear()} 年`}>
          <defs>
            <linearGradient id="ps-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6C7EA0" stopOpacity="0.14" /><stop offset="100%" stopColor="#6C7EA0" stopOpacity="0" /></linearGradient>
          </defs>
          <rect x={X(0)} y={padT} width={graceEnd - X(0)} height={H - padT - padB} fill="rgba(134, 165, 82, 0.16)" />
          {[0, 0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={padT + f * (H - padT - padB)} y2={padT + f * (H - padT - padB)} className="chart-grid" strokeWidth="0.5" />)}
          <path d={`${d} V${H - padB} H${X(0)} Z`} fill="url(#ps-area)" className="fade-up" style={{ animationDelay: '0.35s', animationDuration: '0.9s' }} />
          <path d={d} fill="none" stroke="#6C7EA0" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" pathLength="1" style={{ strokeDasharray: 1, '--len': 1, animation: 'draw 1.3s var(--ease-out) backwards' }} />
          <text x={(X(0) + graceEnd) / 2} y={padT + 14} {...text} fill="var(--color-emerald-700)" textAnchor="middle">寬限期</text>
          <g className="pop" style={{ animationDelay: '1.05s', transformOrigin: `${cx}px ${cy}px` }}>
            <circle cx={cx} cy={cy} r="5.5" fill="#6C7EA0" /><circle cx={cx} cy={cy} r="3.5" fill="var(--card)" />
            <text x={Math.min(W - 17, Math.max(17, cx))} y={cy - 11} {...text} fontWeight="700" fill="var(--ink)" textAnchor="middle">現在</text>
          </g>
          <text x={W - 6} y={padT - 10} {...text} textAnchor="end">最高 {fmt(max)}</text>
          <text x="6" y={H - 4} {...text}>{schedule[0].date.getFullYear()}</text>
          <text x={W - 6} y={H - 4} {...text} textAnchor="end">{schedule[schedule.length - 1].date.getFullYear()}</text>
        </svg>
      )}
    </div>
  );
};

// 副標：放不下時換行，最多兩行
const Sub = ({ children }) => <span className="whitespace-normal line-clamp-2 [overflow-wrap:anywhere]">{children}</span>;

const ListBlock = ({ title, items, total, art, render, onAdd, onOpen }) => (
  <Section title={title} extra={<span className="flex items-center gap-2 shrink-0"><Pill className="font-num tabular-nums">{fmt(total)}</Pill><AddButton onClick={onAdd} label={`新增${title}`} /></span>}>
    {items.length === 0 ? <Empty small>還沒有紀錄</Empty> : <Divided>{items.map((it) => <Row key={it.id} left={<IconDot art={art} />} {...render(it)} onClick={() => onOpen(it)} />)}</Divided>}
  </Section>
);

// 房產：這個月房貸 → 還款進度與月付階梯 → 每年還款 → 買房花的錢與資金來源 → 划算試算
const MortgageView = ({ mortgageExpenses, mortgageAnalysis, mortgageFunding, loading = false, onSave, onRemove }) => {
  const schedule = useMemo(() => buildMortgageSchedule(MORTGAGE_LOAN), []);
  const current = schedule.find((r) => !r.isPaid) || schedule[schedule.length - 1];
  const paid = schedule.filter((r) => r.isPaid);
  const paidTotal = paid.reduce((s, r) => s + r.amount, 0);
  const balance = paid.length ? paid[paid.length - 1].balance : MORTGAGE_LOAN.principal;
  const nextChange = schedule.find((r) => r.id > current.id && r.amount !== current.amount);
  const years = useMemo(() => {
    const m = new Map();
    for (const r of schedule) { const y = r.date.getFullYear(); if (!m.has(y)) m.set(y, []); m.get(y).push(r); }
    return [...m.entries()];
  }, [schedule]);
  const [showAllYears, setShowAllYears] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [prices, setPrices] = useState({});

  useEffect(() => {
    const symbols = mortgageFunding.map((i) => (i.symbol || '').trim().toUpperCase()).filter(Boolean);
    if (!symbols.length) return undefined;
    let alive = true;
    (async () => {
      const cached = getCachedPrices();
      const next = {}; const toFetch = [];
      for (const s of symbols) { if (cached[s]) next[s] = cached[s].price || cached[s]; else toFetch.push(s); }
      for (const s of toFetch) {
        try { const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${s}&token=${FINNHUB_API_KEY}`); if (res.ok) { const d = await res.json(); if (d.c) next[s] = d.c; } } catch (e) { console.warn(e); }
      }
      if (toFetch.length) { const up = {}; toFetch.forEach((s) => { if (next[s]) up[s] = { price: next[s], change: 0 }; }); setCachedPrices(up); }
      if (alive) setPrices(next);
    })();
    return () => { alive = false; };
  }, [mortgageFunding]);

  const down = mortgageExpenses.filter((e) => e.type === 'down_payment').sort((a, b) => (a.date < b.date ? 1 : -1));
  const misc = mortgageExpenses.filter((e) => e.type === 'misc_appliances').sort((a, b) => (a.date < b.date ? 1 : -1));
  const sum = (l) => l.reduce((s, i) => s + n(i.amount), 0);
  const fundTotal = mortgageFunding.reduce((s, i) => s + fundingTotal(i), 0);
  const open = (kind, item = null) => setSheet({ kind, initial: item ? { ...item } : { id: null, date: getTodayString() } });
  const save = (data, id) => { onSave(COL[sheet.kind], data, id, id ? '已更新' : '已新增'); setSheet(null); };
  const del = (id) => { const col = COL[sheet.kind]; setSheet(null); onRemove(col, id, '確定刪除這筆紀錄？'); };

  if (loading) return <ViewLoader label="載入房產資料..." />;
  const thisYear = new Date().getFullYear();
  const shownYears = showAllYears ? years : years.filter(([y]) => y >= thisYear - 1).slice(0, 5);

  return (
    <div className="space-y-6 stagger">
      <Hero label={`${current.date.getMonth() + 1} 月房貸`} amount={current.amount} id="mortgage-month"
        sub={<>第 <span className="font-num font-semibold text-slate-900">{current.id}</span> / {MORTGAGE_LOAN.totalMonths} 期・利率 <span className="font-num font-semibold text-slate-900">{current.rate}%</span>{current.id <= MORTGAGE_LOAN.graceMonths ? '・寬限期只繳息' : ''}</>}>
        <Tube value={MORTGAGE_LOAN.principal - balance} max={MORTGAGE_LOAN.principal} tone="indigo" />
        <div className="grid grid-cols-2 gap-3 mt-4">
          <Figure label="剩餘本金">{fmt(balance)}</Figure>
          <Figure label={`已繳 ${paid.length} 期`} className="text-right">{fmt(paidTotal)}</Figure>
        </div>
      </Hero>

      <Section title="月付會怎麼變">
        <Card leaf className="px-4 pt-4 pb-3">
          <PaymentSteps schedule={schedule} current={current} />
          {nextChange && (
            <div className="mt-2.5 pt-3 flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] leading-normal font-medium text-slate-500" style={HAIR}>
              <span>下次調整 <span className="font-num font-semibold">{ymLabel(nextChange.date)}</span>・利率 <span className="font-num font-semibold">{nextChange.rate}%</span></span>
              <span className="font-num font-semibold tabular-nums whitespace-nowrap text-slate-900">{fmt(nextChange.amount)}<span className="ml-1.5 text-orange-700">{fmtSigned(nextChange.amount - current.amount)}</span></span>
            </div>
          )}
        </Card>
      </Section>

      <Section title="每年還款" extra={<LinkButton onClick={() => setShowAllYears(!showAllYears)}>{showAllYears ? '收起' : `全部 ${years.length} 年`}</LinkButton>}>
        <Divided className="[&>.row]:[--seat:34px]">
          {shownYears.map(([y, rows]) => {
            const rates = [...new Set(rows.map((r) => r.rate))];
            const done = rows.every((r) => r.isPaid);
            return (
              <Row key={y} left={<Brush small on={done} />} title={<span className="flex items-center gap-2"><span className="font-num">{y} 年</span>{done && <span className="tag tag-emerald">繳完</span>}</span>}
                sub={`${rows.length} 期・利率 ${rates.join(' → ')}%`} right={fmt(rows.reduce((s, r) => s + r.amount, 0))}
                rightSub={`年底剩 ${short(rows[rows.length - 1].balance)}`}
                onClick={() => setSheet({ kind: 'year', y, rows })} />
            );
          })}
        </Divided>
      </Section>

      <Section title="買房的錢">
        <Tile className="grid grid-cols-3 gap-2">
          <Figure label="頭期款來源">{short(fundTotal)}</Figure>
          <Figure label="頭期雜支">{short(sum(down))}</Figure>
          <Figure label="家電雜支">{short(sum(misc))}</Figure>
        </Tile>
      </Section>

      <ListBlock title="頭期款來源" items={mortgageFunding} total={fundTotal} art="ico-invest" onAdd={() => open('funding')} onOpen={(it) => open('funding', it)}
        render={(it) => {
          const sym = (it.symbol || '').trim().toUpperCase();
          const p = prices[sym];
          const hold = p && n(it.shares) > 0 ? p * n(it.shares) * (n(it.rate) || 1) - fundingTotal(it) : null;
          return {
            title: <span className="flex items-center gap-1.5"><span className="min-w-0 truncate">{it.source || '資金來源'}</span>{sym && <span className="tag tag-slate shrink-0 font-num">{sym}</span>}</span>,
            // 都是數字，不可以被省略號切掉：放不下就在「・」後面換行
            sub: (
              <span className="whitespace-normal">
                <span className="whitespace-nowrap">{n(it.shares) > 0 ? `${n(it.shares).toLocaleString()} 股 × ${fmt(it.amount, 2)}` : fmt(it.amount)}{n(it.rate) > 1 ? '・' : ''}</span>
                {n(it.rate) > 1 && <span className="whitespace-nowrap">匯率 {it.rate}</span>}
                {hold !== null && <span className="block">沒賣的話，現在會{hold > 0 ? `多 ${short(hold)}` : `少 ${short(-hold)}`}</span>}
              </span>
            ),
            right: fmt(fundingTotal(it)),
          };
        }} />
      <ListBlock title="頭期雜支" items={down} total={sum(down)} art="ico-deed" onAdd={() => open('down_payment')} onOpen={(it) => open('down_payment', it)}
        render={(it) => ({ title: it.name, sub: <Sub>{[slashDate(it.date), it.note].filter(Boolean).join('・')}</Sub>, right: fmt(it.amount) })} />
      <ListBlock title="家電雜支" items={misc} total={sum(misc)} art="ico-sofa" onAdd={() => open('misc_appliances')} onOpen={(it) => open('misc_appliances', it)}
        render={(it) => ({ title: it.name, sub: <Sub>{[slashDate(it.date), it.brand, it.note].filter(Boolean).join('・')}</Sub>, right: fmt(it.amount) })} />
      <ListBlock title="划算試算" items={mortgageAnalysis} total={sum(mortgageAnalysis)} art="ico-soroban" onAdd={() => open('analysis')} onOpen={(it) => open('analysis', it)}
        render={(it) => ({ title: it.name, right: fmt(it.amount) })} />

      {sheet?.kind === 'year' && (
        <Sheet title={`${sheet.y} 年還款`} onClose={() => setSheet(null)}>
          <Divided>
            {sheet.rows.map((r) => (
              <Row key={r.id} title={`${r.date.getMonth() + 1} 月・第 ${r.id} 期`} sub={`利率 ${r.rate}%・剩 ${fmt(r.balance)}`} muted={!r.isPaid && r.id !== current.id}
                right={fmt(r.amount)} rightSub={r.isPaid ? <span className="text-emerald-700">已繳</span> : r.id === current.id ? <span className="text-amber-700">這期</span> : null} />
            ))}
          </Divided>
        </Sheet>
      )}
      {sheet && sheet.kind !== 'year' && (
        <RecordSheet key={`${sheet.kind}-${sheet.initial.id || 'new'}`} kind={sheet.kind} initial={sheet.initial} onSave={save} onDelete={del} onClose={() => setSheet(null)} />
      )}
    </div>
  );
};

export { MortgageView };
