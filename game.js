(() => {
  "use strict";

  const canvas = document.getElementById("ocean-canvas");
  const ctx = canvas.getContext("2d");

  // HUD elements
  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudDistEl = document.getElementById("hud-dist");
  const hudTimeEl = document.getElementById("hud-time");
  const hudHdgEl = document.getElementById("hud-hdg");
  const compassNeedleEl = document.getElementById("compass-needle");
  const compassHeadingEl = document.getElementById("compass-heading");
  const compassBearingEl = document.getElementById("compass-bearing");
  const compassTicksEl = document.getElementById("compass-ticks");
  const controlsHintEl = document.getElementById("controls-hint");

  const overlayEl = document.getElementById("phase-overlay");
  const overlayKickerEl = document.getElementById("overlay-kicker");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlayTimeEl = document.getElementById("overlay-time");
  const overlayDistEl = document.getElementById("overlay-distance");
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

  // Handcrafted Phases (world coordinates relative to center 0,0)
  const PHASES = [
    {
      name: "Sunlit Shoals",
      start: { x: 0, y: 0 },
      target: { x: 560, y: -380 },
      targetRadius: 56,
      wind: { x: 0, y: 0 },
      islands: [
        { x: 250, y: -220, r: 62, seed: 1.2 },
        { x: -240, y: -180, r: 48, seed: 2.5 },
        { x: 340, y: 120, r: 54, seed: 3.1 },
        { x: 60, y: -420, r: 42, seed: 4.4 },
      ],
    },
    {
      name: "Emerald Archipelago",
      start: { x: -100, y: 120 },
      target: { x: 760, y: -620 },
      targetRadius: 52,
      wind: { x: 10, y: -4 },
      islands: [
        { x: 160, y: -120, r: 74, seed: 5.1 },
        { x: 400, y: -310, r: 60, seed: 6.3 },
        { x: 220, y: -490, r: 58, seed: 7.7 },
        { x: 610, y: -240, r: 66, seed: 8.2 },
        { x: 520, y: -680, r: 46, seed: 9.4 },
      ],
    },
    {
      name: "Twin Reefs",
      start: { x: 0, y: 0 },
      target: { x: -840, y: -580 },
      targetRadius: 50,
      wind: { x: -14, y: 8 },
      islands: [
        { x: -280, y: -140, r: 82, seed: 10.1 },
        { x: -160, y: -370, r: 70, seed: 11.4 },
        { x: -530, y: -280, r: 68, seed: 12.8 },
        { x: -640, y: -580, r: 44, seed: 13.5 },
        { x: -410, y: -620, r: 56, seed: 14.9 },
        { x: -790, y: -210, r: 52, seed: 15.2 },
      ],
    },
    {
      name: "The Outer Beacon",
      start: { x: 0, y: 0 },
      target: { x: 1040, y: 740 },
      targetRadius: 48,
      wind: { x: -16, y: -12 },
      islands: [
        { x: 270, y: 180, r: 70, seed: 16.3 },
        { x: 540, y: 90, r: 64, seed: 17.1 },
        { x: 420, y: 460, r: 76, seed: 18.6 },
        { x: 760, y: 390, r: 72, seed: 19.2 },
        { x: 860, y: 690, r: 46, seed: 20.5 },
        { x: 640, y: 740, r: 58, seed: 21.8 },
        { x: 210, y: 540, r: 48, seed: 22.1 },
      ],
    },
    {
      name: "Sovereign Atoll",
      start: { x: 0, y: 0 },
      target: { x: -1120, y: 820 },
      targetRadius: 48,
      wind: { x: 18, y: -14 },
      islands: [
        { x: -240, y: 200, r: 76, seed: 23.4 },
        { x: -480, y: 80, r: 62, seed: 24.7 },
        { x: -560, y: 420, r: 80, seed: 25.1 },
        { x: -260, y: 580, r: 58, seed: 26.9 },
        { x: -840, y: 360, r: 68, seed: 27.3 },
        { x: -860, y: 680, r: 64, seed: 28.6 },
        { x: -1110, y: 440, r: 52, seed: 29.2 },
        { x: -640, y: 840, r: 56, seed: 30.8 },
      ],
    },
  ];

  // Audio (lightweight Web Audio chimes)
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

  function playVictoryChime() {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.1);
      gain.gain.setValueAtTime(0.0001, now + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.1 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.1 + 0.65);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.7);
    });
  }

  function playBumpSound() {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // Game State
  let currentPhaseIndex = 0;
  let phase = PHASES[0];
  let phaseComplete = false;
  let elapsedTime = 0;
  let distanceSailed = 0;
  let hasMoved = false;
  let worldTime = 0;
  let lastBumpTime = 0;

  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 4, // radians (0 = East)
    radius: 18,
  };

  const camera = { x: 0, y: 0 };

  // Input State
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
  };

  // Visual Particles
  let wakeParticles = [];
  let celebrationParticles = [];
  let ambientWaves = [];
  let wakeTimer = 0;

  function seedAmbientWaves() {
    ambientWaves = [];
    for (let i = 0; i < 65; i++) {
      ambientWaves.push({
        x: (Math.random() - 0.5) * 2600,
        y: (Math.random() - 0.5) * 1800,
        len: 28 + Math.random() * 44,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 0.9,
      });
    }
  }

  // Resize canvas cleanly with DPR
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
  seedAmbientWaves();

  // Helpers
  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function degToCardinal(deg) {
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return dirs[Math.round(deg / 45) % 8];
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    phase = PHASES[currentPhaseIndex];
    phaseComplete = false;
    elapsedTime = 0;
    distanceSailed = 0;
    player.x = phase.start.x;
    player.y = phase.start.y;
    player.vx = 0;
    player.vy = 0;
    player.angle = Math.atan2(
      phase.target.y - phase.start.y,
      phase.target.x - phase.start.x
    );
    camera.x = player.x;
    camera.y = player.y;
    wakeParticles = [];
    celebrationParticles = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = phase.name;
    overlayEl.classList.add("hidden");
  }

  // Input handlers
  const KEY_MAP = {
    ArrowUp: "up",
    KeyW: "up",
    ArrowDown: "down",
    KeyS: "down",
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right",
  };

  const dirButtons = {
    up: document.querySelector('.dir-btn[data-dir="up"]'),
    down: document.querySelector('.dir-btn[data-dir="down"]'),
    left: document.querySelector('.dir-btn[data-dir="left"]'),
    right: document.querySelector('.dir-btn[data-dir="right"]'),
  };

  function setDir(dir, active) {
    input[dir] = active;
    if (dirButtons[dir]) {
      dirButtons[dir].classList.toggle("active", active);
    }
    if (active && !hasMoved) {
      hasMoved = true;
      controlsHintEl.classList.add("hidden");
    }
  }

  window.addEventListener("keydown", (e) => {
    const dir = KEY_MAP[e.code];
    if (dir) {
      e.preventDefault();
      ensureAudio();
      setDir(dir, true);
    } else if (e.code === "KeyR" && !phaseComplete) {
      loadPhase(currentPhaseIndex);
    } else if ((e.code === "Enter" || e.code === "Space") && phaseComplete) {
      loadPhase(currentPhaseIndex + 1);
    }
  });

  window.addEventListener("keyup", (e) => {
    const dir = KEY_MAP[e.code];
    if (dir) {
      setDir(dir, false);
    }
  });

  window.addEventListener("blur", () => {
    ["up", "down", "left", "right"].forEach((d) => setDir(d, false));
  });

  // Pointer support for the 4 directional buttons
  Object.entries(dirButtons).forEach(([dir, btn]) => {
    if (!btn) return;
    const press = (e) => {
      e.preventDefault();
      ensureAudio();
      setDir(dir, true);
    };
    const release = (e) => {
      e.preventDefault();
      setDir(dir, false);
    };
    btn.addEventListener("pointerdown", press);
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("pointercancel", release);
  });

  btnRestart.addEventListener("click", () => loadPhase(currentPhaseIndex));
  btnNextPhase.addEventListener("click", () => loadPhase(currentPhaseIndex + 1));

  btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnSound.classList.toggle("muted", !soundEnabled);
    soundWave1.style.display = soundEnabled ? "block" : "none";
    soundWave2.style.display = soundEnabled ? "block" : "none";
  });

  // Start celebration burst
  function spawnCelebration(x, y) {
    const colors = ["#ffe17d", "#5ff0c8", "#ff7b5c", "#ffffff"];
    for (let i = 0; i < 42; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      celebrationParticles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 1.0,
        size: 3 + Math.random() * 4.5,
        color: colors[i % colors.length],
      });
    }
  }

  // Physics & Update
  function update(dt) {
    worldTime += dt;

    if (!phaseComplete) {
      elapsedTime += dt;

      let ix = 0;
      let iy = 0;
      if (input.left) ix -= 1;
      if (input.right) ix += 1;
      if (input.up) iy -= 1;
      if (input.down) iy += 1;

      const accel = 460;
      if (ix !== 0 || iy !== 0) {
        const len = Math.hypot(ix, iy);
        ix /= len;
        iy /= len;
        player.vx += ix * accel * dt;
        player.vy += iy * accel * dt;
      }

      // Gentle ocean wind drift
      player.vx += phase.wind.x * dt;
      player.vy += phase.wind.y * dt;

      // Water drag
      const drag = Math.pow(0.22, dt);
      player.vx *= drag;
      player.vy *= drag;

      // Clamp max speed
      const maxSpeed = 240;
      const speed = Math.hypot(player.vx, player.vy);
      if (speed > maxSpeed) {
        player.vx = (player.vx / speed) * maxSpeed;
        player.vy = (player.vy / speed) * maxSpeed;
      }

      // Move
      const dx = player.vx * dt;
      const dy = player.vy * dt;
      player.x += dx;
      player.y += dy;
      distanceSailed += Math.hypot(dx, dy) / 55; // scaled to nautical miles

      // Smoothly rotate ship toward travel direction
      if (speed > 14) {
        const desired = Math.atan2(player.vy, player.vx);
        const diff = normalizeAngle(desired - player.angle);
        player.angle += diff * Math.min(1, dt * 8.5);
      }

      // Island collisions (soft bounce off sandy shoals)
      for (const isl of phase.islands) {
        const ox = player.x - isl.x;
        const oy = player.y - isl.y;
        const dist = Math.hypot(ox, oy);
        const minDist = isl.r + player.radius;
        if (dist < minDist && dist > 0.001) {
          const nx = ox / dist;
          const ny = oy / dist;
          player.x = isl.x + nx * minDist;
          player.y = isl.y + ny * minDist;
          const dot = player.vx * nx + player.vy * ny;
          if (dot < 0) {
            player.vx -= 1.6 * dot * nx;
            player.vy -= 1.6 * dot * ny;
            if (worldTime - lastBumpTime > 0.25) {
              playBumpSound();
              lastBumpTime = worldTime;
            }
          }
        }
      }

      // Spawn foam wake particles when moving
      wakeTimer += dt;
      if (speed > 20 && wakeTimer > 0.035) {
        wakeTimer = 0;
        const sternX = player.x - Math.cos(player.angle) * 18;
        const sternY = player.y - Math.sin(player.angle) * 18;
        wakeParticles.push({
          x: sternX + (Math.random() - 0.5) * 8,
          y: sternY + (Math.random() - 0.5) * 8,
          r: 5 + Math.random() * 4,
          life: 1,
        });
      }

      // Check target arrival
      const distToTarget = Math.hypot(
        phase.target.x - player.x,
        phase.target.y - player.y
      );
      if (distToTarget <= phase.targetRadius) {
        phaseComplete = true;
        playVictoryChime();
        spawnCelebration(phase.target.x, phase.target.y);
        const isLast = currentPhaseIndex === PHASES.length - 1;
        overlayKickerEl.textContent = isLast
          ? "VOYAGE COMPLETE"
          : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
        overlayTitleEl.textContent = isLast
          ? "Master Navigator!"
          : "Destination Reached!";
        overlayTimeEl.textContent = formatTime(elapsedTime);
        overlayDistEl.textContent = `${distanceSailed.toFixed(1)} nm`;
        btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
        setTimeout(() => {
          overlayEl.classList.remove("hidden");
        }, 420);
      }
    }

    // Update wake particles
    for (let i = wakeParticles.length - 1; i >= 0; i--) {
      const p = wakeParticles[i];
      p.life -= dt * 0.9;
      p.r += dt * 18;
      if (p.life <= 0) wakeParticles.splice(i, 1);
    }

    // Update celebration particles
    for (let i = celebrationParticles.length - 1; i >= 0; i--) {
      const p = celebrationParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt * 0.85;
      if (p.life <= 0) celebrationParticles.splice(i, 1);
    }

    // Smooth camera follow
    camera.x += (player.x - camera.x) * Math.min(1, dt * 6);
    camera.y += (player.y - camera.y) * Math.min(1, dt * 6);

    // Update HUD & Compass
    const tx = phase.target.x - player.x;
    const ty = phase.target.y - player.y;
    const distNm = Math.hypot(tx, ty) / 55;
    hudDistEl.textContent = `${distNm.toFixed(1)} nm`;
    hudTimeEl.textContent = formatTime(elapsedTime);

    // Bearing from North clockwise: atan2(dx, -dy)
    const targetBearingRad = Math.atan2(tx, -ty);
    const targetBearingDeg = ((targetBearingRad * 180) / Math.PI + 360) % 360;
    const shipHeadingDeg =
      (((player.angle + Math.PI / 2) * 180) / Math.PI + 360) % 360;

    hudHdgEl.textContent = `${String(Math.round(shipHeadingDeg)).padStart(3, "0")}°`;
    compassNeedleEl.setAttribute(
      "transform",
      `translate(100,100) rotate(${targetBearingDeg.toFixed(1)})`
    );
    compassHeadingEl.setAttribute(
      "transform",
      `translate(100,100) rotate(${shipHeadingDeg.toFixed(1)})`
    );
    compassBearingEl.textContent = `${String(
      Math.round(targetBearingDeg)
    ).padStart(3, "0")}° ${degToCardinal(targetBearingDeg)}`;
  }

  // Drawing functions
  function drawOceanBackground() {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      60,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, "#197e98");
    grad.addColorStop(0.55, "#115e78");
    grad.addColorStop(1, "#0b3d54");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle nautical grid lines in world space
    const gridSize = 180;
    const startX = Math.floor((camera.x - width / 2) / gridSize) * gridSize;
    const startY = Math.floor((camera.y - height / 2) / gridSize) * gridSize;
    ctx.strokeStyle = "rgba(218, 244, 250, 0.065)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x < camera.x + width / 2 + gridSize; x += gridSize) {
      const sx = x - camera.x + width / 2;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let y = startY; y < camera.y + height / 2 + gridSize; y += gridSize) {
      const sy = y - camera.y + height / 2;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();

    // Animated drifting wave crests
    ctx.lineCap = "round";
    for (const w of ambientWaves) {
      // Wrap wave positions relative to camera
      let wx = ((w.x - camera.x + 1300) % 2600 + 2600) % 2600 - 1300 + width / 2;
      let wy = ((w.y - camera.y + 900) % 1800 + 1800) % 1800 - 900 + height / 2;
      const sway = Math.sin(worldTime * w.speed + w.phase) * 14;
      const alpha = 0.08 + (Math.sin(worldTime * w.speed * 1.1 + w.phase) + 1) * 0.05;
      ctx.strokeStyle = `rgba(215, 248, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx - w.len / 2 + sway, wy);
      ctx.quadraticCurveTo(wx + sway, wy - 6, wx + w.len / 2 + sway, wy);
      ctx.stroke();
    }
  }

  function drawBearingLine() {
    const sx = player.x - camera.x + width / 2;
    const sy = player.y - camera.y + height / 2;
    const tx = phase.target.x - camera.x + width / 2;
    const ty = phase.target.y - camera.y + height / 2;
    ctx.save();
    ctx.setLineDash([8, 12]);
    ctx.lineDashOffset = -worldTime * 28;
    ctx.strokeStyle = "rgba(244, 216, 140, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.restore();
  }

  function drawIsland(isl) {
    const sx = isl.x - camera.x + width / 2;
    const sy = isl.y - camera.y + height / 2;
    if (
      sx + isl.r + 60 < 0 ||
      sx - isl.r - 60 > width ||
      sy + isl.r + 60 < 0 ||
      sy - isl.r - 60 > height
    ) {
      return;
    }

    const r = isl.r;
    // Animated shallow water foam ring
    const pulse = Math.sin(worldTime * 2.2 + isl.seed) * 4;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 18 + pulse, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(77, 206, 212, 0.22)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sx, sy, r + 7 + pulse * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(235, 252, 255, 0.42)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Soft island shadow
    ctx.beginPath();
    ctx.arc(sx + 6, sy + 7, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(6, 36, 48, 0.35)";
    ctx.fill();

    // Sandy beach
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#e6cfa0";
    ctx.fill();

    // Lush inner foliage
    ctx.beginPath();
    ctx.arc(sx - 2, sy - 2, r * 0.78, 0, Math.PI * 2);
    ctx.fillStyle = "#4d8f52";
    ctx.fill();

    // Tree canopy clusters
    for (let i = 0; i < 5; i++) {
      const a = isl.seed + i * 1.25;
      const dist = r * 0.34;
      const tx = sx + Math.cos(a) * dist;
      const ty = sy + Math.sin(a) * dist;
      ctx.beginPath();
      ctx.arc(tx, ty, r * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? "#3a7a42" : "#62a95f";
      ctx.fill();
    }
  }

  function drawTarget() {
    const sx = phase.target.x - camera.x + width / 2;
    const sy = phase.target.y - camera.y + height / 2;
    const r = phase.targetRadius;

    // Expanding radar/beacon ripple
    const ripplePhase = (worldTime * 0.85) % 1;
    ctx.beginPath();
    ctx.arc(sx, sy, r * (0.6 + ripplePhase * 1.1), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 225, 125, ${(1 - ripplePhase) * 0.7})`;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Glowing emerald harbor zone
    const glow = ctx.createRadialGradient(sx, sy, 6, sx, sy, r);
    glow.addColorStop(0, "rgba(95, 240, 200, 0.55)");
    glow.addColorStop(0.65, "rgba(95, 240, 200, 0.22)");
    glow.addColorStop(1, "rgba(95, 240, 200, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();

    // Dashed target ring
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(worldTime * 0.35);
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = "#ffe17d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r - 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Center brass/crimson beacon buoy
    ctx.beginPath();
    ctx.arc(sx, sy, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#d14234";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#f4d88c";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#fff7d1";
    ctx.fill();
  }

  function drawWake() {
    for (const p of wakeParticles) {
      const sx = p.x - camera.x + width / 2;
      const sy = p.y - camera.y + height / 2;
      ctx.beginPath();
      ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(225, 250, 255, ${(p.life * 0.28).toFixed(3)})`;
      ctx.fill();
    }
  }

  function drawShip() {
    const sx = player.x - camera.x + width / 2;
    const sy = player.y - camera.y + height / 2;
    const bob = Math.sin(worldTime * 4) * 1.4;

    ctx.save();
    ctx.translate(sx, sy + bob);
    ctx.rotate(player.angle);

    // Water shadow
    ctx.save();
    ctx.translate(4, 6);
    ctx.fillStyle = "rgba(4, 24, 34, 0.35)";
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.quadraticCurveTo(8, 15, -20, 11);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-20, -11);
    ctx.quadraticCurveTo(8, -15, 26, 0);
    ctx.fill();
    ctx.restore();

    // Wooden hull
    ctx.fillStyle = "#8a522a";
    ctx.strokeStyle = "#4d2b13";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(25, 0);
    ctx.quadraticCurveTo(8, 14, -20, 10);
    ctx.lineTo(-23, 0);
    ctx.lineTo(-20, -10);
    ctx.quadraticCurveTo(8, -14, 25, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Deck planking
    ctx.fillStyle = "#c99762";
    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.quadraticCurveTo(5, 10, -17, 7);
    ctx.lineTo(-19, 0);
    ctx.lineTo(-17, -7);
    ctx.quadraticCurveTo(5, -10, 19, 0);
    ctx.closePath();
    ctx.fill();

    // Billowing canvas sail
    ctx.fillStyle = "#fbf4e4";
    ctx.strokeStyle = "#d9cbb0";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(3, -15);
    ctx.quadraticCurveTo(15, 0, 3, 15);
    ctx.quadraticCurveTo(6, 0, 3, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mast cap
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#5c361a";
    ctx.fill();

    // Fluttering crimson pennant
    const flutter = Math.sin(worldTime * 8) * 3;
    ctx.fillStyle = "#d14234";
    ctx.beginPath();
    ctx.moveTo(0, -1.5);
    ctx.lineTo(-13, flutter);
    ctx.lineTo(0, 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawCelebration() {
    for (const p of celebrationParticles) {
      const sx = p.x - camera.x + width / 2;
      const sy = p.y - camera.y + height / 2;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    drawOceanBackground();
    drawBearingLine();
    for (const isl of phase.islands) {
      drawIsland(isl);
    }
    drawTarget();
    drawWake();
    drawShip();
    drawCelebration();
  }

  // Main Loop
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
