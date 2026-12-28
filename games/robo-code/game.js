(function () {
  const canvas = document.getElementById("lab");
  const ctx = canvas.getContext("2d");
  const LEVELS = window.ROBO_LEVELS;
  const CONCEPTS = (window.RoboConcepts && RoboConcepts.list) || [];
  const GRADE_RANGE = {
    easy: { start: 1, end: 5, label: "כיתה ג׳" },
    mid: { start: 6, end: 10, label: "כיתה ד׳" },
    hard: { start: 11, end: 15, label: "כיתות ה׳–ו׳" }
  };
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const CMD_LABEL = {
    forward: "קדימה",
    left: "פנייה שמאלה",
    right: "פנייה ימינה",
    repeat: "חזור",
    ifWall: "אם יש קיר",
    ifClear: "אם פנוי מלפנים"
  };
  const CMD_ICO = {
    forward: "↑",
    left: "↺",
    right: "↻",
    repeat: "⟳",
    ifWall: "▣",
    ifClear: "◇"
  };

  let difficulty = "mid";
  let showHints = true;
  let levelIndex = 0;
  let program = [];
  let selectedPath = null;
  let robot, collected, running = false, paused = false;
  let anim = null;
  let message = "";
  let executingPath = null;
  let time = 0;
  let last = 0;
  let happyUntil = 0;
  let progress = TechnoStorage.getProgress("robo-code");
  if (!progress.stars) progress.stars = {};
  if (!progress.unlocked) progress.unlocked = 1;
  if (!Array.isArray(progress.concepts)) progress.concepts = [];

  function saveProgress() {
    TechnoStorage.setProgress("robo-code", progress);
    const total = TechnoStorage.getStarsTotal("robo-code");
    TechnoStorage.setHighScore("robo-code", total);
  }

  function level() { return LEVELS[levelIndex]; }

  function conceptOf(lv) {
    return (window.RoboConcepts && RoboConcepts.byId(lv && lv.conceptId)) || null;
  }

  function unlockedConcepts() {
    return Array.isArray(progress.concepts) ? progress.concepts.slice() : [];
  }

  function unlockConcept(id) {
    if (!id) return;
    if (progress.concepts.indexOf(id) === -1) progress.concepts.push(id);
    saveProgress();
    refreshGlossaryButton();
  }

  function refreshGlossaryButton() {
    const btn = document.getElementById("btn-glossary");
    if (btn) btn.textContent = "מילון המתכנת הצעיר (" + unlockedConcepts().length + " / " + CONCEPTS.length + ")";
  }

  function renderConceptPill() {
    const concept = conceptOf(level());
    const pill = document.getElementById("concept-pill");
    const hint = document.getElementById("concept-hint");
    if (!concept) {
      pill.textContent = "מושג השלב";
      hint.hidden = true;
      return;
    }
    pill.textContent = "מושג השלב: " + concept.name;
    hint.textContent = concept.hint;
  }

  function renderGradeTabs() {
    document.querySelectorAll("#grade-tabs [data-grade]").forEach(function (btn) {
      btn.classList.toggle("current", btn.getAttribute("data-grade") === difficulty);
    });
  }

  function renderGlossary(selectedId) {
    const have = unlockedConcepts();
    document.getElementById("glossary-count").textContent = "נפתחו " + have.length + " מתוך " + CONCEPTS.length + " מושגים";
    const grid = document.getElementById("glossary-grid");
    grid.innerHTML = CONCEPTS.map(function (concept) {
      const open = have.indexOf(concept.id) !== -1;
      return '<button class="collect-card' + (open ? "" : " is-locked") + '" type="button" data-concept="' + concept.id + '"' + (open ? "" : " disabled") + ">" +
        '<div class="mini-badge" style="background:#1f9aa8">' + (open ? "✓" : "?") + "</div>" +
        "<strong>" + (open ? concept.name : "עדיין נעול") + "</strong>" +
        "<span>" + (open ? "לחצו לקריאה" : "השלימו שלב כדי לפתוח") + "</span>" +
        "</button>";
    }).join("");
    const detail = document.getElementById("glossary-detail");
    const concept = selectedId ? RoboConcepts.byId(selectedId) : null;
    if (concept && have.indexOf(concept.id) !== -1) {
      detail.hidden = false;
      detail.innerHTML = "<strong>" + concept.name + "</strong><p>" + concept.explain + "</p><p>" + concept.example + "</p>";
    } else {
      detail.hidden = true;
      detail.innerHTML = "";
    }
    grid.querySelectorAll("[data-concept]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        TechnoAudio.click();
        renderGlossary(btn.getAttribute("data-concept"));
      });
    });
  }

  function openGlossary() {
    renderGlossary(null);
    document.getElementById("overlay-glossary").classList.add("show");
    TechnoAudio.click();
  }

  function closeGlossary() {
    document.getElementById("overlay-glossary").classList.remove("show");
  }

  function jumpToGrade(diff) {
    difficulty = diff;
    showHints = diff !== "hard";
    const range = GRADE_RANGE[diff] || GRADE_RANGE.easy;
    progress.unlocked = Math.max(progress.unlocked || 1, range.start);
    saveProgress();
    let startId = range.start;
    if (progress.unlocked > range.start) startId = Math.min(progress.unlocked, range.end);
    document.getElementById("overlay-start").classList.remove("show");
    document.getElementById("overlay-win").classList.remove("show");
    loadLevel(Math.max(0, startId - 1));
    renderGradeTabs();
    resize();
  }

  function parseLevel(lv) {
    let start, goal;
    const parts = [];
    lv.map.forEach(function (row, y) {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === "S") start = { x: x, y: y };
        if (row[x] === "G") goal = { x: x, y: y };
        if (row[x] === "P") parts.push(x + "," + y);
      }
    });
    return { start: start, goal: goal, parts: parts };
  }

  function cell(x, y) {
    const map = level().map;
    if (y < 0 || y >= map.length || x < 0 || x >= map[y].length) return "#";
    return map[y][x];
  }

  function resetRobot() {
    const info = parseLevel(level());
    robot = {
      x: info.start.x,
      y: info.start.y,
      dir: level().dir,
      bump: 0,
      vx: info.start.x,
      vy: info.start.y,
      vdir: level().dir * Math.PI / 2
    };
    collected = {};
    if (cell(robot.x, robot.y) === "P") collected[robot.x + "," + robot.y] = true;
    message = "";
    executingPath = null;
    happyUntil = 0;
    draw();
  }

  function wallAhead() {
    const d = DIRS[robot.dir];
    return cell(robot.x + d[0], robot.y + d[1]) === "#";
  }

  function countBlocks(list) {
    let n = 0;
    (list || []).forEach(function (cmd) {
      n += 1;
      if (cmd.body) n += countBlocks(cmd.body);
    });
    return n;
  }

  function starsFor(blocks) {
    if (blocks <= level().par) return 3;
    if (blocks <= level().par + 3) return 2;
    return 1;
  }

  function updateHud() {
    document.getElementById("hud-level").textContent = "שלב: " + level().id;
    document.getElementById("hud-stars").textContent = "כוכבים: " + TechnoStorage.getStarsTotal("robo-code");
    document.getElementById("hud-blocks").textContent = "פקודות: " + countBlocks(program);
    document.getElementById("level-title").textContent = "שלב " + level().id + " · " + level().title;
    document.getElementById("level-hint").textContent = showHints ? level().hint : "נסו לפתור בלי רמז. אפשר לבקש רמז אחרי כמה ניסיונות.";
    renderConceptPill();
    renderGradeTabs();
    refreshGlossaryButton();
  }

  function renderLevels() {
    const grid = document.getElementById("level-grid");
    grid.innerHTML = "";
    LEVELS.forEach(function (lv, idx) {
      const btn = document.createElement("button");
      btn.type = "button";
      const locked = lv.id > progress.unlocked;
      btn.className = (locked ? "locked " : "") + (idx === levelIndex ? "current" : "");
      btn.disabled = locked;
      const st = progress.stars[lv.id] || 0;
      btn.innerHTML = lv.id + '<span class="mini-stars">' + "★".repeat(st) + "☆".repeat(3 - st) + "</span>";
      btn.addEventListener("click", function () {
        if (locked) return;
        loadLevel(idx);
      });
      grid.appendChild(btn);
    });
  }

  function renderPalette() {
    const pal = document.getElementById("palette");
    pal.innerHTML = "";
    level().allowed.forEach(function (type) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cmd-" + type;
      btn.textContent = CMD_ICO[type] + "  " + CMD_LABEL[type];
      btn.addEventListener("click", function () { addCommand(type); });
      pal.appendChild(btn);
    });
  }

  function pathKey(path) { return path.join("."); }

  function getList(path) {
    let list = program;
    for (let i = 0; i < path.length; i++) list = list[path[i]].body;
    return list;
  }

  function addCommand(type) {
    if (running) return;
    TechnoAudio.click();
    const cmd = { type: type };
    if (type === "repeat") { cmd.count = 3; cmd.body = []; }
    if (type === "ifWall" || type === "ifClear") cmd.body = [];
    if (selectedPath && selectedPath.length) {
      const parentPath = selectedPath.slice(0, -1);
      const idx = selectedPath[selectedPath.length - 1];
      const parent = getList(parentPath);
      const selected = parent[idx];
      if (selected && selected.body && (type === "forward" || type === "left" || type === "right" || type === "repeat" || type === "ifWall" || type === "ifClear")) {
        selected.body.push(cmd);
        selectedPath = parentPath.concat([idx, selected.body.length - 1]);
        renderProgram();
        updateHud();
        return;
      }
      parent.splice(idx + 1, 0, cmd);
      selectedPath = parentPath.concat([idx + 1]);
    } else {
      program.push(cmd);
      selectedPath = [program.length - 1];
    }
    renderProgram();
    updateHud();
  }

  function blockClass(cmd, here) {
    let cls = "block cmd-" + cmd.type;
    if (selectedPath && pathKey(selectedPath) === pathKey(here)) cls += " selected";
    if (executingPath && pathKey(executingPath) === pathKey(here)) cls += " executing";
    return cls;
  }

  function renderProgram() {
    const root = document.getElementById("program");
    root.innerHTML = "";
    if (!program.length) {
      root.innerHTML = "<p class='hint'>התוכנית ריקה. הוסיפו פקודות מהצד.</p>";
      return;
    }
    function makeBlock(cmd, here) {
      const el = document.createElement("div");
      el.className = blockClass(cmd, here);
      el.dataset.path = pathKey(here);
      const label = document.createElement("div");
      label.innerHTML = "<span class='block-ico'>" + CMD_ICO[cmd.type] + "</span> " + CMD_LABEL[cmd.type] + (cmd.type === "repeat" ? " ×" + cmd.count : "");
      el.appendChild(label);
      if (cmd.type === "repeat") {
        const input = document.createElement("input");
        input.className = "repeat-count";
        input.type = "number";
        input.min = "2";
        input.max = "12";
        input.value = cmd.count;
        input.addEventListener("click", function (e) { e.stopPropagation(); });
        input.addEventListener("change", function () {
          cmd.count = TechnoShared.clamp(parseInt(input.value, 10) || 2, 2, 12);
          input.value = cmd.count;
          renderProgram();
        });
        el.appendChild(input);
      }
      el.addEventListener("click", function (e) {
        e.stopPropagation();
        selectedPath = here;
        renderProgram();
      });
      return el;
    }
    function walkInto(list, path, container) {
      list.forEach(function (cmd, idx) {
        const here = path.concat([idx]);
        container.appendChild(makeBlock(cmd, here));
        if (cmd.body) {
          const holder = document.createElement("div");
          holder.style.marginRight = "18px";
          container.appendChild(holder);
          walkInto(cmd.body, here, holder);
        }
      });
    }
    walkInto(program, [], root);
  }

  function deleteSelected() {
    if (!selectedPath || running) return;
    const parent = getList(selectedPath.slice(0, -1));
    parent.splice(selectedPath[selectedPath.length - 1], 1);
    selectedPath = null;
    TechnoAudio.click();
    renderProgram();
    updateHud();
  }

  function compile(list, out, path) {
    list.forEach(function (cmd, idx) {
      const here = (path || []).concat([idx]);
      if (cmd.type === "repeat") {
        for (let i = 0; i < cmd.count; i++) compile(cmd.body || [], out, here);
      } else if (cmd.type === "ifWall" || cmd.type === "ifClear") {
        const inner = [];
        compile(cmd.body || [], inner, here);
        out.push({ type: cmd.type, body: inner, path: here });
      } else {
        out.push({ type: cmd.type, path: here });
      }
    });
    return out;
  }

  function applyPrimitive(cmd) {
    executingPath = cmd.path || null;
    renderProgram();
    if (cmd.type === "left") {
      robot.dir = (robot.dir + 3) % 4;
      TechnoAudio.turn();
      return true;
    }
    if (cmd.type === "right") {
      robot.dir = (robot.dir + 1) % 4;
      TechnoAudio.turn();
      return true;
    }
    if (cmd.type === "forward") {
      const d = DIRS[robot.dir];
      const nx = robot.x + d[0], ny = robot.y + d[1];
      if (cell(nx, ny) === "#") {
        robot.bump = 8;
        message = "הרובוט נתקל בקיר. אפסו ונסו תוכנית אחרת.";
        TechnoAudio.hit();
        return false;
      }
      robot.x = nx;
      robot.y = ny;
      if (cell(nx, ny) === "P") {
        collected[nx + "," + ny] = true;
        TechnoAudio.star();
      } else {
        TechnoAudio.step();
      }
      return true;
    }
    return true;
  }

  function expandHead(queue) {
    while (queue.length && (queue[0].type === "ifWall" || queue[0].type === "ifClear")) {
      const cmd = queue.shift();
      executingPath = cmd.path || null;
      const take = cmd.type === "ifWall" ? wallAhead() : !wallAhead();
      if (take) {
        for (let i = cmd.body.length - 1; i >= 0; i--) queue.unshift(cmd.body[i]);
      }
    }
  }

  function executeStepList(queue, done) {
    if (paused) {
      anim = function () { executeStepList(queue, done); };
      return;
    }
    expandHead(queue);
    if (!queue.length) {
      done();
      return;
    }
    const cmd = queue.shift();
    const ok = applyPrimitive(cmd);
    draw();
    if (!ok) {
      running = false;
      stepQueue = null;
      executingPath = null;
      renderProgram();
      return;
    }
    if (stepOnce) {
      stepOnce = false;
      running = false;
      return;
    }
    setTimeout(function () { executeStepList(queue, done); }, 320);
  }

  let stepOnce = false;
  let stepQueue = null;

  function checkWin() {
    const info = parseLevel(level());
    const allParts = info.parts.every(function (p) { return collected[p]; });
    const onGoal = robot.x === info.goal.x && robot.y === info.goal.y;
    if (allParts && onGoal) {
      const blocks = countBlocks(program);
      const stars = starsFor(blocks);
      const prev = progress.stars[level().id] || 0;
      progress.stars[level().id] = Math.max(prev, stars);
      progress.unlocked = Math.max(progress.unlocked, Math.min(LEVELS.length, level().id + 1));
      saveProgress();
      const concept = conceptOf(level());
      if (concept) unlockConcept(concept.id);
      TechnoAudio.win();
      happyUntil = time + 2400;
      document.getElementById("win-text").textContent =
        "הרובוט הגיע ליעד עם " + blocks + " פקודות. קיבלתם " + stars + " כוכבים.";
      document.getElementById("concept-win-name").textContent = concept ? concept.name : "מושג חדש";
      document.getElementById("concept-win-text").textContent = concept ? concept.explain : "";
      document.getElementById("concept-win-example").textContent = concept ? ("דוגמה מהחיים: " + concept.example) : "";
      document.getElementById("overlay-win").classList.add("show");
      renderLevels();
      updateHud();
      return true;
    }
    if (!onGoal) message = "הרובוט עדיין לא על הדגל.";
    else message = "צריך לאסוף את כל החלקים לפני הדגל.";
    TechnoAudio.miss();
    return false;
  }

  function runProgram(single) {
    if (running || paused) return;
    if (!program.length) {
      message = "הוסיפו לפחות פקודה אחת.";
      draw();
      return;
    }
    TechnoAudio.unlock();
    running = true;
    stepOnce = Boolean(single);
    if (!single || !stepQueue) {
      resetRobot();
      stepQueue = compile(program, [], []);
    }
    executeStepList(stepQueue, function () {
      running = false;
      stepQueue = null;
      executingPath = null;
      renderProgram();
      checkWin();
      draw();
    });
  }

  function loadLevel(idx) {
    levelIndex = idx;
    program = [];
    selectedPath = null;
    stepQueue = null;
    running = false;
    executingPath = null;
    document.getElementById("overlay-win").classList.remove("show");
    renderPalette();
    renderProgram();
    renderLevels();
    resetRobot();
    updateHud();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function drawFloorTile(px, py, size, x, y) {
    const inset = 5;
    ctx.fillStyle = "#152033";
    ctx.fillRect(px, py, size, size);
    const top = ctx.createLinearGradient(px, py, px, py + size);
    top.addColorStop(0, (x + y) % 2 ? "#4d6490" : "#455a84");
    top.addColorStop(1, "#2a3b5c");
    ctx.fillStyle = top;
    roundRect(px + inset, py + inset, size - inset * 2, size - inset * 2, 7);
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 240, 255, 0.7)";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = "rgba(120, 240, 255, 0.28)";
    ctx.beginPath();
    ctx.moveTo(px + size * 0.2, py + size * 0.5);
    ctx.lineTo(px + size * 0.8, py + size * 0.5);
    ctx.moveTo(px + size * 0.5, py + size * 0.2);
    ctx.lineTo(px + size * 0.5, py + size * 0.8);
    ctx.stroke();
    ctx.fillStyle = "#9af6ff";
    ctx.beginPath();
    ctx.arc(px + size * 0.5, py + size * 0.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWall(px, py, size) {
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(px + 6, py + 10, size - 8, size - 8);
    ctx.fillStyle = "#0d1220";
    ctx.fillRect(px + 2, py + 8, size - 6, size - 8);
    const side = ctx.createLinearGradient(px, py, px, py + size);
    side.addColorStop(0, "#2a334c");
    side.addColorStop(1, "#101624");
    ctx.fillStyle = side;
    ctx.fillRect(px + 2, py + 10, size - 8, size - 14);
    const top = ctx.createLinearGradient(px, py, px, py + size * 0.7);
    top.addColorStop(0, "#8b9bbd");
    top.addColorStop(0.35, "#4d5d82");
    top.addColorStop(1, "#2c3856");
    ctx.fillStyle = top;
    ctx.fillRect(px + 2, py + 1, size - 8, size - 16);
    ctx.fillStyle = "rgba(230, 240, 255, 0.35)";
    ctx.fillRect(px + 6, py + 4, size - 16, 6);
    ctx.strokeStyle = "rgba(170, 200, 230, 0.35)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px + 8, py + 14, size - 20, size - 30);
    ctx.fillStyle = "#d5f4ff";
    [[0.2, 0.28], [0.68, 0.28], [0.2, 0.62], [0.68, 0.62]].forEach(function (p) {
      ctx.beginPath();
      ctx.arc(px + size * p[0], py + size * p[1], 2.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawGear(cx, cy, size, spin) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin);
    ctx.shadowColor = "rgba(255, 210, 70, 0.7)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#f0c14a";
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-size * 0.08, -size * 0.28, size * 0.16, size * 0.14);
    }
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#7a5410";
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawChip(cx, cy, size, spin) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(spin) * 0.15);
    ctx.shadowColor = "rgba(90, 230, 255, 0.7)";
    ctx.shadowBlur = 12;
    const chip = ctx.createLinearGradient(-size * 0.18, -size * 0.18, size * 0.18, size * 0.18);
    chip.addColorStop(0, "#8ef0ff");
    chip.addColorStop(1, "#2a8ad0");
    ctx.fillStyle = chip;
    roundRect(-size * 0.18, -size * 0.18, size * 0.36, size * 0.36, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#e8fbff";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-size * 0.08, -size * 0.08, size * 0.16, size * 0.16);
    ctx.restore();
  }

  function drawGoal(px, py, size) {
    const cx = px + size / 2, cy = py + size / 2;
    const pulse = 0.72 + Math.sin(time / 220) * 0.1;
    ctx.save();
    ctx.shadowColor = "rgba(70, 255, 170, 0.8)";
    ctx.shadowBlur = 16;
    for (let i = 3; i >= 1; i--) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, size * (0.18 + i * 0.09) * pulse, size * (0.12 + i * 0.06) * pulse, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(90, 255, 180," + (0.28 + i * 0.16) + ")";
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    const pad = ctx.createRadialGradient(cx, cy - 4, 4, cx, cy, size * 0.3);
    pad.addColorStop(0, "#f2fff8");
    pad.addColorStop(0.45, "#4af0a0");
    pad.addColorStop(1, "#128050");
    ctx.fillStyle = pad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, size * 0.3, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRobot(px, py, size) {
    const happy = time < happyUntil;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(robot.vdir);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(0, size * 0.28, size * 0.28, size * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2a3140";
    roundRect(-size * 0.3, size * 0.08, size * 0.18, size * 0.22, 4);
    ctx.fill();
    roundRect(size * 0.12, size * 0.08, size * 0.18, size * 0.22, 4);
    ctx.fill();
    ctx.fillStyle = "#d0a43a";
    ctx.beginPath();
    ctx.arc(-size * 0.21, size * 0.19, size * 0.05, 0, Math.PI * 2);
    ctx.arc(size * 0.21, size * 0.19, size * 0.05, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createLinearGradient(0, -size * 0.22, 0, size * 0.22);
    body.addColorStop(0, "#f4fbff");
    body.addColorStop(0.45, "#d7eef2");
    body.addColorStop(1, "#8fb8c0");
    ctx.fillStyle = body;
    roundRect(-size * 0.24, -size * 0.12, size * 0.48, size * 0.34, 10);
    ctx.fill();

    const head = ctx.createRadialGradient(-size * 0.06, -size * 0.28, 4, 0, -size * 0.22, size * 0.24);
    head.addColorStop(0, "#9af4ee");
    head.addColorStop(0.55, "#2eb8c0");
    head.addColorStop(1, "#147880");
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(0, -size * 0.22, size * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#d7eef2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.42);
    ctx.lineTo(0, -size * 0.52);
    ctx.stroke();
    ctx.shadowColor = "#7ef0ff";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#7ef0ff";
    ctx.beginPath();
    ctx.arc(0, -size * 0.55, size * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    const eyeY = -size * 0.24;
    const look = 0;
    ctx.fillStyle = "#062028";
    ctx.beginPath();
    ctx.ellipse(-size * 0.08, eyeY, size * 0.055, happy ? size * 0.03 : size * 0.06, 0, 0, Math.PI * 2);
    ctx.ellipse(size * 0.08, eyeY, size * 0.055, happy ? size * 0.03 : size * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7ef0ff";
    ctx.shadowColor = "#7ef0ff";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(-size * 0.08 + look, eyeY, size * 0.028, 0, Math.PI * 2);
    ctx.arc(size * 0.08 + look, eyeY, size * 0.028, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (happy) {
      ctx.strokeStyle = "#7ef0ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -size * 0.16, size * 0.07, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  function layout() {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    const map = level().map;
    const rows = map.length, cols = map[0].length;
    const size = Math.floor(Math.min((W - 40) / cols, (H - 40) / rows));
    const ox = Math.floor((W - size * cols) / 2);
    const oy = Math.floor((H - size * rows) / 2);
    return { W, H, map, rows, cols, size, ox, oy };
  }

  function draw() {
    if (!robot) return;
    const L = layout();
    ctx.clearRect(0, 0, L.W, L.H);
    const bg = ctx.createLinearGradient(0, 0, 0, L.H);
    bg.addColorStop(0, "#152033");
    bg.addColorStop(1, "#0d1422");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, L.W, L.H);

    for (let y = 0; y < L.rows; y++) {
      for (let x = 0; x < L.cols; x++) {
        const c = L.map[y][x];
        const px = L.ox + x * L.size, py = L.oy + y * L.size;
        if (c === "#") drawWall(px, py, L.size);
        else drawFloorTile(px, py, L.size, x, y);
        if (c === "G") drawGoal(px, py, L.size);
        if (c === "P" && !collected[x + "," + y]) {
          if ((x + y) % 2 === 0) drawGear(px + L.size / 2, py + L.size / 2, L.size, time / 400);
          else drawChip(px + L.size / 2, py + L.size / 2, L.size, time / 280);
        }
      }
    }

    const px = L.ox + robot.vx * L.size + L.size / 2 + (robot.bump ? Math.sin(robot.bump) * 3 : 0);
    const py = L.oy + robot.vy * L.size + L.size / 2;
    drawRobot(px, py, L.size);

    if (message) {
      ctx.fillStyle = "rgba(12, 20, 34, 0.88)";
      roundRect(16, L.H - 50, L.W - 32, 36, 12);
      ctx.fill();
      ctx.fillStyle = "#f4fbff";
      ctx.font = "600 16px Rubik, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(message, L.W / 2, L.H - 27);
    }
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(32, ts - last || 16);
    last = ts;
    time += dt;
    if (robot) {
      robot.vx += (robot.x - robot.vx) * 0.22;
      robot.vy += (robot.y - robot.vy) * 0.22;
      let targetDir = robot.dir * Math.PI / 2;
      let diff = targetDir - robot.vdir;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      robot.vdir += diff * 0.22;
      if (robot.bump) robot.bump -= 1;
    }
    draw();
  }

  function start(diff) {
    TechnoAudio.unlock();
    TechnoAudio.click();
    jumpToGrade(diff);
  }

  document.querySelectorAll("[data-diff]").forEach(function (btn) {
    btn.addEventListener("click", function () { start(btn.getAttribute("data-diff")); });
  });
  document.getElementById("btn-run").addEventListener("click", function () { stepQueue = null; runProgram(false); });
  document.getElementById("btn-step").addEventListener("click", function () { runProgram(true); });
  document.getElementById("btn-reset").addEventListener("click", function () {
    running = false; stepQueue = null; resetRobot(); TechnoAudio.click();
  });
  document.getElementById("btn-delete").addEventListener("click", deleteSelected);
  document.getElementById("btn-clear").addEventListener("click", function () {
    if (running) return;
    program = []; selectedPath = null; renderProgram(); updateHud();
  });
  document.getElementById("btn-next").addEventListener("click", function () {
    const next = Math.min(LEVELS.length - 1, levelIndex + 1);
    loadLevel(next);
  });
  document.getElementById("concept-pill").addEventListener("click", function () {
    const hint = document.getElementById("concept-hint");
    hint.hidden = !hint.hidden;
    TechnoAudio.click();
  });
  document.querySelectorAll("#grade-tabs [data-grade]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      TechnoAudio.click();
      jumpToGrade(btn.getAttribute("data-grade"));
    });
  });
  document.getElementById("btn-glossary").addEventListener("click", openGlossary);
  document.getElementById("btn-glossary-close").addEventListener("click", closeGlossary);
  document.getElementById("btn-retry").addEventListener("click", function () { loadLevel(levelIndex); });
  document.getElementById("btn-pause").addEventListener("click", function () {
    paused = !paused;
    document.getElementById("overlay-pause").classList.toggle("show", paused);
    document.getElementById("btn-pause").textContent = paused ? "המשך" : "השהיה";
    TechnoAudio.pause();
    if (!paused && anim) { const fn = anim; anim = null; fn(); }
  });
  document.getElementById("btn-resume").addEventListener("click", function () {
    document.getElementById("btn-pause").click();
  });
  function restartAll() {
    running = false; paused = false; stepQueue = null;
    document.getElementById("overlay-pause").classList.remove("show");
    document.getElementById("overlay-win").classList.remove("show");
    document.getElementById("overlay-glossary").classList.remove("show");
    document.getElementById("overlay-start").classList.add("show");
  }
  document.getElementById("btn-restart").addEventListener("click", restartAll);
  document.getElementById("btn-restart-2").addEventListener("click", restartAll);
  function home() { TechnoShared.goHome("../../index.html"); }
  document.getElementById("btn-home").addEventListener("click", home);
  document.getElementById("btn-home-2").addEventListener("click", home);
  TechnoShared.bindMute(document.getElementById("btn-mute"));
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape" || e.key === "p" || e.key === "P") document.getElementById("btn-pause").click();
  });

  renderLevels();
  loadLevel(0);
  refreshGlossaryButton();
  resize();
  requestAnimationFrame(loop);
})();
