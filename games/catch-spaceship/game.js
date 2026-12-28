(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayFact = document.getElementById("overlay-fact");
  const overlayOver = document.getElementById("overlay-over");
  const overlayCapsule = document.getElementById("overlay-capsule");
  const overlayFacts = document.getElementById("overlay-facts");
  const FACT_BANK = (window.SpaceFacts && SpaceFacts.list) || [];

  const DIFF = {
    easy: { speed: 0.7, meteor: 0.12, spawn: 0.68, lives: 5, label: "כיתה ג׳", band: "easy" },
    mid: { speed: 0.92, meteor: 0.22, spawn: 0.88, lives: 4, label: "כיתה ד׳", band: "mid" },
    hard: { speed: 1.22, meteor: 0.34, spawn: 1.08, lives: 3, label: "כיתות ה׳–ו׳", band: "hard" }
  };

  const SHIP_PALETTES = [
    { hull: "#7ad7ff", hull2: "#2f7fbf", glow: "#8ef0ff", dome: "#d9f7ff" },
    { hull: "#ff8ad4", hull2: "#b43d9a", glow: "#ffd0f0", dome: "#ffe6f6" },
    { hull: "#9dffb0", hull2: "#2f9a62", glow: "#c8ffd8", dome: "#e8fff0" },
    { hull: "#ffd36a", hull2: "#d07a18", glow: "#ffe7a8", dome: "#fff4d4" }
  ];

  const bgImage = new Image();
  bgImage.src = "../../assets/bg-space-nebula.jpg";

  const keys = { left: false, right: false };
  let W = 1280, H = 720;
  let running = false, paused = false, over = false, waitingFact = false, waitingCapsule = false;
  let difficulty = DIFF.mid;
  let score = 0, lives = 3, level = 1, combo = 0, bestCombo = 0;
  let spawnTimer = 0, capsuleTimer = 0, capsuleWait = 13000, levelScore = 0, shake = 0, flash = 0, grace = 0;
  let player, items, particles, popups, starsBg, dust, power;
  let mouseX = null;
  let last = 0;
  let raf = 0;
  let time = 0;
  let pendingFact = null;
  let factsOpen = false;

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
    const layers = [
      { n: 50, r: [0.4, 1.1], s: [0.12, 0.28], a: 0.45 },
      { n: 40, r: [0.8, 1.7], s: [0.28, 0.55], a: 0.7 },
      { n: 24, r: [1.3, 2.4], s: [0.55, 0.95], a: 0.95 }
    ];
    layers.forEach(function (layer, li) {
      for (let i = 0; i < layer.n; i++) {
        starsBg.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: TechnoShared.rand(layer.r[0], layer.r[1]),
          s: TechnoShared.rand(layer.s[0], layer.s[1]),
          a: layer.a,
          tw: Math.random() * Math.PI * 2,
          layer: li
        });
      }
    });
    dust = [];
    for (let i = 0; i < 36; i++) {
      dust.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: TechnoShared.rand(0.6, 1.8),
        vx: TechnoShared.rand(-0.15, 0.15),
        vy: TechnoShared.rand(0.12, 0.38),
        a: TechnoShared.rand(0.15, 0.45)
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
    capsuleTimer = 0;
    capsuleWait = 12000 + Math.random() * 3000;
    levelScore = 0;
    shake = 0;
    flash = 0;
    grace = 0;
    over = false;
    paused = false;
    waitingFact = false;
    waitingCapsule = false;
    pendingFact = null;
    items = [];
    particles = [];
    popups = [];
    resetPower();
    player = { x: W / 2, y: H - 86, w: 138, h: 64, vx: 0, bank: 0, prevX: W / 2 };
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
    document.getElementById("hud-facts").textContent = "עובדות: " + collectedFactIds().length + " / 30";
    document.getElementById("hud-best").textContent = "שיא: " + TechnoShared.formatScore(TechnoStorage.getHighScore("catch-spaceship"));
    refreshFactButtons();
  }

  function collectedFactIds() {
    const progress = TechnoStorage.getProgress("catch-spaceship") || {};
    return Array.isArray(progress.facts) ? progress.facts.slice() : [];
  }

  function saveFact(id) {
    const ids = collectedFactIds();
    if (ids.indexOf(id) === -1) ids.push(id);
    TechnoStorage.setProgress("catch-spaceship", { facts: ids });
    return ids;
  }

  function refreshFactButtons() {
    const n = collectedFactIds().length;
    const label = "אוסף עובדות (" + n + " / 30)";
    const a = document.getElementById("btn-facts");
    const b = document.getElementById("btn-facts-over");
    if (a) a.textContent = label;
    if (b) b.textContent = label;
  }

  function pickFact() {
    const have = collectedFactIds();
    const unseen = FACT_BANK.filter(function (f) { return have.indexOf(f.id) === -1; });
    const pool = unseen.length ? unseen : FACT_BANK;
    const band = difficulty.band || "mid";
    const matched = pool.filter(function (f) { return f.band === band; });
    const fallback = pool.filter(function (f) {
      if (band === "easy") return f.band !== "hard";
      if (band === "hard") return f.band !== "easy";
      return true;
    });
    return TechnoShared.choice(matched.length ? matched : (fallback.length ? fallback : pool));
  }

  function spawnCapsule() {
    const fact = pickFact();
    if (!fact) return;
    items.push({
      type: "capsule",
      topic: fact.topic,
      fact: fact,
      x: TechnoShared.rand(50, W - 50),
      y: -42,
      r: 28,
      vy: 1.55 * difficulty.speed,
      rot: 0,
      vr: 0.02,
      bob: Math.random() * Math.PI * 2,
      palette: SHIP_PALETTES[0],
      shape: null,
      seed: Math.random() * 100
    });
  }

  function show(el, on) {
    el.classList.toggle("show", on);
  }

  function burst(x, y, color, n, extra) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * 3.8 + 1.1;
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        color,
        r: Math.random() * 3.2 + 1.4,
        glow: extra && extra.glow
      });
    }
  }

  function popup(x, y, text, color) {
    popups.push({ x, y, text, color, life: 1, scale: 0.7 });
  }

  function meteorShape(seed) {
    const pts = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const jag = 0.72 + ((Math.sin(seed * 12.3 + i * 2.1) + 1) * 0.18);
      pts.push({ x: Math.cos(a) * jag, y: Math.sin(a) * jag });
    }
    return pts;
  }

  function spawnItem() {
    const roll = Math.random();
    let type = "ship";
    if (roll < difficulty.meteor + Math.min(0.12, level * 0.015)) type = "meteor";
    else if (roll < 0.52) type = "star";
    else if (roll < 0.64) type = TechnoShared.choice(["magnet", "double", "shield", "life"]);
    const size = type === "meteor" ? TechnoShared.rand(28, 42) : 30;
    const seed = Math.random() * 100;
    items.push({
      type,
      x: TechnoShared.rand(40, W - 40),
      y: -36,
      r: size,
      vy: (TechnoShared.rand(2.1, 3.3) + level * 0.18) * difficulty.speed,
      rot: Math.random() * Math.PI,
      vr: TechnoShared.rand(-0.045, 0.045),
      bob: Math.random() * Math.PI * 2,
      palette: SHIP_PALETTES[TechnoShared.randInt(0, SHIP_PALETTES.length - 1)],
      shape: type === "meteor" ? meteorShape(seed) : null,
      seed: seed
    });
  }

  function addScore(base, x, y) {
    combo += 1;
    bestCombo = Math.max(bestCombo, combo);
    const mult = (1 + Math.min(8, Math.floor(combo / 4))) * (power.dbl > 0 ? 2 : 1);
    const gained = Math.round(base * mult);
    score += gained;
    levelScore += gained;
    popup(x, y, "+" + gained + (mult > 1 ? " ×" + mult : ""), "#ffe27a");
    if (combo > 0 && combo % 5 === 0) {
      TechnoAudio.combo();
      popup(player.x, player.y - 50, "קומבו " + combo + "!", "#7ef0ff");
    }
    if (levelScore >= 180 + level * 70) nextLevel();
    TechnoStorage.setHighScore("catch-spaceship", score);
    updateHud();
  }

  function nextLevel() {
    waitingFact = true;
    running = false;
    TechnoAudio.level();
    const fact = pickFact();
    document.getElementById("fact-text").textContent = fact ? (fact.title + " — " + fact.text) : "המשיכו לחקור את החלל!";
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
    if (grace > 0 || waitingCapsule) return;
    if (power.shield > 0) {
      power.shield = 0;
      TechnoAudio.bonus();
      popup(player.x, player.y - 40, "המגן ספג פגיעה!", "#7ec8ff");
      burst(player.x, player.y, "#7ec8ff", 18, { glow: true });
      return;
    }
    lives -= 1;
    combo = 0;
    shake = 14;
    flash = 0.38;
    TechnoAudio.hit();
    burst(player.x, player.y, "#ff6b8a", 20, { glow: true });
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
      burst(it.x, it.y, it.palette.glow, 16, { glow: true });
      addScore(12, it.x, it.y);
    } else if (it.type === "star") {
      TechnoAudio.star();
      burst(it.x, it.y, "#ffe27a", 16, { glow: true });
      addScore(8, it.x, it.y);
    } else if (it.type === "magnet") {
      power.magnet = 7;
      TechnoAudio.bonus();
      popup(it.x, it.y, "מגנט!", "#c9a6ff");
      addScore(15, it.x, it.y);
    } else if (it.type === "double") {
      power.dbl = 8;
      TechnoAudio.bonus();
      popup(it.x, it.y, "ניקוד כפול!", "#ffb15a");
      addScore(15, it.x, it.y);
    } else if (it.type === "shield") {
      power.shield = 1;
      TechnoAudio.bonus();
      popup(it.x, it.y, "מגן!", "#7ec8ff");
      addScore(15, it.x, it.y);
    } else if (it.type === "life") {
      lives = Math.min(5, lives + 1);
      TechnoAudio.bonus();
      popup(it.x, it.y, "חיים נוספים!", "#9dffb0");
      addScore(10, it.x, it.y);
    } else if (it.type === "capsule") {
      catchCapsule(it);
    }
  }

  function catchCapsule(it) {
    const fact = it.fact;
    if (!fact) return;
    pendingFact = fact;
    waitingCapsule = true;
    running = false;
    score += 100;
    TechnoStorage.setHighScore("catch-spaceship", score);
    TechnoAudio.star();
    burst(it.x, it.y, fact.topic === "כדור הארץ" ? "#5ec8ff" : "#ffd36a", 26, { glow: true });
    popup(it.x, it.y, "+100 כמוסת ידע", "#ffe27a");
    saveFact(fact.id);
    document.getElementById("capsule-kicker").textContent = fact.topic === "כדור הארץ" ? "כמוסת ידע · כדור הארץ" : "כמוסת ידע · החלל";
    document.getElementById("capsule-title").textContent = fact.topic === "כדור הארץ" ? "גיליתם עובדת כדור הארץ!" : "גיליתם עובדת חלל!";
    document.getElementById("capsule-headline").textContent = fact.title;
    document.getElementById("capsule-text").textContent = fact.text;
    show(overlayCapsule, true);
    updateHud();
  }

  function continueAfterCapsule() {
    if (!waitingCapsule) return;
    waitingCapsule = false;
    pendingFact = null;
    show(overlayCapsule, false);
    grace = 1.5;
    running = !over;
    updateHud();
  }

  function renderFactsAlbum(selectedId) {
    const have = collectedFactIds();
    document.getElementById("facts-count").textContent = "נאספו " + have.length + " מתוך 30";
    const grid = document.getElementById("facts-grid");
    grid.innerHTML = FACT_BANK.map(function (fact) {
      const open = have.indexOf(fact.id) !== -1;
      const color = fact.topic === "כדור הארץ" ? "#2f86c8" : "#d4a017";
      return '<button class="collect-card' + (open ? "" : " is-locked") + '" type="button" data-fact="' + fact.id + '"' + (open ? "" : " disabled") + ">" +
        '<div class="mini-badge" style="background:' + color + '">' + (open ? (fact.topic === "כדור הארץ" ? "ארץ" : "חלל") : "?") + "</div>" +
        "<strong>" + (open ? fact.title : "עדיין לא התגלתה") + "</strong>" +
        "<span>" + (open ? fact.topic : "תפסו כמוסת ידע") + "</span>" +
        "</button>";
    }).join("");
    const detail = document.getElementById("facts-detail");
    const fact = selectedId ? SpaceFacts.byId(selectedId) : null;
    if (fact && have.indexOf(fact.id) !== -1) {
      detail.hidden = false;
      detail.innerHTML = "<strong>" + fact.title + "</strong><p>" + fact.topic + "</p><p>" + fact.text + "</p>";
    } else {
      detail.hidden = true;
      detail.innerHTML = "";
    }
    grid.querySelectorAll("[data-fact]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        TechnoAudio.click();
        renderFactsAlbum(btn.getAttribute("data-fact"));
      });
    });
  }

  function openFactsAlbum() {
    factsOpen = true;
    renderFactsAlbum(null);
    show(overlayFacts, true);
    TechnoAudio.click();
  }

  function closeFactsAlbum() {
    factsOpen = false;
    show(overlayFacts, false);
  }

  function update(dt) {
    const t = dt / 16.67;
    time += dt;
    starsBg.forEach(function (s) {
      s.y += s.s * t * (1 + level * 0.05);
      s.tw += 0.06 * t;
      if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
    });
    dust.forEach(function (d) {
      d.x += d.vx * t;
      d.y += d.vy * t * (1 + level * 0.04);
      if (d.y > H + 8) { d.y = -8; d.x = Math.random() * W; }
      if (d.x < -8) d.x = W + 8;
      if (d.x > W + 8) d.x = -8;
    });

    let target = player.x;
    if (keys.left) target -= 9.2 * t * difficulty.speed;
    if (keys.right) target += 9.2 * t * difficulty.speed;
    if (mouseX != null && !keys.left && !keys.right) target = mouseX;
    player.prevX = player.x;
    player.x += (target - player.x) * Math.min(1, 0.28 * t + 0.18);
    player.x = TechnoShared.clamp(player.x, 54, W - 54);
    player.y = H - 86;
    player.vx = player.x - player.prevX;
    player.bank += (TechnoShared.clamp(player.vx * 0.08, -0.28, 0.28) - player.bank) * 0.18 * t;

    if (running) {
      for (let i = 0; i < 3; i++) {
        particles.push({
          x: player.x - 22 + Math.random() * 6,
          y: player.y + 18 + Math.random() * 6,
          vx: TechnoShared.rand(-0.4, 0.2),
          vy: TechnoShared.rand(1.6, 3.2),
          life: 0.7,
          color: Math.random() < 0.5 ? "#7ef0ff" : "#ffb15a",
          r: TechnoShared.rand(1.4, 3.2),
          glow: true
        });
        particles.push({
          x: player.x + 22 + Math.random() * 6,
          y: player.y + 18 + Math.random() * 6,
          vx: TechnoShared.rand(-0.2, 0.4),
          vy: TechnoShared.rand(1.6, 3.2),
          life: 0.7,
          color: Math.random() < 0.5 ? "#7ef0ff" : "#ff8a3a",
          r: TechnoShared.rand(1.4, 3.2),
          glow: true
        });
      }
    }

    ["magnet", "dbl"].forEach(function (k) {
      if (power[k] > 0) power[k] = Math.max(0, power[k] - dt / 1000);
    });
    if (grace > 0) grace = Math.max(0, grace - dt / 1000);

    spawnTimer += dt;
    capsuleTimer += dt;
    const interval = Math.max(240, 620 / (difficulty.spawn + level * 0.06));
    if (spawnTimer > interval) {
      spawnTimer = 0;
      spawnItem();
      if (level > 3 && Math.random() < 0.28) spawnItem();
    }
    if (capsuleTimer > capsuleWait) {
      capsuleTimer = 0;
      capsuleWait = 12000 + Math.random() * 3000;
      spawnCapsule();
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
      it.bob += 0.08 * t;
      if (it.type === "meteor" && Math.random() < 0.55) {
        particles.push({
          x: it.x + TechnoShared.rand(-6, 6),
          y: it.y - it.r * 0.4,
          vx: TechnoShared.rand(-0.4, 0.4),
          vy: TechnoShared.rand(-1.6, -0.4),
          life: 0.55,
          color: Math.random() < 0.5 ? "#ff9a3a" : "#ffd36a",
          r: TechnoShared.rand(1.2, 2.8),
          glow: true
        });
      }
      if (it.type === "star" && Math.random() < 0.35) {
        particles.push({
          x: it.x,
          y: it.y + 8,
          vx: TechnoShared.rand(-0.3, 0.3),
          vy: TechnoShared.rand(0.2, 0.8),
          life: 0.45,
          color: "#ffe27a",
          r: TechnoShared.rand(0.8, 1.8),
          glow: true
        });
      }
      const hit = Math.abs(it.x - player.x) < player.w * 0.48 + it.r * 0.45 &&
        Math.abs(it.y - player.y) < player.h * 0.7 + it.r * 0.45;
      if (hit) {
        catchItem(it);
        items.splice(i, 1);
        continue;
      }
      if (it.y > H + 40) {
        if (it.type !== "meteor" && it.type !== "capsule") combo = 0;
        items.splice(i, 1);
        updateHud();
      }
    }

    particles.forEach(function (p) {
      p.x += p.vx * t;
      p.y += p.vy * t;
      p.vy += 0.04 * t;
      p.life -= 0.03 * t;
    });
    particles = particles.filter(function (p) { return p.life > 0; });
    popups.forEach(function (p) {
      p.y -= 0.75 * t;
      p.life -= 0.018 * t;
      p.scale += (1.08 - p.scale) * 0.12 * t;
    });
    popups = popups.filter(function (p) { return p.life > 0; });
    if (shake > 0) shake *= 0.86;
    if (flash > 0) flash -= 0.02 * t;
  }

  function drawCover(img) {
    if (!img.complete || !img.naturalWidth) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#0d1b33");
      g.addColorStop(1, "#1d4e78");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    const ir = img.naturalWidth / img.naturalHeight;
    const cr = W / H;
    let dw, dh, dx, dy;
    if (cr > ir) {
      dw = W; dh = W / ir; dx = 0; dy = (H - dh) / 2;
    } else {
      dh = H; dw = H * ir; dy = 0; dx = (W - dw) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.fillStyle = "rgba(6, 10, 24, 0.18)";
    ctx.fillRect(0, 0, W, H);
  }

  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function drawPlayer() {
    const now = time;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.bank);
    ctx.scale(1.18, 1.18);

    if (power.magnet > 0) {
      for (let i = 0; i < 3; i++) {
        const pulse = 62 + i * 12 + Math.sin(now / 140 + i) * 5;
        ctx.beginPath();
        ctx.arc(0, 0, pulse, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(186, 140, 255," + (0.28 - i * 0.06) + ")";
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }

    if (power.shield > 0) {
      const bubble = ctx.createRadialGradient(-8, -10, 8, 0, 0, 58);
      bubble.addColorStop(0, "rgba(180, 230, 255, 0.18)");
      bubble.addColorStop(0.7, "rgba(86, 180, 255, 0.12)");
      bubble.addColorStop(1, "rgba(120, 220, 255, 0.55)");
      ctx.fillStyle = bubble;
      ctx.beginPath();
      ctx.ellipse(0, 0, 62, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(180, 240, 255, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-16, -14, 14, 7, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fill();
    }

    const flame = 16 + Math.sin(now / 50) * 5;
    [-24, 24].forEach(function (tx) {
      const fg = ctx.createLinearGradient(tx, 16, tx, 16 + flame + 18);
      fg.addColorStop(0, "rgba(255, 240, 180, 0.95)");
      fg.addColorStop(0.35, "rgba(255, 150, 50, 0.9)");
      fg.addColorStop(1, "rgba(80, 220, 255, 0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(tx - 7, 16);
      ctx.quadraticCurveTo(tx, 18 + flame + 16, tx + 7, 16);
      ctx.closePath();
      ctx.fill();
    });

    ctx.shadowColor = "rgba(80, 220, 255, 0.55)";
    ctx.shadowBlur = 16;
    const hull = ctx.createLinearGradient(0, -28, 0, 26);
    hull.addColorStop(0, "#f4fbff");
    hull.addColorStop(0.35, "#c5d7e6");
    hull.addColorStop(0.7, "#7f97ab");
    hull.addColorStop(1, "#4d6476");
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(-58, 8);
    ctx.quadraticCurveTo(-40, 28, 0, 30);
    ctx.quadraticCurveTo(40, 28, 58, 8);
    ctx.lineTo(46, -6);
    ctx.quadraticCurveTo(28, -18, 18, -10);
    ctx.lineTo(-18, -10);
    ctx.quadraticCurveTo(-28, -18, -46, -6);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = "#5ce7ff";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = "#3ec8e0";
    ctx.beginPath();
    ctx.moveTo(-52, 4);
    ctx.lineTo(-70, 16);
    ctx.lineTo(-44, 14);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(52, 4);
    ctx.lineTo(70, 16);
    ctx.lineTo(44, 14);
    ctx.closePath();
    ctx.fill();

    const glass = ctx.createLinearGradient(0, -24, 0, 4);
    glass.addColorStop(0, "rgba(210, 245, 255, 0.95)");
    glass.addColorStop(0.45, "rgba(70, 150, 210, 0.85)");
    glass.addColorStop(1, "rgba(20, 50, 90, 0.9)");
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(0, -12, 24, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(180, 240, 255, 0.8)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.ellipse(-8, -18, 8, 3.5, -0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#5ce7ff";
    roundRectPath(-8, 6, 16, 6, 3);
    ctx.fill();
    ctx.restore();
  }

  function drawStarShape(r) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      const b = a + Math.PI / 5;
      ctx.lineTo(Math.cos(b) * r * 0.42, Math.sin(b) * r * 0.42);
    }
    ctx.closePath();
  }

  function drawItem(it) {
    ctx.save();
    ctx.translate(it.x, it.y + Math.sin(it.bob) * 3);
    if (it.type === "meteor") {
      ctx.rotate(it.rot);
      ctx.shadowColor = "rgba(255, 120, 40, 0.55)";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      it.shape.forEach(function (p, i) {
        const x = p.x * it.r, y = p.y * it.r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      const rock = ctx.createRadialGradient(-it.r * 0.3, -it.r * 0.35, 4, 0, 0, it.r);
      rock.addColorStop(0, "#d7b08a");
      rock.addColorStop(0.45, "#8a5a3a");
      rock.addColorStop(1, "#3d2418");
      ctx.fillStyle = rock;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 140, 50, 0.85)";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = "rgba(40, 22, 16, 0.45)";
      ctx.beginPath();
      ctx.ellipse(-it.r * 0.22, -it.r * 0.08, it.r * 0.18, it.r * 0.12, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(it.r * 0.2, it.r * 0.16, it.r * 0.14, it.r * 0.1, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 190, 120, 0.28)";
      ctx.beginPath();
      ctx.ellipse(-it.r * 0.28, -it.r * 0.3, it.r * 0.16, it.r * 0.1, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (it.type === "ship") {
      ctx.rotate(it.rot * 0.25);
      const pal = it.palette;
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 16;
      const body = ctx.createLinearGradient(0, -14, 0, 14);
      body.addColorStop(0, pal.dome);
      body.addColorStop(0.45, pal.hull);
      body.addColorStop(1, pal.hull2);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 2, 26, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = pal.hull2;
      ctx.beginPath();
      ctx.ellipse(0, 6, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      const dome = ctx.createRadialGradient(-4, -8, 2, 0, -4, 12);
      dome.addColorStop(0, "#ffffff");
      dome.addColorStop(0.4, pal.dome);
      dome.addColorStop(1, pal.hull);
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.ellipse(0, -5, 11, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff6b0";
      [[-12, 3], [0, 5], [12, 3]].forEach(function (p) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 2.1, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (it.type === "star") {
      ctx.rotate(it.rot * 0.4);
      ctx.shadowColor = "rgba(255, 210, 70, 0.8)";
      ctx.shadowBlur = 18;
      const gold = ctx.createRadialGradient(-4, -5, 2, 0, 0, 18);
      gold.addColorStop(0, "#fff6c2");
      gold.addColorStop(0.45, "#ffd24a");
      gold.addColorStop(1, "#e09a12");
      ctx.fillStyle = gold;
      drawStarShape(17);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      drawStarShape(8);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-10, 0); ctx.lineTo(10, 0);
      ctx.moveTo(0, -10); ctx.lineTo(0, 10);
      ctx.stroke();
    } else if (it.type === "capsule") {
      const earth = it.topic === "כדור הארץ";
      const pulse = 1 + Math.sin(it.bob * 2) * 0.08;
      ctx.scale(pulse, pulse);
      ctx.shadowColor = earth ? "#5ec8ff" : "#ffd36a";
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.strokeStyle = earth ? "rgba(120, 220, 255, 0.7)" : "rgba(255, 214, 90, 0.75)";
      ctx.lineWidth = 3;
      ctx.stroke();
      const orb = ctx.createRadialGradient(-7, -8, 3, 0, 0, 22);
      if (earth) {
        orb.addColorStop(0, "#f4ffff");
        orb.addColorStop(0.35, "#5ec8ff");
        orb.addColorStop(1, "#1d5f9a");
      } else {
        orb.addColorStop(0, "#fff8dc");
        orb.addColorStop(0.35, "#ffd36a");
        orb.addColorStop(1, "#c47a10");
      }
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff";
      ctx.fillRect(-7, -8, 14, 11);
      ctx.fillStyle = earth ? "#1d5f9a" : "#8a5410";
      ctx.fillRect(-5, -6, 10, 1.6);
      ctx.fillRect(-5, -3, 10, 1.6);
      ctx.fillRect(-5, 0, 7, 1.6);
      ctx.fillStyle = "#fff6b0";
      ctx.beginPath();
      ctx.arc(10, -12, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const colors = {
        magnet: ["#d7b6ff", "#7a4dcc"],
        double: ["#ffd08a", "#e06a12"],
        shield: ["#b7e4ff", "#2f86c8"],
        life: ["#c8f5a8", "#4f9a22"]
      };
      const pair = colors[it.type];
      const pulse = 1 + Math.sin(it.bob * 2) * 0.06;
      ctx.scale(pulse, pulse);
      ctx.shadowColor = pair[0];
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.strokeStyle = pair[0];
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const orb = ctx.createRadialGradient(-6, -7, 3, 0, 0, 18);
      orb.addColorStop(0, "#ffffff");
      orb.addColorStop(0.28, pair[0]);
      orb.addColorStop(1, pair[1]);
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff";
      ctx.font = "bold 13px Rubik, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (it.type === "magnet") {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 1, 6, Math.PI, 0);
        ctx.stroke();
        ctx.fillRect(-7.5, 0, 3, 7);
        ctx.fillRect(4.5, 0, 3, 7);
      } else if (it.type === "double") {
        ctx.fillText("2×", 0, 1);
      } else if (it.type === "shield") {
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(7, -4);
        ctx.lineTo(6, 4);
        ctx.lineTo(0, 9);
        ctx.lineTo(-6, 4);
        ctx.lineTo(-7, -4);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-2, -8, 4, 16);
        ctx.fillRect(-8, -2, 16, 4);
      }
    }
    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shake > 0.4) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawCover(bgImage);
    starsBg.forEach(function (s) {
      const tw = 0.45 + Math.sin(s.tw) * 0.4;
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = s.layer === 2 ? "#fff6d0" : "#ffffff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    dust.forEach(function (d) {
      ctx.globalAlpha = d.a;
      ctx.fillStyle = "#d7c8ff";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    items.forEach(drawItem);
    drawPlayer();
    particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life);
      if (p.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });
    ctx.globalAlpha = 1;
    popups.forEach(function (p) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.scale(p.scale, p.scale);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = "rgba(8,12,24,0.55)";
      ctx.lineWidth = 4;
      ctx.font = "bold 22px Rubik, sans-serif";
      ctx.textAlign = "center";
      ctx.strokeText(p.text, 0, 0);
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    if (grace > 0) {
      ctx.strokeStyle = "rgba(180, 240, 255, 0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(player.x, player.y, 70, 52, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (power.dbl > 0 || power.magnet > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "700 16px Rubik, sans-serif";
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
    else time += dt;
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
    show(overlayCapsule, false);
    show(overlayFacts, false);
    running = true;
    canvas.focus();
  }

  function togglePause() {
    if (!running && !paused) return;
    if (waitingFact || waitingCapsule || factsOpen || over || overlayStart.classList.contains("show")) return;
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
    waitingCapsule = false;
    factsOpen = false;
    pendingFact = null;
    show(overlayPause, false);
    show(overlayOver, false);
    show(overlayFact, false);
    show(overlayCapsule, false);
    show(overlayFacts, false);
    show(overlayStart, true);
    document.getElementById("btn-pause").textContent = "השהיה";
    refreshFactButtons();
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
  document.getElementById("btn-capsule").addEventListener("click", continueAfterCapsule);
  document.getElementById("btn-facts").addEventListener("click", openFactsAlbum);
  document.getElementById("btn-facts-over").addEventListener("click", openFactsAlbum);
  document.getElementById("btn-facts-close").addEventListener("click", closeFactsAlbum);
  function home() { TechnoShared.goHome("../../index.html"); }
  document.getElementById("btn-home").addEventListener("click", home);
  document.getElementById("btn-home-2").addEventListener("click", home);
  document.getElementById("btn-home-3").addEventListener("click", home);
  TechnoShared.bindMute(document.getElementById("btn-mute"));

  window.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "ש") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "ג") keys.right = true;
    if (waitingCapsule && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      continueAfterCapsule();
      return;
    }
    if (factsOpen && (e.key === "Escape" || e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      closeFactsAlbum();
      return;
    }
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
      player.y = H - 86;
      makeStars();
    }
  });

  resize();
  resetGame();
  updateHud();
  refreshFactButtons();
  raf = requestAnimationFrame(loop);
})();
