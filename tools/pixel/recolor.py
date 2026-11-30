"""4.0「京都・秋」：把 src/index.css 的配色換成和色、清水的容器換成玻璃球、加上像素風景的樣式。只跑一次。
用法：python3 tools/pixel/recolor.py
"""
import re
from pathlib import Path

p = Path(__file__).resolve().parents[2] / 'src' / 'index.css'
t = p.read_text(encoding='utf-8')

hx = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
hs = lambda c: '#%02X%02X%02X' % tuple(round(v) for v in c)
mix = lambda a, b, k: tuple(a[i] + (b[i] - a[i]) * k for i in range(3))
WHITE = hx('#FFFDF8'); INK = hx('#2B2622')
STEPS = [(50, WHITE, 0.92), (100, WHITE, 0.83), (200, WHITE, 0.66), (300, WHITE, 0.46), (400, WHITE, 0.24), (500, None, 0), (600, INK, 0.16), (700, INK, 0.32), (800, INK, 0.48), (900, INK, 0.63), (950, INK, 0.78)]


def scale(base):
    b = hx(base)
    return {n: hs(b if to is None else mix(b, to, k)) for n, to, k in STEPS}


SLATE = dict(zip([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950], ['#FBF7F0', '#F3EDE3', '#E7DFD3', '#D3C9BB', '#A69C90', '#8A8076', '#6E655C', '#534B44', '#3A332D', '#2B2622', '#1C1916']))
PAL = [
    ('slate', '墨（暖墨色：字、細線、灰階）', SLATE), ('gray', None, SLATE),
    ('rose', '紅梅（另一半）', scale('#D58A90')),
    ('red', '朱（超支、警示、刪除）', scale('#C4543D')),
    ('emerald', '抹茶（彈性支出、「還夠用」）', scale('#86A552')),
    ('blue', '藍（我）', scale('#5B7BA8')),
    ('amber', '山吹（年度支出、今天）', scale('#D2A03F')),
    ('indigo', '藍鼠（固定支出）', scale('#6C7EA0')),
    ('orange', '柿（吃緊）', scale('#D0703A')),
    ('cyan', '水淺蔥', scale('#6FA3A4')),
    ('violet', '藤（AI 建議）', scale('#8C7BA6')),
]
block = []
for name, label, sc in PAL:
    if label: block.append(f'  /* {name}＝{label} */')
    items = list(sc.items())
    for i in range(0, 11, 3):
        block.append('  ' + ' '.join(f'--color-{name}-{n}: {c};' for n, c in items[i:i + 3]))
    block.append('')
a = t.index('  /* slate＝墨與鼠'); b = t.index('  /* 字體：')
t = t[:a] + '\n'.join(block) + '\n' + t[b:]

# 檔頭說明
a = t.index('/* ════'); b = t.index('@theme {')
t = t[:a] + """/* ════════════════════════════════════════════════════════════════════════
   4.0「京都・秋」設計系統 —— 很淡的像素京都秋景，前面是真實材質的記帳物件
   · 背景：生成（和紙）的暖白；上面是刷得很淡的像素風景（清水寺、三重塔、紅葉、奈良的鹿），
     只在頁首下面那一段清楚，往下很快留白。畫面最下面是像素舞台：兩個人、貓、抹茶茶席。
     風景與舞台由 src/components/pixelScene.jsx 畫（引擎在 src/lib/pixelWorld.js，由 tools/pixel/ 產生）。
   · 卡片是暖白的玻璃，靠邊緣表現質感：左上一道白色高光、右下一道金邊、帶茶色的影子。
     卡片本身不做後方模糊（後面的風景會動，每格重算模糊很吃效能；留白讓卡片後面已經接近白紙）；
     浮在內容上面的介面（頁首按鈕、底部導覽、抽屜）才是真的玻璃（backdrop-filter）。
   · 漆黑描金的按鈕；大數字是暖墨色，沒有金光。
   · 裝水的容器是透明的玻璃球：水面是一片橢圓、上淡下濃、球底聚光、桌面上有帶顏色的影子。
   · 顏色是一套和色：生成、墨、金；抹茶、藍、藍鼠、山吹、柿、朱、紅梅。
   ════════════════════════════════════════════════════════════════════════ */

""" + t[b:]


def sub(old, new, n=1):
    global t
    assert t.count(old) == n, (t.count(old), old[:80])
    t = t.replace(old, new)


# 暖墨色：所有半透明的墨與影子
t = t.replace('36, 34, 31', '58, 46, 38')
sub('--ink: #24221F;                          /* 墨 */', '--ink: #2B2622;                          /* 墨 */')
sub('--paper-1: #F2F0EB;', '--paper-1: #FBF6EC;')
sub('--paper-2: #E7E4DD;', '--paper-2: #F2E9DA;')
sub('--au-base: #EDEAE4;', '--au-base: #F6F0E4;')
sub('--gold: #B08A3E;', '--gold: #C0963F;')
sub('--gold-ink: #F3E0AC;', '--gold-ink: #F6E3B0;')

# 背景
a = t.index('/* ════════════════════════════════════════════════════════════════════════\n   背景：宣紙的白'); b = t.index('/* 舊名稱沿用 */')
t = t[:a] + """/* ════════════════════════════════════════════════════════════════════════
   背景：生成（和紙）的暖白與纖維；像素風景畫在上面（.px-world），最下面是像素舞台（.px-dock）
   ════════════════════════════════════════════════════════════════════════ */
.aurora {
  position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none;
  background: linear-gradient(180deg, var(--paper-1), var(--paper-2));
}
.px-world { position: absolute; inset: 0; z-index: 1; overflow: hidden; pointer-events: none; }
/* 和紙的纖維感蓋在風景上面，也避免漸層出現色階 */
.px-world::after, .aurora::after {
  content: ''; position: absolute; inset: 0; opacity: 0.36; pointer-events: none;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .44  0 0 0 0 .36  0 0 0 0 .28  0 0 0 .09 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
}
.px-canvas { display: block; position: absolute; left: 0; top: 0; image-rendering: crisp-edges; image-rendering: pixelated; }
/* 舞台：在內容上面、導覽列下面；本身不攔觸控。上方一段和苔地同色的霧，內容捲到人物後面之前就淡掉 */
.px-dock { position: absolute; left: 0; right: 0; z-index: 30; height: 184px; pointer-events: none; bottom: calc(max(12px, env(safe-area-inset-bottom, 0px) - 10px) - 12px); transition: opacity 0.3s ease; }
.px-dock[data-on="false"] { opacity: 0; }
.px-dock::before { content: ''; position: absolute; left: 0; right: 0; top: -34px; height: 112px; background: linear-gradient(to bottom, transparent 0%, color-mix(in srgb, var(--fog, #E6EEDC) 70%, transparent) 26%, var(--fog, #E6EEDC) 52%); }
.px-dock::after { content: ''; position: absolute; left: 0; right: 0; top: 100%; height: 60px; background: var(--fog, #E6EEDC); }
.px-dock canvas { top: 0; }

""" + t[b:]

# 白玻璃卡：暖白、不透明一點（後面不做模糊）
sub("""      linear-gradient(162deg, rgba(255, 255, 255, 0.78) 0%, rgba(255, 255, 255, 0.54) 42%, rgba(255, 255, 255, 0.46) 70%, rgba(255, 255, 255, 0.58) 100%);""",
    """      linear-gradient(162deg, rgba(255, 253, 249, 0.92) 0%, rgba(255, 252, 246, 0.8) 42%, rgba(255, 251, 244, 0.75) 70%, rgba(255, 252, 247, 0.84) 100%);""")
sub("rgba(176, 138, 62, 0.2) 76%, rgba(176, 138, 62, 0.72) 100%);", "rgba(192, 150, 63, 0.22) 76%, rgba(192, 150, 63, 0.78) 100%);")
sub("background: linear-gradient(180deg, rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.46));", "background: linear-gradient(180deg, rgba(255, 253, 249, 0.78), rgba(255, 251, 244, 0.54));")

# 上色的玻璃
a = t.index('  .tint-blue    {'); b = t.index('\n\n', a)
t = t[:a] + """  .tint-blue    { --tint: rgba(91, 123, 168, 0.13); }
  .tint-rose    { --tint: rgba(213, 138, 144, 0.14); }
  .tint-emerald { --tint: rgba(134, 165, 82, 0.13); }
  .tint-indigo  { --tint: rgba(108, 126, 160, 0.13); }
  .tint-amber   { --tint: rgba(210, 160, 63, 0.14); }
  .tint-orange  { --tint: rgba(208, 112, 58, 0.12); }
  .tint-red     { --tint: rgba(196, 84, 61, 0.12); }""" + t[b:]

# 漆黑描金
t = t.replace('#45423E 0%, #2C2A27 55%, #1F1D1B 100%', '#4A433D 0%, #2E2925 55%, #1D1A17 100%')
t = t.replace('#45423E 0%, #2C2A27 60%, #1F1D1B 100%', '#4A433D 0%, #2E2925 60%, #1D1A17 100%')
t = t.replace('rgba(31, 29, 27,', 'rgba(29, 26, 23,')
t = t.replace('rgba(69, 66, 62, 0.92)', 'rgba(74, 67, 61, 0.94)')

# 小籤（選中的彩色版）
def rgb(h): r, g, b = hx(h); return f'{r}, {g}, {b}'
S = {k: sc for k, _, sc in PAL}
for name in ('blue', 'rose', 'emerald', 'indigo', 'amber', 'violet'):
    sc = S[name]; d = rgb(sc[600])
    t = re.sub(r'  \.chip\.on-' + name + r' \{[^\n]*\}', f'  .chip.on-{name} {{ color: var(--color-{name}-800); background: linear-gradient(180deg, {sc[50]}, {sc[200]}); box-shadow: inset 0 1px 0 0 #fff, 0 0 0 0.5px rgba({d}, 0.55), 0 5px 12px -6px rgba({d}, 0.5); }}', t)
# 小標籤
for name in ('blue', 'rose', 'indigo', 'emerald', 'amber', 'red'):
    t = re.sub(r'  \.tag-' + name + r' \{[^\n]*\}', f'  .tag-{name} {{ color: var(--color-{name}-800); background: rgba({rgb(S[name][500])}, 0.24); }}', t)
t = t.replace('  .tag-slate {', '  .tag-orange { color: var(--color-orange-800); background: rgba(208, 112, 58, 0.22); }\n  .tag-slate {')
# 圖示球
for name in ('emerald', 'indigo', 'amber', 'blue', 'rose', 'red', 'cyan'):
    sc = S[name]; d = rgb(sc[600])
    t = re.sub(r'  \.orb-' + name + r' +\{[^\n]*\}', f'  .orb-{name} {{ color: var(--color-{name}-700); background: linear-gradient(150deg, {sc[50]} 0%, {sc[200]} 100%); --orb-edge: rgba({d}, 0.42); --orb-shadow: rgba({d}, 0.55); }}', t)
t = re.sub(r"  \.orb-slate +\{[^\n]*\}", "  .orb-slate   { color: var(--color-slate-600); background: linear-gradient(150deg, #FFFDF8 0%, #E7DFD3 100%); }", t)
t = re.sub(r"  \.orb-me +\{[^\n]*\}", "  .orb-me  { color: #fff; background: linear-gradient(150deg, #B4C6E0 0%, #5B7BA8 100%); --orb-edge: rgba(63, 90, 130, 0.55); --orb-shadow: rgba(79, 114, 162, 0.7); text-shadow: 0 1px 1px rgba(27, 37, 49, 0.3); }", t)
t = re.sub(r"  \.orb-her +\{[^\n]*\}", "  .orb-her { color: #fff; background: linear-gradient(150deg, #F0C9CB 0%, #D58A90 100%); --orb-edge: rgba(164, 90, 98, 0.55); --orb-shadow: rgba(164, 90, 98, 0.7); text-shadow: 0 1px 1px rgba(80, 32, 38, 0.3); }", t)
# 像素頭像：圓形、淡色底、白邊
t = t.replace("  /* ─── 液體試管", """  /* 像素頭像（人像球的新樣子） */
  .face { position: relative; flex-shrink: 0; display: block; overflow: hidden; border-radius: 50%; background: linear-gradient(160deg, color-mix(in srgb, var(--pc) 36%, #fff), color-mix(in srgb, var(--pc) 14%, #fff));
    box-shadow: 0 0 0 1.5px #FFFDF8, 0 0 0 2px rgba(58, 46, 38, 0.28), 0 5px 10px -5px rgba(58, 46, 38, 0.5); }
  .face-me { --pc: #5B7BA8; } .face-her { --pc: #D58A90; }

  /* ─── 液體試管""", 1)

# 色調：--a 淺、--b 深；--c、--cd 是玻璃球裡的水（上淡、下濃）
a = t.index('  .tone-emerald {'); b = t.index('\n\n', a)
TONES = [('emerald', '抹茶'), ('indigo', '藍鼠'), ('amber', '山吹'), ('blue', '藍'), ('rose', '紅梅'), ('red', '朱'), ('orange', '柿'), ('cyan', '水淺蔥')]
rows = []
for name, label in TONES:
    sc = S[name]
    rows.append(f"  .tone-{name:<8}{{ --a: {sc[300]}; --b: {sc[500]}; --c: {sc[400]}; --cd: {sc[600]}; --glow: rgba({rgb(sc[600])}, 0.4); }}    /* {label} */")
rows.append("  .tone-slate   { --a: #D3C9BB; --b: #A69C90; --c: #C4BAAD; --cd: #8A8076; --glow: rgba(110, 101, 92, 0.35); }   /* 鼠 */")
rows.append("  .tone-ink     { --a: #6E655C; --b: #2E2925; --c: #8A8076; --cd: #3A332D; --glow: rgba(43, 38, 34, 0.4); }      /* 墨 */")
t = t[:a] + '\n'.join(rows) + t[b:]

# 清水的容器 → 玻璃球
a = t.index('  /* ─── 液體（球與瓶子）：清水'); b = t.index('  /* 金繼：')
t = t[:a] + """  /* ─── 玻璃球：一顆透明的玻璃珠裡裝著水 ───────────────────────────────
     看得到的東西照真的來：水面是一片橢圓（從斜上方看）、前緣一道亮線、會微微晃；水上淡下濃；
     左上是光源的反光，光穿過水在球底聚成一塊亮，桌面上落下帶顏色的影子；水裡有幾顆往上升的氣泡。
     --p（0–1）是畫面上的水位，--cw 是那個高度的水面有多寬（由 Vessel 量好球的大小再算） */
  .orb { position: relative; flex-shrink: 0; border-radius: 50%; isolation: isolate; --p: 0; color: var(--ink); }
  .orb::before { content: ''; position: absolute; left: 9%; right: 9%; bottom: -9%; height: 20%; border-radius: 50%; z-index: -1; filter: blur(3.5px);
    background: radial-gradient(closest-side, color-mix(in srgb, var(--cd) 52%, rgba(58, 46, 38, 0.3)), rgba(58, 46, 38, 0)); }
  .orb-in { position: absolute; inset: 0; border-radius: 50%; overflow: hidden; transform: translateZ(0);
    background: radial-gradient(circle at 50% 42%, rgba(255, 255, 255, 0.36), rgba(255, 255, 255, 0.12) 62%, rgba(255, 255, 255, 0.42) 100%), linear-gradient(165deg, rgba(255, 255, 255, 0.6), rgba(255, 255, 255, 0.08) 62%); }
  .orb-liq { position: absolute; left: 0; right: 0; top: 0; height: 100%; transform: translateY(calc((1 - var(--p)) * 100%)); transition: transform 1.4s var(--spring-soft); will-change: transform;
    background: linear-gradient(180deg, color-mix(in srgb, var(--c) 42%, transparent) 0%, color-mix(in srgb, var(--cd) 76%, transparent) 100%) no-repeat; background-size: 100% calc(var(--p) * 100%); }
  @starting-style { .orb-liq { transform: translateY(100%); } }
  .orb-deep { position: absolute; left: 0; right: 0; top: 0; height: 13%; background: linear-gradient(180deg, color-mix(in srgb, var(--cd) 36%, transparent), transparent); }
  .orb-surf { position: absolute; left: 50%; top: 0; width: var(--cw, 0px); height: calc(var(--cw, 0px) * 0.17); margin: calc(var(--cw, 0px) * -0.085) 0 0 calc(var(--cw, 0px) * -0.5); border-radius: 50%;
    background: linear-gradient(180deg, color-mix(in srgb, var(--c) 32%, #fff) 0%, color-mix(in srgb, var(--c) 60%, #fff) 100%);
    box-shadow: inset 0 -1.6px 0.6px rgba(255, 255, 255, 0.95), inset 0 1.4px 1px color-mix(in srgb, var(--cd) 55%, transparent);
    transition: width 1.4s var(--spring-soft), height 1.4s var(--spring-soft), margin 1.4s var(--spring-soft); animation: slosh 5.6s ease-in-out infinite; }
  .orb .bubs { position: absolute; left: 0; right: 0; bottom: 0; height: calc(var(--p) * 100%); container-type: size; pointer-events: none; animation: fade-in 0.8s 1.2s backwards; }
  .orb .bub { position: absolute; bottom: -5px; left: var(--x, 50%); width: var(--s, 4px); height: var(--s, 4px); border-radius: 50%; opacity: 0;
    background: radial-gradient(circle at 35% 30%, #fff, rgba(255, 255, 255, 0.6) 55%, transparent 72%); animation: bub-rise var(--d, 4s) linear infinite; animation-delay: var(--dl, 0s); }
  .orb[data-low] .bubs, .orb[data-low] .orb-surf { display: none; }
  .orb-mark { position: absolute; left: 0; right: 0; height: 0; z-index: 1; pointer-events: none; border-top: 1.5px dashed rgba(43, 38, 34, 0.5); }
  .orb-glass { position: absolute; inset: 0; border-radius: 50%; pointer-events: none; z-index: 2;
    background:
      radial-gradient(34% 24% at 30% 19%, rgba(255, 255, 255, 0.96) 0%, rgba(255, 255, 255, 0.5) 46%, rgba(255, 255, 255, 0) 100%),
      radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0) 60%, rgba(255, 255, 255, 0.24) 84%, rgba(255, 255, 255, 0.7) 96%, rgba(255, 255, 255, 0.3) 100%),
      radial-gradient(56% 40% at 63% 82%, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.16) 52%, rgba(255, 255, 255, 0) 100%);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.92), inset 0 -10px 14px -10px rgba(58, 46, 38, 0.3), inset 0 8px 10px -9px rgba(58, 46, 38, 0.14), 0 0 0 0.5px rgba(58, 46, 38, 0.4), 0 12px 20px -12px rgba(58, 46, 38, 0.38); }
  .orb-glass::after { content: ''; position: absolute; left: 19%; top: 12%; width: 14%; height: 7.5%; border-radius: 50%; background: #fff; transform: rotate(-36deg); }
  .orb-label { position: absolute; inset: 0 0 12% 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; text-shadow: 0 1px 8px rgba(255, 255, 255, 0.95), 0 0 2px rgba(255, 255, 255, 0.95), 0 0 12px rgba(255, 255, 255, 0.7); }

""" + t[b:]
sub("@keyframes vein-draw { to { stroke-dashoffset: 0; } }", "@keyframes vein-draw { to { stroke-dashoffset: 0; } }\n@keyframes slosh { 0%, 100% { transform: rotate(-1.3deg); } 50% { transform: rotate(1.3deg) scaleY(0.88); } }")
sub("  .liq-wave, .bub { animation: none !important; }", "  .orb-surf, .bub { animation: none !important; }")
sub("  .liq, .tube-fill, .tabbar-thumb, .seg-thumb { transition-duration: 0.01s !important; }", "  .orb-liq, .orb-surf, .tube-fill, .tabbar-thumb, .seg-thumb { transition-duration: 0.01s !important; }")
sub("  .topbar-fade, .bottom-fade { background: var(--au-base); }", "  .topbar-fade { background: var(--au-base); }")
# 金額的墨、金繼的線
sub("linear-gradient(180deg, #3A3733 8%, #24221F 92%)", "linear-gradient(180deg, #453C35 8%, #2B2622 92%)")
t = t.replace('rgba(176, 138, 62, 0.45)', 'rgba(192, 150, 63, 0.45)')
# ＋號：漆器口緣的一圈金線
sub("  .fab svg { position: relative; z-index: 1; }", "  .fab svg { position: relative; z-index: 1; }\n  .fab.lacquer::before { content: ''; position: absolute; inset: 4.5px; border-radius: 50%; border: 1px solid rgba(246, 227, 176, 0.34); pointer-events: none; }")
# 月曆的熱度：抹茶與山吹
t = t.replace('rgba(111, 143, 124, calc', 'rgba(134, 165, 82, calc').replace('rgba(176, 138, 62, calc', 'rgba(210, 160, 63, calc')
# 剩餘 <10% 的呼吸光（朱）
t = t.replace('rgba(176, 82, 74,', 'rgba(196, 84, 61,')
# 搜尋命中、選取
t = t.replace('rgba(203, 172, 98, 0.5)', 'rgba(210, 160, 63, 0.42)').replace('::selection { background: rgba(95, 127, 163, 0.3); }', '::selection { background: rgba(91, 123, 168, 0.3); }')
t = t.replace('box-shadow: inset 0 0 0 1.5px var(--color-blue-500), 0 0 0 4px rgba(95, 127, 163, 0.24)', 'box-shadow: inset 0 0 0 1.5px var(--color-blue-500), 0 0 0 4px rgba(91, 123, 168, 0.24)')
p.write_text(t, encoding='utf-8')
left = [s for s in ('liq-wave', '.vessel', 'bottom-fade {', '#24221F', '#B08A3E', '#F3E0AC') if s in t]
print('ok', len(t), 'leftover:', left)
