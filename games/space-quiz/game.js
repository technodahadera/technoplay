(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayFact = document.getElementById("overlay-fact");
  const overlayFinale = document.getElementById("overlay-finale");
  const quizDock = document.getElementById("quiz-dock");
  const quizOptions = document.getElementById("quiz-options");
  const arrivalToast = document.getElementById("arrival-toast");

  const BANK = window.SPACE_QUIZ_QUESTIONS || [];
  const GAME_ID = "space-quiz";

  const STOPS = [
    { name: "כדור הארץ", note: "המראה", kind: "earth" },
    { name: "הירח", note: "התחנה הראשונה", kind: "moon" },
    { name: "מאדים", note: "הכוכב האדום", kind: "mars" },
    { name: "חגורת האסטרואידים", note: "סלעים בין מאדים לצדק", kind: "belt" },
    { name: "צדק", note: "ענק הגזים", kind: "jupiter" },
    { name: "שבתאי", note: "כוכב הטבעות", kind: "saturn" },
    { name: "אורנוס", note: "הענק הנטוי", kind: "uranus" },
    { name: "נפטון", note: "הכוכב הרחוק", kind: "neptune" },
    { name: "הכוכב המסתורי", note: "יעד המסע", kind: "mystery" }
  ];

  const MODES = {
    easy: { id: "easy", label: "כיתה ג׳", count: 10, mix: { easy: 8, medium: 2, hard: 0 } },
    mid: { id: "mid", label: "כיתה ד׳", count: 12, mix: { easy: 3, medium: 7, hard: 2 } },
    hard: { id: "hard", label: "כיתות ה׳–ו׳", count: 15, mix: { easy: 0, medium: 5, hard: 10 } },
    full: { id: "full", label: "מסע מלא", count: 50, mix: null }
  };

  const bgImage = new Image();
  bgImage.src = "../../assets/bg-space-nebula.jpg";

  let W = 1280, H = 720;
  let stars = [];
  let dust = [];
  let particles = [];
  let time = 0;
  let last = 0;
  let raf = 0;

  let mode = MODES.easy;
  let journey = [];
  let qIndex = 0;
  let current = null;
  let displayOptions = [];
  let answered = false;
  let running = false;
  let paused = false;
  let flying = false;
  let score = 0;
  let combo = 0;
  let bestCombo = 0;
  let correctCount = 0;
  let starsEarned = 0;
  let shields = 3;
  let shipT = 0;
  let shipTargetT = 0;
  let reachedStop = 0;
  let toastTimer = 0;
  let pendingAdvance = false;
  let runId = 0;

  function show(el, on) {
    el.classList.toggle("show", on);
  }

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
    makeStars();
  }

  function makeStars() {
    stars = [];
    const layers = [
      { n: 46, r: [0.4, 1.1], a: 0.4 },
      { n: 34, r: [0.8, 1.7], a: 0.7 },
      { n: 18, r: [1.3, 2.3], a: 0.95 }
    ];
    layers.forEach(function (layer, li) {
      for (let i = 0; i < layer.n; i++) {
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: TechnoShared.rand(layer.r[0], layer.r[1]),
          a: layer.a,
          tw: Math.random() * Math.PI * 2,
          sp: 0.4 + li * 0.35
        });
      }
    });
    dust = [];
    for (let i = 0; i < 28; i++) {
      dust.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: TechnoShared.rand(0.6, 1.7),
        vx: TechnoShared.rand(-0.12, 0.12),
        vy: TechnoShared.rand(0.08, 0.28),
        a: TechnoShared.rand(0.12, 0.4)
      });
    }
  }

  function loadProgress() {
    const data = TechnoStorage.getProgress(GAME_ID) || {};
    return {
      seen: data.seen || {},
      correctIds: Array.isArray(data.correctIds) ? data.correctIds.slice() : [],
      farthestStop: Number(data.farthestStop) || 0,
      mysteriousDiscoveries: Number(data.mysteriousDiscoveries) || 0,
      bestAccuracy: Number(data.bestAccuracy) || 0
    };
  }

  function saveProgress(patch) {
    const next = Object.assign(loadProgress(), patch || {});
    TechnoStorage.setProgress(GAME_ID, next);
    return next;
  }

  function knownCount() {
    return loadProgress().correctIds.length;
  }

  function updateStartProgress() {
    const p = loadProgress();
    const line = document.getElementById("start-progress");
    const known = p.correctIds.length;
    const farthest = STOPS[Math.min(STOPS.length - 1, p.farthestStop)].name;
    if (!known && !p.mysteriousDiscoveries) {
      line.textContent = "עדיין לא נפתרו שאלות מהמאגר. היעד: לפתור את כל 50 השאלות.";
    } else {
      line.textContent = "נפתרו " + known + " מתוך 50 שאלות · התחנה הרחוקה: " + farthest +
        (p.mysteriousDiscoveries ? " · גילויי הכוכב המסתורי: " + p.mysteriousDiscoveries : "");
    }
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function rankQuestions(list, seen) {
    return shuffle(list).sort(function (a, b) {
      const sa = seen[a.id] || 0;
      const sb = seen[b.id] || 0;
      return sa - sb;
    });
  }

  function pickJourney(selected) {
    const progress = loadProgress();
    if (!selected.mix) {
      return rankQuestions(BANK, progress.seen).slice(0, selected.count);
    }
    const picked = [];
    ["easy", "medium", "hard"].forEach(function (diff) {
      const need = selected.mix[diff] || 0;
      const pool = rankQuestions(BANK.filter(function (q) { return q.difficulty === diff; }), progress.seen);
      picked.push.apply(picked, pool.slice(0, need));
    });
    if (picked.length < selected.count) {
      const used = {};
      picked.forEach(function (q) { used[q.id] = true; });
      rankQuestions(BANK.filter(function (q) { return !used[q.id]; }), progress.seen)
        .slice(0, selected.count - picked.length)
        .forEach(function (q) { picked.push(q); });
    }
    return shuffle(picked).slice(0, selected.count);
  }

  function mapLayout() {
    const dockH = quizDock.hidden ? 24 : Math.min(250, Math.max(168, H * 0.34));
    const top = 28;
    const bottom = H - dockH - 18;
    const left = 54;
    const right = W - 54;
    const pts = [
      [0.06, 0.78],
      [0.18, 0.42],
      [0.30, 0.70],
      [0.42, 0.34],
      [0.54, 0.62],
      [0.66, 0.30],
      [0.76, 0.58],
      [0.86, 0.28],
      [0.94, 0.52]
    ];
    return pts.map(function (p) {
      return {
        x: left + p[0] * (right - left),
        y: top + p[1] * (bottom - top)
      };
    });
  }

  function pointOnPath(t) {
    const pts = mapLayout();
    const clamped = TechnoShared.clamp(t, 0, 1);
    const segs = pts.length - 1;
    const f = clamped * segs;
    const i = Math.min(segs - 1, Math.floor(f));
    const local = f - i;
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - 28;
    const x = (1 - local) * (1 - local) * a.x + 2 * (1 - local) * local * mx + local * local * b.x;
    const y = (1 - local) * (1 - local) * a.y + 2 * (1 - local) * local * my + local * local * b.y;
    const dx = 2 * (1 - local) * (mx - a.x) + 2 * local * (b.x - mx);
    const dy = 2 * (1 - local) * (my - a.y) + 2 * local * (b.y - my);
    return { x: x, y: y, angle: Math.atan2(dy, dx) };
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = Math.random() * 3.6 + 1.1;
      particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        color: color,
        r: Math.random() * 3 + 1.3
      });
    }
  }

  function drawBackground() {
    if (bgImage.complete && bgImage.naturalWidth) {
      const scale = Math.max(W / bgImage.naturalWidth, H / bgImage.naturalHeight);
      const dw = bgImage.naturalWidth * scale;
      const dh = bgImage.naturalHeight * scale;
      ctx.drawImage(bgImage, (W - dw) / 2, (H - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = "#070b16";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = "rgba(6, 10, 22, 0.28)";
    ctx.fillRect(0, 0, W, H);

    stars.forEach(function (s) {
      const tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * s.sp + s.tw));
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    dust.forEach(function (d) {
      ctx.globalAlpha = d.a;
      ctx.fillStyle = "#ffe7a0";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawPath() {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(254, 204, 15, 0.18)";
    ctx.lineWidth = 16;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const p = pointOnPath(i / 80);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 214, 90, 0.92)";
    ctx.lineWidth = 4;
    ctx.shadowColor = "rgba(255, 210, 80, 0.8)";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const p = pointOnPath(i / 80);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 46; i++) {
      const t = (i / 46 + time * 0.03) % 1;
      const p = pointOnPath(t);
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(time * 3 + i);
      ctx.fillStyle = i % 3 === 0 ? "#fff6c8" : "#fecc0f";
      ctx.beginPath();
      ctx.arc(p.x + Math.sin(i + time) * 3, p.y + Math.cos(i * 1.4) * 3, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function shadeSphere(x, y, r, light, mid, dark) {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.38, r * 0.1, x, y, r);
    g.addColorStop(0, light);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 1.55);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.55, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlanet(stop, x, y, scale, active) {
    const r = 18 * scale;
    ctx.save();
    if (stop.kind === "earth") {
      glow(x, y, r, "rgba(80, 170, 255, 0.28)");
      shadeSphere(x, y, r, "#9fe0ff", "#2f7ec8", "#123a6a");
      ctx.fillStyle = "#3f9a4a";
      ctx.beginPath();
      ctx.ellipse(x - 4, y - 2, r * 0.38, r * 0.28, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + 6, y + 5, r * 0.26, r * 0.2, 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (stop.kind === "moon") {
      shadeSphere(x, y, r * 0.78, "#f2f2f0", "#b9b7b2", "#6d6b68");
      ctx.fillStyle = "rgba(90,88,84,0.45)";
      ctx.beginPath(); ctx.arc(x - 4, y - 2, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 5, y + 3, 2.4, 0, Math.PI * 2); ctx.fill();
    } else if (stop.kind === "mars") {
      glow(x, y, r, "rgba(220, 90, 50, 0.22)");
      shadeSphere(x, y, r * 0.92, "#ffb08a", "#d45432", "#7a2418");
      ctx.fillStyle = "rgba(120, 40, 24, 0.35)";
      ctx.beginPath(); ctx.ellipse(x + 3, y + 2, 6, 3.4, 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (stop.kind === "belt") {
      for (let i = 0; i < 9; i++) {
        const a = time * 0.4 + i * 0.7;
        const rr = 10 + (i % 3) * 5;
        ctx.fillStyle = i % 2 ? "#c2b09a" : "#8d7b68";
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.55, 3.4, 2.4, a, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (stop.kind === "jupiter") {
      glow(x, y, r * 1.15, "rgba(255, 190, 110, 0.22)");
      shadeSphere(x, y, r * 1.18, "#ffe0b0", "#e0a15a", "#8a4e22");
      ctx.strokeStyle = "rgba(160, 80, 30, 0.45)";
      ctx.lineWidth = 2;
      [-6, 0, 6].forEach(function (oy) {
        ctx.beginPath();
        ctx.ellipse(x, y + oy, r * 1.05, 3.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.fillStyle = "#c4452d";
      ctx.beginPath();
      ctx.ellipse(x + 6, y + 4, 5, 3.2, 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (stop.kind === "saturn") {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.4);
      ctx.strokeStyle = "rgba(236, 214, 160, 0.9)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      shadeSphere(x, y, r, "#fff1c4", "#e2c27a", "#8a6a32");
    } else if (stop.kind === "uranus") {
      glow(x, y, r, "rgba(140, 230, 230, 0.22)");
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(1.2);
      ctx.strokeStyle = "rgba(190, 240, 240, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.35, r * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      shadeSphere(x, y, r * 0.95, "#e7ffff", "#7fd4d6", "#2f7d88");
    } else if (stop.kind === "neptune") {
      glow(x, y, r, "rgba(70, 120, 255, 0.28)");
      shadeSphere(x, y, r, "#9cbcff", "#3a62d8", "#1a2f7a");
    } else {
      const pulse = 1 + Math.sin(time * 2.2) * 0.04;
      glow(x, y, r * 1.3 * pulse, "rgba(90, 240, 230, 0.35)");
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(time * 0.4);
      ctx.strokeStyle = "rgba(186, 140, 255, 0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.85, r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(90, 240, 220, 0.85)";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.55, r * 0.38, 0.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      shadeSphere(x, y, r * 1.12 * pulse, "#f4ffff", "#3ed0d4", "#5a3ad0");
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 10);
      ctx.lineTo(x + 2, y - 16);
      ctx.lineTo(x + 6, y - 8);
      ctx.closePath();
      ctx.fill();
    }
    if (active) {
      ctx.strokeStyle = "rgba(255, 236, 150, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.55, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLabels() {
    const pts = mapLayout();
    ctx.font = "700 13px Rubik, sans-serif";
    ctx.textAlign = "center";
    ctx.direction = "rtl";
    STOPS.forEach(function (stop, i) {
      const p = pts[i];
      const y = p.y + (i % 2 === 0 ? 34 : -28);
      ctx.fillStyle = "rgba(8, 14, 28, 0.55)";
      const w = Math.max(72, stop.name.length * 8);
      ctx.fillRect(p.x - w / 2, y - 12, w, 18);
      ctx.fillStyle = i <= reachedStop ? "#fff6c8" : "#d7ecff";
      ctx.fillText(stop.name, p.x, y + 2);
    });
  }

  function drawShip() {
    const p = pointOnPath(shipT);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.scale(1.35, 1.35);
    if (flying) {
      ctx.fillStyle = "rgba(90, 220, 255, 0.85)";
      ctx.beginPath();
      ctx.moveTo(-16, -5);
      ctx.lineTo(-34 - Math.sin(time * 18) * 6, 0);
      ctx.lineTo(-16, 5);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 210, 90, 0.8)";
      ctx.beginPath();
      ctx.moveTo(-16, -3);
      ctx.lineTo(-26 - Math.sin(time * 22) * 4, 0);
      ctx.lineTo(-16, 3);
      ctx.fill();
    }
    ctx.fillStyle = "#f4fbff";
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, 9);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, -9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#3ec7e0";
    ctx.beginPath();
    ctx.ellipse(2, 0, 7, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7ad7ff";
    ctx.beginPath();
    ctx.moveTo(-4, -8);
    ctx.lineTo(-14, -16);
    ctx.lineTo(-2, -8);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, 8);
    ctx.lineTo(-14, 16);
    ctx.lineTo(-2, 8);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    particles.forEach(function (pt) {
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function draw() {
    drawBackground();
    drawPath();
    const pts = mapLayout();
    STOPS.forEach(function (stop, i) {
      const scale = stop.kind === "jupiter" || stop.kind === "mystery" ? 1.18 : 1;
      drawPlanet(stop, pts[i].x, pts[i].y, scale, i === reachedStop);
    });
    drawLabels();
    drawShip();
    drawParticles();
  }

  function updateHud() {
    document.getElementById("hud-score").textContent = "ניקוד: " + TechnoShared.formatScore(score);
    document.getElementById("hud-combo").textContent = "קומבו: " + combo;
    document.getElementById("hud-stars").textContent = "בונוס: " + starsEarned;
    document.getElementById("hud-progress").textContent = "שאלה " + Math.min(qIndex + (running ? 1 : 0), journey.length || 0) + " מתוך " + (journey.length || 0);
    document.getElementById("hud-known").textContent = "נלמדו " + knownCount() + " מתוך 50";
    document.getElementById("hud-best").textContent = "שיא: " + TechnoShared.formatScore(TechnoStorage.getHighScore(GAME_ID));
  }

  function setDockVisible(on) {
    quizDock.hidden = !on;
  }

  function renderQuestion() {
    current = journey[qIndex];
    answered = false;
    const order = shuffle([0, 1, 2, 3]);
    displayOptions = order.map(function (idx) {
      return { text: current.options[idx], correct: idx === current.correctIndex };
    });
    document.getElementById("quiz-question").textContent = current.question;
    document.getElementById("quiz-stop").textContent = "תחנה: " + STOPS[reachedStop].name;
    document.getElementById("quiz-diff").textContent = mode.label + " · " + (
      current.difficulty === "easy" ? "שאלה קלה" : current.difficulty === "medium" ? "שאלה בינונית" : "שאלה מאתגרת"
    );
    quizOptions.innerHTML = displayOptions.map(function (opt, i) {
      return '<button class="quiz-option" type="button" data-i="' + i + '">' + opt.text + "</button>";
    }).join("");
    setDockVisible(true);
    updateHud();
  }

  function markSeen(question, wasCorrect) {
    const progress = loadProgress();
    progress.seen[question.id] = (progress.seen[question.id] || 0) + 1;
    if (wasCorrect && progress.correctIds.indexOf(question.id) === -1) {
      progress.correctIds.push(question.id);
    }
    saveProgress(progress);
  }

  function showFact(wasCorrect) {
    const title = document.getElementById("fact-title");
    const result = document.getElementById("fact-result");
    const fact = document.getElementById("fact-text");
    if (wasCorrect) {
      title.textContent = combo >= 3 ? "רצף מדהים!" : "תשובה נכונה!";
      result.textContent = "המנועים נדלקים, והחללית ממשיכה על שביל אבק הכוכבים.";
    } else {
      title.textContent = "כמעט! לומדים וממשיכים";
      result.textContent = "התשובה הנכונה: " + current.options[current.correctIndex] + ". החללית ממשיכה במסע, והפעם עם רמז חשוב.";
    }
    fact.textContent = "הידעת? " + current.fact;
    show(overlayFact, true);
  }

  function answer(index) {
    if (!running || paused || answered || flying || overlayFact.classList.contains("show")) return;
    answered = true;
    const choice = displayOptions[index];
    const buttons = quizOptions.querySelectorAll(".quiz-option");
    buttons.forEach(function (btn, i) {
      btn.disabled = true;
      if (displayOptions[i].correct) btn.classList.add("is-correct");
      if (i === index && !choice.correct) btn.classList.add("is-wrong");
    });

    const ship = pointOnPath(shipT);
    if (choice.correct) {
      combo += 1;
      bestCombo = Math.max(bestCombo, combo);
      correctCount += 1;
      const mult = 1 + Math.min(4, Math.floor((combo - 1) / 3));
      const gained = 100 * mult + (current.difficulty === "hard" ? 40 : current.difficulty === "medium" ? 20 : 0);
      score += gained;
      starsEarned += combo > 0 && combo % 4 === 0 ? 2 : 1;
      burst(ship.x, ship.y, "#ffe27a", 22);
      TechnoAudio.star();
      if (combo > 1 && combo % 3 === 0) TechnoAudio.combo();
    } else {
      combo = 0;
      shields = Math.max(0, shields - 1);
      burst(ship.x, ship.y, "#9ad7ff", 10);
      TechnoAudio.miss();
    }
    markSeen(current, choice.correct);
    updateHud();
    setTimeout(function () {
      if (running && answered && !overlayFinale.classList.contains("show")) showFact(choice.correct);
    }, 420);
  }

  function showArrival(stopIndex) {
    const stop = STOPS[stopIndex];
    document.getElementById("arrival-title").textContent = "הגעתם אל " + stop.name + "!";
    document.getElementById("arrival-text").textContent = stop.note;
    arrivalToast.hidden = false;
    toastTimer = 2.2;
    TechnoAudio.level();
    const p = mapLayout()[stopIndex];
    burst(p.x, p.y, stop.kind === "mystery" ? "#7af0ea" : "#fecc0f", 28);
    const progress = loadProgress();
    if (stopIndex > progress.farthestStop) progress.farthestStop = stopIndex;
    saveProgress(progress);
  }

  function finishJourney() {
    running = false;
    flying = false;
    setDockVisible(false);
    const total = journey.length || 1;
    const accuracy = Math.round((correctCount / total) * 100);
    let rank = "נוסע סקרן";
    let endStars = 1;
    if (accuracy >= 90) { rank = "חוקר כוכבים"; endStars = 3; }
    else if (accuracy >= 70) { rank = "טייס חלל"; endStars = 2; }
    starsEarned = Math.max(starsEarned, endStars);
    score += endStars * 150 + bestCombo * 25;
    TechnoStorage.setHighScore(GAME_ID, score);
    const progress = loadProgress();
    progress.farthestStop = STOPS.length - 1;
    progress.mysteriousDiscoveries += 1;
    progress.bestAccuracy = Math.max(progress.bestAccuracy, accuracy);
    saveProgress(progress);
    document.getElementById("finale-text").textContent =
      "הגעתם אל הכוכב המסתורי בדרגת " + rank + ". כל תשובה לימדה אתכם משהו חדש על החלל.";
    document.getElementById("finale-stats").innerHTML =
      "<span>ניקוד: " + TechnoShared.formatScore(score) + "</span>" +
      "<span>דיוק: " + accuracy + "%</span>" +
      "<span>דירוג: " + endStars + " כוכבים</span>" +
      "<span>רצף שיא: " + bestCombo + "</span>" +
      "<span>נכונות: " + correctCount + " מתוך " + total + "</span>" +
      "<span>נלמדו: " + knownCount() + " מתוך 50</span>";
    updateHud();
    TechnoAudio.win();
    show(overlayFinale, true);
  }

  function advanceAfterFact() {
    show(overlayFact, false);
    pendingAdvance = true;
    flying = true;
    TechnoAudio.boost();
    const nextAnswered = qIndex + 1;
    shipTargetT = nextAnswered / journey.length;
  }

  function afterFlight() {
    flying = false;
    pendingAdvance = false;
    const newStop = Math.min(STOPS.length - 1, Math.round(shipT * (STOPS.length - 1)));
    if (newStop > reachedStop) {
      reachedStop = newStop;
      showArrival(reachedStop);
    }
    qIndex += 1;
    if (qIndex >= journey.length) {
      shipT = 1;
      reachedStop = STOPS.length - 1;
      showArrival(reachedStop);
      setDockVisible(false);
      const finishingRun = runId;
      setTimeout(function () {
        if (runId === finishingRun) finishJourney();
      }, 1400);
      return;
    }
    renderQuestion();
  }

  function startMode(modeId) {
    TechnoAudio.unlock();
    TechnoAudio.click();
    mode = MODES[modeId] || MODES.easy;
    runId += 1;
    journey = pickJourney(mode);
    qIndex = 0;
    score = 0;
    combo = 0;
    bestCombo = 0;
    correctCount = 0;
    starsEarned = 0;
    shields = 3;
    shipT = 0;
    shipTargetT = 0;
    reachedStop = 0;
    flying = false;
    paused = false;
    running = true;
    particles = [];
    arrivalToast.hidden = true;
    show(overlayStart, false);
    show(overlayPause, false);
    show(overlayFact, false);
    show(overlayFinale, false);
    renderQuestion();
  }

  function backToStart() {
    runId += 1;
    running = false;
    paused = false;
    flying = false;
    setDockVisible(false);
    arrivalToast.hidden = true;
    show(overlayPause, false);
    show(overlayFact, false);
    show(overlayFinale, false);
    show(overlayStart, true);
    updateStartProgress();
    updateHud();
  }

  function togglePause(force) {
    if (!running || overlayFinale.classList.contains("show")) return;
    paused = typeof force === "boolean" ? force : !paused;
    show(overlayPause, paused);
    if (paused) TechnoAudio.pause();
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (!paused) {
      time += dt;
      dust.forEach(function (d) {
        d.x += d.vx;
        d.y += d.vy;
        if (d.y > H + 4) d.y = -4;
        if (d.x < -4) d.x = W + 4;
        if (d.x > W + 4) d.x = -4;
      });
      particles.forEach(function (pt) {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.life -= dt * 1.4;
      });
      particles = particles.filter(function (pt) { return pt.life > 0; });
      if (flying) {
        shipT += (shipTargetT - shipT) * Math.min(1, dt * 2.4);
        if (Math.abs(shipTargetT - shipT) < 0.004) {
          shipT = shipTargetT;
          afterFlight();
        }
      }
      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) arrivalToast.hidden = true;
      }
    }
    draw();
    raf = requestAnimationFrame(tick);
  }

  document.querySelectorAll("[data-mode]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      startMode(btn.getAttribute("data-mode"));
    });
  });

  quizOptions.addEventListener("click", function (ev) {
    const btn = ev.target.closest(".quiz-option");
    if (!btn) return;
    TechnoAudio.unlock();
    answer(Number(btn.getAttribute("data-i")));
  });

  document.getElementById("btn-fact").addEventListener("click", function () {
    TechnoAudio.click();
    advanceAfterFact();
  });
  document.getElementById("btn-pause").addEventListener("click", function () { togglePause(); });
  document.getElementById("btn-resume").addEventListener("click", function () { togglePause(false); });
  document.getElementById("btn-restart").addEventListener("click", backToStart);
  document.getElementById("btn-restart-2").addEventListener("click", backToStart);
  document.getElementById("btn-again").addEventListener("click", backToStart);
  document.getElementById("btn-home").addEventListener("click", function () { TechnoShared.goHome("../../index.html"); });
  document.getElementById("btn-home-2").addEventListener("click", function () { TechnoShared.goHome("../../index.html"); });
  document.getElementById("btn-home-3").addEventListener("click", function () { TechnoShared.goHome("../../index.html"); });
  TechnoShared.bindMute(document.getElementById("btn-mute"));

  window.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") togglePause();
    if (!running || paused || answered) return;
    const n = Number(ev.key);
    if (n >= 1 && n <= 4) answer(n - 1);
  });

  window.addEventListener("resize", resize);
  resize();
  updateStartProgress();
  updateHud();
  raf = requestAnimationFrame(tick);
})();
