(function (global) {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(function () {});
    return ctx;
  }

  function tone(freq, dur, type, gain, when, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const t0 = ac.currentTime + (when || 0);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, when) {
    const ac = ensure();
    if (!ac || muted) return;
    const t0 = ac.currentTime + (when || 0);
    const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain || 0.05, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const AudioFX = {
    unlock: ensure,
    isMuted() {
      return muted;
    },
    setMuted(value) {
      muted = Boolean(value);
      if (global.TechnoStorage) TechnoStorage.setMute(muted);
    },
    toggle() {
      AudioFX.setMuted(!muted);
      if (!muted) AudioFX.click();
      return muted;
    },
    click() {
      tone(620, 0.07, "triangle", 0.05);
    },
    catch() {
      tone(740, 0.09, "sine", 0.07);
      tone(980, 0.12, "triangle", 0.05, 0.05);
    },
    star() {
      tone(880, 0.08, "sine", 0.06);
      tone(1174, 0.1, "sine", 0.05, 0.06);
      tone(1568, 0.14, "triangle", 0.04, 0.12);
    },
    bonus() {
      tone(523, 0.1, "square", 0.04);
      tone(659, 0.1, "square", 0.04, 0.08);
      tone(784, 0.16, "square", 0.045, 0.16);
    },
    hit() {
      noise(0.18, 0.07);
      tone(180, 0.22, "sawtooth", 0.05, 0, 70);
    },
    miss() {
      tone(240, 0.12, "triangle", 0.04, 0, 140);
    },
    combo() {
      tone(660, 0.08, "sine", 0.05);
      tone(990, 0.12, "sine", 0.05, 0.07);
    },
    level() {
      tone(392, 0.12, "triangle", 0.05);
      tone(523, 0.12, "triangle", 0.05, 0.1);
      tone(659, 0.18, "triangle", 0.06, 0.2);
    },
    coin() {
      tone(988, 0.07, "square", 0.035);
      tone(1318, 0.1, "square", 0.03, 0.05);
    },
    boost() {
      tone(220, 0.28, "sawtooth", 0.04, 0, 660);
    },
    wrong() {
      tone(196, 0.16, "square", 0.04);
      tone(147, 0.2, "square", 0.04, 0.1);
    },
    engine() {
      tone(90, 0.08, "sawtooth", 0.015);
    },
    step() {
      tone(420, 0.06, "triangle", 0.04);
    },
    turn() {
      tone(360, 0.07, "sine", 0.04);
      tone(480, 0.07, "sine", 0.035, 0.05);
    },
    win() {
      tone(523, 0.12, "triangle", 0.06);
      tone(659, 0.12, "triangle", 0.06, 0.12);
      tone(784, 0.12, "triangle", 0.06, 0.24);
      tone(1046, 0.28, "triangle", 0.07, 0.36);
    },
    lose() {
      tone(330, 0.16, "triangle", 0.05);
      tone(247, 0.22, "triangle", 0.05, 0.14);
    },
    pause() {
      tone(300, 0.08, "sine", 0.04);
    }
  };

  if (global.TechnoStorage) muted = TechnoStorage.getMute();
  global.TechnoAudio = AudioFX;
})(window);
