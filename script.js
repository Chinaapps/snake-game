/* ============================================================
   贪吃蛇 Snake Game —— 游戏逻辑
   纯原生 JavaScript，无任何外部依赖
   功能：键盘 / 触屏操控、计分、localStorage 最高分、
        暂停 / 继续、撞墙 / 撞自身结束、重新开始、随分数加速
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- 常量配置 ---------------- */
  var GRID = 21;                 // 棋盘格数（21 × 21）
  var CELL = 30;                 // 每格逻辑像素
  var BOARD = GRID * CELL;       // 画布逻辑尺寸 630
  var BASE_INTERVAL = 160;       // 初始移动间隔 ms
  var MIN_INTERVAL = 70;         // 最快移动间隔 ms
  var SPEED_STEP = 12;           // 每升一级减少的间隔 ms
  var FOOD_PER_LEVEL = 5;        // 每吃 5 个食物升一级
  var SCORE_PER_FOOD = 10;       // 每个食物得分
  var MAX_CHEAT_LEN = 28;        // 开挂模式蛇身最大节数（防止整屏被蛇身糊满）
  var CHEAT_MIN_INTERVAL = 110;  // 开挂模式最快移动间隔，太快无法操作
  var MAX_SAFE_LEN = 8;          // 关闭开挂时蛇身收敛到的安全长度
  var BEST_KEY = 'snake-game-best-score';
  var MUTE_KEY = 'snake-game-muted';

  /* ---------------- DOM 引用 ---------------- */
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var scoreVal = document.getElementById('scoreVal');
  var bestVal = document.getElementById('bestVal');
  var levelVal = document.getElementById('levelVal');
  var overlay = document.getElementById('overlay');
  var overlayTitle = document.getElementById('overlayTitle');
  var overlayText = document.getElementById('overlayText');
  var overlayBtn = document.getElementById('overlayBtn');
  var pauseBtn = document.getElementById('pauseBtn');
  var iconPause = document.getElementById('iconPause');
  var iconPlay = document.getElementById('iconPlay');
  var muteBtn = document.getElementById('muteBtn');
  var iconSoundOn = document.getElementById('iconSoundOn');
  var iconSoundOff = document.getElementById('iconSoundOff');
  var dpad = document.getElementById('dpad');
  var cheatBtn = document.getElementById('cheatBtn');

  /* ---------------- 游戏状态 ---------------- */
  var state = 'ready';           // ready | running | paused | over
  var snake = [];                // 蛇身，snake[0] 为蛇头 {x, y}
  var dir = { x: 1, y: 0 };      // 当前移动方向
  var dirQueue = [];             // 待生效方向队列（防止一帧内 180° 掉头）
  var food = { x: 0, y: 0 };
  var score = 0;
  var best = loadBest();
  var level = 1;
  var foodEaten = 0;
  var interval = BASE_INTERVAL;
  var lastTick = 0;
  var rafId = 0;
  var muted = loadMuted();
  var audioCtx = null;
  var foodPulse = 0;

  /* ---------------- 开挂模式状态 ---------------- */
  var cheatMode = false;            // 是否开启开挂版
  var cheatFoods = new Map();       // 满屏红豆：数值键 idx = y*GRID+x -> 配色变体
  var cheatSprites = null;          // 预渲染红豆精灵（避免每帧创建渐变对象）

  /* ---------------- 画布高清适配 ---------------- */
  function setupCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = BOARD * dpr;
    canvas.height = BOARD * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------------- 本地存储 ---------------- */
  function loadBest() {
    try {
      return parseInt(localStorage.getItem(BEST_KEY), 10) || 0;
    } catch (e) {
      return 0;
    }
  }

  function saveBest(v) {
    try {
      localStorage.setItem(BEST_KEY, String(v));
    } catch (e) {
      /* 隐私模式等场景下静默失败 */
    }
  }

  function loadMuted() {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function saveMuted(v) {
    try {
      localStorage.setItem(MUTE_KEY, v ? '1' : '0');
    } catch (e) {
      /* ignore */
    }
  }

  /* ---------------- 音效（WebAudio 合成，无外部文件） ---------------- */
  function ensureAudio() {
    if (!audioCtx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      } catch (e) {
        audioCtx = null;
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
  }

  function beep(freq, duration, type, volume) {
    if (muted || !audioCtx) return;
    try {
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume || 0.07, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
      /* 音频失败不影响游戏 */
    }
  }

  function soundEat() {
    beep(660, 0.07, 'triangle', 0.08);
    setTimeout(function () { beep(880, 0.09, 'triangle', 0.07); }, 60);
  }

  function soundOver() {
    beep(320, 0.16, 'sawtooth', 0.06);
    setTimeout(function () { beep(220, 0.22, 'sawtooth', 0.06); }, 130);
    setTimeout(function () { beep(140, 0.3, 'sawtooth', 0.05); }, 280);
  }

  function soundStart() {
    beep(520, 0.08, 'triangle', 0.06);
    setTimeout(function () { beep(780, 0.1, 'triangle', 0.06); }, 80);
  }

  /* ---------------- 游戏初始化 / 重置 ---------------- */
  function resetGame() {
    var mid = Math.floor(GRID / 2);
    snake = [
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
      { x: mid - 3, y: mid }
    ];
    dir = { x: 1, y: 0 };
    dirQueue = [];
    score = 0;
    foodEaten = 0;
    level = 1;
    interval = BASE_INTERVAL;
    lastTick = 0;
    placeFood();
    updateHud();
    if (cheatMode) buildCheatFoods();
    draw(0);
  }

  function placeFood() {
    var occupied = {};
    for (var i = 0; i < snake.length; i++) {
      occupied[snake[i].x + ',' + snake[i].y] = true;
    }
    var free = [];
    for (var y = 0; y < GRID; y++) {
      for (var x = 0; x < GRID; x++) {
        if (!occupied[x + ',' + y]) free.push({ x: x, y: y });
      }
    }
    if (free.length === 0) {
      // 棋盘被填满（通关），按游戏结束处理
      food = { x: -1, y: -1 };
      gameOver(true);
      return;
    }
    food = free[Math.floor(Math.random() * free.length)];
  }

  /* ---------------- 状态切换 ---------------- */
  function startGame() {
    ensureAudio();
    resetGame();
    state = 'running';
    hideOverlay();
    updatePauseIcon();
    soundStart();
  }

  function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showOverlay('paused');
    updatePauseIcon();
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    lastTick = 0;
    hideOverlay();
    updatePauseIcon();
  }

  function togglePause() {
    if (state === 'running') pauseGame();
    else if (state === 'paused') resumeGame();
  }

  function gameOver(win) {
    state = 'over';
    var isNewBest = score > best;
    if (isNewBest) {
      best = score;
      saveBest(best);
    }
    updateHud();
    showOverlay('over', { win: !!win, isNewBest: isNewBest });
    updatePauseIcon();
    soundOver();
  }

  /* ---------------- 遮罩层 ---------------- */
  function showOverlay(type, extra) {
    overlay.classList.remove('hidden');
    if (type === 'ready') {
      overlayTitle.textContent = '准备好了吗？';
      overlayText.innerHTML = '方向键 / WASD 控制移动，空格暂停<br />手机可滑动屏幕或使用下方方向键';
      overlayBtn.textContent = '开始游戏';
    } else if (type === 'paused') {
      overlayTitle.textContent = '已暂停';
      overlayText.innerHTML = '休息一下，按 <kbd>空格</kbd> 或点击按钮继续';
      overlayBtn.textContent = '继续游戏';
    } else if (type === 'cheatOff') {
      overlayTitle.textContent = '已退出开挂';
      overlayText.innerHTML = '蛇已收拾好，按 <kbd>空格</kbd> 或点击按钮继续正常模式';
      overlayBtn.textContent = '继续游戏';
    } else if (type === 'over') {
      extra = extra || {};
      overlayTitle.textContent = extra.win ? '恭喜通关！' : '游戏结束';
      var bestLine = extra.isNewBest
        ? '<span class="final-score">🎉 新纪录！</span><br />'
        : '';
      overlayText.innerHTML =
        bestLine +
        '本局得分 <span class="final-score">' + score + '</span> · 最高分 ' + best +
        '<br />按 <kbd>Enter</kbd> 或点击按钮再来一局';
      overlayBtn.textContent = '再来一局';
    }
  }

  function hideOverlay() {
    overlay.classList.add('hidden');
  }

  function updatePauseIcon() {
    var running = state === 'running';
    iconPause.hidden = !running;
    iconPlay.hidden = running;
    pauseBtn.setAttribute('aria-label', running ? '暂停' : '继续');
  }

  function updateHud() {
    scoreVal.textContent = score;
    bestVal.textContent = best;
    levelVal.textContent = level;
  }

  /* ---------------- 方向输入 ---------------- */
  var KEY_DIRS = {
    ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 }
  };

  function queueDir(d) {
    if (state === 'ready') {
      startGame();
    }
    if (state !== 'running') return;
    var last = dirQueue.length ? dirQueue[dirQueue.length - 1] : dir;
    // 同向或反向都忽略（反向会导致直接撞自己）
    if (d.x === last.x && d.y === last.y) return;
    if (d.x === -last.x && d.y === -last.y) return;
    if (dirQueue.length < 3) dirQueue.push(d);
  }

  /* ---------------- 主循环 ---------------- */
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    foodPulse = now;
    if (state !== 'running') {
      lastTick = now;
      draw(now);
      return;
    }
    if (!lastTick) lastTick = now;
    if (now - lastTick >= interval) {
      lastTick = now;
      tick();
    }
    draw(now);
  }

  function tick() {
    // 取出第一个合法的待生效方向
    while (dirQueue.length) {
      var d = dirQueue.shift();
      if (!(d.x === -dir.x && d.y === -dir.y) && !(d.x === dir.x && d.y === dir.y)) {
        dir = d;
        break;
      }
    }

    var head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    // 撞墙：开挂模式无敌，从对面穿出；普通模式判定结束
    if (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID) {
      if (cheatMode) {
        head.x = (head.x + GRID) % GRID;
        head.y = (head.y + GRID) % GRID;
      } else {
        gameOver(false);
        return;
      }
    }

    var headIdx = cellIdx(head.x, head.y);
    var willEat = cheatMode ? cheatFoods.has(headIdx) : (head.x === food.x && head.y === food.y);
    // 撞自身：开挂模式无敌，穿身而过并把撞到的那段尾巴截掉（保持蛇身不重叠）；普通模式才判定结束
    if (cheatMode) {
      for (var c = 1; c < snake.length; c++) {
        if (snake[c].x === head.x && snake[c].y === head.y) {
          snake.length = c; // 截掉从该节到尾部，避免蛇身纠缠成死结
          break;
        }
      }
    } else {
      // 不吃食物时尾巴会移走，因此尾格不算碰撞；吃食物时蛇身增长，尾格仍算碰撞
      var bodyToCheck = willEat ? snake : snake.slice(0, -1);
      for (var i = 0; i < bodyToCheck.length; i++) {
        if (bodyToCheck[i].x === head.x && bodyToCheck[i].y === head.y) {
          gameOver(false);
          return;
        }
      }
    }

    snake.unshift(head);

    if (willEat) {
      score += SCORE_PER_FOOD;
      foodEaten += 1;
      var newLevel = Math.floor(foodEaten / FOOD_PER_LEVEL) + 1;
      if (newLevel !== level) {
        level = newLevel;
        var floorInterval = cheatMode ? CHEAT_MIN_INTERVAL : MIN_INTERVAL;
        interval = Math.max(floorInterval, BASE_INTERVAL - (level - 1) * SPEED_STEP);
      }
      if (cheatMode) {
        cheatFoods.delete(headIdx);
        // 无敌模式限制蛇身长度：吃满上限后只计分不变长，避免蛇身糊满整屏
        if (snake.length > MAX_CHEAT_LEN) snake.pop();
      } else {
        placeFood();
      }
      soundEat();
      updateHud();
    } else {
      snake.pop();
    }

    // 开挂模式：移动后移除压在蛇身下的豆子，并给新空出的格子补豆，保证始终满屏
    if (cheatMode) reconcileCheatFoods();
  }

  /* ---------------- 绘制 ---------------- */
  function draw(now) {
    // 背景
    ctx.clearRect(0, 0, BOARD, BOARD);
    var bgGrad = ctx.createLinearGradient(0, 0, BOARD, BOARD);
    bgGrad.addColorStop(0, '#0c1528');
    bgGrad.addColorStop(1, '#080f1e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, BOARD, BOARD);

    // 网格点
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (var gx = 1; gx < GRID; gx++) {
      for (var gy = 1; gy < GRID; gy++) {
        ctx.beginPath();
        ctx.arc(gx * CELL, gy * CELL, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawFood(now);
    drawSnake(now);
  }

  function drawFood(now) {
    if (cheatMode) {
      drawCheatFoods(now);
      return;
    }
    if (food.x < 0) return;
    var cx = food.x * CELL + CELL / 2;
    var cy = food.y * CELL + CELL / 2;
    var pulse = 1 + Math.sin((now || 0) / 260) * 0.12;
    var r = CELL * 0.32 * pulse;

    // 光晕
    var glow = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 2.4);
    glow.addColorStop(0, 'rgba(251,113,133,0.55)');
    glow.addColorStop(1, 'rgba(251,113,133,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // 果实本体
    var body = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.15, cx, cy, r);
    body.addColorStop(0, '#fda4af');
    body.addColorStop(0.55, '#fb7185');
    body.addColorStop(1, '#e11d48');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.32, cy - r * 0.38, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function roundRect(x, y, w, h, r) {
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSnake(now) {
    if (cheatMode) {
      drawCheatSnake(now);
      return;
    }
    var len = snake.length;
    for (var i = len - 1; i >= 0; i--) {
      var seg = snake[i];
      var t = len > 1 ? i / (len - 1) : 0; // 0 = 头，1 = 尾
      var pad = 2.2 + t * 1.6;
      var x = seg.x * CELL + pad;
      var y = seg.y * CELL + pad;
      var w = CELL - pad * 2;
      var h = CELL - pad * 2;
      var radius = 8 - t * 3;

      // 头部更亮，尾部渐深
      var g = ctx.createLinearGradient(x, y, x + w, y + h);
      if (i === 0) {
        g.addColorStop(0, '#bbf7d0');
        g.addColorStop(0.5, '#4ade80');
        g.addColorStop(1, '#16a34a');
      } else {
        var light = Math.round(222 - t * 70);
        g.addColorStop(0, 'rgb(' + Math.round(74 - t * 20) + ',' + light + ',' + Math.round(128 - t * 30) + ')');
        g.addColorStop(1, 'rgb(22,' + Math.round(163 - t * 50) + ',74)');
      }
      ctx.fillStyle = g;
      if (i === 0) {
        ctx.shadowColor = 'rgba(74,222,128,0.65)';
        ctx.shadowBlur = 16;
      } else {
        ctx.shadowBlur = 0;
      }
      roundRect(x, y, w, h, radius);
      ctx.fill();
      ctx.shadowBlur = 0;

      // 蛇头眼睛
      if (i === 0) {
        drawEyes(seg);
      }
    }
  }

  function drawEyes(head) {
    var cx = head.x * CELL + CELL / 2;
    var cy = head.y * CELL + CELL / 2;
    var off = 6.5;
    var eyeR = 3.1;
    var pupils = 1.5;
    var e1, e2;
    if (dir.x === 1) {
      e1 = { x: cx + off, y: cy - off };
      e2 = { x: cx + off, y: cy + off };
    } else if (dir.x === -1) {
      e1 = { x: cx - off, y: cy - off };
      e2 = { x: cx - off, y: cy + off };
    } else if (dir.y === -1) {
      e1 = { x: cx - off, y: cy - off };
      e2 = { x: cx + off, y: cy - off };
    } else {
      e1 = { x: cx - off, y: cy + off };
      e2 = { x: cx + off, y: cy + off };
    }
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(e1.x, e1.y, eyeR, 0, Math.PI * 2);
    ctx.arc(e2.x, e2.y, eyeR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.arc(e1.x + dir.x * 1.1, e1.y + dir.y * 1.1, pupils, 0, Math.PI * 2);
    ctx.arc(e2.x + dir.x * 1.1, e2.y + dir.y * 1.1, pupils, 0, Math.PI * 2);
    ctx.fill();
  }

  /* ---------------- 开挂模式：满屏红豆 + 彩虹蛇身 ---------------- */
  function cellIdx(x, y) {
    return y * GRID + x;
  }

  // 开启时：把所有非蛇身格子铺满红豆
  function buildCheatFoods() {
    cheatFoods.clear();
    var occupied = {};
    for (var i = 0; i < snake.length; i++) {
      occupied[cellIdx(snake[i].x, snake[i].y)] = true;
    }
    for (var y = 0; y < GRID; y++) {
      for (var x = 0; x < GRID; x++) {
        var idx = cellIdx(x, y);
        if (!occupied[idx]) cheatFoods.set(idx, (x * 7 + y * 13) % 3);
      }
    }
  }

  // 每次移动后：移除压在蛇身下的豆子，并给新空出的格子补豆，保证始终满屏
  function reconcileCheatFoods() {
    var occupied = {};
    for (var i = 0; i < snake.length; i++) {
      occupied[cellIdx(snake[i].x, snake[i].y)] = true;
    }
    cheatFoods.forEach(function (_variant, idx) {
      if (occupied[idx]) cheatFoods.delete(idx);
    });
    for (var y = 0; y < GRID; y++) {
      for (var x = 0; x < GRID; x++) {
        var idx = cellIdx(x, y);
        if (!occupied[idx] && !cheatFoods.has(idx)) {
          cheatFoods.set(idx, (x * 7 + y * 13) % 3);
        }
      }
    }
  }

  // 预渲染 3 种红色系豆子精灵（含光晕），避免每帧创建渐变对象
  function makeBeanSprites() {
    var palettes = [
      { glow: 'rgba(255,70,70,0.55)', hi: '#ffb3b3', mid: '#ff4d4d', edge: '#b91c1c' },
      { glow: 'rgba(255,120,60,0.50)', hi: '#ffd0a8', mid: '#fb7185', edge: '#be123c' },
      { glow: 'rgba(255,45,110,0.55)', hi: '#ffc2d4', mid: '#f43f5e', edge: '#9f1239' }
    ];
    return palettes.map(function (p) {
      var c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      var g = c.getContext('2d');
      var cx = 32, cy = 32, r = 15;
      var glow = g.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 2.1);
      glow.addColorStop(0, p.glow);
      glow.addColorStop(1, 'rgba(255,60,60,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
      g.fill();
      var body = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.15, cx, cy, r);
      body.addColorStop(0, p.hi);
      body.addColorStop(0.55, p.mid);
      body.addColorStop(1, p.edge);
      g.fillStyle = body;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath();
      g.arc(cx - r * 0.32, cy - r * 0.38, r * 0.2, 0, Math.PI * 2);
      g.fill();
      return c;
    });
  }

  function drawCheatFoods(now) {
    if (!cheatSprites) return;
    var pulse = 1 + Math.sin((now || 0) / 240) * 0.1;
    var size = CELL * 0.98 * pulse;
    var half = size / 2;
    cheatFoods.forEach(function (variant, idx) {
      var x = idx % GRID;
      var y = (idx / GRID) | 0;
      var cx = x * CELL + CELL / 2;
      var cy = y * CELL + CELL / 2;
      ctx.drawImage(cheatSprites[variant % cheatSprites.length], cx - half, cy - half, size, size);
    });
  }

  function drawCheatSnake(now) {
    var len = snake.length;
    var t = (now || 0) / 1000;
    for (var i = len - 1; i >= 0; i--) {
      var seg = snake[i];
      var tt = len > 1 ? i / (len - 1) : 0; // 0 = 头，1 = 尾
      var pad = 2.2 + tt * 1.6;
      var x = seg.x * CELL + pad;
      var y = seg.y * CELL + pad;
      var w = CELL - pad * 2;
      var h = CELL - pad * 2;
      var radius = 8 - tt * 3;
      var isHead = i === 0;
      // 色相随时间循环（0→360），并沿身体错开形成彩虹
      var hue = (t * 120 + i * 14) % 360;
      var breathe = 0.5 + 0.5 * Math.sin(t * 4 + i * 0.6);
      // 发光半径随呼吸正弦变化；使用纯色填充避免每节每帧创建渐变对象，降低移动端开销
      var blur = (isHead ? 18 : 10) + breathe * (isHead ? 8 : 5);

      ctx.shadowColor = 'hsl(' + hue + ', 100%, 60%)';
      ctx.shadowBlur = blur;
      ctx.fillStyle = 'hsl(' + hue + ', 92%, ' + (isHead ? 66 : 56) + '%)';
      roundRect(x, y, w, h, radius);
      ctx.fill();
      ctx.shadowBlur = 0;

      if (isHead) drawEyes(seg);
    }
  }

  function foodOnSnake() {
    for (var i = 0; i < snake.length; i++) {
      if (snake[i].x === food.x && snake[i].y === food.y) return true;
    }
    return false;
  }

  // 关闭开挂时收拾蛇身：把无敌缠绕态整理成能正常继续的形状，避免一关就撞死
  function sanitizeAfterCheatOff() {
    if (!snake.length) return;
    var head = { x: snake[0].x, y: snake[0].y };
    function outOfBoard(d) {
      var x = head.x + d.x;
      var y = head.y + d.y;
      return x < 0 || y < 0 || x >= GRID || y >= GRID;
    }
    // 选一个“离墙最远”的朝向，避免关掉开挂后一路直冲撞墙（同距离时优先保持当前方向）
    var cands = [dir, { x: dir.y, y: -dir.x }, { x: -dir.y, y: dir.x }, { x: -dir.x, y: -dir.y }];
    var bestDir = dir;
    var bestRoom = -1;
    for (var c = 0; c < cands.length; c++) {
      var d0 = cands[c];
      var room = 0;
      var px = head.x;
      var py = head.y;
      while (room < GRID) {
        px += d0.x;
        py += d0.y;
        if (px < 0 || py < 0 || px >= GRID || py >= GRID) break;
        room += 1;
      }
      if (room > bestRoom) {
        bestRoom = room;
        bestDir = d0;
      }
    }
    dir = bestDir;
    dirQueue = [];
    // 把无敌期缠绕的蛇身整理成“拖在头后方的一条直线”，保证关闭后不会立刻撞自己
    var len = Math.min(snake.length, MAX_SAFE_LEN);
    var rebuilt = [head];
    for (var k = 1; k < len; k++) {
      rebuilt.push({
        x: ((head.x - dir.x * k) % GRID + GRID) % GRID,
        y: ((head.y - dir.y * k) % GRID + GRID) % GRID
      });
    }
    snake = rebuilt;
  }

  function setCheatMode(on) {
    cheatMode = !!on;
    cheatBtn.classList.toggle('active', cheatMode);
    cheatBtn.setAttribute('aria-pressed', cheatMode ? 'true' : 'false');
    if (cheatMode) {
      if (!cheatSprites) cheatSprites = makeBeanSprites();
      if (state === 'over') {
        // 开挂模式下即使上一局已经结束，点开也能直接重开一局
        startGame();
        return;
      }
      if (state === 'paused') resumeGame(); // 暂停中点开挂 = 直接继续跑
      buildCheatFoods();
      // 开挂模式放慢上限，避免高等级下快到无法操作
      if (interval < CHEAT_MIN_INTERVAL) interval = CHEAT_MIN_INTERVAL;
    } else {
      cheatFoods.clear();
      // 关闭开挂：速度等级从头算（否则开挂刷出的高等级会让正常模式快到没法玩），分数保留
      level = 1;
      foodEaten = 0;
      interval = BASE_INTERVAL;
      updateHud();
      // 收拾蛇身形状并修正朝向，随后暂停，等玩家准备好再继续（避免一关就撞死）
      var wasRunning = state === 'running';
      if (wasRunning) {
        sanitizeAfterCheatOff();
        state = 'paused';
        updatePauseIcon();
      }
      // 恢复正常单食物：若原食物被蛇身压住或处于通关态，则重新随机放置
      if (state !== 'over' && (food.x < 0 || foodOnSnake())) placeFood();
      if (wasRunning) {
        showOverlay('cheatOff');
        draw(performance.now());
        return;
      }
    }
    draw(performance.now());
  }

  /* ---------------- 键盘控制 ---------------- */
  window.addEventListener('keydown', function (e) {
    var d = KEY_DIRS[e.code];
    if (d) {
      e.preventDefault();
      queueDir(d);
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (state === 'ready' || state === 'over') startGame();
      else togglePause();
      return;
    }
    if (e.code === 'Enter') {
      e.preventDefault();
      if (state === 'ready' || state === 'over') startGame();
      else if (state === 'paused') resumeGame();
      return;
    }
    if (e.code === 'KeyP') {
      e.preventDefault();
      togglePause();
    }
  });

  /* ---------------- 触屏滑动控制 ---------------- */
  var touchStart = null;
  canvas.addEventListener('touchstart', function (e) {
    var t = e.touches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });

  canvas.addEventListener('touchend', function (e) {
    if (!touchStart) return;
    var t = e.changedTouches[0];
    var dx = t.clientX - touchStart.x;
    var dy = t.clientY - touchStart.y;
    touchStart = null;
    var absX = Math.abs(dx);
    var absY = Math.abs(dy);
    if (Math.max(absX, absY) < 24) return; // 视为点击，不转向
    if (absX > absY) {
      queueDir(dx > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 });
    } else {
      queueDir(dy > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 });
    }
  }, { passive: true });

  /* ---------------- 虚拟方向键 ---------------- */
  var DPAD_DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };
  dpad.addEventListener('pointerdown', function (e) {
    var btn = e.target.closest('.dpad-btn');
    if (!btn) return;
    e.preventDefault();
    var d = DPAD_DIRS[btn.getAttribute('data-dir')];
    if (d) queueDir(d);
  });

  /* ---------------- 按钮事件 ---------------- */
  overlayBtn.addEventListener('click', function () {
    if (state === 'paused') resumeGame();
    else startGame();
  });

  pauseBtn.addEventListener('click', function () {
    if (state === 'ready' || state === 'over') startGame();
    else togglePause();
  });

  muteBtn.addEventListener('click', function () {
    muted = !muted;
    saveMuted(muted);
    iconSoundOn.hidden = muted;
    iconSoundOff.hidden = !muted;
    if (!muted) {
      ensureAudio();
      beep(720, 0.07, 'triangle', 0.06);
    }
  });

  cheatBtn.addEventListener('click', function () {
    setCheatMode(!cheatMode);
  });

  // 切到后台自动暂停，避免“回来就撞死”
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state === 'running') pauseGame();
  });

  /* ---------------- 启动 ---------------- */
  setupCanvas();
  iconSoundOn.hidden = muted;
  iconSoundOff.hidden = !muted;
  resetGame();
  showOverlay('ready');
  updatePauseIcon();
  rafId = requestAnimationFrame(frame);
})();
