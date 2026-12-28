(function (global) {
  function qs(sel, root) {
    return (root || document).querySelector(sel);
  }

  function bindMute(button) {
    if (!button || !global.TechnoAudio) return;
    function render() {
      const muted = TechnoAudio.isMuted();
      button.setAttribute("aria-pressed", muted ? "true" : "false");
      button.classList.toggle("is-muted", muted);
      const label = button.querySelector(".mute-label");
      if (label) label.textContent = muted ? "מושתק" : "סאונד";
      else button.textContent = muted ? "מושתק" : "סאונד";
      button.title = muted ? "הפעלת סאונד" : "השתקת סאונד";
    }
    button.addEventListener("click", function () {
      TechnoAudio.unlock();
      TechnoAudio.toggle();
      render();
    });
    render();
  }

  function goHome(homeHref) {
    window.location.href = homeHref || "../../index.html";
  }

  global.TechnoShared = {
    qs: qs,
    bindMute: bindMute,
    goHome: goHome,
    clamp(n, a, b) {
      return Math.max(a, Math.min(b, n));
    },
    rand(a, b) {
      return a + Math.random() * (b - a);
    },
    randInt(a, b) {
      return Math.floor(a + Math.random() * (b - a + 1));
    },
    choice(arr) {
      return arr[Math.floor(Math.random() * arr.length)];
    },
    formatScore(n) {
      return String(Math.floor(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    }
  };
})(window);
