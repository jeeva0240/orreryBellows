(() => {
  "use strict";

  const canvas = document.getElementById("scene-canvas");
  const ctx = canvas.getContext("2d");

  // HUD elements
  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudStatusEl = document.getElementById("hud-status");
  const hudTargetEl = document.getElementById("hud-target");
  const hudTimeEl = document.getElementById("hud-time");
  const scopeAngleEl = document.getElementById("scope-angle");
  const scopeDiffEl = document.getElementById("scope-diff");
  const scopeSlider = document.getElementById("scope-slider");
  const btnDown5 = document.getElementById("btn-down-5");
  const btnDown05 = document.getElementById("btn-down-05");
  const btnUp05 = document.getElementById("btn-up-05");
  const btnUp5 = document.getElementById("btn-up-5");
  const btnAction = document.getElementById("btn-action");
  const controlsHintEl = document.getElementById("controls-hint");

  const overlayEl = document.getElementById("phase-overlay");
  const overlayKickerEl = document.getElementById("overlay-kicker");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlayTimeEl = document.getElementById("overlay-time");
  const overlaySpanEl = document.getElementById("overlay-span");
  const btnNextPhase = document.getElementById("btn-next-phase");
  const btnRestart = document.getElementById("btn-restart");
  const btnSound = document.getElementById("btn-sound");
  const soundWave1 = document.getElementById("sound-wave-1");
  const soundWave2 = document.getElementById("sound-wave-2");

  // Phases: two islands separated by a deep chasm with different vertical offsets
  const PHASES = [
    { name: "Ironwood Chasm", leftY: 0.56, rightY: 0.56, spanLabel: "380 m" },
    { name: "Sunspire Rift", leftY: 0.61, rightY: 0.49, spanLabel: "420 m" },
    { name: "Basalt Gorge", leftY: 0.47, rightY: 0.63, spanLabel: "460 m" },
    { name: "Skyline Abyss", leftY: 0.64, rightY: 0.42, spanLabel: "510 m" },
    { name: "Sovereign Divide", leftY: 0.42, rightY: 0.66, spanLabel: "560 m" },
  ];

  const ALIGN_TOLERANCE = 1.2; // degrees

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

  function playBuildSound() {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.55);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  function playVictoryChime() {
    if (!soundEnabled) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.65);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.7);
    });
  }

  // State
  let currentPhaseIndex = 0;
  let scopeAngle = 0; // degrees, negative = tilting UP
  let bridgeBuilt = false;
  let bridgeProgress = 0; // 0..1 animation
  let crossing = false;
  let playerProgress = 0; // 0..1 along bridge
  let phaseComplete = false;
  let elapsedTime = 0;
  let worldTime = 0;
  let hasInteracted = false;
  let particles = [];
  let mist = [];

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

  function seedMist() {
    mist = [];
    for (let i = 0; i < 24; i++) {
      mist.push({
        x: Math.random(),
        y: 0.72 + Math.random() * 0.28,
        r: 70 + Math.random() * 110,
        speed: 0.006 + Math.random() * 0.012,
      });
    }
  }
  seedMist();

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function getGeometry() {
    const p = PHASES[currentPhaseIndex];
    const leftEdgeX = width * 0.27;
    const rightEdgeX = width * 0.73;
    const leftY = height * p.leftY;
    const rightY = height * p.rightY;
    // Transit scope pivot on left island edge
    const scopeX = leftEdgeX - 24;
    const scopeY = leftY - 22;
    // Receiving prism pedestal on right island edge
    const prismX = rightEdgeX + 24;
    const prismY = rightY - 22;
    // Angle in degrees where positive = aiming UP (inverted screen Y)
    const targetAngle =
      (Math.atan2(-(prismY - scopeY), prismX - scopeX) * 180) / Math.PI;
    return { leftEdgeX, rightEdgeX, leftY, rightY, scopeX, scopeY, prismX, prismY, targetAngle };
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    const p = PHASES[currentPhaseIndex];
    scopeAngle = currentPhaseIndex === 0 ? 12 : -14 + (currentPhaseIndex % 2) * 28;
    bridgeBuilt = false;
    bridgeProgress = 0;
    crossing = false;
    playerProgress = 0;
    phaseComplete = false;
    elapsedTime = 0;
    particles = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = p.name;
    overlayEl.classList.add("hidden");
    syncUI();
  }

  function setScopeAngle(deg) {
    if (bridgeBuilt || phaseComplete) return;
    if (!hasInteracted) {
      hasInteracted = true;
      controlsHintEl.classList.add("hidden");
    }
    scopeAngle = Math.max(-28, Math.min(28, Math.round(deg * 2) / 2));
    syncUI();
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 170;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 4,
        life: 1,
        color,
      });
    }
  }

  function triggerAction() {
    if (phaseComplete) {
      loadPhase(currentPhaseIndex + 1);
      return;
    }
    const geo = getGeometry();
    const diff = Math.abs(scopeAngle - geo.targetAngle);
    if (!bridgeBuilt && diff <= ALIGN_TOLERANCE) {
      bridgeBuilt = true;
      scopeAngle = geo.targetAngle;
      playBuildSound();
      spawnBurst(geo.prismX, geo.prismY, "#45f3ff");
      syncUI();
    } else if (bridgeBuilt && bridgeProgress >= 0.99 && !crossing) {
      crossing = true;
      syncUI();
    }
  }

  function syncUI() {
    const geo = getGeometry();
    const diff = Math.abs(scopeAngle - geo.targetAngle);
    const aligned = diff <= ALIGN_TOLERANCE;

    scopeSlider.value = String(scopeAngle);
    scopeSlider.disabled = bridgeBuilt;
    scopeAngleEl.textContent = `${scopeAngle >= 0 ? "+" : ""}${scopeAngle.toFixed(1)}°`;
    hudTargetEl.textContent = `${geo.targetAngle >= 0 ? "+" : ""}${geo.targetAngle.toFixed(1)}°`;

    if (bridgeBuilt) {
      scopeDiffEl.textContent = "LOCKED";
      scopeDiffEl.classList.add("aligned");
      hudStatusEl.textContent = crossing ? "CROSSING" : "BRIDGE READY";
      btnAction.disabled = crossing;
      btnAction.classList.remove("ready");
      btnAction.classList.add("cross");
      btnAction.textContent = crossing ? "Crossing…" : "Cross Bridge →";
    } else {
      scopeDiffEl.textContent = aligned ? "ALIGNED" : `Δ ${diff.toFixed(1)}°`;
      scopeDiffEl.classList.toggle("aligned", aligned);
      hudStatusEl.textContent = aligned ? "READY TO BUILD" : "AIM SCOPE";
      btnAction.disabled = !aligned;
      btnAction.classList.toggle("ready", aligned);
      btnAction.classList.remove("cross");
      btnAction.textContent = aligned ? "Build Laser Bridge" : "Align Scope";
    }
  }

  // Events
  scopeSlider.addEventListener("input", () => {
    ensureAudio();
    setScopeAngle(Number(scopeSlider.value));
  });
  btnDown5.addEventListener("click", () => { ensureAudio(); setScopeAngle(scopeAngle - 5); });
  btnDown05.addEventListener("click", () => { ensureAudio(); setScopeAngle(scopeAngle - 0.5); });
  btnUp05.addEventListener("click", () => { ensureAudio(); setScopeAngle(scopeAngle + 0.5); });
  btnUp5.addEventListener("click", () => { ensureAudio(); setScopeAngle(scopeAngle + 5); });
  btnAction.addEventListener("click", () => { ensureAudio(); triggerAction(); });

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW") {
      e.preventDefault();
      ensureAudio();
      setScopeAngle(scopeAngle + (e.shiftKey ? 5 : 0.5));
    } else if (e.code === "ArrowDown" || e.code === "KeyS") {
      e.preventDefault();
      ensureAudio();
      setScopeAngle(scopeAngle - (e.shiftKey ? 5 : 0.5));
    } else if (e.code === "ArrowRight" || e.code === "KeyD" || e.code === "Enter" || e.code === "Space") {
      e.preventDefault();
      ensureAudio();
      triggerAction();
    } else if (e.code === "KeyR" && !phaseComplete) {
      loadPhase(currentPhaseIndex);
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
  function drawSkyAndChasm() {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#10324a");
    sky.addColorStop(0.45, "#19506e");
    sky.addColorStop(0.75, "#0d2838");
    sky.addColorStop(1, "#040c14");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Subtle stars near top
    ctx.fillStyle = "rgba(255, 248, 224, 0.35)";
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 197) % 1000) / 1000 * width;
      const sy = ((i * 89) % 340) / 1000 * height;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3 === 0 ? 1.8 : 1.1), 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant mountain silhouettes behind chasm
    ctx.fillStyle = "rgba(7, 25, 38, 0.65)";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.65);
    ctx.lineTo(width * 0.18, height * 0.5);
    ctx.lineTo(width * 0.36, height * 0.62);
    ctx.lineTo(width * 0.52, height * 0.44);
    ctx.lineTo(width * 0.68, height * 0.6);
    ctx.lineTo(width * 0.86, height * 0.48);
    ctx.lineTo(width, height * 0.64);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
  }

  function drawMist() {
    for (const m of mist) {
      m.x += m.speed * 0.016;
      if (m.x > 1.2) m.x = -0.2;
      const mx = m.x * width;
      const my = m.y * height;
      const g = ctx.createRadialGradient(mx, my, 10, mx, my, m.r);
      g.addColorStop(0, "rgba(130, 210, 230, 0.12)");
      g.addColorStop(1, "rgba(130, 210, 230, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawIslands(geo) {
    // Left Origin Island
    ctx.fillStyle = "#2b424d";
    ctx.beginPath();
    ctx.moveTo(0, geo.leftY);
    ctx.lineTo(geo.leftEdgeX, geo.leftY);
    ctx.lineTo(geo.leftEdgeX - 38, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Lush grass top on left island
    ctx.fillStyle = "#4c8e54";
    ctx.fillRect(0, geo.leftY - 8, geo.leftEdgeX + 2, 18);
    ctx.fillStyle = "#6ab46b";
    ctx.fillRect(0, geo.leftY - 8, geo.leftEdgeX + 2, 6);

    // Right Destination Island
    ctx.fillStyle = "#2b424d";
    ctx.beginPath();
    ctx.moveTo(geo.rightEdgeX, geo.rightY);
    ctx.lineTo(width, geo.rightY);
    ctx.lineTo(width, height);
    ctx.lineTo(geo.rightEdgeX + 38, height);
    ctx.closePath();
    ctx.fill();

    // Lush grass top on right island
    ctx.fillStyle = "#4c8e54";
    ctx.fillRect(geo.rightEdgeX - 2, geo.rightY - 8, width - geo.rightEdgeX + 2, 18);
    ctx.fillStyle = "#6ab46b";
    ctx.fillRect(geo.rightEdgeX - 2, geo.rightY - 8, width - geo.rightEdgeX + 2, 6);
  }

  function drawScopeAndPrism(geo) {
    // Origin Transit Scope tripod
    ctx.strokeStyle = "#b98a3b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(geo.scopeX - 10, geo.leftY - 6);
    ctx.lineTo(geo.scopeX, geo.scopeY);
    ctx.lineTo(geo.scopeX + 10, geo.leftY - 6);
    ctx.stroke();

    // Rotating scope barrel
    const rad = (-scopeAngle * Math.PI) / 180;
    ctx.save();
    ctx.translate(geo.scopeX, geo.scopeY);
    ctx.rotate(rad);
    ctx.fillStyle = "#f4d88c";
    ctx.strokeStyle = "#5c3f14";
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -6, 30, 12);
    ctx.strokeRect(-10, -6, 30, 12);
    ctx.fillStyle = "#45f3ff";
    ctx.fillRect(18, -4, 4, 8);
    ctx.restore();

    // Destination Receiving Prism Pedestal
    ctx.fillStyle = "#8a7c66";
    ctx.fillRect(geo.prismX - 9, geo.prismY, 18, geo.rightY - geo.prismY - 6);

    const aligned = Math.abs(scopeAngle - geo.targetAngle) <= ALIGN_TOLERANCE || bridgeBuilt;
    const pulse = 0.7 + Math.sin(worldTime * 4) * 0.3;
    ctx.beginPath();
    ctx.arc(geo.prismX, geo.prismY, aligned ? 18 : 13, 0, Math.PI * 2);
    ctx.fillStyle = aligned ? `rgba(109, 245, 200, ${0.32 * pulse})` : "rgba(244, 216, 140, 0.2)";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(geo.prismX, geo.prismY - 12);
    ctx.lineTo(geo.prismX + 10, geo.prismY);
    ctx.lineTo(geo.prismX, geo.prismY + 12);
    ctx.lineTo(geo.prismX - 10, geo.prismY);
    ctx.closePath();
    ctx.fillStyle = aligned ? "#6df5c8" : "#ffe17d";
    ctx.strokeStyle = "#0e3d35";
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
  }

  function drawLaserAndBridge(geo) {
    if (!bridgeBuilt) {
      // Live aiming sightline laser from transit scope
      const rad = (-scopeAngle * Math.PI) / 180;
      const len = width * 0.85;
      const ex = geo.scopeX + Math.cos(rad) * len;
      const ey = geo.scopeY + Math.sin(rad) * len;
      const aligned = Math.abs(scopeAngle - geo.targetAngle) <= ALIGN_TOLERANCE;

      ctx.save();
      ctx.strokeStyle = aligned ? "rgba(109, 245, 200, 0.9)" : "rgba(69, 243, 255, 0.55)";
      ctx.lineWidth = aligned ? 3.5 : 2;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = -worldTime * 45;
      ctx.beginPath();
      ctx.moveTo(geo.scopeX, geo.scopeY);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
    } else {
      // Constructed straight laser bridge spanning island to island
      const bx = geo.leftEdgeX + (geo.rightEdgeX - geo.leftEdgeX) * bridgeProgress;
      const by = geo.leftY + (geo.rightY - geo.leftY) * bridgeProgress;

      ctx.save();
      ctx.shadowColor = "#45f3ff";
      ctx.shadowBlur = 18;
      ctx.strokeStyle = "#45f3ff";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(geo.leftEdgeX - 8, geo.leftY - 4);
      ctx.lineTo(bx + 8, by - 4);
      ctx.stroke();

      ctx.strokeStyle = "#eaffff";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(geo.leftEdgeX - 8, geo.leftY - 4);
      ctx.lineTo(bx + 8, by - 4);
      ctx.stroke();
      ctx.restore();

      // Subtle guide rail along laser bridge
      ctx.strokeStyle = "rgba(109, 245, 200, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(geo.scopeX, geo.scopeY);
      ctx.lineTo(geo.prismX, geo.prismY);
      ctx.stroke();
    }
  }

  function drawPlayer(geo) {
    let px = geo.leftEdgeX - 66;
    let py = geo.leftY - 8;
    if (crossing || phaseComplete) {
      const startX = geo.leftEdgeX - 66;
      const endX = geo.rightEdgeX + 66;
      if (playerProgress < 0.14) {
        const t = playerProgress / 0.14;
        px = startX + (geo.leftEdgeX - startX) * t;
        py = geo.leftY - 8;
      } else if (playerProgress < 0.86) {
        const t = (playerProgress - 0.14) / 0.72;
        px = geo.leftEdgeX + (geo.rightEdgeX - geo.leftEdgeX) * t;
        py = geo.leftY + (geo.rightY - geo.leftY) * t - 8;
      } else {
        const t = (playerProgress - 0.86) / 0.14;
        px = geo.rightEdgeX + (endX - geo.rightEdgeX) * t;
        py = geo.rightY - 8;
      }
    }

    const bob = crossing && !phaseComplete ? Math.abs(Math.sin(worldTime * 14)) * 5 : 0;

    // Explorer figure
    ctx.save();
    ctx.translate(px, py - bob);
    // Cloak/body
    ctx.fillStyle = "#d14234";
    ctx.beginPath();
    ctx.roundRect(-8, -24, 16, 22, 6);
    ctx.fill();
    // Head
    ctx.fillStyle = "#f9e3c2";
    ctx.beginPath();
    ctx.arc(0, -31, 7.5, 0, Math.PI * 2);
    ctx.fill();
    // Explorer helmet
    ctx.fillStyle = "#f4d88c";
    ctx.beginPath();
    ctx.arc(0, -33, 8, Math.PI, 0);
    ctx.fill();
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
    worldTime += dt;

    if (!phaseComplete) {
      elapsedTime += dt;
      hudTimeEl.textContent = formatTime(elapsedTime);
    }

    if (bridgeBuilt && bridgeProgress < 1) {
      bridgeProgress = Math.min(1, bridgeProgress + dt * 1.8);
      if (bridgeProgress >= 1) syncUI();
    }

    if (crossing && !phaseComplete) {
      playerProgress = Math.min(1, playerProgress + dt * 0.48);
      if (playerProgress >= 1) {
        phaseComplete = true;
        crossing = false;
        const geo = getGeometry();
        spawnBurst(geo.rightEdgeX + 66, geo.rightY - 24, "#6df5c8");
        playVictoryChime();
        const isLast = currentPhaseIndex === PHASES.length - 1;
        overlayKickerEl.textContent = isLast
          ? "ALL CHASMS CROSSED"
          : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
        overlayTitleEl.textContent = isLast ? "Master Engineer!" : "Chasm Crossed!";
        overlayTimeEl.textContent = formatTime(elapsedTime);
        overlaySpanEl.textContent = PHASES[currentPhaseIndex].spanLabel;
        btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
        setTimeout(() => overlayEl.classList.remove("hidden"), 450);
      }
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

    const geo = getGeometry();
    drawSkyAndChasm();
    drawMist();
    drawLaserAndBridge(geo);
    drawIslands(geo);
    drawScopeAndPrism(geo);
    drawPlayer(geo);
    drawParticles();

    requestAnimationFrame(loop);
  }

  loadPhase(0);
  requestAnimationFrame(loop);
})();
