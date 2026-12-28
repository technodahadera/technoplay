(function () {
  const grid = document.getElementById("games-grid");
  const games = window.TECHNOPLAY_GAMES || [];

  function scoreText(game) {
    if (game.scoreType === "stars") {
      const stars = TechnoStorage.getStarsTotal(game.id);
      return stars ? stars + " כוכבים" : "עדיין אין כוכבים";
    }
    if (game.scoreType === "space") {
      const progress = TechnoStorage.getProgress(game.id) || {};
      const known = Array.isArray(progress.correctIds) ? progress.correctIds.length : 0;
      return known ? known + " מתוך 50" : "עדיין אין התקדמות";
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
        <div class="card-art">
          <img class="card-cover" src="${game.cover}" alt="">
          <span class="card-badge">${game.grades}</span>
          <span class="card-vignette" aria-hidden="true"></span>
        </div>
        <div class="card-body">
          <h3>${game.title}</h3>
          <p>${game.description}</p>
          <div class="card-meta">
            <span class="grade-tag">${game.scoreLabel}</span>
            <span class="score-tag">${scoreText(game)}</span>
          </div>
          <span class="play-btn"><span>שחקו עכשיו</span></span>
        </div>
      </a>`;
  }).join("");
})();
