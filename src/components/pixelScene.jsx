/* eslint-disable react-refresh/only-export-components -- 元件與小工具同檔是刻意設計 */
import { useEffect, useRef } from 'react';
import { PX, makeWorld, makeStage, portrait, iconCanvas } from '../lib/pixelWorld';

// ─── 4.0「京都・秋」：背景的像素風景＋最下面的舞台（兩個人、貓、茶席） ───────────────
// 風景與舞台都是 1 格 = 2px 的小畫布，放大顯示、不平滑。濃淡定案在「很淡」（WASH）。
// 一個 requestAnimationFrame 同時推動兩張畫布：風景每 2 格畫一次、舞台每格畫。
// 背景分頁時停下；系統開了「減少動態」就只畫一張靜止的，每分鐘跟著時間更新一次。
const WASH = 0.7;
const DOCK_H = 160;          // 舞台在畫面上的高度（px）
const SS = 0.75;             // 舞台的縮放：人物、貓、茶席是原本的 75%（iPhone 上 1 格剛好 4.5→整數個實體像素）
const WORLD_EVERY = 6;       // 風景每 6 格才畫一次（約每秒 10 次），省電
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
// 檢查畫面用：網址加 #t=18.2 可以指定時刻
const hashHour = () => { const m = /t=([\d.]+)/.exec(typeof window !== 'undefined' ? window.location.hash : ''); return m ? Number(m[1]) : null; };

export const PixelLife = ({ showStage = true }) => {
  const worldRef = useRef(null);
  const stageRef = useRef(null);
  const dockRef = useRef(null);
  const showRef = useRef(showStage);
  useEffect(() => { showRef.current = showStage; }, [showStage]);

  useEffect(() => {
    const wc = worldRef.current; const sc = stageRef.current; const dock = dockRef.current;
    const root = wc?.parentElement?.parentElement;
    if (!wc || !sc || !root) return undefined;
    const world = makeWorld(wc); const stage = makeStage(sc, 82 / SS);      // 腳底離畫布底部 82px（剛好站在導覽列上）
    const fixedHour = hashHour();
    let sky = null; let raf = 0; let last = 0; let T = 0; let frame = 0; let running = false; let timer = 0; let w0 = 0; let h0 = 0;
    const layout = () => {
      const w = root.clientWidth; const h = root.clientHeight;
      if (!w || !h || (w === w0 && Math.abs(h - h0) < 2)) return;
      w0 = w; h0 = h;
      world.resize(w, h); wc.style.width = `${wc.width * PX}px`; wc.style.height = `${wc.height * PX}px`;
      stage.resize(w / SS, DOCK_H / SS); sc.style.width = `${sc.width * PX * SS}px`; sc.style.height = `${sc.height * PX * SS}px`;
      sky = null;
    };
    // 捲動時風景慢慢往上移一點（視差）
    const parallax = () => { const m = root.querySelector('main'); if (!m) return 0; const max = m.scrollHeight - m.clientHeight; return max > 0 ? Math.max(0, Math.min(1, m.scrollTop / max)) : 0; };
    const hour = () => (fixedHour ?? nowHour());
    const paint = (t) => {
      sky = world.draw(t, hour(), parallax(), WASH);
      if (showRef.current) stage.draw(t, sky, WASH);
      if (stage.fog && dock) dock.style.setProperty('--fog', stage.fog);
    };
    const tick = (now) => {
      if (!running) return;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000 || 0)); last = now; T += dt; frame++;
      if (frame % WORLD_EVERY === 0 || !sky) sky = world.draw(T, hour(), parallax(), WASH);
      if (showRef.current) { stage.update(dt); stage.draw(T, sky, WASH); if (frame % 15 === 0 && stage.fog && dock) dock.style.setProperty('--fog', stage.fog); }
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (running || document.hidden) return;
      if (reduceMotion()) { paint(2); clearInterval(timer); timer = setInterval(() => paint(2), 60000); return; }
      running = true; last = performance.now(); raf = requestAnimationFrame(tick);
    };
    const stop = () => { running = false; cancelAnimationFrame(raf); clearInterval(timer); };
    layout(); paint(1.5); paint(1.5); start();
    const ro = new ResizeObserver(() => { layout(); if (!running) paint(2); });
    ro.observe(root);
    const onVis = () => { if (document.hidden) stop(); else start(); };
    document.addEventListener('visibilitychange', onVis);
    // 點小人會跳：舞台本身不攔觸控（下面的內容照常可以點），用座標判斷有沒有點到
    const onClick = (e) => {
      if (!showRef.current) return;
      const r = sc.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      const a = stage.hit((e.clientX - r.left) / SS, (e.clientY - r.top) / SS);
      if (a) { stage.jump(a, a.isCat ? 'heart' : 'note'); if (!running) paint(T + 0.1); }
    };
    root.addEventListener('click', onClick);
    // 記一筆之後讓男生跳一下、撒幾枚金幣（App 發出 'pixel:spend' 事件）
    const onSpend = () => { if (showRef.current) stage.burst(); };
    window.addEventListener('pixel:spend', onSpend);
    return () => { stop(); ro.disconnect(); document.removeEventListener('visibilitychange', onVis); root.removeEventListener('click', onClick); window.removeEventListener('pixel:spend', onSpend); };
  }, []);

  return (
    <>
      <div className="px-world" aria-hidden="true"><canvas ref={worldRef} className="px-canvas" /></div>
      <div ref={dockRef} className="px-dock" data-on={showStage ? 'true' : 'false'} aria-hidden="true"><canvas ref={stageRef} className="px-canvas" /></div>
    </>
  );
};

// 像素頭像：從角色的正面造型裁出頭的那一塊
export const PixelFace = ({ who, className = '' }) => {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, c.width, c.height);
    x.drawImage(portrait(who === 'partner' ? 'her' : 'him', 22), 0, 0);
  }, [who]);
  return <canvas ref={ref} width={22} height={22} className={`px-img block w-full h-full ${className}`} aria-hidden="true" />;
};

// 分類的像素小圖示（便當、咖啡、抹茶、購物袋、糰子）。照 2 倍放
export const PixelIcon = ({ name }) => {
  const ref = useRef(null);
  useEffect(() => {
    const host = ref.current; if (!host) return;
    const img = iconCanvas(name); img.className = 'px-img'; img.style.width = `${img.width * 2}px`; img.style.height = `${img.height * 2}px`;
    host.replaceChildren(img);
  }, [name]);
  return <i ref={ref} className="w-[22px] h-[20px] shrink-0 grid place-items-center" aria-hidden="true" />;
};

// 一筆支出要配哪個像素小圖示（找不到就回傳 null，照舊用分類圖示）
export const pixelIconFor = (t) => {
  const s = `${t?.note || ''}${t?.category || ''}`;
  if (/抹茶|茶|拿鐵|飲料|奶茶|手搖/.test(s)) return 'matcha';
  if (/咖啡|星巴克|cafe|coffee/i.test(s)) return 'coffee';
  if (/甜點|糰子|蛋糕|點心|下午茶/.test(s)) return 'dango';
  if (/超商|全聯|家樂福|好市多|購物|糧食補給|雜貨|7-?11|全家/i.test(s)) return 'bag';
  if (/日常飲食|早餐|午餐|晚餐|便當|吃|飯|麵/.test(s)) return 'bento';
  return null;
};
