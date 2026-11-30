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
