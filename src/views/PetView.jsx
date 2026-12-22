import { useMemo, useState } from 'react';
import { ViewLoader } from '../components/ui';
import { UiIcon } from '../components/UiIcon';
import { getTodayString } from '../lib/utils';
import { fmt } from '../lib/format';
import { Money, Segmented, StackTube } from '../components/glass';
import {
  AddButton, Card, DateInput, DatePick, Divided, Dot, Empty, Field, Figure, GroupHead, HeroButton, IconDot, LineChart, MoneyInput, PersonDot, Pill, Section, Seg, Sheet, SmallInput, TextInput,
} from '../components/v2';

// ─── 阿奇的紀錄（看診、洗澡、驅蟲、體重、疫苗…）────────────────────────────
// 資料在 pet_records：每筆 { kind, date, title, place, amount, costNote, note, weight, withCarrier, meds, monthOnly }
// 另有一筆 id＝'profile' 的基本資料 { kind:'profile', date:生日, name, breed, chip, homeDate }。
// 這裡的費用只是照顧紀錄的參考，不會進記帳的支出（支出照舊用「記一筆」記）。

const COL = 'pet_records';
const KINDS = {
  vet: { label: '看診', art: 'ico-vet' },
  bath: { label: '洗澡', art: 'ico-bath' },
  deworm: { label: '驅蟲', art: 'ico-deworm' },
  weight: { label: '體重', art: 'ico-scale' },
  vaccine: { label: '疫苗', art: 'ico-vet' },
  other: { label: '其他', art: 'ico-paw' },
};
const KIND_OPTIONS = Object.entries(KINDS).map(([k, { label }]) => [k, label]);
const FILTERS = [['all', '全部'], ['vet', '看診'], ['bath', '洗澡'], ['deworm', '驅蟲'], ['weight', '體重'], ['misc', '其他']];
const NUMBERED = ['vet', 'bath', 'deworm', 'vaccine'];
// 照顧花費的分段：顏色的順序和持股的分組一樣（lib/constants.js），相鄰的兩段色弱也分得開
const COST_KINDS = [['vet', '看診', 'amber'], ['bath', '洗澡', 'indigo'], ['deworm', '驅蟲', 'orange'], ['misc', '其他', 'ink']];
const HAIR = { boxShadow: 'inset 0 0.5px 0 0 var(--hair)' };

const n = (v) => Number(v) || 0;
const parse = (d) => new Date(`${String(d).slice(0, 10)}T00:00:00`);
const asc = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const kindOf = (r) => (KINDS[r.kind] ? r.kind : 'other');
const costGroup = (r) => (['vet', 'bath', 'deworm'].includes(r.kind) ? r.kind : 'misc');
const dateText = (r) => {
  const d = String(r.date || '');
  return r.monthOnly ? `${d.slice(0, 4)}/${Number(d.slice(5, 7))}` : `${d.slice(0, 4)}/${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
};
const shortDate = (r) => {
  const d = String(r.date || '');
  return r.monthOnly ? `${Number(d.slice(5, 7))} 月` : `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
};
const daysFrom = (d, today) => Math.round((parse(d) - parse(today)) / 86400000); // 正數＝未來
const ago = (days) => (days === 0 ? '今天' : days > 0 ? `${days} 天後` : `${-days} 天前`);
// 幾歲幾個月
const span = (from, to) => {
  if (!from) return '';
  const a = parse(from); const b = parse(to);
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months--;
  if (months < 0) return '';
  const y = Math.floor(months / 12); const m = months % 12;
  return y ? `${y} 歲${m ? ` ${m} 個月` : ''}` : `${m} 個月`;
};
const spanPlain = (from, to) => span(from, to).replace('歲', '年');

// 一筆紀錄的標題與小標籤
const describe = (r, no) => {
  switch (kindOf(r)) {
    case 'vet': return { title: r.title || (r.meds ? '拿藥' : '看診'), tag: r.meds ? '拿藥' : no ? `第 ${no} 次` : null };
    case 'bath': return { title: '洗澡', tag: no ? `第 ${no} 次` : null };
    case 'deworm': return { title: r.title || '體外驅蟲', tag: no ? `第 ${no} 次` : null };
    case 'weight': return { title: `${n(r.weight)} kg`, tag: r.withCarrier ? '含籠' : null };
    case 'vaccine': return { title: r.title || '疫苗', tag: no ? `第 ${no} 劑` : null };
    default: return { title: r.title || '紀錄', tag: null };
  }
};

// 數字後面小一號的單位（公斤、幾天前）
const Unit = ({ children }) => <span className="ml-1 text-[13px] font-semibold tracking-normal text-slate-500">{children}</span>;

// 三格統計裡的「幾天前」
const Since = ({ label, r, today }) => {
  const days = r ? daysFrom(r.date, today) : 0;
  return <Figure label={label} sub={r ? shortDate(r) : '還沒有紀錄'}>{!r ? '—' : days === 0 ? '今天' : <>{-days}<Unit>天前</Unit></>}</Figure>;
};

const RecordRow = ({ r, no, upcoming, onOpen }) => {
  const { title, tag } = describe(r, no);
  const note = String(r.note || '').trim();
  return (
    <button type="button" onClick={onOpen} className="row !items-start">
      <IconDot art={r.kind === 'vet' && r.meds ? 'ico-pill' : KINDS[kindOf(r)].art} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="row-t min-w-0 truncate">{title}</span>
          {tag && <span className="tag tag-slate shrink-0">{tag}</span>}
          {upcoming && <span className="tag tag-amber shrink-0">預定</span>}
        </div>
        <div className="row-s truncate">{[dateText(r), r.place].filter(Boolean).join('・')}</div>
        {r.costNote && <div className="row-s line-clamp-2 [overflow-wrap:anywhere]">{r.costNote}</div>}
        {note && note !== tag && <div className="mt-1 text-[13px] leading-normal font-medium text-slate-500 line-clamp-2 [overflow-wrap:anywhere]">{note}</div>}
      </div>
      {n(r.amount) > 0 && <span className="row-n shrink-0">{fmt(r.amount)}</span>}
    </button>
  );
};

// 新增／編輯一筆紀錄
const RecordSheet = ({ initial, records, onSave, onDelete, onClose }) => {
  const [f, setF] = useState(initial);
  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const kind = f.kind;
  // records 已經是由新到舊
  const same = useMemo(() => records.filter((r) => r.kind === kind && r.id !== f.id), [records, kind, f.id]);
  const places = [...new Set(same.map((r) => (r.place || '').trim()).filter(Boolean))].slice(0, 4);
  const last = same.find((r) => n(r.amount) > 0);
  const ok = !!f.date && (kind !== 'weight' || n(f.weight) > 0) && (kind !== 'other' || (f.title || '').trim());
  const submit = () => {
    const data = { kind, date: f.date, monthOnly: !!f.monthOnly, note: (f.note || '').trim() };
    if (kind === 'weight') {
      data.weight = n(f.weight);
      data.withCarrier = !!f.withCarrier;
    } else {
      data.title = (f.title || '').trim();
      data.place = (f.place || '').trim();
      data.amount = f.amount === '' || f.amount === null || f.amount === undefined ? null : n(f.amount);
      data.costNote = (f.costNote || '').trim();
      if (kind === 'vet') data.meds = !!f.meds;
    }
    onSave(data, f.id);
  };
  const titleLabel = { vet: '症狀／診斷', deworm: '藥品', vaccine: '疫苗名稱（可不填）', other: '名稱' }[kind];
  const titleHint = { vet: '例如：感冒、下巴粉刺', deworm: '例如：體外驅蟲', vaccine: '例如：三合一', other: '例如：結紮、剪指甲' }[kind];
  const grooming = kind === 'bath';
  return (
    <Sheet title={f.id ? `編輯${KINDS[kind].label}紀錄` : '記一筆'} onClose={onClose} submitDisabled={!ok} onSubmit={submit} onDelete={f.id ? () => onDelete(f.id) : undefined}>
      {!f.id && <Segmented scroll options={KIND_OPTIONS} value={kind} onChange={(k) => set({ kind: k })} label="種類" />}
      <Field label="日期（填未來的日期就是預定）"><DatePick value={f.date} onChange={(date) => set({ date, monthOnly: false })} /></Field>

      {kind === 'weight' ? (
        <div className="grid grid-cols-2 gap-3 items-end">
          <SmallInput label="體重" inputMode="decimal" value={f.weight ?? ''} onChange={(e) => set({ weight: e.target.value.replace(/[^\d.]/g, '') })} placeholder="4.0" suffix="kg" autoFocus={!f.id} />
          <div className="pb-[5px]"><Seg options={[[false, '淨重'], [true, '含籠']]} value={!!f.withCarrier} onChange={(withCarrier) => set({ withCarrier })} /></div>
        </div>
      ) : (
        <>
          {kind === 'vet' && <Seg options={[[false, '看診'], [true, '只拿藥']]} value={!!f.meds} onChange={(meds) => set({ meds })} />}
          {titleLabel && <Field label={titleLabel}><TextInput value={f.title} onChange={(title) => set({ title })} placeholder={titleHint} /></Field>}
          <Field label={kind === 'vet' ? '醫院' : '地點'}>
            <TextInput value={f.place} onChange={(place) => set({ place })} placeholder={grooming ? '例如：寵物美容的店名' : '例如：動物醫院的名字'} />
            {places.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {places.map((p) => <button key={p} type="button" onClick={() => set({ place: p })} aria-pressed={f.place === p} className="chip chip-sm max-w-full"><span className="truncate leading-normal">{p}</span></button>)}
              </div>
            )}
          </Field>
          <Field label="費用（可不填）">
            <MoneyInput value={f.amount ?? ''} onChange={(amount) => set({ amount })} />
            {!f.id && last && (
              <div className="flex justify-end mt-2">
                <button type="button" onClick={() => set({ amount: n(last.amount), costNote: last.costNote || '', place: f.place || last.place || '' })} className="chip chip-sm tabular-nums">同上次 {fmt(last.amount)}</button>
              </div>
            )}
          </Field>
          <Field label="費用明細（可不填）"><TextInput value={f.costNote} onChange={(costNote) => set({ costNote })} placeholder={grooming ? '例如：洗澡 800＋刷牙 100' : '例如：掛號 200＋藥 300'} /></Field>
        </>
      )}
      <Field label="備註（可不填）">
        <textarea value={f.note || ''} onChange={(e) => set({ note: e.target.value })} rows={3} placeholder={kind === 'vet' ? '當天的狀況、醫生說了什麼…' : '當天的狀況…'} className="field resize-none leading-relaxed placeholder:text-[var(--ink-3)]" />
      </Field>
    </Sheet>
  );
};

// 基本資料
const ProfileSheet = ({ initial, onSave, onClose }) => {
  const [f, setF] = useState({ name: '阿奇', breed: '', chip: '', date: '', homeDate: '', ...initial });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  return (
    <Sheet title="基本資料" onClose={onClose} submitDisabled={!(f.name || '').trim()}
      onSubmit={() => onSave({ kind: 'profile', name: f.name.trim(), breed: (f.breed || '').trim(), chip: (f.chip || '').trim(), date: f.date || getTodayString(), homeDate: f.homeDate || '' })}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="名字"><TextInput value={f.name} onChange={set('name')} /></Field>
        <Field label="品種"><TextInput value={f.breed} onChange={set('breed')} placeholder="例如：米克斯" /></Field>
        <Field label="生日"><DateInput wide value={f.date} onChange={set('date')} /></Field>
        <Field label="到家的日子"><DateInput wide value={f.homeDate} onChange={set('homeDate')} /></Field>
      </div>
      <Field label="晶片號碼"><TextInput value={f.chip} onChange={set('chip')} inputMode="numeric" className="font-num tabular-nums tracking-wide" /></Field>
    </Sheet>
  );
};

// 阿奇：頭像與近況 → 體重 → 照顧花費 → 依年份的紀錄
const PetView = ({ records, loading = false, onSave, onRemove }) => {
  const [filter, setFilter] = useState('all');
  const [sheet, setSheet] = useState(null); // { kind: 'record', initial } | { kind: 'profile' }
  const [today] = useState(() => getTodayString()); // 進到這一頁當下的日期

  const profile = useMemo(() => records.find((r) => r.kind === 'profile') || null, [records]);
  const list = useMemo(() => records.filter((r) => r.kind !== 'profile' && r.date).sort((a, b) => asc(b, a)), [records]);
  // 還沒發生的（預定）：只記到月份的，那個月結束前都算
  const isUpcoming = (r) => (r.monthOnly ? r.date.slice(0, 7) >= today.slice(0, 7) : r.date > today);
  const listAsc = useMemo(() => [...list].reverse(), [list]); // 由舊到新
  const past = list.filter((r) => !isUpcoming(r));
  const upcoming = listAsc.filter(isUpcoming);

  // 第幾次（看診不含只拿藥的）
  const ordinals = useMemo(() => {
    const map = new Map();
    for (const kind of NUMBERED) {
      listAsc.filter((r) => r.kind === kind && !(kind === 'vet' && r.meds)).forEach((r, i) => map.set(r.id, i + 1));
    }
    return map;
  }, [listAsc]);

  const lastOf = (kind) => past.find((r) => r.kind === kind && !(kind === 'vet' && r.meds));
  const weights = listAsc.filter((r) => !isUpcoming(r) && r.kind === 'weight' && !r.withCarrier && n(r.weight) > 0);
  const latestW = weights[weights.length - 1];
  const prevW = weights[weights.length - 2];
  const heaviest = weights.reduce((m, r) => (!m || n(r.weight) > n(m.weight) ? r : m), null);
  const trend = weights.map((r) => ({ x: `${r.date.slice(2, 4)}/${Number(r.date.slice(5, 7))}`, y: n(r.weight) }));
  const lastDeworm = lastOf('deworm');
  const lastVet = lastOf('vet');

  // 花費（只算已經發生的）
  const cost = useMemo(() => {
    const by = { vet: 0, bath: 0, deworm: 0, misc: 0 };
    let year = 0;
    for (const r of list) {
      if (r.monthOnly ? r.date.slice(0, 7) >= today.slice(0, 7) : r.date > today) continue;
      by[costGroup(r)] += n(r.amount);
      if (r.date.startsWith(today.slice(0, 4))) year += n(r.amount);
    }
    return { by, year, total: by.vet + by.bath + by.deworm + by.misc };
  }, [list, today]);
  const costParts = COST_KINDS.filter(([k]) => k !== 'misc' || cost.by.misc > 0);

  const shown = list.filter((r) => filter === 'all' || (filter === 'misc' ? ['vaccine', 'other'].includes(kindOf(r)) : r.kind === filter));
  const byYear = (() => {
    const map = new Map();
    for (const r of shown) { const y = r.date.slice(0, 4); if (!map.has(y)) map.set(y, []); map.get(y).push(r); }
    return [...map.entries()];
  })();

  const openNew = (kind) => setSheet({ kind: 'record', initial: { id: null, kind, date: today, title: kind === 'deworm' ? (lastDeworm?.title || '') : '', place: '', amount: '', costNote: '', note: '', weight: '', withCarrier: false, meds: false } });
  const openEdit = (r) => setSheet({ kind: 'record', initial: { ...r, kind: kindOf(r), amount: r.amount ?? '', weight: r.weight ?? '' } });
  const save = (data, id) => { onSave(COL, data, id, id ? '已更新' : '已記下'); setSheet(null); };
  const remove = (id) => { setSheet(null); onRemove(COL, id, '確定刪除這筆紀錄？'); };

  if (loading) return <ViewLoader label="載入阿奇的紀錄..." />;

  const name = profile?.name || '阿奇';
  const age = profile?.date ? span(profile.date, today) : '';
  const delta = latestW && prevW ? n(latestW.weight) - n(prevW.weight) : 0;
  const facts = [
    profile?.date && ['生日', dateText({ date: profile.date })],
    profile?.homeDate && ['到家', `${dateText({ date: profile.homeDate })}・${spanPlain(profile.homeDate, today)}`],
    profile?.chip && ['晶片', profile.chip],
  ].filter(Boolean);

  return (
    <div className="space-y-6 stagger">
      <Card>
        <div className="flex items-center gap-3.5">
          <PersonDot owner="cat" size={64} />
          <div className="min-w-0 flex-1">
            <div className="text-[24px] leading-tight font-extrabold tracking-tight text-slate-900 truncate">{name}</div>
            {[profile?.breed, age].filter(Boolean).map((t) => <div key={t} className="mt-0.5 text-[13px] leading-tight font-medium text-slate-500 truncate">{t}</div>)}
          </div>
          <HeroButton icon="plus" label="記一筆" onClick={() => openNew(filter !== 'all' && filter !== 'misc' ? filter : 'bath')} />
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4">
          <Figure label="體重" sub={latestW ? <>{shortDate(latestW)}{delta ? `・${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(2).replace(/0$/, '')}` : ''}</> : '還沒有紀錄'}>
            {latestW ? <>{n(latestW.weight)}<Unit>kg</Unit></> : '—'}
          </Figure>
          <Since label="上次洗澡" r={lastOf('bath')} today={today} />
          <Since label="上次驅蟲" r={lastDeworm} today={today} />
        </div>

        {upcoming.length > 0 && (
          <div className="mt-4 pt-3.5 flex items-start gap-2.5" style={HAIR}>
            <span className="shrink-0 h-[34px] grid place-items-center text-amber-700"><UiIcon name="calendar" tight /></span>
            <div className="min-w-0 flex flex-wrap gap-2">
              {upcoming.map((r) => (
                <button key={r.id} type="button" onClick={() => openEdit(r)} className="chip chip-sm tabular-nums">
                  {shortDate(r)} {KINDS[kindOf(r)].label}{!r.monthOnly && <span className="font-medium text-slate-500">{ago(daysFrom(r.date, today))}</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        <button type="button" onClick={() => setSheet({ kind: 'profile' })} className="press w-full mt-4 pt-3 flex items-center gap-3 text-left text-[13px] leading-normal font-medium text-slate-500" style={HAIR}>
          <span className="flex-1 min-w-0 space-y-0.5">
            {facts.length === 0 && <span className="block">填基本資料：生日、到家的日子、晶片號碼</span>}
            {facts.map(([l, v]) => <span key={l} className="flex gap-3"><span className="shrink-0">{l}</span><span className="min-w-0 truncate font-num font-semibold tabular-nums text-slate-900">{v}</span></span>)}
          </span>
          <UiIcon name="pencil" tight className="shrink-0" />
        </button>
      </Card>

      <Section title="體重" extra={<AddButton label="記體重" onClick={() => openNew('weight')} />}>
        <Card leaf className="px-4 pt-4 pb-3">
          <LineChart points={trend} color="#B78C3A" formatY={(v) => `${v} kg`} />
          {heaviest && (
            <div className="mt-2.5 pt-3 flex flex-wrap justify-between gap-x-3 text-[13px] leading-normal font-medium text-slate-500" style={HAIR}>
              <span>共 <b className="font-num font-semibold text-slate-900">{weights.length}</b> 次紀錄</span>
              <span>最重 <b className="font-num font-semibold text-slate-900">{n(heaviest.weight)} kg</b>・{dateText({ date: heaviest.date, monthOnly: true })}</span>
            </div>
          )}
        </Card>
      </Section>

      {cost.total > 0 && (
        <Section title="照顧花費" extra={<Pill>今年 <span className="font-num tabular-nums">{fmt(cost.year)}</span></Pill>}>
          <Card leaf>
            <div className="eyebrow">到家以來</div>
            <div className="mt-1"><Money value={cost.total} animate id="pet-cost" className="text-[34px] leading-tight money-ink" /></div>
            <StackTube className="mt-3" parts={costParts.map(([k, , tone]) => ({ key: k, value: cost.by[k], tone }))} />
            <div className={`grid gap-x-2 gap-y-3 mt-4 ${costParts.length > 3 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {costParts.map(([k, label, tone]) => <Figure key={k} label={<span className="inline-flex items-center gap-1.5"><Dot tone={tone} />{label}</span>}>{fmt(cost.by[k])}</Figure>)}
            </div>
            <div className="mt-3.5 pt-3 text-[13px] leading-normal font-medium text-slate-500" style={HAIR}>只加總這一頁記的費用，不會算進記帳的支出。</div>
          </Card>
        </Section>
      )}

      <Section title="紀錄" extra={list.length > 0 && <Pill>{shown.length} 筆</Pill>}>
        {list.length > 0 && <Segmented scroll options={FILTERS} value={filter} onChange={setFilter} className="mb-4" label="看哪一種紀錄" />}
        {byYear.length === 0 ? (list.length ? <Empty small>還沒有這一種紀錄</Empty> : <Empty>還沒有紀錄，從上面的「記一筆」開始</Empty>) : (
          <div className="space-y-4">
            {byYear.map(([y, rows], i) => {
              const sum = rows.reduce((s, r) => s + n(r.amount), 0);
              return (
                <Divided key={y} foot={i === 0 && filter === 'vet' && lastVet && `上次看診是 ${ago(daysFrom(lastVet.date, today))}（${dateText(lastVet)}）。`}>
                  <GroupHead title={`${y} 年`} sub={`${rows.length} 筆`} right={sum > 0 ? fmt(sum) : null} />
                  {rows.map((r) => <RecordRow key={r.id} r={r} no={ordinals.get(r.id)} upcoming={isUpcoming(r)} onOpen={() => openEdit(r)} />)}
                </Divided>
              );
            })}
          </div>
        )}
      </Section>

      {sheet?.kind === 'record' && (
        <RecordSheet key={sheet.initial.id || `new-${sheet.initial.kind}`} initial={sheet.initial} records={list} onSave={save} onDelete={remove} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'profile' && (
        <ProfileSheet initial={profile || {}} onClose={() => setSheet(null)}
          onSave={(data) => { onSave(COL, data, 'profile', '已更新基本資料'); setSheet(null); }} />
      )}
    </div>
  );
};

export { PetView };
