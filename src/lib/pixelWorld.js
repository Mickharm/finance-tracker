/* eslint-disable */
// ⚠️ 這個檔案是由 tools/pixel/build.cjs 產生的，不要直接改——改 tools/pixel/ 裡的原始檔再重跑。
// 像素風景（京都・秋）、像素角色（兩個人、貓、鹿）、最下面的舞台（苔地、茶席）。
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

// ════════════════════════════════════════════════════════════════════════
// 角色的像素造型（原點在腳底中央）。預設臉朝右。
//   女生：黑色長直髮（中分）、細框圓眼鏡、米白色素 T、藍色牛仔寬褲，個子比男生矮
//   男生：黑色短髮、厚瀏海到眉毛、黑框眼鏡、黑色素 T、卡其色長褲（身上不背東西）
//   兩個人發呆時是正面；走路、面對面時是側身——五官往前移、看得到後腦勺的頭髮（男生還看得到耳朵）
//   貓　：照家裡那隻金漸層畫的圓潤版，一格一格手排
//   鹿　：奈良的梅花鹿，放在風景裡
// ════════════════════════════════════════════════════════════════════════
const HER = { skin: '#ffe2cf', skinSh: '#f3c1a8', skinLine: '#b9775c', hair: '#2b2a32', hairHi: '#4c4e64', hairLine: '#15141a', tee: '#fdfaf2', teeSh: '#e7dfcf', teeLine: '#a59a84', jeans: '#6f8fb8', jeansHi: '#8eabcf', jeansLine: '#43608a', shoe: '#f6f6f3', shoeLine: '#8d93a0', eye: '#2b1e1b', iris: '#7b5644', blush: '#ffb1aa', mouth: '#c4665a', frame: '#a8766b' };
const HIM = { skin: '#ffdcc3', skinSh: '#eeb898', skinLine: '#b3735a', hair: '#27262c', hairHi: '#474958', hairLine: '#131217', tee: '#3d3c43', teeSh: '#2c2b31', teeLine: '#18171c', jeans: '#cdb287', jeansHi: '#dfc9a3', jeansLine: '#8e7650', shoe: '#f6f6f3', shoeLine: '#8d93a0', eye: '#2b1e1b', iris: '#6a4a3a', blush: '#ffb9ae', mouth: '#c4665a', frame: '#1d1d22', watch: '#eef1f4' };
const F_HER = 0.56; const F_HIM = 0.62;
const limbF = (c, x0, y0, x1, y1, w, col) => { c.lineCap = 'round'; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };

function paintPerson(api, kind, st) {
  const { part, A, apx } = api; const her = kind === 'her'; const P = her ? HER : HIM;
  const walking = st.pose === 'walk'; const side = walking || !!st.side; const hside = false;      // 身體：走路、面對面時轉成側身；頭：一律正面
  const ph = walking ? (st.frame / 8) * TAU : 0; const sw = walking ? Math.sin(ph) : 0;
  const jump = st.pose === 'jump'; const tired = st.mood === 'over' && !jump;
  const bob = walking ? -Math.abs(Math.cos(ph)) * 1.7 : st.frame === 1 && !jump ? 1.7 : 0;      // 走路一上一下、站著時呼吸
  const hipY = -14; const shY = -29 + bob; const hx = 0.6; const hy = shY - 16.3;
  const sx = 0;                                                                // 側身時五官往前移 3 格
  const lens = 'rgba(255,255,255,0.3)';

  // 女生後面的長髮：側身時整片往後垂，前面不留
  if (her) part((c) => { const o = 0; const f = 0; c.fillStyle = P.hair; c.beginPath(); c.moveTo(hx - 17 + o, hy - 6); c.bezierCurveTo(hx - 21 + o, hy + 6, hx - 20 + o, hy + 19, hx - 15.5 + o, hy + 25.5); c.quadraticCurveTo(hx - 2 + o, hy + 28.5, hx + 12.5 + f, hy + 25.5); c.bezierCurveTo(hx + 18.5 + f, hy + 19, hx + 20.5 + o, hy + 6, hx + 17, hy - 6); c.closePath(); c.fill(); }, P.hairLine, 2);

  const arm = (ax0, sy, ang) => {
    const len = 10.6; const ex = ax0 + Math.sin(ang) * len; const ey = sy + Math.cos(ang) * len; const sl = her ? 4.4 : 6.2;
    part((c) => limbF(c, ax0, sy, ex, ey, her ? 4.2 : 4.8, P.skin), P.skinLine, 2);
    part((c) => limbF(c, ax0, sy, ax0 + Math.sin(ang) * sl, sy + Math.cos(ang) * sl, her ? 5.6 : 6.8, P.tee), P.teeLine, 2);
    return [ax0 + Math.sin(ang) * len * 0.8, sy + Math.cos(ang) * len * 0.8];
  };
  arm(side ? -1.2 : -7.6, shY + 3.2, jump ? -2.5 : sw * (side ? 0.62 : 0.22) - 0.06);                    // 後面那隻手

  const leg = (lx, a, lift = 0) => {
    const len = 12.6; const ex = lx + Math.sin(a) * len; const ey = hipY + Math.cos(a) * len - Math.max(0, Math.sin(a)) * 1.5 - lift; const wt = 3.5; const wd = her ? 4.8 : 3.8;
    part((c) => { c.fillStyle = P.shoe; c.beginPath(); c.ellipse(ex + (side ? 2.6 : 1.6), ey + 1.3, side ? 5 : 4.6, 2.8, 0, 0, TAU); c.fill(); }, P.shoeLine, 2);
    part((c) => {
      c.fillStyle = P.jeans; c.beginPath(); c.moveTo(lx - wt, hipY - 1.4); c.lineTo(lx + wt, hipY - 1.4); c.lineTo(ex + wd, ey); c.lineTo(ex - wd, ey); c.closePath(); c.fill();
      c.fillStyle = P.jeansHi; c.beginPath(); c.moveTo(lx - wt, hipY - 1.4); c.lineTo(lx - wt + 2.2, hipY - 1.4); c.lineTo(ex - wd + 2.6, ey); c.lineTo(ex - wd, ey); c.closePath(); c.fill();
    }, P.jeansLine, 3);
  };
  const lgx = side ? 1.4 : 3.6;
  // 正面走路：腳不往兩邊張開，而是左右輪流抬起來（一步一步踏）
  if (walking && !side) { leg(-lgx, 0, Math.max(0, sw) * 2.6); leg(lgx, 0, Math.max(0, -sw) * 2.6); } else { leg(-lgx, -sw * 0.6); leg(lgx, sw * 0.6); }

  const half = (her ? 8.2 : 9.6) * (side ? 0.8 : 1); const tcx = side ? 0.6 : 0; const hem = her ? hipY - 0.2 : hipY + 2.4;
  part((c) => {
    c.fillStyle = P.tee; c.beginPath(); c.moveTo(tcx - half, shY + 3.4); c.quadraticCurveTo(tcx - half, shY, tcx - half + 3.2, shY); c.lineTo(tcx + half - 3.2, shY); c.quadraticCurveTo(tcx + half, shY, tcx + half, shY + 3.4); c.lineTo(tcx + half - 0.4, hem); c.lineTo(tcx - half + 0.4, hem); c.closePath(); c.fill();
    c.fillStyle = P.teeSh; if (side) c.fillRect(tcx - half, shY + 2.4, 3.6, hem - shY - 2.4); else c.fillRect(half - 4.2, shY + 2.4, 4.2, hem - shY - 2.4); c.fillRect(tcx - half, hem - 1.7, half * 2, 1.7);
  }, P.teeLine, 3);
  { const [ax, ay] = A(side ? 2.6 : 0.6, shY + 0.3); apx(ax, ay, P.skin, 2, 1); }                                    // 領口
  const wf = arm(side ? 1.8 : 7.6, shY + 3.2, jump ? 2.5 : -sw * (side ? 0.62 : 0.22) + 0.06);                                      // 前面那隻手
  if (!her) { const [ax, ay] = A(wf[0], wf[1]); apx(ax - 1, ay, P.watch, 3, 1); }                                    // 手錶

  if (!her) part((c) => { c.fillStyle = P.skin; c.beginPath(); c.arc(hx - 15.8, hy + 3.6, 3, 0, TAU); c.fill(); }, P.skinLine, 2);
  part((c) => { c.fillStyle = P.skin; c.beginPath(); c.ellipse(hx, hy, 16.4, 15, 0, 0, TAU); c.fill(); c.save(); c.clip(); c.fillStyle = P.skinSh; c.beginPath(); c.ellipse(hx - 1, hy + 22.6, 18, 9, 0, 0, TAU); c.fill(); c.restore(); }, P.skinLine, 3);

  // 臉：一格一格放。側身時靠外的那隻眼睛與鏡框窄一格（有遠近）
  const [bx0, ey0] = A(hx - 5.4, hy + 3); const lx0 = bx0 + sx; const rx0 = lx0 + (hside ? 6 : 7);
  const eyes = [[lx0, 2], [rx0, hside ? 1 : 2]];
  eyes.forEach(([ex, ew]) => {
    if (her) apx(ex - 1, ey0 - 2, lens, ew + 2, 4); else apx(ex - 1, ey0 - 1, lens, ew + 2, 3);                      // 鏡片
    if (st.blink || tired) { apx(ex, ey0, P.eye, ew, 1); return; }
    if (her) { apx(ex, ey0 - 2, P.eye, ew, 4); apx(ex, ey0 - 1, '#ffffff'); apx(ex, ey0 + 1, P.iris, ew, 1); }
    else { apx(ex, ey0 - 1, P.eye, ew, 3); apx(ex, ey0 - 1, '#ffffff'); if (ew > 1) apx(ex + 1, ey0 + 1, P.iris); }
  });
  { const by = A(0, hy + 7.6)[1]; apx(lx0 - 3, by + 1, P.blush, 2, 1); if (!hside) apx(rx0 + 3, by + 1, P.blush, 2, 1); }
  { const mx = lx0 + 4; const my = A(0, hy + 9.6)[1]; if (jump) apx(mx, my, P.mouth, 2, 2); else if (tired) apx(mx - 1, my + 1, P.mouth, 3, 1); else { apx(mx, my + 1, P.mouth, 2, 1); apx(mx - 1, my, P.mouth); apx(mx + 2, my, P.mouth); } }

  if (her) {
    const fo = hside ? 5.2 : 0; const fr = Math.min(fo, 3.8);                              // 側身時頭髮的開口跟著臉往前移：後面的頭髮變多、前面只剩一綹
    part((c) => {
      c.fillStyle = P.hair; c.beginPath();
      c.moveTo(hx - 19.2, hy + 20); c.bezierCurveTo(hx - 21.6, hy + 8, hx - 21.4, hy - 2, hx - 20.4, hy - 7);
      c.bezierCurveTo(hx - 20, hy - 17.6, hx - 11, hy - 21.6, hx, hy - 21.2); c.bezierCurveTo(hx + 11, hy - 21.6, hx + 20.4, hy - 17.6, hx + 20.4, hy - 7);
      if (hside) { c.bezierCurveTo(hx + 21, hy - 3, hx + 20.6, hy + 2, hx + 19.6, hy + 7); c.lineTo(hx + 17.6, hy + 6); }
      else { c.bezierCurveTo(hx + 21.4, hy - 2, hx + 21.2, hy + 8, hx + 19, hy + 20); c.quadraticCurveTo(hx + 16, hy + 23.6, hx + 12.6, hy + 21.6); c.lineTo(hx + 15, hy + 7); }
      c.quadraticCurveTo(hx + 14.4 + fr, hy - 7.4, hx + 1.6 + fo, hy - 14);
      c.quadraticCurveTo(hx - 12.8 + fo, hy - 7.8, hx - 15.2 + fo, hy + 7); c.lineTo(hx - 13 + fo, hy + 21.6); c.quadraticCurveTo(hx - 16.4, hy + 23.6, hx - 19.2, hy + 20); c.closePath(); c.fill();
      c.strokeStyle = P.hairHi; c.lineWidth = 2.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(hx - 14.4, hy - 9); c.quadraticCurveTo(hx - 9, hy - 15.6, hx - 2.6, hy - 16.6); c.stroke();
      c.beginPath(); c.moveTo(hx + 5.4 + fo * 0.5, hy - 16.4); c.quadraticCurveTo(hx + 11.6 + fo * 0.4, hy - 14.6, hx + 15.4, hy - 8.6); c.stroke();
    }, P.hairLine, 3);
    eyes.forEach(([ex, ew]) => { const x0 = ex - 2; const y0 = ey0 - 3; const fw = ew + 4; apx(x0 + 1, y0, P.frame, fw - 2, 1); apx(x0 + 1, y0 + 5, P.frame, fw - 2, 1); apx(x0, y0 + 1, P.frame, 1, 4); apx(x0 + fw - 1, y0 + 1, P.frame, 1, 4); });
    if (hside) apx(lx0 - 5, ey0 - 1, P.frame, 3, 1); else apx(lx0 - 4, ey0 - 1, P.frame, 2, 1);
  } else {
    part((c) => {
      c.fillStyle = P.hair; c.beginPath();
      c.moveTo(hx - 17, hy + 3.4); c.bezierCurveTo(hx - 20.6, hy - 12, hx - 12.4, hy - 22, hx + 0.4, hy - 21.6); c.bezierCurveTo(hx + 12.6, hy - 21.6, hx + 20, hy - 12, hx + 16.8, hy + 2);
      c.lineTo(hx + 14.6, hy - 2.4); c.lineTo(hx + 10.2, hy - 0.8); c.lineTo(hx + 5.2, hy - 2.6); c.lineTo(hx + 0.6, hy - 1); c.lineTo(hx - 4.4, hy - 2.6); c.lineTo(hx - 9.4, hy - 1); c.lineTo(hx - 13.6, hy - 2.6); c.lineTo(hx - 14.8, hy + 2.4); c.closePath(); c.fill();
      // 側身：後腦勺的頭髮一路蓋到脖子
      if (hside) { c.beginPath(); c.moveTo(hx - 18, hy - 6); c.bezierCurveTo(hx - 19.6, hy + 3, hx - 17.8, hy + 10.4, hx - 13, hy + 13); c.lineTo(hx - 8.4, hy + 10.8); c.quadraticCurveTo(hx - 6.4, hy + 3, hx - 9, hy - 4); c.closePath(); c.fill(); }
      c.strokeStyle = P.hairHi; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(hx - 10.6, hy - 13.6); c.quadraticCurveTo(hx - 3, hy - 17.8, hx + 6, hy - 15.6); c.stroke();
    }, P.hairLine, 3);
    if (hside) part((c) => { c.fillStyle = P.skin; c.beginPath(); c.ellipse(hx - 8.2, hy + 5, 2.6, 3.1, 0, 0, TAU); c.fill(); }, P.skinLine, 2);      // 側身看得到耳朵
    { const [fx, fy] = A(hx - 9.4, hy - 2.4); [0, 5, 10, 15].forEach((dx, i) => apx(fx + dx, fy - 4 + (i % 2), P.hairHi, 1, 3)); [3, 8, 13].forEach((dx) => apx(fx + dx, fy + 1, P.skin, 1, 1)); }
    // 黑框眼鏡：方框，框比女生的粗、顏色深
    eyes.forEach(([ex, ew]) => { const x0 = ex - 2; const y0 = ey0 - 2; const fw = ew + 4; apx(x0, y0, P.frame, fw, 1); apx(x0, y0 + 1, P.frame, 1, 3); apx(x0 + fw - 1, y0 + 1, P.frame, 1, 3); apx(x0, y0 + 4, P.frame, fw, 1); });
    if (hside) apx(lx0 - 5, ey0 - 1, P.frame, 3, 1); else apx(lx0 - 4, ey0 - 2, P.frame, 2, 1);
  }
  if (tired) { const [tx, ty] = A(hx + 18, hy - 8); apx(tx, ty, '#7cc3ee'); apx(tx - 1, ty + 1, '#7cc3ee', 3, 2); apx(tx, ty + 3, '#7cc3ee'); apx(tx - 1, ty + 1, '#d8f0ff'); }
}

// ── 手排的像素：貓、鹿、小圖示 ──────────────────────────────────────────
// 貓（圓潤版）：頭比身體大；眼睛是 4×4 的圓眼，黑亮、左上一點反光、右下一點黃綠色的光；臉頰有腮紅；
// 粉紅鼻子、ω 形的嘴；嘴邊到胸口是奶油色；額頭兩撇淡紋；尾巴粗、尾尖深色。
const CATP = { o: '#7a4e2c', G: '#edb262', L: '#f8d596', D: '#d9943f', W: '#fff6e6', E: '#a9bf4c', P: '#2a1c18', H: '#ffffff', N: '#ef8f8a', I: '#f6b9aa', T: '#6a4428', m: '#9a5a44', b: '#f7a89c' };
const CAT_HEAD = [
  '..oo.........oo..',
  '.oGGo.......oGGo.',
  '.oGIGoooooooGIGo.',
  '.oGGGGGGGGGGGGGo.',
  'oGGGGGGDGDGGGGGGo',
  'oGGGGGGGGGGGGGGGo',
  'oGGPPGGGGGGGPPGGo',
  'oGPHPPGGGGGPHPPGo',
  'oGPPEPGWNWGPPEPGo',
  'oGGPPGGmWmGGPPGGo',
  'oGbbGGWWWWWGGbbGo',
  '.oGGGGWWWWWGGGGo.',
  '..ooGGGWWWGGGoo..',
  '....ooooooooo....',
];
const CAT_SIT = [
  '....oGGWWWGGo....',
  '...oGGGWWWGGGo...',
  '..oGGGGWWWGGGGo..',
  '..oDGGGWWWGGGDo..',
  '..oDGoGGWGGoGDo..',
  '...oGoWWoWWoGo...',
  '....ooooooooo....',
];
const CAT_TAIL_SIT = [
  ['.oo...', 'oTTo..', 'oTTo..', '.oDGo.', '..oGGG', '...ooo'],
  ['..oo..', '.oTTo.', '.oTTo.', '.oDGo.', '..oGGG', '...ooo'],
];
const gmk = (w, h) => ({ w, h, d: new Array(w * h).fill('.') });
const gset = (g, x, y, ch) => { if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.d[y * g.w + x] = ch; };
const gpaste = (g, rows, x, y) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') gset(g, x + i, y + j, ch); }));
const grect = (g, x, y, w, h, ch) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) gset(g, x + i, y + j, ch); };
const gell = (g, cx, cy, rx, ry, ch, clip) => { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1 && (!clip || clip(x, y))) gset(g, x, y, ch); } };
const goutline = (g) => { const src = g.d.slice(); for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { if (src[y * g.w + x] !== '.') continue; const n = (xx, yy) => (xx >= 0 && yy >= 0 && xx < g.w && yy < g.h && src[yy * g.w + xx] !== '.'); if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) g.d[y * g.w + x] = 'o'; } };
const gcanvas = (g, pal = CATP) => { const c = cvs(g.w, g.h); const x = c.getContext('2d'); for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const ch = g.d[j * g.w + i]; if (ch !== '.') { x.fillStyle = pal[ch] || '#ff00ff'; x.fillRect(i, j, 1, 1); } } return c; };
const grows = (rows, pal) => { const g = gmk(rows[0].length, rows.length); gpaste(g, rows, 0, 0); return gcanvas(g, pal); };
// 頭：依狀態換眼睛（閉眼是往下彎的一道線；晚上瞳孔放到最大）
const CAT_SHUT = { 6: 'oGGGGGGGGGGGGGGGo', 7: 'oGoGGoGGGGGoGGoGo', 8: 'oGGooGGWNWGGooGGo', 9: 'oGGGGGGmWmGGGGGGo' };
const CAT_NIGHT = { 8: 'oGPPPPGWNWGPPPPGo' };
const catHeadRows = (st) => CAT_HEAD.map((r, j) => ((st.blink || st.pose === 'sleep') ? CAT_SHUT[j] : st.night ? CAT_NIGHT[j] : null) || r);
function catSprite(st) {
  const fr = st.frame || 0;
  if (st.pose === 'sit') {
    const g = gmk(23, 19);
    gpaste(g, catHeadRows(st), 4, 0); gpaste(g, CAT_TAIL_SIT[fr % 2], 1, 13); gpaste(g, CAT_SIT, 4, 12);
    return { img: gcanvas(g), ox: 12, oy: 18 };
  }
  if (st.pose === 'sleep') {
    const g = gmk(31, 18);
    gell(g, 11, 12.6, 9.5, 4.8, 'G'); gell(g, 11, 12.6, 9.5, 4.8, 'D', (x, y) => y <= 8 + (fr % 2)); gell(g, 11, 13.6, 7.4, 2.8, 'L', (x, y) => y >= 15);
    grect(g, 3, 15, 8, 2, 'G'); grect(g, 9, 15, 3, 2, 'T');                                    // 尾巴繞到前面
    goutline(g);
    gpaste(g, catHeadRows({ ...st, pose: 'sleep' }), 13, 4);
    return { img: gcanvas(g), ox: 15, oy: 17 };
  }
  // 站著／走路：身體是短短圓圓的側面，臉轉過來看鏡頭；尾巴往上翹
  const walking = st.pose === 'walk'; const g = gmk(29, 22); const bob = walking && fr % 2 ? -1 : 0;
  const tail = fr % 4 < 2 ? [[2, 13], [1, 12], [1, 11], [1, 10], [1, 9], [2, 8], [3, 7]] : [[2, 13], [1, 12], [0, 11], [0, 10], [0, 9], [0, 8], [1, 7]];
  tail.forEach(([x, y], i) => grect(g, x, y + bob, 3, 1, i >= tail.length - 2 ? 'T' : i === tail.length - 3 ? 'D' : 'G'));
  const legs = [[4, 0, 'D'], [7, 1, 'G'], [12, 1, 'D'], [15, 0, 'G']];
  legs.forEach(([x, grp, ch]) => { const k = walking ? fr % 4 : 0; const s = k === 1 ? (grp ? 1 : -1) : k === 3 ? (grp ? -1 : 1) : 0; const lifted = (k === 1 && grp === 1) || (k === 3 && grp === 0); grect(g, x + s, 16, 3, lifted ? 3 : 4, ch); grect(g, x + s, lifted ? 19 : 20, 3, 1, 'W'); });
  gell(g, 10.5, 14 + bob, 7.5, 4.6, 'G'); gell(g, 10.5, 14 + bob, 7.5, 4.6, 'D', (x, y) => y <= 10 + bob); gell(g, 10.5, 14 + bob, 7.5, 4.6, 'L', (x, y) => y >= 17 + bob); gell(g, 16.5, 16 + bob, 3, 3, 'W');
  goutline(g);
  gpaste(g, catHeadRows(st), 11, 2 + bob);
  return { img: gcanvas(g), ox: 14, oy: 21 };
}

// 奈良的梅花鹿：側面、臉朝右。pose：'stand' 抬頭｜'graze' 低頭（像在鞠躬）；stag：有角的公鹿
const DEERP = { o: '#7a5236', F: '#d9a064', D: '#b98248', C: '#f7e8cc', W: '#fff8ea', K: '#3a2a22', A: '#a8875c', I: '#f2b3a4' };
function deerSprite(st) {
  const g = gmk(22, 19); const graze = st.pose === 'graze';
  [[4, 'D'], [6, 'F'], [11, 'D'], [13, 'F']].forEach(([x, ch]) => { grect(g, x, 12, 2, 4, ch); grect(g, x, 16, 2, 1, 'K'); });      // 腿與蹄
  gell(g, 9, 10.6, 5.8, 3, 'F'); gell(g, 9, 10.6, 5.8, 3, 'C', (x, y) => y >= 13);                                                    // 身體與肚子
  grect(g, 2, 9, 2, 2, 'W');                                                                                                           // 白屁股
  if (graze) { grect(g, 13, 10, 3, 3, 'F'); grect(g, 14, 12, 3, 3, 'F'); gell(g, 17.5, 15.4, 2.7, 1.9, 'F'); grect(g, 14, 11, 2, 1, 'F'); }
  else { grect(g, 12, 8, 3, 3, 'F'); grect(g, 13, 6, 3, 3, 'F'); gell(g, 16.4, 5.4, 2.7, 2, 'F'); grect(g, 18, 5, 2, 2, 'F'); grect(g, 13, 2, 2, 3, 'F'); }
  goutline(g);
  [[5, 9], [7, 10], [9, 9], [11, 10], [6, 11], [10, 11]].forEach(([x, y]) => gset(g, x, y, 'W'));                                    // 背上的白點
  if (graze) { gset(g, 17, 15, 'K'); gset(g, 19, 16, 'K'); }
  else { gset(g, 16, 5, 'K'); gset(g, 19, 6, 'K'); gset(g, 13, 3, 'I'); }
  if (st.stag && !graze) [[15, 2], [15, 1], [14, 0], [16, 0], [17, 2], [18, 1], [18, 0], [17, 1]].forEach(([x, y]) => gset(g, x, y, 'A'));
  return { img: gcanvas(g, DEERP), ox: 9, oy: 17 };
}

// 明細旁邊的小圖示（照分類放）：便當、咖啡、抹茶飲料、購物袋、和菓子
const ICONP = { o: '#6b4a3a', W: '#fffaf0', R: '#e2623a', G: '#a9c65f', g: '#7f9f48', Y: '#f2c14e', B: '#9a6a4a', C: '#f3dfb8', K: '#3a2a22', P: '#f4a6b0', U: '#6f93c8', S: '#d8cfc0' };
const ICONS = {
  bento: ['.oooooooo.', 'oWWWWoYYYo', 'oWRWWoYYYo', 'oWWWWoGGRo', 'oWWWWoGGRo', '.oooooooo.'],
  coffee: ['...o..o....', '..o..o.....', '.ooooooo...', 'oBBBBBBBoo.', 'oWWWWWWWoWo', 'oWWWWWWWoo.', '.oWWWWWo...', '..ooooo....'],
  matcha: ['.....oo.', '....oo..', '.oooooo.', 'oWWWWWWo', 'oGGGGGGo', '.oGGGGo.', '.oGKGKo.', '.oKGKGo.', '..oooo..'],
  bag: ['..oo.oo..', '.o..o..o.', 'ooooooooo', 'oWWWWWWWo', 'oWUUUUUWo', 'oWWWWWWWo', 'oWWWWWWWo', 'ooooooooo'],
  dango: ['.ooo.ooo.ooo...', 'oPPPoWWWoGGGo..', 'oPPPoWWWoGGGooo', 'oPPPoWWWoGGGo..', '.ooo.ooo.ooo...'],
};
const iconCanvas = (name) => grows(ICONS[name] || ICONS.bag, ICONP);

// 表情泡泡
function paintBubble(api, kind) {
  api.part((c) => {
    c.fillStyle = '#ffffff'; c.beginPath(); rr(c, -12, -28, 24, 20, 8); c.fill(); c.beginPath(); c.moveTo(-3.6, -9.4); c.lineTo(0, -3.2); c.lineTo(3.6, -9.4); c.closePath(); c.fill();
    c.translate(0, -18);
    if (kind === 'heart') { c.fillStyle = '#f0626a'; c.beginPath(); c.moveTo(0, 5.6); c.bezierCurveTo(-8.6, -1, -5.4, -7.6, 0, -3); c.bezierCurveTo(5.4, -7.6, 8.6, -1, 0, 5.6); c.fill(); }
    else if (kind === 'note') { c.fillStyle = '#4f7fd0'; c.beginPath(); c.ellipse(-2.4, 3.6, 3.2, 2.5, -0.3, 0, TAU); c.fill(); c.fillRect(-0.2, -5.8, 1.9, 9.4); c.beginPath(); c.moveTo(1.5, -5.8); c.quadraticCurveTo(6.4, -4.4, 5.2, 0.6); c.quadraticCurveTo(4.4, -2.2, 1.5, -2.4); c.closePath(); c.fill(); }
    else if (kind === 'zzz') { c.strokeStyle = '#4f7fd0'; c.lineWidth = 2; c.lineCap = 'butt'; c.lineJoin = 'miter'; [[-5.8, -0.6, 5.6], [1, -5.6, 4]].forEach(([zx, zy, zs]) => { c.beginPath(); c.moveTo(zx, zy); c.lineTo(zx + zs, zy); c.lineTo(zx, zy + zs); c.lineTo(zx + zs, zy + zs); c.stroke(); }); }
    else if (kind === 'sweat') { c.fillStyle = '#69b5ea'; c.beginPath(); c.moveTo(0, -6.4); c.quadraticCurveTo(6.8, 2.6, 0, 5.6); c.quadraticCurveTo(-6.8, 2.6, 0, -6.4); c.fill(); }
    else if (kind === 'bang') { c.fillStyle = '#ee5a52'; c.fillRect(-2, -6.6, 4, 7.8); c.fillRect(-2, 2.8, 4, 3.4); }
    else if (kind === 'matcha') { c.fillStyle = '#4a3a32'; c.beginPath(); c.moveTo(-6.6, -2.4); c.lineTo(6.6, -2.4); c.quadraticCurveTo(6.2, 5.6, 2.8, 6); c.lineTo(-2.8, 6); c.quadraticCurveTo(-6.2, 5.6, -6.6, -2.4); c.fill(); c.fillStyle = '#8fb04f'; c.beginPath(); c.ellipse(0, -2.6, 5.6, 2, 0, 0, TAU); c.fill(); }
    else if (kind === 'dango') { c.fillStyle = '#9a6a4a'; c.fillRect(-0.8, -7.4, 1.6, 14.4); [['#f4a6b0', -4.6], ['#f3dfb8', 0], ['#a9c65f', 4.6]].forEach(([col, y]) => { c.fillStyle = col; c.beginPath(); c.arc(0, y - 1, 2.8, 0, TAU); c.fill(); }); }
    else if (kind === 'anger') { c.strokeStyle = '#e0483c'; c.lineWidth = 2.2; c.lineCap = 'round'; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx2, sy2]) => { c.beginPath(); c.moveTo(sx2 * 1.4, sy2 * 5.2); c.quadraticCurveTo(sx2 * 1.4, sy2 * 1.4, sx2 * 5.2, sy2 * 1.4); c.stroke(); }); }
    else if (kind === 'stock') { c.strokeStyle = '#4f9a5a'; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-6.4, 4); c.lineTo(-2.4, -0.4); c.lineTo(0.6, 2.2); c.lineTo(5.6, -4.4); c.stroke(); c.fillStyle = '#4f9a5a'; c.beginPath(); c.moveTo(6.8, -6); c.lineTo(6.8, -1.6); c.lineTo(2.6, -5.6); c.closePath(); c.fill(); }
    else if (kind === 'cash') { c.fillStyle = '#8cc078'; c.fillRect(-7, -4.4, 14, 8.8); c.fillStyle = '#5f9a52'; c.fillRect(-7, -4.4, 14, 1.6); c.fillRect(-7, 2.8, 14, 1.6); c.fillStyle = '#e8f4d8'; c.beginPath(); c.arc(0, 0, 2.6, 0, TAU); c.fill(); }
    else if (kind === 'coin') { c.fillStyle = '#d9b46a'; c.beginPath(); c.arc(0, 0, 5.6, 0, TAU); c.fill(); c.fillStyle = '#8a6a22'; c.fillRect(-0.9, -3, 1.8, 6); }
  }, '#5b4338', 6);
}

// 造型的快取：同一個姿勢與格數只算一次
const spriteCache = new Map();
function getSprite(kind, st) {
  const key = `${kind}|${st.pose}|${st.frame}|${st.blink ? 1 : 0}|${st.mood === 'over' ? 1 : 0}|${st.night ? 1 : 0}|${st.side ? 1 : 0}|${st.stag ? 1 : 0}`;
  let s = spriteCache.get(key);
  if (!s) {
    const r = kind === 'cat' ? catSprite(st) : kind === 'deer' ? deerSprite(st) : kind === 'bubble' ? buildSprite(0.6, { l: -15, r: 15, t: -31, b: 1 }, (api) => paintBubble(api, st.pose)) : buildSprite(kind === 'her' ? F_HER : F_HIM, { l: -25, r: 27, t: -72, b: 5 }, (api) => paintPerson(api, kind, st));
    s = { r: r.img, l: flipCanvas(r.img), ox: r.ox, oy: r.oy, w: r.img.width, h: r.img.height };
    spriteCache.set(key, s);
  }
  return s;
}
// 頭像：從正面站姿的造型裁出頭的那一塊（size 格見方）
function portrait(kind, size = 22) {
  const s = getSprite(kind, { pose: 'stand', frame: 0 }); const F = kind === 'her' ? F_HER : F_HIM;
  const cx = s.ox + Math.round(0.6 * F); const cy = s.oy + Math.round(-42.4 * F);
  const c = cvs(size, size); const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(s.r, Math.round(cx - size / 2), Math.round(cy - size / 2), size, size, 0, 0, size, size);
  return c;
}

// ════════════════════════════════════════════════════════════════════════
// 像素風景：京都・秋（場景與濃淡已經定案）
//   遠處是東山與「大」字；山腰下是清水寺——檜皮葺的大屋頂、往前伸出去的舞台、舞台下面一格一格的木柱，
//   旁邊是朱紅的三重塔，四周是紅葉與銀杏；前面的草地上有兩隻奈良的梅花鹿（一隻偶爾低頭）。
//   近處還有鳥居、竹子、石燈籠與踏石。抹茶的茶席放在最下面的舞台上（畫法在這裡，舞台會用）。
// 畫法：每層地形先收成像素，物件各自描邊再放上去；時間連續；最後整張用紙色刷淡，而且越往下越淡（留白）。
// 風景只是背景：像印在紙上的淡彩，主角是前面的記帳物件。
// ════════════════════════════════════════════════════════════════════════
const SKY_KEYS = [
  [0, '#0a0f2e', '#16215a', '#2a3c7c', '#5d6cb8', '#55649f', '#2f3b76'],
  [4.6, '#0c1235', '#1b2862', '#34468a', '#6272bc', '#5a69a6', '#33407c'],
  [5.8, '#3a4a92', '#b98dbb', '#ffc89c', '#dcabc2', '#ffdcd2', '#c79cb9'],
  [7.2, '#58aef0', '#a6dbf8', '#fdead0', '#fff0dc', '#ffffff', '#f4dccb'],
  [10, '#3d9dee', '#8ccef7', '#def2fb', '#ffffff', '#ffffff', '#d3e9f8'],
  [14.5, '#3d9dee', '#8ccef7', '#e3f4fb', '#ffffff', '#ffffff', '#d3e9f8'],
  [16.6, '#4a97e2', '#a3d1ef', '#ffe5ba', '#ffedd0', '#fff6e6', '#efcda6'],
  [18, '#535eb5', '#ee8a7b', '#ffcd84', '#ffae86', '#ffd2b2', '#de8886'],
  [19, '#252c6c', '#70529a', '#de889b', '#a48bc7', '#b89bd1', '#69599b'],
  [20.2, '#0e1438', '#1e2a66', '#3c4a8e', '#6777bd', '#5b69a9', '#343f7a'],
  [24, '#0a0f2e', '#16215a', '#2a3c7c', '#5d6cb8', '#55649f', '#2f3b76'],
].map((k) => [k[0], ...k.slice(1).map(hexc)]);
function skyAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0; while (i < SKY_KEYS.length - 2 && h >= SKY_KEYS[i + 1][0]) i++;
  const a = SKY_KEYS[i]; const b = SKY_KEYS[i + 1]; const t = clamp((h - a[0]) / (b[0] - a[0]));
  const alt = Math.sin(((h - 6) / 12) * Math.PI);
  return { h, top: mixc(a[1], b[1], t), mid: mixc(a[2], b[2], t), low: mixc(a[3], b[3], t), tint: mixc(a[4], b[4], t), cloud: mixc(a[5], b[5], t), cloudSh: mixc(a[6], b[6], t), alt, night: 1 - sstep(-0.2, 0.1, alt), glow: sstep(0.5, 0, Math.abs(alt)) * (alt > -0.25 ? 1 : 0) };
}
const PAPER = [244, 242, 236];

// ── 物件的畫法（只填色；描邊在收成像素之後才加）。原點都在物件的地面中央 ──
const GREEN_FAR = { dark: '#6bb880', mid: '#86cc92', lite: '#b3e6ac', trunk: '#9a8563', trunkSh: '#84704f' };
const GREEN_MID = { dark: '#4aa65e', mid: '#66c268', lite: '#a6e886', trunk: '#8f6239', trunkSh: '#714b2a' };
const GREEN_NEAR = { dark: '#3f9a55', mid: '#5cbd60', lite: '#9be37a', trunk: '#8a5a34', trunkSh: '#6b4426' };
const SAKURA = { dark: '#ee9fc0', mid: '#f7bdd4', lite: '#fde3ee', trunk: '#7a5a4a', trunkSh: '#5f4337' };
const MAPLE = { dark: '#d9552e', mid: '#ee7a3c', lite: '#f9b25a', trunk: '#6b4a3a', trunkSh: '#523729' };
const GINKGO = { dark: '#e08a2c', mid: '#f2ad45', lite: '#fbd77a', trunk: '#6b4a3a', trunkSh: '#523729' };
function pTree(c, r, pal) {
  const th = r * 1.0; const tw = r * 0.4; const cy = -th - r * 0.5;
  c.fillStyle = pal.trunk; c.beginPath(); c.moveTo(-tw * 0.8, 0); c.lineTo(-tw * 0.45, -th); c.lineTo(tw * 0.45, -th); c.lineTo(tw * 0.8, 0); c.closePath(); c.fill();
  c.fillStyle = pal.trunkSh; c.beginPath(); c.moveTo(tw * 0.1, 0); c.lineTo(tw * 0.1, -th); c.lineTo(tw * 0.45, -th); c.lineTo(tw * 0.8, 0); c.closePath(); c.fill();
  const blobs = [[0, 0, 1], [-0.74, 0.3, 0.7], [0.74, 0.32, 0.68], [-0.38, -0.5, 0.66], [0.42, -0.48, 0.62], [0, 0.46, 0.8]];
  c.fillStyle = pal.dark; blobs.forEach(([dx, dy, k]) => { c.beginPath(); c.arc(dx * r, cy + dy * r, k * r, 0, TAU); c.fill(); });
  c.fillStyle = pal.mid; blobs.forEach(([dx, dy, k]) => { c.beginPath(); c.arc(dx * r - r * 0.12, cy + dy * r - r * 0.15, k * r * 0.76, 0, TAU); c.fill(); });
  c.fillStyle = pal.lite; [[-0.36, -0.62, 0.3], [-0.84, 0.06, 0.2], [0.26, -0.78, 0.19], [0.6, -0.16, 0.15]].forEach(([dx, dy, k]) => { c.beginPath(); c.arc(dx * r, cy + dy * r, k * r, 0, TAU); c.fill(); });
}
function pBush(c, r, pal) {
  const blobs = [[-0.8, -0.4, 0.62], [0, -0.66, 0.8], [0.82, -0.38, 0.6]];
  c.fillStyle = pal.dark; blobs.forEach(([dx, dy, k]) => { c.beginPath(); c.arc(dx * r, dy * r, k * r, 0, TAU); c.fill(); }); c.fillRect(-r * 1.4, -r * 0.3, r * 2.8, r * 0.3);
  c.fillStyle = pal.mid; blobs.forEach(([dx, dy, k]) => { c.beginPath(); c.arc(dx * r - r * 0.1, dy * r - r * 0.14, k * r * 0.72, 0, TAU); c.fill(); });
  c.fillStyle = pal.lite; c.beginPath(); c.arc(-r * 0.2, -r * 0.96, r * 0.2, 0, TAU); c.fill();
}
// 五重塔。P：body、bodySh、roof、roofSh、trim、door、spire
function pPagoda(c, s, P, tiers = 5) {
  let y = -3 * s; c.fillStyle = '#b9b4ae'; c.fillRect(-13 * s, -3 * s, 26 * s, 3 * s);
  for (let i = 0; i < tiers; i++) {
    const bw = (10.5 - i * 1.1) * s; const bh = (i === 0 ? 11 : 8.4) * s; const rw = (19.5 - i * 1.9) * s;
    c.fillStyle = P.body; c.fillRect(-bw, y - bh, bw * 2, bh); c.fillStyle = P.bodySh; c.fillRect(bw * 0.3, y - bh, bw * 0.7, bh); c.fillStyle = P.trim; c.fillRect(-bw, y - bh * 0.46, bw * 2, 1.5 * s);
    if (i === 0) { c.fillStyle = P.door; c.fillRect(-2.6 * s, y - 7 * s, 5.2 * s, 7 * s); }
    y -= bh;
    c.fillStyle = P.roof; c.beginPath(); c.moveTo(-rw, y + 0.4 * s); c.quadraticCurveTo(-rw * 0.5, y - 1.6 * s, -bw * 0.7, y - 4.2 * s); c.lineTo(bw * 0.7, y - 4.2 * s); c.quadraticCurveTo(rw * 0.5, y - 1.6 * s, rw, y + 0.4 * s); c.lineTo(rw - 1.2 * s, y + 2.2 * s); c.lineTo(-rw + 1.2 * s, y + 2.2 * s); c.closePath(); c.fill();
    c.fillStyle = P.roofSh; c.fillRect(-rw + 1.6 * s, y + 0.6 * s, rw * 2 - 3.2 * s, 1.6 * s);
    y -= 4.2 * s;
  }
  c.fillStyle = P.spire; c.fillRect(-0.9 * s, y - 13 * s, 1.8 * s, 13 * s); for (let k = 0; k < 4; k++) c.fillRect(-2.4 * s, y - (3 + k * 2.4) * s, 4.8 * s, 1.2 * s);
}
const PAGODA_RED = { body: '#e2533c', bodySh: '#c23f2e', roof: '#4d5661', roofSh: '#363d46', trim: '#fff3d6', door: '#7a2a20', spire: '#c9a45c' };
const PAGODA_WOOD = { body: '#7a5a48', bodySh: '#5e4436', roof: '#59606b', roofSh: '#3f454e', trim: '#e9dcc4', door: '#3d2c24', spire: '#8a8f98' };
function pTorii(c, s) {
  c.fillStyle = '#2a2428'; c.fillRect(-11.6 * s, -2.4 * s, 5.2 * s, 2.4 * s); c.fillRect(6.4 * s, -2.4 * s, 5.2 * s, 2.4 * s);
  c.fillStyle = '#e2533c'; c.fillRect(-10.4 * s, -24 * s, 2.8 * s, 22 * s); c.fillRect(7.6 * s, -24 * s, 2.8 * s, 22 * s); c.fillRect(-12.6 * s, -19.6 * s, 25.2 * s, 2.4 * s); c.fillRect(-1.2 * s, -24 * s, 2.4 * s, 5 * s);
  c.beginPath(); c.moveTo(-15.5 * s, -27.4 * s); c.quadraticCurveTo(0, -24.6 * s, 15.5 * s, -27.4 * s); c.lineTo(14.6 * s, -23.6 * s); c.quadraticCurveTo(0, -21.4 * s, -14.6 * s, -23.6 * s); c.closePath(); c.fill();
  c.fillStyle = '#2a2428'; c.beginPath(); c.moveTo(-16.2 * s, -29 * s); c.quadraticCurveTo(0, -26.2 * s, 16.2 * s, -29 * s); c.lineTo(15.7 * s, -26.8 * s); c.quadraticCurveTo(0, -24 * s, -15.7 * s, -26.8 * s); c.closePath(); c.fill();
}
// 町家：二樓是白灰牆與蟲籠窗，一樓是木格子、暖簾與紙窗，瓦屋頂，門口掛紅燈籠。回傳窗戶與燈籠的位置（晚上會亮）
function pMachiya(c, w, h, o = {}) {
  const L = -w / 2; const h1 = h * 0.54; const h2 = h - h1;
  c.fillStyle = '#f1e8d4'; c.fillRect(L + 2, -h, w - 4, h2); c.fillStyle = '#ddd1b8'; c.fillRect(L + w * 0.72, -h, w * 0.28 - 2, h2);
  c.fillStyle = '#7a5a48'; for (let x = L + w * 0.16; x < L + w * 0.6; x += 3.2) c.fillRect(x, -h + h2 * 0.36, 1.6, h2 * 0.4);
  c.fillStyle = '#9a7860'; c.fillRect(L, -h1, w, h1); c.fillStyle = '#7a5a48'; for (let x = L + 2; x < w / 2 - 1; x += 3.4) c.fillRect(x, -h1 * 0.9, 1.4, h1 * 0.5);
  const wins = [[L + w * 0.07, -h1 * 0.66, w * 0.22, h1 * 0.4], [L + w * 0.72, -h1 * 0.66, w * 0.2, h1 * 0.4]];
  c.fillStyle = '#fff0c4'; wins.forEach((r) => c.fillRect(r[0], r[1], r[2], r[3]));
  c.fillStyle = '#4a362c'; c.fillRect(L + w * 0.36, -h1 * 0.8, w * 0.3, h1 * 0.8); c.fillStyle = o.noren || '#3f5f96'; c.fillRect(L + w * 0.36, -h1 * 0.8, w * 0.3, h1 * 0.34); c.fillStyle = '#ffffff'; c.fillRect(L + w * 0.49, -h1 * 0.72, w * 0.04, h1 * 0.18);
  const roof = (y, inset, rise) => { c.fillStyle = '#727a86'; c.beginPath(); c.moveTo(L - 3, y + 1); c.lineTo(L + inset, y - rise); c.lineTo(w / 2 - inset, y - rise); c.lineTo(w / 2 + 3, y + 1); c.closePath(); c.fill(); c.fillStyle = '#565d68'; c.fillRect(L - 3, y - 0.6, w + 6, 1.8); c.fillStyle = '#959daa'; c.fillRect(L + inset, y - rise, w - inset * 2, 1.6); };
  roof(-h1, 1, 4.6); roof(-h, 4, 8);
  const lan = [L + w * 0.22, -h1 * 0.98 + 5.4];
  c.fillStyle = '#2a2428'; c.fillRect(lan[0] - 1.6, lan[1] - 5, 3.2, 1.4); c.fillStyle = o.lantern || '#e2533c'; c.beginPath(); c.ellipse(lan[0], lan[1], 2.8, 3.6, 0, 0, TAU); c.fill();
  return { wins, lantern: lan };
}
function pStoneLantern(c, s) {
  c.fillStyle = '#a7a59c'; c.fillRect(-4 * s, -2 * s, 8 * s, 2 * s); c.fillRect(-1.6 * s, -9 * s, 3.2 * s, 7 * s); c.fillRect(-4 * s, -11 * s, 8 * s, 2 * s); c.fillRect(-3 * s, -16 * s, 6 * s, 5 * s);
  c.fillStyle = '#ffe9a6'; c.fillRect(-1.4 * s, -15 * s, 2.8 * s, 3 * s);
  c.fillStyle = '#8d8b82'; c.beginPath(); c.moveTo(-6 * s, -16 * s); c.lineTo(0, -21 * s); c.lineTo(6 * s, -16 * s); c.closePath(); c.fill(); c.fillRect(-1 * s, -23 * s, 2 * s, 2.4 * s);
}
function pBamboo(c, h) {
  [[-7, 0.92, -0.05], [-2, 1, 0.02], [4, 0.84, 0.06], [8, 0.7, -0.03]].forEach(([x, k, lean]) => {
    const hh = h * k; c.fillStyle = '#76b25c'; c.beginPath(); c.moveTo(x - 1.5, 0); c.lineTo(x - 1.5 + lean * hh, -hh); c.lineTo(x + 1.5 + lean * hh, -hh); c.lineTo(x + 1.5, 0); c.closePath(); c.fill();
    c.fillStyle = '#4f8a45'; for (let y = 9; y < hh; y += 11) c.fillRect(x - 1.8 + lean * y, -y, 3.6, 1.4);
    c.fillStyle = '#8fcf6c'; [[-5, -hh + 2], [4, -hh - 2], [0, -hh - 6], [6, -hh + 6], [-6, -hh + 10]].forEach(([dx, dy]) => { c.beginPath(); c.ellipse(x + lean * hh + dx, dy, 4.4, 2.2, dx > 0 ? 0.5 : -0.5, 0, TAU); c.fill(); });
  });
}
// 清水寺本堂：檜皮葺的大屋頂、往前伸出去的舞台與欄杆、舞台下面一格一格的木柱（懸造）。原點在木柱底部的正中央
function pKiyomizu(c, s) {
  const R = (x, y, w, h) => c.fillRect(x * s, y * s, w * s, h * s);
  c.fillStyle = '#7d5f4a'; R(-34, -30, 68, 30);                                                        // 柱子後面的暗處
  c.fillStyle = '#b08a6a'; for (let i = 0; i <= 8; i++) R(-34 + i * 8.22, -30, 2.3, 30);                  // 直的柱子
  c.fillStyle = '#96735a'; [-8.4, -16.4, -24.4].forEach((y) => R(-34, y, 68, 1.7));                       // 橫的貫
  c.fillStyle = '#d6b28a'; R(-38, -33.4, 76, 3.6);                                                      // 舞台的地板
  c.fillStyle = '#8a664c'; R(-38, -38.8, 76, 1.5); for (let x = -38; x <= 36.6; x += 6.2) R(x, -38.8, 1.5, 5.6);      // 欄杆
  c.fillStyle = '#f3ead6'; R(-27, -47, 54, 13.6);                                                       // 本堂的白牆
  c.fillStyle = '#7a5a48'; for (let x = -27; x <= 25.2; x += 7.44) R(x, -47, 2, 13.6); R(-27, -41.4, 54, 1.4);
  c.fillStyle = '#4a362c'; R(-5, -44.4, 10, 11);                                                        // 正面的開口
  c.fillStyle = '#7a5846'; c.beginPath(); c.moveTo(-41 * s, -45.6 * s); c.quadraticCurveTo(-25 * s, -51 * s, -17 * s, -66 * s); c.lineTo(17 * s, -66 * s); c.quadraticCurveTo(25 * s, -51 * s, 41 * s, -45.6 * s); c.lineTo(39 * s, -43 * s); c.lineTo(-39 * s, -43 * s); c.closePath(); c.fill();      // 大屋頂
  c.fillStyle = '#5c4236'; R(-39, -45, 78, 2);                                                          // 屋簷下的陰影
  c.fillStyle = '#9c7a62'; R(-17, -67.2, 34, 2.4);                                                      // 屋脊
  c.fillStyle = '#8c6854'; c.beginPath(); c.moveTo(-14 * s, -45 * s); c.lineTo(0, -57 * s); c.lineTo(14 * s, -45 * s); c.closePath(); c.fill();          // 正面的小屋頂
  c.fillStyle = '#f3ead6'; c.beginPath(); c.moveTo(-6.4 * s, -46 * s); c.lineTo(0, -52 * s); c.lineTo(6.4 * s, -46 * s); c.closePath(); c.fill();
  return { wins: [[-5 * s, -44.4 * s, 10 * s, 11 * s]] };
}
// 茶席：朱紅的野點傘、鋪紅布的長凳，凳子上一碗抹茶與一串三色糰子。原點在傘柄的底部
function pTeaStall(c) {
  c.fillStyle = '#6b4a3a'; c.fillRect(-1, -45, 2, 45);
  c.fillStyle = '#e2533c'; c.beginPath(); c.moveTo(-24, -36); c.quadraticCurveTo(-12, -47.6, 0, -50); c.quadraticCurveTo(12, -47.6, 24, -36); c.quadraticCurveTo(18, -38.6, 12, -36); c.quadraticCurveTo(6, -38.6, 0, -36); c.quadraticCurveTo(-6, -38.6, -12, -36); c.quadraticCurveTo(-18, -38.6, -24, -36); c.closePath(); c.fill();
  c.strokeStyle = '#c23f2e'; c.lineWidth = 1.4; [-12, 0, 12].forEach((x) => { c.beginPath(); c.moveTo(0, -49); c.lineTo(x, -36.6); c.stroke(); });
  c.fillStyle = '#f0d9a0'; c.fillRect(-1.8, -52.6, 3.6, 3);
  c.fillStyle = '#6b4a3a'; c.fillRect(9, -9, 2.6, 9); c.fillRect(42, -9, 2.6, 9);                         // 凳腳
  c.fillStyle = '#d9483c'; c.fillRect(6, -14, 42, 6); c.fillStyle = '#b8382a'; c.fillRect(6, -9.4, 42, 1.6);    // 紅布
  c.fillStyle = '#3a2f2a'; c.beginPath(); c.moveTo(12, -19.4); c.lineTo(23, -19.4); c.lineTo(21, -14); c.lineTo(14, -14); c.closePath(); c.fill(); c.fillStyle = '#9dbb55'; c.fillRect(12.8, -21, 9.4, 2.2);        // 一碗抹茶
  c.fillStyle = '#f3ead8'; c.fillRect(27, -15.6, 18, 1.8);                                                 // 盤子
  [['#f4a6b0', 30.4], ['#fff6e6', 36], ['#a9c65f', 41.6]].forEach(([col, x]) => { c.fillStyle = col; c.beginPath(); c.arc(x, -18.4, 2.9, 0, TAU); c.fill(); });      // 三色糰子
}

function makeWorld(canvas) {
  const ctx = canvas.getContext('2d');
  const PADC = 44; const SKYR = 116; const OY = 22;                    // OY：整個景往下移，山頂才不會被頁首的按鈕蓋到
  let W = 0; let H = 0; let AW = 0; let AH = 0; let LH = 0; let scene = 'kyoto';
  let layers = []; let tinted = []; let tintKey = ''; let skyKey = ''; let skyImg = null;
  let lights = []; let movers = []; let stars = []; let flies = []; let clouds = []; let cloudKey = '';
  const scratch = cvs(4, 4);
  const A = (v) => Math.round(v / PX);
  const base = (paint, o) => { const ss = 2; const hi = cvs(AW * ss, LH * ss); const c = hi.getContext('2d'); c.scale(ss / PX, ss / PX); minLine(c, PX); paint(c); return pixelize(hi, ss, o); };
  const below = (c, f, fill) => { c.beginPath(); c.moveTo(-2, H + PADC); c.lineTo(-2, f(-2)); for (let x = 0; x <= W + 4; x += 4) c.lineTo(x, f(x)); c.lineTo(W + 2, H + PADC); c.closePath(); c.fillStyle = fill; c.fill(); };
  const crest = (c, f, col, lw) => { c.beginPath(); c.moveTo(-2, f(-2)); for (let x = 0; x <= W + 4; x += 4) c.lineTo(x, f(x)); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); };
  const tuft = (L, x, y, col) => { L.fillStyle = col; const ax = A(x); const ay = A(y); L.fillRect(ax, ay, 1, 1); L.fillRect(ax + 1, ay - 1, 1, 2); L.fillRect(ax + 2, ay, 1, 1); };
  const flower = (L, x, y, col, big) => { const ax = A(x); const ay = A(y); L.fillStyle = '#3f8a45'; L.fillRect(ax, ay, 1, big ? 3 : 2); L.fillStyle = col; if (big) { L.fillRect(ax - 1, ay - 2, 3, 1); L.fillRect(ax, ay - 3, 1, 3); L.fillStyle = '#ffd95a'; L.fillRect(ax, ay - 2, 1, 1); } else L.fillRect(ax, ay - 1, 1, 1); };
  const tree = (r, pal, line) => obj(r * 3.8, r * 3.5, r * 1.9, r * 3.5 - 2, (c) => pTree(c, r, pal), { colors: 6, outline: line });
  const bush = (r, pal, line) => obj(r * 3.2, r * 1.8, r * 1.6, r * 1.8 - 2, (c) => pBush(c, r, pal), { colors: 4, outline: line });
  const add = (par, img) => layers.push({ par, c: img });
  const scatter = (L, f, rnd, n, y0, y1, cols, big) => { for (let i = 0; i < n; i++) { const x = rnd() * W; flower(L, x, f(x) + y0 + rnd() * (y1 - y0), cols[i % cols.length], big ? i % 2 === 0 : i % 3 === 0); } };
  const grassy = (L, f, rnd, n, y0, y1, col) => { for (let i = 0; i < n; i++) { const x = rnd() * W; tuft(L, x, f(x) + y0 + rnd() * (y1 - y0), col); } };
  const lowers = (pal4, pal5, line, cols, tA, tB) => {
    const h4 = (x) => Math.max(330, H * 0.5) + 14 * Math.sin(x / 96 + 3.3) + 5 * Math.sin(x / 31);
    const h5 = (x) => Math.max(470, H * 0.72) + 12 * Math.sin(x / 84 + 5.1) + 4 * Math.sin(x / 27 + 1.4);
    { const rnd = seeded(47); const img = base((c) => { below(c, h4, vgrad(c, h4(0) - 12, h4(0) + 200, pal4.slice(0, 2))); crest(c, h4, pal4[2], 3); }, { colors: 6, dither: 0.8 }); const L = img.getContext('2d'); grassy(L, h4, rnd, 60, 12, 150, pal4[3]); place(L, tree(30, tA, line), W * 0.1, h4(W * 0.1) + 8); place(L, tree(22, tB, line), W * 0.8, h4(W * 0.8) + 8); place(L, bush(11, tB, line), W * 0.34, h4(W * 0.34) + 10); scatter(L, h4, rnd, 36, 20, 130, cols, true); add(0.66, img); }
    { const rnd = seeded(59); const img = base((c) => { below(c, h5, vgrad(c, h5(0) - 12, h5(0) + 220, pal5.slice(0, 2))); crest(c, h5, pal5[2], 3); }, { colors: 6, dither: 0.8 }); const L = img.getContext('2d'); grassy(L, h5, rnd, 60, 12, 200, pal5[3]); place(L, bush(14, tA, line), W * 0.9, h5(W * 0.9) + 12); place(L, tree(26, tB, line), W * 0.55, h5(W * 0.55) + 10); scatter(L, h5, rnd, 40, 20, 180, cols, true); add(1, img); }
  };

  const SCENES = {
    kyoto() {
      add(0.04, base((c) => {
        const m1 = (x) => 104 - 26 * Math.abs(Math.sin(x / 110 + 0.4)) - 8 * Math.abs(Math.sin(x / 43 + 2)) + 4 * Math.sin(x / 19);
        const m2 = (x) => 124 - 16 * Math.abs(Math.sin(x / 84 + 2.2)) - 6 * Math.abs(Math.sin(x / 33 + 0.6)) + 3 * Math.sin(x / 14);
        below(c, m1, vgrad(c, 70, 160, ['#7c98b6', '#b6c9d8'])); below(c, m2, vgrad(c, 100, 170, ['#74a287', '#b0cdb8']));
        // 山上的「大」字
        c.strokeStyle = '#f6faf2'; c.lineWidth = 3.2; c.lineCap = 'round'; const gx = W * 0.72; const gy = m2(W * 0.72) + 16; c.beginPath(); c.moveTo(gx - 7, gy - 3); c.lineTo(gx + 7, gy - 3); c.moveTo(gx, gy - 9); c.quadraticCurveTo(gx - 1, gy + 2, gx - 8, gy + 7); c.moveTo(gx + 0.6, gy - 2); c.quadraticCurveTo(gx + 3, gy + 4, gx + 8, gy + 7); c.stroke();
      }, { colors: 8, dither: 0.8 }));
      // 山腰：稜線上一排紅葉與銀杏，下面留白
      { const rnd = seeded(8); const h1 = (x) => 150 + 6 * Math.sin(x / 90 + 1.2) + 3 * Math.sin(x / 31 + 0.4);
        const img = base((c) => { below(c, h1, vgrad(c, 140, 214, ['#bccd9e', '#cfdab2'])); crest(c, h1, '#d8e4bc', 2.4); }, { colors: 5, dither: 0.8 }); const L = img.getContext('2d');
        const sm = [tree(4.2, GREEN_FAR, '#5a9a72'), tree(5.4, MAPLE, '#a84a30'), tree(4.8, GINKGO, '#a8702a'), tree(5.8, MAPLE, '#a84a30'), tree(5, GREEN_FAR, '#5a9a72')];
        for (let i = 0; i < 30; i++) { const x = rnd() * W; place(L, sm[Math.floor(rnd() * sm.length)], x, h1(x) + 2 + rnd() * 8); }
        add(0.12, img); }
      // 主景：清水寺的舞台與三重塔，中間空曠的草地上有兩隻鹿
      { const h2 = (x) => 188 + 3 * Math.sin(x / 120 + 4) + 2 * Math.sin(x / 41 + 1);
        const img = base((c) => { below(c, h2, vgrad(c, 182, 262, ['#cfdba8', '#bccb96'])); crest(c, h2, '#e4edc6', 2.4); }, { colors: 5, dither: 0.7 }); const L = img.getContext('2d');
        const T = (fx, r, pal, line, dy) => place(L, tree(r, pal, line), W * fx, h2(W * fx) + dy);
        T(0.03, 15, MAPLE, '#8a3420', -2); T(0.47, 12, GINKGO, '#9a6420', -3); T(0.97, 14, MAPLE, '#8a3420', -2);                                           // 後面的樹
        { const x = W * 0.27; const y = h2(x) + 4; let info = null; place(L, obj(112, 92, 56, 89, (c) => { info = pKiyomizu(c, 1.2); }, { colors: 12, outline: '#4a382e' }), x, y); info.wins.forEach((wn) => lights.push({ p: 0.22, x: x + wn[0], y: y + wn[1], w: wn[2], h: wn[3], r: 20 })); }
        T(0.1, 9, MAPLE, '#7a2c1c', 7); T(0.435, 9, MAPLE, '#7a2c1c', 8);                                                                                 // 舞台兩邊腳下的樹
        place(L, obj(56, 80, 28, 78, (c) => pPagoda(c, 1.25, PAGODA_RED, 3), { colors: 9, outline: '#5a3a34' }), W * 0.845, h2(W * 0.845) + 4);
        T(0.745, 8, GINKGO, '#9a6420', 8);
        const rnd = seeded(27); for (let i = 0; i < 22; i++) { const x = rnd() * W; const y = h2(x) + 8 + rnd() * 20; L.fillStyle = ['#e2623a', '#f08a3c', '#f7b04a'][i % 3]; L.fillRect(A(x), A(y), 2, 1); }
        const at = layers.length; add(0.22, img);
        // 兩隻鹿：公鹿抬頭站著，母鹿偶爾低頭（像在鞠躬）
        const d1 = W * 0.555; const d2 = W * 0.675;
        movers.push({ at, fn: (t, p, oy, tk) => {
          const stag = getSprite('deer', { pose: 'stand', stag: true, frame: 0 }); const doe = getSprite('deer', { pose: t % 9 < 5.2 ? 'graze' : 'stand', frame: 0 });
          drawLit(stag.r, A(d1) - stag.ox, A(h2(d1) + 14 + oy) - stag.oy, tk); drawLit(doe.l, A(d2) - (doe.w - 1 - doe.ox), A(h2(d2) + 17 + oy) - doe.oy, tk);
        } }); }
      // 近處：鳥居、竹子、紅葉、石燈籠、踏石與落葉（在第一張卡片後面，往下捲時從卡片之間露出來）
      { const rnd = seeded(34); const h3 = (x) => 272 + 7 * Math.sin(x / 120 + 0.6) + 3 * Math.sin(x / 29 + 2.5);
        const img = base((c) => { below(c, h3, vgrad(c, 262, 416, ['#a5cc8e', '#8cbc7c'])); crest(c, h3, '#c6e2ae', 2.8); c.fillStyle = '#ddd4bc'; for (let i = 0; i < 9; i++) { const x = W * 0.3 + i * 15; c.beginPath(); c.ellipse(x, h3(x) + 26 + i * 7, 9, 3.4, 0, 0, TAU); c.fill(); } }, { colors: 6, dither: 0.8 });
        const L = img.getContext('2d'); grassy(L, h3, rnd, 50, 12, 110, '#6fa864');
        place(L, obj(30, 26, 15, 24, (c) => pTorii(c, 0.74), { colors: 4, outline: '#5a2a24' }), W * 0.1, h3(W * 0.1) + 6);
        place(L, obj(46, 40, 23, 38, (c) => pTorii(c, 1.22), { colors: 4, outline: '#5a2a24' }), W * 0.22, h3(W * 0.22) + 10);
        place(L, obj(44, 50, 22, 48, (c) => pBamboo(c, 38), { colors: 5, outline: '#3f7a40' }), W * 0.02, h3(W * 0.02) + 8); place(L, obj(44, 48, 22, 46, (c) => pBamboo(c, 36), { colors: 5, outline: '#3f7a40' }), W * 0.5, h3(W * 0.5) + 7);
        place(L, tree(15, MAPLE, '#7a2c1c'), W * 0.92, h3(W * 0.92) + 6);
        const sl = obj(18, 30, 9, 28, (c) => pStoneLantern(c, 1.1), { colors: 4, outline: '#5f5d56' }); place(L, sl, W * 0.66, h3(W * 0.66) + 10); lights.push({ p: 0.42, x: W * 0.66 - 1.6, y: h3(W * 0.66) + 10 - 16.5, w: 3.2, h: 3.4, r: 20, lamp: true });
        place(L, bush(8.4, MAPLE, '#7a2c1c'), W * 0.76, h3(W * 0.76) + 12);
        for (let i = 0; i < 40; i++) { const x = rnd() * W; const y = h3(x) + 16 + rnd() * 100; L.fillStyle = ['#e2623a', '#f08a3c', '#f7b04a'][i % 3]; L.fillRect(A(x), A(y), 2, 1); L.fillRect(A(x), A(y) - 1, 1, 1); }
        add(0.42, img); }
      lowers(['#93c284', '#7fb274', '#bcdca6', '#62985e'], ['#84b678', '#70a468', '#aed09a', '#56894f'], '#7a2c1c', ['#e2623a', '#f08a3c', '#f7b04a', '#fbd77a'], MAPLE, GINKGO);
    },
  };

  function build() {
    layers = []; lights = []; movers = []; tinted = []; tintKey = ''; cloudKey = ''; skyKey = '';
    SCENES[scene]();
    const sr = seeded(101); stars = Array.from({ length: 70 }, () => ({ x: Math.floor(sr() * AW), y: Math.floor(sr() * 78), ph: sr() * TAU, big: sr() < 0.12 }));
    const fr = seeded(303); flies = Array.from({ length: 12 }, () => ({ x: fr() * W, y: 210 + fr() * Math.max(120, H - 340), ph: fr() * TAU, r: 6 + fr() * 12 }));
    const kr = seeded(404); clouds = [[0.05, 30, 120, 3.2], [0.42, 62, 86, 2], [0.72, 22, 104, 4], [0.3, 96, 60, 1.1]].map(([fx, y, w, v]) => ({ x: fx * W, y, w, v, ph: kr() }));
  }

  const tintLayer = (src, col) => { const c = cvs(src.width, src.height); const x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0); return c; };
  function drawLit(img, x, y, col) { if (scratch.width < img.width || scratch.height < img.height) { scratch.width = Math.max(scratch.width, img.width); scratch.height = Math.max(scratch.height, img.height); } const s = scratch.getContext('2d'); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, scratch.width, scratch.height); s.drawImage(img, 0, 0); s.globalCompositeOperation = 'multiply'; s.fillStyle = col; s.fillRect(0, 0, img.width, img.height); s.globalCompositeOperation = 'destination-in'; s.drawImage(img, 0, 0); ctx.drawImage(scratch, 0, 0, img.width, img.height, x, y, img.width, img.height); }
  const disc = (cx, cy, r, col) => { ctx.fillStyle = col; for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(r * r - dy * dy) + 0.5); ctx.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1); } };
  const makeSky = (p) => {
    const img = ctx.createImageData(AW, SKYR); const d = img.data; const N = 9;
    const grad = (u) => (u < 0.55 ? mixc(p.top, p.mid, u / 0.55) : mixc(p.mid, p.low, (u - 0.55) / 0.45));
    for (let y = 0; y < SKYR; y++) {
      const s = (y / (SKYR - 1)) * N; const k = Math.min(N - 1, Math.floor(s)); const frac = s - k; const tz = frac > 0.56 ? (frac - 0.56) / 0.44 : 0;
      const ca = grad(k / N); const cb = grad((k + 1) / N);
      for (let x = 0; x < AW; x++) { const col = tz > (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? cb : ca; const i = (y * AW + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; }
    }
    return img;
  };

  function draw(t, hour, par = 0, wash = 0.6) {
    if (!AW || !layers.length) return null;
    const p = skyAt(hour);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const sk = [p.top, p.mid, p.low].map((c) => c.map((v) => Math.round(v / 3)).join(',')).join('|');
    if (sk !== skyKey) { skyKey = sk; skyImg = makeSky(p); }
    ctx.putImageData(skyImg, 0, 0); ctx.fillStyle = css(p.low); ctx.fillRect(0, SKYR, AW, AH - SKYR);
    if (p.night > 0.05) {
      stars.forEach((s) => { const a = p.night * (0.5 + 0.5 * Math.sin(t * 1.4 + s.ph)); if (a < 0.25) return; ctx.fillStyle = `rgba(255,250,230,${a.toFixed(2)})`; ctx.fillRect(s.x, s.y, 1, 1); if (s.big && a > 0.6) { ctx.fillRect(s.x - 1, s.y, 3, 1); ctx.fillRect(s.x, s.y - 1, 1, 3); } });
      const k = (t % 11) / 0.9; if (k < 1 && p.night > 0.7) { const n = Math.floor(t / 11); const x = Math.round((((n * 137) % 100) / 100) * AW * 0.7 + AW * 0.15 + k * 46); const y = Math.round(10 + ((n * 53) % 26) + k * 17); for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgba(255,255,255,${((1 - k) * (1 - i / 9)).toFixed(2)})`; ctx.fillRect(x - i * 2, y - i, 2, 1); } }
    }
    const arc = (hh) => { const a = ((hh - 6) / 12) * Math.PI; return [A(W * 0.5 - Math.cos(a) * W * 0.56), A(150 - Math.sin(a) * 124), Math.sin(a)]; };
    const [mx, my, ma] = arc((p.h + 12) % 24);
    const moonA = sstep(-0.15, 0.1, ma) * sstep(0.05, 0.5, p.night);
    if (moonA > 0.02) { ctx.globalAlpha = moonA; const rg = ctx.createRadialGradient(mx, my, 3, mx, my, 30); rg.addColorStop(0, 'rgba(210,222,255,0.4)'); rg.addColorStop(1, 'rgba(210,222,255,0)'); ctx.fillStyle = rg; ctx.fillRect(mx - 30, my - 30, 60, 60); disc(mx, my, 6, '#f5f7ff'); ctx.fillStyle = '#c3cdec'; ctx.fillRect(mx - 3, my - 2, 2, 2); ctx.fillRect(mx + 1, my + 1, 2, 2); ctx.fillRect(mx + 2, my - 3, 1, 1); ctx.globalAlpha = 1; }
    const [sx, sy, sa] = arc(p.h);
    if (sa > -0.2) { const warm = mixc([255, 247, 205], [255, 170, 96], p.glow); ctx.globalAlpha = sstep(-0.2, 0.02, sa); const rg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 58); rg.addColorStop(0, css(warm, 0.7)); rg.addColorStop(0.35, css(warm, 0.26)); rg.addColorStop(1, css(warm, 0)); ctx.fillStyle = rg; ctx.fillRect(sx - 58, sy - 58, 116, 116); disc(sx, sy, 7, css(mixc([255, 240, 190], [255, 200, 130], p.glow))); disc(sx - 1, sy - 1, 4, css(mixc([255, 252, 232], [255, 232, 180], p.glow))); ctx.globalAlpha = 1; }
    const ck = `${css(p.cloud)}${css(p.cloudSh)}`;
    if (ck !== cloudKey) { cloudKey = ck; clouds.forEach((cl) => { const w = cl.w; const h = w * 0.46; cl.o = obj(w, h, 0, 0, (c) => { const blobs = [[0.2, 0.7, 0.2], [0.38, 0.52, 0.27], [0.58, 0.44, 0.3], [0.78, 0.64, 0.22], [0.5, 0.76, 0.28]]; const shape = () => { c.beginPath(); blobs.forEach(([bx, by, br]) => { c.moveTo(bx * w + br * h * 1.08, by * h); c.arc(bx * w, by * h, br * h * 1.08, 0, TAU); }); rr(c, w * 0.1, h * 0.66, w * 0.8, h * 0.3, h * 0.14); }; shape(); c.fillStyle = css(p.cloud); c.fill(); c.save(); shape(); c.clip(); c.fillStyle = css(p.cloudSh); c.fillRect(0, h * 0.74, w, h * 0.3); c.restore(); }, { colors: 2, ss: 3 }); }); }
    clouds.forEach((cl) => { if (!cl.o) return; const span = W + cl.w + 40; const x = (((cl.x + t * cl.v) % span) + span) % span - cl.w - 20; ctx.drawImage(cl.o.img, A(x), A(cl.y - par * 3)); });
    const tk = css(p.tint); if (tk !== tintKey) { tintKey = tk; tinted = layers.map((L) => tintLayer(L.c, tk)); }
    const dyp = (k) => OY - Math.round((par * k * PADC) / PX) * PX; const dy = (i) => dyp(layers[i].par); const oa = A(OY);
    const run = (at, oy) => movers.forEach((m) => { if (m.at === at) m.fn(t, p, oy, tk); });
    if (p.night < 0.4) { ctx.fillStyle = css(mulc([74, 74, 90], p.tint), 0.8); for (let i = 0; i < 3; i++) { const span = W + 80; const x = A((((t * (9 + i * 3) + i * 150) % span) + span) % span - 40); const y = A(46 + i * 11 + Math.sin(t * 0.8 + i) * 4); const f = Math.sin(t * 7 + i * 2) > 0 ? -1 : 0; ctx.fillRect(x - 2, y + f, 1, 1); ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x, y + 1, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x + 2, y + f, 1, 1); } }
    const lightOn = sstep(0.25, 0.7, p.night);
    layers.forEach((L, i) => {
      ctx.drawImage(tinted[i], 0, A(dy(i)));
      if (i === 0) { ctx.fillStyle = vgrad(ctx, 30 + oa, 88 + oa, [css(p.low, 0), css(p.low, 0.55)]); ctx.fillRect(0, 30 + oa, AW, 58); }
      if (i === 1) { ctx.fillStyle = vgrad(ctx, 60 + oa, 95 + oa, [css(p.low, 0), css(p.low, 0.22)]); ctx.fillRect(0, 60 + oa, AW, 35); }
      run(i, dy(i));
    });
    if (lightOn > 0.02) lights.forEach((L) => { const fl = L.lamp ? 0.9 + 0.1 * Math.sin(t * 7 + L.x) : 1; const col = L.col || [255, 226, 140]; ctx.fillStyle = css(col, lightOn); ctx.fillRect(A(L.x), A(L.y + dyp(L.p)), Math.max(1, A(L.w)), Math.max(1, A(L.h))); ctx.globalCompositeOperation = 'lighter'; const cx = A(L.x + L.w / 2); const cy = A(L.y + L.h / 2 + dyp(L.p)); const r = L.r / PX; const rg = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, r); rg.addColorStop(0, css(L.col || [255, 200, 110], 0.5 * lightOn * fl)); rg.addColorStop(1, css(L.col || [255, 200, 110], 0)); ctx.fillStyle = rg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; });
    if (lightOn > 0.05) { ctx.globalCompositeOperation = 'lighter'; flies.forEach((f) => { const on = Math.sin(t * 1.3 + f.ph); if (on < -0.3) return; const x = A(f.x + Math.sin(t * 0.4 + f.ph) * f.r); const y = A(f.y + Math.cos(t * 0.31 + f.ph * 1.3) * f.r); const a = lightOn * (0.4 + (0.6 * (on + 0.3)) / 1.3); ctx.fillStyle = `rgba(220,255,140,${(0.28 * a).toFixed(2)})`; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = `rgba(244,255,184,${a.toFixed(2)})`; ctx.fillRect(x, y, 1, 1); }); ctx.globalCompositeOperation = 'source-over'; }
    if (p.glow > 0.02 && sa > -0.25) { const rg = ctx.createRadialGradient(sx, sy, 10, sx, sy, Math.max(AW, 210)); rg.addColorStop(0, css([255, 176, 110], 0.28 * p.glow)); rg.addColorStop(1, 'rgba(255,176,110,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, AW, AH); }
    // 刷淡：整張蓋一層紙色，像印在紙上的淡彩。晚上的紙色帶一點藍，而且刷得更淡——夜裡畫面也不會整個暗下來
    if (wash > 0) {
      const veil = mixc(PAPER, p.low, 0.2 * p.night); ctx.fillStyle = css(veil, lerp(wash, 1, 0.36 * p.night)); ctx.fillRect(0, 0, AW, AH);
      // 留白：越往下越淡，風景只在最上面那一段比較清楚，卡片後面接近白紙
      const y0 = A(238); const g = ctx.createLinearGradient(0, y0, 0, A(400)); g.addColorStop(0, css(veil, 0)); g.addColorStop(0.45, css(veil, 0.46)); g.addColorStop(1, css(veil, 0.7)); ctx.fillStyle = g; ctx.fillRect(0, y0, AW, AH - y0);
    }
    return p;
  }
  function resize(w, h) { W = w; H = h; AW = Math.ceil(w / PX); AH = Math.ceil(h / PX); LH = AH + Math.ceil(PADC / PX); canvas.width = AW; canvas.height = AH; build(); }
  const setScene = (name) => { if (!SCENES[name] || name === scene) return; scene = name; if (AW) build(); };
  return { resize, draw, setScene, canvas, get scene() { return scene; } };
}

// ════════════════════════════════════════════════════════════════════════
// 舞台：導覽列上方的那一片像素苔地，兩個人與貓在上面生活。
// 自己逛、停下來發呆；走路與面對面時身體轉向（頭一律正面）；兩個人走近會互看；
// 發呆時會看一下手機的股票、數數鈔票；男生偶爾輕敲女生的頭，她生氣追他跑；貓偶爾玩球，玩一陣子球就不見；
// 右邊有一個茶席（朱紅的傘、紅布長凳、抹茶與糰子），人偶爾會走過去喝一碗抹茶或吃糰子；
// 貓會跟人、坐下、睡覺。點一下會跳。
// 和風景一樣依時間上色、再用紙色刷淡；角色刷得比地面少一點，才看得出是誰。
// ════════════════════════════════════════════════════════════════════════
function makeStage(canvas, footGap = 82) {          // footGap：腳底離畫布底部多高
  const ctx = canvas.getContext('2d');
  const buf = cvs(4, 4); const bx = buf.getContext('2d');          // 角色，原色
  const lit = cvs(4, 4); const lx = lit.getContext('2d');          // 角色，上色並刷淡之後
  let W = 0; let H = 0; let AW = 0; let AH = 0; let ground = null; let foot = 0; let stallX = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const A = (v) => Math.round(v / PX);
  const mk = (kind, x) => ({ kind, isCat: kind === 'cat', x, dir: 1, state: 'idle', timer: rnd(0.5, 1.8), tx: x, walkT: 0, y: 0, vy: 0, emote: null, blinkT: rnd(1, 4), blink: 0, pose: 'stand', mood: 'ok', ph: rnd(0, 2), sideT: 0, want: null });
  const him = mk('him', 70); const her = mk('her', 210); const cat = mk('cat', 140);
  const actors = [him, her, cat];
  let meetCool = 4; let teaCool = 9; let bonkCool = 15; let ball = null; let coins = []; let fog = ''; let fogN = 0;
  const SHADOW = 'rgba(40, 60, 34, 0.26)';
  const top = (x) => 70 + 6 * Math.sin(x / 62 + 1) + 3 * Math.sin(x / 23 + 2);
  const say = (a, kind, dur = 1.9, delay = 0) => { a.emote = { kind, t: -delay, dur }; };
  const half = (a) => (a.isCat ? 22 : 18);
  const goto = (a, x) => { a.tx = clamp(x, half(a) + 4, W - half(a) - 4); a.dir = a.tx >= a.x ? 1 : -1; a.state = 'walk'; a.pose = 'walk'; a.sideT = 0; };
  const jump = (a, kind = 'note') => { if (a.y === 0) a.vy = -150; if (a.state !== 'walk') { a.state = 'idle'; a.pose = 'stand'; a.timer = 1.4; a.sideT = 0; } say(a, kind, 1.5); };

  function buildGround() {
    if (!AW) return;
    // 苔地：先收成像素，再一格一格放草、踏石與落葉，最後放有描邊的小東西
    const ss = 2; const hi = cvs(AW * ss, AH * ss); const g = hi.getContext('2d'); g.scale(ss / PX, ss / PX); minLine(g, PX);
    g.beginPath(); g.moveTo(0, H); g.lineTo(0, top(0)); for (let x = 0; x <= W + 4; x += 4) g.lineTo(x, top(x)); g.lineTo(W, H); g.closePath(); g.fillStyle = vgrad(g, 62, H, ['#b9d8a0', '#93bf80', '#7aa86c']); g.fill();
    g.beginPath(); g.moveTo(0, top(0)); for (let x = 0; x <= W + 4; x += 4) g.lineTo(x, top(x)); g.strokeStyle = '#d6eac0'; g.lineWidth = 3; g.stroke();
    ground = pixelize(hi, ss, { colors: 6, dither: 0.8 });
    const L = ground.getContext('2d'); const r = seeded(77);
    for (let i = 0; i < 60; i++) { const x = r() * W; const y = top(x) + 8 + r() * (H - top(x) - 12); L.fillStyle = '#659b5f'; const ax = A(x); const ay = A(y); L.fillRect(ax, ay, 1, 1); L.fillRect(ax + 1, ay - 1, 1, 2); L.fillRect(ax + 2, ay, 1, 1); }
    for (let x = 2; x < W; x += 5 + r() * 6) { const ax = A(x); const ay = A(top(x)); L.fillStyle = '#c6e2ae'; L.fillRect(ax, ay - 1 - (r() < 0.4 ? 1 : 0), 1, 2); }
    // 踏石：沿著腳邊一塊一塊排過去
    for (let x = 14; x < W - 70; x += 34) { const ax = A(x); const ay = A(foot + 4 + 3 * Math.sin(x / 50)); L.fillStyle = '#b3aa92'; L.fillRect(ax - 4, ay + 1, 9, 2); L.fillStyle = '#ddd4bc'; L.fillRect(ax - 4, ay, 9, 2); L.fillRect(ax - 3, ay - 1, 7, 1); L.fillStyle = '#ece5d2'; L.fillRect(ax - 2, ay - 1, 4, 1); }
    // 落葉
    for (let i = 0; i < 46; i++) { const x = r() * W; const y = top(x) + 8 + r() * (H - top(x) - 12); L.fillStyle = ['#e2623a', '#f08a3c', '#f7b04a', '#d9552e'][i % 4]; L.fillRect(A(x), A(y), 2, 1); L.fillRect(A(x), A(y) - 1, 1, 1); }
    [[0.07, 10, MAPLE, '#7a2c1c'], [0.46, 7, GINKGO, '#9a6420']].forEach(([fx, br, pal, line]) => place(L, obj(br * 3.2, br * 1.8, br * 1.6, br * 1.8 - 2, (c) => pBush(c, br, pal), { colors: 4, outline: line }), W * fx, top(W * fx) + 6));
    // 茶席
    place(L, obj(80, 60, 27, 57, (c) => pTeaStall(c), { colors: 12, outline: '#6b3a30' }), stallX, foot - 3);
  }
  function resize(w, h) {
    W = w; H = h; AW = Math.ceil(w / PX); AH = Math.ceil(h / PX); foot = H - footGap; stallX = W - 58;
    for (const c of [canvas, buf, lit]) { c.width = AW; c.height = AH; }
    actors.forEach((a) => { a.x = clamp(a.x, half(a) + 4, W - half(a) - 4); a.tx = clamp(a.tx, half(a) + 4, W - half(a) - 4); });
    buildGround();
  }

  function update(dt) {
    meetCool -= dt; teaCool -= dt; bonkCool -= dt;
    // 球：會滾、會彈、慢慢停下；時間到就不見
    if (ball) { ball.vy += 420 * dt; ball.y = Math.min(0, ball.y + ball.vy * dt); if (ball.y === 0) ball.vy = Math.abs(ball.vy) > 40 ? -Math.abs(ball.vy) * 0.4 : 0; ball.x += ball.vx * dt; ball.vx *= 1 - 1.6 * dt; if (ball.x < 14 || ball.x > W - 70) { ball.vx = -ball.vx; ball.x = clamp(ball.x, 14, W - 70); } ball.life -= dt; if (ball.life <= 0) ball = null; }
    actors.forEach((a) => {
      if (a.vy !== 0 || a.y < 0) { a.vy += 620 * dt; a.y += a.vy * dt; if (a.y >= 0) { a.y = 0; a.vy = 0; } }
      a.blinkT -= dt; if (a.blinkT <= 0) { a.blink = 0.13; a.blinkT = rnd(2, 5); } if (a.blink > 0) a.blink -= dt;
      if (a.sideT > 0) a.sideT -= dt;
      if (a.emote) { a.emote.t += dt; if (a.emote.t > a.emote.dur) a.emote = null; }
      if (a.state === 'play') {
        if (!ball) { a.state = 'sit'; a.pose = 'sit'; a.timer = rnd(3, 5); a.moving = false; return; }
        const gap = ball.x - a.x;
        if (Math.abs(gap) > 13) { a.dir = gap > 0 ? 1 : -1; a.x += a.dir * 38 * dt; a.moving = true; a.walkT += dt; a.pose = 'walk'; }
        else { a.moving = false; a.pose = 'stand'; if (Math.abs(ball.vx) < 10 && ball.y >= 0 && a.y === 0) { ball.vx = (Math.random() < 0.5 ? -1 : 1) * rnd(70, 120); ball.vy = -rnd(60, 110); a.vy = -80; } }
        return;
      }
      if (a.state === 'walk') {
        const speed = (a.isCat ? 32 : 22) * (a.fast ? 1.9 : 1);
        a.x += a.dir * speed * dt; a.walkT += dt;
        if ((a.dir > 0 && a.x >= a.tx) || (a.dir < 0 && a.x <= a.tx)) {
          a.x = a.tx; a.walkT = 0; a.fast = false;
          if (a.isCat) { const k = Math.random(); if (k < 0.5) { a.state = 'sit'; a.pose = 'sit'; a.timer = rnd(3, 6.5); } else if (k < 0.72) { a.state = 'sleep'; a.pose = 'sleep'; a.timer = rnd(6, 10); say(a, 'zzz', 5.5, 0.7); } else { a.state = 'idle'; a.pose = 'stand'; a.timer = rnd(0.6, 1.8); } }
          else if (a.want === 'bonk') {
            a.want = null; a.state = 'idle'; a.pose = 'stand'; a.dir = her.x > a.x ? 1 : -1; a.vy = -110; a.timer = 0.5;     // 跳起來輕敲一下
            her.dir = -a.dir; her.sideT = 1.2; her.state = 'idle'; her.pose = 'stand'; her.vy = -70; say(her, 'anger', 2.4, 0.15);
            her.timer = 1.1; her.chase = a; a.runAway = true; say(a, 'note', 1.3, 0.35);
          }
          else if (a.want) { a.state = 'idle'; a.pose = 'stand'; a.dir = 1; a.sideT = 3.4; a.timer = 3.6; say(a, a.want, 2.8, 0.3); a.want = null; }      // 走到茶席：面向茶席，來一碗
          else { a.state = 'idle'; a.pose = 'stand'; a.timer = rnd(1.2, 3.6); }
        }
      } else {
        a.timer -= dt;
        if (a.timer <= 0) {
          if (a.isCat) {
            if (!ball && Math.random() < 0.3) { a.state = 'play'; ball = { x: clamp(a.x + a.dir * 34, 20, W - 90), y: -12, vx: a.dir * 60, vy: -40, life: rnd(8, 12) }; }
            else { const p = Math.random() < 0.66 ? (Math.random() < 0.5 ? him : her) : null; goto(a, p ? p.x + (Math.random() < 0.5 ? -34 : 36) : rnd(30, W - 40)); }
          } else {
            const r = Math.random(); a.act = null;
            if (a.chase) { const tg = a.chase; a.chase = null; a.fast = true; goto(a, tg.tx - Math.sign(tg.tx - a.x || 1) * 34); say(a, 'anger', 1.6); }
            else if (a.runAway) { a.runAway = false; a.fast = true; goto(a, her.x > W / 2 ? rnd(30, W * 0.3) : rnd(W * 0.55, W - 104)); say(a, 'sweat', 1.6, 0.2); }
            else if (a === him && bonkCool <= 0 && r < 0.4 && her.state !== 'walk' && her.y === 0 && !her.want) { bonkCool = rnd(40, 70); a.want = 'bonk'; goto(a, clamp(her.x + (her.x > W / 2 ? -30 : 30), 30, W - 104)); }
            else if (teaCool <= 0 && r < 0.45) { teaCool = rnd(20, 34); goto(a, stallX - 40 - (a === her ? 0 : 6)); a.want = Math.random() < 0.6 ? 'matcha' : 'dango'; }
            else if (r < 0.72) { a.state = 'act'; a.pose = 'stand'; a.sideT = 0; a.act = Math.random() < 0.55 ? 'phone' : 'cash'; a.timer = rnd(4.5, 7); say(a, a.act === 'phone' ? 'stock' : 'cash', a.timer - 0.6, 0.5); }
            else goto(a, rnd(30, W - 104));
          }
        }
      }
    });
    // 兩個人靠近：停下來面對面
    const d = Math.abs(him.x - her.x);
    if (meetCool <= 0 && d < 66 && d > 54 && him.y === 0 && her.y === 0 && !him.want && !her.want && !her.chase && !him.runAway && !him.act && !her.act) {
      meetCool = 16; [him, her].forEach((a) => { a.state = 'idle'; a.pose = 'stand'; a.timer = 2.8; a.walkT = 0; a.sideT = 2.8; });
      him.dir = her.x > him.x ? 1 : -1; her.dir = -him.dir; say(her, 'heart', 2.1); say(him, 'note', 1.9, 0.5);
    }
    if (cat.state === 'sit' && !cat.emote && Math.random() < dt * 0.1 && (Math.abs(cat.x - him.x) < 50 || Math.abs(cat.x - her.x) < 50)) say(cat, 'heart', 1.7);
    coins = coins.filter((k) => { k.vy += 520 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.life -= dt; return k.life > 0; });
  }

  const spriteOf = (a, t, night) => {
    const st = { pose: 'stand', frame: 0, blink: a.blink > 0, mood: a.mood, night: a.isCat && night > 0.5, side: false };
    if (a.isCat) {
      if (a.pose === 'sleep') { st.pose = 'sleep'; st.blink = false; st.frame = Math.floor(t * 0.7 + a.ph) % 2; } else if (a.pose === 'sit') { st.pose = 'sit'; st.frame = Math.floor(t * 0.9 + a.ph) % 2; }
      else if (a.state === 'walk' || a.moving) { st.pose = 'walk'; st.frame = Math.floor(a.walkT * 11) % 8; st.blink = false; } else st.frame = Math.floor(t * 0.6 + a.ph) % 2 ? 2 : 0;
      return getSprite('cat', st);
    }
    if (a.y < 0) { st.pose = 'jump'; st.blink = false; st.mood = 'ok'; }
    else if (a.state === 'walk') { st.pose = 'walk'; st.frame = Math.floor(a.walkT * 8.5) % 8; st.blink = false; }
    else { st.frame = Math.floor(t * 1.1 + a.ph) % 2; st.side = a.sideT > 0; }
    return getSprite(a.kind, st);
  };

  function draw(t, sky, wash = 0.7) {
    if (!AW || !ground) return;
    const night = sky ? sky.night : 0;
    // 地面與影子
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, AW, AH); ctx.drawImage(ground, 0, 0);
    // 角色、表情泡泡、金幣
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.imageSmoothingEnabled = false; bx.clearRect(0, 0, AW, AH);
    const heads = [];
    [...actors].sort((a, b) => (a.isCat ? 1 : 0) - (b.isCat ? 1 : 0)).forEach((a) => {
      const fy = foot + (a.isCat ? 4 : 0); const s = spriteOf(a, t, night);
      ctx.fillStyle = SHADOW; const sw = Math.round((a.isCat ? 9 : 7) * (1 + a.y / 160)); ctx.fillRect(A(a.x) - sw, A(fy) + 1, sw * 2, 1); ctx.fillRect(A(a.x) - sw + 2, A(fy) + 2, sw * 2 - 4, 1);
      const x0 = A(a.x) - (a.dir > 0 ? s.ox : s.w - 1 - s.ox); const y0 = A(fy + a.y) - s.oy;
      bx.drawImage(a.dir > 0 ? s.r : s.l, x0, y0);
      heads.push([a, y0]);
      if (a.act && a.y === 0) {
        const hx = A(a.x) + (a.dir > 0 ? 1 : -4); const hy = A(fy) - 17;
        if (a.act === 'phone') { bx.fillStyle = '#2a2a30'; bx.fillRect(hx, hy, 3, 5); bx.fillStyle = Math.floor(t * 2) % 2 ? '#a8e0a0' : '#9fd3ff'; bx.fillRect(hx + 1, hy + 1, 1, 3); }
        else { const fl = Math.floor(t * 4) % 2; bx.fillStyle = '#5f9a52'; bx.fillRect(hx - 1, hy + 1 - fl, 5, 3); bx.fillStyle = '#8cc078'; bx.fillRect(hx - 1, hy + 2 - fl, 5, 1); }
      }
    });
    if (ball && !(ball.life < 1 && Math.floor(ball.life * 12) % 2)) {
      const x = A(ball.x); const y = A(foot + 3 + ball.y) - 3;
      bx.fillStyle = '#8a3a30'; bx.fillRect(x, y - 1, 4, 6); bx.fillRect(x - 1, y, 6, 4);
      bx.fillStyle = '#e86a5c'; bx.fillRect(x, y, 4, 4); bx.fillStyle = '#f4a39a'; bx.fillRect(x, y, 2, 1); bx.fillStyle = '#c44a3e'; bx.fillRect(x + 1, y + 2, 3, 1);
      ctx.fillStyle = 'rgba(40, 60, 34, 0.22)'; ctx.fillRect(x - 1, A(foot + 3) + 1, 6, 1);
    }
    coins.forEach((k) => { if (k.life < 0.2 && Math.floor(k.life * 30) % 2) return; const x = A(k.x); const y = A(k.y); const wide = Math.abs(Math.cos(k.life * 9)) > 0.5; bx.fillStyle = '#8a6a22'; bx.fillRect(x - (wide ? 2 : 1), y - 2, wide ? 5 : 3, 5); bx.fillStyle = '#d9b46a'; bx.fillRect(x - (wide ? 1 : 0), y - 1, wide ? 3 : 1, 3); bx.fillStyle = '#f3e0ac'; bx.fillRect(x - (wide ? 1 : 0), y - 1, 1, 1); });
    heads.forEach(([a, y0]) => { if (!a.emote || a.emote.t < 0) return; const b = getSprite('bubble', { pose: a.emote.kind, frame: 0 }); const pop = a.emote.t < 0.1 ? 2 : 0; const lift = a.isCat ? (a.pose === 'sleep' ? 7 : 2) : 3; bx.drawImage(b.r, A(a.x + a.dir * (a.isCat ? 12 : 3)) - b.ox, Math.max(0, y0 + lift - b.h + 4 + pop)); });

    if (!sky) { ctx.drawImage(buf, 0, 0); return; }
    const tint = css(mixc([255, 255, 255], sky.tint, 0.78)); const veil = mixc(PAPER, sky.low, 0.2 * night); const w = lerp(wash, 1, 0.36 * night);
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tint; ctx.fillRect(0, 0, AW, AH);
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = css(veil, lerp(w, 1, 0.3)); ctx.fillRect(0, 0, AW, AH);
    ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(ground, 0, 0); ctx.globalCompositeOperation = 'source-over';
    if (fogN++ % 15 === 0) { const d = ctx.getImageData(3, A(top(6)) + 3, 1, 1).data; if (d[3]) fog = `rgb(${d[0]},${d[1]},${d[2]})`; }     // 苔地現在的顏色，給上面那段霧用
    lx.setTransform(1, 0, 0, 1, 0, 0); lx.imageSmoothingEnabled = false; lx.globalCompositeOperation = 'source-over'; lx.clearRect(0, 0, AW, AH); lx.drawImage(buf, 0, 0);
    lx.globalCompositeOperation = 'multiply'; lx.fillStyle = tint; lx.fillRect(0, 0, AW, AH);
    lx.globalCompositeOperation = 'source-atop'; lx.fillStyle = css(veil, w * 0.56); lx.fillRect(0, 0, AW, AH);
    lx.globalCompositeOperation = 'destination-in'; lx.drawImage(buf, 0, 0); lx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lit, 0, 0);
  }
  const hit = (x, y) => { let best = null; actors.forEach((a) => { const hgt = a.isCat ? 46 : 84; if (Math.abs(x - a.x) < half(a) && y > foot - hgt && y < foot + 10 && (!best || Math.abs(x - a.x) < Math.abs(x - best.x))) best = a; }); return best; };
  const setMood = (m, react) => { him.mood = m; her.mood = m; if (!react) return; const k = m === 'ok' ? 'note' : m === 'warn' ? 'sweat' : 'bang'; say(him, k, 2.1, 0.1); say(her, k, 2.1, 0.5); if (m === 'ok') jump(him, 'note'); };
  const burst = () => { jump(him, 'coin'); for (let i = 0; i < 8; i++) coins.push({ x: him.x, y: foot - 66, vx: rnd(-70, 70), vy: rnd(-230, -120), life: rnd(0.6, 1) }); };
  // 檢查畫面用：把角色擺成指定的樣子
  const pose = (list) => list.forEach(([a, x, dir, o = {}]) => { a.x = x; a.tx = x; a.dir = dir; a.state = o.state || 'idle'; a.pose = o.pose || 'stand'; a.walkT = o.walkT || 0; a.sideT = o.sideT || 0; a.timer = 99; a.emote = o.emote ? { kind: o.emote, t: 0.5, dur: 99 } : null; });
  return { resize, update, draw, hit, jump, setMood, burst, pose, him, her, cat, canvas, get foot() { return foot; }, get fog() { return fog; } };
}

export { PX, makeWorld, makeStage, portrait, iconCanvas, getSprite };
