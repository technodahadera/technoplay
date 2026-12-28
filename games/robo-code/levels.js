(function (global) {
  /**
   * Maps:
   * # wall  . floor  S start  G goal  P part
   * dir: 0=up, 1=right, 2=down, 3=left
   * Solutions use: F forward, L left, R right, Repeat n [...], IfWall [...], IfClear [...]
   */
  const LEVELS = [
    {
      id: 1,
      title: "צעד ראשון",
      band: "כיתה ג׳",
      conceptId: "sequence",
      hint: "הזיזו את הרובוט קדימה עד הדגל.",
      par: 4,
      allowed: ["forward"],
      dir: 1,
      map: [
        "#######",
        "#S...G#",
        "#######"
      ],
      solution: ["F", "F", "F", "F"]
    },
    {
      id: 2,
      title: "פונים ימינה",
      band: "כיתה ג׳",
      conceptId: "directions",
      hint: "קדימה, פנייה, ועוד קדימה.",
      par: 5,
      allowed: ["forward", "left", "right"],
      dir: 1,
      map: [
        "#####",
        "#S..#",
        "###.#",
        "###G#",
        "#####"
      ],
      solution: ["F", "F", "R", "F", "F"]
    },
    {
      id: 3,
      title: "אוספים חלק",
      band: "כיתה ג׳",
      conceptId: "algorithm",
      hint: "עברו על החלק הצהוב ואז הגיעו לדגל.",
      par: 5,
      allowed: ["forward", "left", "right"],
      dir: 1,
      map: [
        "#######",
        "#S.P.G#",
        "#######"
      ],
      solution: ["F", "F", "F", "F"]
    },
    {
      id: 4,
      title: "מסלול בצורת ר",
      band: "כיתה ג׳",
      conceptId: "path-planning",
      hint: "שתי פניות יובילו אתכם ליעד.",
      par: 10,
      allowed: ["forward", "left", "right"],
      dir: 1,
      map: [
        "######",
        "#S...#",
        "####.#",
        "#G...#",
        "######"
      ],
      solution: ["F", "F", "F", "R", "F", "F", "R", "F", "F", "F"]
    },
    {
      id: 5,
      title: "שני חלקים",
      band: "כיתה ג׳",
      conceptId: "decompose",
      hint: "אספו את שני החלקים לפני הדגל.",
      par: 12,
      allowed: ["forward", "left", "right"],
      dir: 1,
      map: [
        "#######",
        "#S.P..#",
        "#####.#",
        "#G.P..#",
        "#######"
      ],
      solution: ["F", "F", "F", "F", "R", "F", "F", "R", "F", "F", "F", "F"]
    },
    {
      id: 6,
      title: "לולאה ראשונה",
      band: "כיתה ד׳",
      conceptId: "loop",
      hint: "במקום שש פקודות קדימה, השתמשו בחזור.",
      par: 2,
      allowed: ["forward", "left", "right", "repeat"],
      dir: 1,
      map: [
        "#########",
        "#S.....G#",
        "#########"
      ],
      solution: [{ repeat: 6, body: ["F"] }]
    },
    {
      id: 7,
      title: "מסדרון ארוך",
      band: "כיתה ד׳",
      conceptId: "efficiency",
      hint: "לולאה אחת יכולה לעבור מסדרון שלם.",
      par: 8,
      allowed: ["forward", "left", "right", "repeat"],
      dir: 1,
      map: [
        "##########",
        "#S.......#",
        "########.#",
        "#G.......#",
        "##########"
      ],
      solution: [{ repeat: 7, body: ["F"] }, "R", { repeat: 2, body: ["F"] }, "R", { repeat: 7, body: ["F"] }]
    },
    {
      id: 8,
      title: "סיבוב עם חזור",
      band: "כיתה ד׳",
      conceptId: "step-check",
      hint: "חזרו על אותה תבנית של הליכה ופנייה.",
      par: 8,
      allowed: ["forward", "left", "right", "repeat"],
      dir: 1,
      map: [
        "#######",
        "#S....#",
        "#####.#",
        "#####.#",
        "#G....#",
        "#######"
      ],
      solution: [{ repeat: 4, body: ["F"] }, "R", { repeat: 3, body: ["F"] }, "R", { repeat: 4, body: ["F"] }]
    },
    {
      id: 9,
      title: "מעקף קירות",
      band: "כיתה ד׳",
      conceptId: "debug",
      hint: "תכננו מסלול סביב הקירות ואספו את החלק.",
      par: 15,
      allowed: ["forward", "left", "right", "repeat"],
      dir: 1,
      map: [
        "########",
        "#S.#P..#",
        "#..#.#.#",
        "#.##.#.#",
        "#....#G#",
        "########"
      ],
      solution: ["R", { repeat: 3, body: ["F"] }, "L", { repeat: 3, body: ["F"] }, "L", { repeat: 3, body: ["F"] }, "R", { repeat: 2, body: ["F"] }, "R", { repeat: 3, body: ["F"] }]
    },
    {
      id: 10,
      title: "אם יש קיר",
      band: "כיתה ד׳",
      conceptId: "condition",
      hint: "אם יש קיר מלפנים, פנו. אחרת המשיכו קדימה.",
      par: 5,
      allowed: ["forward", "left", "right", "repeat", "ifWall", "ifClear"],
      dir: 1,
      map: [
        "######",
        "#S..##",
        "###.##",
        "###.##",
        "#G...#",
        "######"
      ],
      solution: [{ repeat: 7, body: [{ ifWall: ["R"] }, { ifClear: ["F"] }] }]
    },
    {
      id: 11,
      title: "איסוף בלולאה",
      band: "כיתות ה׳–ו׳",
      conceptId: "efficiency",
      hint: "שלושה חלקים בשורה — לולאה תחסוך פקודות.",
      par: 4,
      allowed: ["forward", "left", "right", "repeat", "ifWall", "ifClear"],
      dir: 1,
      map: [
        "#########",
        "#S.P.P.P#",
        "#######G#",
        "#########"
      ],
      solution: [{ repeat: 6, body: ["F"] }, "R", "F"]
    },
    {
      id: 12,
      title: "מעבדה צפופה",
      band: "כיתות ה׳–ו׳",
      conceptId: "decompose",
      hint: "שלבו לולאות ופניות כדי לאסוף הכול.",
      par: 14,
      allowed: ["forward", "left", "right", "repeat", "ifWall", "ifClear"],
      dir: 1,
      map: [
        "########",
        "#S.P...#",
        "######.#",
        "#P.....#",
        "#.######",
        "#.....G#",
        "########"
      ],
      solution: [
        { repeat: 5, body: ["F"] },
        "R",
        { repeat: 2, body: ["F"] },
        "R",
        { repeat: 5, body: ["F"] },
        "L",
        { repeat: 2, body: ["F"] },
        "L",
        { repeat: 5, body: ["F"] }
      ]
    },
    {
      id: 13,
      title: "תנאי ומסדרון",
      band: "כיתות ה׳–ו׳",
      conceptId: "sensors",
      hint: "השתמשו בתנאי קיר כדי לפנות בזמן הנכון.",
      par: 5,
      allowed: ["forward", "left", "right", "repeat", "ifWall", "ifClear"],
      dir: 1,
      map: [
        "#######",
        "#S....#",
        "#####.#",
        "#G....#",
        "#######"
      ],
      solution: [{ repeat: 10, body: [{ ifWall: ["R"] }, { ifClear: ["F"] }] }]
    },
    {
      id: 14,
      title: "ארבעה חלקים",
      band: "כיתות ה׳–ו׳",
      conceptId: "debug",
      hint: "אספו את כל החלקים בדרך לדגל.",
      par: 14,
      allowed: ["forward", "left", "right", "repeat", "ifWall", "ifClear"],
      dir: 1,
      map: [
        "########",
        "#S.P...#",
        "#.####.#",
        "#P....P#",
        "#.####.#",
        "#...P.G#",
        "########"
      ],
      solution: [
        { repeat: 5, body: ["F"] },
        "R",
        "F",
        "F",
        "R",
        { repeat: 5, body: ["F"] },
        "L",
        "F",
        "F",
        "L",
        { repeat: 5, body: ["F"] }
      ]
    },
    {
      id: 15,
      title: "אתגר המהנדסים",
      band: "כיתות ה׳–ו׳",
      conceptId: "space-robots",
      hint: "תכננו מסלול יעיל עם לולאות ותנאים.",
      par: 14,
      allowed: ["forward", "left", "right", "repeat", "ifWall", "ifClear"],
      dir: 1,
      map: [
        "#########",
        "#S......#",
        "#######.#",
        "#P......#",
        "#.#######",
        "#......G#",
        "#########"
      ],
      solution: [
        { repeat: 6, body: ["F"] },
        "R",
        { repeat: 2, body: ["F"] },
        "R",
        { repeat: 6, body: ["F"] },
        "L",
        { repeat: 2, body: ["F"] },
        "L",
        { repeat: 6, body: ["F"] }
      ]
    }
  ];

  global.ROBO_LEVELS = LEVELS;
})(window);
