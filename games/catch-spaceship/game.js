(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayFact = document.getElementById("overlay-fact");
  const overlayOver = document.getElementById("overlay-over");

  const FACTS = [
    "השמש היא כוכב, והיא כל כך גדולה שבתוכה היו נכנסים יותר ממיליון כדורי ארץ.",
    "על הירח אין אוויר, ולכן עקבות של אסטרונאוטים יכולים להישאר שם שנים רבות.",
    "יום אחד על נוגה ארוך יותר משנה שלמה על נוגה — כלומר סיבוב סביב עצמו ארוך מהקפה סביב השמש.",
    "שביל החלב הוא הגלקסיה שלנו, ויש בה מאות מיליארדי כוכבים.",
    "אור מהשמש מגיע לכדור הארץ בערך תוך 8 דקות.",
    "צדק הוא כוכב הלכת הגדול במערכת השמש, ויש לו סערה ענקית שנקראת הכתם האדום הגדול.",
    "תחנת החלל הבינלאומית מקיפה את כדור הארץ בערך כל 90 דקות.",
    "כוכב שביט עשוי מקרח ואבק, וכשהוא מתקרב לשמש נוצר לו זנב זוהר."
  ];

  const DIFF = {
    easy: { speed: 0.82, meteor: 0.16, spawn: 0.78, lives: 4, label: "קל" },
    mid: { speed: 1, meteor: 0.24, spawn: 0.92, lives: 3, label: "בינוני" },
    hard: { speed: 1.22, meteor: 0.34, spawn: 1.08, lives: 3, label: "מאתגר" }
  };

  const keys = { left: false, right: false };
  let W = 1280, H = 720;
  let running = false, paused = false, over = false, waitingFact = false;
  let difficulty = DIFF.mid;
  let score = 0, lives = 3, level = 1, combo = 0, bestCombo = 0;
  let spawnTimer = 0, levelScore = 0, shake = 0, flash = 0;
  let player, items, particles, popups, starsBg, power;
  let mouseX = null;
  let last = 0;
  let raf = 0;
  let factIndex = 0;

  function resize() {
    const wrap = canvas.parentElement;
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(640, Math.floor(rect.width));
    H = Math.max(360, Math.floor(rect.height));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resetPower() {
    power = { magnet: 0, dbl: 0, shield: 0 };
  }

  function makeStars() {
    starsBg = [];
    for (let i = 0; i < 90; i++) {
      starsBg.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.6 + 0.4,
        s: Math.random() * 0.4 + 0.15
      });
    }
  }

  function resetGame() {
    score = 0;
    lives = difficulty.lives;
    level = 1;
    combo = 0;
    bestCombo = 0;
    spawnTimer = 0;
    levelScore = 0;
    shake = 0;
    flash = 0;
    over = false;
    paused = false;
    waitingFact = false;
    items = [];
    particles = [];
    popups = [];
    resetPower();
    player = { x: W / 2, y: H - 78, w: 110, h: 50, vx: 0 };
    makeStars();
    spawnItem();
    spawnItem();
    spawnItem();
    updateHud();
  }

  function updateHud() {
    document.getElementById("hud-score").textContent = "ניקוד: " + TechnoShared.formatScore(score);
    document.getElementById("hud-lives").textContent = "חיים: " + lives;
    document.getElementById("hud-level").textContent = "שלב: " + level;
    document.getElementById("hud-combo").textContent = "קומבו: " + combo;
    document.getElementById("hud-best").textContent = "שיא: " + TechnoShared.formatScore(TechnoStorage.getHighScore("catch-spaceship"));
  }

  function show(el, on) {
    el.classList.toggle("show", on);
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * 3.4 + 1.2;
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        color,
        r: Math.random() * 3 + 1.5
      });
    }
  }

  function popup(x, y, text, color) {
    popups.push({ x, y, text, color, life: 1 });
  }

  function spawnItem() {
    const roll = Math.random();
    let type = "ship";
    if (roll < difficulty.meteor + Math.min(0.12, level * 0.015)) type = "meteor";
    else if (roll < 0.52) type = "star";
    else if (roll < 0.64) type = TechnoShared.choice(["magnet", "double", "shield", "life"]);
    const size = type === "meteor" ? TechnoShared.rand(26, 38) : 30;
    items.push({
      type,
      x: TechnoShared.rand(40, W - 40),
      y: -30,
      r: size,
      vy: (TechnoShared.rand(2.1, 3.3) + level * 0.18) * difficulty.speed,
      rot: Math.random() * Math.PI,
      vr: TechnoShared.rand(-0.05, 0.05)
    });
  }

  function addScore(base, x, y) {
    combo += 1;
    bestCombo = Math.max(bestCombo, combo);
    const mult = (1 + Math.min(8, Math.floor(combo / 4))) * (power.dbl > 0 ? 2 : 1);
    const gained = Math.round(base * mult);
    score += gained;
    levelScore += gained;
    popup(x, y, "+" + gained + (mult > 1 ? " ×" + mult : ""), "#fecc0f");
    if (combo > 0 && combo % 5 === 0) {
      TechnoAudio.combo();
      popup(player.x, player.y - 50, "קומבו " + combo + "!", "#51b6bc");
    }
    if (levelScore >= 180 + level * 70) nextLevel();
    TechnoStorage.setHighScore("catch-spaceship", score);
    updateHud();
  }

  function nextLevel() {
    waitingFact = true;
    running = false;
    TechnoAudio.level();
    document.getElementById("fact-text").textContent = FACTS[factIndex % FACTS.length];
    factIndex += 1;
    show(overlayFact, true);
  }

  function continueLevel() {
    level += 1;
    levelScore = 0;
    waitingFact = false;
    items = items.filter(function (it) { return it.y < H * 0.35; });
    show(overlayFact, false);
    running = true;
    updateHud();
  }

  function hitMeteor() {
    if (power.shield > 0) {
      power.shield = 0;
      TechnoAudio.bonus();
      popup(player.x, player.y - 40, "המגן ספג פגיעה!", "#56a2d9");
      burst(player.x, player.y, "#56a2d9", 16);
      return;
    }
    lives -= 1;
    combo = 0;
    shake = 12;
    flash = 0.35;
    TechnoAudio.hit();
    burst(player.x, player.y, "#e7185f", 18);
    updateHud();
    if (lives <= 0) endGame();
  }

  function endGame() {
    over = true;
    running = false;
    TechnoAudio.lose();
    const best = TechnoStorage.setHighScore("catch-spaceship", score);
    document.getElementById("over-text").textContent =
      "הניקוד שלכם: " + TechnoShared.formatScore(score) +
      " · קומבו שיא: " + bestCombo +
      " · שיא מקומי: " + TechnoShared.formatScore(best);
    show(overlayOver, true);
    updateHud();
  }

  function catchItem(it) {
    if (it.type === "meteor") {
      hitMeteor();
      return;
    }
    if (it.type === "ship") {
      TechnoAudio.catch();
      burst(it.x, it.y, "#e7185f", 12);
      addScore(12, it.x, it.y);
    } else if (it.type === "star") {
      TechnoAudio.star();
      burst(it.x, it.y, "#fecc0f", 12);
      addScore(8, it.x, it.y);
    } else if (it.type === "magnet") {
      power.magnet = 7;
      TechnoAudio.bonus();
      popup(it.x, it.y, "מגנט!", "#7e65aa");
      addScore(15, it.x, it.y);
    } else if (it.type === "double") {
      power.dbl = 8;
      TechnoAudio.bonus();
      popup(it.x, it.y, "ניקוד כפול!", "#ec6707");
      addScore(15, it.x, it.y);
    } else if (it.type === "shield") {
      power.shield = 1;
      TechnoAudio.bonus();
      popup(it.x, it.y, "מגן!", "#56a2d9");
      addScore(15, it.x, it.y);
    } else if (it.type === "life") {
      lives = Math.min(5, lives + 1);
      TechnoAudio.bonus();
      popup(it.x, it.y, "חיים נוספים!", "#8ec038");
      addScore(10, it.x, it.y);
    }
  }

  function update(dt) {
    const t = dt / 16.67;
    starsBg.forEach(function (s) {
      s.y += s.s * t * (1 + level * 0.05);
      if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
    });

    let target = player.x;
    if (keys.left) target -= 9.2 * t * difficulty.speed;
    if (keys.right) target += 9.2 * t * difficulty.speed;
    if (mouseX != null && !keys.left && !keys.right) target = mouseX;
    player.x += (target - player.x) * Math.min(1, 0.28 * t + 0.18);
    player.x = TechnoShared.clamp(player.x, 50, W - 50);
    player.y = H - 78;

    ["magnet", "dbl"].forEach(function (k) {
      if (power[k] > 0) power[k] = Math.max(0, power[k] - dt / 1000);
    });

    spawnTimer += dt;
    const interval = Math.max(240, 620 / (difficulty.spawn + level * 0.06));
    if (spawnTimer > interval) {
      spawnTimer = 0;
      spawnItem();
      if (level > 3 && Math.random() < 0.28) spawnItem();
    }

    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (power.magnet > 0 && it.type !== "meteor") {
        const dx = player.x - it.x;
        const dy = player.y - it.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 220) {
          it.x += dx * 0.08 * t;
          it.y += dy * 0.05 * t;
        }
      }
      it.y += it.vy * t;
      it.rot += it.vr * t;
      const hit = Math.abs(it.x - player.x) < player.w * 0.48 + it.r * 0.45 &&
        Math.abs(it.y - player.y) < player.h * 0.7 + it.r * 0.45;
      if (hit) {
        catchItem(it);
        items.splice(i, 1);
        continue;
      }
      if (it.y > H + 40) {
        if (it.type !== "meteor") combo = 0;
        items.splice(i, 1);
        updateHud();
      }
    }

    particles.forEach(function (p) {
      p.x += p.vx * t;
      p.y += p.vy * t;
      p.vy += 0.05 * t;
      p.life -= 0.03 * t;
    });
    particles = particles.filter(function (p) { return p.life > 0; });
    popups.forEach(function (p) {
      p.y -= 0.7 * t;
      p.life -= 0.02 * t;
    });
    popups = popups.filter(function (p) { return p.life > 0; });
    if (shake > 0) shake *= 0.86;
    if (flash > 0) flash -= 0.02 * t;
  }

  function drawPlayer() {
    ctx.save();
    ctx.translate(player.x, player.y);
    if (power.shield > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(86,162,217,0.9)";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    if (power.magnet > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, 70 + Math.sin(Date.now() / 120) * 4, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(126,101,170,0.45)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = "#51b6bc";
    ctx.beginPath();
    ctx.moveTo(-56, 10);
    ctx.quadraticCurveTo(0, 34, 56, 10);
    ctx.lineTo(42, -8);
    ctx.quadraticCurveTo(0, -22, -42, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#d9f4f6";
    ctx.beginPath();
    ctx.ellipse(0, -10, 26, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7e65aa";
    ctx.fillRect(-10, -16, 20, 10);
    ctx.fillStyle = "#fecc0f";
    ctx.beginPath();
    ctx.ellipse(-34, 16, 10, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(34, 16, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawItem(it) {
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    if (it.type === "meteor") {
      ctx.fillStyle = "#8d6a4a";
      ctx.beginPath();
      ctx.arc(0, 0, it.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c4a07a";
      ctx.beginPath();
      ctx.arc(-6, -5, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (it.type === "ship") {
      ctx.fillStyle = "#e7185f";
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillRect(-8, -3, 16, 6);
      ctx.fillStyle = "#fecc0f";
      ctx.fillRect(-3, 8, 6, 8);
    } else if (it.type === "star") {
      ctx.fillStyle = "#fecc0f";
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
        ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
        const b = a + Math.PI / 5;
        ctx.lineTo(Math.cos(b) * 7, Math.sin(b) * 7);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      const colors = { magnet: "#7e65aa", double: "#ec6707", shield: "#56a2d9", life: "#8ec038" };
      const labels = { magnet: "מ", double: "×2", shield: "מגן", life: "+" };
      ctx.fillStyle = colors[it.type];
      ctx.beginPath();
      ctx.roundRect(-16, -16, 32, 32, 8);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 13px Rubik, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(labels[it.type], 0, 1);
    }
    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shake > 0.4) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0d1b33");
    g.addColorStop(1, "#1d4e78");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    starsBg.forEach(function (s) {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    items.forEach(drawItem);
    drawPlayer();
    particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    popups.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "bold 20px Rubik, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    });
    ctx.globalAlpha = 1;
    if (power.dbl > 0 || power.magnet > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = "600 16px Rubik, sans-serif";
      ctx.textAlign = "right";
      let label = "";
      if (power.magnet > 0) label += "מגנט " + power.magnet.toFixed(1) + "  ";
      if (power.dbl > 0) label += "כפול " + power.dbl.toFixed(1);
      ctx.fillText(label, W - 18, 28);
    }
    if (flash > 0) {
      ctx.fillStyle = "rgba(231,24,95," + flash + ")";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(32, ts - last || 16);
    last = ts;
    if (running && !paused && !over) update(dt);
    draw();
  }

  function start(diffKey) {
    TechnoAudio.unlock();
    TechnoAudio.click();
    difficulty = DIFF[diffKey] || DIFF.mid;
    resize();
    resetGame();
    show(overlayStart, false);
    show(overlayOver, false);
    show(overlayPause, false);
    running = true;
    canvas.focus();
  }

  function togglePause() {
    if (!running && !paused) return;
    if (waitingFact || over || overlayStart.classList.contains("show")) return;
    paused = !paused;
    running = !paused;
    show(overlayPause, paused);
    TechnoAudio.pause();
    document.getElementById("btn-pause").textContent = paused ? "המשך" : "השהיה";
  }

  function restartToMenu() {
    running = false;
    paused = false;
    over = false;
    waitingFact = false;
    show(overlayPause, false);
    show(overlayOver, false);
    show(overlayFact, false);
    show(overlayStart, true);
    document.getElementById("btn-pause").textContent = "השהיה";
  }

  document.querySelectorAll("[data-diff]").forEach(function (btn) {
    btn.addEventListener("click", function () { start(btn.getAttribute("data-diff")); });
  });
  document.getElementById("btn-pause").addEventListener("click", togglePause);
  document.getElementById("btn-resume").addEventListener("click", togglePause);
  document.getElementById("btn-restart").addEventListener("click", restartToMenu);
  document.getElementById("btn-restart-2").addEventListener("click", restartToMenu);
  document.getElementById("btn-again").addEventListener("click", restartToMenu);
  document.getElementById("btn-fact").addEventListener("click", continueLevel);
  function home() { TechnoShared.goHome("../../index.html"); }
  document.getElementById("btn-home").addEventListener("click", home);
  document.getElementById("btn-home-2").addEventListener("click", home);
  document.getElementById("btn-home-3").addEventListener("click", home);
  TechnoShared.bindMute(document.getElementById("btn-mute"));

  window.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "ש") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "ג") keys.right = true;
    if (e.key === " " || e.key === "Escape" || e.key === "p" || e.key === "P") {
      e.preventDefault();
      togglePause();
    }
  });
  window.addEventListener("keyup", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "ש") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "ג") keys.right = false;
  });
  canvas.addEventListener("mousemove", function (e) {
    const r = canvas.getBoundingClientRect();
    mouseX = ((e.clientX - r.left) / r.width) * W;
  });
  canvas.addEventListener("mouseleave", function () { mouseX = null; });
  canvas.addEventListener("touchmove", function (e) {
    const t = e.touches[0];
    const r = canvas.getBoundingClientRect();
    mouseX = ((t.clientX - r.left) / r.width) * W;
    e.preventDefault();
  }, { passive: false });

  function hold(btn, side) {
    btn.addEventListener("pointerdown", function () { keys[side] = true; });
    btn.addEventListener("pointerup", function () { keys[side] = false; });
    btn.addEventListener("pointerleave", function () { keys[side] = false; });
  }
  hold(document.getElementById("touch-left"), "left");
  hold(document.getElementById("touch-right"), "right");

  window.addEventListener("resize", function () {
    resize();
    if (player) {
      player.y = H - 78;
      makeStars();
    }
  });

  resize();
  resetGame();
  updateHud();
  raf = requestAnimationFrame(loop);
})();
