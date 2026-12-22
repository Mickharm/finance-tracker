import { useState, useEffect, useMemo, useCallback } from 'react';
import { onSnapshot, doc, setDoc } from 'firebase/firestore';
import { ViewLoader } from '../components/ui';
import { UiIcon } from '../components/UiIcon';
import { HOLDINGS_GROUP_TONES } from '../lib/constants';
import { LEDGER_ID } from '../lib/firebase';
import { FINNHUB_API_KEY, getCachedPrices, getTodayString, setCachedPrices } from '../lib/utils';
import { fmt, fmtSigned, pct } from '../lib/format';
import { StackTube } from '../components/glass';
import {
  Chips, DateInput, Divided, Dot, Empty, Field, GroupHead, Hero, HeroButton, Pill, Row, Section, Sheet, SmallInput, TextInput, Tile,
} from '../components/v2';

const statOf = (s, prices) => {
  const shares = s.purchases.reduce((a, p) => a + Number(p.shares), 0);
  const cost = s.purchases.reduce((a, p) => a + Number(p.shares) * Number(p.price), 0);
  const q = prices[s.symbol];
  const price = q?.price || 0;
  const value = price > 0 ? shares * price : cost;
  const change = q?.change || 0;
  const day = price > 0 ? value - value / (1 + change / 100) : 0;
  return { shares, cost, avg: shares ? cost / shares : 0, price, value, pnl: price > 0 ? value - cost : 0, change, day, hasPrice: price > 0 };
};
const upDown = (n) => (n > 0 ? 'text-emerald-700' : n < 0 ? 'text-red-700' : '');
const count = (n) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 5 });      // 股數：可以是零股
const clock = (d) => d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }).replace(/^(\D+)(\d)/, '$1 $2');      // 下午 12:20
const HAIR = { boxShadow: 'inset 0 0.5px 0 0 var(--hair)' };

// 買入抽屜：選群組（或新開一個）→ 代碼（可點既有的）→ 股數、價格
const BuySheet = ({ groups, initial, onSave, onClose }) => {
  const [groupId, setGroupId] = useState(initial.groupId || groups[0]?.id || '__new');
  const [newGroup, setNewGroup] = useState('');
  const [symbol, setSymbol] = useState(initial.symbol || '');
  const [date, setDate] = useState(getTodayString());
  const [shares, setShares] = useState('');
  const [price, setPrice] = useState('');
  const known = groups.flatMap((g) => (g.stocks || []).map((s) => [s.symbol, g.id]));
  const pickSymbol = (sym) => { setSymbol(sym); const hit = known.find(([s]) => s === sym); if (hit) setGroupId(hit[1]); };
  const total = Number(shares) * Number(price);
  const ok = symbol.trim() && Number(shares) > 0 && Number(price) > 0 && (groupId !== '__new' || newGroup.trim());
  return (
    <Sheet title="記一筆買入" onClose={onClose} submitDisabled={!ok} submitLabel={total > 0 ? `買入 ${fmt(total, 2)}` : '買入'}
      onSubmit={() => onSave({ groupId, newGroup: newGroup.trim(), symbol: symbol.trim().toUpperCase(), purchase: { id: Date.now().toString(), date, shares: Number(shares), price: Number(price) } })}>
      <Field label="代碼">
        <TextInput value={symbol} onChange={(v) => pickSymbol(v.toUpperCase())} autoFocus={!initial.symbol} placeholder="例如 VOO" autoCapitalize="characters" autoCorrect="off" spellCheck={false} className="font-num !text-[17px] font-bold tracking-wide placeholder:font-medium placeholder:tracking-normal" />
        {known.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2.5">
            {known.map(([s]) => <button key={s} type="button" onClick={() => pickSymbol(s)} aria-pressed={symbol === s} className="chip chip-sm font-num">{s}</button>)}
          </div>
        )}
      </Field>
      <Field label="放在哪個群組">
        <Chips options={[...groups.map((g) => [g.id, <span key={g.id} className="truncate max-w-[60vw]">{g.name}</span>]), ['__new', <><UiIcon name="plus" tight />新群組</>]]} value={groupId} onChange={setGroupId} />
        {groupId === '__new' && <TextInput value={newGroup} onChange={setNewGroup} placeholder="新群組的名稱" className="mt-2.5" />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <SmallInput label="股數" inputMode="decimal" value={shares} onChange={(e) => setShares(e.target.value.replace(/[^\d.]/g, ''))} placeholder="10" suffix="股" />
        <SmallInput label="每股價格" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))} placeholder="480.50" suffix="USD" />
      </div>
      <Field label="日期"><DateInput value={date} onChange={setDate} /></Field>
    </Sheet>
  );
};

// 單一持股：數字一覽＋每筆買入（可刪）
const StockSheet = ({ stock, st, onBuyMore, onDeletePurchase, onDeleteStock, onClose }) => {
  const cells = [
    ['市值', fmt(st.value)], ['損益', fmtSigned(st.pnl), upDown(st.pnl)], ['報酬', st.cost ? pct((st.pnl / st.cost) * 100) : '—', upDown(st.pnl)],
    ['股數', count(st.shares)], ['均價', fmt(st.avg, 2)], ['現價', st.hasPrice ? fmt(st.price, 2) : '—'],
  ];
  return (
    <Sheet title={stock.symbol} onClose={onClose} onSubmit={onBuyMore} submitLabel="再買一筆" onDelete={onDeleteStock} deleteLabel="刪除持股">
      <Tile className="grid grid-cols-3 gap-x-2 gap-y-3.5">
        {cells.map(([l, v, tone = '']) => (
          <div key={l} className="min-w-0">
            <div className="text-[12px] leading-tight font-semibold text-slate-500">{l}</div>
            <div className={`mt-1 font-num leading-tight font-bold tabular-nums tracking-tight whitespace-nowrap ${v.length > 10 ? 'text-[14px]' : 'text-[17px]'} ${tone || 'text-slate-900'}`}>{v}</div>
          </div>
        ))}
      </Tile>
      <Divided>
        <GroupHead title="買入紀錄" right={`成本 ${fmt(st.cost)}`} />
        {stock.purchases.length === 0 && <Empty small bare>還沒有買入紀錄</Empty>}
        {[...stock.purchases].sort((a, b) => (a.date < b.date ? 1 : -1)).map((p) => (
          <div key={p.id} className="row bare !pr-2">
            <div className="flex-1 min-w-0">
              <div className="row-t font-num tracking-tight">{count(p.shares)} 股 × {fmt(p.price, 2)}</div>
              <div className="row-s">{p.date.replace(/-/g, '/')}</div>
            </div>
            <div className="row-n shrink-0">{fmt(Number(p.shares) * Number(p.price))}</div>
            <button type="button" onClick={() => onDeletePurchase(p.id)} className="icon-btn shrink-0 -ml-2 !text-[rgba(58,46,38,.36)] active:!text-red-700" aria-label="刪除這筆買入"><UiIcon name="close" tight /></button>
          </div>
        ))}
      </Divided>
    </Sheet>
  );
};

const GroupSheet = ({ group, onRename, onDelete, onClose }) => {
  const [name, setName] = useState(group?.name || '');
  const inside = (group?.stocks || []).length;
  return (
    <Sheet title={group ? '編輯群組' : '新增群組'} onClose={onClose} submitDisabled={!name.trim()} onSubmit={() => onRename(name.trim())}
      onDelete={group ? onDelete : undefined} deleteLabel="刪除群組">
      <Field label="群組名稱">
        <TextInput value={name} onChange={setName} autoFocus placeholder="例如：核心 ETF" />
        {inside > 0 && <p className="mt-2.5 text-[13px] leading-normal font-medium text-slate-500">刪除群組會一起刪掉裡面 {inside} 檔持股的買入紀錄。</p>}
      </Field>
    </Sheet>
  );
};

// 清單列最前面：代號寫在一小片紙上，下面是它佔全部市值多少
const Ticker = ({ symbol, share }) => (
  <span className="shrink-0 w-14 text-center">
    <span className="slip h-8 px-1 rounded-[10px] justify-center font-num text-[12px] font-bold tracking-tight"><span className="truncate">{symbol}</span></span>
    <span className="block mt-1.5 font-num text-[11px] leading-none font-semibold tabular-nums whitespace-nowrap text-slate-500">{share}</span>
  </span>
);

// 持股：總市值與損益 → 群組比例 → 各群組持股（點一檔看細節）→ 群組管理
const InvestmentTabView = ({ user, db, appId, requestConfirmation }) => {
  const [groups, setGroups] = useState([]);
  const [prices, setPrices] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [pricesLoading, setPricesLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [sheet, setSheet] = useState(null);

  const holdingsRef = useMemo(() => (user ? doc(db, 'artifacts', appId, 'ledgers', LEDGER_ID, 'settings', 'holdings_config') : null), [user, db, appId]);

  const fetchPrices = useCallback(async (gs, force = false) => {
    const symbols = new Set();
    gs.forEach((g) => (g.stocks || []).forEach((s) => { if (s.symbol?.trim()) symbols.add(s.symbol.trim().toUpperCase()); }));
    if (symbols.size === 0) { setLastUpdated(new Date()); return; }
    setPricesLoading(true);
    const cached = force ? {} : getCachedPrices();
    const next = {};
    const toFetch = [];
    for (const sym of symbols) { if (cached[sym]) next[sym] = cached[sym]; else toFetch.push(sym); }
    for (const sym of toFetch) {
      try {
        const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${sym}&token=${FINNHUB_API_KEY}`);
        if (res.ok) { const data = await res.json(); if (data.c) next[sym] = { price: data.c, change: data.dp || 0 }; }
      } catch (e) { console.warn(e); }
      await new Promise((r) => setTimeout(r, 100));
    }
    if (toFetch.length > 0) setCachedPrices(next);
    setPrices((prev) => ({ ...prev, ...next }));
    setLastUpdated(new Date());
    setPricesLoading(false);
  }, []);

  useEffect(() => {
    if (!holdingsRef) return undefined;
    return onSnapshot(holdingsRef, (s) => {
      if (!s.exists() && s.metadata.fromCache) return; // 離線又沒有快取，不是真的沒有持股：存檔是整份寫入，會把真的蓋掉
      const gs = s.exists() ? (s.data().groups || []) : [];
      setGroups(gs);
      setLoaded(true);
      if (gs.length > 0) fetchPrices(gs);
    });
  }, [holdingsRef, fetchPrices]);

  const save = (next) => { setGroups(next); if (holdingsRef) setDoc(holdingsRef, { groups: next }).catch((e) => console.error('holdings sync failed:', e)); };

  const summary = useMemo(() => {
    const byGroup = groups.map((g, gi) => {
      const stocks = (g.stocks || []).map((s, idx) => ({ s, idx, st: statOf(s, prices) })).sort((a, b) => b.st.value - a.st.value);
      const total = (k) => stocks.reduce((a, x) => a + x.st[k], 0);
      return { g, gi, stocks, value: total('value'), cost: total('cost'), day: total('day'), tone: HOLDINGS_GROUP_TONES[gi % HOLDINGS_GROUP_TONES.length] };
    });
    const all = (k) => byGroup.reduce((a, x) => a + x[k], 0);
    return { cost: all('cost'), value: all('value'), day: all('day'), pnl: all('value') - all('cost'), byGroup };
  }, [groups, prices]);

  const buy = ({ groupId, newGroup, symbol, purchase }) => {
    let next = groups.map((g) => ({ ...g, stocks: [...(g.stocks || [])] }));
    let gid = groupId;
    if (gid === '__new') { gid = Date.now().toString(); next.push({ id: gid, name: newGroup, stocks: [] }); }
    // 這個代碼已在別的群組：就記在原本那檔
    const owner = next.find((g) => g.stocks.some((s) => s.symbol === symbol));
    const target = owner || next.find((g) => g.id === gid);
    target.stocks = target.stocks.some((s) => s.symbol === symbol)
      ? target.stocks.map((s) => (s.symbol === symbol ? { ...s, purchases: [...s.purchases, purchase] } : s))
      : [...target.stocks, { symbol, purchases: [purchase] }];
    next = next.map((g) => (g.id === target.id ? target : g));
    save(next);
    fetchPrices(next);
    setSheet(null);
  };
  const requestDelete = (message, onConfirm) => requestConfirmation({ title: '確認刪除', message, confirmText: '刪除', confirmColor: 'bg-rose-500', onConfirm });
  const deletePurchase = (gid, symbol, pid) => requestDelete('確定刪除這筆買入紀錄？', () => {
    save(groups.map((g) => (g.id === gid ? { ...g, stocks: g.stocks.map((s) => (s.symbol === symbol ? { ...s, purchases: s.purchases.filter((p) => p.id !== pid) } : s)) } : g)));
  });
  const deleteStock = (gid, symbol) => { setSheet(null); requestDelete(`確定刪除 ${symbol} 和它所有的買入紀錄？`, () => save(groups.map((g) => (g.id === gid ? { ...g, stocks: g.stocks.filter((s) => s.symbol !== symbol) } : g)))); };
  const saveGroup = (gid, name) => { save(gid ? groups.map((g) => (g.id === gid ? { ...g, name } : g)) : [...groups, { id: Date.now().toString(), name, stocks: [] }]); setSheet(null); };
  const deleteGroup = (gid) => { setSheet(null); requestDelete('確定刪除這個群組和裡面的持股？', () => save(groups.filter((g) => g.id !== gid))); };

  if (!loaded) return <ViewLoader label="載入持股資料..." />;
  const live = sheet?.kind === 'stock' ? groups.find((g) => g.id === sheet.gid)?.stocks?.find((s) => s.symbol === sheet.symbol) : null;
  const filled = summary.byGroup.filter((x) => x.stocks.length > 0);
  const noQuote = summary.cost > 0 && !filled.some((x) => x.stocks.some(({ st }) => st.hasPrice));
  const lastFilled = filled[filled.length - 1];      // 說明放在最後一張有內容的清單卡底部

  return (
    <div className="space-y-6 stagger">
      <Hero label="持股市值（美金）" amount={summary.value} id="holdings-value"
        sub={noQuote ? (pricesLoading || !lastUpdated ? '正在抓最新報價…' : '現在抓不到報價，先用買入成本計算') : summary.cost > 0 ? (
          <>
            損益 <b className={`font-num whitespace-nowrap ${upDown(summary.pnl)}`}>{fmtSigned(summary.pnl)}（{pct((summary.pnl / summary.cost) * 100)}）</b>
            <span className="whitespace-nowrap">・今天 <b className={`font-num ${upDown(summary.day)}`}>{fmtSigned(summary.day)}</b></span>
          </>
        ) : '還沒有持股'}
        action={<HeroButton icon="plus" label="買入" onClick={() => setSheet({ kind: 'buy', initial: {} })} />}>
        <StackTube parts={summary.byGroup.map((x) => ({ key: x.g.id, value: x.value, tone: x.tone }))} />
        {filled.length > 0 && (
          <>
            <div className="flex flex-wrap gap-x-2.5 gap-y-2 mt-3 text-[12px] leading-tight font-semibold text-slate-500">
              {filled.filter((x) => x.value > 0).map((x) => (
                <span key={x.g.id} className="max-w-full flex items-center gap-1"><Dot tone={x.tone} className="mr-0.5" /><span className="min-w-0 truncate">{x.g.name}</span><b className="font-num tabular-nums text-slate-900">{((x.value / summary.value) * 100).toFixed(0)}%</b></span>
              ))}
            </div>
            <button type="button" onClick={() => fetchPrices(groups, true)} disabled={pricesLoading} className="press w-full h-11 mt-3.5 -mb-3 flex items-center gap-2 text-left text-[13px] font-medium text-slate-500" style={HAIR}>
              {pricesLoading || !lastUpdated
                ? <><span className="wait-dots" aria-hidden="true"><i /><i /><i /></span>抓取報價中</>
                : <><UiIcon name="refresh" tight />報價更新於{clock(lastUpdated)}，點一下重新抓</>}
            </button>
          </>
        )}
      </Hero>

      {summary.byGroup.map((x) => (
        <Section key={x.g.id}
          title={<button type="button" onClick={() => setSheet({ kind: 'group', group: x.g })} className="press max-w-full flex items-center gap-2 text-left"><Dot tone={x.tone} /><span className="min-w-0 truncate">{x.g.name}</span></button>}
          extra={x.stocks.length > 0 && <Pill className="shrink-0 font-num tabular-nums">{fmt(x.value)}{x.cost > 0 && <span className={upDown(x.value - x.cost)}>{pct(((x.value - x.cost) / x.cost) * 100)}</span>}</Pill>}>
          {x.stocks.length === 0 ? <Empty small>這個群組還沒有持股</Empty> : (
            <Divided className="[&>.row]:[--seat:68px]" foot={x === lastFilled && '價格旁是今天的漲跌。點群組名稱可以改名、刪除。'}>
              {x.stocks.map(({ s, st }) => (
                <Row key={s.symbol}
                  left={<Ticker symbol={s.symbol} share={summary.value ? `佔 ${((st.value / summary.value) * 100).toFixed(1)}%` : ''} />}
                  title={st.hasPrice
                    ? <span className="font-num">{fmt(st.price, 2)}<span className={`ml-1.5 text-[13px] ${upDown(st.change) || 'text-slate-500'}`}>{pct(st.change, 2)}</span></span>
                    : <span className="text-slate-500">{pricesLoading ? '抓取報價中' : '沒有報價'}</span>}
                  sub={`${count(st.shares)} 股・均 ${fmt(st.avg, 2)}`}
                  right={fmt(st.value)}
                  rightSub={st.hasPrice && st.cost ? <span className={upDown(st.pnl)}>{pct((st.pnl / st.cost) * 100)}</span> : null}
                  onClick={() => setSheet({ kind: 'stock', gid: x.g.id, symbol: s.symbol })} />
              ))}
            </Divided>
          )}
        </Section>
      ))}

      {groups.length === 0 && <Empty>按右上角「買入」記第一筆，會順便建立群組</Empty>}
      <button type="button" onClick={() => setSheet({ kind: 'group', group: null })} className="btn btn-glass w-full h-12 text-[15px]"><UiIcon name="plus" tight />新增群組</button>

      {sheet?.kind === 'buy' && <BuySheet groups={groups} initial={sheet.initial} onSave={buy} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'stock' && live && (
        <StockSheet stock={live} st={statOf(live, prices)} onClose={() => setSheet(null)}
          onBuyMore={() => setSheet({ kind: 'buy', initial: { groupId: sheet.gid, symbol: sheet.symbol } })}
          onDeletePurchase={(pid) => deletePurchase(sheet.gid, sheet.symbol, pid)}
          onDeleteStock={() => deleteStock(sheet.gid, sheet.symbol)} />
      )}
      {sheet?.kind === 'group' && (
        <GroupSheet key={sheet.group?.id || 'new'} group={sheet.group} onClose={() => setSheet(null)}
          onRename={(name) => saveGroup(sheet.group?.id, name)} onDelete={() => deleteGroup(sheet.group.id)} />
      )}
    </div>
  );
};

export { InvestmentTabView };
