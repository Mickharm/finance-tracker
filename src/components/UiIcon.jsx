import { UI } from '../lib/uiGlyphs';

const PX = 1.5; // 一格像素 = 1.5pt，全 App 都一樣，圖示不縮放（想小一點就換格數少的圖，不是調大小）

// 介面圖示。圖樣在 lib/uiGlyphs.js，顏色跟著文字顏色走：
//   <UiIcon name="calendar" />                          留著 15×15 的方格（22.5pt），適合導覽、圓形按鈕
//   <UiIcon name="plus" tight />                        只留有畫到的範圍，適合跟文字排在一起
//   <UiIcon name="chevR" tight className="opacity-60" /> 照常加 class；要上色用 text-*
// 圖示本身不給讀螢幕軟體念，只有圖示的按鈕要自己加 aria-label。
export const UiIcon = ({ name, tight = false, className = '', style }) => {
  const g = UI[name] || UI.dot;
  const [x, y, w, h] = tight ? g.box : [0, 0, 15, 15];
  return (
    <svg className={`uii ${className}`} viewBox={`${x} ${y} ${w} ${h}`} style={{ width: w * PX, height: h * PX, ...style }} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <path d={g.d} fill="currentColor" />
      {g.l && <path d={g.l} fill="currentColor" fillOpacity="0.76" />}
    </svg>
  );
};
