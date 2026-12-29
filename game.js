(() => {
  "use strict";

  const canvas = document.getElementById("ocean-canvas");
  const ctx = canvas.getContext("2d");

  const phaseLabelEl = document.getElementById("phase-label");
  const phaseNameEl = document.getElementById("phase-name");
  const hudProgressEl = document.getElementById("hud-progress");
  const hudBearingEl = document.getElementById("hud-bearing");
  const hudTimeEl = document.getElementById("hud-time");
  const azimuthDiffEl = document.getElementById("azimuth-diff");
  const azimuthSlider = document.getElementById("azimuth-slider");
  const btnCcw15 = document.getElementById("btn-ccw-15");
  const btnCcw1 = document.getElementById("btn-ccw-1");
  const btnCw1 = document.getElementById("btn-cw-1");
  const btnCw15 = document.getElementById("btn-cw-15");
  const btnAction = document.getElementById("btn-action");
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

  // Build compass degree ticks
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

  // 4 Phases: multiple floating islands across a blue ocean.
  // Island 0 is visible; subsequent islands are hidden in mist until discovered via azimuth bridge!
  const PHASES = [
    {
      name: "Misty Archipelago",
      islands: [
        { name: "Origin Haven", x: 0.16, y: 0.56, r: 54, seed: 1.1 },
        { name: "Coral Watch", x: 0.44, y: 0.28, r: 50, seed: 2.3 },
        { name: "Emerald Isle", x: 0.72, y: 0.56, r: 52, seed: 3.7 },
        { name: "Hidden Sanctum", x: 0.84, y: 0.26, r: 56, seed: 4.9, isFinal: true },
      ],
    },
    {
      name: "Veiled Atolls",
      islands: [
        { name: "West Quay", x: 0.14, y: 0.34, r: 52, seed: 5.2 },
        { name: "Lantern Cay", x: 0.38, y: 0.64, r: 48, seed: 6.4 },
        { name: "Driftwood Holm", x: 0.64, y: 0.3, r: 50, seed: 7.8 },
        { name: "Hidden Spire", x: 0.86, y: 0.58, r: 56, seed: 8.6, isFinal: true },
      ],
    },
    {
      name: "Sapphire Chain",
      islands: [
        { name: "South Anchorage", x: 0.18, y: 0.66, r: 52, seed: 9.1 },
        { name: "Mist Reef", x: 0.36, y: 0.26, r: 48, seed: 10.5 },
        { name: "Gale Atoll", x: 0.62, y: 0.62, r: 50, seed: 11.2 },
        { name: "Hidden Crown", x: 0.82, y: 0.28, r: 56, seed: 12.9, isFinal: true },
      ],
    },
    {
      name: "Horizon Vault",
      islands: [
        { name: "Beacon Point", x: 0.14, y: 0.52, r: 52, seed: 13.4 },
        { name: "Cloud Key", x: 0.35, y: 0.24, r: 46, seed: 14.8 },
        { name: "Tempest Shoal", x: 0.56, y: 0.66, r: 48, seed: 15.1 },
        { name: "Dawn Isle", x: 0.72, y: 0.26, r: 46, seed: 16.3 },
        { name: "Hidden Citadel", x: 0.88, y: 0.54, r: 56, seed: 17.7, isFinal: true },
      ],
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
  function playTone(freqs, dur = 0.35) {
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
  let islands = [];
  let currentIslandIndex = 0;
  let bridges = []; // { from, to, progress }
  let azimuth = 0;
  let crossing = false;
  let crossingProgress = 0;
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

  for (let i = 0; i < 46; i++) {
    ambientWaves.push({
      rx: Math.random(),
      ry: Math.random(),
      len: 28 + Math.random() * 44,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 0.85,
    });
  }

  function islandPos(isl) {
    const bobX = Math.sin(worldTime * 0.65 + isl.seed) * 6;
    const bobY = Math.cos(worldTime * 0.85 + isl.seed * 1.2) * 5;
    return { x: isl.x * width + bobX, y: isl.y * height + bobY };
  }

  function normalizeDeg(d) {
    return ((Math.round(d) % 360) + 360) % 360;
  }

  function shortestDiff(a, b) {
    return Math.abs(((b - a + 540) % 360) - 180);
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

  function targetBearingDeg() {
    const from = islands[currentIslandIndex];
    const to = islands[currentIslandIndex + 1];
    if (!from || !to) return 0;
    const p1 = islandPos(from);
    const p2 = islandPos(to);
    const rad = Math.atan2(p2.x - p1.x, -(p2.y - p1.y));
    return ((rad * 180) / Math.PI + 360) % 360;
  }

  function loadPhase(index) {
    currentPhaseIndex = index % PHASES.length;
    const def = PHASES[currentPhaseIndex];
    islands = def.islands.map((item, i) => ({
      ...item,
      revealed: i === 0,
    }));
    currentIslandIndex = 0;
    bridges = [];
    azimuth = 0;
    crossing = false;
    crossingProgress = 0;
    phaseComplete = false;
    elapsedTime = 0;
    particles = [];

    phaseLabelEl.textContent = `PHASE ${currentPhaseIndex + 1} OF ${PHASES.length}`;
    phaseNameEl.textContent = def.name;
    overlayEl.classList.add("hidden");
    syncUI();
  }

  function setAzimuth(deg) {
    if (phaseComplete || crossing) return;
    if (!hasInteracted) {
      hasInteracted = true;
      controlsHintEl.classList.add("hidden");
    }
    azimuth = normalizeDeg(deg);
    syncUI();
  }

  function spawnBurst(x, y, color) {
    for (let i = 0; i < 32; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 160;
      particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 4,
        life: 1,
        color,
      });
    }
  }

  function activeBridge() {
    return bridges.find(
      (b) => b.from === currentIslandIndex && b.to === currentIslandIndex + 1
    );
  }

  function triggerAction() {
    if (phaseComplete) {
      loadPhase(currentPhaseIndex + 1);
      return;
    }
    const bridge = activeBridge();
    if (!bridge) {
      const bearing = targetBearingDeg();
      if (shortestDiff(azimuth, bearing) <= ALIGN_TOLERANCE) {
        bridges.push({
          from: currentIslandIndex,
          to: currentIslandIndex + 1,
          progress: 0,
        });
        playTone([440, 554.37, 659.25], 0.3);
        syncUI();
      }
    } else if (bridge.progress >= 1 && !crossing) {
      crossing = true;
      crossingProgress = 0;
      syncUI();
    }
  }

  function syncUI() {
    const discovered = islands.filter((i) => i.revealed).length;
    const bearing = Math.round(targetBearingDeg());
    const diff = Math.round(shortestDiff(azimuth, bearing));
    const aligned = diff <= ALIGN_TOLERANCE;
    const bridge = activeBridge();

    hudProgressEl.textContent = `${discovered} / ${islands.length}`;
    hudBearingEl.textContent = `${String(bearing).padStart(3, "0")}° ${degToCardinal(bearing)}`;
    azimuthSlider.value = String(azimuth);
    azimuthSlider.disabled = Boolean(bridge) || crossing || phaseComplete;

    compassNeedleEl.setAttribute("transform", `translate(100,100) rotate(${azimuth})`);
    compassTargetMarkerEl.setAttribute("transform", `translate(100,100) rotate(${bearing})`);
    compassAzimuthEl.textContent = `${String(azimuth).padStart(3, "0")}° ${degToCardinal(azimuth)}`;
    compassBezelEl.classList.toggle("aligned", aligned && !bridge);

    if (bridge) {
      azimuthDiffEl.textContent = "BRIDGE BUILT";
      azimuthDiffEl.classList.add("aligned");
      btnAction.disabled = bridge.progress < 1 || crossing;
      btnAction.classList.remove("ready");
      btnAction.classList.add("cross");
      btnAction.textContent = crossing ? "Crossing…" : "Cross Bridge →";
    } else {
      azimuthDiffEl.textContent = aligned ? "ALIGNED" : `Δ ${diff}°`;
      azimuthDiffEl.classList.toggle("aligned", aligned);
      btnAction.disabled = !aligned;
      btnAction.classList.toggle("ready", aligned);
      btnAction.classList.remove("cross");
      btnAction.textContent = aligned ? "Build Bridge" : "Align Azimuth";
    }
  }

  // Events
  azimuthSlider.addEventListener("input", () => { ensureAudio(); setAzimuth(Number(azimuthSlider.value)); });
  btnCcw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 15); });
  btnCcw1.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth - 1); });
  btnCw1.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 1); });
  btnCw15.addEventListener("click", () => { ensureAudio(); setAzimuth(azimuth + 15); });
  btnAction.addEventListener("click", () => { ensureAudio(); triggerAction(); });

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      e.preventDefault(); ensureAudio(); setAzimuth(azimuth - (e.shiftKey ? 15 : 3));
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      e.preventDefault(); ensureAudio(); setAzimuth(azimuth + (e.shiftKey ? 15 : 3));
    } else if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault(); ensureAudio(); triggerAction();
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
  function drawOcean() {
    const grad = ctx.createRadialGradient(width * 0.5, height * 0.45, 80, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
    grad.addColorStop(0, "#1c87a2");
    grad.addColorStop(0.55, "#115e78");
    grad.addColorStop(1, "#09354a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(218, 244, 250, 0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < width; x += 120) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
    for (let y = 0; y < height; y += 120) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
    ctx.stroke();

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

  function drawAimLine() {
    if (phaseComplete || activeBridge()) return;
    const from = islands[currentIslandIndex];
    const p1 = islandPos(from);
    const rad = ((azimuth - 90) * Math.PI) / 180;
    const len = Math.max(width, height) * 0.55;
    const aligned = shortestDiff(azimuth, targetBearingDeg()) <= ALIGN_TOLERANCE;

    ctx.save();
    ctx.setLineDash([10, 10]);
    ctx.lineDashOffset = -worldTime * 36;
    ctx.strokeStyle = aligned ? "rgba(109, 245, 200, 0.85)" : "rgba(244, 216, 140, 0.45)";
    ctx.lineWidth = aligned ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p1.x + Math.cos(rad) * len, p1.y + Math.sin(rad) * len);
    ctx.stroke();
    ctx.restore();
  }

  function drawBridges() {
    bridges.forEach((b) => {
      const p1 = islandPos(islands[b.from]);
      const p2 = islandPos(islands[b.to]);
      const bx = p1.x + (p2.x - p1.x) * b.progress;
      const by = p1.y + (p2.y - p1.y) * b.progress;

      ctx.save();
      ctx.shadowColor = "#45f3ff";
      ctx.shadowBlur = 14;
      ctx.strokeStyle = "#45f3ff";
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.strokeStyle = "#eaffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawIslands() {
    islands.forEach((isl, i) => {
      const pos = islandPos(isl);
      const r = isl.r;
      const isNext = i === currentIslandIndex + 1;

      if (!isl.revealed) {
        // Hidden island veiled in soft ocean mist
        const pulse = Math.sin(worldTime * 2 + isl.seed) * 4;
        const g = ctx.createRadialGradient(pos.x, pos.y, r * 0.2, pos.x, pos.y, r + 26 + pulse);
        g.addColorStop(0, "rgba(210, 238, 248, 0.42)");
        g.addColorStop(0.6, "rgba(180, 224, 240, 0.2)");
        g.addColorStop(1, "rgba(180, 224, 240, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 26 + pulse, 0, Math.PI * 2);
        ctx.fill();

        if (isNext) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * 0.72 + pulse * 0.5, 0, Math.PI * 2);
          ctx.setLineDash([6, 6]);
          ctx.strokeStyle = "rgba(109, 245, 200, 0.55)";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.font = "700 13px 'Segoe UI', sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "rgba(235, 252, 255, 0.8)";
          ctx.fillText(isl.isFinal ? "HIDDEN ?" : "?", pos.x, pos.y);
        }
        return;
      }

      // Revealed floating island
      const pulse = Math.sin(worldTime * 2.1 + isl.seed) * 4;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 14 + pulse, 0, Math.PI * 2);
      ctx.fillStyle = isl.isFinal ? "rgba(255, 225, 125, 0.22)" : "rgba(77, 206, 212, 0.2)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pos.x + 6, pos.y + 8, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(4, 24, 34, 0.34)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#e8d2a2";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(pos.x - 1, pos.y - 1, r * 0.78, 0, Math.PI * 2);
      ctx.fillStyle = isl.isFinal ? "#3ea37e" : "#4d8f52";
      ctx.fill();

      for (let k = 0; k < 5; k++) {
        const a = isl.seed + k * 1.25;
        ctx.beginPath();
        ctx.arc(pos.x + Math.cos(a) * r * 0.35, pos.y + Math.sin(a) * r * 0.35, r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = k % 2 === 0 ? "#3c7c44" : "#65ad61";
        ctx.fill();
      }

      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff8e8";
      ctx.fillText(isl.name, pos.x, pos.y + r + 18);
    });
  }

  function drawExplorer() {
    let pos = islandPos(islands[currentIslandIndex]);
    if (crossing) {
      const p1 = islandPos(islands[currentIslandIndex]);
      const p2 = islandPos(islands[currentIslandIndex + 1]);
      pos = {
        x: p1.x + (p2.x - p1.x) * crossingProgress,
        y: p1.y + (p2.y - p1.y) * crossingProgress,
      };
    }

    const bob = crossing ? Math.abs(Math.sin(worldTime * 16)) * 4 : Math.sin(worldTime * 3) * 1.5;
    ctx.save();
    ctx.translate(pos.x, pos.y - bob);
    ctx.fillStyle = "#d14234";
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#ffe17d";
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
    worldTime += dt;

    if (!phaseComplete) {
      elapsedTime += dt;
      hudTimeEl.textContent = formatTime(elapsedTime);
    }

    bridges.forEach((b) => {
      if (b.progress < 1) {
        b.progress = Math.min(1, b.progress + dt * 1.6);
        if (b.progress >= 1) {
          islands[b.to].revealed = true;
          const pos = islandPos(islands[b.to]);
          spawnBurst(pos.x, pos.y, "#6df5c8");
          syncUI();
        }
      }
    });

    if (crossing) {
      crossingProgress = Math.min(1, crossingProgress + dt * 0.95);
      if (crossingProgress >= 1) {
        crossing = false;
        currentIslandIndex += 1;
        const reached = islands[currentIslandIndex];
        if (reached.isFinal) {
          phaseComplete = true;
          const pos = islandPos(reached);
          spawnBurst(pos.x, pos.y, "#ffe17d");
          playTone([523.25, 659.25, 783.99, 1046.5], 0.55);
          const isLast = currentPhaseIndex === PHASES.length - 1;
          overlayKickerEl.textContent = isLast ? "EXPEDITION COMPLETE" : `PHASE ${currentPhaseIndex + 1} COMPLETE`;
          overlayTitleEl.textContent = isLast ? "Master Pathfinder!" : "Hidden Island Reached!";
          overlayTimeEl.textContent = formatTime(elapsedTime);
          overlayBridgesEl.textContent = String(bridges.length);
          btnNextPhase.textContent = isLast ? "Play Again" : "Next Phase";
          setTimeout(() => overlayEl.classList.remove("hidden"), 450);
        }
        syncUI();
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.95; p.vy *= 0.95;
      p.life -= dt * 0.9;
      if (p.life <= 0) particles.splice(i, 1);
    }

    drawOcean();
    drawAimLine();
    drawBridges();
    drawIslands();
    drawExplorer();
    drawParticles();
    requestAnimationFrame(loop);
  }

  loadPhase(0);
  requestAnimationFrame(loop);
})();
