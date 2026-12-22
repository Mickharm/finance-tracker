import { useState, useEffect, useMemo } from 'react';
import { collection, addDoc, query, orderBy, onSnapshot, deleteDoc, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ViewLoader } from '../components/ui';
import { DEFAULT_PRINCIPAL_CONFIG } from '../lib/constants';
import { LEDGER_ID } from '../lib/firebase';
import { getTodayString } from '../lib/utils';
import { fmt, fmtSigned, pct, short } from '../lib/format';
import { Money, StackTube } from '../components/glass';
import { Seal } from '../components/Seal';
import {
  AddButton, Card, DateInput, Divided, Dot, Empty, Field, Figure, GroupHead, Hero, HeroButton, IconDot, LineChart, LinkButton, MoneyInput, Pill, Row, Section, Sheet, TextInput,
} from '../components/v2';

const GROUPS = [
  { section: 'assets', key: 'bank', label: '銀行帳戶', short: '銀行', tone: 'emerald', art: 'ico-bank' },
  { section: 'assets', key: 'invest', label: '投資', short: '投資', tone: 'indigo', art: 'ico-invest' },
  { section: 'liabilities', key: 'encumbrance', label: '房價圈存（負債）', short: '負債', tone: 'orange', art: 'cat-mortgage' },
];
// 每一列前面的圖先看名稱，對不到就用那一組的
const artOf = (g, name) => (g.key === 'invest' && /虛擬|加密|幣/.test(name) ? 'ico-crypto' : g.key === 'encumbrance' && /儲蓄/.test(name) ? 'ico-piggy' : g.art);
const HAIR = { boxShadow: 'inset 0 0.5px 0 0 var(--hair)' };
const sumOf = (list) => (list || []).reduce((s, i) => s + (Number(i.amount) || 0), 0);
const dateLabel = (iso) => { const d = new Date(iso); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
const minus = (s) => String(s).replace('-', '−');                      // 負號和其他金額用同一種
const upDown = (n) => (n > 0 ? 'text-emerald-700' : n < 0 ? 'text-red-700' : '');

const ItemSheet = ({ initial, onSave, onDelete, onClose }) => {
  const isNew = initial.idx === null;
  const [name, setName] = useState(initial.name || '');
  const [amount, setAmount] = useState(isNew ? '' : Number(initial.amount) || 0);
  return (
    <Sheet title={`${isNew ? '新增' : '修改'}${initial.label}`} onClose={onClose} submitDisabled={!name.trim()}
      onSubmit={() => onSave(name.trim(), Number(amount) || 0)} onDelete={isNew ? undefined : onDelete}>
      <Field label="名稱">
        <TextInput value={name} onChange={setName} autoFocus={isNew} placeholder="例如：郵局、台股帳戶" />
      </Field>
      <Field label="目前金額">
        <MoneyInput value={amount} onChange={setAmount} autoFocus={!isNew} />
        {initial.prev !== undefined && <div className="mt-2 text-right text-[13px] font-medium text-slate-500">上次結算 <span className="font-num font-semibold text-slate-900">{fmt(initial.prev)}</span></div>}
      </Field>
    </Sheet>
  );
};

// 淨值：現在淨值 → 組成 → 走勢 → 各帳戶（點一列改金額）→ 結算紀錄
const PrincipalView = ({ user, db, appId, requestDelete }) => {
  const [config, setConfig] = useState(null); // 還沒讀到是 null，不先放預設值：存檔是整份寫入，會把真的帳戶蓋掉
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState(null); // { kind: 'item', ... } | { kind: 'snapshot' } | { kind: 'record', rec }
  const [snapDate, setSnapDate] = useState(getTodayString());
  const [showAll, setShowAll] = useState(false);

  const configRef = useMemo(() => (user ? doc(db, 'artifacts', appId, 'ledgers', LEDGER_ID, 'settings', 'principal_config') : null), [user, db, appId]);
  useEffect(() => {
    if (!configRef) return undefined;
    const unsubConfig = onSnapshot(configRef, (s) => {
      if (s.exists()) setConfig(s.data());
      else if (!s.metadata.fromCache) setDoc(configRef, DEFAULT_PRINCIPAL_CONFIG); // 伺服器也說沒有才建立；離線又沒有快取時，看起來也像「沒有」
    });
    const q = query(collection(db, 'artifacts', appId, 'ledgers', LEDGER_ID, 'principal_history'), orderBy('date', 'desc'));
    const unsubHistory = onSnapshot(q, (s) => { setHistory(s.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); });
    return () => { unsubConfig(); unsubHistory(); };
  }, [configRef, db, appId]);

  const items = (g) => config?.[g.section]?.[g.key] || [];
  const totals = Object.fromEntries(GROUPS.map((g) => [g.key, sumOf(items(g))]));
  const assets = totals.bank + totals.invest;
  const liab = totals.encumbrance;
  const net = assets - liab;
  const last = history[0];
  const diff = last ? net - Number(last.netPrincipal) : null;
  const settledToday = !!last && dateLabel(last.date) === dateLabel(getTodayString());
  const prevAmount = (g, name) => {
    const list = last?.details?.[g.section]?.[g.key];
    const hit = (list || []).find((i) => i.name === name);
    return hit ? Number(hit.amount) || 0 : undefined;
  };

  const trend = useMemo(() => {
    const pts = [...history].reverse().map((h) => ({ x: dateLabel(h.date).slice(2), y: Number(h.netPrincipal) || 0 }));
    if (pts.length && pts[pts.length - 1].y !== net) pts.push({ x: '現在', y: net });
    return pts;
  }, [history, net]);

  const write = (next) => { setConfig(next); setDoc(configRef, next).catch((e) => console.error('principal sync failed:', e)); };
  const saveItem = (g, idx, name, amount) => {
    const next = JSON.parse(JSON.stringify(config));
    if (!next[g.section]) next[g.section] = {};
    if (!next[g.section][g.key]) next[g.section][g.key] = [];
    if (idx === null) next[g.section][g.key].push({ name, amount });
    else next[g.section][g.key][idx] = { ...next[g.section][g.key][idx], name, amount };
    write(next);
    setSheet(null);
  };
  const removeItem = (g, idx) => {
    setSheet(null);
    requestDelete('確定刪除這個項目？', () => {
      const next = JSON.parse(JSON.stringify(config));
      next[g.section][g.key] = next[g.section][g.key].filter((_, i) => i !== idx);
      write(next);
    });
  };
  const snapshot = () => {
    addDoc(collection(db, 'artifacts', appId, 'ledgers', LEDGER_ID, 'principal_history'), {
      date: new Date(snapDate).toISOString(), netPrincipal: net, details: config, createdAt: serverTimestamp(),
    }).catch((e) => console.error('snapshot sync failed:', e));
    setSheet(null);
  };
  const deleteRecord = (id) => { setSheet(null); requestDelete('確定刪除這筆結算紀錄？', () => deleteDoc(doc(db, 'artifacts', appId, 'ledgers', LEDGER_ID, 'principal_history', id))); };

  if (loading || !config) return <ViewLoader label="載入淨值資料..." />;
  const shownHistory = showAll ? history : history.slice(0, 5);
  const lastFilled = GROUPS.findLast((g) => items(g).length > 0);      // 說明放在最後一張有內容的清單卡底部

  return (
    <div className="space-y-6 stagger">
      <Hero label="目前淨值" amount={net} id="principal-net"
        sub={last ? <>比 {dateLabel(last.date)} 結算 <b className={`font-num ${upDown(diff)}`}>{fmtSigned(diff)}</b>{Number(last.netPrincipal) ? `（${pct((diff / Math.abs(last.netPrincipal)) * 100)}）` : ''}</> : '還沒有結算過'}
        action={<HeroButton icon="stamp" label="結算" onClick={() => { setSnapDate(getTodayString()); setSheet({ kind: 'snapshot' }); }} />}
        seal={settledToday && <Seal text="結算" stamp />}>
        <StackTube parts={assets > 0 ? GROUPS.slice(0, 2).map((g) => ({ key: g.key, value: totals[g.key], tone: g.tone })) : []} />
        {liab > 0 && assets > 0 && (
          <div className="mt-1.5" style={{ width: `${Math.min(100, (liab / assets) * 100)}%` }}>
            <StackTube height={6} parts={[{ key: 'liab', value: liab, tone: 'orange' }]} />
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 mt-4">
          {GROUPS.map((g) => <Figure key={g.key} label={<span className="inline-flex items-center gap-1.5"><Dot tone={g.tone} />{g.short}</span>}>{minus(short(totals[g.key]))}</Figure>)}
        </div>
        <div className={`mt-4 pt-3.5 text-[13px] leading-normal font-medium text-slate-500 ${settledToday ? 'pr-12' : ''}`} style={HAIR}>總資產 <span className="font-num font-semibold text-slate-900">{fmt(assets)}</span>・負債比 <span className="font-num font-semibold text-slate-900">{assets > 0 ? minus(((liab / assets) * 100).toFixed(1)) : 0}%</span></div>
      </Hero>

      <Section title="淨值走勢">
        <Card leaf className="px-4 pt-4 pb-2.5"><LineChart points={trend} /></Card>
      </Section>

      {GROUPS.map((g) => (
        <Section key={g.key} title={g.label}
          extra={<span className="flex items-center gap-2 shrink-0"><Pill className="font-num tabular-nums">{fmt(totals[g.key])}</Pill>
            <AddButton label={`新增${g.label}`} onClick={() => setSheet({ kind: 'item', g, idx: null, label: g.label.replace('（負債）', ''), name: '', amount: '' })} /></span>}>
          {items(g).length === 0 ? <Empty small>還沒有項目</Empty> : (
            <Divided foot={g === lastFilled && '右邊的小字是和上次結算比的變化。金額改完就會存，按「結算」才會留下一筆紀錄。'}>
              {items(g).map((it, idx) => {
                const prev = prevAmount(g, it.name);
                const d = prev === undefined ? null : (Number(it.amount) || 0) - prev;
                return (
                  <Row key={`${it.name}-${idx}`} left={<IconDot art={artOf(g, it.name || '')} />} title={it.name || '（未命名）'}
                    right={fmt(it.amount)}
                    rightSub={d ? <span className={upDown(g.section === 'liabilities' ? -d : d)}>{fmtSigned(d)}</span> : prev === undefined ? '新項目' : '沒變'}
                    onClick={() => setSheet({ kind: 'item', g, idx, label: g.label.replace('（負債）', ''), name: it.name, amount: it.amount, prev })} />
                );
              })}
            </Divided>
          )}
        </Section>
      ))}

      <Section title="結算紀錄" extra={history.length > 5 && <LinkButton onClick={() => setShowAll(!showAll)}>{showAll ? '收起' : `全部 ${history.length} 筆`}</LinkButton>}>
        {history.length === 0 ? <Empty>還沒有結算紀錄</Empty> : (
          <Divided>
            {shownHistory.map((rec) => {
              const prev = history[history.indexOf(rec) + 1];
              const g = prev ? Number(rec.netPrincipal) - Number(prev.netPrincipal) : null;
              return (
                <Row key={rec.id} title={<span className="font-num">{fmt(rec.netPrincipal)}</span>} sub={dateLabel(rec.date)}
                  right={g !== null ? <span className={upDown(g)}>{fmtSigned(g)}</span> : <span className="font-sans text-[14px] font-medium text-slate-500">第一筆</span>}
                  onClick={() => setSheet({ kind: 'record', rec })} />
              );
            })}
          </Divided>
        )}
      </Section>

      {sheet?.kind === 'item' && (
        <ItemSheet key={`${sheet.g.key}-${sheet.idx}`} initial={sheet} onClose={() => setSheet(null)}
          onSave={(name, amount) => saveItem(sheet.g, sheet.idx, name, amount)} onDelete={() => removeItem(sheet.g, sheet.idx)} />
      )}
      {sheet?.kind === 'snapshot' && (
        <Sheet title="結算淨值" onClose={() => setSheet(null)} onSubmit={snapshot} submitLabel={`記下 ${fmt(net)}`}>
          <p className="text-[15px] leading-relaxed font-medium text-slate-500">把目前每個帳戶的金額存成一筆紀錄，之後可以看走勢，也能比較每個帳戶的變化。</p>
          <Field label="結算日期"><DateInput value={snapDate} onChange={setSnapDate} /></Field>
          <Divided foot={diff !== null && <span className="flex items-baseline justify-between gap-3">比上次結算<b className={`font-num text-[16px] leading-none tabular-nums ${upDown(diff) || 'text-slate-900'}`}>{fmtSigned(diff)}</b></span>}>
            {GROUPS.map((g) => <Row key={g.key} left={<IconDot art={g.art} />} title={g.label} right={fmt(totals[g.key])} />)}
          </Divided>
        </Sheet>
      )}
      {sheet?.kind === 'record' && (
        <Sheet title={`${dateLabel(sheet.rec.date)} 的結算`} onClose={() => setSheet(null)} onDelete={() => deleteRecord(sheet.rec.id)} deleteLabel="刪除這筆">
          <Money value={sheet.rec.netPrincipal} className="money-hero money-ink" />
          {GROUPS.map((g) => {
            const list = sheet.rec.details?.[g.section]?.[g.key] || [];
            if (!list.length) return null;
            return (
              <Divided key={g.key}>
                <GroupHead title={g.label} right={fmt(sumOf(list))} />
                {list.map((it, i) => <Row key={i} title={it.name || '（未命名）'} right={fmt(it.amount)} />)}
              </Divided>
            );
          })}
        </Sheet>
      )}
    </div>
  );
};

export { PrincipalView };
