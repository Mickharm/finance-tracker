// ════════════════════════════════════════════════════════════════════════
// 像素畫工具
// 做法：先用曲線把形狀放大幾倍畫出來（不描邊），再「收」成像素——每一格取出現最多的顏色、
// 顏色收斂到少數幾色（必要時在相近的兩色之間打網點）；最後沿著輪廓描一圈 1 格的外框。
// 外框的顏色跟著物件走（深一階的同色系），是像素遊戲常見的「彩色描邊」，比全黑的線柔和。
// 眼睛、眼鏡這類小東西不靠縮圖，直接一格一格放。
// ════════════════════════════════════════════════════════════════════════
const PX = 2;                                   // 1 格像素 = 畫面上 2px
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hexc = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const mulc = (a, b) => [(a[0] * b[0]) / 255, (a[1] * b[1]) / 255, (a[2] * b[2]) / 255];
const seeded = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const rr = (c, x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath(); };
const vgrad = (c, y0, y1, stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const cdist = (r, g, b, C, i) => { const dr = r - C[i * 3]; const dg = g - C[i * 3 + 1]; const db = b - C[i * 3 + 2]; return dr * dr * 2 + dg * dg * 4 + db * db * 3; };

// 從圖裡挑出 k 個代表色：先挑彼此差最遠的顏色當起點（小面積的點綴色才不會被吃掉），再收斂幾輪
function kPalette(d, k) {
  const n = d.length / 4; const step = Math.max(1, Math.floor(n / 9000)); const S = [];
  for (let i = 0; i < n; i += step) { const j = i * 4; if (d[j + 3] >= 200) S.push(d[j], d[j + 1], d[j + 2]); }
  const m = S.length / 3; if (!m) return [];
  const C = [S[0], S[1], S[2]]; const dist = new Float32Array(m).fill(1e12);
  while (C.length / 3 < k) {
    const ci = C.length / 3 - 1; let best = -1; let bi = 0;
    for (let i = 0; i < m; i++) { const dd = cdist(S[i * 3], S[i * 3 + 1], S[i * 3 + 2], C, ci); if (dd < dist[i]) dist[i] = dd; if (dist[i] > best) { best = dist[i]; bi = i; } }
    if (best < 260) break;
    C.push(S[bi * 3], S[bi * 3 + 1], S[bi * 3 + 2]);
  }
  const kk = C.length / 3; const sum = new Float64Array(kk * 4);
  for (let it = 0; it < 5; it++) {
    sum.fill(0);
    for (let i = 0; i < m; i++) { let bd = 1e12; let bi = 0; for (let c = 0; c < kk; c++) { const dd = cdist(S[i * 3], S[i * 3 + 1], S[i * 3 + 2], C, c); if (dd < bd) { bd = dd; bi = c; } } sum[bi * 4] += S[i * 3]; sum[bi * 4 + 1] += S[i * 3 + 1]; sum[bi * 4 + 2] += S[i * 3 + 2]; sum[bi * 4 + 3]++; }
    for (let c = 0; c < kk; c++) if (sum[c * 4 + 3]) { C[c * 3] = sum[c * 4] / sum[c * 4 + 3]; C[c * 3 + 1] = sum[c * 4 + 1] / sum[c * 4 + 3]; C[c * 3 + 2] = sum[c * 4 + 2] / sum[c * 4 + 3]; }
  }
  return C;
}

// 把放大 ss 倍畫的圖收成像素。colors：最多幾色；dither：0–1，相近兩色之間打網點的程度
function pixelize(src, ss, o = {}) {
  const { colors = 10, dither = 0, bias = 1.5 } = o;
  const W = Math.floor(src.width / ss); const H = Math.floor(src.height / ss);
  const out = cvs(W, H);
  const d = src.getContext('2d').getImageData(0, 0, W * ss, H * ss).data;
  const C = kPalette(d, colors); const k = C.length / 3; if (!k) return out;
  const octx = out.getContext('2d'); const img = octx.createImageData(W, H); const od = img.data;
  const cache = new Int16Array(32768).fill(-1);
  const near = (r, g, b) => { const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3); let v = cache[key]; if (v >= 0) return v; let bd = 1e12; v = 0; for (let c = 0; c < k; c++) { const dd = cdist(r, g, b, C, c); if (dd < bd) { bd = dd; v = c; } } cache[key] = v; return v; };
  const dark = new Uint8Array(k); for (let c = 0; c < k; c++) dark[c] = C[c * 3] * 0.3 + C[c * 3 + 1] * 0.59 + C[c * 3 + 2] * 0.11 < 84 ? 1 : 0;
  const votes = new Float32Array(k); const half = (ss * ss) / 2; const sw = W * ss;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      votes.fill(0); let op = 0; let ar = 0; let ag = 0; let ab = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const j = ((y * ss + sy) * sw + x * ss + sx) * 4;
        if (d[j + 3] >= 128) { op++; const idx = near(d[j], d[j + 1], d[j + 2]); votes[idx] += dark[idx] ? bias : 1; ar += d[j]; ag += d[j + 1]; ab += d[j + 2]; }
      }
      if (op < half) continue;
      let bi = 0; for (let c = 1; c < k; c++) if (votes[c] > votes[bi]) bi = c;
      if (dither > 0) {
        ar /= op; ag /= op; ab /= op;
        let d1 = 1e12; let d2 = 1e12; let i1 = 0; let i2 = 0;
        for (let c = 0; c < k; c++) { const dd = cdist(ar, ag, ab, C, c); if (dd < d1) { d2 = d1; i2 = i1; d1 = dd; i1 = c; } else if (dd < d2) { d2 = dd; i2 = c; } }
        if (i1 === bi && cdist(C[i1 * 3], C[i1 * 3 + 1], C[i1 * 3 + 2], C, i2) < 5200) { const tt = Math.sqrt(d1) / (Math.sqrt(d1) + Math.sqrt(d2) + 1e-6); if (tt * 2 * dither > (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16) bi = i2; }
      }
      const q = (y * W + x) * 4; od[q] = C[bi * 3]; od[q + 1] = C[bi * 3 + 1]; od[q + 2] = C[bi * 3 + 2]; od[q + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

// 沿著輪廓描一圈 1 格的外框（空格子的上下左右有顏色就描）
function outline1(src, color) {
  const w = src.width; const h = src.height; const out = cvs(w, h); const x = out.getContext('2d'); x.drawImage(src, 0, 0);
  const img = x.getImageData(0, 0, w, h); const d = img.data; const a = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  const c = hexc(color);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx; if (a[i]) continue;
    if ((xx > 0 && a[i - 1]) || (xx < w - 1 && a[i + 1]) || (y > 0 && a[i - w]) || (y < h - 1 && a[i + w])) { d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; }
  }
  x.putImageData(img, 0, 0);
  return out;
}
const flipCanvas = (src) => { const c = cvs(src.width, src.height); const x = c.getContext('2d'); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c; };
// 讓畫出來的線至少有 w 寬（縮成像素後才不會斷）
function minLine(c, w) { const desc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'lineWidth'); Object.defineProperty(c, 'lineWidth', { get() { return desc.get.call(this); }, set(v) { desc.set.call(this, Math.max(v, w)); }, configurable: true }); }

// 一個物件的像素圖：draw 在畫面座標畫（原點是物件的定位點 ax, ay）。回傳圖與定位點在圖裡的位置（格）
function obj(wCss, hCss, ax, ay, draw, o = {}) {
  const ss = o.ss || 4; const aw = Math.ceil(wCss / PX) + 2; const ah = Math.ceil(hCss / PX) + 2;
  const hi = cvs(aw * ss, ah * ss); const c = hi.getContext('2d');
  c.setTransform(ss / PX, 0, 0, ss / PX, ss + (ax * ss) / PX, ss + (ay * ss) / PX); minLine(c, PX); draw(c);
  let img = pixelize(hi, ss, { colors: o.colors || 9, bias: o.bias || 1.5 });
  if (o.outline) img = outline1(img, o.outline);
  return { img, ox: 1 + Math.round(ax / PX), oy: 1 + Math.round(ay / PX) };
}
const place = (ctx, o, xCss, yCss) => ctx.drawImage(o.img, Math.round(xCss / PX) - o.ox, Math.round(yCss / PX) - o.oy);

// 分部位組一個角色：每個部位各自收成像素、各自描邊，再照順序疊起來；小細節用 apx 一格一格放。
// f：一個繪圖單位等於幾格；box：角色在單位座標裡的範圍（原點在腳底中央）
function buildSprite(f, box, paint) {
  const SS = 4; const aw = Math.ceil((box.r - box.l) * f) + 4; const ah = Math.ceil((box.b - box.t) * f) + 4;
  const ox = Math.round(-box.l * f) + 2; const oy = Math.round(-box.t * f) + 2;
  const out = cvs(aw, ah); const octx = out.getContext('2d'); octx.imageSmoothingEnabled = false;
  const hi = cvs(aw * SS, ah * SS); const hctx = hi.getContext('2d');
  const api = {
    part(draw, line, colors = 4) {
      hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.clearRect(0, 0, hi.width, hi.height); hctx.setTransform(f * SS, 0, 0, f * SS, ox * SS, oy * SS);
      draw(hctx);
      let p = pixelize(hi, SS, { colors, bias: 1 }); if (line) p = outline1(p, line);
      octx.drawImage(p, 0, 0);
    },
    A: (x, y) => [Math.round(x * f) + ox, Math.round(y * f) + oy],
    apx(ax, ay, col, w = 1, h = 1) { octx.fillStyle = col; octx.fillRect(ax, ay, w, h); },
  };
  paint(api);
  return { img: out, ox, oy };
}
