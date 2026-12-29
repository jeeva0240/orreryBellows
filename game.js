(() => {
  "use strict";

  const canvas = document.getElementById("storm-canvas");
  const ctx = canvas.getContext("2d");

  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const weatherPillEl = document.getElementById("weather-pill");
  const hudWeatherEl = document.getElementById("hud-weather");
  const hudDistEl = document.getElementById("hud-dist");
  const hudTimeEl = document.getElementById("hud-time");
  const controlsPadEl = document.getElementById("controls-pad");
  const compassBezelEl = document.getElementById("compass-bezel");
  const compassNeedleEl = document.getElementById("compass-needle");
  const compassTicksEl = document.getElementById("compass-ticks");
  const compassReadoutEl = document.getElementById("compass-readout");
  const controlsHintEl = document.getElementById("controls-hint");

  const overlayEl = document.getElementById("phase-overlay");
  const overlayKickerEl = document.getElementById("overlay-kicker");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlayTimeEl = document.getElementById("overlay-time");
  const overlayPhaseEl = document.getElementById("overlay-phase");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnRestart = document.getElementById("btn-restart");
  const btnSound = document.getElementById("btn-sound");
  const soundWave1 = document.getElementById("sound-wave-1");
  const soundWave2 = document.getElementById("sound-wave-2");

  // Build compass degree ticks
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

  // 4 Phases with storm cycle timing and drifting magical storm obstacles
  const PHASES = [
    {
      name: "Arcane Squall",
      start: { x: 0.14, y: 0.56 },
      dest: { x: 0.84, y: 0.42 },
      calmDur: 4.5,
      stormDur: 2.6,
      obstacles: [
        { x: 0.42, y: 0.36, r: 40, vx: 0.03, vy: 0.04 },
        { x: 0.62, y: 0.62, r: 42, vx: -0.025, vy: -0.035 },
      ],
    },
    {
      name: "Violet Tempest",
      start: { x: 0.14, y: 0.72 },
      dest: { x: 0.85, y: 0.28 },
      calmDur: 4.0,
      stormDur: 2.9,
      obstacles: [
        { x: 0.34, y: 0.44, r: 42, vx: 0.04, vy: 0.03 },
        { x: 0.54, y: 0.62, r: 38, vx: -0.035, vy: -0.045 },
        { x: 0.68, y: 0.34, r: 40, vx: 0.03, vy: 0.04 },
      ],
    },
    {
      name: "Maelstrom Gate",
      start: { x: 0.14, y: 0.28 },
      dest: { x: 0.85, y: 0.7 },
      calmDur: 3.6,
      stormDur: 3.1,
      obstacles: [
        { x: 0.32, y: 0.52, r: 44, vx: 0.045, vy: -0.03 },
        { x: 0.52, y: 0.34, r: 40, vx: -0.04, vy: 0.05 },
        { x: 0.7, y: 0.58, r: 42, vx: 0.035, vy: -0.04 },
      ],
    },
    {
      name: "Eye of the Storm",
      start: { x: 0.14, y: 0.5 },
      dest: { x: 0.86, y: 0.5 },
      calmDur: 3.2,
      stormDur: 3.2,
      obstacles: [
        { x: 0.3, y: 0.32, r: 40, vx: 0.04, vy: 0.055 },
        { x: 0.48, y: 0.66, r: 44, vx: -0.045, vy: -0.05 },
        { x: 0.62, y: 0.34, r: 42, vx: 0.05, vy: 0.045 },
        { x: 0.74, y: 0.68, r: 38, vx: -0.04, vy: -0.045 },
      ],
    },
  ];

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
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + dur + 0.05);
    });
  }

  // State
  let currentPhaseIndex = 0;
  let phase = PHASES[0];
  let obstacles = [];
  let isStorm = false;
  let cycleTimer = 0;
  let phaseComplete = false;
  let elapsedTime = 0;
  let worldTime = 0;
  let hasMoved = false;
  let needleDisplayAngle = 0;
  let lightningAlpha = 0;
  let particles = [];

  const player = { x: 0.14, y: 0.56, angle: 0 };
  const input = { up: false, down: false, left: false, right: false };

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

  function toScreen(pt) { return { x: pt.x * width, y: pt.y * height }; }
  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    phase = PHASES[currentPhaseIndex];
    obstacles = phase.obstacles.map((o) => ({ ...o }));
    player.x = phase.start.x;
    player.y = phase.start.y;
    player.angle = 0;
    isStorm = false;
    cycleTimer = 0;
    phaseComplete = false;
    elapsedTime = 0;
    lightningAlpha = 0;
    particles = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = phase.name;
    overlayEl.classList.add("hidden");
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 150;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, size: 2.5 + Math.random() * 4, life: 1, color });
    }
  }

  // Input
  const KEY_MAP = {
    ArrowUp: "up", KeyW: "up",
    ArrowDown: "down", KeyS: "down",
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
  };
  const dirBtns = {
    up: document.querySelector('.dir-btn[data-dir="up"]'),
    down: document.querySelector('.dir-btn[data-dir="down"]'),
    left: document.querySelector('.dir-btn[data-dir="left"]'),
    right: document.querySelector('.dir-btn[data-dir="right"]'),
  };
  function setDir(dir, active) {
    input[dir] = active;
    if (dirBtns[dir]) dirBtns[dir].classList.toggle("active", active);
    if (active && !hasMoved) {
      hasMoved = true;
      controlsHintEl.classList.add("hidden");
    }
  }
  window.addEventListener("keydown", (e) => {
    const dir = KEY_MAP[e.code];
    if (dir) { e.preventDefault(); ensureAudio(); setDir(dir, true); }
    else if (e.code === "KeyR") loadPhase(currentPhaseIndex);
    else if ((e.code === "Enter" || e.code === "Space") && phaseComplete) loadPhase(currentPhaseIndex + 1);
  });
  window.addEventListener("keyup", (e) => {
    const dir = KEY_MAP[e.code];
    if (dir) setDir(dir, false);
  });
  window.addEventListener("blur", () => {
    ["up", "down", "left", "right"].forEach((d) => setDir(d, false));
  });
  Object.entries(dirBtns).forEach(([dir, btn]) => {
    if (!btn) return;
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); ensureAudio(); setDir(dir, true); });
    btn.addEventListener("pointerup", (e) => { e.preventDefault(); setDir(dir, false); });
    btn.addEventListener("pointerleave", (e) => { e.preventDefault(); setDir(dir, false); });
    btn.addEventListener("pointercancel", (e) => { e.preventDefault(); setDir(dir, false); });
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
    if (lightningAlpha > 0) lightningAlpha = Math.max(0, lightningAlpha - dt * 2.5);

    if (!phaseComplete) {
      elapsedTime += dt;
      cycleTimer += dt;
      if (!isStorm && cycleTimer >= phase.calmDur) {
        isStorm = true;
        cycleTimer = 0;
        lightningAlpha = 0.55;
      } else if (isStorm && cycleTimer >= phase.stormDur) {
        isStorm = false;
        cycleTimer = 0;
      }

      // Move storm obstacles
      obstacles.forEach((o) => {
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        if (o.x < 0.14 || o.x > 0.86) o.vx *= -1;
        if (o.y < 0.18 || o.y > 0.82) o.vy *= -1;
      });

      // Allow player navigation only when the compass is stable (CALM)
      if (!isStorm) {
        let ix = 0, iy = 0;
        if (input.left) ix -= 1;
        if (input.right) ix += 1;
        if (input.up) iy -= 1;
        if (input.down) iy += 1;
        if (ix !== 0 || iy !== 0) {
          const len = Math.hypot(ix, iy);
          ix /= len; iy /= len;
          const speed = 230;
          player.x = Math.max(0.08, Math.min(0.92, player.x + (ix * speed * dt) / width));
          player.y = Math.max(0.12, Math.min(0.88, player.y + (iy * speed * dt) / height));
          player.angle = Math.atan2(iy, ix);
        }
      }

      // Storm obstacle pushback collision
      const ps = toScreen(player);
      obstacles.forEach((o) => {
        const op = toScreen(o);
        const dx = ps.x - op.x;
        const dy = ps.y - op.y;
        const dist = Math.hypot(dx, dy);
        const minDist = o.r + 16;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          player.x = Math.max(0.08, Math.min(0.92, (op.x + nx * minDist) / width));
          player.y = Math.max(0.12, Math.min(0.88, (op.y + ny * minDist) / height));
        }
      });

      // Destination check
      const dp = toScreen(phase.dest);
      const distPx = Math.hypot(ps.x - dp.x, ps.y - dp.y);
      hudDistEl.textContent = `${(distPx / 55).toFixed(1)} nm`;
      if (distPx <= 38) {
        phaseComplete = true;
        spawnBurst(dp.x, dp.y, "#ffe17d");
        playTone([523.25, 659.25, 783.99, 1046.5], 0.5);
        const isLast = currentPhaseIndex === PHASES.length - 1;
        overlayKickerEl.textContent = isLast ? "ALL STORMS CLEARED" : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
        overlayTitleEl.textContent = isLast ? "Storm Navigator!" : "Safe Harbor Reached!";
        overlayTimeEl.textContent = formatTime(elapsedTime);
        overlayPhaseEl.textContent = `${currentPhaseIndex + 1} / ${PHASES.length}`;
        btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 400);
      }

      // Compass bearing calculation (shifts wildly during storm)
      const trueBearing = ((Math.atan2(dp.x - ps.x, -(dp.y - ps.y)) * 180) / Math.PI + 360) % 360;
      if (isStorm) {
        needleDisplayAngle = trueBearing + Math.sin(worldTime * 11) * 58 + Math.cos(worldTime * 7) * 32;
      } else {
        needleDisplayAngle = trueBearing;
      }

      compassNeedleEl.setAttribute("transform", `translate(100,100) rotate(${needleDisplayAngle.toFixed(1)})`);
      compassBezelEl.classList.toggle("storm", isStorm);
      compassReadoutEl.classList.toggle("storm", isStorm);
      compassReadoutEl.textContent = isStorm
        ? "SHIFTING · WAIT"
        : `STABLE · ${String(Math.round(trueBearing)).padStart(3, "0")}°`;

      weatherPillEl.className = isStorm ? "stat-pill weather-pill storm" : "stat-pill weather-pill calm";
      hudWeatherEl.textContent = isStorm ? "STORM" : "CALM";
      hudTimeEl.textContent = formatTime(elapsedTime);
      controlsPadEl.classList.toggle("locked", isStorm);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      p.life -= dt * 1;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function render() {
    const grad = ctx.createRadialGradient(width * 0.5, height * 0.5, 60, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
    grad.addColorStop(0, isStorm ? "#1e3a5f" : "#15708a");
    grad.addColorStop(0.65, isStorm ? "#182442" : "#0e435c");
    grad.addColorStop(1, "#180d2e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Magical storm clouds ringing the ocean perimeter
    const cloudCount = 24;
    for (let i = 0; i < cloudCount; i++) {
      const a = (i / cloudCount) * Math.PI * 2 + worldTime * 0.04;
      const cx = width * 0.5 + Math.cos(a) * width * 0.52;
      const cy = height * 0.5 + Math.sin(a) * height * 0.52;
      const cr = 72 + Math.sin(worldTime * 1.4 + i) * 14;
      const cg = ctx.createRadialGradient(cx, cy, 10, cx, cy, cr);
      cg.addColorStop(0, isStorm ? "rgba(169, 112, 255, 0.55)" : "rgba(116, 78, 178, 0.36)");
      cg.addColorStop(1, "rgba(24, 13, 46, 0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Destination harbor beacon
    const dp = toScreen(phase.dest);
    const pulse = (worldTime * 0.9) % 1;
    ctx.beginPath();
    ctx.arc(dp.x, dp.y, 26 + pulse * 30, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 225, 125, ${(1 - pulse) * 0.7})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dp.x, dp.y, 28, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(32, 201, 151, 0.25)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffe17d";
    ctx.stroke();
    ctx.font = "800 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffe17d";
    ctx.fillText("GOAL", dp.x, dp.y);

    // Magical storm obstacles (swirling vortexes)
    obstacles.forEach((o) => {
      const p = toScreen(o);
      const og = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, o.r);
      og.addColorStop(0, "rgba(217, 184, 255, 0.8)");
      og.addColorStop(0.6, "rgba(130, 65, 220, 0.5)");
      og.addColorStop(1, "rgba(40, 12, 80, 0)");
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(p.x, p.y, o.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(217, 184, 255, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, o.r * 0.62, worldTime * 3, worldTime * 3 + Math.PI * 1.4);
      ctx.stroke();
    });

    // Player ship
    const ps = toScreen(player);
    ctx.save();
    ctx.translate(ps.x, ps.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = isStorm ? "#c39bff" : "#ffe17d";
    ctx.strokeStyle = "#102030";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, 11);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Brief lightning flash when a storm surge begins
    if (lightningAlpha > 0) {
      ctx.fillStyle = `rgba(220, 195, 255, ${(lightningAlpha * 0.28).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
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
