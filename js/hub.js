(function () {
  const grid = document.getElementById("games-grid");
  const games = window.TECHNOPLAY_GAMES || [];

  function art(icon) {
    if (icon === "ship") {
      return `
        <svg viewBox="0 0 360 168" role="img" aria-hidden="true">
          <defs>
            <linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#1b3b63"/>
              <stop offset="1" stop-color="#56a2d9"/>
            </linearGradient>
          </defs>
          <rect width="360" height="168" fill="url(#sky1)"/>
          <circle cx="48" cy="36" r="2" fill="#fff"/>
          <circle cx="92" cy="22" r="1.5" fill="#fff"/>
          <circle cx="300" cy="40" r="2" fill="#fecc0f"/>
          <circle cx="250" cy="18" r="1.4" fill="#fff"/>
          <polygon points="180,28 188,48 210,48 192,60 198,82 180,70 162,82 168,60 150,48 172,48" fill="#fecc0f"/>
          <ellipse cx="250" cy="70" rx="18" ry="10" fill="#e7185f"/>
          <rect x="238" y="66" width="24" height="8" rx="4" fill="#fff"/>
          <circle cx="78" cy="78" r="10" fill="#8d6a4a"/>
          <circle cx="74" cy="74" r="3" fill="#c4a07a"/>
          <path d="M120 138 h120 l-16 -22 h-88 z" fill="#51b6bc"/>
          <ellipse cx="180" cy="118" rx="28" ry="12" fill="#d9f4f6"/>
          <rect x="168" y="108" width="24" height="10" rx="4" fill="#7e65aa"/>
        </svg>`;
    }
    if (icon === "race") {
      return `
        <svg viewBox="0 0 360 168" role="img" aria-hidden="true">
          <rect width="360" height="168" fill="#1a2230"/>
          <polygon points="70,168 150,40 210,40 290,168" fill="#2c3546"/>
          <polygon points="168,168 176,40 184,40 192,168" fill="#fecc0f"/>
          <rect x="118" y="108" width="46" height="26" rx="6" fill="#ec6707"/>
          <rect x="196" y="78" width="40" height="22" rx="6" fill="#56a2d9"/>
          <rect x="150" y="128" width="60" height="28" rx="7" fill="#e7185f"/>
          <circle cx="300" cy="36" r="16" fill="#fecc0f"/>
          <text x="300" y="41" text-anchor="middle" font-size="14" fill="#494948" font-family="Rubik, sans-serif">?</text>
        </svg>`;
    }
    return `
      <svg viewBox="0 0 360 168" role="img" aria-hidden="true">
        <rect width="360" height="168" fill="#eaf6d8"/>
        <g fill="#cfe6ae">
          <rect x="24" y="24" width="36" height="36" rx="6"/>
          <rect x="66" y="24" width="36" height="36" rx="6"/>
          <rect x="108" y="24" width="36" height="36" rx="6"/>
          <rect x="24" y="66" width="36" height="36" rx="6"/>
          <rect x="108" y="66" width="36" height="36" rx="6"/>
          <rect x="24" y="108" width="36" height="36" rx="6"/>
          <rect x="66" y="108" width="36" height="36" rx="6"/>
          <rect x="108" y="108" width="36" height="36" rx="6"/>
        </g>
        <rect x="66" y="66" width="36" height="36" rx="6" fill="#8ec038"/>
        <circle cx="84" cy="84" r="10" fill="#fff"/>
        <rect x="150" y="108" width="36" height="36" rx="6" fill="#fecc0f"/>
        <rect x="210" y="40" width="120" height="28" rx="10" fill="#7e65aa"/>
        <rect x="210" y="78" width="120" height="28" rx="10" fill="#56a2d9"/>
        <rect x="210" y="116" width="120" height="28" rx="10" fill="#ec6707"/>
      </svg>`;
  }

  function scoreText(game) {
    if (game.scoreType === "stars") {
      const stars = TechnoStorage.getStarsTotal(game.id);
      return stars ? stars + " כוכבים" : "עדיין אין כוכבים";
    }
    const score = TechnoStorage.getHighScore(game.scoreKey);
    return score ? "שיא: " + TechnoSharedFormat(score) : "עדיין אין שיא";
  }

  function TechnoSharedFormat(n) {
    return String(Math.floor(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  grid.innerHTML = games.map(function (game) {
    return `
      <a class="game-card" href="${game.path}">
        <div class="card-art">${art(game.icon)}</div>
        <div class="card-body">
          <h3>${game.title}</h3>
          <p>${game.description}</p>
          <div class="card-meta">
            <span class="grade-tag">${game.grades}</span>
            <span class="score-tag">${scoreText(game)}</span>
          </div>
          <span class="play-btn">שחקו עכשיו</span>
        </div>
      </a>`;
  }).join("");
})();
