(function (global) {
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function uniqueWrong(correct, make, count) {
    const set = new Set([String(correct)]);
    const out = [];
    let guard = 0;
    while (out.length < count && guard < 40) {
      guard += 1;
      const w = String(make());
      if (!set.has(w)) {
        set.add(w);
        out.push(w);
      }
    }
    let extra = 1;
    while (out.length < count) {
      const candidate = String(Number(correct) + extra);
      extra += 1;
      if (!set.has(candidate)) {
        set.add(candidate);
        out.push(candidate);
      }
    }
    return out;
  }

  const TECH = {
    easy: [
      { q: "באיזה רכיב מקלידים אותיות?", a: "מקלדת", w: ["עכבר", "רמקול"] },
      { q: "מה מזיזים כדי להזיז את הסמן?", a: "עכבר", w: ["מדפסת", "מיקרופון"] },
      { q: "איפה רואים את התמונה של המחשב?", a: "מסך", w: ["מקלדת", "סוללה"] },
      { q: "איזה מכשיר מדפיס דפים?", a: "מדפסת", w: ["מצלמה", "רמקול"] },
      { q: "במה שומעים צלילים מהמחשב?", a: "רמקול", w: ["מקלדת", "עכבר"] }
    ],
    mid: [
      { q: "מה שומר קבצים גם אחרי כיבוי?", a: "דיסק", w: ["מסך", "עכבר"] },
      { q: "מה זה דפדפן?", a: "תוכנה לגלישה", w: ["סוג של מסך", "כבל חשמל"] },
      { q: "איזה רכיב מעבד מידע במחשב?", a: "מעבד", w: ["רמקול", "עכבר"] },
      { q: "איך קוראים לתוכנה שמפעילה את המחשב?", a: "מערכת הפעלה", w: ["מדפסת", "מקלדת"] },
      { q: "מה תפקיד הזיכרון הזמני?", a: "לשמור מידע בזמן עבודה", w: ["להדפיס", "להשמיע קול"] }
    ],
    hard: [
      { q: "מה ההבדל העיקרי בין חומרה לתוכנה?", a: "חומרה פיזית, תוכנה הוראות", w: ["אין הבדל", "תוכנה היא המסך"] },
      { q: "מה עושה אלגוריתם?", a: "סדרת צעדים לפתרון בעיה", w: ["מדפיס דפים", "טוען סוללה"] },
      { q: "למה משמשת סיסמה חזקה?", a: "להגן על מידע", w: ["להאיץ משחק", "להגדיל מסך"] },
      { q: "מה זה קובץ?", a: "יחידת מידע שמורה", w: ["סוג של עכבר", "צבע במסך"] },
      { q: "מה תפקיד כתובת IP?", a: "לזהות מכשיר ברשת", w: ["להדליק מסך", "לשמור סוללה"] },
      { q: "איך קוראים לרשת של מחשבים בבית ספר?", a: "רשת מקומית", w: ["מסך מגע", "סוללה"] }
    ]
  };

  function mathEasy() {
    const kind = Math.random();
    if (kind < 0.55) {
      const a = 1 + Math.floor(Math.random() * 9);
      const b = 1 + Math.floor(Math.random() * 8);
      const ans = a + b;
      return { text: a + " + " + b + " = ?", answer: String(ans), wrong: uniqueWrong(ans, function () { return ans + (Math.random() < 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * 2)); }, 2), math: true };
    }
    const a = 6 + Math.floor(Math.random() * 10);
    const b = 1 + Math.floor(Math.random() * 5);
    const ans = a - b;
    return { text: a + " − " + b + " = ?", answer: String(ans), wrong: uniqueWrong(ans, function () { return Math.max(0, ans + (Math.random() < 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * 2))); }, 2), math: true };
  }

  function mathMid() {
    const kind = Math.random();
    if (kind < 0.5) {
      const a = 2 + Math.floor(Math.random() * 8);
      const b = 2 + Math.floor(Math.random() * 8);
      const ans = a * b;
      return { text: a + " × " + b + " = ?", answer: String(ans), wrong: uniqueWrong(ans, function () { return ans + (Math.random() < 0.5 ? a : -b); }, 2), math: true };
    }
    if (kind < 0.75) {
      const a = 12 + Math.floor(Math.random() * 28);
      const b = 6 + Math.floor(Math.random() * 18);
      const ans = a + b;
      return { text: a + " + " + b + " = ?", answer: String(ans), wrong: uniqueWrong(ans, function () { return ans + (Math.random() < 0.5 ? 2 : -3); }, 2), math: true };
    }
    const a = 20 + Math.floor(Math.random() * 30);
    const b = 4 + Math.floor(Math.random() * 12);
    const ans = a - b;
    return { text: a + " − " + b + " = ?", answer: String(ans), wrong: uniqueWrong(ans, function () { return ans + (Math.random() < 0.5 ? 2 : -2); }, 2), math: true };
  }

  function mathHard() {
    const kind = Math.random();
    if (kind < 0.4) {
      const b = 2 + Math.floor(Math.random() * 8);
      const ans = 2 + Math.floor(Math.random() * 9);
      const a = b * ans;
      return { text: a + " ÷ " + b + " = ?", answer: String(ans), wrong: uniqueWrong(ans, function () { return ans + (Math.random() < 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * 2)); }, 2), math: true };
    }
    if (kind < 0.75) {
      const a = 3 + Math.floor(Math.random() * 8);
      const b = 2 + Math.floor(Math.random() * 6);
      const c = 1 + Math.floor(Math.random() * 9);
      const ans = a * b + c;
      return { text: a + " × " + b + " + " + c + " = ?", answer: String(ans), wrong: uniqueWrong(ans, function () { return a * (b + c); }, 2), math: true };
    }
    const a = 20 + Math.floor(Math.random() * 40);
    const b = 8 + Math.floor(Math.random() * 20);
    const ans = a - b;
    return { text: a + " − " + b + " = ?", answer: String(ans), wrong: uniqueWrong(ans, function () { return a + b; }, 2), math: true };
  }

  function makeQuestion(diff) {
    const useTech = Math.random() < 0.34;
    let raw;
    if (useTech) {
      const item = TECH[diff][Math.floor(Math.random() * TECH[diff].length)];
      raw = { text: item.q, answer: item.a, wrong: item.w.slice(), math: false };
    } else if (diff === "easy") raw = mathEasy();
    else if (diff === "hard") raw = mathHard();
    else raw = mathMid();

    const options = shuffle([raw.answer].concat(raw.wrong.slice(0, 2)));
    return {
      text: raw.text,
      math: raw.math,
      answer: raw.answer,
      options: options,
      correctLane: options.indexOf(raw.answer)
    };
  }

  global.TechnoQuestions = { makeQuestion: makeQuestion };
})(window);
