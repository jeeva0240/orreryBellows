(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudCpEl = document.getElementById("hud-cp");
  const hudTimerEl = document.getElementById("hud-timer");
  const timerPillEl = document.getElementById("timer-pill");
  const batPctEl = document.getElementById("bat-pct");
  const batFillEl = document.getElementById("bat-fill");
  const batStateEl = document.getElementById("bat-state");
  const btnDash = document.getElementById("btn-dash");
  const controlsHintEl = document.getElementById("controls-hint");

  const overlayEl = document.getElementById("phase-overlay");
  const overlayKickerEl = document.getElementById("overlay-kicker");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlayTimeEl = document.getElementById("overlay-time");
  const overlayBatEl = document.getElementById("overlay-bat");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnRestart = document.getElementById("btn-restart");
  const btnSound = document.getElementById("btn-sound");
  const soundWave1 = document.getElementById("sound-wave-1");
  const soundWave2 = document.getElementById("sound-wave-2");

  // 4 High-speed island navigation phases
  const PHASES = [
    {
      name: "Emerald Sprint",
      timeLimit: 32,
      start: { x: 0.1, y: 0.52 },
      finish: { x: 0.9, y: 0.48 },
      checkpoints: [
        { x: 0.32, y: 0.28 },
        { x: 0.56, y: 0.72 },
        { x: 0.76, y: 0.28 },
      ],
      stations: [
        { x: 0.46, y: 0.48, r: 44 },
      ],
      obstacles: [
        { x: 0.26, y: 0.58, r: 42 },
        { x: 0.44, y: 0.24, r: 36 },
        { x: 0.64, y: 0.44, r: 44 },
        { x: 0.78, y: 0.66, r: 38 },
      ],
    },
    {
      name: "Reef Gauntlet",
      timeLimit: 30,
      start: { x: 0.09, y: 0.72 },
      finish: { x: 0.91, y: 0.26 },
      checkpoints: [
        { x: 0.28, y: 0.24 },
        { x: 0.52, y: 0.68 },
        { x: 0.74, y: 0.3 },
      ],
      stations: [
        { x: 0.38, y: 0.48, r: 42 },
        { x: 0.68, y: 0.62, r: 40 },
      ],
      obstacles: [
        { x: 0.22, y: 0.48, r: 40 },
        { x: 0.44, y: 0.24, r: 38 },
        { x: 0.54, y: 0.44, r: 42 },
        { x: 0.64, y: 0.24, r: 34 },
        { x: 0.82, y: 0.54, r: 42 },
      ],
    },
    {
      name: "Atoll Blitz",
      timeLimit: 28,
      start: { x: 0.1, y: 0.26 },
      finish: { x: 0.9, y: 0.72 },
      checkpoints: [
        { x: 0.24, y: 0.74 },
        { x: 0.54, y: 0.24 },
        { x: 0.8, y: 0.3 },
      ],
      stations: [
        { x: 0.52, y: 0.56, r: 42 },
      ],
      obstacles: [
        { x: 0.24, y: 0.48, r: 40 },
        { x: 0.38, y: 0.28, r: 40 },
        { x: 0.42, y: 0.72, r: 36 },
        { x: 0.66, y: 0.36, r: 42 },
        { x: 0.72, y: 0.7, r: 38 },
      ],
    },
    {
      name: "Tempest Run",
      timeLimit: 26,
      start: { x: 0.09, y: 0.5 },
      finish: { x: 0.91, y: 0.5 },
      checkpoints: [
        { x: 0.3, y: 0.22 },
        { x: 0.52, y: 0.78 },
        { x: 0.72, y: 0.22 },
      ],
      stations: [
        { x: 0.32, y: 0.52, r: 38 },
        { x: 0.72, y: 0.52, r: 38 },
      ],
      obstacles: [
        { x: 0.2, y: 0.32, r: 34 },
        { x: 0.44, y: 0.34, r: 42 },
        { x: 0.44, y: 0.64, r: 36 },
        { x: 0.6, y: 0.48, r: 44 },
        { x: 0.8, y: 0.36, r: 34 },
        { x: 0.8, y: 0.66, r: 34 },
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
  function playTone(freqs, dur = 0.22, type = "triangle") {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    freqs.forEach((f, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, now + i * 0.06);
      gain.gain.setValueAtTime(0.0001, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.06 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + dur + 0.04);
    });
  }

  // State
  let currentPhaseIndex = 0;
  let phase = PHASES[0];
  let checkpoints = [];
  let battery = 100;
  let timeLeft = 32;
  let dashTimer = 0;
  let dashCooldown = 0;
  let status = "playing"; // "playing" | "won" | "failed"
  let worldTime = 0;
  let hasMoved = false;
  let particles = [];
  let trail = [];

  const player = { x: 0.1, y: 0.5, vx: 0, vy: 0, angle: 0 };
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

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    phase = PHASES[currentPhaseIndex];
    checkpoints = phase.checkpoints.map((c, i) => ({ ...c, label: `CP ${i + 1}`, reached: false }));
    player.x = phase.start.x;
    player.y = phase.start.y;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    battery = 100;
    timeLeft = phase.timeLimit;
    dashTimer = 0;
    dashCooldown = 0;
    status = "playing";
    particles = [];
    trail = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = phase.name;
    overlayEl.classList.add("hidden");
    syncUI(false);
  }

  function spawnBurst(x, y, color, count = 20) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 170;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, size: 2.5 + Math.random() * 4, life: 1, color });
    }
  }

  function triggerDash() {
    if (status !== "playing") return;
    if (dashCooldown > 0 || battery < 22) return;
    battery = Math.max(0, battery - 22);
    dashTimer = 0.28;
    dashCooldown = 0.45;
    playTone([320, 640], 0.16, "sawtooth");
    const ps = toScreen(player);
    spawnBurst(ps.x, ps.y, "#45f3ff", 16);
  }

  function syncUI(isCharging) {
    const reached = checkpoints.filter((c) => c.reached).length;
    hudCpEl.textContent = `${reached} / ${checkpoints.length}`;
    hudTimerEl.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
    timerPillEl.classList.toggle("urgent", timeLeft <= 8);

    batPctEl.textContent = `${Math.round(battery)}%`;
    batFillEl.style.width = `${Math.max(0, Math.min(100, battery))}%`;
    batFillEl.classList.toggle("low", battery < 25);

    if (isCharging) {
      batStateEl.textContent = "RECHARGING +";
      batStateEl.className = "bat-state charging";
    } else if (dashTimer > 0) {
      batStateEl.textContent = "DASHING!";
      batStateEl.className = "bat-state charging";
    } else {
      batStateEl.textContent = battery < 22 ? "LOW POWER" : "READY";
      batStateEl.className = "bat-state";
    }

    btnDash.classList.toggle("dashing", dashTimer > 0);
    btnDash.classList.toggle("disabled", battery < 22 || dashCooldown > 0);
  }

  // Controls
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
    else if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
      e.preventDefault();
      if (status !== "playing") {
        loadPhase(status === "won" ? currentPhaseIndex + 1 : currentPhaseIndex);
      } else {
        ensureAudio();
        triggerDash();
      }
    } else if (e.code === "KeyR") loadPhase(currentPhaseIndex);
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

  btnDash.addEventListener("click", () => { ensureAudio(); triggerDash(); });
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

  function update(dt) {
    worldTime += dt;
    let isCharging = false;

    if (status === "playing") {
      timeLeft -= dt;
      if (dashTimer > 0) dashTimer = Math.max(0, dashTimer - dt);
      if (dashCooldown > 0) dashCooldown = Math.max(0, dashCooldown - dt);

      let ix = 0, iy = 0;
      if (input.left) ix -= 1;
      if (input.right) ix += 1;
      if (input.up) iy -= 1;
      if (input.down) iy += 1;

      const moving = ix !== 0 || iy !== 0;
      if (moving && battery > 0) {
        const len = Math.hypot(ix, iy);
        ix /= len; iy /= len;
        const speed = dashTimer > 0 ? 540 : 250;
        player.vx = ix * speed;
        player.vy = iy * speed;
        player.x = Math.max(0.03, Math.min(0.97, player.x + (player.vx * dt) / width));
        player.y = Math.max(0.05, Math.min(0.95, player.y + (player.vy * dt) / height));
        player.angle = Math.atan2(iy, ix);

        // Normal movement drains battery gently
        if (dashTimer <= 0) battery = Math.max(0, battery - 7.5 * dt);

        trail.push({ x: player.x, y: player.y, life: 1, dash: dashTimer > 0 });
        if (trail.length > 35) trail.shift();
      } else {
        player.vx = 0;
        player.vy = 0;
      }

      const ps = toScreen(player);

      // Island obstacle bounce collisions
      phase.obstacles.forEach((isl) => {
        const ip = toScreen(isl);
        const dx = ps.x - ip.x;
        const dy = ps.y - ip.y;
        const dist = Math.hypot(dx, dy);
        const minDist = isl.r + 16;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          player.x = (ip.x + nx * minDist) / width;
          player.y = (ip.y + ny * minDist) / height;
        }
      });

      // Recharge stations
      phase.stations.forEach((st) => {
        const sp = toScreen(st);
        if (Math.hypot(ps.x - sp.x, ps.y - sp.y) <= st.r + 12) {
          if (battery < 100) {
            isCharging = true;
            battery = Math.min(100, battery + 42 * dt);
          }
        }
      });

      // Checkpoints
      checkpoints.forEach((cp) => {
        if (cp.reached) return;
        const cpPos = toScreen(cp);
        if (Math.hypot(ps.x - cpPos.x, ps.y - cpPos.y) <= 32) {
          cp.reached = true;
          spawnBurst(cpPos.x, cpPos.y, "#6df5c8", 22);
          playTone([523.25, 659.25], 0.22);
        }
      });

      // Finish check
      const fp = toScreen(phase.finish);
      const allCp = checkpoints.every((c) => c.reached);
      if (allCp && Math.hypot(ps.x - fp.x, ps.y - fp.y) <= 38) {
        status = "won";
        spawnBurst(fp.x, fp.y, "#ffe17d", 36);
        playTone([523.25, 659.25, 783.99, 1046.5], 0.45);
        const isLast = currentPhaseIndex === PHASES.length - 1;
        overlayKickerEl.textContent = isLast ? "ALL PHASES COMPLETE" : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
        overlayTitleEl.textContent = isLast ? "Speed Champion!" : "Destination Reached!";
        overlayTimeEl.textContent = `${timeLeft.toFixed(1)}s`;
        overlayBatEl.textContent = `${Math.round(battery)}%`;
        btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 350);
      } else if (timeLeft <= 0) {
        status = "failed";
        playTone([220, 150], 0.35);
        overlayKickerEl.textContent = "TIME EXPIRED";
        overlayTitleEl.textContent = "Out of Time!";
        overlayTimeEl.textContent = "0.0s";
        overlayBatEl.textContent = `${Math.round(battery)}%`;
        btnNextPhase.textContent = "Retry Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 250);
      }

      syncUI(isCharging);
    }

    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt * 2.2;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
      p.life -= dt * 1.1;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function render() {
    const grad = ctx.createRadialGradient(width * 0.5, height * 0.5, 60, width * 0.5, height * 0.5, Math.max(width, height) * 0.76);
    grad.addColorStop(0, "#177b96");
    grad.addColorStop(0.6, "#0e4d66");
    grad.addColorStop(1, "#062333");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle grid
    ctx.strokeStyle = "rgba(218, 244, 250, 0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < width; x += 100) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
    for (let y = 0; y < height; y += 100) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
    ctx.stroke();

    // Recharge stations
    phase.stations.forEach((st) => {
      const p = toScreen(st);
      const pulse = (worldTime * 0.9) % 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, st.r * (0.7 + pulse * 0.5), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(109, 245, 200, ${(1 - pulse) * 0.65})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, st.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(32, 201, 151, 0.18)";
      ctx.fill();
      ctx.strokeStyle = "#6df5c8";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = "800 10px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#b7ffea";
      ctx.fillText("⚡ CHARGE", p.x, p.y + 4);
    });

    // Island Obstacles
    phase.obstacles.forEach((isl) => {
      const p = toScreen(isl);
      ctx.beginPath();
      ctx.arc(p.x, p.y, isl.r + 10, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(77, 206, 212, 0.2)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, isl.r, 0, Math.PI * 2);
      ctx.fillStyle = "#e8d2a2";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, isl.r * 0.76, 0, Math.PI * 2);
      ctx.fillStyle = "#4d8f52";
      ctx.fill();
    });

    // Checkpoints
    checkpoints.forEach((cp) => {
      const p = toScreen(cp);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22 + Math.sin(worldTime * 3.5) * 3, 0, Math.PI * 2);
      ctx.fillStyle = cp.reached ? "rgba(32, 201, 151, 0.28)" : "rgba(244, 216, 140, 0.2)";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = cp.reached ? "#6df5c8" : "#f4d88c";
      ctx.stroke();
      ctx.font = "800 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = cp.reached ? "#6df5c8" : "#fff8e8";
      ctx.fillText(cp.reached ? "✓" : cp.label, p.x, p.y);
    });

    // Finish beacon
    const fp = toScreen(phase.finish);
    const unlocked = checkpoints.every((c) => c.reached);
    ctx.beginPath();
    ctx.arc(fp.x, fp.y, 30 + Math.sin(worldTime * 4) * 4, 0, Math.PI * 2);
    ctx.fillStyle = unlocked ? "rgba(255, 225, 125, 0.32)" : "rgba(255, 255, 255, 0.1)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = unlocked ? "#ffe17d" : "rgba(255,255,255,0.4)";
    ctx.stroke();
    ctx.font = "800 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = unlocked ? "#ffe17d" : "#cbd5e1";
    ctx.fillText("FINISH", fp.x, fp.y);

    // Dash / wake trail
    trail.forEach((t) => {
      const p = toScreen(t);
      ctx.beginPath();
      ctx.arc(p.x, p.y, t.dash ? 9 * t.life : 5 * t.life, 0, Math.PI * 2);
      ctx.fillStyle = t.dash
        ? `rgba(69, 243, 255, ${(t.life * 0.65).toFixed(2)})`
        : `rgba(225, 250, 255, ${(t.life * 0.35).toFixed(2)})`;
      ctx.fill();
    });

    // Player craft
    const ps = toScreen(player);
    ctx.save();
    ctx.translate(ps.x, ps.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = dashTimer > 0 ? "#45f3ff" : "#ffe17d";
    ctx.strokeStyle = "#0b2a3b";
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
