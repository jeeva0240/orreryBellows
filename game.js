(() => {
  "use strict";

  const canvas = document.getElementById("ocean-canvas");
  const ctx = canvas.getContext("2d");

  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudLockedEl = document.getElementById("hud-locked");
  const hudBearingEl = document.getElementById("hud-bearing");
  const hudTimeEl = document.getElementById("hud-time");
  const panelStatusEl = document.getElementById("panel-status");
  const azimuthSlider = document.getElementById("azimuth-slider");
  const btnCcw15 = document.getElementById("btn-ccw-15");
  const btnCcw2 = document.getElementById("btn-ccw-2");
  const btnCw2 = document.getElementById("btn-cw-2");
  const btnCw15 = document.getElementById("btn-cw-15");
  const btnLock = document.getElementById("btn-lock");
  const tabBtns = [document.getElementById("tab-0"), document.getElementById("tab-1")];
  const tabStates = [document.getElementById("tab-state-0"), document.getElementById("tab-state-1")];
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
  const overlayLockedEl = document.getElementById("overlay-locked");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnRestart = document.getElementById("btn-restart");
  const btnSound = document.getElementById("btn-sound");
  const soundWave1 = document.getElementById("sound-wave-1");
  const soundWave2 = document.getElementById("sound-wave-2");

  // Compass degree ticks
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

  // 4 Phases with 2 continuously moving targets and moving obstacles
  const PHASES = [
    {
      name: "Drifting Signals",
      targets: [
        { label: "A", radiusRatio: 0.34, angle: 30, speed: 16, locked: false },
        { label: "B", radiusRatio: 0.34, angle: 210, speed: -14, locked: false },
      ],
      obstacles: [
        { radiusRatio: 0.21, angle: 120, speed: 32, size: 22 },
      ],
    },
    {
      name: "Crossfire Buoys",
      targets: [
        { label: "A", radiusRatio: 0.35, angle: 0, speed: 22, locked: false },
        { label: "B", radiusRatio: 0.31, angle: 180, speed: -20, locked: false },
      ],
      obstacles: [
        { radiusRatio: 0.21, angle: 80, speed: 42, size: 22 },
        { radiusRatio: 0.21, angle: 260, speed: 42, size: 22 },
      ],
    },
    {
      name: "Storm Ring",
      targets: [
        { label: "A", radiusRatio: 0.36, angle: 45, speed: -25, locked: false },
        { label: "B", radiusRatio: 0.36, angle: 240, speed: 23, locked: false },
      ],
      obstacles: [
        { radiusRatio: 0.2, angle: 0, speed: -48, size: 24 },
        { radiusRatio: 0.24, angle: 180, speed: 52, size: 20 },
      ],
    },
    {
      name: "Tempest Lock",
      targets: [
        { label: "A", radiusRatio: 0.36, angle: 110, speed: 28, locked: false },
        { label: "B", radiusRatio: 0.32, angle: 300, speed: -30, locked: false },
      ],
      obstacles: [
        { radiusRatio: 0.19, angle: 0, speed: 58, size: 22 },
        { radiusRatio: 0.19, angle: 120, speed: 58, size: 22 },
        { radiusRatio: 0.25, angle: 240, speed: -50, size: 22 },
      ],
    },
  ];

  const LOCK_TOLERANCE = 9; // degrees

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
  function playTone(freqs, dur = 0.28) {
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
  let currentPhaseIndex = 0;
  let targets = [];
  let obstacles = [];
  let activeIndex = 0;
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

  function normDeg(d) { return ((d % 360) + 360) % 360; }
  function shortestDiff(a, b) { return Math.abs(((b - a + 540) % 360) - 180); }
  function degToCardinal(d) {
    return ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(d / 45) % 8];
  }
  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function center() { return { x: width * 0.5, y: height * 0.44 }; }
  function baseScale() { return Math.min(width, height * 1.15); }

  function polarPos(deg, radiusRatio) {
    const c = center();
    const r = radiusRatio * baseScale();
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: c.x + Math.cos(rad) * r, y: c.y + Math.sin(rad) * r };
  }

  function isBeamBlocked(targetRadiusRatio) {
    const c = center();
    const rad = ((azimuth - 90) * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const maxLen = targetRadiusRatio * baseScale();

    for (const obs of obstacles) {
      if (obs.radiusRatio >= targetRadiusRatio) continue;
      const op = polarPos(obs.angle, obs.radiusRatio);
      const vx = op.x - c.x;
      const vy = op.y - c.y;
      const proj = vx * dx + vy * dy;
      if (proj <= 0 || proj >= maxLen) continue;
      const perp = Math.abs(vx * -dy + vy * dx);
      if (perp <= obs.size + 4) return true;
    }
    return false;
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    const def = PHASES[currentPhaseIndex];
    targets = def.targets.map((t) => ({ ...t }));
    obstacles = def.obstacles.map((o) => ({ ...o }));
    activeIndex = 0;
    azimuth = 0;
    phaseComplete = false;
    elapsedTime = 0;
    particles = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = def.name;
    overlayEl.classList.add("hidden");
  }

  function setAzimuth(deg) {
    if (phaseComplete) return;
    if (!hasInteracted) {
      hasInteracted = true;
      controlsHintEl.classList.add("hidden");
    }
    azimuth = Math.round(normDeg(deg));
    azimuthSlider.value = String(azimuth);
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 150;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, size: 2.5 + Math.random() * 4, life: 1, color });
    }
  }

  function tryLock() {
    if (phaseComplete) { loadPhase(currentPhaseIndex + 1); return; }
    const t = targets[activeIndex];
    if (!t || t.locked) return;
    const diff = shortestDiff(azimuth, t.angle);
    const blocked = isBeamBlocked(t.radiusRatio);
    if (blocked) {
      playTone([180, 130], 0.2);
      return;
    }
    if (diff <= LOCK_TOLERANCE) {
      t.locked = true;
      const p = polarPos(t.angle, t.radiusRatio);
      spawnBurst(p.x, p.y, "#6df5c8");
      const lockedCount = targets.filter((x) => x.locked).length;
      if (lockedCount === targets.length) {
        phaseComplete = true;
        playTone([523.25, 659.25, 783.99, 1046.5], 0.5);
        const isLast = currentPhaseIndex === PHASES.length - 1;
        overlayKickerEl.textContent = isLast ? "ALL PHASES COMPLETE" : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
        overlayTitleEl.textContent = isLast ? "Master Tracker!" : "Both Targets Locked!";
        overlayTimeEl.textContent = formatTime(elapsedTime);
        overlayLockedEl.textContent = "2 / 2";
        btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 400);
      } else {
        playTone([523.25, 659.25], 0.25);
        const nextIdx = targets.findIndex((x) => !x.locked);
        if (nextIdx !== -1) activeIndex = nextIdx;
      }
    }
  }

  // Events
  azimuthSlider.addEventListener("input", () => { ensureAudio(); setAzimuth(Number(azimuthSlider.value)); });
  btnCcw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 15); });
  btnCcw2.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 2); });
  btnCw2.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 2); });
  btnCw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 15); });
  btnLock.addEventListener("click", () => { ensureAudio(); tryLock(); });

  tabBtns.forEach((btn, i) => {
    btn.addEventListener("click", () => { activeIndex = i; });
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") { e.preventDefault(); ensureAudio(); setAzimuth(azimuth - (e.shiftKey ? 15 : 4)); }
    else if (e.code === "ArrowRight" || e.code === "KeyD") { e.preventDefault(); ensureAudio(); setAzimuth(azimuth + (e.shiftKey ? 15 : 4)); }
    else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); ensureAudio(); tryLock(); }
    else if (e.code === "Tab") { e.preventDefault(); activeIndex = (activeIndex + 1) % targets.length; }
    else if (e.code === "KeyR" && !phaseComplete) loadPhase(currentPhaseIndex);
  });

  btnRestart.addEventListener("click", () => loadPhase(currentPhaseIndex));
  btnNextPhase.addEventListener("click", () => loadPhase(currentPhaseIndex + 1));
  btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnSound.classList.toggle("muted", !soundEnabled);
    soundWave1.style.display = soundEnabled ? "block" : "none";
    soundWave2.style.display = soundEnabled ? "block" : "none";
  });

  function update(dt) {
    worldTime += dt;
    if (!phaseComplete) {
      elapsedTime += dt;
      targets.forEach((t) => {
        if (!t.locked) t.angle = normDeg(t.angle + t.speed * dt);
      });
      obstacles.forEach((o) => {
        o.angle = normDeg(o.angle + o.speed * dt);
      });
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.95; p.vy *= 0.95;
      p.life -= dt * 1;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Sync HUD & compass every frame because targets move continuously
    const t = targets[activeIndex];
    const lockedCount = targets.filter((x) => x.locked).length;
    hudLockedEl.textContent = `${lockedCount} / 2`;
    hudTimeEl.textContent = formatTime(elapsedTime);
    compassNeedleEl.setAttribute("transform", `translate(100,100) rotate(${azimuth})`);
    compassAzimuthEl.textContent = `${String(azimuth).padStart(3, "0")}° ${degToCardinal(azimuth)}`;

    if (t) {
      const tDeg = Math.round(t.angle);
      hudBearingEl.textContent = `${String(tDeg).padStart(3, "0")}°`;
      compassTargetMarkerEl.setAttribute("transform", `translate(100,100) rotate(${tDeg})`);
      const diff = Math.round(shortestDiff(azimuth, t.angle));
      const blocked = isBeamBlocked(t.radiusRatio);
      const ready = !t.locked && diff <= LOCK_TOLERANCE && !blocked;

      compassBezelEl.classList.toggle("aligned", ready);
      compassBezelEl.classList.toggle("blocked", !t.locked && blocked);

      if (t.locked) {
        panelStatusEl.textContent = "LOCKED";
        panelStatusEl.className = "panel-status aligned";
        btnLock.disabled = true;
        btnLock.className = "lock-btn";
        btnLock.textContent = "Locked";
      } else if (blocked) {
        panelStatusEl.textContent = "OBSTACLE";
        panelStatusEl.className = "panel-status blocked";
        btnLock.disabled = true;
        btnLock.className = "lock-btn blocked";
        btnLock.textContent = "Beam Blocked";
      } else if (ready) {
        panelStatusEl.textContent = "CLEAR · ALIGNED";
        panelStatusEl.className = "panel-status aligned";
        btnLock.disabled = false;
        btnLock.className = "lock-btn ready";
        btnLock.textContent = "Lock Target!";
      } else {
        panelStatusEl.textContent = `Δ ${diff}°`;
        panelStatusEl.className = "panel-status";
        btnLock.disabled = true;
        btnLock.className = "lock-btn";
        btnLock.textContent = "Track Target";
      }
    }

    targets.forEach((item, i) => {
      tabBtns[i].classList.toggle("active", i === activeIndex);
      tabBtns[i].classList.toggle("locked", item.locked);
      tabStates[i].textContent = item.locked ? "LOCKED" : "LIVE";
    });
  }

  function render() {
    const c = center();
    const g = ctx.createRadialGradient(c.x, c.y, 40, c.x, c.y, Math.max(width, height) * 0.72);
    g.addColorStop(0, "#156d87");
    g.addColorStop(0.6, "#0d445c");
    g.addColorStop(1, "#062130");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);

    // Orbital tracks
    ctx.strokeStyle = "rgba(218, 244, 250, 0.1)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(c.x, c.y, 0.34 * baseScale(), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x, c.y, 0.21 * baseScale(), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Player tracking beam
    const active = targets[activeIndex];
    if (active) {
      const blocked = !active.locked && isBeamBlocked(active.radiusRatio);
      const aligned = !active.locked && shortestDiff(azimuth, active.angle) <= LOCK_TOLERANCE;
      const rad = ((azimuth - 90) * Math.PI) / 180;
      const len = active.radiusRatio * baseScale() + 18;
      ctx.save();
      ctx.strokeStyle = blocked
        ? "rgba(255, 92, 92, 0.75)"
        : aligned
        ? "rgba(109, 245, 200, 0.9)"
        : "rgba(244, 216, 140, 0.55)";
      ctx.lineWidth = aligned ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(rad) * len, c.y + Math.sin(rad) * len);
      ctx.stroke();
      ctx.restore();
    }

    // Floating central platform
    const platR = 46;
    ctx.beginPath();
    ctx.arc(c.x, c.y + 8, platR, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(3, 18, 28, 0.45)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c.x, c.y, platR, 0, Math.PI * 2);
    ctx.fillStyle = "#2b4d5e";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#f4d88c";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x, c.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#45f3ff";
    ctx.fill();

    // Moving obstacles (storm buoys)
    obstacles.forEach((o) => {
      const p = polarPos(o.angle, o.radiusRatio);
      ctx.beginPath();
      ctx.arc(p.x, p.y, o.size, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 92, 92, 0.25)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ff5c5c";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#ff9c9c";
      ctx.fill();
    });

    // Moving targets
    targets.forEach((t, i) => {
      const p = polarPos(t.angle, t.radiusRatio);
      const isAct = i === activeIndex;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isAct ? 26 : 21, 0, Math.PI * 2);
      ctx.fillStyle = t.locked ? "rgba(32, 201, 151, 0.35)" : isAct ? "rgba(244, 216, 140, 0.28)" : "rgba(255,255,255,0.12)";
      ctx.fill();
      ctx.lineWidth = isAct || t.locked ? 3.5 : 2;
      ctx.strokeStyle = t.locked ? "#6df5c8" : isAct ? "#ffe17d" : "#cbd5e1";
      ctx.stroke();

      ctx.font = "800 13px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(t.locked ? "✓" : t.label, p.x, p.y);
    });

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

  loadPhase(0);
  requestAnimationFrame(loop);
})();
