(function (global) {
  const PREFIX = "technoplay:";

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (err) {
      /* private mode / quota */
    }
  }

  const Storage = {
    getHighScore(gameId) {
      const n = Number(read("highscore:" + gameId, 0));
      return Number.isFinite(n) ? n : 0;
    },
    setHighScore(gameId, score) {
      const next = Math.max(0, Math.floor(Number(score) || 0));
      const prev = Storage.getHighScore(gameId);
      if (next > prev) write("highscore:" + gameId, next);
      return Math.max(prev, next);
    },
    getMute() {
      return Boolean(read("mute", false));
    },
    setMute(muted) {
      write("mute", Boolean(muted));
    },
    getProgress(gameId) {
      return read("progress:" + gameId, {});
    },
    setProgress(gameId, data) {
      write("progress:" + gameId, data || {});
    },
    getStarsTotal(gameId) {
      const progress = Storage.getProgress(gameId);
      const stars = progress.stars || {};
      return Object.keys(stars).reduce(function (sum, id) {
        return sum + (Number(stars[id]) || 0);
      }, 0);
    }
  };

  global.TechnoStorage = Storage;
})(window);
