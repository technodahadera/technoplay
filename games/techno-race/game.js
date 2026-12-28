(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayOver = document.getElementById("overlay-over");
  const overlayFigure = document.getElementById("overlay-figure");
  const overlayAlbum = document.getElementById("overlay-album");
  const banner = document.getElementById("question-banner");
  const FIGURES = (window.TechnoFigures && TechnoFigures.list) || [];

  const DIFF = {
    easy: { base: 3.6, max: 7.2, dist: 1700, obstacle: 0.42, rival: 0.72, spawn: 1.18, label: "כיתה ג׳" },
    mid: { base: 4.8, max: 9.0, dist: 2100, obstacle: 0.7, rival: 0.95, spawn: 1, label: "כיתה ד׳" },
    hard: { base: 6.0, max: 11.2, dist: 2600, obstacle: 0.98, rival: 1.18, spawn: 0.86, label: "כיתות ה׳–ו׳" }
  };

  const COLORS = [
    { body: "#ff4f9a", body2: "#c41868", glass: "#2a1630" },
    { body: "#4eb6ff", body2: "#1d6fb8", glass: "#10243a" },
    { body: "#9be04a", body2: "#4f8a1c", glass: "#1a2a12" },
    { body: "#b48cff", body2: "#6a48b0", glass: "#22183a" },
    { body: "#ff9a3a", body2: "#c45a10", glass: "#2a1a10" }
  ];

  const skyImage = new Image();
  skyImage.src = "../../assets/bg-race-skyline.jpg";

  let W = 1280, H = 720;
  let diffKey = "mid";
  let difficulty = DIFF.mid;
  let running = false, paused = false, over = false;
  let last = 0;
  let keys = { left: false, right: false, up: false, down: false };
  let player, rivals, objects, particles, popups, roadside;
  let roadOffset = 0, distance = 0, score = 0, speed = 5, boost = 0, slow = 0;
  let spawnAt = 0, gateAt = 0, pickupAt = 0, question = null, gateActive = false, gateResolved = false;
  let finishSpawned = false, finished = false;
  let laneCooldown = 0;
  let engineTick = 0;
  let time = 0;
  let learning = false;
  let pendingFigure = null;
  let racePassengers = [];
  let albumOpen = false;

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
    const roadW = Math.min(560, W * 0.64);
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

  function makeRoadside() {
    roadside = [];
    for (let i = 0; i < 22; i++) {
      roadside.push({
        z: i * 55,
        side: i % 2 === 0 ? -1 : 1,
        kind: i % 4
      });
    }
  }

  function reset() {
    player = { lane: 1, x: 0, y: 0, wobble: 0, tilt: 0, prevX: 0 };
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
    pickupAt = 340;
    question = null;
    gateActive = false;
    gateResolved = false;
    finishSpawned = false;
    finished = false;
    over = false;
    paused = false;
    learning = false;
    pendingFigure = null;
    racePassengers = [];
    player.y = H - 120;
    player.x = laneX(1, 1);
    player.prevX = player.x;
    makeRoadside();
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
    const last = racePassengers.length ? TechnoFigures.byId(racePassengers[racePassengers.length - 1]) : null;
    const hudPass = document.getElementById("hud-passenger");
    if (last) {
      hudPass.innerHTML = '<span class="pass-dot" style="background:' + last.accentColor + '">' + last.monogram.slice(0, 2) + "</span> נוסע: " + last.name;
    } else {
      hudPass.textContent = "נוסע: —";
    }
    refreshAlbumButtons();
  }

  function collectedIds() {
    const progress = TechnoStorage.getProgress("techno-race") || {};
    return Array.isArray(progress.figures) ? progress.figures.slice() : [];
  }

  function saveFigure(id) {
    const ids = collectedIds();
    if (ids.indexOf(id) === -1) ids.push(id);
    TechnoStorage.setProgress("techno-race", { figures: ids });
    return ids;
  }

  function refreshAlbumButtons() {
    const n = collectedIds().length;
    const label = "אלבום האישים: " + n + " / 15";
    const a = document.getElementById("btn-album");
    const b = document.getElementById("btn-album-over");
    if (a) a.textContent = label;
    if (b) b.textContent = label;
  }

  function pickFigure() {
    const have = collectedIds();
    const missing = FIGURES.filter(function (f) { return have.indexOf(f.id) === -1; });
    const pool = missing.length ? missing : FIGURES;
    return TechnoShared.choice(pool);
  }

  function spawnPickup() {
    if (gateActive || distance > difficulty.dist - 220) return;
    const busy = objects.some(function (o) { return o.type === "pickup" && o.z > 200; });
    if (busy) return;
    const figure = pickFigure();
    if (!figure) return;
    objects.push({
      type: "pickup",
      lane: TechnoShared.randInt(0, 2),
      z: 1040,
      taken: false,
      figure: figure,
      spin: 0
    });
  }

  function popup(text, color) {
    popups.push({ x: player.x, y: player.y - 40, text, color, life: 1 });
  }

  function burst(x, y, color) {
    for (let i = 0; i < 16; i++) {
      particles.push({
        x, y,
        vx: TechnoShared.rand(-3.4, 3.4),
        vy: TechnoShared.rand(-3.4, 2.2),
        life: 1,
        color,
        r: TechnoShared.rand(1.6, 3.4)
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
    objects.push({ type, lane, z: 980, taken: false, spin: Math.random() * Math.PI * 2 });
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
      popup("טורבו! תשובה נכונה", "#9dffb0");
      burst(player.x, player.y, "#fecc0f");
    } else {
      slow = 1.6;
      TechnoAudio.wrong();
      popup("כמעט! התשובה: " + question.answer, "#ff8aa8");
    }
    TechnoStorage.setHighScore("techno-race", score);
    updateHud();
  }

  function hitObstacle() {
    slow = 1.3;
    speed = Math.max(difficulty.base * 0.7, speed - 2.2);
    TechnoAudio.hit();
    popup("זהירות!", "#ffb15a");
    burst(player.x, player.y, "#ec6707");
  }

  function collectFigure(figure) {
    if (!figure || learning) return;
    pendingFigure = figure;
    learning = true;
    running = false;
    saveFigure(figure.id);
    if (racePassengers.indexOf(figure.id) === -1) racePassengers.push(figure.id);
    score += 60;
    TechnoAudio.star();
    burst(player.x, player.y - 20, "#fecc0f");
    burst(player.x, player.y - 10, "#5ce7ff");
    popup("העליתם את " + figure.name + "!", "#ffe27a");
    const badge = document.getElementById("figure-badge");
    badge.textContent = figure.monogram;
    badge.style.background = "radial-gradient(circle at 32% 28%, #fff6d0, " + figure.accentColor + ")";
    document.getElementById("figure-title").textContent = "העליתם לרכב את " + figure.name + "!";
    document.getElementById("figure-meta").innerHTML = figure.title + " · <span class=\"ltr\">" + figure.years + "</span> · " + figure.category;
    document.getElementById("figure-facts").innerHTML = figure.facts.map(function (fact) {
      return "<li>" + fact + "</li>";
    }).join("");
    show(overlayFigure, true);
    TechnoStorage.setHighScore("techno-race", score);
    updateHud();
  }

  function continueAfterFigure() {
    if (!learning) return;
    learning = false;
    pendingFigure = null;
    show(overlayFigure, false);
    boost = 2.2;
    score += 40;
    TechnoAudio.boost();
    popup("טורבו חגיגי!", "#9dffb0");
    running = !over;
    updateHud();
  }

  function renderAlbum(selectedId) {
    const have = collectedIds();
    document.getElementById("album-count").textContent = "נאספו " + have.length + " מתוך 15";
    const grid = document.getElementById("album-grid");
    grid.innerHTML = FIGURES.map(function (figure) {
      const open = have.indexOf(figure.id) !== -1;
      return '<button class="collect-card' + (open ? "" : " is-locked") + '" type="button" data-figure="' + figure.id + '"' + (open ? "" : " disabled") + ">" +
        '<div class="mini-badge" style="background:' + figure.accentColor + '">' + (open ? figure.monogram : "?") + "</div>" +
        "<strong>" + (open ? figure.name : "עדיין לא נאסף") + "</strong>" +
        "<span>" + (open ? figure.title : "המשיכו לאסוף במירוץ") + "</span>" +
        "</button>";
    }).join("");
    const detail = document.getElementById("album-detail");
    const figure = selectedId ? TechnoFigures.byId(selectedId) : null;
    if (figure && have.indexOf(figure.id) !== -1) {
      detail.hidden = false;
      detail.innerHTML = "<strong>" + figure.name + "</strong><p>" + figure.title + " · <span class=\"ltr\">" + figure.years + "</span></p><ol class='fact-list'>" +
        figure.facts.map(function (fact) { return "<li>" + fact + "</li>"; }).join("") + "</ol>";
    } else {
      detail.hidden = true;
      detail.innerHTML = "";
    }
    grid.querySelectorAll("[data-figure]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        TechnoAudio.click();
        renderAlbum(btn.getAttribute("data-figure"));
      });
    });
  }

  function openAlbum() {
    albumOpen = true;
    renderAlbum(null);
    show(overlayAlbum, true);
    TechnoAudio.click();
  }

  function closeAlbum() {
    albumOpen = false;
    show(overlayAlbum, false);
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
    time += dt;
    if (laneCooldown > 0) laneCooldown -= dt;
    const targetX = laneX(player.lane, 1);
    player.prevX = player.x;
    player.x += (targetX - player.x) * Math.min(1, 0.22 * t + 0.12);
    player.y = H - 120;
    player.wobble += 0.2 * t;
    player.tilt += (TechnoShared.clamp((player.x - player.prevX) * 0.08, -0.22, 0.22) - player.tilt) * 0.2 * t;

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

    roadside.forEach(function (r) {
      r.z -= dz;
      if (r.z < -40) r.z += 22 * 55;
    });

    if (boost > 0) {
      for (let i = 0; i < 3; i++) {
        particles.push({
          x: player.x + TechnoShared.rand(-16, 16),
          y: player.y + 28,
          vx: TechnoShared.rand(-0.8, 0.8),
          vy: TechnoShared.rand(1.8, 4.2),
          life: 0.7,
          color: Math.random() < 0.5 ? "#5ce7ff" : "#ff6ad5",
          r: TechnoShared.rand(1.6, 3.4)
        });
      }
    }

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
    pickupAt -= dz;
    if (spawnAt <= 0) {
      spawnObject();
      spawnAt = (160 + Math.random() * 140) * (difficulty.spawn || 1);
    }
    if (!gateActive && gateAt <= 0 && distance < difficulty.dist - 260) {
      spawnGate();
      gateAt = 620 + Math.random() * 180;
    }
    if (pickupAt <= 0 && distance < difficulty.dist - 280) {
      spawnPickup();
      pickupAt = 430 + Math.random() * 90;
    }
    if (!finishSpawned && distance >= difficulty.dist - 40) {
      finishSpawned = true;
      objects.push({ type: "finish", lane: 1, z: 980, taken: false });
    }

    for (let i = objects.length - 1; i >= 0; i--) {
      const o = objects[i];
      o.z -= dz;
      if (o.spin != null) o.spin += 0.12 * t;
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
          popup("+25", "#ffe27a");
          burst(player.x, player.y - 10, "#fecc0f");
        } else if (o.type === "pad") {
          boost = 1.6;
          score += 20;
          TechnoAudio.boost();
          popup("האצה!", "#7ef0ff");
        } else if (o.type === "pickup") {
          objects.splice(i, 1);
          collectFigure(o.figure);
          break;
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
    const horizon = H * 0.34;
    const t = TechnoShared.clamp(1 - z / 1100, 0, 1);
    const y = horizon + (H - horizon) * (t * t);
    const scale = 0.18 + t * 0.92;
    return { y, scale, t };
  }

  function drawSky() {
    const horizon = H * 0.34;
    if (skyImage.complete && skyImage.naturalWidth) {
      const skyH = horizon + 18;
      const ir = skyImage.naturalWidth / skyImage.naturalHeight;
      const cr = W / skyH;
      let dw, dh, dx, dy;
      if (cr > ir) {
        dw = W; dh = W / ir; dx = 0; dy = skyH - dh;
      } else {
        dh = skyH; dw = skyH * ir; dy = 0; dx = (W - dw) / 2;
      }
      ctx.drawImage(skyImage, dx, dy, dw, dh);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, horizon);
      g.addColorStop(0, "#4db4ff");
      g.addColorStop(1, "#d7f1ff");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, horizon + 8);
    }
    const fade = ctx.createLinearGradient(0, horizon - 30, 0, horizon + 24);
    fade.addColorStop(0, "rgba(90, 170, 90, 0)");
    fade.addColorStop(1, "rgba(70, 140, 70, 0.55)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, horizon - 30, W, 54);
  }

  function drawTerrain() {
    const horizon = H * 0.34;
    ctx.fillStyle = "#4f9a3a";
    ctx.fillRect(0, horizon, W, H - horizon);
    for (let z = -roadOffset; z < 1100; z += 40) {
      const a = project(z);
      const b = project(z + 40);
      if (a.t <= 0 && b.t <= 0) continue;
      const band = Math.floor((z + roadOffset) / 40) % 2;
      ctx.fillStyle = band ? "#5eae42" : "#4a9336";
      ctx.beginPath();
      ctx.moveTo(0, a.y);
      ctx.lineTo(W, a.y);
      ctx.lineTo(W, b.y);
      ctx.lineTo(0, b.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawPalm(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath();
    ctx.ellipse(0, 5, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const trunk = ctx.createLinearGradient(-4, 0, 4, 0);
    trunk.addColorStop(0, "#6a4224");
    trunk.addColorStop(0.5, "#b07a42");
    trunk.addColorStop(1, "#6a4224");
    ctx.fillStyle = trunk;
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.quadraticCurveTo(-2, -24, -3, -48);
    ctx.lineTo(3, -48);
    ctx.quadraticCurveTo(3, -24, 4, 2);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI + 0.25 + i * 0.38;
      ctx.save();
      ctx.translate(0, -50);
      ctx.rotate(a);
      const leaf = ctx.createLinearGradient(0, 0, 28, 0);
      leaf.addColorStop(0, "#1f7a32");
      leaf.addColorStop(1, "#5dcc55");
      ctx.fillStyle = leaf;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(14, -8, 30, -1);
      ctx.quadraticCurveTo(14, 6, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#c9842a";
    ctx.beginPath();
    ctx.arc(-3, -46, 2.2, 0, Math.PI * 2);
    ctx.arc(3, -45, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLight(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#6d7c8c";
    ctx.fillRect(-2, -54, 4, 54);
    ctx.fillStyle = "#dfe8f0";
    ctx.fillRect(-10, -58, 20, 6);
    ctx.shadowColor = "#7ef0ff";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#b8f7ff";
    ctx.beginPath();
    ctx.arc(0, -50, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawBanner(x, y, scale, side) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#5b6774";
    ctx.fillRect(-2, -50, 4, 50);
    ctx.fillStyle = side < 0 ? "#ff4f9a" : "#3ec8e0";
    ctx.beginPath();
    ctx.moveTo(2, -48);
    ctx.lineTo(28, -40);
    ctx.lineTo(2, -30);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawRoadside() {
    const g = roadGeom();
    const sorted = roadside.slice().sort(function (a, b) { return b.z - a.z; });
    sorted.forEach(function (r) {
      const p = project(r.z);
      if (p.t <= 0.02) return;
      const roadEdge = r.side < 0
        ? (W * 0.5 - 40) + ((g.left - 40) - (W * 0.5 - 40)) * p.t
        : (W * 0.5 + 40) + ((g.left + g.roadW + 40) - (W * 0.5 + 40)) * p.t;
      const x = roadEdge + r.side * (28 + p.t * 36);
      if (r.kind === 0) drawPalm(x, p.y, 0.35 + p.scale * 0.7);
      else if (r.kind === 1) drawLight(x, p.y, 0.35 + p.scale * 0.7);
      else if (r.kind === 2) drawBanner(x, p.y, 0.4 + p.scale * 0.7, r.side);
      else drawPalm(x, p.y, 0.3 + p.scale * 0.55);
    });
  }

  function drawRoad() {
    const g = roadGeom();
    const horizon = H * 0.34;
    drawSky();
    drawTerrain();

    ctx.beginPath();
    ctx.moveTo(W * 0.5 - 46, horizon);
    ctx.lineTo(W * 0.5 + 46, horizon);
    ctx.lineTo(g.left + g.roadW + 54, H);
    ctx.lineTo(g.left - 54, H);
    ctx.closePath();
    const asphalt = ctx.createLinearGradient(0, horizon, 0, H);
    asphalt.addColorStop(0, "#5a6270");
    asphalt.addColorStop(0.4, "#3d4452");
    asphalt.addColorStop(1, "#2a303c");
    ctx.fillStyle = asphalt;
    ctx.fill();

    const sheen = ctx.createLinearGradient(g.left, 0, g.left + g.roadW, 0);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(0.5, "rgba(255,255,255,0.08)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fill();

    for (let z = -roadOffset; z < 1100; z += 28) {
      const a = project(z);
      const b = project(z + 16);
      const leftA = (W * 0.5 - 46) + ((g.left - 54) - (W * 0.5 - 46)) * a.t;
      const leftB = (W * 0.5 - 46) + ((g.left - 54) - (W * 0.5 - 46)) * b.t;
      const rightA = (W * 0.5 + 46) + ((g.left + g.roadW + 54) - (W * 0.5 + 46)) * a.t;
      const rightB = (W * 0.5 + 46) + ((g.left + g.roadW + 54) - (W * 0.5 + 46)) * b.t;
      const stripe = Math.floor((z + roadOffset) / 28) % 2;
      ctx.fillStyle = stripe ? "#f4f7fb" : "#e23b4a";
      ctx.beginPath();
      ctx.moveTo(leftA, a.y);
      ctx.lineTo(leftA + 10 + a.t * 10, a.y);
      ctx.lineTo(leftB + 10 + b.t * 10, b.y);
      ctx.lineTo(leftB, b.y);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(rightA, a.y);
      ctx.lineTo(rightA - 10 - a.t * 10, a.y);
      ctx.lineTo(rightB - 10 - b.t * 10, b.y);
      ctx.lineTo(rightB, b.y);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = "rgba(180, 230, 255, 0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - 46, horizon);
    ctx.lineTo(g.left - 54, H);
    ctx.moveTo(W * 0.5 + 46, horizon);
    ctx.lineTo(g.left + g.roadW + 54, H);
    ctx.stroke();

    for (let z = -roadOffset; z < 1100; z += 80) {
      const a = project(z);
      const b = project(z + 36);
      ctx.strokeStyle = "rgba(255, 236, 140, 0.95)";
      ctx.lineWidth = 3 + a.t * 4;
      for (let lane = 1; lane <= 2; lane++) {
        const xh = W * 0.5 + (lane - 1.5) * 26;
        const xb = g.left + g.laneW * lane;
        const x1 = xh + (xb - xh) * a.t;
        const x2 = xh + (xb - xh) * b.t;
        ctx.beginPath();
        ctx.moveTo(x1, a.y);
        ctx.lineTo(x2, b.y);
        ctx.stroke();
      }
    }

    drawRoadside();

    if (boost > 0 || speed > 8) {
      ctx.strokeStyle = boost > 0 ? "rgba(120, 230, 255, 0.28)" : "rgba(255,255,255,0.12)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const x = (i * 97 + roadOffset * 4) % W;
        ctx.beginPath();
        ctx.moveTo(x, H * 0.36);
        ctx.lineTo(x + (x < W / 2 ? -28 : 28), H);
        ctx.stroke();
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function drawCar(x, y, scale, palette, playerCar, tilt) {
    const w = 70 * scale;
    const h = 98 * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt || 0);
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.beginPath();
    ctx.ellipse(0, h * 0.44, w * 0.62, 10 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (playerCar) {
      ctx.fillStyle = "rgba(80, 220, 255, 0.28)";
      ctx.beginPath();
      ctx.ellipse(0, h * 0.4, w * 0.5, 8 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (playerCar && boost > 0) {
      const flame = 22 * scale + Math.sin(time / 40) * 7 * scale;
      [-16 * scale, 16 * scale].forEach(function (fx) {
        const fg = ctx.createLinearGradient(fx, h * 0.34, fx, h * 0.34 + flame);
        fg.addColorStop(0, "#fff4c2");
        fg.addColorStop(0.35, "#5ce7ff");
        fg.addColorStop(1, "rgba(255, 90, 210, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(fx - 7 * scale, h * 0.32);
        ctx.quadraticCurveTo(fx, h * 0.32 + flame, fx + 7 * scale, h * 0.32);
        ctx.fill();
      });
    }

    ctx.fillStyle = "#151820";
    roundRect(-w * 0.56, -h * 0.16, 13 * scale, 26 * scale, 4 * scale); ctx.fill();
    roundRect(w * 0.56 - 13 * scale, -h * 0.16, 13 * scale, 26 * scale, 4 * scale); ctx.fill();
    roundRect(-w * 0.56, h * 0.14, 13 * scale, 26 * scale, 4 * scale); ctx.fill();
    roundRect(w * 0.56 - 13 * scale, h * 0.14, 13 * scale, 26 * scale, 4 * scale); ctx.fill();
    ctx.fillStyle = "#3a4150";
    ctx.beginPath();
    ctx.arc(-w * 0.5, -h * 0.03, 4 * scale, 0, Math.PI * 2);
    ctx.arc(w * 0.5, -h * 0.03, 4 * scale, 0, Math.PI * 2);
    ctx.arc(-w * 0.5, h * 0.27, 4 * scale, 0, Math.PI * 2);
    ctx.arc(w * 0.5, h * 0.27, 4 * scale, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createLinearGradient(-w * 0.2, -h / 2, w * 0.3, h / 2);
    body.addColorStop(0, "#ffffff");
    body.addColorStop(0.18, palette.body);
    body.addColorStop(0.62, palette.body);
    body.addColorStop(1, palette.body2);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h * 0.46);
    ctx.quadraticCurveTo(0, -h * 0.56, w * 0.34, -h * 0.46);
    ctx.lineTo(w * 0.5, -h * 0.08);
    ctx.lineTo(w * 0.52, h * 0.26);
    ctx.quadraticCurveTo(0, h * 0.44, -w * 0.52, h * 0.26);
    ctx.lineTo(-w * 0.5, -h * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = palette.body2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.28, -h * 0.5);
    ctx.lineTo(w * 0.28, -h * 0.5);
    ctx.lineTo(w * 0.22, -h * 0.42);
    ctx.lineTo(-w * 0.22, -h * 0.42);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.14, -h * 0.16, w * 0.16, h * 0.07, -0.45, 0, Math.PI * 2);
    ctx.fill();

    const glass = ctx.createLinearGradient(0, -h * 0.3, 0, 0);
    glass.addColorStop(0, "#c8eeff");
    glass.addColorStop(0.4, "#3a6a98");
    glass.addColorStop(1, palette.glass);
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(-w * 0.26, -h * 0.3);
    ctx.quadraticCurveTo(0, -h * 0.38, w * 0.26, -h * 0.3);
    ctx.lineTo(w * 0.3, -h * 0.04);
    ctx.quadraticCurveTo(0, h * 0.02, -w * 0.3, -h * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.42)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.1, -h * 0.24, w * 0.12, h * 0.035, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ff3b4a";
    ctx.shadowColor = "#ff3b4a";
    ctx.shadowBlur = 10 * scale;
    roundRect(-w * 0.4, h * 0.16, 16 * scale, 8 * scale, 3 * scale); ctx.fill();
    roundRect(w * 0.4 - 16 * scale, h * 0.16, 16 * scale, 8 * scale, 3 * scale); ctx.fill();
    ctx.shadowBlur = 0;

    if (playerCar) {
      ctx.fillStyle = "#5ce7ff";
      ctx.shadowColor = "#5ce7ff";
      ctx.shadowBlur = 8;
      roundRect(-10 * scale, h * 0.28, 20 * scale, 6 * scale, 2 * scale);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  function drawCoin(x, y, scale, spin) {
    ctx.save();
    ctx.translate(x, y - 18 * scale);
    const squash = 0.35 + Math.abs(Math.cos(spin)) * 0.65;
    ctx.scale(squash, 1);
    ctx.shadowColor = "rgba(255, 210, 70, 0.7)";
    ctx.shadowBlur = 12 * scale;
    const gold = ctx.createRadialGradient(-4 * scale, -5 * scale, 2, 0, 0, 16 * scale);
    gold.addColorStop(0, "#fff6c2");
    gold.addColorStop(0.5, "#ffd24a");
    gold.addColorStop(1, "#d08910");
    ctx.fillStyle = gold;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * 15 * scale, Math.sin(a) * 15 * scale);
      const b = a + Math.PI / 5;
      ctx.lineTo(Math.cos(b) * 6.5 * scale, Math.sin(b) * 6.5 * scale);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawPickup(x, y, scale, figure) {
    if (!figure) return;
    ctx.save();
    ctx.translate(x, y);
    const glow = 0.55 + Math.sin(time / 180) * 0.2;
    ctx.shadowColor = "rgba(255, 214, 80, " + glow + ")";
    ctx.shadowBlur = 18 * scale;
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(0, 6 * scale, 28 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    const pad = ctx.createLinearGradient(0, -8 * scale, 0, 10 * scale);
    pad.addColorStop(0, "#fff4b0");
    pad.addColorStop(1, "#3ec8e0");
    ctx.fillStyle = pad;
    roundRect(-26 * scale, -6 * scale, 52 * scale, 16 * scale, 8 * scale);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -34 * scale);
    ctx.shadowColor = figure.accentColor;
    ctx.shadowBlur = 12 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, 20 * scale, 0, Math.PI * 2);
    ctx.fillStyle = figure.accentColor;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 2 * scale, 11 * scale, 0, Math.PI * 2);
    ctx.fillStyle = figure.skin || "#f0c7a0";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -4 * scale, 12 * scale, Math.PI, 0);
    ctx.fillStyle = figure.hair || "#3a2a1c";
    ctx.fill();
    ctx.fillStyle = "#2a241c";
    ctx.beginPath();
    ctx.arc(-4 * scale, 2 * scale, 1.4 * scale, 0, Math.PI * 2);
    ctx.arc(4 * scale, 2 * scale, 1.4 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const plateW = Math.max(78, 108 * scale);
    ctx.fillStyle = "rgba(12, 24, 40, 0.86)";
    roundRect(-plateW / 2, -78 * scale, plateW, 20 * scale, 8 * scale);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 220, 110, 0.9)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#fff8dc";
    ctx.font = "700 " + Math.max(10, 12 * scale) + "px Rubik, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(figure.name, 0, -68 * scale);
    ctx.restore();
  }

  function drawGate(o, p) {
    const g = roadGeom();
    const y = p.y;
    const left = (W * 0.5 - 46) + ((g.left - 20) - (W * 0.5 - 46)) * p.t;
    const right = (W * 0.5 + 46) + ((g.left + g.roadW + 20) - (W * 0.5 + 46)) * p.t;
    const archH = 70 * p.scale + 28;
    ctx.save();
    ctx.shadowColor = "rgba(90, 220, 255, 0.7)";
    ctx.shadowBlur = 16;
    ctx.strokeStyle = "rgba(120, 230, 255, 0.9)";
    ctx.lineWidth = 5 * p.scale + 2;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left, y - archH);
    ctx.quadraticCurveTo((left + right) / 2, y - archH - 28 * p.scale, right, y - archH);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(90, 220, 255, 0.18)";
    ctx.fillRect(left - 8 * p.scale, y - archH, 16 * p.scale, archH);
    ctx.fillRect(right - 8 * p.scale, y - archH, 16 * p.scale, archH);
    for (let lane = 0; lane < 3; lane++) {
      const x = laneX(lane, p.t);
      const ww = Math.max(58, 104 * p.scale);
      const hh = Math.max(34, 54 * p.scale);
      const panel = ctx.createLinearGradient(x, y - hh - 8, x, y);
      panel.addColorStop(0, "rgba(255,255,255,0.92)");
      panel.addColorStop(1, lane === 0 ? "rgba(86,162,217,0.92)" : lane === 1 ? "rgba(126,101,170,0.92)" : "rgba(236,103,7,0.92)");
      ctx.fillStyle = panel;
      roundRect(x - ww / 2, y - hh - 6, ww, hh, 10 * p.scale);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.font = "bold " + Math.max(16, 22 * p.scale) + "px Rubik, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = o.question.options[lane];
      ctx.save();
      ctx.direction = o.question.math ? "ltr" : "rtl";
      ctx.fillText(label, x, y - hh / 2 - 6);
      ctx.restore();
    }
    ctx.restore();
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
        drawCar(x, p.y, p.scale, r.color, false, 0);
      } else {
        const o = d.ref;
        if (o.type === "gate") {
          drawGate(o, p);
        } else if (o.type === "finish") {
          ctx.fillStyle = "#fff";
          ctx.fillRect(g.left, p.y - 18 * p.scale, g.roadW, 18 * p.scale);
          for (let i = 0; i < 12; i++) {
            ctx.fillStyle = i % 2 ? "#111" : "#fff";
            ctx.fillRect(g.left + i * (g.roadW / 12), p.y - 18 * p.scale, g.roadW / 12, 18 * p.scale);
          }
          ctx.fillStyle = "#1b2430";
          ctx.font = "bold 20px Rubik, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("סיום", W / 2, p.y - 28 * p.scale);
        } else {
          const x = laneX(o.lane, p.t);
          if (o.type === "coin") {
            drawCoin(x, p.y, p.scale, o.spin || 0);
          } else if (o.type === "pickup") {
            drawPickup(x, p.y, p.scale, o.figure);
          } else if (o.type === "pad") {
            ctx.fillStyle = "rgba(0,0,0,0.2)";
            ctx.beginPath();
            ctx.ellipse(x, p.y + 4 * p.scale, 30 * p.scale, 8 * p.scale, 0, 0, Math.PI * 2);
            ctx.fill();
            const pad = ctx.createLinearGradient(x, p.y - 12 * p.scale, x, p.y + 6 * p.scale);
            pad.addColorStop(0, "#9af6ff");
            pad.addColorStop(1, "#2aa8b4");
            ctx.fillStyle = pad;
            roundRect(x - 30 * p.scale, p.y - 12 * p.scale, 60 * p.scale, 18 * p.scale, 6 * p.scale);
            ctx.fill();
            ctx.fillStyle = "#fff";
            ctx.font = "bold " + Math.max(10, 13 * p.scale) + "px Rubik, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("טורבו", x, p.y);
          } else if (o.type === "cone") {
            ctx.fillStyle = "rgba(0,0,0,0.22)";
            ctx.beginPath();
            ctx.ellipse(x, p.y + 2 * p.scale, 14 * p.scale, 5 * p.scale, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ff8a2a";
            ctx.beginPath();
            ctx.moveTo(x, p.y - 30 * p.scale);
            ctx.lineTo(x + 14 * p.scale, p.y);
            ctx.lineTo(x - 14 * p.scale, p.y);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = "#fff";
            ctx.fillRect(x - 8 * p.scale, p.y - 16 * p.scale, 16 * p.scale, 4 * p.scale);
            ctx.fillStyle = "#2b2f38";
            ctx.fillRect(x - 16 * p.scale, p.y - 2 * p.scale, 32 * p.scale, 5 * p.scale);
          } else {
            ctx.fillStyle = "rgba(0,0,0,0.22)";
            ctx.beginPath();
            ctx.ellipse(x, p.y + 4 * p.scale, 32 * p.scale, 7 * p.scale, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#ff4f7a";
            roundRect(x - 32 * p.scale, p.y - 18 * p.scale, 64 * p.scale, 18 * p.scale, 4 * p.scale);
            ctx.fill();
            ctx.fillStyle = "#fff";
            for (let i = 0; i < 4; i++) {
              ctx.fillRect(x - 30 * p.scale + i * 16 * p.scale, p.y - 14 * p.scale, 8 * p.scale, 10 * p.scale);
            }
          }
        }
      }
    });

    drawCar(player.x, player.y + Math.sin(player.wobble) * 1.5, 1.18, COLORS[0], true, player.tilt);

    particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r || 3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    popups.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = "rgba(8,12,20,0.45)";
      ctx.lineWidth = 4;
      ctx.font = "bold 20px Rubik, sans-serif";
      ctx.textAlign = "center";
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillText(p.text, p.x, p.y);
    });
    ctx.globalAlpha = 1;

    ctx.fillStyle = "rgba(20, 30, 40, 0.72)";
    roundRect(W - 148, H - 40, 132, 26, 12);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "700 15px Rubik, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("יעד: " + difficulty.dist + " מ׳", W - 24, H - 22);
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(32, ts - last || 16);
    last = ts;
    if (running && !paused && !over) update(dt);
    else time += dt;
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
    show(overlayFigure, false);
    show(overlayAlbum, false);
    banner.classList.remove("show");
    running = true;
  }

  function togglePause() {
    if (overlayStart.classList.contains("show") || over || learning || albumOpen) return;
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
    learning = false;
    pendingFigure = null;
    albumOpen = false;
    banner.classList.remove("show");
    show(overlayPause, false);
    show(overlayOver, false);
    show(overlayFigure, false);
    show(overlayAlbum, false);
    show(overlayStart, true);
    document.getElementById("btn-pause").textContent = "השהיה";
    refreshAlbumButtons();
  }

  document.querySelectorAll("[data-diff]").forEach(function (btn) {
    btn.addEventListener("click", function () { start(btn.getAttribute("data-diff")); });
  });
  document.getElementById("btn-pause").addEventListener("click", togglePause);
  document.getElementById("btn-resume").addEventListener("click", togglePause);
  document.getElementById("btn-restart").addEventListener("click", restartToMenu);
  document.getElementById("btn-restart-2").addEventListener("click", restartToMenu);
  document.getElementById("btn-again").addEventListener("click", restartToMenu);
  document.getElementById("btn-figure-continue").addEventListener("click", continueAfterFigure);
  document.getElementById("btn-album").addEventListener("click", openAlbum);
  document.getElementById("btn-album-over").addEventListener("click", openAlbum);
  document.getElementById("btn-album-close").addEventListener("click", closeAlbum);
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
    if (learning && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      continueAfterFigure();
      return;
    }
    if (albumOpen && (e.key === "Escape" || e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      closeAlbum();
      return;
    }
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
  refreshAlbumButtons();
  requestAnimationFrame(loop);
})();
