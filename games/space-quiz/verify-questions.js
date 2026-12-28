const fs = require("fs");
const vm = require("vm");

const src = fs.readFileSync(__dirname + "/questions.js", "utf8");
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

const questions = sandbox.window.SPACE_QUIZ_QUESTIONS;
const errors = [];

function isHebrew(text) {
  return /[\u0590-\u05FF]/.test(String(text || ""));
}

if (!Array.isArray(questions)) {
  errors.push("SPACE_QUIZ_QUESTIONS is missing");
} else {
  if (questions.length !== 50) {
    errors.push("Expected 50 questions, found " + questions.length);
  }

  const ids = new Set();
  const texts = new Set();
  const counts = { easy: 0, medium: 0, hard: 0 };

  questions.forEach(function (q, i) {
    const label = "Q" + (q && q.id != null ? q.id : i + 1);
    if (!q || typeof q !== "object") {
      errors.push(label + " is not an object");
      return;
    }
    if (q.id !== i + 1) errors.push(label + " id should be " + (i + 1));
    if (ids.has(q.id)) errors.push(label + " duplicate id");
    ids.add(q.id);

    if (!["easy", "medium", "hard"].includes(q.difficulty)) {
      errors.push(label + " invalid difficulty");
    } else {
      counts[q.difficulty] += 1;
    }

    if (!q.question || !isHebrew(q.question)) errors.push(label + " missing Hebrew question");
    if (texts.has(q.question)) errors.push(label + " duplicate question text");
    texts.add(q.question);

    if (!Array.isArray(q.options) || q.options.length !== 4) {
      errors.push(label + " must have 4 options");
    } else {
      const unique = new Set(q.options.map(String));
      if (unique.size !== 4) errors.push(label + " options are not distinct");
      q.options.forEach(function (opt, oi) {
        if (!String(opt || "").trim()) errors.push(label + " empty option " + oi);
      });
    }

    if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) {
      errors.push(label + " invalid correctIndex");
    } else if (q.options && !q.options[q.correctIndex]) {
      errors.push(label + " correctIndex does not point to an option");
    }

    if (!q.fact || !String(q.fact).trim() || !isHebrew(q.fact)) {
      errors.push(label + " missing Hebrew fact");
    }
  });

  if (counts.easy < 15 || counts.medium < 15 || counts.hard < 14) {
    errors.push("Difficulty is unbalanced: " + JSON.stringify(counts));
  }

  console.log("Difficulty counts:", counts);
}

if (errors.length) {
  console.error("Question check failed:");
  errors.forEach(function (err) { console.error(" - " + err); });
  process.exit(1);
}

console.log("OK: 50 unique, valid Hebrew space questions.");
