(function () {
  const canvas = document.getElementById("lab");
  const ctx = canvas.getContext("2d");
  const LEVELS = window.ROBO_LEVELS;
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const CMD_LABEL = {
    forward: "קדימה",
    left: "פנייה שמאלה",
    right: "פנייה ימינה",
    repeat: "חזור",
    ifWall: "אם יש קיר",
    ifClear: "אם פנוי מלפנים"
  };

  let difficulty = "mid";
  let showHints = true;
  let levelIndex = 0;
  let program = [];
  let selectedPath = null;
  let insertPath = null;
  let robot, collected, running = false, paused = false, stepping = false;
  let anim = null;
  let message = "";
  let progress = TechnoStorage.getProgress("robo-code");
  if (!progress.stars) progress.stars = {};
  if (!progress.unlocked) progress.unlocked = 1;

  function saveProgress() {
    TechnoStorage.setProgress("robo-code", progress);
    const total = TechnoStorage.getStarsTotal("robo-code");
    TechnoStorage.setHighScore("robo-code", total);
  }

  function level() { return LEVELS[levelIndex]; }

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
    robot = { x: info.start.x, y: info.start.y, dir: level().dir, bump: 0 };
    collected = {};
    if (cell(robot.x, robot.y) === "P") collected[robot.x + "," + robot.y] = true;
    message = "";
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
      btn.textContent = CMD_LABEL[type];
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
    let target = program;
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

  function renderProgram() {
    const root = document.getElementById("program");
    root.innerHTML = "";
    if (!program.length) {
      root.innerHTML = "<p class='hint'>התוכנית ריקה. הוסיפו פקודות מהצד.</p>";
      return;
    }
    function walk(list, path) {
      list.forEach(function (cmd, idx) {
        const here = path.concat([idx]);
        const el = document.createElement("div");
        el.className = "block" + (selectedPath && pathKey(selectedPath) === pathKey(here) ? " selected" : "");
        const label = document.createElement("div");
        label.textContent = CMD_LABEL[cmd.type];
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
          });
          el.appendChild(input);
        }
        el.addEventListener("click", function (e) {
          e.stopPropagation();
          selectedPath = here;
          renderProgram();
        });
        if (cmd.body) {
          const kids = document.createElement("div");
          kids.className = "kids";
          if (!cmd.body.length) kids.innerHTML = "<div class='hint'>הוסיפו פקודות לתוך הבלוק</div>";
          el.appendChild(kids);
          root.appendChild(el);
          const holder = document.createElement("div");
          holder.style.marginRight = "18px";
          root.appendChild(holder);
          const oldRoot = root;
          // render children into holder by temporarily swapping? simpler recurse append
          cmd.body.forEach(function () {});
          walkInto(cmd.body, here, holder);
          return;
        }
        root.appendChild(el);
      });
    }
    function walkInto(list, path, container) {
      list.forEach(function (cmd, idx) {
        const here = path.concat([idx]);
        const el = document.createElement("div");
        el.className = "block" + (selectedPath && pathKey(selectedPath) === pathKey(here) ? " selected" : "");
        el.textContent = CMD_LABEL[cmd.type] + (cmd.type === "repeat" ? " ×" + cmd.count : "");
        el.addEventListener("click", function (e) {
          e.stopPropagation();
          selectedPath = here;
          renderProgram();
        });
        container.appendChild(el);
        if (cmd.body) {
          const holder = document.createElement("div");
          holder.style.marginRight = "18px";
          container.appendChild(holder);
          walkInto(cmd.body, here, holder);
        }
      });
    }
    walk(program, []);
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

  function compile(list, out) {
    list.forEach(function (cmd) {
      if (cmd.type === "repeat") {
        for (let i = 0; i < cmd.count; i++) compile(cmd.body || [], out);
      } else if (cmd.type === "ifWall" || cmd.type === "ifClear") {
        const inner = [];
        compile(cmd.body || [], inner);
        out.push({ type: cmd.type, body: inner });
      } else {
        out.push({ type: cmd.type });
      }
    });
    return out;
  }

  function applyPrimitive(cmd) {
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
      return;
    }
    if (stepOnce) {
      stepOnce = false;
      running = false;
      return;
    }
    setTimeout(function () { executeStepList(queue, done); }, 280);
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
      TechnoAudio.win();
      document.getElementById("win-text").textContent =
        "הרובוט הגיע ליעד עם " + blocks + " פקודות. קיבלתם " + stars + " כוכבים.";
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
      stepQueue = compile(program, []);
    }
    executeStepList(stepQueue, function () {
      running = false;
      stepQueue = null;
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

  function draw() {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#d7ebbc";
    ctx.fillRect(0, 0, W, H);
    const map = level().map;
    const rows = map.length, cols = map[0].length;
    const size = Math.floor(Math.min((W - 40) / cols, (H - 40) / rows));
    const ox = Math.floor((W - size * cols) / 2);
    const oy = Math.floor((H - size * rows) / 2);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = map[y][x];
        const px = ox + x * size, py = oy + y * size;
        ctx.fillStyle = c === "#" ? "#7e65aa" : ((x + y) % 2 ? "#eef6d8" : "#e4f0cc");
        ctx.fillRect(px + 2, py + 2, size - 4, size - 4);
        if (c === "G") {
          ctx.fillStyle = "#e7185f";
          ctx.fillRect(px + size * 0.45, py + size * 0.2, 4, size * 0.55);
          ctx.beginPath();
          ctx.moveTo(px + size * 0.48, py + size * 0.22);
          ctx.lineTo(px + size * 0.78, py + size * 0.34);
          ctx.lineTo(px + size * 0.48, py + size * 0.46);
          ctx.fill();
        }
        if (c === "P" && !collected[x + "," + y]) {
          ctx.fillStyle = "#fecc0f";
          ctx.beginPath();
          ctx.arc(px + size / 2, py + size / 2, size * 0.18, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (robot) {
      const px = ox + robot.x * size + size / 2 + (robot.bump ? Math.sin(robot.bump) * 3 : 0);
      const py = oy + robot.y * size + size / 2;
      if (robot.bump) robot.bump -= 1;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(robot.dir * Math.PI / 2);
      ctx.fillStyle = "#56a2d9";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-size * 0.28, -size * 0.28, size * 0.56, size * 0.56, 8);
      else ctx.rect(-size * 0.28, -size * 0.28, size * 0.56, size * 0.56);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(-size * 0.1, -size * 0.06, size * 0.06, 0, Math.PI * 2);
      ctx.arc(size * 0.1, -size * 0.06, size * 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fecc0f";
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.34);
      ctx.lineTo(size * 0.1, -size * 0.18);
      ctx.lineTo(-size * 0.1, -size * 0.18);
      ctx.fill();
      ctx.restore();
    }
    if (message) {
      ctx.fillStyle = "rgba(255,253,248,0.92)";
      ctx.fillRect(16, H - 48, W - 32, 34);
      ctx.fillStyle = "#494948";
      ctx.font = "600 16px Rubik, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(message, W / 2, H - 26);
    }
  }

  function start(diff) {
    TechnoAudio.unlock();
    TechnoAudio.click();
    difficulty = diff;
    showHints = diff !== "hard";
    document.getElementById("overlay-start").classList.remove("show");
    let startId = 1;
    if (diff === "mid") startId = Math.min(progress.unlocked, 6);
    if (diff === "hard") startId = Math.min(progress.unlocked, 10);
    if (progress.unlocked < startId) startId = 1;
    loadLevel(Math.max(0, startId - 1));
    resize();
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
  resize();
})();
