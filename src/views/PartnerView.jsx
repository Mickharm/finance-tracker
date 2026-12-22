import { useMemo, useState } from 'react';
import { ViewLoader } from '../components/ui';
import { UiIcon } from '../components/UiIcon';
import { getTodayString } from '../lib/utils';
import { fmt, fmtSigned } from '../lib/format';
import {
  Card, DatePick, Divided, Empty, Field, GroupHead, Hero, IconDot, LineChart, MoneyInput, Pill, Row, Section, Seg, Sheet, TextInput,
} from '../components/v2';

const sum = (list) => list.reduce((s, t) => s + (Number(t.amount) || 0), 0);
const signed = (t) => (t.type === 'expense' ? -1 : 1) * (Number(t.amount) || 0);
const QUICK = [10000, 25000, 30000, 50000];

const PartnerSheet = ({ initial, all, onSave, onDelete, onClose }) => {
  const [f, setF] = useState(initial);
  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const sameType = all.filter((t) => t.type === f.type && t.id !== f.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const notes = [...new Set(sameType.map((t) => (t.note || '').trim()).filter(Boolean))].slice(0, 6);
  const last = sameType[0];
  return (
    <Sheet title={f.id ? '編輯紀錄' : f.type === 'expense' ? '從儲蓄提領' : '存進儲蓄'} onClose={onClose} submitDisabled={!(Number(f.amount) > 0)}
      onSubmit={() => onSave({ type: f.type, amount: Number(f.amount), date: f.date, note: f.note || '' }, f.id)}
      onDelete={f.id ? () => onDelete(f.id) : undefined}>
      <Seg options={[['saving', '存入'], ['expense', '提領／支出']]} value={f.type} onChange={(type) => set({ type })} />
      <div>
        <MoneyInput value={f.amount} onChange={(amount) => set({ amount })} autoFocus={!f.id} />
        <div className="grid grid-cols-4 gap-2 mt-2.5">
          {QUICK.map((v) => <button key={v} type="button" onClick={() => set({ amount: v })} className="chip chip-sm px-0 font-num tabular-nums">{fmt(v)}</button>)}
        </div>
        {last && <div className="flex justify-end mt-2"><button type="button" onClick={() => set({ amount: Number(last.amount) })} className="chip chip-sm tabular-nums">同上次 {fmt(last.amount)}</button></div>}
      </div>
      <Field label="日期"><DatePick value={f.date} onChange={(date) => set({ date })} /></Field>
      <Field label="用途／備註">
        <TextInput value={f.note} onChange={(note) => set({ note })} placeholder={f.type === 'expense' ? '拿去做什麼？' : '例如：每月固定存'} />
        {notes.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2.5">
            {notes.map((n) => <button key={n} type="button" onClick={() => set({ note: n })} aria-pressed={f.note === n} className="chip chip-sm max-w-full"><span className="truncate leading-normal">{n}</span></button>)}
          </div>
        )}
      </Field>
    </Sheet>
  );
};

// 佳欣儲蓄：餘額 → 存入／提領兩顆大按鈕 → 餘額走勢 → 依年份的紀錄
const PartnerView = ({ partnerTransactions, loading = false, onSave, onRemove }) => {
  const [sheet, setSheet] = useState(null);
  const sorted = useMemo(() => [...partnerTransactions].sort((a, b) => (a.date < b.date ? 1 : -1)), [partnerTransactions]);
  const balance = partnerTransactions.reduce((s, t) => s + signed(t), 0);
  const year = new Date().getFullYear();
  const thisYear = partnerTransactions.filter((t) => String(t.date).startsWith(`${year}-`));
  const yIn = sum(thisYear.filter((t) => t.type !== 'expense'));
  const yOut = sum(thisYear.filter((t) => t.type === 'expense'));

  // 每月月底的餘額
  const trend = useMemo(() => {
    if (!sorted.length) return [];
    const asc = [...sorted].reverse();
    const first = asc[0].date.slice(0, 7);
    const lastYm = getTodayString().slice(0, 7);
    const pts = [];
    let [yy, mm] = first.split('-').map(Number);
    let bal = 0; let idx = 0;
    for (let guard = 0; guard < 600; guard++) {
      const ym = `${yy}-${String(mm).padStart(2, '0')}`;
      while (idx < asc.length && asc[idx].date.slice(0, 7) <= ym) { bal += signed(asc[idx]); idx++; }
      pts.push({ x: `${String(yy).slice(2)}/${mm}`, y: bal });
      if (ym >= lastYm) break;
      mm++; if (mm > 12) { mm = 1; yy++; }
    }
    return pts;
  }, [sorted]);

  const byYear = useMemo(() => {
    const map = new Map();
    for (const t of sorted) { const y = t.date.slice(0, 4); if (!map.has(y)) map.set(y, []); map.get(y).push(t); }
    return [...map.entries()];
  }, [sorted]);
  // 平常只展開最近的那一年，其他年份收著；這裡記的是「點過、和平常相反」的年份
  const [flipped, setFlipped] = useState(() => new Set());
  const toggleYear = (y) => setFlipped((s) => { const n = new Set(s); if (n.has(y)) n.delete(y); else n.add(y); return n; });

  const openNew = (type) => setSheet({ id: null, type, amount: '', date: getTodayString(), note: '' });
  const save = (data, id) => { onSave('partner_savings', data, id, id ? '已更新' : data.type === 'expense' ? '已記下提領' : '已存入'); setSheet(null); };

  if (loading) return <ViewLoader label="載入儲蓄資料..." />;
  return (
    <div className="space-y-6 stagger">
      <Hero label="佳欣儲蓄餘額" amount={balance} id="partner-balance" tone={balance < 0 ? 'text-red-700' : ''} tint="tint-rose"
        sub={<>{year} 年存入 <b className="font-num text-emerald-700">{fmt(yIn)}</b>・提領 <b className={`font-num ${yOut > 0 ? 'text-red-700' : ''}`}>{fmt(yOut)}</b></>}>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => openNew('saving')} className="btn btn-ink h-[52px] text-[16px]"><UiIcon name="plus" tight />存入</button>
          <button type="button" onClick={() => openNew('expense')} className="btn btn-glass h-[52px] text-[16px]"><UiIcon name="minus" tight />提領</button>
        </div>
      </Hero>

      {trend.length > 0 && (
        <Section title="餘額走勢">
          <Card leaf className="px-4 pt-4 pb-2.5"><LineChart points={trend} color="#BA7A7E" /></Card>
        </Section>
      )}

      <Section title="紀錄" extra={partnerTransactions.length > 0 && <Pill>{partnerTransactions.length} 筆</Pill>}>
        {byYear.length === 0 ? <Empty>還沒有紀錄，從上面的「存入」開始</Empty> : (
          <div className="space-y-4">
            {byYear.map(([y, list], i) => {
              const open = (i === 0) !== flipped.has(y);
              const net = list.reduce((s, t) => s + signed(t), 0);
              return (
                <Divided key={y}>
                  <GroupHead title={`${y} 年`} sub={`${list.length} 筆`} right={<span className={net >= 0 ? 'text-emerald-700' : 'text-red-700'}>{fmtSigned(net)}</span>} open={open} onClick={() => toggleYear(y)} />
                  {open && list.map((t) => {
                    const out = t.type === 'expense';
                    return (
                      <Row key={t.id} left={<IconDot round icon={out ? 'withdraw' : 'deposit'} tone={out ? 'red' : 'emerald'} />}
                        title={t.note || (out ? '提領' : '存入')} sub={t.date.replace(/-/g, '/')}
                        right={<span className={out ? 'text-red-700' : 'text-emerald-700'}>{out ? '−' : '+'}{fmt(t.amount)}</span>}
                        onClick={() => setSheet({ ...t, amount: Number(t.amount) })} />
                    );
                  })}
                </Divided>
              );
            })}
          </div>
        )}
      </Section>

      {sheet && <PartnerSheet key={sheet.id || sheet.type} initial={sheet} all={partnerTransactions} onSave={save} onDelete={(id) => { setSheet(null); onRemove('partner_savings', id, '確定刪除這筆紀錄？'); }} onClose={() => setSheet(null)} />}
    </div>
  );
};

export { PartnerView };
