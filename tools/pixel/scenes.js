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
