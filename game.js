(() => {
  "use strict";

  const canvas = document.getElementById("chart-canvas");
  const ctx = canvas.getContext("2d");

  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudSymbolsEl = document.getElementById("hud-symbols");
  const hudBearingEl = document.getElementById("hud-bearing");
  const hudTimeEl = document.getElementById("hud-time");
  const panelStatusEl = document.getElementById("panel-status");
  const azimuthSlider = document.getElementById("azimuth-slider");
  const btnCcw15 = document.getElementById("btn-ccw-15");
  const btnCcw2 = document.getElementById("btn-ccw-2");
  const btnCw2 = document.getElementById("btn-cw-2");
  const btnCw15 = document.getElementById("btn-cw-15");
  const btnReveal = document.getElementById("btn-reveal");
  const compassBezelEl = document.getElementById("compass-bezel");
  const compassNeedleEl = document.getElementById("compass-needle");
  const compassTargetMarkerEl = document.getElementById("compass-target-marker");
  const compassTicksEl = document.getElementById("compass-ticks");
  const compassAzimuthEl = document.getElementById("compass-azimuth");
  const controlsHintEl = document.getElementById("controls-hint");

  const overlayEl = document.getElementById("phase-overlay");
  const overlayKickerEl = document.getElementById("overlay-kicker");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlayTimeEl = document.getElementById("overlay-time");
  const overlaySymbolsEl = document.getElementById("overlay-symbols");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnRestart = document.getElementById("btn-restart");
  const btnSound = document.getElementById("btn-sound");
  const soundWave1 = document.getElementById("sound-wave-1");
  const soundWave2 = document.getElementById("sound-wave-2");

  // Compass ticks
  for (let deg = 0; deg < 360; deg += 5) {
    const isMajor = deg % 30 === 0;
    const isCardinal = deg % 90 === 0;
    const rad = ((deg - 90) * Math.PI) / 180;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", (100 + Math.cos(rad) * (isCardinal ? 70 : isMajor ? 74 : 78)).toFixed(2));
    line.setAttribute("y1", (100 + Math.sin(rad) * (isCardinal ? 70 : isMajor ? 74 : 78)).toFixed(2));
    line.setAttribute("x2", (100 + Math.cos(rad) * 83).toFixed(2));
    line.setAttribute("y2", (100 + Math.sin(rad) * 83).toFixed(2));
    line.setAttribute("stroke", isCardinal ? "#b83226" : "#4a3619");
    line.setAttribute("stroke-width", isMajor ? "2" : "1");
    line.setAttribute("opacity", isMajor ? "0.9" : "0.45");
    compassTicksEl.appendChild(line);
  }

  // 4 Mysterious sea charts with hidden symbols & a secret island
  const CHARTS = [
    {
      name: "The Veiled Meridian",
      symbols: [
        { glyph: "✦", bearing: 42, dist: 0.25 },
        { glyph: "☽", bearing: 158, dist: 0.28 },
        { glyph: "⚓", bearing: 274, dist: 0.24 },
      ],
      secretBearing: 325,
      secretDist: 0.34,
    },
    {
      name: "Cartographer's Riddle",
      symbols: [
        { glyph: "✧", bearing: 18, dist: 0.26 },
        { glyph: "◈", bearing: 112, dist: 0.29 },
        { glyph: "☼", bearing: 232, dist: 0.25 },
      ],
      secretBearing: 298,
      secretDist: 0.34,
    },
    {
      name: "Phantom Atoll",
      symbols: [
        { glyph: "☤", bearing: 68, dist: 0.26 },
        { glyph: "❖", bearing: 194, dist: 0.27 },
        { glyph: "✧", bearing: 308, dist: 0.25 },
      ],
      secretBearing: 12,
      secretDist: 0.35,
    },
    {
      name: "Crown of Tides",
      symbols: [
        { glyph: "☼", bearing: 88, dist: 0.26 },
        { glyph: "☽", bearing: 214, dist: 0.28 },
        { glyph: "✦", bearing: 336, dist: 0.25 },
      ],
      secretBearing: 146,
      secretDist: 0.35,
    },
  ];

  const REVEAL_TOLERANCE = 6;

  // Audio
  let soundEnabled = true;
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  }
  function playTone(freqs, dur = 0.3) {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    freqs.forEach((f, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      gain.gain.setValueAtTime(0.0001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.13, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + dur + 0.05);
    });
  }

  // State
  let currentIndex = 0;
  let chart = CHARTS[0];
  let symbols = [];
  let secretRevealed = false;
  let azimuth = 0;
  let phaseComplete = false;
  let elapsedTime = 0;
  let worldTime = 0;
  let hasInteracted = false;
  let particles = [];

  let width = 1280;
  let height = 720;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  function normDeg(d) { return ((Math.round(d) % 360) + 360) % 360; }
  function shortestDiff(a, b) { return Math.abs(((b - a + 540) % 360) - 180); }
  function degToCardinal(d) {
    return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(d / 45) % 8];
  }
  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  function center() { return { x: width * 0.5, y: height * 0.45 }; }
  function baseScale() { return Math.min(width, height * 1.15); }
  function polarPos(deg, distRatio) {
    const c = center();
    const rad = ((deg - 90) * Math.PI) / 180;
    const r = distRatio * baseScale();
    return { x: c.x + Math.cos(rad) * r, y: c.y + Math.sin(rad) * r };
  }

  function nextTarget() {
    const unfound = symbols.find((s) => !s.found);
    if (unfound) return { bearing: unfound.bearing, dist: unfound.dist, type: "symbol", obj: unfound };
    return { bearing: chart.secretBearing, dist: chart.secretDist, type: "secret", obj: null };
  }

  function loadChart(idx) {
    currentIndex = idx % CHARTS.length;
    chart = CHARTS[currentIndex];
    symbols = chart.symbols.map((s) => ({ ...s, found: false }));
    secretRevealed = false;
    azimuth = 0;
    phaseComplete = false;
    elapsedTime = 0;
    particles = [];

    phaseLabelEl.textContent = `CHART ${currentIndex + 1} OF ${CHARTS.length}`;
    phaseNameEl.textContent = chart.name;
    overlayEl.classList.add("hidden");
  }

  function setAzimuth(deg) {
    if (phaseComplete) return;
    if (!hasInteracted) {
      hasInteracted = true;
      controlsHintEl.classList.add("hidden");
    }
    azimuth = normDeg(deg);
    azimuthSlider.value = String(azimuth);
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 32; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 160;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, size: 2.5 + Math.random() * 4, life: 1, color });
    }
  }

  function tryReveal() {
    if (phaseComplete) { loadChart(currentIndex + 1); return; }
    const target = nextTarget();
    if (shortestDiff(azimuth, target.bearing) > REVEAL_TOLERANCE) return;

    const p = polarPos(target.bearing, target.dist);
    if (target.type === "symbol") {
      target.obj.found = true;
      spawnBurst(p.x, p.y, "#ffe17d");
      playTone([523.25, 659.25], 0.25);
    } else {
      secretRevealed = true;
      phaseComplete = true;
      spawnBurst(p.x, p.y, "#6df5c8");
      playTone([523.25, 659.25, 783.99, 1046.5], 0.55);
      const isLast = currentIndex === CHARTS.length - 1;
      overlayKickerEl.textContent = isLast ? "ALL CHARTS DECODED" : `CHART ${currentIndex + 1} DECODED`;
      overlayTitleEl.textContent = isLast ? "Master Cartographer!" : "Secret Island Discovered!";
      overlayTimeEl.textContent = formatTime(elapsedTime);
      overlaySymbolsEl.textContent = "3 / 3";
      btnNextPhase.textContent = isLast ? "Play Again" : "Next Sea Chart";
      setTimeout(() => overlayEl.classList.remove("hidden"), 450);
    }
  }

  // Events
  azimuthSlider.addEventListener("input", () => { ensureAudio(); setAzimuth(Number(azimuthSlider.value)); });
  btnCcw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 15); });
  btnCcw2.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 2); });
  btnCw2.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 2); });
  btnCw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 15); });
  btnReveal.addEventListener("click", () => { ensureAudio(); tryReveal(); });

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") { e.preventDefault(); ensureAudio(); setAzimuth(azimuth - (e.shiftKey ? 15 : 3)); }
    else if (e.code === "ArrowRight" || e.code === "KeyD") { e.preventDefault(); ensureAudio(); setAzimuth(azimuth + (e.shiftKey ? 15 : 3)); }
    else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); ensureAudio(); tryReveal(); }
    else if (e.code === "KeyR" && !phaseComplete) loadChart(currentIndex);
  });

  btnRestart.addEventListener("click", () => loadChart(currentIndex));
  btnNextPhase.addEventListener("click", () => loadChart(currentIndex + 1));
  btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnSound.classList.toggle("muted", !soundEnabled);
    soundWave1.style.display = soundEnabled ? "block" : "none";
    soundWave2.style.display = soundEnabled ? "block" : "none";
  });

  function update(dt) {
    worldTime += dt;
    if (!phaseComplete) elapsedTime += dt;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      p.life -= dt * 0.95;
      if (p.life <= 0) particles.splice(i, 1);
    }

    const foundCount = symbols.filter((s) => s.found).length;
    const target = nextTarget();
    const diff = Math.round(shortestDiff(azimuth, target.bearing));
    const aligned = diff <= REVEAL_TOLERANCE;

    hudSymbolsEl.textContent = `${foundCount} / ${symbols.length}`;
    hudBearingEl.textContent = `${String(target.bearing).padStart(3, "0")}°`;
    hudTimeEl.textContent = formatTime(elapsedTime);
    compassNeedleEl.setAttribute("transform", `translate(100,100) rotate(${azimuth})`);
    compassTargetMarkerEl.setAttribute("transform", `translate(100,100) rotate(${target.bearing})`);
    compassAzimuthEl.textContent = `${String(azimuth).padStart(3, "0")}° ${degToCardinal(azimuth)}`;
    compassBezelEl.classList.toggle("found", aligned);

    if (aligned) {
      panelStatusEl.textContent = target.type === "secret" ? "SECRET ISLAND!" : "SYMBOL LOCKED";
      panelStatusEl.className = "panel-status found";
      btnReveal.disabled = false;
      btnReveal.className = "reveal-btn ready";
      btnReveal.textContent = target.type === "secret" ? "Discover Island!" : "Reveal Symbol";
    } else {
      panelStatusEl.textContent = `Δ ${diff}°`;
      panelStatusEl.className = "panel-status";
      btnReveal.disabled = true;
      btnReveal.className = "reveal-btn";
      btnReveal.textContent = "Sweep Chart";
    }
  }

  function render() {
    const c = center();
    const grad = ctx.createRadialGradient(c.x, c.y, 40, c.x, c.y, Math.max(width, height) * 0.74);
    grad.addColorStop(0, "#143d52");
    grad.addColorStop(0.6, "#0d293a");
    grad.addColorStop(1, "#061420");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Antique sea chart rhumb lines radiating from center
    ctx.strokeStyle = "rgba(244, 216, 140, 0.08)";
    ctx.lineWidth = 1;
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = ((deg - 90) * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(rad) * width, c.y + Math.sin(rad) * width);
      ctx.stroke();
    }

    // Transit scope sweeping light cone
    const sweepRad = ((azimuth - 90) * Math.PI) / 180;
    const coneLen = 0.42 * baseScale();
    ctx.save();
    const cg = ctx.createRadialGradient(c.x, c.y, 16, c.x, c.y, coneLen);
    cg.addColorStop(0, "rgba(255, 225, 125, 0.28)");
    cg.addColorStop(1, "rgba(255, 225, 125, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.arc(c.x, c.y, coneLen, sweepRad - 0.14, sweepRad + 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Revealed concealed pathways
    symbols.forEach((s) => {
      const p = polarPos(s.bearing, s.dist);
      if (s.found) {
        ctx.save();
        ctx.setLineDash([7, 7]);
        ctx.strokeStyle = "rgba(255, 225, 125, 0.65)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
      }
      const inBeam = shortestDiff(azimuth, s.bearing) <= 14;
      if (s.found || inBeam) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 24, 0, Math.PI * 2);
        ctx.fillStyle = s.found ? "rgba(255, 225, 125, 0.22)" : "rgba(255, 225, 125, 0.08)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = s.found ? "#ffe17d" : "rgba(255, 225, 125, 0.45)";
        ctx.stroke();
        ctx.font = "20px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = s.found ? "#ffe17d" : "rgba(255, 225, 125, 0.55)";
        ctx.fillText(s.glyph, p.x, p.y);
      }
    });

    // Secret Island (visible when revealed or dimly glinting in beam)
    const allFound = symbols.every((s) => s.found);
    const sp = polarPos(chart.secretBearing, chart.secretDist);
    const inSecretBeam = allFound && shortestDiff(azimuth, chart.secretBearing) <= 14;
    if (secretRevealed) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 52, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(32, 201, 151, 0.25)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 40, 0, Math.PI * 2);
      ctx.fillStyle = "#e8d2a2";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 30, 0, Math.PI * 2);
      ctx.fillStyle = "#3ea37e";
      ctx.fill();
      ctx.font = "800 10px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe17d";
      ctx.fillText("SECRET ISLE", sp.x, sp.y + 52);
    } else if (inSecretBeam) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 34, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(109, 245, 200, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Center compass rose marker
    ctx.beginPath();
    ctx.arc(c.x, c.y, 20, 0, Math.PI * 2);
    ctx.fillStyle = "#163b4c";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#f4d88c";
    ctx.stroke();

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  loadChart(0);
  requestAnimationFrame(loop);
})();
