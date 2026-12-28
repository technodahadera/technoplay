const fs = require("fs");
const vm = require("vm");
const ctx = { window: {}, global: {} };
ctx.window = ctx;
ctx.global = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + "/levels.js", "utf8").replace("(window)", "(global)").replace(/\(window\)/, "(global)"), ctx);
// levels.js uses window
const src = fs.readFileSync(__dirname + "/levels.js", "utf8");
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const LEVELS = sandbox.window.ROBO_LEVELS;

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function parse(level) {
  const map = level.map;
  let start, goal, parts = [];
  for (let y = 0; y < map.length; y++) {
    for (let x = 0; x < map[y].length; x++) {
      const c = map[y][x];
      if (c === "S") start = { x, y };
      if (c === "G") goal = { x, y };
      if (c === "P") parts.push(x + "," + y);
    }
  }
  return { map, start, goal, parts };
}

function cell(map, x, y) {
  if (y < 0 || y >= map.length || x < 0 || x >= map[y].length) return "#";
  return map[y][x];
}

function run(level, program) {
  const { map, start, goal, parts } = parse(level);
  let x = start.x, y = start.y, dir = level.dir;
  const got = new Set();
  if (cell(map, x, y) === "P") got.add(x + "," + y);
  let steps = 0;
  const MAX = 400;

  function wallAhead() {
    const [dx, dy] = DIRS[dir];
    return cell(map, x + dx, y + dy) === "#";
  }

  function exec(cmd) {
    if (steps++ > MAX) throw new Error("too many steps");
    if (cmd === "F") {
      const [dx, dy] = DIRS[dir];
      const nx = x + dx, ny = y + dy;
      if (cell(map, nx, ny) === "#") throw new Error("bumped wall at " + x + "," + y + " dir " + dir);
      x = nx; y = ny;
      if (cell(map, x, y) === "P") got.add(x + "," + y);
      return;
    }
    if (cmd === "L") { dir = (dir + 3) % 4; return; }
    if (cmd === "R") { dir = (dir + 1) % 4; return; }
    if (cmd && typeof cmd === "object" && cmd.repeat) {
      for (let i = 0; i < cmd.repeat; i++) cmd.body.forEach(exec);
      return;
    }
    if (cmd && typeof cmd === "object" && cmd.ifWall) {
      if (wallAhead()) cmd.ifWall.forEach(exec);
      return;
    }
    if (cmd && typeof cmd === "object" && cmd.ifClear) {
      if (!wallAhead()) cmd.ifClear.forEach(exec);
      return;
    }
    throw new Error("bad cmd " + JSON.stringify(cmd));
  }

  program.forEach(exec);
  const missing = parts.filter(function (p) { return !got.has(p); });
  const onGoal = x === goal.x && y === goal.y;
  return { onGoal, missing, x, y, dir, got: got.size, parts: parts.length };
}

function countBlocks(program) {
  let n = 0;
  program.forEach(function (cmd) {
    n += 1;
    if (cmd && typeof cmd === "object" && cmd.repeat) n += countBlocks(cmd.body);
    if (cmd && typeof cmd === "object" && cmd.ifWall) n += countBlocks(cmd.ifWall);
    if (cmd && typeof cmd === "object" && cmd.ifClear) n += countBlocks(cmd.ifClear);
  });
  return n;
}

const conceptsSrc = fs.readFileSync(__dirname + "/concepts.js", "utf8");
const conceptBox = { window: {} };
vm.createContext(conceptBox);
vm.runInContext(conceptsSrc, conceptBox);
const CONCEPTS = (conceptBox.window.RoboConcepts && conceptBox.window.RoboConcepts.list) || [];
const conceptIds = new Set(CONCEPTS.map(function (c) { return c.id; }));

let failed = 0;
LEVELS.forEach(function (level) {
  if (!level.conceptId || !conceptIds.has(level.conceptId)) {
    failed++;
    console.log("FAIL L" + level.id + " missing concept metadata");
  }
  try {
    const result = run(level, level.solution);
    const blocks = countBlocks(level.solution);
    const ok = result.onGoal && result.missing.length === 0;
    console.log(
      (ok ? "OK  " : "FAIL") +
      " L" + level.id + " " + level.title +
      " pos=" + result.x + "," + result.y +
      " parts=" + result.got + "/" + result.parts +
      " blocks=" + blocks + " par=" + level.par +
      (result.missing.length ? " missing=" + result.missing.join("|") : "")
    );
    if (!ok) failed++;
    if (blocks > level.par) {
      console.log("  WARN par lower than solution blocks");
    }
  } catch (err) {
    failed++;
    console.log("FAIL L" + level.id + " " + level.title + " " + err.message);
  }
});
console.log(failed ? "FAILED " + failed : "ALL SOLVABLE");
process.exit(failed ? 1 : 0);
