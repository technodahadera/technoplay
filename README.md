# טכנופליי

טכנופליי הוא אתר משחקים חינוכיים בעברית לחוגי המחשבים של טכנודע. האתר מיועד לכיתות ג׳–ו׳, רץ כאתר סטטי בלי שלב בנייה, ומתאים ל־GitHub Pages.

כתובת האתר: [https://technodahadera.github.io/technoplay/](https://technodahadera.github.io/technoplay/)

## איך מריצים מקומית

מתוך תיקיית הפרויקט:

```bash
python3 -m http.server 8080
```

ואז פותחים את `http://localhost:8080/`.

כדי לבדוק הגשה מתת־נתיב כמו ב־GitHub Pages:

```bash
mkdir -p /tmp/pages
ln -sfn "$(pwd)" /tmp/pages/technoplay
python3 -m http.server 8080 --directory /tmp/pages
```

ואז פותחים את `http://localhost:8080/technoplay/`.

כל הנתיבים באתר יחסיים, ו־`index.html` נמצא בשורש.

## מבנה האתר

- `index.html` — דף הבית עם כרטיסי המשחקים
- `js/registry.js` — רשימת המשחקים שמופיעים בדף הבית
- `js/storage.js` — שמירת שיאים, השתקה והתקדמות ב־`localStorage`
- `js/audio.js` — אפקטים קוליים שנוצרים ב־Web Audio
- `games/<שם-המשחק>/` — תיקייה נפרדת לכל משחק
- `assets/logo.png` — לוגו טכנודע
- `assets/fonts/` — גופן Rubik מקומי
- `assets/cover-*.jpg` — איורי כריכה לכרטיסי המשחקים ולמסכי הפתיחה, כולל `cover-space-quiz.jpg`
- `assets/bg-space-nebula.jpg` — רקע חלל למשחק תפוס את החללית
- `assets/bg-race-skyline.jpg` — קו רקיע למשחק טכנו־רייס

אין חשבונות, אין פרסומות, אין מעקב ואין קישורים חיצוניים מתוך המשחקים.

## איך מוסיפים משחק חדש

1. צרו תיקייה חדשה: `games/my-game/`
2. הוסיפו בה לפחות `index.html`. אפשר להוסיף גם `game.js` ו־`style.css`.
3. בדף המשחק השתמשו בנתיבים יחסיים לקבצים המשותפים, למשל:
   - `../../css/shared.css`
   - `../../css/game.css`
   - `../../js/storage.js`
   - `../../js/audio.js`
   - `../../js/shared.js`
   - `../../assets/logo.png`
   - כפתור חזרה: `../../index.html`
4. כללו במשחק:
   - בחירת רמה: קל / בינוני / מאתגר
   - הוראות קצרות בעברית
   - השהיה, התחלה מחדש, חזרה לדף הבית
   - כפתור השתקה שמשתמש ב־`TechnoAudio`
   - שמירת שיא עם `TechnoStorage.setHighScore("my-game", score)`
5. פתחו את `js/registry.js` והוסיפו רשומה בסוף המערך:

```js
{
  id: "my-game",
  title: "שם המשחק",
  description: "תיאור קצר בעברית.",
  grades: "כיתות ג׳–ו׳",
  path: "games/my-game/index.html",
  scoreKey: "my-game",
  scoreLabel: "שיא מקומי",
  accent: "#56A2D9",
  accent2: "#51B6BC",
  icon: "ship",
  cover: "assets/cover-my-game.jpg"
}
```

6. רעננו את דף הבית. הכרטיס החדש יופיע אוטומטית.

אם המשחק שומר התקדמות ולא רק שיא, שמרו אותה עם `TechnoStorage.setProgress("my-game", data)` והציגו בדף הבית לפי הצורך.

## משחקים קיימים

1. **תפוס את החללית** — משחק תפיסה מהיר עם קומבואים, בונוסים ומטאורים.
2. **טכנו־רייס** — מירוץ עם מכשולים, מטבעות ושערי טורבו עם שאלות.
3. **רובו־קוד** — חידות חשיבה חישובית עם פקודות, לולאות ותנאים. יש 15 שלבים.
4. **מסע לכוכב המסתורי** — שאלון חלל ומערכת השמש עם 50 שאלות, מסע בין כוכבי לכת ושמירת התקדמות.

## GitHub Pages

האתר מוגש מהענף `main` ומהשורש של המאגר. אין צורך בפקודת בנייה.
