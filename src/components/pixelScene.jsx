import { useEffect, useRef } from 'react';
import { PX, loadArt, makeWorld, makeStage } from '../lib/pixelWorld';
import { getDevicePayer } from '../lib/quickAdd';
import { useSheetOpen } from './glass';
import himFace from '../assets/art/avatars/him.png';
import herFace from '../assets/art/avatars/her.png';
import catFace from '../assets/art/avatars/cat.png';

// ─── 5.0：畫面背後的像素京都＋最下面的舞台（兩個人、貓、茶席） ───────────────
// 怎麼畫在 lib/pixelWorld.js；這裡決定「什麼時候畫、畫多淡、舞台什麼時候在」：
//   總覽、鎖定畫面（clear）  風景上面清楚、往卡片方向褪成紙色，會動；舞台一直都在。
//                           往下捲時風景跟著褪掉（VEIL），經過那裡的卡片和標題後面才不會太花
//   其他頁                  風景很淡、不動，每分鐘跟著時間換一次天色，字才好讀；
//                           舞台只有捲到最上面或最下面時在，往下看資料就讓開
//   抽屜打開時              風景停住、舞台收起來（glass.jsx 的 useSheetOpen，頁面不用通知）
// 分頁在背景時完全停下；系統開了「減少動態」就只畫靜止的。

// 往紙色褪多少（0 = 原色、1 = 全是紙）。top 是天空、mid 是鹿站的草地、low 是卡片後面
const WASH_CLEAR = { top: 0.06, mid: 0.2, low: 0.9 };
const WASH_PALE = { top: 0.86, mid: 0.86, low: 0.86 };
const WASH_STAGE = { ground: 0.38, chars: 0.04 };
const WORLD_MS = 100;     // 風景會動時每 0.1 秒重畫一次：雲和鹿夠順了，也省電
const FADE_MS = 400;      // 換頁時「清楚 ↔ 很淡」的過渡
const SINK_MS = 480;      // 舞台淡出下沉要多久（index.css 的 .px-dock），這段時間還要繼續畫
// 離最上面或最下面多近才叫出舞台、多遠才收起來（px）。兩個數字分開，停在邊界附近才不會一直閃
const NEAR_IN = 8;
const NEAR_OUT = 40;
// 風景往上收多少：收掉的只是最上面空的天空，「今天」才會在第一眼看得到的地方。
// 高的螢幕（852pt 以上）少收一點，最多少收 48；總覽上方留的空白用同一條算式（index.css 的 --lift）
const liftFor = (h) => 68 - Math.max(0, Math.min(48, (h - 852) * 0.6));
// 總覽往下捲：從第幾 px 開始、再捲多少就褪完、最多褪多少
const VEIL = { from: 24, over: 200, max: 0.82 };

const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// 檢查畫面用：網址加 #t=18.2 可以固定時刻
const hashHour = () => { const m = /[#&?]t=([\d.]+)/.exec(window.location.hash); return m ? Number(m[1]) : null; };
const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
const mixWash = (k) => Object.fromEntries(Object.keys(WASH_CLEAR).map((key) => [key, WASH_CLEAR[key] + (WASH_PALE[key] - WASH_CLEAR[key]) * k]));

// 頁首的日期直接壓在天空上，字色看後面的天色有多亮：夠暗（亮度 0.2 以下，淺字才比墨字清楚）用淺色字，
// 灰灰的清晨、黃昏用最深的墨，其餘照平常
const luminance = (c) => c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const skyInk = (p) => { const l = luminance(p.head); return l < 0.2 ? 'night' : l < 0.45 ? 'dusk' : 'day'; };

const runScene = ({ box, worldCanvas, veil, probe, dock, stageCanvas, want }) => {
  const root = box.parentElement;                      // App 的容器（不捲動；裡面的 <main> 才會捲）
  const world = makeWorld(worldCanvas);
  const stage = makeStage(stageCanvas);
  const still = reduceMotion();
  let ready = false; let alive = true; let w0 = 0; let h0 = 0;
  let sky = null; let pale = 0; let paintedAt = 0; let fog = ''; let moss = '';      // pale：0 清楚、1 很淡
  let worldT = 1.5; let stageT = 1.5;                  // 兩個時鐘：風景停住時它的時鐘也停，雲才不會每分鐘跳一段
  let raf = 0; let last = 0; let frame = 0;
  let near = true; let shown = false; let hiddenAt = -Infinity; let toastAt = '';
  let cheer = false; let cheerTimer = 0; let watched = null;

  const main = () => root.querySelector('main');
  const hour = () => hashHour() ?? nowHour();
  const parallax = () => { const m = main(); const max = m && want.current.clear ? m.scrollHeight - m.clientHeight : 0; return max > 0 ? Math.max(0, Math.min(1, m.scrollTop / max)) : 0; };

  const paintWorld = () => {
    sky = world.draw(worldT, hour(), parallax(), mixWash(pale)); paintedAt = performance.now();
    if (sky) root.dataset.sky = want.current.clear ? skyInk(sky) : 'day';
  };
  const paintStage = () => {
    stage.draw(stageT, sky, WASH_STAGE);
    // 舞台上方的霧、導覽列後面的苔地、頁首的霧面都要跟現在的天色一樣
    if (stage.fog && stage.fog !== fog) { fog = stage.fog; root.style.setProperty('--fog', fog); }
    if (stage.moss && stage.moss !== moss) { moss = stage.moss; root.style.setProperty('--moss', moss); }
  };

  // 寬高看容器。風景往上收多少，總覽上方的空白就少留多少（index.css 的 .scene-gap），
  // 鹿才會一直站在第一張卡的上緣附近
  const layout = () => {
    const w = root.clientWidth; const h = root.clientHeight;
    if (!w || !h || (w === w0 && Math.abs(h - h0) < 2)) return;
    w0 = w; h0 = h;
    const safe = probe.offsetHeight;
    world.resize(w, h, safe - liftFor(h), safe);
    stage.resize(w);
    for (const c of [worldCanvas, stageCanvas]) { c.style.width = `${c.width * PX}px`; c.style.height = `${c.height * PX}px`; }
    stageCanvas.style.top = `${-stage.head}px`;       // 舞台的圖上面多留的那一段，往上超出 .px-dock
    sky = null;
  };

  const measure = () => {
    const m = main();
    veil.style.opacity = m && want.current.clear ? (VEIL.max * Math.max(0, Math.min(1, (m.scrollTop - VEIL.from) / VEIL.over))).toFixed(3) : 0;
    if (!m) { near = true; return; }
    const gap = Math.min(m.scrollTop, m.scrollHeight - m.clientHeight - m.scrollTop);
    if (gap <= NEAR_IN) near = true; else if (gap > NEAR_OUT) near = false;
  };
  const place = () => {
    const { clear, paused, stage: wanted } = want.current;
    const on = wanted && !paused && (clear || near);
    const now = clear ? 'clear' : on ? 'on' : 'off';
    if (now !== toastAt) { toastAt = now; document.documentElement.dataset.stage = now; }      // 提示條放哪裡（index.css 的 .toasts）
    if (on === shown) return;
    shown = on; dock.dataset.on = String(on);
    if (!on) hiddenAt = performance.now();
  };
  const fading = () => pale !== (want.current.clear ? 0 : 1);
  const flowing = () => want.current.clear && !want.current.paused;
  const busy = () => shown || flowing() || fading() || performance.now() - hiddenAt < SINK_MS;

  const tick = (now) => {
    const ms = Math.max(0, Math.min(50, now - last)); last = now; frame++;
    if (flowing()) worldT += ms / 1000;
    if (fading()) {
      const step = ms / FADE_MS; pale = want.current.clear ? Math.max(0, pale - step) : Math.min(1, pale + step);
      if (frame % 2 || !fading()) paintWorld();
    } else if (!sky || (flowing() && now - paintedAt >= WORLD_MS)) paintWorld();
    if (shown || now - hiddenAt < SINK_MS) { stageT += ms / 1000; stage.update(ms / 1000); paintStage(); }
    if (frame % 15 === 0) { measure(); place(); }
    raf = busy() ? requestAnimationFrame(tick) : 0;
  };
  // 該動就動；不該動的時候，只有天色或濃淡變了才重畫一張
  const wake = () => {
    if (!ready || document.hidden) return;
    const goal = want.current.clear ? 0 : 1;
    if (!sky || (still && pale !== goal)) { if (still) pale = goal; paintWorld(); paintStage(); }
    if (!still && !raf && busy()) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };
  const sleep = () => { cancelAnimationFrame(raf); raf = 0; };

  // 記一筆成功：這支手機的主人跳起來撒金幣。抽屜還開著就等它關掉、舞台回來了再跳；
  // 舞台不在（正在往下看資料）就算了，不要晚很久才突然跳
  const cheerNow = () => {
    if (!cheer || want.current.paused) return;
    cheer = false; clearTimeout(cheerTimer);
    cheerTimer = setTimeout(() => { if (shown && raf) stage.burst(getDevicePayer() === 'partner' ? stage.her : stage.him); }, 450);
  };

  // 內容變高變矮（資料載入、展開收合）也要重新看離上下多遠
  const sizes = new ResizeObserver(() => { if (!ready) return; layout(); measure(); place(); wake(); });
  // 換頁、開關抽屜時由元件呼叫
  const sync = () => {
    const page = main()?.firstElementChild || null;
    if (page !== watched) { if (watched) sizes.unobserve(watched); if (page) sizes.observe(page); watched = page; }
    if (!ready) return;
    measure(); place(); cheerNow(); wake();
  };

  const onScroll = () => { measure(); place(); wake(); };
  const onVisible = () => { if (document.hidden) sleep(); else { sky = null; wake(); } };
  const onSpend = () => { cheer = true; cheerNow(); };
  const onMood = (e) => stage.setMood(e.detail);       // 總覽說這個月夠不夠用（ok、warn、over），小人平常做的事會跟著不一樣
  // 舞台不攔觸控，從那裡照樣可以捲動；但那一條後面的內容已經被霧蓋住、看不到，
  // 所以點在上面只會讓小人跳，不會誤按到後面的東西
  const onStage = (e) => {
    if (!shown || (main() && !main().contains(e.target))) return null;
    const r = stageCanvas.getBoundingClientRect(); const x = e.clientX - r.left; const y = e.clientY - r.top;
    return x >= 0 && x <= r.width && y >= stage.head && y <= stage.foot + 10 ? [x, y] : null;
  };
  const onPress = (e) => { if (onStage(e)) e.preventDefault(); };      // 後面如果是輸入框，也不要跳出鍵盤
  const onClick = (e) => {
    const at = onStage(e);
    if (!at) return;
    e.preventDefault(); e.stopPropagation();
    const who = still ? null : stage.hit(...at);
    if (who) stage.jump(who, who.isCat ? 'heart' : 'note');
  };

  sizes.observe(root);
  root.addEventListener('scroll', onScroll, { capture: true, passive: true });      // 捲動不會往上冒泡，用捕獲接 <main> 的
  root.addEventListener('mousedown', onPress, true);
  root.addEventListener('click', onClick, true);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pixel:spend', onSpend);
  window.addEventListener('pixel:mood', onMood);
  const minute = setInterval(() => { if (ready && !document.hidden) { paintWorld(); paintStage(); } }, 60000);
  loadArt().then(() => {
    if (!alive) return;
    ready = true; pale = want.current.clear ? 0 : 1;
    layout(); measure(); place(); wake();
    box.dataset.ready = 'true';
  });

  const stop = () => {
    alive = false; sleep(); clearInterval(minute); clearTimeout(cheerTimer); sizes.disconnect();
    root.removeEventListener('scroll', onScroll, { capture: true });
    root.removeEventListener('mousedown', onPress, true);
    root.removeEventListener('click', onClick, true);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pixel:spend', onSpend);
    window.removeEventListener('pixel:mood', onMood);
    delete root.dataset.sky; delete document.documentElement.dataset.stage;
  };
  return { sync, stop };
};

// clear：總覽與鎖定畫面給 true；view：現在是哪一頁（含子分頁），換頁時才知道要重新量捲動位置；
// stage：給 false 就完全不要舞台（鎖定畫面在矮螢幕上，密碼鍵盤需要那塊地方）
export const PixelLife = ({ clear = false, view = '', stage = true }) => {
  const paused = useSheetOpen();
  const boxRef = useRef(null);
  const worldRef = useRef(null);
  const veilRef = useRef(null);
  const probeRef = useRef(null);
  const dockRef = useRef(null);
  const stageRef = useRef(null);
  const scene = useRef(null);
  const want = useRef({ clear, paused, stage });

  useEffect(() => {
    want.current = { clear, paused, stage };
    scene.current?.sync();
  }, [clear, paused, stage, view]);

  useEffect(() => {
    const s = runScene({ box: boxRef.current, worldCanvas: worldRef.current, veil: veilRef.current, probe: probeRef.current, dock: dockRef.current, stageCanvas: stageRef.current, want });
    scene.current = s; s.sync();
    return () => { s.stop(); scene.current = null; };
  }, []);

  return (
    <>
      <div ref={boxRef} className="px-world" aria-hidden="true"><canvas ref={worldRef} className="px-canvas" /><i ref={veilRef} className="px-veil" /><i ref={probeRef} className="px-probe" /></div>
      <div ref={dockRef} className="px-dock" data-on="false" aria-hidden="true"><canvas ref={stageRef} className="px-canvas" /></div>
    </>
  );
};

// 頭像：29×37 格的半身像（一格 1.5pt，不縮放），外面包一層 .face（紙圓片）就會裁成圓的。
// 圓片比圖小的時候留臉、裁掉頭頂和衣服（位置在 index.css 的 .face-img）
const FACES = { myself: himFace, partner: herFace, cat: catFace };
export const PixelFace = ({ who }) => <img src={FACES[who] || FACES.myself} alt="" aria-hidden="true" draggable="false" className="face-img" />;
