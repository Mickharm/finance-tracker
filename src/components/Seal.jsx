import roundSeal from '../assets/art/objects/seal-round.webp';
import squareSeal from '../assets/art/objects/seal-square.webp';

// ─── 朱印與紅筆：蓋在「一段時間結束、而且結果是好的」的地方 ───────────────
// 印框是畫的（空白的框），字用明體寫在框裡，兩個都用 multiply 疊在紙上，像墨一樣。
// 一個畫面最多一個有字的朱印；沒達成、超支的時候什麼都不蓋。
// 檔案、尺寸、字能寫的範圍（佔整張圖的比例）
const SEALS = {
  round: { src: roundSeal, w: 264, h: 270, box: [0.2629, 0.2644, 0.4833, 0.4726] },
  square: { src: squareSeal, w: 257, h: 259, box: [0.1728, 0.168, 0.6556, 0.6641] },
};

// text：框裡的字（守住、結算用 round；達成用 square）；stamp：出現時播一次蓋章的動作
export const Seal = ({ text, shape = 'round', size = 46, stamp = false, className = '' }) => {
  const { src, w, h, box: [x, y, bw, bh] } = SEALS[shape];
  const height = (size * h) / w;
  const word = { left: x * size, top: y * height, width: bw * size, height: bh * height, fontSize: Math.min(bh * height * 0.78, ((bw * size) / Math.max(1, [...text].length)) * 0.98) };
  return (
    <span className={`seal ${stamp ? 'stamp' : ''} ${className}`} style={{ width: size, height }} role="img" aria-label={text}>
      <img src={src} alt="" draggable="false" />
      <span style={word} aria-hidden="true">{text}</span>
    </span>
  );
};

// 紅筆圈：把一個字圈起來（on）；還沒有就是一個淡淡的虛線圈。small 是 22 的，放在清單列的最前面
export const Brush = ({ on, small = false, children, className = '' }) => (
  <span className={`brush ${small ? 'sm' : ''} ${on ? 'on' : 'off'} ${className}`}>{children}</span>
);
