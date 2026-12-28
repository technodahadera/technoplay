/**
 * TechnoPlay game registry.
 * To add a game: create games/<id>/index.html and append an entry here.
 */
window.TECHNOPLAY_GAMES = [
  {
    id: "catch-spaceship",
    title: "תפוס את החללית",
    description: "הטיסו רחפת, תפסו חלליות וכוכבים, והתחמקו ממטאורים. משחק מהיר עם קומבואים ובונוסים.",
    grades: "כיתות ג׳–ו׳",
    path: "games/catch-spaceship/index.html",
    cover: "assets/cover-catch-spaceship.jpg",
    scoreKey: "catch-spaceship",
    scoreLabel: "שיא מקומי",
    accent: "#56A2D9",
    accent2: "#51B6BC",
    icon: "ship"
  },
  {
    id: "techno-race",
    title: "טכנו־רייס",
    description: "מירוץ עתידני מול מכוניות יריבות. אספו מטבעות, עברו שערי טורבו וענו נכון כדי לקבל האצה.",
    grades: "כיתות ג׳–ו׳",
    path: "games/techno-race/index.html",
    cover: "assets/cover-techno-race.jpg",
    scoreKey: "techno-race",
    scoreLabel: "שיא מקומי",
    accent: "#EC6707",
    accent2: "#FECC0F",
    icon: "race"
  },
  {
    id: "robo-code",
    title: "רובו־קוד",
    description: "הרכיבו פקודות, הובילו רובוט במעבדה, אספו חלקים והגיעו ליעד. חשיבה חישובית בשלבים.",
    grades: "כיתות ג׳–ו׳",
    path: "games/robo-code/index.html",
    cover: "assets/cover-robo-code.jpg",
    scoreKey: "robo-code",
    scoreLabel: "כוכבים",
    accent: "#8EC038",
    accent2: "#7E65AA",
    icon: "robot",
    scoreType: "stars"
  },
  {
    id: "space-quiz",
    title: "מסע לכוכב המסתורי",
    description: "ענו על שאלות על מערכת השמש והחלל, והטיסו חללית מתחנה לתחנה עד הכוכב המסתורי.",
    grades: "כיתות ג׳–ו׳",
    path: "games/space-quiz/index.html",
    cover: "assets/cover-space-quiz.jpg",
    scoreKey: "space-quiz",
    scoreLabel: "שאלות שנפתרו",
    accent: "#3ED0D4",
    accent2: "#7E65AA",
    icon: "quiz",
    scoreType: "space"
  }
];
