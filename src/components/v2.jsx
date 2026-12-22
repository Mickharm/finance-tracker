import { createElement, useId } from 'react';
import { createPortal } from 'react-dom';
import { getTodayString, toLocalISOString } from '../lib/utils';
import { artIcon } from '../lib/artIcons';
import { PEOPLE, short } from '../lib/format';
import { Money, Segmented, SheetShell, StackTube, useWidth } from './glass';
import { PixelFace } from './pixelScene';
import { Sprite } from './Sprite';
import { UiIcon } from './UiIcon';

// ─── 各頁共用元件 ───────────────────────────────────────────────────────────
// 每頁的節奏：主卡（最重要的數字）→ 區段標題＋卡片 → 區段標題＋清單卡…，區段與區段之間 24（space-y-6）。
// 點清單的一列從下方浮出抽屜編輯；新增也用同一個抽屜。
//
// 放東西的規則：
//   · 直接壓在風景上的字只有區段標題（Section 的 title）。標題右邊要放字或連結，用 Pill／LinkButton（浮著的紙膠囊）；
//     說明文字放進卡片裡（Divided 的 foot，或 .card-foot）。
//   · 楓葉（Card 的 leaf）只給主卡與圖表卡，而且右上角沒有字或按鈕的時候；同一屏最多看得到兩片。
//   · 漆（HeroButton、btn-ink）一個畫面最多一個，是那一頁最主要的「寫入」。其餘都是玻璃（btn-glass）。
// 收 icon 的元件（HeroButton、IconDot、分段切換）給圖示名稱就好，例如 icon="plus"（名稱見 lib/uiGlyphs.js）。

// ─── 卡片 ────────────────────────────────────────────────────────────────
// 大卡：主卡、圖表卡。內距 20（下 16），想改就在 className 給（例如 px-4）；tint 給 'tint-rose' 這種，在紙上疊一層淡色
export const Card = ({ leaf = false, tint = '', className = '', children, ...rest }) => (
  <div className={`glass-card pad ${leaf ? 'leaf' : ''} ${tint} ${className}`} {...rest}>{children}</div>
);

// 小磚：今天的兩張、三格統計。內距 14；給 onClick 就變成按鈕
export const Tile = ({ tint = '', onClick, className = '', children, ...rest }) => createElement(
  onClick ? 'button' : 'div',
  { ...(onClick ? { type: 'button', onClick } : {}), className: `glass-card r-tile pad ${onClick ? 'press text-left' : ''} ${tint} ${className}`, ...rest },
  children,
);

// 小磚或卡片裡的一格數字：小標＋22 的數字
export const Figure = ({ label, children, sub, className = '' }) => (
  <div className={`min-w-0 ${className}`}>
    <div className="text-[12px] leading-tight font-semibold text-slate-500 truncate">{label}</div>
    <div className="figure mt-1">{children}</div>
    {sub && <div className="text-[12px] leading-tight font-medium text-slate-500 mt-1">{sub}</div>}
  </div>
);

// 每頁最上面的主卡：標籤、會數數的大數字、一行說明，下面可以再放圖或進度條（children）。
// amount 給數字會有數數動畫；也可以用 value 直接給已排版好的內容。
// 右上角有按鈕（action）時不放楓葉；seal 是蓋在右下角的朱印（Seal.jsx）
export const Hero = ({ label, value, amount, digits = 0, prefix = '$', sub, action, tone = '', tint = '', id, seal, children }) => {
  const chars = Math.abs(Number(amount) || 0).toLocaleString(undefined, { maximumFractionDigits: digits }).length;
  return (
    <section className={`glass-card pad ${action ? '' : 'leaf'} ${tint}`}>
      <div className={`flex items-center justify-between gap-3 ${action ? 'min-h-9 -mt-1' : ''}`}>
        <div className="eyebrow min-w-0">{label}</div>
        {action}
      </div>
      <div className={`mt-1 ${tone}`}>
        {amount !== undefined
          ? <Money value={amount} digits={digits} prefix={prefix} animate id={id} className={`money-hero ${chars > 10 ? 'long' : ''} ${tone ? '' : 'money-ink'}`} />
          : <span className="money money-hero">{value}</span>}
      </div>
      {sub && <div className="text-[13px] leading-snug font-medium text-slate-500 mt-1.5">{sub}</div>}
      {children && <div className="mt-4">{children}</div>}
      {seal && <div className="absolute right-4 bottom-3">{seal}</div>}
    </section>
  );
};

// 主卡右上角的主要動作（＋記收入、結算、＋買入…）
export const HeroButton = ({ icon, label, onClick }) => (
  <button type="button" onClick={onClick} className="btn btn-ink h-9 shrink-0 px-3.5 text-[14px]">
    {icon && <UiIcon name={icon} tight />}{label}
  </button>
);

// 區段：卡片外的標題（20/800，有紙色光暈）＋右邊的東西＋內容
export const Section = ({ title, extra, children, className = '' }) => (
  <section className={className}>
    <div className="sec-head">
      <h3 className="sec-title min-w-0">{title}</h3>
      {extra}
    </div>
    {children}
  </section>
);

// 標題右邊的小字（合計、幾筆）與連結（看全年、全部 30 年）：浮著的紙膠囊
export const Pill = ({ children, className = '' }) => <span className={`float-pill ${className}`}>{children}</span>;
export const LinkButton = ({ children, onClick }) => (
  <button type="button" onClick={onClick} className="float-pill press">{children}</button>
);

// 標題右邊的圓形「＋」
export const AddButton = ({ onClick, label }) => (
  <button type="button" onClick={onClick} className="icon-btn btn-glass shrink-0 -my-0.5" aria-label={label}><UiIcon name="plus" tight /></button>
);

// 切換年份（各頁共用）：最多到今年（未來的年份沒有資料）
export const YearSwitch = ({ year, onChange, suffix = '', max = new Date().getFullYear() }) => (
  <span className="inline-flex items-center gap-0.5 -ml-2">
    <button type="button" onClick={() => onChange(year - 1)} className="icon-btn !w-8 !h-8" aria-label="前一年"><UiIcon name="chevL" tight /></button>
    <span className="text-[14px] font-bold text-slate-700 tabular-nums">{year}{suffix}</span>
    <button type="button" onClick={() => year < max && onChange(year + 1)} disabled={year >= max} className="icon-btn !w-8 !h-8" aria-label="下一年"><UiIcon name="chevR" tight /></button>
  </span>
);

// ─── 清單 ────────────────────────────────────────────────────────────────
// 清單卡：放 Row。foot 是最下面的一句說明（用細線隔開）
export const Divided = ({ children, foot, className = '' }) => (
  <div className={`glass-card list ${className}`}>{children}{foot && <div className="card-foot">{foot}</div>}</div>
);

// 清單卡的第一列：這一組是哪個月、哪一年＋小字＋右邊的合計，和明細每一天的標題同一個樣子。
// 給 onClick 就可以收合（open＝現在是展開的），小字後面多一個箭頭
export const GroupHead = ({ title, sub, right, onClick, open = true }) => createElement(
  onClick ? 'button' : 'div',
  { ...(onClick ? { type: 'button', onClick, 'aria-expanded': open } : {}), className: `w-full flex items-center justify-between gap-3 px-4 text-left ${onClick ? 'h-11' : 'pt-2 pb-2.5'}` },
  <>
    <span className="min-w-0 flex items-center gap-2 text-[13px] leading-tight font-medium text-slate-500">
      <span className="min-w-0 truncate font-num text-[16px] leading-tight font-bold text-slate-900">{title}</span>
      {sub && <span className="shrink-0">{sub}</span>}
      {onClick && <span className="shrink-0 grid place-items-center w-[18px]"><UiIcon name={open ? 'chevD' : 'chevR'} tight /></span>}
    </span>
    <span className="shrink-0 font-num text-[14px] leading-tight font-semibold tabular-nums text-slate-500">{right}</span>
  </>,
);

// 清單裡的一列。left 放 IconDot／CategoryIcon／PersonDot／Brush，沒有就靠左對齊；右邊兩行：金額在上、變化在下。
// 沒有 onClick 時用 div（裡面可以再放按鈕，例如「刪除」）
export const Row = ({ left, title, sub, right, rightSub, onClick, muted = false }) => createElement(
  onClick ? 'button' : 'div',
  { ...(onClick ? { type: 'button', onClick } : {}), className: `row ${left ? '' : 'bare'}` },
  <>
    {left}
    <div className="flex-1 min-w-0">
      <div className={`row-t truncate ${muted ? 'text-slate-500' : ''}`}>{title}</div>
      {sub && <div className="row-s truncate">{sub}</div>}
    </div>
    <div className="text-right shrink-0">
      <div className={`row-n ${muted ? 'text-slate-500' : ''}`}>{right}</div>
      {rightSub && <div className="row-d">{rightSub}</div>}
    </div>
  </>,
);

// 還沒有資料。預設是一張卡：阿奇坐在空紙箱裡＋一行字，action 可以再放一顆玻璃按鈕。
//   small  清單裡某一小段是空的：只有一行字，不放圖
//   bare   已經在卡片或抽屜裡面了，不要再包一層卡
export const Empty = ({ children, action, small = false, bare = false }) => (
  <div className={`${bare ? '' : 'glass-card'} flex flex-col items-center text-center px-5 ${small ? 'py-4' : 'pt-7 pb-6'}`}>
    {!small && <span className="cat-seat mb-3"><Sprite who="cat" act="box" /></span>}
    <span className={`leading-snug font-medium text-slate-500 ${small ? 'text-[14px]' : 'text-[15px]'}`}>{children}</span>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

// ─── 人、圖示、色點 ───────────────────────────────────────────────────────
// 頭像：和舞台上同一個人的像素半身像。只有 64、48、40 三種大小（圖不縮放，圓越小只是裁得越多）；
// 放不下 40 的地方不放頭像，用 PersonName。owner="cat" 是阿奇
const FACE_NAME = { myself: PEOPLE.myself.name, partner: PEOPLE.partner.name, cat: '阿奇' };
export const PersonDot = ({ owner, size = 40 }) => {
  const who = FACE_NAME[owner] ? owner : 'myself';
  return <span className={`face ${size === 64 ? 'f64' : size === 48 ? 'f48' : ''}`} role="img" aria-label={FACE_NAME[who]}><PixelFace who={who} /></span>;
};

// 小圓點（圖例、分桶、人）：8pt
export const Dot = ({ tone, className = '' }) => <span className={`tone-${tone} inline-block w-2 h-2 rounded-full shrink-0 ${className}`} style={{ background: 'var(--b)' }} />;

// 圓點＋名字：圖例，或放不下頭像的地方
export const PersonName = ({ owner, className = '' }) => {
  const p = PEOPLE[owner === 'partner' ? 'partner' : 'myself'];
  return <span className={`inline-flex items-center gap-1.5 font-semibold ${p.text} ${className}`}><Dot tone={p.tone} />{p.name}</span>;
};

// 選人的大磚（鎖定畫面、第一次問這支手機是誰的）：120×148（矮螢幕 132），64 的頭像＋名字
export const PersonTile = ({ owner, onClick }) => {
  const p = PEOPLE[owner];
  return (
    <button type="button" onClick={onClick} className={`press glass-card r-tile ${p.tint} w-[120px] h-[148px] [@media(max-height:700px)]:h-[132px] flex flex-col items-center justify-center gap-3`}>
      <PersonDot owner={owner} size={64} />
      <span className={`text-[18px] leading-none font-bold ${p.text}`}>{p.name}</span>
    </button>
  );
};

// 圖示座（清單列最前面）：40 的方圓座。art 給彩色小圖的名稱（assets/art/icons/ 的檔名，例如 "ico-bank"），
// 沒給 art 就用 icon（圖示名稱）。資產與阿奇的頁面底色用預設的墨；
// round 是圓的，給存入／提領那種進出的列（進 tone="emerald" icon="deposit"、出 tone="red" icon="withdraw"）
export const IconDot = ({ icon = 'dot', art, tone = 'slate', round = false }) => {
  const pic = art && artIcon(art);
  return (
    <span className={`orb-icon orb-${tone} ${round ? 'round' : ''}`} aria-hidden="true">
      {pic ? <img src={pic} alt="" draggable="false" className="cat-art" /> : <UiIcon name={icon} tight />}
    </span>
  );
};

// ─── 選擇與輸入 ──────────────────────────────────────────────────────────
// 分段切換（見 glass.jsx 的 Segmented）
export const Seg = ({ options, value, onChange, size = 'md' }) => (
  <Segmented options={options} value={value} onChange={onChange} size={size} />
);

// 一排可選的小籤（分類、帳戶…）
export const Chips = ({ options, value, onChange }) => (
  <div className="flex flex-wrap gap-2">
    {options.map(([k, label]) => (
      <button key={String(k)} type="button" onClick={() => onChange(k)} aria-pressed={value === k} className="chip">{label}</button>
    ))}
  </div>
);

// 兩個人二選一
export const PersonPick = ({ value, onChange }) => (
  <div className="grid grid-cols-2 gap-2.5">
    {Object.entries(PEOPLE).map(([k, p]) => (
      <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k} className={`pick ${p.tint}`}>
        <PersonDot owner={k} />{p.name}
      </button>
    ))}
  </div>
);

// 大字金額輸入（原生數字鍵盤，自動加千分位）
export const MoneyInput = ({ value, onChange, autoFocus, prefix = '$', placeholder = '0', decimals = false }) => {
  const shown = value === '' || value === null || value === undefined ? '' : (decimals ? String(value) : Number(value).toLocaleString());
  return (
    <div className="field field-row field-big">
      <span className="font-num text-[20px] font-semibold text-slate-500">{prefix}</span>
      <input inputMode={decimals ? 'decimal' : 'numeric'} autoFocus={autoFocus} value={shown} placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.]/g, '');
          if (raw === '') return onChange('');
          if (decimals) return onChange(raw);
          const n = Number(raw.split('.')[0]);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="font-num !text-[34px] font-bold tracking-tight text-right text-slate-900 tabular-nums" />
    </div>
  );
};

// 一般文字輸入
export const TextInput = ({ value, onChange, className = '', ...props }) => (
  <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} className={`field ${className}`} />
);

// 日期輸入（原生選擇器）。平常跟日期一樣寬；放在並排的格子裡時給 wide，填滿那一格（電腦的瀏覽器多一個月曆小圖，留白收窄才放得下）
export const DateInput = ({ value, onChange, wide = false }) => (
  <input type="date" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className={`field ${wide ? '!pr-2 [&::-webkit-calendar-picker-indicator]:!ml-0' : '!w-auto'} tabular-nums font-num font-semibold`} />
);

export const SmallInput = ({ label, suffix, ...props }) => (
  <label className="block min-w-0">
    {label && <span className="block eyebrow mb-1.5 truncate">{label}</span>}
    <span className="field field-row">
      <input {...props} className="tabular-nums font-num font-semibold text-slate-800" />
      {suffix && <span className="text-[13px] font-semibold text-slate-500">{suffix}</span>}
    </span>
  </label>
);

export const Field = ({ label, children }) => (
  <div>
    <div className="eyebrow mb-1.5">{label}</div>
    {children}
  </div>
);

// 今天／昨天＋日期選擇
export const DatePick = ({ value, onChange }) => {
  const today = getTodayString();
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yesterday = toLocalISOString(y);
  const opts = [[today, '今天'], [yesterday, '昨天']];
  const custom = value !== today && value !== yesterday;
  return (
    <div className="flex items-center gap-2">
      {opts.map(([d, l]) => (
        <button key={d} type="button" onClick={() => onChange(d)} aria-pressed={value === d} className="chip">{l}</button>
      ))}
      <label className={`chip relative tabular-nums ${custom ? 'on' : ''}`}>
        {custom ? value.replace(/-/g, '/') : '其他日期'}
        <input type="date" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className="absolute inset-0 opacity-0" />
      </label>
    </div>
  );
};

// ─── 抽屜 ────────────────────────────────────────────────────────────────
// 把手＋標題列＋可捲內容＋固定在底部的按鈕（左：玻璃朱字的刪除，右：漆的儲存；只有刪除時整條寬）；鍵盤出現時整張往上推。
// 用 portal 掛到 body，z-[55]：比頁首、導覽高，但比確認刪除的對話框低。
export const Sheet = ({ title, onClose, children, onSubmit, submitLabel = '儲存', submitDisabled = false, onDelete, deleteLabel = '刪除' }) => createPortal(
  <SheetShell onClose={onClose}>
    <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-1.5">
      <h3 className="text-[20px] font-extrabold tracking-tight text-slate-900 truncate">{title}</h3>
      <button type="button" onClick={onClose} className="icon-btn btn-glass shrink-0" aria-label="關閉"><UiIcon name="close" tight /></button>
    </div>
    <div className="sheet-body"><div data-keep-scroll className="scrollbar-hide space-y-4">{children}</div></div>
    {(onSubmit || onDelete) && (
      <div className="px-4 pb-5 flex gap-2.5">
        {onDelete && (
          <button type="button" onClick={onDelete} className={`btn btn-danger h-14 px-4 text-[15px] ${onSubmit ? 'min-w-24' : 'flex-1'}`}>{deleteLabel}</button>
        )}
        {onSubmit && (
          <button type="button" onClick={onSubmit} disabled={submitDisabled} className="btn btn-ink flex-1 h-14 text-[17px] min-w-0"><span className="truncate">{submitLabel}</span></button>
        )}
      </div>
    )}
  </SheetShell>,
  document.body,
);

// ─── 圖 ──────────────────────────────────────────────────────────────────
// 一條橫向堆疊的比例條：parts = [{ key, value, tone }]
export const StackBar = ({ parts, height = 10 }) => <StackTube parts={parts} height={height} />;

// 單調三次曲線（不會衝過資料點）
const smoothPath = (pts) => {
  const n = pts.length;
  if (n < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const dx = []; const m = []; const t = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1); }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i]; const b = t[i + 1] / m[i]; const s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
};

// 走勢線：points = [{ x: label, y }]，線會「畫」出來，最後一點是一顆紙色的圓點。放在 Card leaf 裡（px-4 pb-2.5）。
// color：淨值 '#2B2622'（家裡的總數，像一筆墨線）、佳欣儲蓄 '#BA7A7E'、阿奇體重 '#B78C3A'、房貸月付 '#6C7EA0'
export const LineChart = ({ points, height = 132, color = '#2B2622', formatY = short, highlightLast = true, baseline = null }) => {
  const uid = useId().replace(/:/g, '');
  const [box, W] = useWidth();
  if (!points || points.length < 2) return <div className="text-[14px] font-medium text-slate-500 text-center py-9">累積兩筆以上紀錄後顯示趨勢</div>;
  const H = height; const padT = 20; const padB = 20;
  const ys = points.map((p) => p.y);
  const lo = Math.min(...ys, baseline ?? Infinity); const hi = Math.max(...ys, baseline ?? -Infinity);
  const range = hi - lo || 1;
  const X = (i) => 6 + (i / (points.length - 1)) * (W - 12);
  const Y = (v) => padT + (1 - (v - lo) / range) * (H - padT - padB);
  const xy = points.map((p, i) => [X(i), Y(p.y)]);
  const line = smoothPath(xy);
  const area = `${line} L${X(points.length - 1).toFixed(1)},${H - padB} L${X(0).toFixed(1)},${H - padB} Z`;
  const last = points[points.length - 1];
  const [lx, ly] = xy[xy.length - 1];
  const text = { fontSize: 11, fontWeight: 600, fill: 'var(--color-slate-500)' };
  return (
    <div ref={box} style={{ height }}>
      {W > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block overflow-visible" role="img" aria-label={`走勢圖，${points[0].x} 到 ${last.x}`}>
          <defs>
            <linearGradient id={`a${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.14" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient>
          </defs>
          {[0, 0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={padT + f * (H - padT - padB)} y2={padT + f * (H - padT - padB)} className="chart-grid" strokeWidth="0.5" />)}
          {baseline !== null && <line x1="0" x2={W} y1={Y(baseline)} y2={Y(baseline)} stroke="rgba(58,46,38,.52)" strokeDasharray="4 2" strokeWidth="1" />}
          <path d={area} fill={`url(#a${uid})`} className="fade-up" style={{ animationDelay: '0.35s', animationDuration: '0.9s' }} />
          <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" pathLength="1" style={{ strokeDasharray: 1, '--len': 1, animation: 'draw 1.3s var(--ease-out) backwards' }} />
          {highlightLast && (
            <g className="pop" style={{ animationDelay: '1.05s', transformOrigin: `${lx}px ${ly}px` }}>
              <circle cx={lx} cy={ly} r="5.5" fill={color} /><circle cx={lx} cy={ly} r="3.5" fill="var(--card)" />
            </g>
          )}
          <text x="6" y={H - 4} {...text}>{points[0].x}</text>
          <text x={W - 6} y={H - 4} {...text} textAnchor="end">{last.x}</text>
          <text x="6" y="12" {...text}>最高 {formatY(hi)}</text>
        </svg>
      )}
    </div>
  );
};
