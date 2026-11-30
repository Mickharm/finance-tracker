"""舞台加上日常活動：貓玩球（一陣子球就不見）、看手機股票、數鈔票、男生偶爾輕敲女生的頭（她生氣追他）。
用法：python3 tools/pixel/acts.py && node tools/pixel/build.cjs   （只跑一次）
"""
from pathlib import Path

p = Path(__file__).resolve().parent / 'stage.js'
t = p.read_text(encoding='utf-8')


def sub(old, new):
    global t
    assert t.count(old) == 1, (t.count(old), old[:80])
    t = t.replace(old, new)


sub("// 自己逛、停下來發呆（正面）；走路與面對面時是側身，看得出往哪邊；兩個人走近會互看；",
    "// 自己逛、停下來發呆；走路與面對面時身體轉向（頭一律正面）；兩個人走近會互看；\n"
    "// 發呆時會看一下手機的股票、數數鈔票；男生偶爾輕敲女生的頭，她生氣追他跑；貓偶爾玩球，玩一陣子球就不見；")
sub("let meetCool = 4; let teaCool = 9; let coins = [];", "let meetCool = 4; let teaCool = 9; let bonkCool = 22; let ball = null; let coins = [];")
# 速度：被追的時候跑快一點
sub("        const speed = a.isCat ? 32 : 22;", "        const speed = (a.isCat ? 32 : 22) * (a.fast ? 1.9 : 1);")
sub("          a.x = a.tx; a.walkT = 0;\n", "          a.x = a.tx; a.walkT = 0; a.fast = false;\n")
# 走到目的地：敲頭
sub("          else if (a.want) {", """          else if (a.want === 'bonk') {
            a.want = null; a.state = 'idle'; a.pose = 'stand'; a.dir = her.x > a.x ? 1 : -1; a.vy = -110; a.timer = 0.5;     // 跳起來輕敲一下
            her.dir = -a.dir; her.sideT = 1.2; her.state = 'idle'; her.pose = 'stand'; her.vy = -70; say(her, 'anger', 2.4, 0.15);
            her.timer = 1.1; her.chase = a; a.runAway = true; say(a, 'note', 1.3, 0.35);
          }
          else if (a.want) {""")
# 貓玩球
sub("      if (a.state === 'walk') {", """      if (a.state === 'play') {
        if (!ball) { a.state = 'sit'; a.pose = 'sit'; a.timer = rnd(3, 5); a.moving = false; return; }
        const gap = ball.x - a.x;
        if (Math.abs(gap) > 13) { a.dir = gap > 0 ? 1 : -1; a.x += a.dir * 38 * dt; a.moving = true; a.walkT += dt; a.pose = 'walk'; }
        else { a.moving = false; a.pose = 'stand'; if (Math.abs(ball.vx) < 10 && ball.y >= 0 && a.y === 0) { ball.vx = (Math.random() < 0.5 ? -1 : 1) * rnd(70, 120); ball.vy = -rnd(60, 110); a.vy = -80; } }
        return;
      }
      if (a.state === 'walk') {""")
# 選下一件事
sub("""          if (a.isCat) { const p = Math.random() < 0.66 ? (Math.random() < 0.5 ? him : her) : null; goto(a, p ? p.x + (Math.random() < 0.5 ? -34 : 36) : rnd(30, W - 40)); }
          else if (teaCool <= 0 && Math.random() < 0.5) { teaCool = rnd(20, 34); goto(a, stallX - 40 - (a === her ? 0 : 6)); a.want = Math.random() < 0.6 ? 'matcha' : 'dango'; }
          else goto(a, rnd(30, W - 104));""",
    """          if (a.isCat) {
            if (!ball && Math.random() < 0.3) { a.state = 'play'; ball = { x: clamp(a.x + a.dir * 34, 20, W - 90), y: -12, vx: a.dir * 60, vy: -40, life: rnd(8, 12) }; }
            else { const p = Math.random() < 0.66 ? (Math.random() < 0.5 ? him : her) : null; goto(a, p ? p.x + (Math.random() < 0.5 ? -34 : 36) : rnd(30, W - 40)); }
          } else {
            const r = Math.random(); a.act = null;
            if (a.chase) { const tg = a.chase; a.chase = null; a.fast = true; goto(a, tg.tx - Math.sign(tg.tx - a.x || 1) * 34); say(a, 'anger', 1.6); }
            else if (a.runAway) { a.runAway = false; a.fast = true; goto(a, her.x > W / 2 ? rnd(30, W * 0.3) : rnd(W * 0.55, W - 104)); say(a, 'sweat', 1.6, 0.2); }
            else if (a === him && bonkCool <= 0 && r < 0.3 && her.state !== 'walk' && her.y === 0 && !her.want) { bonkCool = rnd(40, 70); a.want = 'bonk'; goto(a, clamp(her.x + (her.x > W / 2 ? -30 : 30), 30, W - 104)); }
            else if (teaCool <= 0 && r < 0.45) { teaCool = rnd(20, 34); goto(a, stallX - 40 - (a === her ? 0 : 6)); a.want = Math.random() < 0.6 ? 'matcha' : 'dango'; }
            else if (r < 0.72) { a.state = 'act'; a.pose = 'stand'; a.sideT = 0; a.act = Math.random() < 0.55 ? 'phone' : 'cash'; a.timer = rnd(4.5, 7); say(a, a.act === 'phone' ? 'stock' : 'cash', a.timer - 0.6, 0.5); }
            else goto(a, rnd(30, W - 104));
          }""")
sub("    meetCool -= dt; teaCool -= dt;", """    meetCool -= dt; teaCool -= dt; bonkCool -= dt;
    // 球：會滾、會彈、慢慢停下；時間到就不見
    if (ball) { ball.vy += 420 * dt; ball.y = Math.min(0, ball.y + ball.vy * dt); if (ball.y === 0) ball.vy = Math.abs(ball.vy) > 40 ? -Math.abs(ball.vy) * 0.4 : 0; ball.x += ball.vx * dt; ball.vx *= 1 - 1.6 * dt; if (ball.x < 14 || ball.x > W - 70) { ball.vx = -ball.vx; ball.x = clamp(ball.x, 14, W - 70); } ball.life -= dt; if (ball.life <= 0) ball = null; }""")
sub("if (meetCool <= 0 && d < 66 && d > 54 && him.y === 0 && her.y === 0 && !him.want && !her.want) {",
    "if (meetCool <= 0 && d < 66 && d > 54 && him.y === 0 && her.y === 0 && !him.want && !her.want && !her.chase && !him.runAway && !him.act && !her.act) {")
# 走路動畫：貓追球時也要動腳
sub("      else if (a.state === 'walk') { st.pose = 'walk'; st.frame = Math.floor(a.walkT * 11) % 8; st.blink = false; }",
    "      else if (a.state === 'walk' || a.moving) { st.pose = 'walk'; st.frame = Math.floor(a.walkT * 11) % 8; st.blink = false; }")
sub("    else { st.frame = Math.floor(t * 1.1 + a.ph) % 2; }", "    else { st.frame = Math.floor(t * 1.1 + a.ph) % 2; st.side = a.sideT > 0; }")
# 畫：手上的手機、鈔票，地上的球
sub("      heads.push([a, y0]);\n", """      heads.push([a, y0]);
      if (a.act && a.y === 0) {
        const hx = A(a.x) + (a.dir > 0 ? 1 : -4); const hy = A(fy) - 17;
        if (a.act === 'phone') { bx.fillStyle = '#2a2a30'; bx.fillRect(hx, hy, 3, 5); bx.fillStyle = Math.floor(t * 2) % 2 ? '#a8e0a0' : '#9fd3ff'; bx.fillRect(hx + 1, hy + 1, 1, 3); }
        else { const fl = Math.floor(t * 4) % 2; bx.fillStyle = '#5f9a52'; bx.fillRect(hx - 1, hy + 1 - fl, 5, 3); bx.fillStyle = '#8cc078'; bx.fillRect(hx - 1, hy + 2 - fl, 5, 1); }
      }
""")
sub("    coins.forEach((k) => {", """    if (ball && !(ball.life < 1 && Math.floor(ball.life * 12) % 2)) {
      const x = A(ball.x); const y = A(foot + 3 + ball.y) - 3;
      bx.fillStyle = '#8a3a30'; bx.fillRect(x, y - 1, 4, 6); bx.fillRect(x - 1, y, 6, 4);
      bx.fillStyle = '#e86a5c'; bx.fillRect(x, y, 4, 4); bx.fillStyle = '#f4a39a'; bx.fillRect(x, y, 2, 1); bx.fillStyle = '#c44a3e'; bx.fillRect(x + 1, y + 2, 3, 1);
      ctx.fillStyle = 'rgba(40, 60, 34, 0.22)'; ctx.fillRect(x - 1, A(foot + 3) + 1, 6, 1);
    }
    coins.forEach((k) => {""")
p.write_text(t, encoding='utf-8')
print('ok')
