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
