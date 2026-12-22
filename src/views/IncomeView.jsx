import { useMemo, useState } from 'react';
import { ViewLoader } from '../components/ui';
import { UiIcon } from '../components/UiIcon';
import { INCOME_CATEGORIES } from '../lib/constants';
import { getTodayString } from '../lib/utils';
import { getDevicePayer } from '../lib/quickAdd';
import { fmt, pct, PEOPLE } from '../lib/format';
import { StackTube } from '../components/glass';
import {
  Card, Chips, DateInput, DatePick, Divided, Empty, Field, GroupHead, Hero, HeroButton, IconDot, LinkButton, MoneyInput, PersonDot, PersonName, PersonPick, Pill, Row, Section, Sheet, TextInput, Tile, YearSwitch,
} from '../components/v2';

const CAT_LABEL = { 薪水: '薪水', 年終獎金: '年終', 激勵獎金: '激勵', 其他獎金: '其他' };
const CAT_ART = { 薪水: 'ico-salary', 年終獎金: 'ico-bonus', 激勵獎金: 'ico-bonus' }; // 其他的都用金幣
const PERSON_TONES = [['myself', 'blue'], ['partner', 'rose']];
const HAIR = { boxShadow: 'inset 0 0.5px 0 0 var(--hair)' };
const ownerOf = (r) => (r.owner === 'partner' ? 'partner' : 'myself');
const sum = (list) => list.reduce((s, i) => s + (Number(i.amount) || 0), 0);
const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const upDown = (n) => (n >= 0 ? 'text-emerald-700' : 'text-red-700');

// 記收入抽屜：選人 → 金額 → 分類；選「薪水」時可一鍵帶入上次或目前薪資
const IncomeSheet = ({ initial, incomes, salaryHistory, onSave, onDelete, onClose }) => {
  const [f, setF] = useState(initial);
  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const lastSalary = useMemo(() => incomes.filter((i) => ownerOf(i) === f.owner && i.category === '薪水' && i.id !== f.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0], [incomes, f.owner, f.id]);
  const currentSalary = useMemo(() => salaryHistory.filter((s) => ownerOf(s) === f.owner).sort((a, b) => (a.date < b.date ? 1 : -1))[0], [salaryHistory, f.owner]);
  const fills = [];
  if (f.category === '薪水') {
    if (lastSalary) fills.push([Number(lastSalary.amount), `同上次 ${fmt(lastSalary.amount)}`]);
    if (currentSalary && Number(currentSalary.amount) !== Number(lastSalary?.amount)) fills.push([Number(currentSalary.amount), `目前月薪 ${fmt(currentSalary.amount)}`]);
  }
  const ok = Number(f.amount) > 0 && f.date;
  return (
    <Sheet title={f.id ? '編輯收入' : '記一筆收入'} onClose={onClose} submitDisabled={!ok}
      onSubmit={() => onSave({ amount: Number(f.amount), category: f.category, owner: f.owner, date: f.date, note: f.note || '' }, f.id)}
      onDelete={f.id ? () => onDelete(f.id) : undefined}>
      <PersonPick value={f.owner} onChange={(owner) => set({ owner })} />
      <MoneyInput value={f.amount} onChange={(amount) => set({ amount })} autoFocus={!f.id} />
      {fills.length > 0 && (
        <div className="flex flex-wrap gap-2 justify-end -mt-1.5">
          {fills.map(([v, l]) => (
            <button key={l} type="button" onClick={() => set({ amount: v })} className="chip chip-sm tabular-nums">{l}</button>
          ))}
        </div>
      )}
      <Field label="分類"><Chips options={INCOME_CATEGORIES.map((c) => [c, c])} value={f.category} onChange={(category) => set({ category })} /></Field>
      <Field label="日期"><DatePick value={f.date} onChange={(date) => set({ date })} /></Field>
      <Field label="備註（可不填）">
        <TextInput value={f.note} onChange={(note) => set({ note })} placeholder="例如：11 月薪水、第三季獎金" />
      </Field>
    </Sheet>
  );
};

// 薪資抽屜：這個人的調薪歷程；上面新增或修改一筆
const SalarySheet = ({ owner, history, onSave, onDelete, onClose }) => {
  const blank = { id: null, amount: '', date: getTodayString() };
  const [f, setF] = useState(blank);
  const list = history.filter((s) => ownerOf(s) === owner).sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <Sheet title={`${PEOPLE[owner].name}的月薪`} onClose={onClose} submitLabel={f.id ? '更新這筆' : '記下調薪'} submitDisabled={!(Number(f.amount) > 0)}
      onSubmit={() => { onSave({ owner, amount: Number(f.amount), date: f.date }, f.id); setF(blank); }}
      onDelete={f.id ? () => { onDelete(f.id); setF(blank); } : undefined}>
      <MoneyInput value={f.amount} onChange={(amount) => setF((p) => ({ ...p, amount }))} />
      <Field label="生效日期"><DateInput value={f.date} onChange={(date) => setF((p) => ({ ...p, date }))} /></Field>
      <Field label={list.length ? '歷程（點一筆可以修改）' : '歷程'}>
        <Divided>
          {list.length === 0 && <Empty small bare>還沒有調薪紀錄</Empty>}
          {list.map((s, i) => {
            const prev = list[i + 1];
            const g = prev && Number(prev.amount) > 0 ? ((s.amount - prev.amount) / prev.amount) * 100 : null;
            return (
              <Row key={s.id} title={<span className="font-num">{fmt(s.amount)}</span>} sub={s.date.replace(/-/g, '/')} onClick={() => setF({ id: s.id, amount: Number(s.amount), date: s.date })}
                right={g !== null ? <span className={upDown(g)}>{pct(g)}</span> : <span className="font-sans text-[14px] font-medium text-slate-500">起薪</span>} />
            );
          })}
        </Divided>
      </Field>
    </Sheet>
  );
};

// 收入頁：今年收入 → 這個月薪水進帳了沒 → 每月長條（點月份篩選）→ 組成 → 月薪 → 明細
const IncomeView = ({ incomes, salaryHistory, loading = false, onSave, onRemove, onRequestHistory }) => {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const changeYear = (y) => { setYear(y); setSelMonth(null); if (onRequestHistory) { onRequestHistory(y); onRequestHistory(y - 1); } };
  const [selMonth, setSelMonth] = useState(null);
  const [sheet, setSheet] = useState(null); // { kind: 'income', initial } | { kind: 'salary', owner }

  const now = new Date();
  const isThisYear = year === now.getFullYear();
  const yearList = useMemo(() => incomes.filter((i) => String(i.date || '').startsWith(`${year}-`)), [incomes, year]);
  const total = sum(yearList);
  // 去年同期：今年看到今天為止；過去的年份就整年比
  const cutoff = isThisYear ? getTodayString().slice(5) : '12-31';
  const lastSame = sum(incomes.filter((i) => String(i.date || '').startsWith(`${year - 1}-`) && i.date.slice(5) <= cutoff));
  const yoy = lastSame > 0 ? ((total - lastSame) / lastSame) * 100 : null;

  const byPerson = { myself: sum(yearList.filter((i) => ownerOf(i) === 'myself')), partner: sum(yearList.filter((i) => ownerOf(i) === 'partner')) };
  const months = useMemo(() => Array.from({ length: 12 }, (_, m) => {
    const list = yearList.filter((i) => Number(i.date.slice(5, 7)) - 1 === m);
    return { myself: sum(list.filter((i) => ownerOf(i) === 'myself')), partner: sum(list.filter((i) => ownerOf(i) === 'partner')) };
  }), [yearList]);
  const monthMax = Math.max(1, ...months.map((m) => m.myself + m.partner));

  const scoped = selMonth === null ? yearList : yearList.filter((i) => Number(i.date.slice(5, 7)) - 1 === selMonth);
  const scopedTotal = sum(scoped);
  const cats = INCOME_CATEGORIES.map((c) => {
    const list = scoped.filter((i) => i.category === c);
    return { c, total: sum(list), myself: sum(list.filter((i) => ownerOf(i) === 'myself')), partner: sum(list.filter((i) => ownerOf(i) === 'partner')) };
  }).filter((r) => r.total > 0);
  const catMax = Math.max(1, ...cats.map((r) => r.total));

  // 本月薪水
  const ym = getTodayString().slice(0, 7);
  const salaryThisMonth = (owner) => incomes.find((i) => ownerOf(i) === owner && i.category === '薪水' && String(i.date).startsWith(ym));
  const latestSalary = (owner) => salaryHistory.filter((s) => ownerOf(s) === owner).sort((a, b) => (a.date < b.date ? 1 : -1));

  const grouped = (() => {
    const map = new Map();
    for (const i of [...scoped].sort((a, b) => (a.date < b.date ? 1 : -1))) {
      const k = i.date.slice(0, 7);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(i);
    }
    return [...map.entries()];
  })();

  const openNew = (patch = {}) => setSheet({ kind: 'income', initial: { id: null, owner: getDevicePayer() || 'myself', amount: '', category: '薪水', date: getTodayString(), note: '', ...patch } });
  const saveIncome = (data, id) => { onSave('incomes', data, id, id ? '已更新收入' : '已入帳'); setSheet(null); };
  const deleteIncome = (id) => { setSheet(null); onRemove('incomes', id, '確定刪除這筆收入？'); };

  if (loading) return <ViewLoader label="載入收入資料..." />;

  return (
    <div className="space-y-6 stagger">
      <Hero
        label={<YearSwitch year={year} onChange={changeYear} suffix=" 年收入" />}
        amount={total} id="income-total"
        sub={total === 0 ? (isThisYear ? '今年還沒有收入紀錄' : '這一年沒有收入紀錄') : yoy !== null ? <>比去年{isThisYear ? '同期' : ''} <b className={`font-num ${upDown(yoy)}`}>{pct(yoy)}</b>（{fmt(lastSame)}）</> : '去年沒有資料可以比'}
        action={<HeroButton icon="plus" label="記收入" onClick={() => openNew()} />}
      >
        <StackTube parts={PERSON_TONES.map(([k, tone]) => ({ key: k, value: byPerson[k], tone }))} />
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 mt-3 text-[13px] leading-tight">
          {PERSON_TONES.map(([k]) => (
            <span key={k} className="flex items-center gap-2"><PersonName owner={k} /><span className="font-num text-[16px] font-bold tabular-nums text-slate-900">{fmt(byPerson[k])}</span></span>
          ))}
        </div>
      </Hero>

      {isThisYear && (
        <Section title={`${now.getMonth() + 1} 月薪水`}>
          <div className="grid grid-cols-2 gap-3">
            {PERSON_TONES.map(([owner]) => {
              const got = salaryThisMonth(owner);
              const expect = latestSalary(owner)[0];
              return got ? (
                <Tile key={owner} tint={PEOPLE[owner].tint} onClick={() => setSheet({ kind: 'income', initial: { ...got, amount: Number(got.amount) } })}>
                  <span className="flex items-center justify-between gap-2">
                    <PersonName owner={owner} className="text-[14px]" />
                    <span className="tag tag-emerald font-num"><UiIcon name="tick" tight />{md(got.date)}</span>
                  </span>
                  <span className="figure block mt-2">{fmt(got.amount)}</span>
                </Tile>
              ) : (
                <button key={owner} type="button" onClick={() => openNew({ owner, amount: expect ? Number(expect.amount) : '' })} className="press btn-dashed !bg-[rgba(252,246,234,0.72)] p-[14px] text-left">
                  <span className="flex items-center justify-between gap-2">
                    <PersonName owner={owner} className="text-[14px]" />
                    <span className="tag tag-slate">還沒記</span>
                  </span>
                  <span className="flex items-center gap-1.5 mt-2 h-[25px] text-[15px] leading-none font-bold text-slate-900"><UiIcon name="plus" tight />{expect ? <>記 <span className="font-num">{fmt(expect.amount)}</span></> : '記薪水'}</span>
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {total > 0 && (
        <Section title="每月" extra={selMonth !== null && <LinkButton onClick={() => setSelMonth(null)}>看全年</LinkButton>}>
          <Card leaf>
            <div className="flex items-center gap-4 text-[12px] leading-none">
              {PERSON_TONES.map(([k]) => <PersonName key={k} owner={k} />)}
              <span className="font-semibold text-slate-500">單位：萬</span>
            </div>
            {/* 每月長條：下面士程、上面佳欣；點一根只看那個月 */}
            <div className="h-36 mt-8 -mx-1 grid grid-cols-12 gap-1.5">
              {months.map((m, i) => {
                const t = m.myself + m.partner;
                const on = selMonth === null || selMonth === i;
                return (
                  <button key={i} type="button" onClick={() => setSelMonth(selMonth === i ? null : i)} aria-label={`${i + 1} 月 ${fmt(t)}`} aria-pressed={selMonth === i}
                    className={`h-full min-w-0 flex flex-col justify-end transition-opacity duration-300 ${on ? '' : 'opacity-50'}`}>
                    {t > 0 && (
                      <>
                        <span className={`-mx-1.5 mb-1.5 font-num text-[11px] leading-none !tracking-[-0.05em] tabular-nums text-center whitespace-nowrap ${selMonth === i ? 'font-bold text-slate-900' : 'font-semibold text-slate-500'}`}>{t >= 1e6 ? Math.round(t / 1e4) : (t / 1e4).toFixed(1)}</span>
                        <span className="grow-y shrink-0 w-full min-h-[3px] flex flex-col-reverse gap-px overflow-hidden rounded-t-[4px]" style={{ height: `${(t / monthMax) * 100}%`, '--i': i, transformOrigin: '50% 100%' }}>
                          {PERSON_TONES.filter(([k]) => m[k] > 0).map(([k, tone]) => <span key={k} className={`vbar !rounded-none min-h-0 tone-${tone}`} style={{ flex: `${m[k]} 1 0px` }} />)}
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="h-px -mx-1" style={{ background: 'var(--hair)' }} />
            <div className="grid grid-cols-12 gap-1.5 mt-1.5 -mx-1">
              {months.map((_, i) => <span key={i} className={`font-num text-center text-[11px] leading-tight tabular-nums ${selMonth === i ? 'font-bold text-slate-900' : 'font-semibold text-slate-500'}`}>{i + 1}</span>)}
            </div>
            <div className="mt-3.5 pt-3 text-[13px] leading-normal font-medium text-slate-500" style={HAIR}>點一根長條，下面只看那個月。</div>
          </Card>
        </Section>
      )}

      {cats.length > 0 && (
        <Section title={selMonth === null ? '收入組成' : `${selMonth + 1} 月組成`} extra={<Pill className="font-num tabular-nums">{fmt(scopedTotal)}</Pill>}>
          <Divided>
            {cats.map((r) => (
              <div key={r.c} className="row !py-2.5">
                <IconDot art={CAT_ART[r.c] || 'ico-coins'} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="row-t min-w-0 truncate">{r.c}</span>
                    <span className="row-n shrink-0">{fmt(r.total)}<span className="ml-1.5 text-[12px] font-semibold text-slate-500">{Math.round((r.total / scopedTotal) * 100)}%</span></span>
                  </div>
                  {/* 很小的一段也留一點點寬度，才看得出是誰的 */}
                  <StackTube className="mt-1.5" height={6} total={catMax} parts={PERSON_TONES.map(([k, tone]) => ({ key: k, value: r[k] > 0 ? Math.max(r[k], catMax * 0.015) : 0, tone }))} />
                </div>
              </div>
            ))}
          </Divided>
        </Section>
      )}

      <Section title="月薪">
        <Divided>
          {PERSON_TONES.map(([owner]) => {
            const list = latestSalary(owner);
            const cur = list[0];
            const first = list[list.length - 1];
            const grow = cur && first && first !== cur && Number(first.amount) > 0 ? ((cur.amount - first.amount) / first.amount) * 100 : null;
            return (
              <Row key={owner} left={<PersonDot owner={owner} />} title={cur ? <span className="font-num">{fmt(cur.amount)}</span> : '還沒設定'} muted={!cur}
                sub={cur ? `${cur.date.slice(0, 7).replace('-', '/')} 起・調過 ${Math.max(0, list.length - 1)} 次` : '點這裡記下目前月薪'}
                right={grow !== null ? <span className={`inline-flex items-center gap-1.5 ${upDown(grow)}`}>{grow > 0 && <UiIcon name="rise" tight />}{pct(grow, 0)}</span> : !cur && <UiIcon name="plus" tight className="ml-auto" />}
                rightSub={grow !== null ? `從 ${fmt(first.amount)}` : null}
                onClick={() => setSheet({ kind: 'salary', owner })} />
            );
          })}
        </Divided>
      </Section>

      <Section title={selMonth === null ? '明細' : `${selMonth + 1} 月明細`} extra={scoped.length > 0 && <Pill>{scoped.length} 筆</Pill>}>
        {grouped.length === 0 ? <Empty>這段期間沒有收入紀錄</Empty> : (
          <div className="space-y-4">
            {grouped.map(([k, list]) => (
              <Divided key={k}>
                <GroupHead title={`${Number(k.slice(5))} 月`} right={fmt(sum(list))} />
                {list.map((i) => (
                  <Row key={i.id} left={<PersonDot owner={ownerOf(i)} />} title={i.note || i.category} sub={`${md(i.date)}・${CAT_LABEL[i.category] || i.category}`}
                    right={<span className="text-emerald-700">+{fmt(i.amount)}</span>}
                    onClick={() => setSheet({ kind: 'income', initial: { ...i, owner: ownerOf(i), amount: Number(i.amount) } })} />
                ))}
              </Divided>
            ))}
          </div>
        )}
      </Section>

      {sheet?.kind === 'income' && (
        <IncomeSheet initial={sheet.initial} incomes={incomes} salaryHistory={salaryHistory} onSave={saveIncome} onDelete={deleteIncome} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'salary' && (
        <SalarySheet owner={sheet.owner} history={salaryHistory}
          onSave={(data, id) => onSave('salary_history', data, id, id ? '已更新月薪' : '已記下調薪')}
          onDelete={(id) => onRemove('salary_history', id, '確定刪除這筆調薪紀錄？')}
          onClose={() => setSheet(null)} />
      )}
    </div>
  );
};

export { IncomeView };
