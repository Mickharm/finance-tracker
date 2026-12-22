/* eslint-disable react-refresh/only-export-components -- 元件與 hook 同檔是刻意設計 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { UiIcon } from './UiIcon';
import orbMultiply from '../assets/art/objects/orb-multiply.webp';
import orbScreen from '../assets/art/objects/orb-screen.webp';

// ─── 共用元件：背景、會數數的金額、玻璃球、進度條、滑動分段切換、抽屜外殼 ───

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));

// 背景（放在 App 最底層）：紙的底色。像素風景另外由 PixelLife 畫在上面，圖還沒到之前看到的就是這層。名稱沿用 Aurora。
export const Aurora = () => <div className="aurora" aria-hidden="true" />;

// ─── 數字 ────────────────────────────────────────────────────────────────
// 會從上一次顯示的值「數」到新值。給 id 的話，切換分頁回來不會每次從 0 重數。
const lastShown = new Map();
export const Num = ({ value, digits = 0, id, duration = 900 }) => {
  const ref = useRef(null);
  const target = Number(value) || 0;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const show = (n) => { el.textContent = n.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 }); };
    const from = id && lastShown.has(id) ? lastShown.get(id) : 0;
    let cur = from;
    if (reduceMotion() || from === target) { show(target); if (id) lastShown.set(id, target); return undefined; }
    show(from);
    const t0 = performance.now();
    let raf = 0;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / duration);
      const e = 1 - (1 - p) ** 4;
      cur = from + (target - from) * e;
      show(p < 1 ? (digits ? cur : Math.round(cur)) : target);
      if (p < 1) raf = requestAnimationFrame(tick);
      else cur = target;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); if (id) lastShown.set(id, cur); };
  }, [target, digits, id, duration]);
  return <span ref={ref} />;
};

// 金額：小一號、往上靠的「$」＋等寬數字。animate 會數數。
export const Money = ({ value, digits = 0, className = '', animate = false, id, sign = false, prefix = '$' }) => {
  const v = Number(value) || 0;
  const abs = Math.abs(v);
  return (
    <span className={`money ${className}`}>
      {v < 0 ? <span className="money-sign">−</span> : sign && v > 0 ? <span className="money-sign">+</span> : null}
      {prefix && <span className="money-cur">{prefix}</span>}
      {animate ? <Num value={abs} digits={digits} id={id} /> : <span>{abs.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 })}</span>}
    </span>
  );
};

// ─── 量寬度 ──────────────────────────────────────────────────────────────
// 圖表用：量出外層現在多寬，照實際的寬度畫，字和線就不會跟著螢幕放大縮小，兩側也不會留白。
// const [box, width] = useWidth(); 把 box 放在外層的 ref；還沒量到之前 width 是 0，先不要畫
export const useWidth = () => {
  const [width, setWidth] = useState(0);
  const box = useCallback((el) => {
    if (!el) return undefined;
    const measure = () => setWidth(Math.round(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [box, width];
};

// ─── 玻璃球 ──────────────────────────────────────────────────────────────
// 玻璃是一張畫，拆成兩層：比紙暗的（球緣、厚玻璃、它自己的影子）用 multiply 疊上去，
// 比紙亮的（窗戶的反光、球底聚的光）用 screen，所以放在什麼顏色的紙上都對。
// 水是程式畫的，夾在紙和玻璃中間（顏色見 index.css 的 .orb.tone-*）。
// 因為要跟底下的紙混色，球和卡片之間不可以有會自成一層的東西（opacity、transform、isolation…），
// 不然玻璃會變成一塊白；影子畫裡已經有了，也不要再加。
const ORB = { w: 1007, h: 1031, cx: 471.6, cy: 475.6, r: 462.8, ri: 439.2 };   // 圖上的球：外圈與玻璃內壁（圖的像素）
// 畫面上的水位：剩一點點也看得到一小攤，只有真的全滿才滿到頂（刻度線用同一個換算，上下關係不變）
const shownLevel = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 0.12 + p * 0.74);
const pt = (n) => `${n.toFixed(2)}px`;

// pct：0–1 的水位。
// tone：水的顏色只看狀態 —— emerald 還夠用、orange 吃緊、red 已超支（哪一桶用球下面名字前的圓點表示）。
// size：直徑只用兩種，主卡 92、三顆並排的 84；再小玻璃會糊掉，改用進度條。
// mark：0–1，在球裡畫一道虛線刻度（例如「今天應該剩多少」）。
// value、unit、caption：球中間的數字、單位、下面一行小字；要放別的就用 children
export const Vessel = ({ pct, tone = 'emerald', size = 92, className = '', style, mark = null, value, unit, caption, children }) => {
  const water = tone === 'orange' || tone === 'red' ? tone : 'emerald';
  const level = shownLevel(clamp01(pct));
  const k = size / (2 * ORB.r);
  const ri = ORB.ri * k;
  const glass = { width: pt(ORB.w * k), height: pt(ORB.h * k), left: pt(size / 2 - ORB.cx * k), top: pt(size / 2 - ORB.cy * k) };
  const markAt = mark === null ? null : mark >= 1 ? 0.95 : shownLevel(clamp01(mark));       // 100% 的刻度往下一點，才不會縮成球頂的一個點
  return (
    <div className={`orb tone-${water} ${className}`} style={{ ...style, width: size, height: size, '--level': level.toFixed(4) }}>
      <span className="orb-in" style={{ width: pt(ri * 2), height: pt(ri * 2), left: pt(size / 2 - ri), top: pt(size / 2 - ri) }}>
        {level > 0 && <span className="orb-water" />}
        {level > 0 && level < 1 && <i className="orb-surf" />}
        {markAt !== null && <span className="orb-mark" style={{ top: `${((1 - markAt) * 100).toFixed(2)}%` }} aria-hidden="true" />}
      </span>
      <img className="orb-glass m" src={orbMultiply} style={glass} alt="" draggable="false" />
      <img className="orb-glass s" src={orbScreen} style={glass} alt="" draggable="false" />
      {(children || value !== undefined) && (
        <div className="orb-label">
          {children || <><span className="orb-num">{value}{unit && <small>{unit}</small>}</span>{caption && <span className="orb-cap">{caption}</span>}</>}
        </div>
      )}
    </div>
  );
};

// ─── 進度條：紙上的一道槽，上色填滿 ─────────────────────────────────────
// 條上的一道刻度（例如「今年已過多少時間」）。at：0–1；要放在 position: relative 的外層裡
export const TubeMark = ({ at }) => <span className="tube-mark" style={{ left: `calc(${clamp01(at) * 100}% - 1px)` }} aria-hidden="true" />;

// value / max 的比例。高 8（排行裡的小條用 6）。
// limit：max 是「額度」的時候給 true，超過了整條變朱色（旁邊的字寫「已超支 $金額」，不寫負號）；是「目標」就不要給。
// marker：0–1，在條上畫一道刻度；alert：快用完時，槽的外圈慢慢明滅
export const Tube = ({ value, max = 1, tone = 'emerald', className = '', height = 8, limit = false, marker = null, alert = false }) => {
  const w = max > 0 ? clamp01(value / max) * 100 : 0;
  const ink = limit && value > max ? 'red' : tone;
  return (
    <div className={`relative ${className}`}>
      <div className={`tube ${alert ? 'budget-alert-glow' : ''}`} style={{ height }}>
        <span className={`tube-fill tone-${ink}`} style={{ width: `${w}%` }} />
      </div>
      {marker !== null && <TubeMark at={marker} />}
    </div>
  );
};

// 分段條：好幾段接在一起，段與段之間留一條紙縫。parts = [{ key, value, tone }]；
// total：整條代表多少（不給就是各段加起來＝全滿）；marker：0–1 的刻度（例如今年已過多少時間）
export const StackTube = ({ parts, total, className = '', height = 10, marker = null }) => {
  const sum = total ?? parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  return (
    <div className={`relative ${className}`}>
      <div className="tube stack" style={{ height }}>
        {sum > 0 && parts.filter((p) => p.value > 0).map((p) => (
          <span key={p.key} className={`tube-fill tone-${p.tone}`} style={{ width: `${(p.value / sum) * 100}%` }} />
        ))}
      </div>
      {marker !== null && <TubeMark at={marker} />}
    </div>
  );
};

// ─── 分段切換（一小片紙會滑到選中的那一格） ─────────────────────────────
// options: [[key, label, icon?], ...]，icon 給圖示名稱（見 UiIcon）。
// 一般是紙上的凹槽，高 40；size="sm" 高 32。float 是頁面最上面、壓在風景上的那一條（浮著的薄和紙，高 44）；
// scroll：放不下就橫向捲動，選中的會自己捲進畫面
export const Segmented = ({ options, value, onChange, size = 'md', float = false, scroll = false, className = '', label }) => {
  const trackRef = useRef(null);
  const thumbRef = useRef(null);
  const ready = useRef(false);
  useLayoutEffect(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!track || !thumb) return undefined;
    const place = () => {
      const on = track.querySelector('[aria-pressed="true"]');
      if (!on) { thumb.style.opacity = '0'; return; }
      if (!ready.current) thumb.style.transition = 'none';
      thumb.style.opacity = '1';
      thumb.style.width = `${on.offsetWidth}px`;
      thumb.style.transform = `translateX(${on.offsetLeft}px)`;
      if (!ready.current) { void thumb.offsetWidth; thumb.style.transition = ''; ready.current = true; }
      if (scroll && track.scrollWidth > track.clientWidth) {
        const want = on.offsetLeft - (track.clientWidth - on.offsetWidth) / 2;
        track.scrollTo({ left: Math.max(0, want), behavior: 'smooth' });
      }
    };
    place();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    ro?.observe(track);
    return () => ro?.disconnect();
  }, [value, options.length, scroll]);
  return (
    <div ref={trackRef} className={`seg ${size === 'sm' ? 'sm' : ''} ${float ? 'float' : ''} ${scroll ? 'scroll' : ''} ${className}`} role="group" aria-label={label}>
      <span ref={thumbRef} className="seg-thumb" aria-hidden="true" />
      {options.map(([k, text, icon]) => (
        <button key={String(k)} type="button" className="seg-btn" aria-pressed={value === k} onClick={() => onChange(k)}>
          {icon && <UiIcon name={icon} tight />}{text}
        </button>
      ))}
    </div>
  );
};

// ─── 離場動畫 ────────────────────────────────────────────────────────────
// 元件被 React 卸載的那一刻，把畫面上的節點複製一份留在原地播離場動畫。
// 這樣呼叫端照常 setState(null) 關閉，不用為了動畫延後卸載。
// play(ghost)：對分身播放動畫，回傳要等待的 Animation（或陣列）。
export const useGhostExit = (ref, play) => {
  const playRef = useRef(play);
  useEffect(() => { playRef.current = play; });
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (!el || !el.parentNode || reduceMotion() || typeof el.animate !== 'function') return;
      const parent = el.parentNode;
      const ghost = el.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.setAttribute('aria-hidden', 'true');
      // 捲動位置不會跟著複製，補上
      const src = el.querySelectorAll('[data-keep-scroll]');
      const dst = ghost.querySelectorAll('[data-keep-scroll]');
      const tops = [...src].map((n) => n.scrollTop);
      queueMicrotask(() => {
        if (el.isConnected) return; // 沒有真的被卸載（開發模式的重複執行）
        parent.appendChild(ghost);
        dst.forEach((n, i) => { n.scrollTop = tops[i] || 0; });
        const done = () => ghost.remove();
        try {
          const anims = [].concat(playRef.current(ghost) || []).filter(Boolean);
          if (!anims.length) return done();
          Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(done);
          setTimeout(done, 900);
        } catch { done(); }
      });
    };
  }, [ref]);
};

const EXIT_EASE = 'cubic-bezier(0.4, 0, 0.9, 0.6)';
export const sheetExit = (ghost) => {
  const scrim = ghost.querySelector('[data-scrim]');
  const panel = ghost.querySelector('[data-panel]');
  return [
    scrim?.animate([{ opacity: 0 }], { duration: 260, easing: 'ease', fill: 'forwards' }),
    panel?.animate([{ transform: 'translate3d(0, 110%, 0)' }], { duration: 300, easing: EXIT_EASE, fill: 'forwards' }),
  ];
};
export const modalExit = (ghost) => {
  const scrim = ghost.querySelector('[data-scrim]');
  const panel = ghost.querySelector('[data-panel]');
  return [
    scrim?.animate([{ opacity: 0 }], { duration: 200, easing: 'ease', fill: 'forwards' }),
    panel?.animate([{ opacity: 0, transform: 'scale(0.9)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }),
  ];
};

// ─── 抽屜外殼 ────────────────────────────────────────────────────────────
// 現在開著幾個抽屜。背景的風景與舞台（PixelLife）看這個停下、收起來，頁面不用各自通知
const openSheets = { n: 0, subs: new Set() };
const countSheet = (d) => { openSheets.n += d; openSheets.subs.forEach((f) => f()); };
const subSheets = (f) => { openSheets.subs.add(f); return () => openSheets.subs.delete(f); };
export const useSheetOpen = () => useSyncExternalStore(subSheets, () => openSheets.n > 0);

// 浮在畫面底部的抽屜：進場彈上來、離場滑下去、鍵盤出現時往上推（avoidKeyboard）、
// 抓住上緣的把手往下拉可以關閉。
export const SheetShell = ({ onClose, children, z = 'z-[55]', panelClassName = '', panelStyle, avoidKeyboard = true }) => {
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const scrimRef = useRef(null);
  const drag = useRef(null);
  useGhostExit(rootRef, sheetExit);
  useEffect(() => { countSheet(1); return () => countSheet(-1); }, []);

  // 鍵盤高度 → --kb（iOS 鍵盤不會縮小版面，要自己往上推）
  useEffect(() => {
    const el = panelRef.current;
    const vv = window.visualViewport;
    if (!avoidKeyboard || !el || !vv) return undefined;
    let kb = 0;
    const onResize = () => {
      kb = window.innerHeight - vv.height - vv.offsetTop;
      el.style.setProperty('--kb', kb > 50 ? `${kb}px` : '0px');
    };
    onResize();
    vv.addEventListener('resize', onResize);
    // 抽屜被鍵盤壓矮時，正在輸入的欄位可能跑到下面的按鈕後面，打字時看不到：跟著往上捲，讓它留在看得到的地方
    const box = el.querySelector('.sheet-body > *');
    const follow = new ResizeObserver(() => {
      const field = document.activeElement;
      if (kb <= 50 || !box.contains(field)) return;
      const hidden = field.getBoundingClientRect().bottom + 28 - box.getBoundingClientRect().bottom;      // 28：最底下淡進紙裡的那一段
      if (hidden > 0) box.scrollTop += hidden;
    });
    if (box) follow.observe(box);
    return () => { vv.removeEventListener('resize', onResize); follow.disconnect(); };
  }, [avoidKeyboard]);

  const onDown = (e) => {
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (panelRef.current) panelRef.current.style.transition = 'none';
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const raw = e.clientY - d.y;
    d.dy = raw > 0 ? raw : raw / 5; // 往上拉有阻力
    if (panelRef.current) panelRef.current.style.transform = `translate3d(0, ${d.dy}px, 0)`;
    if (scrimRef.current) scrimRef.current.style.opacity = String(Math.max(0.25, 1 - Math.max(0, d.dy) / 420));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const v = d.dy / Math.max(1, performance.now() - d.t);
    if (d.dy > 110 || (d.dy > 36 && v > 0.55)) { onClose(); return; }
    const p = panelRef.current;
    if (p) { p.style.transition = 'transform 0.5s var(--spring-soft)'; p.style.transform = ''; setTimeout(() => { if (p) p.style.transition = ''; }, 520); }
    if (scrimRef.current) scrimRef.current.style.opacity = '';
  };

  return (
    <div ref={rootRef} className={`sheet-root ${z}`}>
      <div ref={scrimRef} data-scrim className="sheet-scrim" onClick={onClose} />
      <div ref={panelRef} data-panel className={`sheet-panel ${panelClassName}`} style={panelStyle} role="dialog" aria-modal="true">
        <div className="sheet-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-hidden="true" />
        {children}
      </div>
    </div>
  );
};
