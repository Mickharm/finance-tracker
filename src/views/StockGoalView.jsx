import { useMemo, useState } from 'react';
import { ViewLoader } from '../components/ui';
import { UiIcon } from '../components/UiIcon';
import { getFixedDepositAmount, getTodayString } from '../lib/utils';
import { fmt, fmtSigned, pct } from '../lib/format';
import { Tube } from '../components/glass';
import { Brush, Seal } from '../components/Seal';
import {
  Card, DateInput, Divided, Dot, Empty, Field, Figure, Hero, HeroButton, IconDot, LinkButton, Row, Section, Seg, Sheet, SmallInput, Tile,
} from '../components/v2';

const n = (v) => Number(v) || 0;
const actualOf = (g) => n(g?.firstrade) + n(g?.ib);
const effectiveOf = (g) => actualOf(g) + n(g?.withdrawal);
const ACCOUNT = { FT: 'Firstrade', IB: 'IB' };
// 每一年的狀態：沒達成用柿色，不用朱色（那不是做錯事）
const STATUS = {
  done: { label: '達成', tone: 'emerald', text: 'text-emerald-700' },
  going: { label: '進行中', tone: 'indigo', text: '' },
  missed: { label: '未達成', tone: 'orange', text: 'text-orange-700' },
};

// 每年目標＝(前一年實際＋當年固定存入) × (1＋年化目標)
const withTargets = (goals) => {
  const asc = [...goals].sort((a, b) => a.year - b.year);
  return asc.map((g, i) => {
    const prev = i ? actualOf(asc[i - 1]) : 0;
    const deposit = getFixedDepositAmount(g.year);
    const target = (prev + deposit) * (1 + n(g.roi) / 100);
    const eff = effectiveOf(g);
    return { g, deposit, prev, target, eff, diff: eff - target };
  }).reverse();
};

const CalcLine = ({ label, children, strong = false }) => (
  <div className={`flex items-baseline justify-between gap-3 text-[14px] leading-tight ${strong ? 'font-semibold text-slate-900' : 'font-medium text-slate-500'}`}>
    <span>{label}</span><span className="font-num font-semibold tabular-nums whitespace-nowrap">{children}</span>
  </div>
);

const GoalSheet = ({ row, onSave, onDelete, onClose }) => {
  const [f, setF] = useState({ roi: row.g.roi ?? '', firstrade: row.g.firstrade ?? '', ib: row.g.ib ?? '', withdrawal: row.g.withdrawal ?? '' });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value.replace(/[^\d.-]/g, '') }));
  const target = (row.prev + row.deposit) * (1 + n(f.roi) / 100);
  const eff = n(f.firstrade) + n(f.ib) + n(f.withdrawal);
  return (
    <Sheet title={`${row.g.year} 年存股`} onClose={onClose} onDelete={onDelete} deleteLabel="刪除年份"
      onSubmit={() => onSave({ roi: n(f.roi), firstrade: n(f.firstrade), ib: n(f.ib), withdrawal: n(f.withdrawal) })}>
      <div className="grid grid-cols-2 gap-3">
        <SmallInput label="Firstrade" inputMode="decimal" value={f.firstrade} onChange={set('firstrade')} suffix="USD" />
        <SmallInput label="IB" inputMode="decimal" value={f.ib} onChange={set('ib')} suffix="USD" />
        <SmallInput label="提領（會加回去算）" inputMode="decimal" value={f.withdrawal} onChange={set('withdrawal')} suffix="USD" />
        <SmallInput label="年化目標" inputMode="decimal" value={f.roi} onChange={set('roi')} suffix="%" />
      </div>
      <Tile className="space-y-2.5">
        <CalcLine label="前一年實際">{fmt(row.prev)}</CalcLine>
        <CalcLine label="今年固定存入">{fmt(row.deposit)}</CalcLine>
        <CalcLine label={<>目標（×<span className="font-num">{(1 + n(f.roi) / 100).toFixed(2)}</span>）</>} strong>{fmt(target)}</CalcLine>
        <CalcLine label="實際" strong>{fmt(eff)}</CalcLine>
        <CalcLine label="和目標比" strong><span className={eff >= target ? 'text-emerald-700' : ''}>{fmtSigned(eff - target)}</span></CalcLine>
      </Tile>
    </Sheet>
  );
};

const ExchangeSheet = ({ initial, lastRate, onSave, onDelete, onClose }) => {
  const [f, setF] = useState(initial);
  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const twd = n(f.usdAmount) * n(f.rate);
  return (
    <Sheet title={f.id ? '編輯換匯' : '記一筆換匯'} onClose={onClose} submitDisabled={!(n(f.usdAmount) > 0 && n(f.rate) > 0)}
      submitLabel={twd > 0 ? `${f.type === 'sell' ? '賣出' : '買入'}，NT${fmt(twd)}` : '儲存'}
      onSubmit={() => onSave({ type: f.type, account: f.account, usdAmount: n(f.usdAmount), rate: n(f.rate), date: f.date }, f.id)}
      onDelete={f.id ? () => onDelete(f.id) : undefined}>
      <Seg options={[['buy', '買美金'], ['sell', '賣美金']]} value={f.type} onChange={(type) => set({ type })} />
      <Seg options={[['FT', 'Firstrade'], ['IB', 'IB']]} value={f.account} onChange={(account) => set({ account })} />
      <div>
        <div className="grid grid-cols-2 gap-3">
          <SmallInput label="美金" inputMode="decimal" value={f.usdAmount} onChange={(e) => set({ usdAmount: e.target.value.replace(/[^\d.]/g, '') })} autoFocus={!f.id} suffix="USD" />
          <SmallInput label="匯率" inputMode="decimal" value={f.rate} onChange={(e) => set({ rate: e.target.value.replace(/[^\d.]/g, '') })} placeholder={lastRate ? String(lastRate) : '32.0'} suffix="TWD" />
        </div>
        {lastRate && !f.rate && <div className="flex justify-end mt-2.5"><button type="button" onClick={() => set({ rate: String(lastRate) })} className="chip chip-sm tabular-nums">用上次匯率 {lastRate}</button></div>}
      </div>
      <Field label="日期"><DateInput value={f.date} onChange={(date) => set({ date })} /></Field>
    </Sheet>
  );
};

// 存股：今年進度 → 每年實際與目標 → 每年列表 → 換匯
const StockGoalView = ({ goals, exchanges, onAddYear, onDeleteYear, onSave, onRemove, loading = false }) => {
  const [sheet, setSheet] = useState(null);
  const [showAllEx, setShowAllEx] = useState(false);
  const rows = useMemo(() => withTargets(goals), [goals]);
  const thisYear = new Date().getFullYear();
  const cur = rows.find((r) => r.g.year === thisYear) || rows[0];
  const chartRows = [...rows].reverse();
  const max = Math.max(1, ...chartRows.map((r) => Math.max(r.eff, r.target)));

  const ex = useMemo(() => {
    const buys = exchanges.filter((e) => e.type !== 'sell');
    const sells = exchanges.filter((e) => e.type === 'sell');
    const usd = (l) => l.reduce((s, e) => s + n(e.usdAmount), 0);
    const twd = (l) => l.reduce((s, e) => s + n(e.usdAmount) * n(e.rate), 0);
    const sorted = [...exchanges].sort((a, b) => (a.date < b.date ? 1 : -1));
    return { net: usd(buys) - usd(sells), buyUsd: usd(buys), sellUsd: usd(sells), buyRate: usd(buys) ? twd(buys) / usd(buys) : 0, sellRate: usd(sells) ? twd(sells) / usd(sells) : 0, sorted, lastRate: sorted[0] ? n(sorted[0].rate) : null };
  }, [exchanges]);

  if (loading) return <ViewLoader label="載入存股資料..." />;
  const shownEx = showAllEx ? ex.sorted : ex.sorted.slice(0, 6);
  const newEx = () => setSheet({ kind: 'ex', initial: { id: null, type: 'buy', account: 'FT', usdAmount: '', rate: '', date: getTodayString() } });
  const statusOf = (r) => STATUS[r.diff >= 0 ? 'done' : r.g.year < thisYear ? 'missed' : 'going'];
  const reached = !!cur && cur.diff >= 0;

  return (
    <div className="space-y-6 stagger">
      {cur ? (
        <Hero label={`${cur.g.year} 年存股（美金）`} amount={cur.eff} id="stockgoal-eff"
          sub={<>目標 <span className="font-num font-semibold">{fmt(cur.target)}</span>・<span className="whitespace-nowrap">{reached ? <b className="text-emerald-700">已達成 <span className="font-num">{fmtSigned(cur.diff)}</span></b> : <b className="text-slate-900">還差 <span className="font-num">{fmt(-cur.diff)}</span></b>}</span></>}
          action={<HeroButton icon="swap" label="換匯" onClick={newEx} />}
          seal={reached && cur.g.year === thisYear && <Seal text="達成" shape="square" />}>
          <Tube value={cur.eff} max={cur.target || 1} tone={reached ? 'emerald' : 'indigo'} />
          <div className={`mt-2.5 text-[13px] leading-normal font-medium text-slate-500 ${reached ? 'pr-14' : ''}`}>
            完成 <span className="font-num font-semibold text-slate-900">{cur.target ? Math.round(Math.min(999, (cur.eff / cur.target) * 100)) : 0}%</span>・年化目標 <span className="font-num font-semibold text-slate-900">{n(cur.g.roi)}%</span>
            <br />固定存入 <span className="font-num font-semibold text-slate-900">{fmt(cur.deposit)}</span>{n(cur.g.withdrawal) ? <>・含提領 <span className="font-num font-semibold text-slate-900">{fmt(cur.g.withdrawal)}</span></> : null}
          </div>
        </Hero>
      ) : <Empty>還沒有存股資料，從下面的「新增年份」開始</Empty>}

      {chartRows.length > 0 && (
        <Section title="每年實際與目標">
          <Card leaf>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 pr-6 text-[12px] leading-none font-semibold text-slate-500">
              {Object.values(STATUS).map((s) => <span key={s.tone} className="flex items-center gap-1.5"><Dot tone={s.tone} />{s.label}</span>)}
              <span className="flex items-center gap-1.5"><span className="w-3.5 h-0.5" style={{ background: 'var(--ink)' }} />目標</span>
            </div>
            <div className="flex gap-1.5 h-36 mt-5">
              {chartRows.map((r, i) => (
                <button key={r.g.id} type="button" onClick={() => setSheet({ kind: 'goal', id: r.g.id })} className="press flex-1 min-w-0 h-full flex justify-center" aria-label={`${r.g.year} 年`}>
                  <span className="relative w-full max-w-10 h-full flex items-end">
                    {r.eff > 0 && <span className={`vbar grow-y min-h-[3px] tone-${statusOf(r).tone}`} style={{ height: `${(r.eff / max) * 100}%`, '--i': i }} />}
                    {r.target > 0 && <span className="absolute -inset-x-[3px] h-0.5" style={{ bottom: `calc(${(r.target / max) * 100}% - 1px)`, background: 'var(--ink)', boxShadow: '0 0 0 1px var(--card)' }} />}
                  </span>
                </button>
              ))}
            </div>
            <div className="h-px" style={{ background: 'var(--hair)' }} />
            <div className="flex gap-1.5 mt-1.5">
              {chartRows.map((r) => <span key={r.g.id} className={`flex-1 min-w-0 font-num text-center text-[11px] leading-tight tabular-nums ${r.g.year === thisYear ? 'font-bold text-slate-900' : 'font-semibold text-slate-500'}`}>{String(r.g.year).slice(2)}</span>)}
            </div>
          </Card>
        </Section>
      )}

      <Section title="每年" extra={<LinkButton onClick={onAddYear}><UiIcon name="plus" tight />新增年份</LinkButton>}>
        {rows.length === 0 ? <Empty small>還沒有年份</Empty> : (
          <Divided className="[&>.row]:[--seat:34px]">
            {rows.map((r) => {
              const s = statusOf(r);
              return (
                <Row key={r.g.id} left={<Brush small on={r.diff >= 0} />}
                  title={<span className="flex items-center gap-2"><span className="font-num">{r.g.year} 年</span><span className={`tag tag-${s.tone}`}>{s.label}</span></span>}
                  sub={<span className="whitespace-normal"><span className="whitespace-nowrap">{`目標 ${fmt(r.target)}・`}</span><span className="whitespace-nowrap">{`年化 ${n(r.g.roi)}%`}</span></span>}
                  right={fmt(r.eff)} rightSub={<span className={s.text}>{fmtSigned(r.diff)}{r.target ? <span className="ml-1.5">{pct((r.diff / r.target) * 100)}</span> : null}</span>}
                  onClick={() => setSheet({ kind: 'goal', id: r.g.id })} />
              );
            })}
          </Divided>
        )}
      </Section>

      <Section title="換匯" extra={(
        <span className="flex items-center gap-2 shrink-0">
          {ex.sorted.length > 6 && <LinkButton onClick={() => setShowAllEx(!showAllEx)}>{showAllEx ? '收起' : `全部 ${ex.sorted.length} 筆`}</LinkButton>}
          <LinkButton onClick={newEx}><UiIcon name="plus" tight />記一筆</LinkButton>
        </span>
      )}>
        {ex.sorted.length === 0 ? <Empty small>還沒有換匯紀錄</Empty> : (
          <div className="space-y-4">
            <Tile className="grid grid-cols-3 gap-2">
              <Figure label="淨持有美金">{fmt(ex.net)}</Figure>
              <Figure label="平均買入">{ex.buyRate ? ex.buyRate.toFixed(2) : '—'}</Figure>
              <Figure label="平均賣出">{ex.sellRate ? ex.sellRate.toFixed(2) : '—'}</Figure>
            </Tile>
            <Divided>
              {shownEx.map((e) => {
                const sell = e.type === 'sell';
                return (
                  <Row key={e.id} left={<IconDot round icon={sell ? 'withdraw' : 'deposit'} tone={sell ? 'red' : 'emerald'} />}
                    title={<>{sell ? '賣出' : '買入'} <span className="font-num">{fmt(e.usdAmount)}</span> 美金</>} sub={`${String(e.date).replace(/-/g, '/')}・${ACCOUNT[e.account] || e.account}`}
                    right={<span className={sell ? 'text-emerald-700' : ''}>{sell ? '+' : '−'}NT{fmt(n(e.usdAmount) * n(e.rate))}</span>} rightSub={`匯率 ${n(e.rate).toFixed(2)}`}
                    onClick={() => setSheet({ kind: 'ex', initial: { ...e, usdAmount: String(e.usdAmount ?? ''), rate: String(e.rate ?? ''), account: e.account || 'FT', type: e.type || 'buy' } })} />
                );
              })}
            </Divided>
          </div>
        )}
      </Section>

      {sheet?.kind === 'goal' && (() => {
        const row = rows.find((r) => r.g.id === sheet.id);
        if (!row) return null;
        return <GoalSheet key={row.g.id} row={row} onClose={() => setSheet(null)}
          onSave={(data) => { onSave('stock_goals', data, row.g.id, `已更新 ${row.g.year} 年`); setSheet(null); }}
          onDelete={() => { setSheet(null); onDeleteYear(row.g.id); }} />;
      })()}
      {sheet?.kind === 'ex' && (
        <ExchangeSheet key={sheet.initial.id || 'new'} initial={sheet.initial} lastRate={ex.lastRate} onClose={() => setSheet(null)}
          onSave={(data, id) => { onSave('usd_exchanges', data, id, id ? '已更新換匯' : '已記下換匯'); setSheet(null); }}
          onDelete={(id) => { setSheet(null); onRemove('usd_exchanges', id, '確定刪除這筆換匯紀錄？'); }} />
      )}
    </div>
  );
};

export { StockGoalView };
