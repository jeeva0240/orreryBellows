(() => {
  "use strict";

  const canvas = document.getElementById("ocean-canvas");
  const ctx = canvas.getContext("2d");

  // HUD elements
  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudMatchedEl = document.getElementById("hud-matched");
  const hudTargetEl = document.getElementById("hud-target");
  const hudTimeEl = document.getElementById("hud-time");
  const azimuthDiffEl = document.getElementById("azimuth-diff");
  const compassAzimuthEl = document.getElementById("compass-azimuth");
  const compassBezelEl = document.getElementById("compass-bezel");
  const compassNeedleEl = document.getElementById("compass-needle");
  const compassTargetMarkerEl = document.getElementById("compass-target-marker");
  const compassTicksEl = document.getElementById("compass-ticks");
  const controlsHintEl = document.getElementById("controls-hint");

  const azimuthSlider = document.getElementById("azimuth-slider");
  const btnCcw15 = document.getElementById("btn-ccw-15");
  const btnCcw1 = document.getElementById("btn-ccw-1");
  const btnCw1 = document.getElementById("btn-cw-1");
  const btnCw15 = document.getElementById("btn-cw-15");
  const btnLock = document.getElementById("btn-lock");

  const tabBtns = [
    document.getElementById("tab-0"),
    document.getElementById("tab-1"),
  ];
  const tabAngles = [
    document.getElementById("tab-angle-0"),
    document.getElementById("tab-angle-1"),
  ];

  const overlayEl = document.getElementById("phase-overlay");
  const overlayKickerEl = document.getElementById("overlay-kicker");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlayTimeEl = document.getElementById("overlay-time");
  const overlayMatchedEl = document.getElementById("overlay-matched");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnRestart = document.getElementById("btn-restart");
  const btnSound = document.getElementById("btn-sound");
  const soundWave1 = document.getElementById("sound-wave-1");
  const soundWave2 = document.getElementById("sound-wave-2");

  // Build SVG compass degree ticks
  for (let deg = 0; deg < 360; deg += 5) {
    const isMajor = deg % 30 === 0;
    const isCardinal = deg % 90 === 0;
    const rad = ((deg - 90) * Math.PI) / 180;
    const rOuter = 83;
    const rInner = isCardinal ? 70 : isMajor ? 74 : 78;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", (100 + Math.cos(rad) * rInner).toFixed(2));
    line.setAttribute("y1", (100 + Math.sin(rad) * rInner).toFixed(2));
    line.setAttribute("x2", (100 + Math.cos(rad) * rOuter).toFixed(2));
    line.setAttribute("y2", (100 + Math.sin(rad) * rOuter).toFixed(2));
    line.setAttribute("stroke", isCardinal ? "#b83226" : "#4a3619");
    line.setAttribute("stroke-width", isMajor ? "2" : "1");
    line.setAttribute("opacity", isMajor ? "0.9" : "0.45");
    compassTicksEl.appendChild(line);
  }

  // Phases: each has TWO floating islands with compass target angles
  const PHASES = [
    {
      name: "Twin Atolls",
      islands: [
        { label: "Island A", targetAngle: 45, rx: -0.24, ry: -0.05, r: 86, seed: 1.1 },
        { label: "Island B", targetAngle: 225, rx: 0.24, ry: -0.02, r: 82, seed: 2.7 },
      ],
    },
    {
      name: "Emerald Drift",
      islands: [
        { label: "Island A", targetAngle: 120, rx: -0.22, ry: -0.1, r: 84, seed: 3.4 },
        { label: "Island B", targetAngle: 315, rx: 0.23, ry: 0.02, r: 88, seed: 4.8 },
      ],
    },
    {
      name: "Sunlit Meridian",
      islands: [
        { label: "Island A", targetAngle: 18, rx: -0.25, ry: -0.02, r: 80, seed: 5.5 },
        { label: "Island B", targetAngle: 195, rx: 0.22, ry: -0.08, r: 86, seed: 6.9 },
      ],
    },
    {
      name: "Coral Bearings",
      islands: [
        { label: "Island A", targetAngle: 78, rx: -0.2, ry: 0.02, r: 88, seed: 7.2 },
        { label: "Island B", targetAngle: 264, rx: 0.25, ry: -0.07, r: 82, seed: 8.6 },
      ],
    },
    {
      name: "Sovereign Horizon",
      islands: [
        { label: "Island A", targetAngle: 147, rx: -0.24, ry: -0.06, r: 84, seed: 9.3 },
        { label: "Island B", targetAngle: 342, rx: 0.24, ry: 0.01, r: 86, seed: 10.7 },
      ],
    },
  ];

  const TOLERANCE_DEG = 4;

  // Audio
  let soundEnabled = true;
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function playMatchChime() {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.0001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.45);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.5);
    });
  }

  function playPhaseCompleteChime() {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.1);
      gain.gain.setValueAtTime(0.0001, now + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.15, now + i * 0.1 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.1 + 0.7);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.75);
    });
  }

  // State
  let currentPhaseIndex = 0;
  let islands = [];
  let activeIslandIndex = 0;
  let azimuth = 0; // player compass needle angle (0–359)
  let phaseComplete = false;
  let elapsedTime = 0;
  let worldTime = 0;
  let hasInteracted = false;
  let particles = [];
  let ambientWaves = [];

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

  function seedWaves() {
    ambientWaves = [];
    for (let i = 0; i < 42; i++) {
      ambientWaves.push({
        rx: Math.random(),
        ry: Math.random(),
        len: 30 + Math.random() * 44,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.9,
      });
    }
  }
  seedWaves();

  function normalizeDeg(d) {
    return ((Math.round(d) % 360) + 360) % 360;
  }

  function shortestAngleDiff(a, b) {
    let diff = ((b - a + 540) % 360) - 180;
    return diff;
  }

  function degToCardinal(deg) {
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return dirs[Math.round(deg / 45) % 8];
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function islandScreenPos(isl) {
    const floatX = Math.sin(worldTime * 0.7 + isl.seed) * 14;
    const floatY = Math.cos(worldTime * 0.95 + isl.seed * 1.3) * 12;
    return {
      x: width * 0.5 + isl.rx * Math.min(width, 1280) + floatX,
      y: height * 0.41 + isl.ry * Math.min(height, 760) + floatY,
    };
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    const def = PHASES[currentPhaseIndex];
    islands = def.islands.map((item) => ({ ...item, matched: false }));
    activeIslandIndex = 0;
    azimuth = 0;
    phaseComplete = false;
    elapsedTime = 0;
    particles = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = def.name;
    overlayEl.classList.add("hidden");
    syncUI();
  }

  function setAzimuth(deg) {
    if (phaseComplete) return;
    if (!hasInteracted) {
      hasInteracted = true;
      controlsHintEl.classList.add("hidden");
    }
    azimuth = normalizeDeg(deg);
    syncUI();
  }

  function spawnBurst(x, y) {
    const colors = ["#6df5c8", "#ffe17d", "#ffffff", "#20c997"];
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 170;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3 + Math.random() * 4.5,
        life: 1,
        color: colors[i % colors.length],
      });
    }
  }

  function tryLockTarget() {
    if (phaseComplete) return;
    const isl = islands[activeIslandIndex];
    if (!isl || isl.matched) return;
    const absDiff = Math.abs(shortestAngleDiff(azimuth, isl.targetAngle));
    if (absDiff <= TOLERANCE_DEG) {
      isl.matched = true;
      const pos = islandScreenPos(isl);
      spawnBurst(pos.x, pos.y);

      const matchedCount = islands.filter((i) => i.matched).length;
      if (matchedCount === islands.length) {
        phaseComplete = true;
        playPhaseCompleteChime();
        const isLast = currentPhaseIndex === PHASES.length - 1;
        overlayKickerEl.textContent = isLast
          ? "VOYAGE COMPLETE"
          : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
        overlayTitleEl.textContent = isLast
          ? "Master Navigator!"
          : "All Targets Aligned!";
        overlayTimeEl.textContent = formatTime(elapsedTime);
        overlayMatchedEl.textContent = `${matchedCount} / ${islands.length}`;
        btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 450);
      } else {
        playMatchChime();
        const nextIdx = islands.findIndex((i) => !i.matched);
        if (nextIdx !== -1) activeIslandIndex = nextIdx;
      }
      syncUI();
    }
  }

  function syncUI() {
    const active = islands[activeIslandIndex];
    const matchedCount = islands.filter((i) => i.matched).length;

    azimuthSlider.value = String(azimuth);
    compassNeedleEl.setAttribute("transform", `translate(100,100) rotate(${azimuth})`);
    compassAzimuthEl.textContent = `${String(azimuth).padStart(3, "0")}° ${degToCardinal(azimuth)}`;

    hudMatchedEl.textContent = `${matchedCount} / ${islands.length}`;

    if (active) {
      const targetStr = `${String(active.targetAngle).padStart(3, "0")}° ${degToCardinal(active.targetAngle)}`;
      hudTargetEl.textContent = targetStr;
      compassTargetMarkerEl.setAttribute(
        "transform",
        `translate(100,100) rotate(${active.targetAngle})`
      );

      const diff = Math.abs(shortestAngleDiff(azimuth, active.targetAngle));
      const aligned = diff <= TOLERANCE_DEG && !active.matched;
      azimuthDiffEl.textContent = active.matched ? "MATCHED" : `Δ ${diff}°`;
      azimuthDiffEl.classList.toggle("aligned", aligned || active.matched);
      compassBezelEl.classList.toggle("aligned", aligned);
      btnLock.classList.toggle("ready", aligned);
      btnLock.textContent = active.matched
        ? "Target Locked"
        : aligned
        ? "Lock Target Now"
        : `Align to ${String(active.targetAngle).padStart(3, "0")}°`;
    }

    islands.forEach((isl, i) => {
      tabBtns[i].classList.toggle("active", i === activeIslandIndex);
      tabBtns[i].classList.toggle("matched", isl.matched);
      tabAngles[i].textContent = isl.matched
        ? "✓"
        : `${String(isl.targetAngle).padStart(3, "0")}°`;
    });
  }

  // Event listeners
  azimuthSlider.addEventListener("input", () => {
    ensureAudio();
    setAzimuth(Number(azimuthSlider.value));
  });

  btnCcw15.addEventListener("click", () => {
    ensureAudio();
    setAzimuth(azimuth - 15);
  });
  btnCcw1.addEventListener("click", () => {
    ensureAudio();
    setAzimuth(azimuth - 1);
  });
  btnCw1.addEventListener("click", () => {
    ensureAudio();
    setAzimuth(azimuth + 1);
  });
  btnCw15.addEventListener("click", () => {
    ensureAudio();
    setAzimuth(azimuth + 15);
  });

  btnLock.addEventListener("click", () => {
    ensureAudio();
    tryLockTarget();
  });

  tabBtns.forEach((btn, i) => {
    btn.addEventListener("click", () => {
      activeIslandIndex = i;
      syncUI();
    });
  });

  // Click directly on a floating island to select it
  canvas.addEventListener("click", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    islands.forEach((isl, i) => {
      const pos = islandScreenPos(isl);
      if (Math.hypot(mx - pos.x, my - pos.y) <= isl.r + 24) {
        activeIslandIndex = i;
        syncUI();
      }
    });
  });

  // Keyboard support
  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      e.preventDefault();
      ensureAudio();
      setAzimuth(azimuth - (e.shiftKey ? 15 : 3));
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      e.preventDefault();
      ensureAudio();
      setAzimuth(azimuth + (e.shiftKey ? 15 : 3));
    } else if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      if (phaseComplete) {
        loadPhase(currentPhaseIndex + 1);
      } else {
        tryLockTarget();
      }
    } else if (e.code === "KeyR" && !phaseComplete) {
      loadPhase(currentPhaseIndex);
    } else if (e.code === "Tab") {
      e.preventDefault();
      activeIslandIndex = (activeIslandIndex + 1) % islands.length;
      syncUI();
    }
  });

  btnRestart.addEventListener("click", () => loadPhase(currentPhaseIndex));
  btnNextPhase.addEventListener("click", () => loadPhase(currentPhaseIndex + 1));

  btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnSound.classList.toggle("muted", !soundEnabled);
    soundWave1.style.display = soundEnabled ? "block" : "none";
    soundWave2.style.display = soundEnabled ? "block" : "none";
  });

  // Drawing
  function drawOcean() {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      80,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, "#1c87a2");
    grad.addColorStop(0.55, "#115e78");
    grad.addColorStop(1, "#09354a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle nautical grid
    ctx.strokeStyle = "rgba(218, 244, 250, 0.06)";
    ctx.lineWidth = 1;
    const step = 120;
    ctx.beginPath();
    for (let x = 0; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Animated wave crests
    ctx.lineCap = "round";
    for (const w of ambientWaves) {
      const wx = w.rx * width + Math.sin(worldTime * w.speed + w.phase) * 18;
      const wy = w.ry * height;
      const alpha = 0.07 + (Math.sin(worldTime * w.speed + w.phase) + 1) * 0.05;
      ctx.strokeStyle = `rgba(215, 248, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx - w.len / 2, wy);
      ctx.quadraticCurveTo(wx, wy - 6, wx + w.len / 2, wy);
      ctx.stroke();
    }
  }

  function drawFloatingIsland(isl, index) {
    const pos = islandScreenPos(isl);
    const r = isl.r;
    const isActive = index === activeIslandIndex;

    // Gentle expanding halo
    const pulse = Math.sin(worldTime * 2.2 + isl.seed) * 5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 24 + pulse, 0, Math.PI * 2);
    ctx.fillStyle = isl.matched
      ? "rgba(32, 201, 151, 0.22)"
      : isActive
      ? "rgba(244, 216, 140, 0.22)"
      : "rgba(77, 206, 212, 0.16)";
    ctx.fill();

    // Foam ring
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 9 + pulse * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = isl.matched
      ? "rgba(109, 245, 200, 0.75)"
      : isActive
      ? "rgba(255, 232, 160, 0.85)"
      : "rgba(235, 252, 255, 0.45)";
    ctx.lineWidth = isActive || isl.matched ? 3 : 2;
    ctx.stroke();

    // Soft floating shadow
    ctx.beginPath();
    ctx.arc(pos.x + 8, pos.y + 12, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(4, 24, 34, 0.35)";
    ctx.fill();

    // Sandy shore
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#e8d2a2";
    ctx.fill();

    // Lush green interior
    ctx.beginPath();
    ctx.arc(pos.x - 2, pos.y - 2, r * 0.79, 0, Math.PI * 2);
    ctx.fillStyle = "#4d8f52";
    ctx.fill();

    // Foliage clusters
    for (let i = 0; i < 6; i++) {
      const a = isl.seed + i * 1.05;
      const dist = r * 0.46;
      ctx.beginPath();
      ctx.arc(pos.x + Math.cos(a) * dist, pos.y + Math.sin(a) * dist, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? "#3c7c44" : "#65ad61";
      ctx.fill();
    }

    // Embedded island compass dial
    const dialR = r * 0.42;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, dialR, 0, Math.PI * 2);
    ctx.fillStyle = "#f5ecd7";
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = isl.matched ? "#18a37f" : "#b98a3b";
    ctx.stroke();

    // Target arrow on island
    const tRad = ((isl.targetAngle - 90) * Math.PI) / 180;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(tRad);
    ctx.fillStyle = isl.matched ? "#18a37f" : "#18a37f";
    ctx.beginPath();
    ctx.moveTo(dialR - 5, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Live player needle preview on the selected island
    if (isActive && !isl.matched) {
      const pRad = ((azimuth - 90) * Math.PI) / 180;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(pRad);
      ctx.strokeStyle = "#d14234";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(dialR - 4, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Center brass pin
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#5c3f14";
    ctx.fill();

    // Floating label badge above island
    const badgeY = pos.y - r - 28;
    const text = isl.matched
      ? `${isl.label} · MATCHED ✓`
      : `${isl.label} · ${String(isl.targetAngle).padStart(3, "0")}° ${degToCardinal(isl.targetAngle)}`;
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    const tw = ctx.measureText(text).width + 24;
    ctx.fillStyle = isl.matched
      ? "rgba(18, 125, 96, 0.9)"
      : isActive
      ? "rgba(9, 44, 62, 0.92)"
      : "rgba(9, 44, 62, 0.72)";
    ctx.strokeStyle = isl.matched
      ? "#6df5c8"
      : isActive
      ? "#f4d88c"
      : "rgba(244, 216, 140, 0.35)";
    ctx.lineWidth = 1.5;
    roundRect(pos.x - tw / 2, badgeY - 14, tw, 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isl.matched ? "#ffffff" : "#fff6df";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, pos.x, badgeY);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawParticles() {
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
    worldTime += dt;

    if (!phaseComplete) {
      elapsedTime += dt;
      hudTimeEl.textContent = formatTime(elapsedTime);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.life -= dt * 0.9;
      if (p.life <= 0) particles.splice(i, 1);
    }

    drawOcean();
    islands.forEach((isl, i) => drawFloatingIsland(isl, i));
    drawParticles();

    requestAnimationFrame(loop);
  }

  loadPhase(0);
  requestAnimationFrame(loop);
})();
