(() => {
  "use strict";

  const canvas = document.getElementById("map-canvas");
  const ctx = canvas.getContext("2d");

  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudCheckpointsEl = document.getElementById("hud-checkpoints");
  const hudTotalPwrEl = document.getElementById("hud-total-pwr");
  const hudTimeEl = document.getElementById("hud-time");

  const batBtnA = document.getElementById("bat-btn-a");
  const batBtnB = document.getElementById("bat-btn-b");
  const batAPctEl = document.getElementById("bat-a-pct");
  const batBPctEl = document.getElementById("bat-b-pct");
  const batAFillEl = document.getElementById("bat-a-fill");
  const batBFillEl = document.getElementById("bat-b-fill");
  const chargeBadgeEl = document.getElementById("charge-badge");
  const btnSwitchBat = document.getElementById("btn-switch-bat");
  const controlsHintEl = document.getElementById("controls-hint");

  const overlayEl = document.getElementById("phase-overlay");
  const overlayKickerEl = document.getElementById("overlay-kicker");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlayTimeEl = document.getElementById("overlay-time");
  const overlayBatteryEl = document.getElementById("overlay-battery");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnRestart = document.getElementById("btn-restart");
  const btnSound = document.getElementById("btn-sound");
  const soundWave1 = document.getElementById("sound-wave-1");
  const soundWave2 = document.getElementById("sound-wave-2");

  // 4 Phases with 3 checkpoints and a recharge station (normalized 0..1 map coords)
  const PHASES = [
    {
      name: "Sector Meridian",
      start: { x: 0.16, y: 0.56 },
      station: { x: 0.5, y: 0.52, r: 58 },
      checkpoints: [
        { label: "CP 1", x: 0.34, y: 0.28 },
        { label: "CP 2", x: 0.72, y: 0.26 },
        { label: "CP 3", x: 0.78, y: 0.68 },
      ],
      drainRate: 13.5,
    },
    {
      name: "Outer Relay",
      start: { x: 0.14, y: 0.72 },
      station: { x: 0.48, y: 0.48, r: 56 },
      checkpoints: [
        { label: "CP 1", x: 0.22, y: 0.24 },
        { label: "CP 2", x: 0.66, y: 0.22 },
        { label: "CP 3", x: 0.84, y: 0.66 },
      ],
      drainRate: 15.5,
    },
    {
      name: "Long Horizon",
      start: { x: 0.5, y: 0.8 },
      station: { x: 0.5, y: 0.46, r: 54 },
      checkpoints: [
        { label: "CP 1", x: 0.16, y: 0.26 },
        { label: "CP 2", x: 0.84, y: 0.24 },
        { label: "CP 3", x: 0.82, y: 0.72 },
      ],
      drainRate: 17.5,
    },
    {
      name: "Deep Transit",
      start: { x: 0.14, y: 0.5 },
      station: { x: 0.52, y: 0.62, r: 52 },
      checkpoints: [
        { label: "CP 1", x: 0.26, y: 0.22 },
        { label: "CP 2", x: 0.86, y: 0.24 },
        { label: "CP 3", x: 0.86, y: 0.78 },
      ],
      drainRate: 19.5,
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
  function playTone(freqs, dur = 0.25) {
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
  let checkpoints = [];
  let batA = 100;
  let batB = 100;
  let activeBat = "A";
  let status = "playing"; // "playing" | "won" | "failed"
  let elapsedTime = 0;
  let worldTime = 0;
  let hasMoved = false;
  let particles = [];
  let trail = [];

  const player = { x: 0, y: 0, angle: 0 };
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

  function toScreen(pt) {
    return { x: pt.x * width, y: pt.y * height };
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    phase = PHASES[currentPhaseIndex];
    checkpoints = phase.checkpoints.map((c) => ({ ...c, reached: false }));
    player.x = phase.start.x;
    player.y = phase.start.y;
    player.angle = -Math.PI / 4;
    batA = 100;
    batB = 100;
    activeBat = "A";
    status = "playing";
    elapsedTime = 0;
    particles = [];
    trail = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = phase.name;
    overlayEl.classList.add("hidden");
    syncUI(false, false);
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 1, color, size: 2.5 + Math.random() * 3.5 });
    }
  }

  function switchBattery(target) {
    if (status !== "playing") return;
    activeBat = target || (activeBat === "A" ? "B" : "A");
    syncUI(false, false);
  }

  function syncUI(isMoving, isCharging) {
    const reached = checkpoints.filter((c) => c.reached).length;
    const totalPct = Math.round((batA + batB) / 2);

    hudCheckpointsEl.textContent = `${reached} / 3`;
    hudTotalPwrEl.textContent = `${totalPct}%`;
    hudTimeEl.textContent = formatTime(elapsedTime);

    batAPctEl.textContent = `${Math.round(batA)}%`;
    batBPctEl.textContent = `${Math.round(batB)}%`;
    batAFillEl.style.width = `${Math.max(0, Math.min(100, batA))}%`;
    batBFillEl.style.width = `${Math.max(0, Math.min(100, batB))}%`;

    batAFillEl.classList.toggle("low", batA < 25);
    batBFillEl.classList.toggle("low", batB < 25);
    batBtnA.classList.toggle("active", activeBat === "A");
    batBtnB.classList.toggle("active", activeBat === "B");
    batBtnA.classList.toggle("empty", batA <= 0);
    batBtnB.classList.toggle("empty", batB <= 0);

    if (isCharging) {
      chargeBadgeEl.textContent = "RECHARGING";
      chargeBadgeEl.className = "charge-badge charging";
    } else if (isMoving) {
      chargeBadgeEl.textContent = `DRAINING BAT ${activeBat}`;
      chargeBadgeEl.className = "charge-badge draining";
    } else {
      chargeBadgeEl.textContent = "STANDBY";
      chargeBadgeEl.className = "charge-badge";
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
    else if (e.code === "KeyQ") switchBattery();
    else if (e.code === "KeyR") loadPhase(currentPhaseIndex);
    else if ((e.code === "Enter" || e.code === "Space") && status !== "playing") {
      loadPhase(status === "won" ? currentPhaseIndex + 1 : currentPhaseIndex);
    }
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

  batBtnA.addEventListener("click", () => switchBattery("A"));
  batBtnB.addEventListener("click", () => switchBattery("B"));
  btnSwitchBat.addEventListener("click", () => switchBattery());
  btnRestart.addEventListener("click", () => loadPhase(currentPhaseIndex));
  btnNextPhase.addEventListener("click", () => {
    loadPhase(status === "won" ? currentPhaseIndex + 1 : currentPhaseIndex);
  });

  btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnSound.classList.toggle("muted", !soundEnabled);
    soundWave1.style.display = soundEnabled ? "block" : "none";
    soundWave2.style.display = soundEnabled ? "block" : "none";
  });

  // Update & Render
  function update(dt) {
    worldTime += dt;
    let isMoving = false;
    let isCharging = false;

    if (status === "playing") {
      elapsedTime += dt;

      let ix = 0, iy = 0;
      if (input.left) ix -= 1;
      if (input.right) ix += 1;
      if (input.up) iy -= 1;
      if (input.down) iy += 1;

      const hasPower = batA > 0 || batB > 0;
      if ((ix !== 0 || iy !== 0) && hasPower) {
        isMoving = true;
        const len = Math.hypot(ix, iy);
        ix /= len; iy /= len;
        const speed = 260;
        player.x = Math.max(0.04, Math.min(0.96, player.x + (ix * speed * dt) / width));
        player.y = Math.max(0.06, Math.min(0.94, player.y + (iy * speed * dt) / height));
        player.angle = Math.atan2(iy, ix);

        const drain = phase.drainRate * dt;
        if (activeBat === "A") {
          batA = Math.max(0, batA - drain);
          if (batA <= 0 && batB > 0) activeBat = "B";
        } else {
          batB = Math.max(0, batB - drain);
          if (batB <= 0 && batA > 0) activeBat = "A";
        }

        if (trail.length === 0 || Math.hypot(player.x - trail[trail.length - 1].x, player.y - trail[trail.length - 1].y) > 0.012) {
          trail.push({ x: player.x, y: player.y });
          if (trail.length > 70) trail.shift();
        }
      }

      const ps = toScreen(player);
      const st = toScreen(phase.station);
      if (Math.hypot(ps.x - st.x, ps.y - st.y) <= phase.station.r) {
        if (batA < 100 || batB < 100) {
          isCharging = true;
          batA = Math.min(100, batA + 34 * dt);
          batB = Math.min(100, batB + 34 * dt);
        }
      }

      checkpoints.forEach((cp) => {
        if (cp.reached) return;
        const cs = toScreen(cp);
        if (Math.hypot(ps.x - cs.x, ps.y - cs.y) <= 34) {
          cp.reached = true;
          spawnBurst(cs.x, cs.y, "#6df5c8");
          playTone([523.25, 659.25], 0.25);
        }
      });

      const allReached = checkpoints.every((c) => c.reached);
      const remainingPct = Math.round((batA + batB) / 2);

      if (allReached && remainingPct > 0) {
        status = "won";
        playTone([523.25, 659.25, 783.99, 1046.5], 0.5);
        const isLast = currentPhaseIndex === PHASES.length - 1;
        overlayKickerEl.textContent = isLast ? "ALL PHASES COMPLETE" : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
        overlayTitleEl.textContent = isLast ? "Navigation Master!" : "Checkpoints Cleared!";
        overlayTimeEl.textContent = formatTime(elapsedTime);
        overlayBatteryEl.textContent = `${remainingPct}%`;
        btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 350);
      } else if (batA <= 0 && batB <= 0 && !isCharging) {
        status = "failed";
        playTone([220, 165], 0.35);
        overlayKickerEl.textContent = "POWER DEPLETED";
        overlayTitleEl.textContent = "Batteries Empty!";
        overlayTimeEl.textContent = formatTime(elapsedTime);
        overlayBatteryEl.textContent = "0%";
        btnNextPhase.textContent = "Retry Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 250);
      }

      syncUI(isMoving, isCharging);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      p.life -= dt * 1.1;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawMap() {
    const g = ctx.createRadialGradient(width * 0.5, height * 0.5, 60, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
    g.addColorStop(0, "#0f4259");
    g.addColorStop(1, "#061d29");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(120, 210, 230, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < width; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
    for (let y = 0; y < height; y += 80) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([7, 9]);
    ctx.strokeStyle = "rgba(244, 216, 140, 0.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    checkpoints.forEach((cp, i) => {
      const p = toScreen(cp);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();

    if (trail.length > 1) {
      ctx.strokeStyle = "rgba(69, 243, 255, 0.35)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      trail.forEach((t, i) => {
        const p = toScreen(t);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }
  }

  function drawStation() {
    const st = toScreen(phase.station);
    const r = phase.station.r;
    const pulse = (worldTime * 0.9) % 1;

    ctx.beginPath();
    ctx.arc(st.x, st.y, r * (0.65 + pulse * 0.55), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(69, 243, 255, ${(1 - pulse) * 0.65})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(st.x, st.y, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(32, 201, 151, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(109, 245, 200, 0.6)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#6df5c8";
    ctx.beginPath();
    ctx.moveTo(st.x + 3, st.y - 14);
    ctx.lineTo(st.x - 8, st.y + 2);
    ctx.lineTo(st.x - 1, st.y + 2);
    ctx.lineTo(st.x - 4, st.y + 14);
    ctx.lineTo(st.x + 9, st.y - 2);
    ctx.lineTo(st.x + 1, st.y - 2);
    ctx.closePath();
    ctx.fill();

    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#9efce0";
    ctx.fillText("RECHARGE", st.x, st.y + r - 12);
  }

  function drawCheckpoints() {
    checkpoints.forEach((cp) => {
      const p = toScreen(cp);
      const r = 24;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + Math.sin(worldTime * 3) * 3, 0, Math.PI * 2);
      ctx.fillStyle = cp.reached ? "rgba(32, 201, 151, 0.25)" : "rgba(244, 216, 140, 0.18)";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = cp.reached ? "#6df5c8" : "#f4d88c";
      ctx.stroke();

      ctx.font = "800 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = cp.reached ? "#6df5c8" : "#fff6df";
      ctx.fillText(cp.reached ? "✓" : cp.label, p.x, p.y);
    });
  }

  function drawPlayer() {
    const p = toScreen(player);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = "#45f3ff";
    ctx.strokeStyle = "#082838";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-12, 10);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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
    update(dt);
    drawMap();
    drawStation();
    drawCheckpoints();
    drawPlayer();
    drawParticles();
    requestAnimationFrame(loop);
  }

  loadPhase(0);
  requestAnimationFrame(loop);
})();
