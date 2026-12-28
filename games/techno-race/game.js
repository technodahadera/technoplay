(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayOver = document.getElementById("overlay-over");
  const banner = document.getElementById("question-banner");

  const DIFF = {
    easy: { base: 4.2, max: 8.2, dist: 1800, obstacle: 0.55, rival: 0.85, label: "קל" },
    mid: { base: 5.1, max: 9.6, dist: 2200, obstacle: 0.75, rival: 1, label: "בינוני" },
    hard: { base: 6.0, max: 11.2, dist: 2600, obstacle: 0.95, rival: 1.15, label: "מאתגר" }
  };

  const COLORS = ["#e7185f", "#56a2d9", "#8ec038", "#7e65aa", "#ec6707"];
  let W = 1280, H = 720;
  let diffKey = "mid";
  let difficulty = DIFF.mid;
  let running = false, paused = false, over = false;
  let last = 0;
  let keys = { left: false, right: false, up: false, down: false };
  let player, rivals, objects, particles, popups;
  let roadOffset = 0, distance = 0, score = 0, speed = 5, boost = 0, slow = 0;
  let spawnAt = 0, gateAt = 0, question = null, gateActive = false, gateResolved = false;
  let finishSpawned = false, finished = false;
  let laneCooldown = 0;
  let engineTick = 0;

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

  function roadGeom() {
    const roadW = Math.min(520, W * 0.62);
    const left = (W - roadW) / 2;
    return { roadW, left, laneW: roadW / 3 };
  }

  function laneX(lane, t) {
    const g = roadGeom();
    const depth = t == null ? 1 : t;
    const bottom = g.left + g.laneW * (lane + 0.5);
    const horizon = W * 0.5 + (lane - 1) * 28;
    return horizon + (bottom - horizon) * depth;
  }

  function show(el, on) { el.classList.toggle("show", on); }

  function reset() {
    player = { lane: 1, x: 0, y: 0, wobble: 0 };
    rivals = [
      { lane: 0, z: 420, speed: 4.4 * difficulty.rival, color: COLORS[1], name: "נועה" },
      { lane: 2, z: 680, speed: 4.7 * difficulty.rival, color: COLORS[2], name: "יואב" },
      { lane: 1, z: 980, speed: 4.2 * difficulty.rival, color: COLORS[3], name: "מאיה" }
    ];
    objects = [];
    particles = [];
    popups = [];
    roadOffset = 0;
    distance = 0;
    score = 0;
    speed = difficulty.base;
    boost = 0;
    slow = 0;
    spawnAt = 280;
    gateAt = 520;
    question = null;
    gateActive = false;
    gateResolved = false;
    finishSpawned = false;
    finished = false;
    over = false;
    paused = false;
    player.y = H - 120;
    player.x = laneX(1, 1);
    updateHud();
  }

  function place() {
    const ahead = rivals.filter(function (r) { return r.z > 40; }).length;
    return Math.min(4, 1 + ahead);
  }

  function updateHud() {
    document.getElementById("hud-score").textContent = "ניקוד: " + TechnoShared.formatScore(score);
    document.getElementById("hud-speed").textContent = "מהירות: " + Math.round(speed * 18);
    document.getElementById("hud-dist").textContent = "נותרו: " + Math.max(0, Math.round(difficulty.dist - distance)) + " מ׳";
    document.getElementById("hud-place").textContent = "מקום: " + place();
    document.getElementById("hud-best").textContent = "שיא: " + TechnoShared.formatScore(TechnoStorage.getHighScore("techno-race"));
  }

  function popup(text, color) {
    popups.push({ x: player.x, y: player.y - 40, text, color, life: 1 });
  }

  function burst(x, y, color) {
    for (let i = 0; i < 12; i++) {
      particles.push({
        x, y,
        vx: TechnoShared.rand(-3, 3),
        vy: TechnoShared.rand(-3, 2),
        life: 1,
        color
      });
    }
  }

  function spawnObject() {
    if (gateActive || distance > difficulty.dist - 180) return;
    const lane = TechnoShared.randInt(0, 2);
    const roll = Math.random();
    let type = "coin";
    if (roll < 0.28 * difficulty.obstacle) type = "cone";
    else if (roll < 0.4 * difficulty.obstacle) type = "barrier";
    else if (roll < 0.52) type = "pad";
    objects.push({ type, lane, z: 980, taken: false });
  }

  function spawnGate() {
    question = TechnoQuestions.makeQuestion(diffKey);
    gateActive = true;
    gateResolved = false;
    objects.push({ type: "gate", lane: 0, z: 1100, taken: false, question: question });
    const q = document.getElementById("q-text");
    q.innerHTML = "";
    if (question.math) {
      q.setAttribute("dir", "ltr");
      q.classList.add("ltr");
      q.textContent = question.text;
    } else {
      q.setAttribute("dir", "rtl");
      q.classList.remove("ltr");
      q.textContent = question.text;
    }
    banner.classList.add("show");
  }

  function resolveGate() {
    if (!gateActive || gateResolved || !question) return;
    gateResolved = true;
    gateActive = false;
    banner.classList.remove("show");
    if (player.lane === question.correctLane) {
      boost = 2.4;
      score += 80;
      TechnoAudio.boost();
      popup("טורבו! תשובה נכונה", "#8ec038");
      burst(player.x, player.y, "#fecc0f");
    } else {
      slow = 1.6;
      TechnoAudio.wrong();
      popup("כמעט! התשובה: " + question.answer, "#e7185f");
    }
    TechnoStorage.setHighScore("techno-race", score);
    updateHud();
  }

  function hitObstacle() {
    slow = 1.3;
    speed = Math.max(difficulty.base * 0.7, speed - 2.2);
    TechnoAudio.hit();
    popup("זהירות!", "#ec6707");
    burst(player.x, player.y, "#ec6707");
  }

  function finishRace() {
    if (finished) return;
    finished = true;
    over = true;
    running = false;
    const p = place();
    const bonus = p === 1 ? 300 : p === 2 ? 180 : 80;
    score += bonus + Math.round(speed * 10);
    const best = TechnoStorage.setHighScore("techno-race", score);
    TechnoAudio.win();
    document.getElementById("over-title").textContent = p === 1 ? "ניצחון! מקום ראשון" : "הגעתם לקו הסיום";
    document.getElementById("over-text").textContent =
      "מקום " + p + " · ניקוד " + TechnoShared.formatScore(score) +
      " · שיא מקומי " + TechnoShared.formatScore(best);
    show(overlayOver, true);
    updateHud();
  }

  function update(dt) {
    const t = dt / 16.67;
    if (laneCooldown > 0) laneCooldown -= dt;
    const targetX = laneX(player.lane, 1);
    player.x += (targetX - player.x) * Math.min(1, 0.22 * t + 0.12);
    player.y = H - 120;
    player.wobble += 0.2 * t;

    let targetSpeed = difficulty.base + Math.min(2.4, distance / 900);
    if (keys.up) targetSpeed += 1.6;
    if (keys.down) targetSpeed -= 1.8;
    if (boost > 0) { targetSpeed += 3.2; boost -= dt / 1000; }
    if (slow > 0) { targetSpeed -= 2.1; slow -= dt / 1000; }
    targetSpeed = TechnoShared.clamp(targetSpeed, 2.4, difficulty.max + 3);
    speed += (targetSpeed - speed) * 0.08 * t;

    const dz = speed * t * 1.15;
    distance += dz * 0.55;
    roadOffset = (roadOffset + dz) % 80;
    score += Math.round(dz * 0.08);
    engineTick += dt;
    if (engineTick > 180) { engineTick = 0; TechnoAudio.engine(); }

    rivals.forEach(function (r) {
      r.z -= (speed - r.speed) * t * 1.15;
      if (r.z < -80) {
        r.z = 900 + Math.random() * 400;
        r.lane = TechnoShared.randInt(0, 2);
        r.speed = (4 + Math.random() * 1.6) * difficulty.rival;
      }
      if (r.z > 1400) r.z = 200;
    });

    spawnAt -= dz;
    gateAt -= dz;
    if (spawnAt <= 0) {
      spawnObject();
      spawnAt = 160 + Math.random() * 140;
    }
    if (!gateActive && gateAt <= 0 && distance < difficulty.dist - 260) {
      spawnGate();
      gateAt = 620 + Math.random() * 180;
    }
    if (!finishSpawned && distance >= difficulty.dist - 40) {
      finishSpawned = true;
      objects.push({ type: "finish", lane: 1, z: 980, taken: false });
    }

    for (let i = objects.length - 1; i >= 0; i--) {
      const o = objects[i];
      o.z -= dz;
      const near = o.z < 70 && o.z > -20;
      if (o.type === "gate") {
        if (!gateResolved && o.z < 90) resolveGate();
        if (o.z < -40) objects.splice(i, 1);
        continue;
      }
      if (o.type === "finish" && o.z < 50) {
        finishRace();
        objects.splice(i, 1);
        continue;
      }
      if (!o.taken && near && o.lane === player.lane) {
        o.taken = true;
        if (o.type === "coin") {
          score += 25;
          TechnoAudio.coin();
          popup("+25", "#fecc0f");
          burst(player.x, player.y - 10, "#fecc0f");
        } else if (o.type === "pad") {
          boost = 1.6;
          score += 20;
          TechnoAudio.boost();
          popup("האצה!", "#51b6bc");
        } else {
          hitObstacle();
        }
        objects.splice(i, 1);
      } else if (o.z < -50) {
        objects.splice(i, 1);
      }
    }

    particles.forEach(function (p) {
      p.x += p.vx * t; p.y += p.vy * t; p.life -= 0.03 * t;
    });
    particles = particles.filter(function (p) { return p.life > 0; });
    popups.forEach(function (p) { p.y -= 0.8 * t; p.life -= 0.02 * t; });
    popups = popups.filter(function (p) { return p.life > 0; });
    updateHud();
  }

  function project(z) {
    const horizon = H * 0.28;
    const t = TechnoShared.clamp(1 - z / 1100, 0, 1);
    const y = horizon + (H - horizon) * (t * t);
    const scale = 0.18 + t * 0.92;
    return { y, scale, t };
  }

  function drawRoad() {
    const g = roadGeom();
    ctx.fillStyle = "#1a2433";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#243044";
    ctx.fillRect(0, 0, W, H * 0.28);
    ctx.fillStyle = "#8ec038";
    ctx.fillRect(0, H * 0.28, W, H);

    const horizon = H * 0.28;
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - 40, horizon);
    ctx.lineTo(W * 0.5 + 40, horizon);
    ctx.lineTo(g.left + g.roadW + 40, H);
    ctx.lineTo(g.left - 40, H);
    ctx.closePath();
    ctx.fillStyle = "#3a4254";
    ctx.fill();

    ctx.strokeStyle = "#f4f1ea";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - 40, horizon);
    ctx.lineTo(g.left - 40, H);
    ctx.moveTo(W * 0.5 + 40, horizon);
    ctx.lineTo(g.left + g.roadW + 40, H);
    ctx.stroke();

    for (let z = -roadOffset; z < 1100; z += 80) {
      const a = project(z);
      const b = project(z + 36);
      const y1 = a.y, y2 = b.y;
      const w1 = 40 + a.t * (g.roadW / 2);
      ctx.strokeStyle = "rgba(254,204,15,0.9)";
      ctx.lineWidth = 3 + a.t * 4;
      for (let lane = 1; lane <= 2; lane++) {
        const xh = W * 0.5 + (lane - 1.5) * 26;
        const xb = g.left + g.laneW * lane;
        const x1 = xh + (xb - xh) * a.t;
        const x2 = xh + (xb - xh) * b.t;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    if (speed > 7) {
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const x = (i * 137 + roadOffset * 3) % W;
        ctx.beginPath();
        ctx.moveTo(x, H * 0.3);
        ctx.lineTo(x + 20, H);
        ctx.stroke();
      }
    }
  }

  function drawCar(x, y, scale, color, playerCar) {
    const w = 54 * scale;
    const h = 86 * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(0, h * 0.42, w * 0.55, 8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    roundRect(-w / 2, -h / 2, w, h, 10 * scale);
    ctx.fill();
    ctx.fillStyle = "#d9f4f6";
    roundRect(-w * 0.32, -h * 0.28, w * 0.64, h * 0.28, 6 * scale);
    ctx.fill();
    ctx.fillStyle = "#1b1f27";
    ctx.fillRect(-w * 0.48, -h * 0.18, 8 * scale, 16 * scale);
    ctx.fillRect(w * 0.48 - 8 * scale, -h * 0.18, 8 * scale, 16 * scale);
    ctx.fillRect(-w * 0.48, h * 0.18, 8 * scale, 16 * scale);
    ctx.fillRect(w * 0.48 - 8 * scale, h * 0.18, 8 * scale, 16 * scale);
    if (playerCar) {
      ctx.fillStyle = "#fecc0f";
      ctx.fillRect(-6 * scale, h * 0.28, 12 * scale, 8 * scale);
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function draw() {
    drawRoad();
    const g = roadGeom();
    const drawables = [];
    objects.forEach(function (o) { drawables.push({ z: o.z, kind: "obj", ref: o }); });
    rivals.forEach(function (r) { drawables.push({ z: r.z, kind: "rival", ref: r }); });
    drawables.sort(function (a, b) { return b.z - a.z; });

    drawables.forEach(function (d) {
      const p = project(d.z);
      if (p.t <= 0) return;
      if (d.kind === "rival") {
        const r = d.ref;
        const x = laneX(r.lane, p.t);
        drawCar(x, p.y, p.scale, r.color, false);
      } else {
        const o = d.ref;
        if (o.type === "gate") {
          const y = p.y;
          for (let lane = 0; lane < 3; lane++) {
            const x = laneX(lane, p.t);
            ctx.fillStyle = lane === 0 ? "#56a2d9" : lane === 1 ? "#7e65aa" : "#ec6707";
            const ww = Math.max(54, 96 * p.scale);
            const hh = Math.max(32, 52 * p.scale);
            ctx.fillRect(x - ww / 2, y - hh, ww, hh);
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 2;
            ctx.strokeRect(x - ww / 2, y - hh, ww, hh);
            ctx.fillStyle = "#fff";
            ctx.font = "bold " + Math.max(16, 22 * p.scale) + "px Rubik, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            const label = o.question.options[lane];
            ctx.save();
            ctx.direction = o.question.math ? "ltr" : "rtl";
            ctx.fillText(label, x, y - hh / 2);
            ctx.restore();
          }
        } else if (o.type === "finish") {
          ctx.fillStyle = "#fff";
          ctx.fillRect(g.left, p.y - 18 * p.scale, g.roadW, 18 * p.scale);
          for (let i = 0; i < 12; i++) {
            ctx.fillStyle = i % 2 ? "#111" : "#fff";
            ctx.fillRect(g.left + i * (g.roadW / 12), p.y - 18 * p.scale, g.roadW / 12, 18 * p.scale);
          }
          ctx.fillStyle = "#494948";
          ctx.font = "bold 20px Rubik, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("סיום", W / 2, p.y - 28 * p.scale);
        } else {
          const x = laneX(o.lane, p.t);
          if (o.type === "coin") {
            ctx.fillStyle = "#fecc0f";
            ctx.beginPath();
            ctx.arc(x, p.y - 16 * p.scale, 14 * p.scale, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ec6707";
            ctx.font = "bold " + Math.max(10, 14 * p.scale) + "px Rubik, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("₪", x, p.y - 12 * p.scale);
          } else if (o.type === "pad") {
            ctx.fillStyle = "#51b6bc";
            ctx.fillRect(x - 28 * p.scale, p.y - 10 * p.scale, 56 * p.scale, 16 * p.scale);
            ctx.fillStyle = "#fff";
            ctx.font = "bold 12px Rubik, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("טורבו", x, p.y);
          } else if (o.type === "cone") {
            ctx.fillStyle = "#ec6707";
            ctx.beginPath();
            ctx.moveTo(x, p.y - 28 * p.scale);
            ctx.lineTo(x + 14 * p.scale, p.y);
            ctx.lineTo(x - 14 * p.scale, p.y);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = "#e7185f";
            ctx.fillRect(x - 30 * p.scale, p.y - 16 * p.scale, 60 * p.scale, 16 * p.scale);
            ctx.fillStyle = "#fff";
            ctx.fillRect(x - 30 * p.scale, p.y - 10 * p.scale, 60 * p.scale, 4 * p.scale);
          }
        }
      }
    });

    drawCar(player.x, player.y + Math.sin(player.wobble) * 1.5, 1.15, "#e7185f", true);

    particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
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

    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = "600 16px Rubik, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("יעד: " + difficulty.dist + " מ׳", W - 16, H - 18);
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(32, ts - last || 16);
    last = ts;
    if (running && !paused && !over) update(dt);
    draw();
  }

  function start(key) {
    TechnoAudio.unlock();
    TechnoAudio.click();
    diffKey = key;
    difficulty = DIFF[key] || DIFF.mid;
    resize();
    reset();
    show(overlayStart, false);
    show(overlayOver, false);
    show(overlayPause, false);
    banner.classList.remove("show");
    running = true;
  }

  function togglePause() {
    if (overlayStart.classList.contains("show") || over) return;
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
    banner.classList.remove("show");
    show(overlayPause, false);
    show(overlayOver, false);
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
  function home() { TechnoShared.goHome("../../index.html"); }
  document.getElementById("btn-home").addEventListener("click", home);
  document.getElementById("btn-home-2").addEventListener("click", home);
  document.getElementById("btn-home-3").addEventListener("click", home);
  TechnoShared.bindMute(document.getElementById("btn-mute"));

  window.addEventListener("keydown", function (e) {
    if (["ArrowLeft", "a", "A", "ש"].includes(e.key)) {
      if (!keys.left && player && player.lane > 0) player.lane -= 1;
      keys.left = true;
    }
    if (["ArrowRight", "d", "D", "ג"].includes(e.key)) {
      if (!keys.right && player && player.lane < 2) player.lane += 1;
      keys.right = true;
    }
    if (["ArrowUp", "w", "W", "ץ"].includes(e.key)) keys.up = true;
    if (["ArrowDown", "s", "S", "ד"].includes(e.key)) keys.down = true;
    if (e.key === " " || e.key === "Escape" || e.key === "p" || e.key === "P") {
      e.preventDefault();
      togglePause();
    }
  });
  window.addEventListener("keyup", function (e) {
    if (["ArrowLeft", "a", "A", "ש"].includes(e.key)) keys.left = false;
    if (["ArrowRight", "d", "D", "ג"].includes(e.key)) keys.right = false;
    if (["ArrowUp", "w", "W", "ץ"].includes(e.key)) keys.up = false;
    if (["ArrowDown", "s", "S", "ד"].includes(e.key)) keys.down = false;
  });

  document.getElementById("touch-left").addEventListener("pointerdown", function () {
    if (player && player.lane > 0) player.lane -= 1;
  });
  document.getElementById("touch-right").addEventListener("pointerdown", function () {
    if (player && player.lane < 2) player.lane += 1;
  });

  canvas.addEventListener("pointerdown", function (e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    if (x < r.width / 2 && player.lane > 0) player.lane -= 1;
    if (x >= r.width / 2 && player.lane < 2) player.lane += 1;
  });

  window.addEventListener("resize", function () {
    resize();
    if (player) player.x = laneX(player.lane, 1);
  });

  resize();
  reset();
  requestAnimationFrame(loop);
})();
