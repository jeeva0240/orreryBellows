(() => {
  "use strict";

  const canvas = document.getElementById("scene-canvas");
  const ctx = canvas.getContext("2d");

  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudBridgesEl = document.getElementById("hud-bridges");
  const hudBearingEl = document.getElementById("hud-bearing");
  const hudTimeEl = document.getElementById("hud-time");
  const panelStatusEl = document.getElementById("panel-status");
  const azimuthSlider = document.getElementById("azimuth-slider");
  const btnCcw15 = document.getElementById("btn-ccw-15");
  const btnCcw1 = document.getElementById("btn-ccw-1");
  const btnCw1 = document.getElementById("btn-cw-1");
  const btnCw15 = document.getElementById("btn-cw-15");
  const btnRepair = document.getElementById("btn-repair");
  const tabBtns = [
    document.getElementById("tab-0"),
    document.getElementById("tab-1"),
    document.getElementById("tab-2"),
  ];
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
  const overlayBridgesEl = document.getElementById("overlay-bridges");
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

  // 4 Phases: 3 islands connected by 3 broken laser bridges + moving obstacles
  const PHASES = [
    {
      name: "Tri-Island Relay",
      islands: [
        { label: "A", x: 0.24, y: 0.62, r: 58 },
        { label: "B", x: 0.5, y: 0.23, r: 58 },
        { label: "C", x: 0.76, y: 0.62, r: 58 },
      ],
      obstacleSpeed: 0.9,
      obstacleSize: 22,
    },
    {
      name: "Skewed Triangle",
      islands: [
        { label: "A", x: 0.2, y: 0.52, r: 54 },
        { label: "B", x: 0.56, y: 0.22, r: 54 },
        { label: "C", x: 0.8, y: 0.66, r: 54 },
      ],
      obstacleSpeed: 1.25,
      obstacleSize: 23,
    },
    {
      name: "Tempest Span",
      islands: [
        { label: "A", x: 0.22, y: 0.28, r: 52 },
        { label: "B", x: 0.78, y: 0.28, r: 52 },
        { label: "C", x: 0.5, y: 0.68, r: 54 },
      ],
      obstacleSpeed: 1.55,
      obstacleSize: 24,
    },
    {
      name: "Sovereign Mesh",
      islands: [
        { label: "A", x: 0.2, y: 0.64, r: 52 },
        { label: "B", x: 0.44, y: 0.2, r: 50 },
        { label: "C", x: 0.82, y: 0.54, r: 52 },
      ],
      obstacleSpeed: 1.9,
      obstacleSize: 24,
    },
  ];

  const ALIGN_TOLERANCE = 4; // degrees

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
  let phase = PHASES[0];
  let bridges = []; // { from, to, repaired, phaseOffset }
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
  function islPos(idx) {
    const isl = phase.islands[idx];
    return { x: isl.x * width, y: isl.y * height, r: isl.r };
  }
  function bridgeBearing(b) {
    const p1 = islPos(b.from);
    const p2 = islPos(b.to);
    const rad = Math.atan2(p2.x - p1.x, -(p2.y - p1.y));
    return ((rad * 180) / Math.PI + 360) % 360;
  }
  function obstaclePos(b) {
    const p1 = islPos(b.from);
    const p2 = islPos(b.to);
    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const swing = Math.sin(worldTime * phase.obstacleSpeed + b.phaseOffset) * 58;
    return { x: mx + nx * swing, y: my + ny * swing, swing };
  }
  function isBridgeBlocked(b) {
    return Math.abs(obstaclePos(b).swing) < phase.obstacleSize + 8;
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    phase = PHASES[currentPhaseIndex];
    bridges = [
      { from: 0, to: 1, label: "A → B", repaired: false, phaseOffset: 0 },
      { from: 1, to: 2, label: "B → C", repaired: false, phaseOffset: 2.1 },
      { from: 2, to: 0, label: "C → A", repaired: false, phaseOffset: 4.2 },
    ];
    activeIndex = 0;
    azimuth = 0;
    phaseComplete = false;
    elapsedTime = 0;
    particles = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = phase.name;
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
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 150;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, size: 2.5 + Math.random() * 4, life: 1, color });
    }
  }

  function tryRepair() {
    if (phaseComplete) { loadPhase(currentPhaseIndex + 1); return; }
    const b = bridges[activeIndex];
    if (!b || b.repaired) return;
    const bearing = bridgeBearing(b);
    const blocked = isBridgeBlocked(b);
    if (blocked) {
      playTone([180, 130], 0.2);
      return;
    }
    if (shortestDiff(azimuth, bearing) <= ALIGN_TOLERANCE) {
      b.repaired = true;
      const p1 = islPos(b.from);
      const p2 = islPos(b.to);
      spawnBurst((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, "#45f3ff");

      const done = bridges.filter((x) => x.repaired).length;
      if (done === bridges.length) {
        phaseComplete = true;
        playTone([523.25, 659.25, 783.99, 1046.5], 0.5);
        const isLast = currentPhaseIndex === PHASES.length - 1;
        overlayKickerEl.textContent = isLast ? "ALL PHASES COMPLETE" : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
        overlayTitleEl.textContent = isLast ? "Network Restored!" : "All Platforms Reconnected!";
        overlayTimeEl.textContent = formatTime(elapsedTime);
        overlayBridgesEl.textContent = "3 / 3";
        btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 400);
      } else {
        playTone([523.25, 659.25], 0.25);
        const nextIdx = bridges.findIndex((x) => !x.repaired);
        if (nextIdx !== -1) activeIndex = nextIdx;
      }
    }
  }

  // Events
  azimuthSlider.addEventListener("input", () => { ensureAudio(); setAzimuth(Number(azimuthSlider.value)); });
  btnCcw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 15); });
  btnCcw1.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 1); });
  btnCw1.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 1); });
  btnCw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 15); });
  btnRepair.addEventListener("click", () => { ensureAudio(); tryRepair(); });

  tabBtns.forEach((btn, i) => {
    btn.addEventListener("click", () => { activeIndex = i; });
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") { e.preventDefault(); ensureAudio(); setAzimuth(azimuth - (e.shiftKey ? 15 : 3)); }
    else if (e.code === "ArrowRight" || e.code === "KeyD") { e.preventDefault(); ensureAudio(); setAzimuth(azimuth + (e.shiftKey ? 15 : 3)); }
    else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); ensureAudio(); tryRepair(); }
    else if (e.code === "Tab") { e.preventDefault(); activeIndex = (activeIndex + 1) % bridges.length; }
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
    if (!phaseComplete) elapsedTime += dt;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.95; p.vy *= 0.95;
      p.life -= dt * 1;
      if (p.life <= 0) particles.splice(i, 1);
    }

    const b = bridges[activeIndex];
    const doneCount = bridges.filter((x) => x.repaired).length;
    hudBridgesEl.textContent = `${doneCount} / 3`;
    hudTimeEl.textContent = formatTime(elapsedTime);
    compassNeedleEl.setAttribute("transform", `translate(100,100) rotate(${azimuth})`);
    compassAzimuthEl.textContent = `${String(azimuth).padStart(3, "0")}° ${degToCardinal(azimuth)}`;

    if (b) {
      const targetDeg = Math.round(bridgeBearing(b));
      hudBearingEl.textContent = `${String(targetDeg).padStart(3, "0")}°`;
      compassTargetMarkerEl.setAttribute("transform", `translate(100,100) rotate(${targetDeg})`);

      const diff = Math.round(shortestDiff(azimuth, targetDeg));
      const blocked = isBridgeBlocked(b);
      const ready = !b.repaired && diff <= ALIGN_TOLERANCE && !blocked;

      compassBezelEl.classList.toggle("aligned", ready);
      compassBezelEl.classList.toggle("blocked", !b.repaired && blocked);

      if (b.repaired) {
        panelStatusEl.textContent = "REPAIRED";
        panelStatusEl.className = "panel-status aligned";
        btnRepair.disabled = true;
        btnRepair.className = "repair-btn";
        btnRepair.textContent = "Connected ✓";
      } else if (blocked) {
        panelStatusEl.textContent = "OBSTACLE";
        panelStatusEl.className = "panel-status blocked";
        btnRepair.disabled = true;
        btnRepair.className = "repair-btn blocked";
        btnRepair.textContent = "Path Blocked";
      } else if (ready) {
        panelStatusEl.textContent = "CLEAR · ALIGNED";
        panelStatusEl.className = "panel-status aligned";
        btnRepair.disabled = false;
        btnRepair.className = "repair-btn ready";
        btnRepair.textContent = "Repair Bridge!";
      } else {
        panelStatusEl.textContent = `Δ ${diff}°`;
        panelStatusEl.className = "panel-status";
        btnRepair.disabled = true;
        btnRepair.className = "repair-btn";
        btnRepair.textContent = "Align Beam";
      }
    }

    bridges.forEach((item, i) => {
      tabBtns[i].classList.toggle("active", i === activeIndex);
      tabBtns[i].classList.toggle("repaired", item.repaired);
      tabBtns[i].textContent = item.repaired ? `${item.label} ✓` : item.label;
    });
  }

  function render() {
    const grad = ctx.createRadialGradient(width * 0.5, height * 0.45, 60, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
    grad.addColorStop(0, "#156e88");
    grad.addColorStop(0.6, "#0d465e");
    grad.addColorStop(1, "#062130");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Draw broken & repaired laser bridges
    bridges.forEach((b, i) => {
      const p1 = islPos(b.from);
      const p2 = islPos(b.to);
      const isAct = i === activeIndex;

      if (b.repaired) {
        ctx.save();
        ctx.shadowColor = "#45f3ff";
        ctx.shadowBlur = 16;
        ctx.strokeStyle = "#45f3ff";
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = "#eaffff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();
      } else {
        // Broken dashed channel
        ctx.save();
        ctx.setLineDash([8, 12]);
        ctx.strokeStyle = isAct ? "rgba(244, 216, 140, 0.45)" : "rgba(255, 255, 255, 0.16)";
        ctx.lineWidth = isAct ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();

        // Moving obstacle on broken bridge
        const op = obstaclePos(b);
        ctx.beginPath();
        ctx.arc(op.x, op.y, phase.obstacleSize, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 92, 92, 0.26)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#ff5c5c";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(op.x, op.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = "#ff9c9c";
        ctx.fill();
      }
    });

    // Live aiming laser beam from the active bridge's origin island
    const active = bridges[activeIndex];
    if (active && !active.repaired) {
      const p1 = islPos(active.from);
      const rad = ((azimuth - 90) * Math.PI) / 180;
      const len = Math.max(width, height) * 0.55;
      const blocked = isBridgeBlocked(active);
      const aligned = shortestDiff(azimuth, bridgeBearing(active)) <= ALIGN_TOLERANCE;
      ctx.save();
      ctx.strokeStyle = blocked
        ? "rgba(255, 92, 92, 0.78)"
        : aligned
        ? "rgba(109, 245, 200, 0.9)"
        : "rgba(69, 243, 255, 0.5)";
      ctx.lineWidth = aligned ? 3.5 : 2;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -worldTime * 42;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p1.x + Math.cos(rad) * len, p1.y + Math.sin(rad) * len);
      ctx.stroke();
      ctx.restore();
    }

    // Three Islands
    phase.islands.forEach((isl) => {
      const p = { x: isl.x * width, y: isl.y * height, r: isl.r };
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 12, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(77, 206, 212, 0.2)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x + 5, p.y + 7, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(4, 24, 34, 0.35)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "#e8d2a2";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.76, 0, Math.PI * 2);
      ctx.fillStyle = "#4d8f52";
      ctx.fill();

      // Connection hub center
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx.fillStyle = "#163b4c";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#f4d88c";
      ctx.stroke();

      ctx.font = "800 13px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff8e8";
      ctx.fillText(isl.label, p.x, p.y);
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
