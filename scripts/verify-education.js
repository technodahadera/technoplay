const fs = require("fs");
const vm = require("vm");
const path = require("path");

const root = path.join(__dirname, "..");
const errors = [];

function loadWindow(file) {
  const src = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return sandbox.window;
}

function isHebrew(text) {
  return /[\u0590-\u05FF]/.test(String(text || ""));
}

const figuresWin = loadWindow(path.join(root, "games/techno-race/figures.js"));
const figures = figuresWin.TechnoFigures && figuresWin.TechnoFigures.list;
const expectedNames = [
  "דוד בן־גוריון",
  "גולדה מאיר",
  "אילן רמון",
  "פרופ׳ עדה יונת",
  "נעמי שמר",
  "בנימין זאב הרצל",
  "לאה גולדברג",
  "פרופ׳ דן שכטמן",
  "יעל ארד",
  "חנה סנש",
  "יצחק רבין",
  "מנחם בגין",
  "ש״י עגנון",
  "אריק איינשטיין",
  "רחל המשוררת"
];

if (!Array.isArray(figures) || figures.length !== 15) {
  errors.push("Expected 15 Israeli figures, found " + (figures && figures.length));
} else {
  const ids = new Set();
  figures.forEach(function (figure, i) {
    const label = "figure " + (figure && figure.id ? figure.id : i);
    if (!figure || typeof figure !== "object") {
      errors.push(label + " is not an object");
      return;
    }
    ["id", "name", "title", "category", "years", "accentColor", "monogram"].forEach(function (key) {
      if (!figure[key]) errors.push(label + " missing " + key);
    });
    if (ids.has(figure.id)) errors.push(label + " duplicate id");
    ids.add(figure.id);
    if (figure.name !== expectedNames[i]) {
      errors.push(label + " name mismatch: " + figure.name);
    }
    if (!["מנהיגות", "מדע וחלל", "תרבות וספרות", "ספורט"].includes(figure.category)) {
      errors.push(label + " unexpected category " + figure.category);
    }
    if (!Array.isArray(figure.facts) || figure.facts.length !== 3) {
      errors.push(label + " must have 3 facts");
    } else {
      figure.facts.forEach(function (fact, fi) {
        if (!isHebrew(fact) || String(fact).trim().length < 20) {
          errors.push(label + " fact " + (fi + 1) + " is too short or not Hebrew");
        }
      });
    }
    if (!isHebrew(figure.name) || !isHebrew(figure.title)) {
      errors.push(label + " name/title must be Hebrew");
    }
  });
}

const factsWin = loadWindow(path.join(root, "games/catch-spaceship/facts.js"));
const facts = factsWin.SpaceFacts && factsWin.SpaceFacts.list;
if (!Array.isArray(facts) || facts.length !== 30) {
  errors.push("Expected 30 Earth/Space facts, found " + (facts && facts.length));
} else {
  const ids = new Set();
  const titles = new Set();
  const topics = { "כדור הארץ": 0, "החלל": 0 };
  const bands = { easy: 0, mid: 0, hard: 0 };
  facts.forEach(function (fact, i) {
    const label = "fact " + (fact && fact.id ? fact.id : i);
    if (!fact || typeof fact !== "object") {
      errors.push(label + " is not an object");
      return;
    }
    if (!fact.id || ids.has(fact.id)) errors.push(label + " missing/duplicate id");
    ids.add(fact.id);
    if (!topics.hasOwnProperty(fact.topic)) errors.push(label + " invalid topic");
    else topics[fact.topic] += 1;
    if (!["easy", "mid", "hard"].includes(fact.band)) errors.push(label + " invalid band");
    else bands[fact.band] += 1;
    if (!fact.title || !isHebrew(fact.title) || titles.has(fact.title)) {
      errors.push(label + " missing/duplicate Hebrew title");
    }
    titles.add(fact.title);
    if (!fact.text || !isHebrew(fact.text) || String(fact.text).trim().length < 40) {
      errors.push(label + " text must be two useful Hebrew sentences");
    }
  });
  if (topics["כדור הארץ"] !== 15 || topics["החלל"] !== 15) {
    errors.push("Facts must split 15/15 Earth and Space, got " + JSON.stringify(topics));
  }
  if (bands.easy < 8 || bands.mid < 8 || bands.hard < 8) {
    errors.push("Fact bands are unbalanced: " + JSON.stringify(bands));
  }
}

const levelsWin = loadWindow(path.join(root, "games/robo-code/levels.js"));
const conceptsWin = loadWindow(path.join(root, "games/robo-code/concepts.js"));
const LEVELS = levelsWin.ROBO_LEVELS;
const CONCEPTS = conceptsWin.RoboConcepts && conceptsWin.RoboConcepts.list;
if (!Array.isArray(LEVELS) || LEVELS.length !== 15) {
  errors.push("Expected 15 Robo-Code levels");
}
if (!Array.isArray(CONCEPTS) || CONCEPTS.length < 10 || CONCEPTS.length > 12) {
  errors.push("Expected 10–12 programming concepts, found " + (CONCEPTS && CONCEPTS.length));
} else {
  const conceptIds = new Set(CONCEPTS.map(function (c) { return c.id; }));
  CONCEPTS.forEach(function (concept) {
    if (!concept.id) errors.push("concept missing id");
    ["name", "hint", "explain", "example"].forEach(function (key) {
      if (!concept[key] || !isHebrew(concept[key])) {
        errors.push("concept " + concept.id + " missing Hebrew " + key);
      }
    });
  });
  LEVELS.forEach(function (level) {
    if (!level.conceptId || !conceptIds.has(level.conceptId)) {
      errors.push("Level " + level.id + " missing valid conceptId");
    }
  });
}

if (errors.length) {
  console.error("Education check failed:");
  errors.forEach(function (err) { console.error(" - " + err); });
  process.exit(1);
}

console.log("OK: 15 figures × 3 facts, 30 Earth/Space facts, Robo-Code concepts attached.");
