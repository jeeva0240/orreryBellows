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
  const btnAction = document.getElementById("btn-action");
  const tabBtns = [
    document.getElementById("tab-0"),
    document.getElementById("tab-1"),
    document.getElementById("tab-2"),
    document.getElementById("tab-3"),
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

  // 4 Phases: Four floating islands separated by deep chasms + central navigation tower
  const PHASES = [
    {
      name: "Four Spires",
      islands: [
        { label: "1", x: 0.25, y: 0.3, r: 48 },
        { label: "2", x: 0.75, y: 0.3, r: 48 },
        { label: "3", x: 0.75, y: 0.68, r: 48 },
        { label: "4", x: 0.25, y: 0.68, r: 48 },
      ],
    },
    {
      name: "Diamond Rift",
      islands: [
        { label: "1", x: 0.5, y: 0.19, r: 46 },
        { label: "2", x: 0.8, y: 0.48, r: 46 },
        { label: "3", x: 0.5, y: 0.74, r: 46 },
        { label: "4", x: 0.2, y: 0.48, r: 46 },
      ],
    },
    {
      name: "Skewed Chasms",
      islands: [
        { label: "1", x: 0.2, y: 0.32, r: 46 },
        { label: "2", x: 0.64, y: 0.2, r: 46 },
        { label: "3", x: 0.82, y: 0.66, r: 46 },
        { label: "4", x: 0.34, y: 0.72, r: 46 },
      ],
    },
    {
      name: "Grand Beacon",
      islands: [
        { label: "1", x: 0.18, y: 0.66, r: 46 },
        { label: "2", x: 0.34, y: 0.22, r: 46 },
        { label: "3", x: 0.8, y: 0.26, r: 46 },
        { label: "4", x: 0.76, y: 0.72, r: 46 },
      ],
    },
  ];

  const ALIGN_TOLERANCE = 4;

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
  let currentPhaseIndex = 0;
  let phase = PHASES[0];
  let bridges = [];
  let activeIndex = 0;
  let azimuth = 0;
  let towerActivated = false;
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
    const bob = Math.sin(worldTime * 1.1 + idx * 1.4) * 5;
    return { x: isl.x * width, y: isl.y * height + bob, r: isl.r };
  }
  function towerPos() {
    let sx = 0, sy = 0;
    phase.islands.forEach((isl) => { sx += isl.x; sy += isl.y; });
    return { x: (sx / 4) * width, y: (sy / 4) * height };
  }
  function bridgeBearing(b) {
    const p1 = islPos(b.from);
    const p2 = islPos(b.to);
    return ((Math.atan2(p2.x - p1.x, -(p2.y - p1.y)) * 180) / Math.PI + 360) % 360;
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    phase = PHASES[currentPhaseIndex];
    bridges = [
      { from: 0, to: 1, label: "1→2", built: false },
      { from: 1, to: 2, label: "2→3", built: false },
      { from: 2, to: 3, label: "3→4", built: false },
      { from: 3, to: 0, label: "4→1", built: false },
    ];
    activeIndex = 0;
    azimuth = 0;
    towerActivated = false;
    elapsedTime = 0;
    particles = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = phase.name;
    overlayEl.classList.add("hidden");
  }

  function setAzimuth(deg) {
    if (towerActivated) return;
    if (!hasInteracted) {
      hasInteracted = true;
      controlsHintEl.classList.add("hidden");
    }
    azimuth = normDeg(deg);
    azimuthSlider.value = String(azimuth);
  }

  function spawnBurst(x, y, color, count = 28) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 170;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, size: 2.5 + Math.random() * 4.5, life: 1, color });
    }
  }

  function triggerAction() {
    if (towerActivated) { loadPhase(currentPhaseIndex + 1); return; }
    const allBuilt = bridges.every((b) => b.built);
    if (allBuilt) {
      towerActivated = true;
      const tp = towerPos();
      spawnBurst(tp.x, tp.y, "#ffe17d", 48);
      playTone([523.25, 659.25, 783.99, 1046.5], 0.55);
      const isLast = currentPhaseIndex === PHASES.length - 1;
      overlayKickerEl.textContent = isLast ? "ALL TOWERS ONLINE" : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
      overlayTitleEl.textContent = isLast ? "Grand Navigator!" : "Navigation Tower Online!";
      overlayTimeEl.textContent = formatTime(elapsedTime);
      overlayBridgesEl.textContent = "4 / 4";
      btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
      setTimeout(() => overlayEl.classList.remove("hidden"), 450);
      return;
    }

    const b = bridges[activeIndex];
    if (!b || b.built) return;
    if (shortestDiff(azimuth, bridgeBearing(b)) <= ALIGN_TOLERANCE) {
      b.built = true;
      const p1 = islPos(b.from);
      const p2 = islPos(b.to);
      spawnBurst((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, "#45f3ff", 24);
      playTone([440, 554.37, 659.25], 0.25);
      const nextIdx = bridges.findIndex((x) => !x.built);
      if (nextIdx !== -1) activeIndex = nextIdx;
    }
  }

  // Events
  azimuthSlider.addEventListener("input", () => { ensureAudio(); setAzimuth(Number(azimuthSlider.value)); });
  btnCcw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 15); });
  btnCcw1.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 1); });
  btnCw1.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 1); });
  btnCw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 15); });
  btnAction.addEventListener("click", () => { ensureAudio(); triggerAction(); });

  tabBtns.forEach((btn, i) => btn.addEventListener("click", () => { activeIndex = i; }));

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") { e.preventDefault(); ensureAudio(); setAzimuth(azimuth - (e.shiftKey ? 15 : 3)); }
    else if (e.code === "ArrowRight" || e.code === "KeyD") { e.preventDefault(); ensureAudio(); setAzimuth(azimuth + (e.shiftKey ? 15 : 3)); }
    else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); ensureAudio(); triggerAction(); }
    else if (e.code === "Tab") { e.preventDefault(); activeIndex = (activeIndex + 1) % 4; }
    else if (e.code === "KeyR" && !towerActivated) loadPhase(currentPhaseIndex);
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
    if (!towerActivated) elapsedTime += dt;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      p.life -= dt * 0.95;
      if (p.life <= 0) particles.splice(i, 1);
    }

    const doneCount = bridges.filter((b) => b.built).length;
    const allBuilt = doneCount === 4;
    hudBridgesEl.textContent = `${doneCount} / 4`;
    hudTimeEl.textContent = formatTime(elapsedTime);
    compassNeedleEl.setAttribute("transform", `translate(100,100) rotate(${azimuth})`);
    compassAzimuthEl.textContent = `${String(azimuth).padStart(3, "0")}° ${degToCardinal(azimuth)}`;

    if (allBuilt) {
      panelStatusEl.textContent = "TOWER READY";
      panelStatusEl.className = "panel-status aligned";
      compassBezelEl.classList.add("aligned");
      btnAction.disabled = towerActivated;
      btnAction.className = "action-btn tower";
      btnAction.textContent = towerActivated ? "Online ✓" : "Activate Tower!";
    } else {
      const b = bridges[activeIndex];
      const targetDeg = Math.round(bridgeBearing(b));
      const diff = Math.round(shortestDiff(azimuth, targetDeg));
      const aligned = !b.built && diff <= ALIGN_TOLERANCE;
      hudBearingEl.textContent = `${String(targetDeg).padStart(3, "0")}°`;
      compassTargetMarkerEl.setAttribute("transform", `translate(100,100) rotate(${targetDeg})`);
      compassBezelEl.classList.toggle("aligned", aligned);
      panelStatusEl.textContent = b.built ? "BUILT" : aligned ? "ALIGNED" : `Δ ${diff}°`;
      panelStatusEl.className = aligned || b.built ? "panel-status aligned" : "panel-status";
      btnAction.disabled = !aligned;
      btnAction.className = aligned ? "action-btn ready" : "action-btn";
      btnAction.textContent = b.built ? "Connected" : aligned ? "Build Bridge" : "Align Scope";
    }

    bridges.forEach((b, i) => {
      tabBtns[i].classList.toggle("active", i === activeIndex && !allBuilt);
      tabBtns[i].classList.toggle("built", b.built);
      tabBtns[i].textContent = b.built ? `${b.label} ✓` : b.label;
    });
  }

  function render() {
    const grad = ctx.createRadialGradient(width * 0.5, height * 0.45, 60, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
    grad.addColorStop(0, "#124e68");
    grad.addColorStop(0.6, "#0b2e42");
    grad.addColorStop(1, "#04121c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const tp = towerPos();
    const allBuilt = bridges.every((b) => b.built);

    // Bridges (broken & built)
    bridges.forEach((b, i) => {
      const p1 = islPos(b.from);
      const p2 = islPos(b.to);
      if (b.built) {
        ctx.save();
        ctx.shadowColor = "#45f3ff";
        ctx.shadowBlur = 16;
        ctx.strokeStyle = "#45f3ff";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.strokeStyle = "#eaffff";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.setLineDash([7, 11]);
        ctx.strokeStyle = i === activeIndex ? "rgba(244, 216, 140, 0.45)" : "rgba(255, 255, 255, 0.14)";
        ctx.lineWidth = i === activeIndex ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();
      }
    });

    // When all bridges built, energize beams to central navigation tower
    if (allBuilt) {
      phase.islands.forEach((_, i) => {
        const p = islPos(i);
        ctx.save();
        ctx.strokeStyle = towerActivated ? "rgba(255, 225, 125, 0.9)" : "rgba(109, 245, 200, 0.65)";
        ctx.lineWidth = towerActivated ? 4 : 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tp.x, tp.y);
        ctx.stroke();
        ctx.restore();
      });
    }

    // Active transit scope laser beam
    const active = bridges[activeIndex];
    if (!allBuilt && active && !active.built) {
      const p1 = islPos(active.from);
      const rad = ((azimuth - 90) * Math.PI) / 180;
      const len = Math.max(width, height) * 0.55;
      const aligned = shortestDiff(azimuth, bridgeBearing(active)) <= ALIGN_TOLERANCE;
      ctx.save();
      ctx.strokeStyle = aligned ? "rgba(109, 245, 200, 0.9)" : "rgba(69, 243, 255, 0.5)";
      ctx.lineWidth = aligned ? 3.5 : 2;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -worldTime * 40;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p1.x + Math.cos(rad) * len, p1.y + Math.sin(rad) * len);
      ctx.stroke();
      ctx.restore();
    }

    // Central Navigation Tower
    const tPulse = Math.sin(worldTime * 3.5) * 4;
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, 32 + tPulse, 0, Math.PI * 2);
    ctx.fillStyle = towerActivated
      ? "rgba(255, 225, 125, 0.35)"
      : allBuilt
      ? "rgba(109, 245, 200, 0.25)"
      : "rgba(255, 255, 255, 0.06)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = towerActivated ? "#ffe17d" : allBuilt ? "#6df5c8" : "rgba(244,216,140,0.35)";
    ctx.stroke();
    ctx.font = "800 9px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = towerActivated ? "#ffe17d" : allBuilt ? "#b7ffea" : "#cbd5e1";
    ctx.fillText(towerActivated ? "ONLINE" : "TOWER", tp.x, tp.y);

    // Four Floating Islands
    phase.islands.forEach((isl, i) => {
      const p = islPos(i);
      ctx.beginPath();
      ctx.arc(p.x, p.y + 8, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(3, 14, 22, 0.48)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "#d9c293";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.76, 0, Math.PI * 2);
      ctx.fillStyle = "#48884d";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = "#163b4c";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#f4d88c";
      ctx.stroke();
      ctx.font = "800 12px 'Segoe UI', sans-serif";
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
