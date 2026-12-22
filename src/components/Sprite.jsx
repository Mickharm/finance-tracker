import { FRAMES } from '../lib/pixelFrames';
import { PX } from '../lib/pixelWorld';
import himSheet from '../assets/art/chars/him.png';
import herSheet from '../assets/art/chars/her.png';
import catSheet from '../assets/art/chars/cat.png';

const SHEETS = { him: himSheet, her: herSheet, cat: catSheet };

// 從動作圖裡拿一格出來放在頁面上，例如空狀態裡的貓：<Sprite who="cat" act="sleep" />
// 一格像素 1.5pt，不縮放。有哪些動作見 lib/pixelFrames.js 的 FRAMES；
// act 可以給好幾個，用第一個已經畫好的：act={['box', 'sleep']}
export const Sprite = ({ who = 'cat', act = 'sleep', className = '' }) => {
  const f = FRAMES[who][[act].flat().find((name) => FRAMES[who][name])];
  return (
    <span className={`sprite ${className}`} aria-hidden="true" style={{ width: f.w * PX, height: f.h * PX }}>
      <img src={SHEETS[who]} alt="" draggable="false" style={{ left: -f.x * PX, top: -f.y * PX }} />
    </span>
  );
};
