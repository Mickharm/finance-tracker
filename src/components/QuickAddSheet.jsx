import { useEffect, useMemo, useRef, useState } from 'react';
import CategoryIcon from './CategoryIcon';
import { Keypad } from './Keypad';
import { UiIcon } from './UiIcon';
import { Money, SheetShell } from './glass';
import { PersonDot, PersonName, PersonTile } from './v2';
import { evalArithmetic, getTodayString, toLocalISOString, haptic } from '../lib/utils';
import {
  buildNoteIndex, classifyNote, getSuggestions, listCategories, normNote,
  getDevicePayer, setDevicePayer, NO_SPEND_OPTIONS, FOOD_CATEGORY,
} from '../lib/quickAdd';
import { getGeminiKey, suggestCategory } from '../lib/gemini';
import { PEOPLE } from '../lib/format';

const OPS = ['+', '−'];
const toExpr = (s) => s.replace(/−/g, '-');
const hasOp = (s) => /[+−]/.test(s.slice(1));
const valueOf = (s) => {
  const v = hasOp(s) ? evalArithmetic(toExpr(s)) : Number(s);
  return Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
};

// 分類名稱太長時折成兩行，折在看得懂的地方：斜線後面，不然就對半（汽機車｜稅務），不要剩一個字在第二行
const wide = (s) => [...s].reduce((n, ch) => n + (ch > '\u2E7F' ? 1 : 0.6), 0);
const nameLines = (name) => {
  if (wide(name) <= 4.7) return name;
  const cut = name.search(/[/／]/) + 1 || (/^[\u2E80-\uFFFF]+$/.test(name) ? Math.ceil(name.length / 2) : 0);
  return cut ? <>{name.slice(0, cut)}<br />{name.slice(cut)}</> : name;
};

const dayOffset = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return toLocalISOString(d); };

// 新版記帳抽屜（新增與編輯共用）：一張不用捲動的抽屜。金額＋備註（必填）→ 自動分類；
// 常用建議只看這個人自己的紀錄；日常飲食可標午餐／晚餐、兩人一起（午晚餐都可以）、沒花錢。
const QuickAddSheet = ({ transactions, settings, initialDate, editing = null, isSubmitting, onSave, onDelete, onClose }) => {
  const devicePayer = getDevicePayer();
  const [askPayer, setAskPayer] = useState(!devicePayer && !editing);
  const [payer, setPayer] = useState(editing ? (editing.payer === 'partner' ? 'partner' : 'myself') : (devicePayer || 'myself'));
  const [expr, setExpr] = useState(editing ? String(Math.max(0, Math.round(Number(editing.amount) || 0))) : '0');
  const [note, setNote] = useState(editing ? String(editing.note || '') : '');
  const [manualCat, setManualCat] = useState(editing && editing.category ? { type: editing.type || 'monthly', group: editing.group, category: editing.category } : null);
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState(editing?.date || initialDate || getTodayString());
  const [meal, setMeal] = useState(editing?.meal || null);
  const [together, setTogether] = useState(!!editing?.together);
  const [keepOpen, setKeepOpen] = useState(false);
  const noteRef = useRef(null);

  const index = useMemo(() => buildNoteIndex(transactions, settings), [transactions, settings]);
  const categories = useMemo(() => listCategories(settings), [settings]);
  const foodCat = useMemo(() => categories.find((c) => c.category === FOOD_CATEGORY) || null, [categories]);

  const auto = useMemo(() => classifyNote(note, payer, index, settings), [note, payer, index, settings]);
  const cat = manualCat || auto;

  // 第 3 層：前兩層都分不出來時，停止打字 0.8 秒後問 Gemini（有設定金鑰才會問）。只當建議，點了才採用。
  const [ai, setAi] = useState(null); // { note, cat, loading, error }
  const geminiKey = useMemo(() => getGeminiKey(), []);
  const noteKey = normNote(note);
  const wantAi = !!geminiKey && !editing && !cat && noteKey.length >= 1;
  useEffect(() => {
    if (!wantAi) return undefined;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setAi({ note: noteKey, cat: null, loading: true });
      suggestCategory(noteKey, { key: geminiKey, settings, index, signal: ctrl.signal })
        .then((c) => setAi({ note: noteKey, cat: c, loading: false }))
        .catch((e) => { if (e.name !== 'AbortError') setAi({ note: noteKey, cat: null, loading: false, error: e.message }); });
    }, 800);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [wantAi, noteKey, geminiKey, settings, index]);
  const aiNow = wantAi && ai && ai.note === noteKey ? ai : null;
  const isFood = cat?.category === FOOD_CATEGORY;
  // 餐別只對日常飲食有意義；改成其他分類時直接視為沒選
  const effMeal = isFood || !cat ? meal : null;
  const suggestions = useMemo(() => getSuggestions(index, payer, effMeal, 10), [index, payer, effMeal]);
  const amount = valueOf(expr);

  const press = (k) => {
    haptic(5);
    setExpr((s) => {
      if (k === 'C') return '0';
      if (k === '⌫') return s.length > 1 ? s.slice(0, -1) : '0';
      if (k === '=') return String(valueOf(s));
      if (OPS.includes(k)) {
        if (s === '0') return s;
        return OPS.includes(s.slice(-1)) ? s.slice(0, -1) + k : s + k;
      }
      if (s.length >= 14) return s;
      if (s === '0') return k === '00' ? '0' : k;
      return s + k;
    });
  };

  const reset = () => {
    setExpr('0'); setNote(''); setManualCat(null); setMeal(null); setTogether(false); setPicking(false);
  };

  const buildTx = (over = {}) => {
    const c = over.cat || cat;
    const tx = {
      amount: over.amount ?? amount,
      note: (over.note ?? note).trim(),
      type: c.type, group: c.group, category: c.category,
      date, payer,
    };
    const m = over.meal ?? effMeal;
    if (c.category === FOOD_CATEGORY && m) {
      tx.meal = m;
      if (over.together ?? together) tx.together = true;
    }
    return tx;
  };

  // $0 也可以記（例如公司便當、別人請客），只要寫了備註、有分類
  const blocker = !note.trim() ? '寫一下買了什麼' : !cat ? '選一個分類' : null;

  const save = () => {
    if (blocker || isSubmitting) {
      if (!note.trim()) noteRef.current?.focus();
      else if (!cat) setPicking(true);
      return;
    }
    onSave(buildTx(), { keepOpen: editing ? false : keepOpen, edit: editing });
    if (keepOpen && !editing) reset();
  };

  const saveNoSpend = (label) => {
    if (!foodCat || !meal || isSubmitting) return;
    onSave(buildTx({ amount: 0, note: label, cat: foodCat }), { keepOpen, noSpend: true });
    if (keepOpen) reset();
  };

  const pickSuggestion = (s) => {
    haptic(8);
    setNote(s.note);
    setManualCat(null);
    if (s.amount !== null && amount === 0) setExpr(String(s.amount));
  };

  const choosePayerForDevice = (p) => {
    setDevicePayer(p);
    setPayer(p);
    setAskPayer(false);
  };

  const dateChips = [['今天', 0], ['昨天', 1], ['前天', 2]];
  const isChipDate = dateChips.some(([, o]) => dayOffset(o) === date);
  const dateLabel = isChipDate ? null : `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

  const groupsForPicker = useMemo(() => [
    { key: 'monthly', label: '每月', items: categories.filter((c) => c.type !== 'annual') },
    { key: 'annual', label: '年度（一年一次或不定期）', items: categories.filter((c) => c.type === 'annual') },
  ].filter((g) => g.items.length), [categories]);

  return (
    <SheetShell onClose={onClose} z="z-[60]" avoidKeyboard={false}>
      {/* ── 第一次使用：這支手機是誰的 */}
      {askPayer && (
        <div className="sheet-cover flex flex-col items-center justify-center p-6 text-center">
          <div className="text-[20px] font-extrabold tracking-tight text-slate-900">這支手機是誰在記帳？</div>
          <p className="mt-2 text-[14px] leading-relaxed text-slate-500">之後記帳會自動記在這個人名下，<br />需要時點右上角頭像可以臨時切換。</p>
          <div className="mt-6 flex justify-center gap-4">
            {Object.keys(PEOPLE).map((k) => <PersonTile key={k} owner={k} onClick={() => choosePayerForDevice(k)} />)}
          </div>
        </div>
      )}

      {/* ── 頂列：標題、日期、記帳人、關閉 */}
      <div className="flex items-center gap-2 px-4 pt-0.5">
        <h2 className="shrink-0 text-[20px] font-extrabold tracking-tight text-slate-900">{editing ? '編輯' : '記一筆'}</h2>
        <div className="day-chips flex-1 min-w-0 overflow-x-auto scrollbar-hide py-3 -my-3 px-1 -mx-1">
          {dateChips.map(([label, off]) => {
            const v = dayOffset(off);
            return (
              <button key={label} type="button" onClick={() => setDate(v)} aria-pressed={date === v} className="chip">{label}</button>
            );
          })}
          <label className={`chip relative tabular-nums ${dateLabel ? 'on' : ''}`}>
            <UiIcon name="calendar" tight />{dateLabel}
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="absolute inset-0 opacity-0" aria-label="選擇日期" />
          </label>
        </div>
        <button type="button" onClick={() => setPayer(payer === 'myself' ? 'partner' : 'myself')}
          className="press shrink-0 rounded-full"
          aria-label={`記帳人：${PEOPLE[payer].name}（點一下切換）`}>
          <PersonDot owner={payer} />
        </button>
        <button type="button" onClick={onClose} className="icon-btn btn-glass shrink-0" aria-label="關閉"><UiIcon name="close" tight /></button>
      </div>

      {/* ── 金額（上面那一小行是還沒算完的算式） */}
      <div className="px-4 pt-1.5 flex items-end justify-between gap-3">
        <div className="pb-2 min-w-0 truncate">{payer !== devicePayer && devicePayer ? <PersonName owner={payer} className="text-[13px]" /> : null}</div>
        <div className="text-right shrink-0">
          <div className="font-num text-[13px] leading-[18px] h-[18px] font-semibold text-slate-500 tabular-nums">{hasOp(expr) ? expr : ''}</div>
          <Money value={amount} className={`text-[44px] leading-[1.05] ${amount === 0 ? 'text-[color:var(--ink-3)]' : 'money-ink'}`} />
        </div>
      </div>

      {/* ── 備註＋分類 */}
      <div className="px-4 mt-2.5">
        <div className="field field-row !pr-[5px]">
          <input ref={noteRef} value={note} onChange={(e) => { setNote(e.target.value); if (!editing) setManualCat(null); }}
            placeholder="買了什麼？" className="font-medium" enterKeyHint="done"
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          <button type="button" onClick={() => setPicking((v) => !v)} aria-expanded={picking} className={`chip chip-lg shrink-0 ${cat ? '' : 'empty'}`}>
            {cat && <CategoryIcon category={cat.category} group={cat.group} type={cat.type} note={note} size="sm" />}
            <span className="max-w-[7rem] truncate leading-normal">{cat ? cat.category : '自動分類'}{cat && !manualCat && auto?.kind === 'kw' ? '？' : ''}</span>
            <UiIcon name="chevD" tight className={`opacity-60 ${picking ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── AI 建議（Gemini）：點一下才採用 */}
      {!picking && aiNow && (
        <div className="px-4 mt-2.5 min-h-10 flex items-center text-[14px] font-medium text-slate-500">
          {aiNow.loading ? 'AI 想想看…'
            : aiNow.cat ? (
              <button type="button" onClick={() => { setManualCat(aiNow.cat); haptic(8); }} className="chip chip-lg">
                <CategoryIcon category={aiNow.cat.category} group={aiNow.cat.group} type={aiNow.cat.type} size="sm" />
                AI 建議：{aiNow.cat.category}<span className="font-medium text-slate-500">點一下採用</span>
              </button>
            ) : aiNow.error ? `AI 沒回應：${aiNow.error}` : 'AI 也沒把握，請自己選分類'}
        </div>
      )}

      {/* ── 常用建議（只看這個人的紀錄） */}
      {!picking && suggestions.length > 0 && (
        <div className="flex gap-2 overflow-x-auto scrollbar-hide px-4 py-3 -mb-3">
          {suggestions.map((s) => (
            <button key={s.note} type="button" onClick={() => pickSuggestion(s)} aria-pressed={note === s.note} className="chip chip-sm shrink-0">
              {s.note}{s.amount !== null ? <span className="font-num text-slate-500 tabular-nums">${s.amount.toLocaleString()}</span> : null}
            </button>
          ))}
        </div>
      )}

      {/* ── 日常飲食：哪一餐、兩人一起、沒花錢 */}
      {!picking && (isFood || (!cat && foodCat)) && (
        <div className="px-4 mt-3 flex items-center gap-x-1.5 gap-y-2 flex-wrap">
          {[['lunch', '午餐', 'sun'], ['dinner', '晚餐', 'moon']].map(([k, label, icon]) => (
            <button key={k} type="button" aria-pressed={meal === k} onClick={() => { if (meal === k) { setMeal(null); setTogether(false); } else setMeal(k); if (!cat && foodCat) setManualCat(foodCat); }}
              className="chip">
              <UiIcon name={icon} tight />{label}
            </button>
          ))}
          {meal && <button type="button" aria-pressed={together} onClick={() => setTogether(!together)} className="chip">兩人一起</button>}
          {meal && !editing && (
            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-[13px] font-medium text-slate-500">沒花錢</span>
              {NO_SPEND_OPTIONS.map((o) => (
                <button key={o} type="button" onClick={() => saveNoSpend(o)} className="chip chip-sm !px-2.5">{o}</button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── 分類選擇（取代鍵盤區）：格子可以捲，底部的按鈕固定不動 */}
      {picking ? (
        <div data-keep-scroll className="mt-0.5 px-4 pb-4 -mb-2 overflow-y-auto scrollbar-hide scroll-fade fade-up" style={{ maxHeight: 'calc(48dvh + 10px)' }}>
          {groupsForPicker.map((g) => (
            <div key={g.key} className="mb-4 last:mb-1">
              <div className="eyebrow mb-2">{g.label}</div>
              <div className="grid grid-cols-3 gap-2">
                {g.items.map((c) => {
                  const on = cat && cat.type === c.type && cat.group === c.group && cat.category === c.category;
                  return (
                    <button key={`${c.type}|${c.group}|${c.category}`} type="button" onClick={() => { setManualCat(c); setPicking(false); haptic(8); }} aria-pressed={!!on} className="slip">
                      <CategoryIcon category={c.category} group={c.group} type={c.type} size="sm" />
                      <span className={`min-w-0 max-h-8 overflow-hidden ${c.category.length > 4 ? 'text-[13px]' : ''}`}>{nameLines(c.category)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Keypad className="px-4 mt-3.5" keys={['7', '8', '9', '⌫', '4', '5', '6', '+', '1', '2', '3', '−', 'C', '0', '00', '=']} onPress={press} />
      )}

      {/* ── 記下 */}
      <div className="flex items-center gap-2.5 px-4 pt-3 pb-5">
        {editing ? (
          <button type="button" onClick={() => onDelete && onDelete(editing)} className="btn btn-danger shrink-0 w-24 h-14 !px-0 text-[16px]" aria-label="刪除這筆">刪除</button>
        ) : (
          <button type="button" onClick={() => setKeepOpen(!keepOpen)} aria-pressed={keepOpen} className="btn btn-glass shrink-0 w-24 h-14 !px-0 text-[16px]">連續記</button>
        )}
        {/* 還沒寫完：漆是啞光的，按下去會帶你去填缺的那一格 */}
        <button type="button" onClick={save} disabled={isSubmitting} className={`btn btn-ink flex-1 min-w-0 h-14 text-[17px] ${blocker ? 'off' : ''}`}>
          {blocker || (editing ? '儲存' : '記下')}
        </button>
      </div>
    </SheetShell>
  );
};

export default QuickAddSheet;
