/**
 * 畫面背後的像素京都（5.0）：四層畫好的圖（遠山、清水寺與塔、近處的鳥居與石燈籠、
 * 最下面人物走動的苔地）、兩個人與貓的動作圖、鹿、太陽、月亮、雲。
 * 引擎和英文 App（ngsl-learner）是同一份，圖也是同一批，兩個 App 才會是同一個地方；
 * 要改做法時兩邊一起改。這裡自己加的只有：記一筆時撒的金幣、站著做的事（ACTS）、
 * 太陽和月亮低一點（這裡的頁首比較寬，不要被日期和按鈕蓋住）、風景最下緣一格一格散掉、
 * 舞台上方多留一段（STAGE.head），跳起來才不會被切平。
 *
 * 一格像素到處都是 1.5pt（PX）。每張圖一格對一格畫在小畫布上，再由頁面放大、不平滑
 * （pixelScene.jsx），所以不會有哪一張圖的顆粒比較粗。
 *
 * 用程式畫的只有：一天的天色、星星、鳥與螢火蟲、晚上亮起的燈、依時刻疊在所有東西上的
 * 色調、往卡片方向漸漸褪成紙色的那層，以及舞台上的生活（誰走去哪、誰坐下、誰跳起來、
 * 1 格的呼吸、貓的球、金幣）。
 *
 * 太陽一整天都在左上（每張圖的光都從那邊來），只有高度跟著時刻走。
 */
import farUrl from '../assets/art/scene/far.png'
import midUrl from '../assets/art/scene/mid.png'
import nearUrl from '../assets/art/scene/near.png'
import stageUrl from '../assets/art/scene/stage.png'
import himUrl from '../assets/art/chars/him.png'
import herUrl from '../assets/art/chars/her.png'
import catUrl from '../assets/art/chars/cat.png'
import sunUrl from '../assets/art/sky/sun.png'
import moonUrl from '../assets/art/sky/moon.png'
import cloud1Url from '../assets/art/sky/cloud1.png'
import cloud2Url from '../assets/art/sky/cloud2.png'
import cloud3Url from '../assets/art/sky/cloud3.png'
import cloud4Url from '../assets/art/sky/cloud4.png'
import stagUrl from '../assets/art/deer/stag-stand.png'
import doeUrl from '../assets/art/deer/doe-stand.png'
import doeDownUrl from '../assets/art/deer/doe-headdown.png'
import doeGrazeUrl from '../assets/art/deer/doe-graze.png'

import { FRAMES, WHOLE } from './pixelFrames'

const BUBBLES = import.meta.glob('../assets/art/icons/bubble-*.png', { eager: true, import: 'default' })

const PX = 1.5                                   // 一格美術像素 = 1.5pt
const TAU = Math.PI * 2
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const hexc = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`
const mulc = (a, b) => [(a[0] * b[0]) / 255, (a[1] * b[1]) / 255, (a[2] * b[2]) / 255]
const seeded = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
// 讀像素時先搬到一塊小畫布上再讀：原圖留在顯示卡那邊，之後每一格畫起來才快
const pixels = (img, x, y, w, h) => { const c = cvs(w, h).getContext('2d', { willReadFrequently: true }); c.drawImage(img, x, y, w, h, 0, 0, w, h); return c.getImageData(0, 0, w, h).data }
const vgrad = (c, y0, y1, stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g }
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const flipCanvas = (src) => { const c = cvs(src.width, src.height); const x = c.getContext('2d'); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0); return c }

// ════════════════════════════════════════════════════════════════════════
// 圖片：只載一次，全部到齊才開始畫（Service Worker 會預先快取）
// ════════════════════════════════════════════════════════════════════════
const URLS = {
  far: farUrl, mid: midUrl, near: nearUrl, stage: stageUrl, him: himUrl, her: herUrl, cat: catUrl,
  sun: sunUrl, moon: moonUrl, cloud1: cloud1Url, cloud2: cloud2Url, cloud3: cloud3Url, cloud4: cloud4Url,
  stag: stagUrl, doe: doeUrl, doeDown: doeDownUrl, doeGraze: doeGrazeUrl
}
for (const [path, url] of Object.entries(BUBBLES)) URLS[/bubble-\w+/.exec(path)[0]] = url
const ART = {}
let artReady = null
/** 每張圖都變成畫布之後才算完成（載不到的那張就略過，不擋其他的）。 */
function loadArt () {
  if (artReady) return artReady
  artReady = Promise.all(Object.entries(URLS).map(([k, url]) => new Promise((resolve) => {
    const img = new Image()
    img.onload = () => { const c = cvs(img.naturalWidth, img.naturalHeight); c.getContext('2d').drawImage(img, 0, 0); ART[k] = c; resolve() }
    img.onerror = () => resolve()
    img.src = url
  })))
  return artReady
}

const spriteCache = new Map()
/** 一格動作：{ r（朝右）、l（朝左）、ox、oy（腳的位置）、w、h }；圖還沒到就回 null。 */
function sprite (sheet, name) {
  const key = `${sheet}|${name}`
  let s = spriteCache.get(key)
  if (s) return s
  const src = ART[sheet]
  if (!src) return null
  let c; let ox; let oy
  if (FRAMES[sheet]) {
    const f = FRAMES[sheet][name]
    c = cvs(f.w, f.h); c.getContext('2d').drawImage(src, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); ox = f.fx; oy = f.fy
  } else { c = src; [ox, oy] = WHOLE[sheet] || [Math.floor(src.width / 2), src.height - 1] }
  s = { r: c, l: flipCanvas(c), ox, oy, w: c.width, h: c.height }
  spriteCache.set(key, s)
  return s
}

// ════════════════════════════════════════════════════════════════════════
// 天空與時刻
// ════════════════════════════════════════════════════════════════════════
const SKY_KEYS = [
  // 白天是淡而低彩的藍（選定的樣張）；清晨、黃昏、夜晚保留各自的色相，飽和度降三分之一
  [0, '#0c1027', '#1a224d', '#2f3c6c', '#5d6cb8', '#55649f', '#2f3b76'],
  [4.6, '#0e132d', '#1f2954', '#39477a', '#6272bc', '#5a69a6', '#33407c'],
  [5.8, '#414b7a', '#b093b1', '#f0ccaf', '#d6aec1', '#faded6', '#c29fb6'],
  [7.2, '#bcd8ea', '#d9e8ef', '#fdead0', '#fff0dc', '#ffffff', '#f4dccb'],
  [10, '#b4d3ea', '#cfe3f0', '#e6f1f6', '#ffffff', '#ffffff', '#d3e9f8'],
  [14.5, '#b4d3ea', '#cfe3f0', '#e6f1f6', '#ffffff', '#ffffff', '#d3e9f8'],
  [16.6, '#b3cde4', '#cfdde8', '#ffe5ba', '#ffedd0', '#fff6e6', '#efcda6'],
  [18, '#596099', '#d5948a', '#f0cfa0', '#f3b292', '#f8d4ba', '#d28d8b'],
  [19, '#292e57', '#6c5887', '#ca929e', '#a28ebe', '#b59ec9', '#685b90'],
  [20.2, '#101530', '#222b58', '#404b7e', '#6777bd', '#5b69a9', '#343f7a'],
  [24, '#0c1027', '#1a224d', '#2f3c6c', '#5d6cb8', '#55649f', '#2f3b76']
].map((k) => [k[0], ...k.slice(1).map(hexc)])
function skyAt (hour) {
  const h = ((hour % 24) + 24) % 24
  let i = 0; while (i < SKY_KEYS.length - 2 && h >= SKY_KEYS[i + 1][0]) i++
  const a = SKY_KEYS[i]; const b = SKY_KEYS[i + 1]; const t = clamp((h - a[0]) / (b[0] - a[0]))
  const alt = Math.sin(((h - 6) / 12) * Math.PI)
  return { h, top: mixc(a[1], b[1], t), mid: mixc(a[2], b[2], t), low: mixc(a[3], b[3], t), tint: mixc(a[4], b[4], t), cloud: mixc(a[5], b[5], t), cloudSh: mixc(a[6], b[6], t), alt, night: 1 - sstep(-0.2, 0.1, alt), glow: sstep(0.5, 0, Math.abs(alt)) * (alt > -0.25 ? 1 : 0) }
}
const PAPER = [246, 240, 228]                  // 卡片後面的暖紙色 #F6F0E4（index.css 的 --au-base 要跟它一樣）
const veilOf = (p) => mixc(PAPER, p.low, 0.2 * p.night)

// ════════════════════════════════════════════════════════════════════════
// 風景
//   由後往前的圖層，每張都對齊畫面正中（比畫面窄的，把最邊一欄往外延伸；比較寬的就裁掉），
//   y 是離風景頂端的距離（美術像素）：
// ════════════════════════════════════════════════════════════════════════
const LAYERS = [
  { key: 'far', y: 18, par: 0.05 },      // 東山與「大」字：稜線在 88
  { key: 'mid', y: 18, par: 0.14 },      // 清水寺與塔；草地從 190 開始
  // 鳥居、石燈籠、竹子、楓枝；草地從 214 開始。左邊那枝比原圖低 28 格（在畫面上也不會更高），
  // 讓它框住清水寺，而不是壓在頁首的日期上
  { key: 'near', y: 36, par: 0.3, move: [[0, 0, 110, 72, 28]] }
]
const NEAR_GRASS = 214                   // 近處草地的起點（美術像素）：卡片從它下面一點開始
// 晚上會亮的窗與石燈籠：框內的淺色像素（圖上的座標）
const LIGHTS = [
  { layer: 1, box: [26, 119, 36, 12], r: 16 },       // 本堂的紙窗
  { layer: 1, box: [238, 106, 20, 48], r: 14 },      // 塔
  { layer: 2, box: [264, 150, 16, 11], r: 22, lamp: true }   // 石燈籠
]
// 清水寺草地上的兩隻鹿（mid 那張圖的座標）：母鹿偶爾低頭吃草
const DEER = { stag: [152, 184], doe: [204, 185] }

function makeWorld (canvas) {
  const ctx = canvas.getContext('2d')
  const PADC = 44                                 // 整頁從頭捲到尾，最近的圖層移動多少（pt）
  const SKYR = 150                                // 天空漸層有幾列（美術像素）
  let W = 0; let H = 0; let AW = 0; let AH = 0; let LH = 0; let OY = 0; let SKY = 0   // OY：風景離畫面頂端多遠（pt）；SKY：狀態列的高度
  let layers = []; let tinted = []; let tintKey = ''; let skyKey = ''; let skyImg = null
  let lights = []; let stars = []; let flies = []; let clouds = []; let below = [200, 200, 180]
  const scratch = cvs(4, 4)
  const A = (v) => Math.round(v / PX)

  /** 把一張圖放到和畫面同寬的圖層上、對齊正中；圖比較窄就把邊欄往外延伸。 */
  function lay (img, y, move = []) {
    const c = cvs(AW, LH); const g = c.getContext('2d'); g.imageSmoothingEnabled = false
    const ox = Math.round((AW - img.width) / 2)
    g.drawImage(img, ox, y)
    // 圖的某一塊往下移 dy：[x, y, w, h, dy]，用圖上的座標
    move.forEach(([mx, my, mw, mh, dy]) => { g.clearRect(ox + mx, y + my, mw, mh); g.drawImage(img, mx, my, mw, mh, ox + mx, y + my + dy, mw, mh) })
    if (ox > 0) { g.drawImage(img, 0, 0, 1, img.height, 0, y, ox, img.height); g.drawImage(img, img.width - 1, 0, 1, img.height, ox + img.width, y, AW - ox - img.width, img.height) }
    return { c, ox }
  }
  /** 框內的淺色像素做成暖光的遮罩，座標換成圖層自己的。 */
  function lightMask (img, ox, y, [bx, by, bw, bh]) {
    const d = pixels(img, bx, by, bw, bh)
    const m = cvs(bw, bh); const g = m.getContext('2d'); const out = g.createImageData(bw, bh)
    let n = 0
    for (let i = 0; i < bw * bh; i++) {
      const r = d[i * 4]; const gg = d[i * 4 + 1]; const b = d[i * 4 + 2]; const a = d[i * 4 + 3]
      if (a > 200 && r > 170 && gg > 140 && b > 100 && r >= b) { out.data.set([255, 226, 140, 255], i * 4); n++ }
    }
    g.putImageData(out, 0, 0)
    return n ? { m, x: ox + bx, y: y + by } : null
  }

  function build () {
    layers = []; lights = []; tinted = []; tintKey = ''; skyKey = ''
    if (!ART.mid) return
    LAYERS.forEach((L, i) => {
      const img = ART[L.key]; if (!img) return
      // 矮螢幕整片風景會往上移，移過的那一塊（楓枝）要留在原地：它是框住標題，不是壓過標題
      const { c, ox } = lay(img, L.y, (L.move || []).map(([x, y, w, h, dy]) => [x, y, w, h, dy + Math.round((SKY - OY) / PX)]))
      if (i === LAYERS.length - 1) {
        // 最後一張圖的下面：先接它自己的草色，再接紙色
        const d = pixels(img, 0, img.height - 4, img.width, 4); const s = [0, 0, 0]; let n = 0
        for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { s[0] += d[k]; s[1] += d[k + 1]; s[2] += d[k + 2]; n++ }
        below = n ? s.map((v) => v / n) : below
        // 用 140pt 淡進紙色，卡片後面才是暖的紙，不是灰綠色
        const g = c.getContext('2d'); const y0 = L.y + img.height; const y1 = y0 + A(140)
        g.fillStyle = vgrad(g, y0, y1, [css(below), css(PAPER)]); g.fillRect(0, y0, AW, y1 - y0)
        g.fillStyle = css(PAPER); g.fillRect(0, y1, AW, Math.max(0, LH - y1))
        // 圖的最下面幾列一格一格散進草色裡，才不會看得出一條邊
        const n0 = 20; g.fillStyle = css(below)
        for (let y = 0; y < n0; y++) for (let x = 0; x < AW; x++) if ((y + 1) / n0 > (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16) g.fillRect(x, y0 - n0 + y, 1, 1)
      }
      layers.push({ ...L, c, ox })
      LIGHTS.filter((l) => l.layer === i).forEach((l) => { const m = lightMask(img, ox, L.y, l.box); if (m) lights.push({ ...l, ...m, cx: m.x + l.box[2] / 2, cy: m.y + l.box[3] / 2 }) })
    })
    const sr = seeded(101); stars = Array.from({ length: 70 }, () => ({ x: Math.floor(sr() * AW), y: Math.floor(sr() * 84), ph: sr() * TAU, big: sr() < 0.12 }))
    const fr = seeded(303); flies = Array.from({ length: 12 }, () => ({ x: fr() * W, y: 230 + fr() * Math.max(120, H - 380), ph: fr() * TAU, r: 6 + fr() * 12 }))
    const kr = seeded(404); clouds = [['cloud1', 0.04, 14, 3.2], ['cloud2', 0.46, 44, 2], ['cloud3', 0.74, 6, 4], ['cloud4', 0.28, 64, 1.1]].map(([k, fx, y, v]) => ({ k, x: fx * W, y, v, ph: kr() }))
  }

  const tintLayer = (src, col) => { const c = cvs(src.width, src.height); const x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0); return c }
  function drawLit (img, x, y, col) { if (scratch.width < img.width || scratch.height < img.height) { scratch.width = Math.max(scratch.width, img.width); scratch.height = Math.max(scratch.height, img.height) } const s = scratch.getContext('2d'); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, scratch.width, scratch.height); s.drawImage(img, 0, 0); s.globalCompositeOperation = 'multiply'; s.fillStyle = col; s.fillRect(0, 0, img.width, img.height); s.globalCompositeOperation = 'destination-in'; s.drawImage(img, 0, 0); ctx.drawImage(scratch, 0, 0, img.width, img.height, x, y, img.width, img.height) }
  const makeSky = (p) => {
    const img = ctx.createImageData(AW, SKYR); const d = img.data; const N = 9
    const grad = (u) => (u < 0.55 ? mixc(p.top, p.mid, u / 0.55) : mixc(p.mid, p.low, (u - 0.55) / 0.45))
    for (let y = 0; y < SKYR; y++) {
      const s = (y / (SKYR - 1)) * N; const k = Math.min(N - 1, Math.floor(s)); const frac = s - k; const tz = frac > 0.56 ? (frac - 0.56) / 0.44 : 0
      const ca = grad(k / N); const cb = grad((k + 1) / N)
      for (let x = 0; x < AW; x++) { const col = tz > (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? cb : ca; const i = (y * AW + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255 }
    }
    return img
  }

  /**
   * 畫一張。wash 是往紙色褪多少：一個數字（整片一樣淡，內頁用），
   * 或 { top, mid, low }（總覽用：上面清楚，從近處草地往卡片方向越來越淡）。
   */
  function draw (t, hour, par = 0, wash = 0.6) {
    if (!AW || !layers.length) return null
    const p = skyAt(hour)
    const oa = A(OY)
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'
    const sk = [p.top, p.mid, p.low].map((c) => c.map((v) => Math.round(v / 3)).join(',')).join('|')
    if (sk !== skyKey) { skyKey = sk; skyImg = makeSky(p) }
    ctx.fillStyle = css(p.top); ctx.fillRect(0, 0, AW, Math.max(0, oa))
    ctx.putImageData(skyImg, 0, Math.max(0, oa)); ctx.fillStyle = css(p.low); ctx.fillRect(0, SKYR + Math.max(0, oa), AW, AH)
    if (p.night > 0.05) {
      stars.forEach((s) => { const a = p.night * (0.5 + 0.5 * Math.sin(t * 1.4 + s.ph)); if (a < 0.25) return; ctx.fillStyle = `rgba(255,250,230,${a.toFixed(2)})`; ctx.fillRect(s.x, s.y + oa, 1, 1); if (s.big && a > 0.6) { ctx.fillRect(s.x - 1, s.y + oa, 3, 1); ctx.fillRect(s.x, s.y + oa - 1, 1, 3) } })
      const k = (t % 11) / 0.9; if (k < 1 && p.night > 0.7) { const n = Math.floor(t / 11); const x = Math.round((((n * 137) % 100) / 100) * AW * 0.7 + AW * 0.15 + k * 46); const y = Math.round(10 + ((n * 53) % 26) + k * 17) + oa; for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgba(255,255,255,${((1 - k) * (1 - i / 9)).toFixed(2)})`; ctx.fillRect(x - i * 2, y - i, 2, 1) } }
    }
    // 月亮在右上；太陽在左上，高度跟著時刻走。矮螢幕的風景往上移，日月也跟著高一點，才不會躲在山後面
    const up = (OY - SKY) / 4
    const moonAlt = Math.sin((((p.h + 12) % 24 - 6) / 12) * Math.PI)
    const moonA = sstep(-0.15, 0.1, moonAlt) * sstep(0.05, 0.5, p.night)
    if (moonA > 0.02 && ART.moon) {
      const mx = A(W * 0.68); const my = A(SKY + 88 + up + (1 - moonAlt) * 60)
      ctx.globalAlpha = moonA; const rg = ctx.createRadialGradient(mx, my, 3, mx, my, 26); rg.addColorStop(0, 'rgba(210,222,255,0.35)'); rg.addColorStop(1, 'rgba(210,222,255,0)'); ctx.fillStyle = rg; ctx.fillRect(mx - 26, my - 26, 52, 52)
      ctx.drawImage(ART.moon, mx - (ART.moon.width >> 1), my - (ART.moon.height >> 1)); ctx.globalAlpha = 1
    }
    const sa = p.alt
    const sx = A(W * 0.48); const sy = A(SKY + 82 + up + (1 - clamp(sa, -0.3, 1)) * 62)
    if (sa > -0.2 && ART.sun) {
      const warm = mixc([255, 247, 205], [255, 170, 96], p.glow); ctx.globalAlpha = sstep(-0.2, 0.02, sa)
      const rg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 44); rg.addColorStop(0, css(warm, 0.55)); rg.addColorStop(0.35, css(warm, 0.2)); rg.addColorStop(1, css(warm, 0)); ctx.fillStyle = rg; ctx.fillRect(sx - 44, sy - 44, 88, 88)
      if (p.glow > 0.05) drawLit(ART.sun, sx - 9, sy - 9, css(mixc([255, 255, 255], [255, 196, 140], p.glow))); else ctx.drawImage(ART.sun, sx - 9, sy - 9)
      ctx.globalAlpha = 1
    }
    const cloudCol = css(p.cloud)
    clouds.forEach((cl) => { const img = ART[cl.k]; if (!img) return; const w = img.width * PX; const span = W + w + 40; const x = (((cl.x + t * cl.v) % span) + span) % span - w - 20; drawLit(img, A(x), cl.y + A(SKY) - Math.round(par * 2), cloudCol) })
    const tk = css(p.tint); if (tk !== tintKey) { tintKey = tk; tinted = layers.map((L) => tintLayer(L.c, tk)) }
    const dyp = (k) => OY - Math.round((par * k * PADC) / PX) * PX
    // 白天的鳥
    if (p.night < 0.4) { ctx.fillStyle = css(mulc([74, 74, 90], p.tint), 0.8); for (let i = 0; i < 3; i++) { const span = W + 80; const x = A((((t * (9 + i * 3) + i * 150) % span) + span) % span - 40); const y = A(SKY + 70 + i * 16 + Math.sin(t * 0.8 + i) * 5); const f = Math.sin(t * 7 + i * 2) > 0 ? -1 : 0; ctx.fillRect(x - 2, y + f, 1, 1); ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x, y + 1, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x + 2, y + f, 1, 1) } }
    const lightOn = sstep(0.25, 0.7, p.night)
    layers.forEach((L, i) => {
      const ly = A(dyp(L.par))
      ctx.drawImage(tinted[i], 0, ly)
      // 只用顏色做遠近：把天空低處的顏色疊在遠景的下半部（單位 pt）
      if (i === 0) { ctx.fillStyle = vgrad(ctx, A(OY + 150), A(OY + 285), [css(p.low, 0), css(p.low, 0.42)]); ctx.fillRect(0, A(OY + 150), AW, A(135)) }
      if (i === 1) { ctx.fillStyle = vgrad(ctx, A(OY + 250), A(OY + 330), [css(p.low, 0), css(p.low, 0.16)]); ctx.fillRect(0, A(OY + 250), AW, A(80)) }
      if (L.key === 'mid') drawDeer(t, L.ox, ly + L.y, tk, p.tint)
    })
    if (lightOn > 0.02) {
      lights.forEach((L) => {
        const ly = A(dyp(LAYERS[L.layer].par)); const fl = L.lamp ? 0.9 + 0.1 * Math.sin(t * 7 + L.x) : 1
        ctx.globalAlpha = lightOn * fl; ctx.drawImage(L.m, L.x, L.y + ly); ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'lighter'; const cx = L.cx; const cy = L.cy + ly; const r = L.r / PX
        const rg = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, r); rg.addColorStop(0, css([255, 200, 110], 0.45 * lightOn * fl)); rg.addColorStop(1, css([255, 200, 110], 0)); ctx.fillStyle = rg; ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
        ctx.globalCompositeOperation = 'source-over'
      })
    }
    if (lightOn > 0.05) { ctx.globalCompositeOperation = 'lighter'; flies.forEach((f) => { const on = Math.sin(t * 1.3 + f.ph); if (on < -0.3) return; const x = A(f.x + Math.sin(t * 0.4 + f.ph) * f.r); const y = A(f.y + OY + Math.cos(t * 0.31 + f.ph * 1.3) * f.r); const a = lightOn * (0.4 + (0.6 * (on + 0.3)) / 1.3); ctx.fillStyle = `rgba(220,255,140,${(0.28 * a).toFixed(2)})`; ctx.fillRect(x - 1, y - 1, 3, 3); ctx.fillStyle = `rgba(244,255,184,${a.toFixed(2)})`; ctx.fillRect(x, y, 1, 1) }); ctx.globalCompositeOperation = 'source-over' }
    if (p.glow > 0.02 && sa > -0.25) { const rg = ctx.createRadialGradient(sx, sy, 10, sx, sy, Math.max(AW, 210)); rg.addColorStop(0, css([255, 176, 110], 0.24 * p.glow)); rg.addColorStop(1, 'rgba(255,176,110,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, AW, AH) }
    // 往紙色褪。晚上紙色帶一點藍、褪得更多，畫面才不會整片變暗
    const veil = veilOf(p); const nw = (w) => lerp(w, 1, 0.36 * p.night)
    if (typeof wash === 'number') { if (wash > 0) { ctx.fillStyle = css(veil, nw(wash)); ctx.fillRect(0, 0, AW, AH) } } else {
      const g0 = oa + NEAR_GRASS - 26; const g1 = oa + NEAR_GRASS + 22; const g2 = g1 + A(70)
      const g = ctx.createLinearGradient(0, 0, 0, g2)
      g.addColorStop(0, css(veil, nw(wash.top))); g.addColorStop(clamp(g0 / g2), css(veil, nw(wash.mid))); g.addColorStop(clamp(g1 / g2), css(veil, nw(lerp(wash.mid, wash.low, 0.55)))); g.addColorStop(1, css(veil, nw(wash.low)))
      ctx.fillStyle = g; ctx.fillRect(0, 0, AW, g2); ctx.fillStyle = css(veil, nw(wash.low)); ctx.fillRect(0, g2, AW, AH - g2)
    }
    // 頁首標題後面實際的天色：pixelScene.jsx 用它決定標題要深墨還是淺墨
    p.head = mixc(mixc(p.top, p.mid, 0.25), veil, nw(typeof wash === 'number' ? wash : wash.top))
    return p
  }
  function drawDeer (t, ox, y, tk, tint) {
    const ph = t % 11
    const doeKey = ph < 5.4 ? (ph < 0.5 || ph > 4.9 ? 'doeDown' : 'doeGraze') : 'doe'
    const stag = sprite('stag'); const doe = sprite(doeKey)
    // 腳下的接地影子（兩列、往右一格：光從左上來）
    const shade = (s, x0, fy) => { ctx.fillStyle = css(mulc([70, 84, 40], tint), 0.3); ctx.fillRect(x0 + 3, fy, s.w - 4, 1); ctx.fillRect(x0 + 6, fy + 1, s.w - 10, 1) }
    if (stag) { const x0 = ox + DEER.stag[0] - stag.ox; const y0 = y + DEER.stag[1] - stag.oy; shade(stag, x0, y0 + stag.oy); drawLit(stag.r, x0, y0, tk) }
    if (doe) { const x0 = ox + DEER.doe[0] - (doe.w - 1 - doe.ox); const y0 = y + DEER.doe[1] - doe.oy; shade(doe, x0, y0 + doe.oy); drawLit(doe.l, x0, y0, tk) }
  }
  /** w、h：畫面大小（pt）；top：風景從哪裡開始（狀態列下面，矮螢幕再往上）；safe：狀態列高度。 */
  function resize (w, h, top = 0, safe = 0) { W = w; H = h; OY = top; SKY = safe; AW = Math.ceil(w / PX); AH = Math.ceil(h / PX); LH = AH + Math.ceil(PADC / PX); canvas.width = AW; canvas.height = AH; build() }
  return { resize, draw, canvas }
}

// ════════════════════════════════════════════════════════════════════════
// 舞台：底部導覽上方的苔地，兩個人和貓住在這裡。他們走走停停、發呆；遇到會轉身面對面；
// 看一下書、念幾個字；他偶爾敲她的頭，她就追過去；貓跟著人走，會坐下、睡覺、玩一顆球
// 直到球不見。右邊是茶席（紅傘、紅凳）：偶爾有人走過去喝抹茶或吃糰子。點一下就會跳。
// 色調跟風景一樣隨時刻變；人物褪得比地面少，才分得出誰是誰。
// ════════════════════════════════════════════════════════════════════════
const STAGE = { head: 32, feet: 49, stall: 200, plain: 170, tile: 16, more: 40 }   // stage.png 上的位置（美術像素）；stall：凳子的左緣
// head：圖的上面多留 32 列（48pt）空的，跳起來時頭、對話框、撒高的金幣才不會被切平
// tile、more：把最下面幾列往下重複 40 列（60pt），苔地才會一路鋪到螢幕底

// ── 什麼情況做哪個動作 ────────────────────────────────────────────────
//   play   動作圖（pixelFrames.js 的 FRAMES）裡的哪一格。有兩格的輪流播，beat 是一格停幾秒
//   think  頭上的泡泡，有好幾個就隨便挑一個
// daily 平常；over 這個月超支或快超支（總覽會說）；spend 記一筆成功
const ACTS = {
  him: {
    daily: [{ play: ['phone'], think: ['stock', 'bento', 'dots'] }, { play: ['read'], think: ['cash', 'house'] }],      // 滑手機、看帳本
    over: [{ play: ['wallet'], think: ['bang', 'sweat'] }],                                                             // 看著空的錢包
    spend: { play: ['coinUp'] }                                                                                         // 高舉一枚金幣
  },
  her: {
    daily: [{ play: ['notebook'], think: ['cash', 'bag'] }, { play: ['piggy'], think: ['coin', 'pouch'] }],             // 在小本子上記帳、抱著存錢筒
    over: [{ play: ['receipt'], think: ['bang', 'sweat'] }],                                                            // 看著一長條收據嚇一跳
    spend: { play: ['piggy'] }
  },
  cat: {
    daily: [
      { play: ['maneki', 'maneki2'], beat: 0.5, think: ['cash'] },                                                      // 招財
      { play: ['coinPlay', 'coinPlay2'], beat: 0.4, think: ['coin'] },                                                  // 撥金幣
      { play: ['eat', 'eat2'], beat: 0.45, think: ['fish'] },                                                           // 吃飯
      { play: ['box'] }                                                                                                 // 坐在紙箱裡
    ],
    spend: { play: ['maneki', 'maneki2'], beat: 0.5 }
  }
}
const OVER_ODDS = { ok: 0, warn: 0.3, over: 0.7 }      // 不夠用的時候，多常做 over 那一組
const any = (list) => list[Math.floor(Math.random() * list.length)]
// 呼吸：整個人沉一格，只有最下面這幾列不動（人是膝蓋以下，貓是腳；坐在紙箱裡的時候整個箱子都不動）
const KEEP = { him: 12, her: 12, cat: 8, box: 15 }
// 對話框放在頭旁邊時，離頭的中心往右幾格、從頭頂往下幾格
const BESIDE = { x: 7, y: 11 }
// 腳下的影子有多寬（一半，格）。貓趴著玩、低頭吃、坐在紙箱裡的時候身體攤得比較開，影子也要跟著寬，才不會像浮著
const SHADE = { him: 7, her: 7, cat: 9, standSide: 11, standTailUp: 12, box: 12, coinPlay: 16, coinPlay2: 16, eat: 16, eat2: 16 }

// 記一筆成功撒的金幣：翻面的幾格（每格 70 ms，true ＝左右反過來），落到草地上變成一點光（每格 90 ms）。
// 從撒出來到最後一點光消失，一共不超過 1.1 秒
const COIN_INK = { O: '#8A5A1E', G: '#D2A03F', L: '#F3D98A', D: '#B78C3A', H: '#9D7936', W: '#FFF6D8', Y: '#E8C46A' }
const COIN = {
  front: ['..OOO..', '.OLLGO.', 'OLGGGDO', 'OLGHGDO', 'OGGGDDO', '.OGDDO.', '..OOO..'],
  turn: ['..OOO..', '.OLGDO.', '.OLGDO.', '.OLHDO.', '.OGGDO.', '.OGDDO.', '..OOO..'],
  slim: ['...O...', '..OLO..', '..OLO..', '..OGO..', '..OGO..', '..ODO..', '...O...'],
  edge: ['...O...', '...D...', '...L...', '...G...', '...G...', '...D...', '...O...']
}
const SPIN = [['front'], ['turn'], ['slim'], ['edge'], ['slim', true], ['turn', true]]
const GLINT_1 = ['..W..']; const GLINT_2 = ['..Y..', '.YWY.', '..Y..']; const GLINT_3 = ['..Y..', '..Y..', 'YYWYY', '..Y..', '..Y..']
const GLINT = [GLINT_1, GLINT_2, GLINT_3, GLINT_2]
/** 尾巴朝右的對話框：整張左右反過來，中間的圖示再照原樣貼回去（「$」、音符不會變成反字）。 */
const mirror = new Map()
const mirrored = (b) => {
  if (!mirror.has(b)) {
    const c = cvs(b.width, b.height); const g = c.getContext('2d'); g.imageSmoothingEnabled = false
    g.setTransform(-1, 0, 0, 1, b.width, 0); g.drawImage(b, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(b, 3, 2, 11, 2, 3, 2, 11, 2); g.drawImage(b, 2, 4, 13, 9, 2, 4, 13, 9)
    mirror.set(b, c)
  }
  return mirror.get(b)
}
/** 照字元圖一格一格畫，(cx, cy) 是中心。 */
const stamp = (c, rows, cx, cy, flip = false) => rows.forEach((row, j) => {
  for (let i = 0; i < row.length; i++) { const ink = COIN_INK[row[flip ? row.length - 1 - i : i]]; if (ink) { c.fillStyle = ink; c.fillRect(cx - (row.length >> 1) + i, cy - (rows.length >> 1) + j, 1, 1) } }
})

function makeStage (canvas) {
  const ctx = canvas.getContext('2d')
  const buf = cvs(4, 4); const bx = buf.getContext('2d')          // 原色的人物
  const lit = cvs(4, 4); const lx = lit.getContext('2d')          // 上了色調、褪過色的人物
  let W = 0; let AW = 0; let AH = 0; let ground = null; let stallX = 0; let fog = ''; let moss = ''; let mossNow = ''
  const foot = (STAGE.head + STAGE.feet) * PX
  const rnd = (a, b) => a + Math.random() * (b - a)
  const A = (v) => Math.round(v / PX)
  const mk = (kind, x) => ({ kind, isCat: kind === 'cat', x, dir: 1, state: 'idle', timer: rnd(0.5, 1.8), tx: x, walkT: 0, y: 0, vy: 0, emote: null, pose: 'stand', act: null, ph: rnd(0, 2), sideT: 0, want: null })
  const him = mk('him', 70); const her = mk('her', 210); const cat = mk('cat', 140)
  const actors = [him, her, cat]; let mood = 'ok'
  let meetCool = 4; let teaCool = 9; let bonkCool = 15; let ball = null; let coins = []
  const SHADOW_A = 0.34; const SHADOW = `rgba(40, 60, 34, ${SHADOW_A})`
  const MOSS_GREY = 0.3
  const say = (a, kind, dur = 1.9, delay = 0) => { a.emote = { kind, t: -delay, dur } }
  const half = (a) => (a.isCat ? 22 : 18)
  const goto = (a, x) => { a.tx = clamp(x, half(a) + 4, W - half(a) - 4); a.dir = a.tx >= a.x ? 1 : -1; a.state = 'walk'; a.pose = 'walk'; a.sideT = 0 }
  // 跳大約 12pt、落地了對話框才出來：再高的話，頭和對話框會碰到舞台上面的金額
  const jump = (a, kind = 'note') => { if (a.y === 0) a.vy = -120; if (a.isCat) a.act = null; if (a.state !== 'walk') { a.state = 'idle'; a.pose = 'stand'; a.timer = 1.4; a.sideT = 0 } say(a, kind, 1.5, 0.36) }
  const perform = (a, act, secs) => { a.state = 'act'; a.pose = 'stand'; a.sideT = 0; a.act = act; a.timer = secs; if (act.think) say(a, any(act.think), secs - 0.6, 0.5) }

  function buildGround () {
    const img = ART.stage
    if (!AW || !img) return
    // 茶席靠右；左邊不夠的部分重複鋪素的苔地（stage.png 的左段可以接）
    ground = cvs(AW, AH); const g = ground.getContext('2d'); g.imageSmoothingEnabled = false
    const x0 = AW - img.width + 2; const y0 = STAGE.head
    g.drawImage(img, x0, y0)
    for (let x = x0; x > 0;) { const w = Math.min(STAGE.plain, x); x -= w; g.drawImage(img, STAGE.plain - w, 0, w, img.height, x, y0, w, img.height) }
    // 苔地往下延伸（蓋過手機底部的橫條區），重複它自己最下面幾列
    for (let y = y0 + img.height; y < AH; y += STAGE.tile) g.drawImage(ground, 0, y0 + img.height - STAGE.tile, AW, STAGE.tile, 0, y, AW, STAGE.tile)
    stallX = (x0 + STAGE.stall) * PX
    const d = pixels(img, 0, img.height - 6, 60, 6); const s = [0, 0, 0]
    for (let k = 0; k < d.length; k += 4) { s[0] += d[k]; s[1] += d[k + 1]; s[2] += d[k + 2] }
    moss = s.map((v) => v / (d.length / 4))
  }
  function resize (w) {
    W = w; AW = Math.ceil(w / PX); AH = STAGE.head + (ART.stage?.height || 0) + STAGE.more
    for (const c of [canvas, buf, lit]) { c.width = AW; c.height = AH }
    actors.forEach((a) => { a.x = clamp(a.x, half(a) + 4, W - half(a) - 4); a.tx = clamp(a.tx, half(a) + 4, W - half(a) - 4) })
    buildGround()
  }

  function update (dt) {
    meetCool -= dt; teaCool -= dt; bonkCool -= dt
    // 球：滾、彈、慢下來，時間到就不見
    if (ball) { ball.vy += 420 * dt; ball.y = Math.min(0, ball.y + ball.vy * dt); if (ball.y === 0) ball.vy = Math.abs(ball.vy) > 40 ? -Math.abs(ball.vy) * 0.4 : 0; ball.x += ball.vx * dt; ball.vx *= 1 - 1.6 * dt; if (ball.x < 14 || ball.x > W - 70) { ball.vx = -ball.vx; ball.x = clamp(ball.x, 14, W - 70) } ball.life -= dt; if (ball.life <= 0) ball = null }
    actors.forEach((a) => {
      if (a.vy !== 0 || a.y < 0) { a.vy += 620 * dt; a.y += a.vy * dt; if (a.y >= 0) { a.y = 0; a.vy = 0 } }
      if (a.sideT > 0) a.sideT -= dt
      if (a.emote) { a.emote.t += dt; if (a.emote.t > a.emote.dur) a.emote = null }
      if (a.state === 'play') {
        if (!ball) { a.state = 'sit'; a.pose = 'sit'; a.sitSide = Math.random() < 0.4; a.timer = rnd(3, 5); a.moving = false; return }
        const gap = ball.x - a.x
        if (Math.abs(gap) > 13) { a.dir = gap > 0 ? 1 : -1; a.x += a.dir * 38 * dt; a.moving = true; a.walkT += dt; a.pose = 'walk' }
        else { a.moving = false; a.pose = 'paw'; if (Math.abs(ball.vx) < 10 && ball.y >= 0 && a.y === 0) { ball.vx = (Math.random() < 0.5 ? -1 : 1) * rnd(70, 120); ball.vy = -rnd(60, 110); a.vy = -80 } }
        return
      }
      if (a.state === 'walk') {
        const speed = (a.isCat ? 32 : 22) * (a.fast ? 1.9 : 1)
        a.x += a.dir * speed * dt; a.walkT += dt * (a.fast ? 1.9 : 1)
        if ((a.dir > 0 && a.x >= a.tx) || (a.dir < 0 && a.x <= a.tx)) {
          a.x = a.tx; a.walkT = 0; a.fast = false
          if (a.isCat) { const k = Math.random(); if (k < 0.5) perform(a, any(ACTS.cat.daily), rnd(5, 8)); else if (k < 0.66) { a.state = 'sit'; a.pose = 'sit'; a.sitSide = Math.random() < 0.4; a.timer = rnd(3, 6.5) } else if (k < 0.8) { a.state = 'sleep'; a.pose = 'sleep'; a.timer = rnd(6, 10); say(a, 'zzz', 5.5, 0.7) } else { a.state = 'idle'; a.pose = 'stand'; a.timer = rnd(0.6, 1.8) } }
          else if (a.want === 'bonk') {
            a.want = null; a.state = 'idle'; a.pose = 'stand'; a.dir = her.x > a.x ? 1 : -1; a.vy = -110; a.timer = 0.5     // 跳起來敲她的頭
            her.dir = -a.dir; her.sideT = 1.2; her.state = 'idle'; her.pose = 'stand'; her.act = null; her.vy = -70; say(her, 'anger', 2.4, 0.15)
            her.timer = 1.1; her.chase = a; a.runAway = true; say(a, 'note', 1.3, 0.35)
          }
          else if (a.want) { a.state = 'idle'; a.pose = 'stand'; a.dir = 1; a.sideT = 3.4; a.timer = 3.6; say(a, a.want, 2.8, 0.3); a.want = null }      // 在茶席前：面向茶席，喝一碗
          else { a.state = 'idle'; a.pose = 'stand'; a.timer = rnd(1.2, 3.6) }
        }
      } else {
        a.timer -= dt
        if (a.timer <= 0) {
          if (a.isCat) {
            a.act = null
            if (!ball && Math.random() < 0.2) { a.state = 'play'; ball = { x: clamp(a.x + a.dir * 34, 20, W - 90), y: -12, vx: a.dir * 60, vy: -40, life: rnd(8, 12) } }
            else { const p = Math.random() < 0.66 ? (Math.random() < 0.5 ? him : her) : null; goto(a, p ? p.x + (Math.random() < 0.5 ? -34 : 36) : rnd(30, W - 40)) }
          } else {
            const r = Math.random(); a.act = null
            if (a.chase) { const tg = a.chase; a.chase = null; a.fast = true; goto(a, tg.tx - Math.sign(tg.tx - a.x || 1) * 34); say(a, 'anger', 1.6) }
            else if (a.runAway) { a.runAway = false; a.fast = true; goto(a, her.x > W / 2 ? rnd(30, W * 0.3) : rnd(W * 0.55, W - 104)); say(a, 'sweat', 1.6, 0.2) }
            else if (a === him && bonkCool <= 0 && r < 0.4 && her.state !== 'walk' && her.y === 0 && !her.want) { bonkCool = rnd(40, 70); a.want = 'bonk'; goto(a, clamp(her.x + (her.x > W / 2 ? -30 : 30), 30, W - 104)) }
            else if (teaCool <= 0 && r < 0.45) { teaCool = rnd(20, 34); goto(a, stallX - 16 - (a === her ? 0 : 12)); a.want = Math.random() < 0.6 ? 'matcha' : 'dango' }
            else if (r < 0.72) perform(a, any(ACTS[a.kind][Math.random() < OVER_ODDS[mood] ? 'over' : 'daily']), rnd(4.5, 7))
            else goto(a, rnd(30, W - 104))
          }
        }
      }
    })
    // 兩個人走近了：停下來面對面
    const d = Math.abs(him.x - her.x)
    if (meetCool <= 0 && d < 66 && d > 54 && him.y === 0 && her.y === 0 && !him.want && !her.want && !her.chase && !him.runAway && !him.act && !her.act) {
      meetCool = 16; [him, her].forEach((a) => { a.state = 'idle'; a.pose = 'stand'; a.timer = 2.8; a.walkT = 0; a.sideT = 2.8 })
      him.dir = her.x > him.x ? 1 : -1; her.dir = -him.dir; say(her, 'heart', 2.1); say(him, 'note', 1.9, 0.5)
    }
    if (cat.state === 'sit' && !cat.emote && Math.random() < dt * 0.1 && (Math.abs(cat.x - him.x) < 50 || Math.abs(cat.x - her.x) < 50)) say(cat, 'heart', 1.7)
    coins = coins.filter((k) => {
      k.t += dt
      if (k.landed) return k.t < 0.36
      k.vy += 980 * dt; k.x += k.vx * dt; k.y += k.vy * dt
      if (k.vy > 0 && k.y >= foot + k.deep) { k.y = foot + k.deep; k.landed = true; k.t = 0 }
      return true
    })
  }

  /** 現在是哪一格動作（走路時看走到第幾步），以及這一拍有沒有吸氣。 */
  const frameOf = (a, t) => {
    const { play, beat } = a.act || {}
    if (a.isCat) {
      const breathe = Math.floor(t * 0.9 + a.ph) % 2 === 1
      if (play) return play.length > 1 ? [play[Math.floor(t / beat) % play.length], false] : [play[0], breathe]      // 自己會動的不再加呼吸，細的地方（閉著的眼睛）才不會被切壞
      if (a.pose === 'sleep') return ['sleep', false]
      if (a.pose === 'sit') return [a.sitSide ? 'sitSide' : 'sitFront', breathe]
      if (a.state === 'walk' || a.moving) return [`walk${(Math.floor(a.walkT * 8) % 4) + 1}`, false]
      if (a.pose === 'paw') return ['paw', false]
      return [Math.floor(t * 0.6 + a.ph) % 2 ? 'standTailUp' : 'standSide', false]
    }
    if (a.y < 0) return ['joy', false]
    if (a.state === 'walk') return [`walk${(Math.floor(a.walkT * 6.5) % 4) + 1}`, false]
    const breathe = Math.floor(t * 1.1 + a.ph) % 2 === 1
    return [play ? play[0] : a.sideT > 0 ? 'side' : 'front', breathe]
  }

  function draw (t, sky, wash = { ground: 0.16, chars: 0.06 }) {
    if (!AW || !ground) return
    const night = sky ? sky.night : 0
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, AW, AH); ctx.drawImage(ground, 0, 0)
    // 人物、對話框與金幣
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.imageSmoothingEnabled = false; bx.clearRect(0, 0, AW, AH)
    const heads = []; const shadows = []
    ;[...actors].sort((a, b) => (a.isCat ? 1 : 0) - (b.isCat ? 1 : 0)).forEach((a) => {
      const [name, breathe] = frameOf(a, t); const s = sprite(a.kind, name); if (!s) return
      const fy = A(foot)
      // 影子（三列、往右一格：光從左上來），等地面褪完色再疊上去
      const sw = Math.round((SHADE[name] || SHADE[a.kind]) * (1 + a.y / 160)); const sx = A(a.x) + 1; shadows.push([sx - sw, fy, sw * 2], [sx - sw + 1, fy + 1, sw * 2 - 2], [sx - sw + 3, fy + 2, sw * 2 - 6])
      const x0 = A(a.x) - (a.dir > 0 ? s.ox : s.w - 1 - s.ox); const y0 = A(foot + a.y) - s.oy
      const img = a.dir > 0 ? s.r : s.l
      if (breathe) {
        const keep = KEEP[name] || KEEP[a.kind]; const cut = s.h - keep
        bx.drawImage(img, 0, cut, s.w, keep, x0, y0 + cut, s.w, keep); bx.drawImage(img, 0, 0, s.w, cut, x0, y0 + 1, s.w, cut)
      } else bx.drawImage(img, x0, y0)
      heads.push([a, y0, x0, s])
    })
    if (ball && !(ball.life < 1 && Math.floor(ball.life * 12) % 2)) {
      const x = A(ball.x); const y = A(foot + ball.y) - 5
      bx.fillStyle = '#8a3a30'; bx.fillRect(x, y - 1, 4, 6); bx.fillRect(x - 1, y, 6, 4)
      bx.fillStyle = '#e86a5c'; bx.fillRect(x, y, 4, 4); bx.fillStyle = '#f4a39a'; bx.fillRect(x, y, 2, 1); bx.fillStyle = '#c44a3e'; bx.fillRect(x + 1, y + 2, 3, 1)
      shadows.push([x - 1, A(foot) + 1, 6])
    }
    coins.forEach((k) => {
      if (k.landed) { stamp(bx, GLINT[Math.min(3, Math.floor(k.t / 0.09))], A(k.x), A(k.y)); return }
      const [side, flip] = SPIN[Math.floor(k.t / 0.07) % SPIN.length]; stamp(bx, COIN[side], A(k.x), A(k.y), flip)
    })
    const said = []                                              // 這一格已經畫了哪些對話框（左緣，格）
    heads.forEach(([a, y0, x0, s]) => {
      if (!a.emote || a.emote.t < 0) return
      const b = ART[`bubble-${a.emote.kind}`]; if (!b) return
      const pop = a.emote.t < 0.1 ? 1 : 0
      if (a.isCat) {
        // 貓的對話框要指向臉那一側，剛好在人臉的高度：有人在那裡就先不畫，不要蓋住臉
        const hx = a.pose === 'sleep' ? x0 + (a.dir > 0 ? s.w - 8 : 4) : A(a.x) + a.dir * 5
        if ([him, her].some((p) => p.x > hx * PX - 16 && p.x < (hx + b.width) * PX + 14)) return
        if (said.some((x) => Math.abs(x - hx + 1) < b.width)) return          // 也不要疊在別人的對話框上
        bx.drawImage(b, hx - 1, Math.max(0, y0 - b.height + 2 - pop)); return
      }
      // 人的對話框放在頭的右上側，只比頭高一點點，才不會蓋到舞台上面的金額；右邊站著另一個人就改放左上側
      // （尾巴反過來），兩邊都不行就不畫
      const near = (dir) => [him, her].some((p) => p !== a && (p.x - a.x) * dir > 0 && (p.x - a.x) * dir < (BESIDE.x + b.width + 10) * PX)
      const hx = A(a.x); const right = !near(1)
      if (!right && (near(-1) || hx < BESIDE.x + b.width)) return
      const x = right ? hx + BESIDE.x : hx - BESIDE.x - b.width + 1; said.push(x)
      bx.drawImage(right ? b : mirrored(b), x, Math.max(0, y0 - b.height + BESIDE.y - pop))
    })

    if (!sky) { ctx.fillStyle = SHADOW; shadows.forEach(([x, y, n]) => ctx.fillRect(x, y, n, 1)); ctx.drawImage(buf, 0, 0); return }
    const tintC = mixc([255, 255, 255], sky.tint, 0.78); const tint = css(tintC); const veil = veilOf(sky); const w = (v) => lerp(v, 1, 0.36 * night)
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tint; ctx.fillRect(0, 0, AW, AH)
    // 苔地去一點綠（樣張的草是橄欖米色），再往紙色褪
    ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(128,128,128,${MOSS_GREY})`; ctx.fillRect(0, 0, AW, AH)
    ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = css(veil, w(wash.ground)); ctx.fillRect(0, 0, AW, AH)
    ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(ground, 0, 0); ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = css(mulc([40, 60, 34], tintC), SHADOW_A * (1 - 0.5 * night)); shadows.forEach(([x, y, n]) => ctx.fillRect(x, y, n, 1))
    const mt = mulc(moss, tintC); const my = (mt[0] + mt[1] + mt[2]) / 3
    fog = css(veil); mossNow = css(mixc(mixc(mt, [my, my, my], MOSS_GREY), veil, w(wash.ground)))
    lx.setTransform(1, 0, 0, 1, 0, 0); lx.imageSmoothingEnabled = false; lx.globalCompositeOperation = 'source-over'; lx.clearRect(0, 0, AW, AH); lx.drawImage(buf, 0, 0)
    // 人物晚上少染一點夜色、也幾乎不褪，臉才有血色（地面照染、照褪）
    lx.globalCompositeOperation = 'multiply'; lx.fillStyle = css(mixc([255, 255, 255], sky.tint, lerp(0.78, 0.4, night))); lx.fillRect(0, 0, AW, AH)
    lx.globalCompositeOperation = 'source-atop'; lx.fillStyle = css(veil, lerp(wash.chars, 0.08, night)); lx.fillRect(0, 0, AW, AH)
    lx.globalCompositeOperation = 'destination-in'; lx.drawImage(buf, 0, 0); lx.globalCompositeOperation = 'source-over'
    ctx.drawImage(lit, 0, 0)
  }
  const hit = (x, y) => { let best = null; actors.forEach((a) => { const hgt = a.isCat ? 44 : 72; if (Math.abs(x - a.x) < half(a) && y > foot - hgt && y < foot + 10 && (!best || Math.abs(x - a.x) < Math.abs(x - best.x))) best = a }); return best }
  const setMood = (m) => { mood = m in OVER_ODDS ? m : 'ok' }
  // 記一筆成功：跳起來，8 枚金幣往兩邊灑開（最高只到頭頂，不蓋到上面的金額），落地後舉著一枚；貓醒著的話，坐著舉起手（招財）
  const burst = (who = him) => {
    who.want = null; jump(who, 'coin'); perform(who, ACTS[who.kind].spend, 2.6)
    for (let i = 0; i < 8; i++) coins.push({ x: who.x, y: foot - 50, vx: (i - 3.5) * 27 + rnd(-8, 8), vy: rnd(-205, -130), t: rnd(0, 0.42), deep: rnd(-6, 5), landed: false })
    if (['sit', 'idle', 'act'].includes(cat.state)) perform(cat, ACTS.cat.spend, 2.4)
  }
  return { resize, update, draw, hit, jump, setMood, burst, him, her, cat, get foot () { return foot }, get head () { return STAGE.head * PX }, get fog () { return fog }, get moss () { return mossNow || (Array.isArray(moss) ? css(moss) : '') } }
}

export { PX, loadArt, makeWorld, makeStage }
