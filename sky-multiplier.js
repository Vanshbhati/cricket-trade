(() => {
  const DEMO_BAL_KEY = "w2e_demo_bal";
  const TEST_DEFAULT_BAL = 1000;
  const PIPE_W = 38;
  const DOCK_H = 116;
  const GROUND_OFFSET = 116;
  const FIXED_STEP = 1 / 60;

  let skyRaf = null;
  let lastTs = 0;
  let accumulator = 0;
  let skyState = null;
  let overlayEl = null;
  let canvasEl = null;
  let balEl = null;
  let scoreEl = null;
  let halfBtn = null;
  let allBtn = null;

  // Web Audio synthesizer: loud continuous helicopter rotor + crash SFX
  let audioCtx = null;
  let rotorOsc = null;
  let rotorSubOsc = null;
  let rotorNoise = null;
  let rotorChopOsc = null;
  let rotorChopGain = null;
  let rotorFilter = null;
  let rotorGain = null;
  let rotorActive = false;

  function ensureAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function createNoiseBuffer(ctx, seconds = 1.5) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function startRotorSound() {
    const ctx = ensureAudio();
    if (!ctx) return;

    if (rotorActive && rotorGain) {
      rotorGain.gain.setTargetAtTime(0.24, ctx.currentTime, 0.04);
      return;
    }

    stopRotorSound();

    const now = ctx.currentTime;

    rotorFilter = ctx.createBiquadFilter();
    rotorFilter.type = "lowpass";
    rotorFilter.frequency.setValueAtTime(520, now);
    rotorFilter.Q.setValueAtTime(1.8, now);

    rotorGain = ctx.createGain();
    rotorGain.gain.setValueAtTime(0.01, now);
    rotorGain.gain.setTargetAtTime(0.24, now, 0.05);

    // Chop-chop blade modulation
    rotorChopOsc = ctx.createOscillator();
    rotorChopOsc.type = "sine";
    rotorChopOsc.frequency.setValueAtTime(13.5, now);

    rotorChopGain = ctx.createGain();
    rotorChopGain.gain.setValueAtTime(0.11, now);
    rotorChopOsc.connect(rotorChopGain);
    rotorChopGain.connect(rotorGain.gain);

    rotorOsc = ctx.createOscillator();
    rotorOsc.type = "sawtooth";
    rotorOsc.frequency.setValueAtTime(56, now);

    rotorSubOsc = ctx.createOscillator();
    rotorSubOsc.type = "square";
    rotorSubOsc.frequency.setValueAtTime(112, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.35, now);

    rotorNoise = ctx.createBufferSource();
    rotorNoise.buffer = createNoiseBuffer(ctx, 2.0);
    rotorNoise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.setValueAtTime(340, now);
    noiseFilter.Q.setValueAtTime(0.7, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.45, now);

    rotorOsc.connect(rotorFilter);
    rotorSubOsc.connect(subGain);
    subGain.connect(rotorFilter);

    rotorNoise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(rotorFilter);

    rotorFilter.connect(rotorGain);
    rotorGain.connect(ctx.destination);

    rotorOsc.start(now);
    rotorSubOsc.start(now);
    rotorNoise.start(now);
    rotorChopOsc.start(now);
    rotorActive = true;
  }

  function updateRotorSound(speedRatio, vy) {
    if (!rotorActive || !audioCtx || !rotorOsc || !rotorSubOsc || !rotorFilter || !rotorChopOsc) return;
    const now = audioCtx.currentTime;
    const liftBoost = Math.max(0, -vy) * 3.2;
    const baseHz = Math.min(130, 54 + (speedRatio - 1) * 16 + liftBoost);
    rotorOsc.frequency.setTargetAtTime(baseHz, now, 0.06);
    rotorSubOsc.frequency.setTargetAtTime(baseHz * 2, now, 0.06);
    rotorChopOsc.frequency.setTargetAtTime(Math.min(26, 13.5 + (speedRatio - 1) * 3.5), now, 0.08);
    rotorFilter.frequency.setTargetAtTime(Math.min(920, 480 + liftBoost * 42), now, 0.06);
  }

  function stopRotorSound() {
    rotorActive = false;
    const ctx = audioCtx;
    const g = rotorGain;
    const o1 = rotorOsc;
    const o2 = rotorSubOsc;
    const n = rotorNoise;
    const c = rotorChopOsc;

    rotorOsc = null;
    rotorSubOsc = null;
    rotorNoise = null;
    rotorChopOsc = null;
    rotorChopGain = null;
    rotorFilter = null;
    rotorGain = null;

    if (ctx && g) {
      try {
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
      } catch (_) {}
    }
    setTimeout(() => {
      try { if (o1) o1.stop(); } catch (_) {}
      try { if (o2) o2.stop(); } catch (_) {}
      try { if (n) n.stop(); } catch (_) {}
      try { if (c) c.stop(); } catch (_) {}
    }, 90);
  }

  function playCrashSound() {
    stopRotorSound();
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(175, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.36);
    thudGain.gain.setValueAtTime(0.45, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.42);

    const duration = 0.36;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.1));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.setValueAtTime(840, now);
    bandpass.Q.setValueAtTime(0.8, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.38, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
  }

  function readBalance() {
    const pill = document.getElementById("balPill");
    if (pill && pill.offsetParent !== null) {
      const num = Number(String(pill.textContent || "").replace(/[^\d.]/g, ""));
      if (!Number.isNaN(num) && num > 0) return Math.floor(num);
    }
    const saved = Number(localStorage.getItem(DEMO_BAL_KEY) || 0);
    if (saved <= 0) {
      localStorage.setItem(DEMO_BAL_KEY, String(TEST_DEFAULT_BAL));
      return TEST_DEFAULT_BAL;
    }
    return Math.floor(saved);
  }

  function writeBalance(val) {
    const clean = Math.max(0, Math.floor(val));
    localStorage.setItem(DEMO_BAL_KEY, String(clean));
    const pill = document.getElementById("balPill");
    if (pill) pill.textContent = `Bal: ${clean}`;
    if (balEl) balEl.textContent = `BAL ${clean}`;
  }

  function ensureOverlay() {
    if (overlayEl) return;

    overlayEl = document.createElement("div");
    overlayEl.id = "skyFullscreen";
    overlayEl.style.cssText = [
      "position:fixed;inset:0;z-index:999;display:none;",
      "background:#35a9ba;overflow:hidden;touch-action:none;user-select:none;"
    ].join("");

    overlayEl.innerHTML = `
      <canvas id="skyCanvas" style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;"></canvas>

      <div style="position:absolute;top:14px;left:14px;right:14px;z-index:10;display:flex;align-items:flex-start;justify-content:space-between;pointer-events:none;">
        <button id="skyExitBtn" type="button" style="pointer-events:auto;background:linear-gradient(180deg,#ef4444,#b91c1c);color:#ffffff;border:2px solid #0c0f15;border-radius:12px;padding:9px 16px;font-weight:900;font-size:12.5px;letter-spacing:0.8px;box-shadow:0 4px 0 rgba(0,0,0,0.28);cursor:pointer;">EXIT</button>

        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
          <div id="skyBalHud" style="background:#0c0f15;color:#f5d388;border:2px solid #dca943;border-radius:12px;padding:7px 14px;font-weight:900;font-size:13px;letter-spacing:0.6px;font-variant-numeric:tabular-nums;">BAL 1000</div>
          <div id="skyScoreHud" style="background:rgba(12,15,21,0.82);color:#ffffff;border:2px solid rgba(255,255,255,0.28);border-radius:10px;padding:5px 12px;font-weight:800;font-size:13px;letter-spacing:0.6px;font-variant-numeric:tabular-nums;">SCORE 0</div>
        </div>
      </div>

      <div style="position:absolute;left:0;right:0;bottom:0;height:${DOCK_H}px;z-index:10;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:9px 10px 11px;background:#0c0f15;border-top:2px solid rgba(245,211,136,0.45);">
        <button id="skyHalfBetBtn" type="button" style="width:100%;height:100%;border-radius:15px;border:2px solid #fde68a;background:linear-gradient(180deg,#fbbf24,#b45309);color:#0c0f15;font-weight:900;font-size:17.5px;letter-spacing:1px;box-shadow:0 5px 0 rgba(120,53,15,0.55);cursor:pointer;">HALF BET</button>
        <button id="skyAllInBtn" type="button" style="width:100%;height:100%;border-radius:15px;border:2px solid #fecaca;background:linear-gradient(180deg,#f43f5e,#881337);color:#ffffff;font-weight:900;font-size:17.5px;letter-spacing:1px;box-shadow:0 5px 0 rgba(136,19,55,0.55);cursor:pointer;">ALL IN</button>
      </div>
    `;

    document.body.appendChild(overlayEl);
    canvasEl = overlayEl.querySelector("#skyCanvas");
    balEl = overlayEl.querySelector("#skyBalHud");
    scoreEl = overlayEl.querySelector("#skyScoreHud");
    halfBtn = overlayEl.querySelector("#skyHalfBetBtn");
    allBtn = overlayEl.querySelector("#skyAllInBtn");

    overlayEl.querySelector("#skyExitBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      closeSkyGame();
    });

    halfBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      startTestRound("half");
    });

    allBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      startTestRound("all");
    });

    canvasEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      liftHeli();
    });

    window.addEventListener("keydown", (e) => {
      if (overlayEl && overlayEl.style.display === "block" && e.code === "Space") {
        e.preventDefault();
        liftHeli();
      }
    });

    window.addEventListener("resize", resizeCanvas);
  }

  function resizeCanvas() {
    if (!canvasEl || !overlayEl || overlayEl.style.display === "none") return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvasEl.width = Math.floor(w * dpr);
    canvasEl.height = Math.floor(h * dpr);
    const ctx = canvasEl.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setScrollLock(locked) {
    if (typeof window.setBgScrollLock === "function") {
      window.setBgScrollLock(locked);
      return;
    }
    document.documentElement.style.overflow = locked ? "hidden" : "";
    document.body.style.overflow = locked ? "hidden" : "";
  }

  function startTestRound(mode) {
    if (!skyState) return;
    ensureAudio();
    if (skyState.over) {
      openSkyGame(true);
      return;
    }
    skyState.bet = mode === "half" ? Math.max(100, Math.floor(skyState.balance / 2)) : Math.max(100, skyState.balance);
    skyState.running = true;
    skyState.vy = -4.1;
    startRotorSound();
  }

  function spawnDebris(x, y) {
    return [
      { x: x - 4, y: y - 14, vx: -4.2, vy: -5.2, rot: -0.2, vr: -0.25, len: 22, color: "#15803d" },
      { x: x + 6, y: y - 12, vx: 3.6, vy: -4.5, rot: 0.3, vr: 0.22, len: 18, color: "#facc15" },
      { x: x - 14, y: y + 2, vx: -2.8, vy: -3.1, rot: 0.4, vr: 0.16, len: 12, color: "#f59e0b" }
    ];
  }

  function openSkyGame(autoStart = true) {
    ensureOverlay();
    if (skyRaf) cancelAnimationFrame(skyRaf);
    skyRaf = null;
    lastTs = 0;
    accumulator = 0;

    overlayEl.style.display = "block";
    setScrollLock(true);
    resizeCanvas();

    const w = window.innerWidth;
    const h = window.innerHeight;
    const groundY = h - GROUND_OFFSET;
    const bal = readBalance();
    writeBalance(bal);

    skyState = {
      running: autoStart,
      over: false,
      balance: bal,
      bet: 0,
      scoreFloat: 0,
      score: 0,
      heliX: Math.min(110, w * 0.25),
      heliY: groundY * 0.46,
      vy: autoStart ? -2.0 : 0,
      rotorPhase: 0,
      debris: [],
      pipes: [],
      spawnDist: 0,
      baseSpeed: 2.75,
      speed: 2.75,
      farBgOffset: 0,
      bgOffset: 0,
      cloudOffset: 0,
      groundOffset: 0
    };

    balEl.textContent = `BAL ${bal}`;
    scoreEl.textContent = "SCORE 0";
    if (autoStart) startRotorSound();
    skyRaf = requestAnimationFrame(drawSky);
  }

  function closeSkyGame() {
    stopRotorSound();
    if (skyRaf) cancelAnimationFrame(skyRaf);
    skyRaf = null;
    if (overlayEl) overlayEl.style.display = "none";
    setScrollLock(false);
  }

  function liftHeli() {
    if (!skyState) return;
    ensureAudio();
    if (skyState.over) {
      openSkyGame(true);
      return;
    }
    if (!skyState.running) skyState.running = true;
    startRotorSound();
    skyState.vy = Math.max(-6.6, skyState.vy * 0.4 - 4.2);
  }

  function triggerCrash() {
    const s = skyState;
    if (!s || s.over) return;
    s.over = true;
    s.debris = spawnDebris(s.heliX, s.heliY);
    playCrashSound();
  }

  function heliHitPipe(y, r, topH, gap) {
    return (y - r < topH) || (y + r > topH + gap);
  }

  function stepSky(w, h) {
    const s = skyState;
    const groundY = h - GROUND_OFFSET;
    const scrollSpeed = s.over ? 0 : (s.running ? s.speed : 0.9);

    s.cloudOffset = (s.cloudOffset + scrollSpeed * 0.16) % 260;
    s.farBgOffset = (s.farBgOffset + scrollSpeed * 0.18) % 280;
    s.bgOffset = (s.bgOffset + scrollSpeed * 0.36) % 300;
    s.groundOffset = (s.groundOffset + scrollSpeed) % 36;
    s.rotorPhase += s.over ? 0.12 : 0.66;

    if (s.over) {
      for (const d of s.debris) {
        d.vy += 0.32;
        d.x += d.vx;
        d.y += d.vy;
        d.rot += d.vr;
        if (d.y > groundY - 4) {
          d.y = groundY - 4;
          d.vy *= -0.3;
          d.vx *= 0.72;
        }
      }
      if (s.heliY + 14 < groundY) {
        s.vy = Math.min(8.5, s.vy + 0.36);
        s.heliY = Math.min(groundY - 14, s.heliY + s.vy);
      }
      return;
    }

    if (!s.running) return;

    s.vy += 0.21;
    s.vy *= 0.988;
    s.vy = Math.max(-7.0, Math.min(6.4, s.vy));
    s.heliY += s.vy;

    const tier = Math.floor(s.score / 3000);
    const tierStart = tier * 3000;
    const progressInTier = Math.min(1, (s.score - tierStart) / 600);
    const prevMult = Math.pow(2, Math.max(0, tier - 1));
    const currMult = Math.pow(2, tier);
    const mult = tier === 0 ? 1 : prevMult + (currMult - prevMult) * progressInTier;
    const targetSpeed = Math.min(20, s.baseSpeed * mult);
    s.speed += (targetSpeed - s.speed) * 0.035;

    updateRotorSound(s.speed / s.baseSpeed, s.vy);

    s.scoreFloat += 1.9 * (s.speed / s.baseSpeed);
    const nextScore = Math.floor(s.scoreFloat);
    if (nextScore !== s.score) {
      s.score = nextScore;
      scoreEl.textContent = `SCORE ${s.score}`;
    }

    const gap = Math.max(152, Math.min(196, groundY * 0.33));
    const pipeSpacing = Math.max(250, 228 + s.speed * 13);

    s.spawnDist += s.speed;
    if (s.spawnDist >= pipeSpacing) {
      s.spawnDist = 0;
      const topH = 56 + Math.random() * Math.max(70, groundY - gap - 132);
      s.pipes.push({ x: w + 20, topH, gap, passed: false });
    }

    const r = 13;
    for (const p of s.pipes) {
      p.x -= s.speed;
      if (!p.passed && p.x + PIPE_W < s.heliX) {
        p.passed = true;
        s.scoreFloat += 35;
        s.score = Math.floor(s.scoreFloat);
        scoreEl.textContent = `SCORE ${s.score}`;
      }
      const inX = s.heliX + r + 8 > p.x && s.heliX - r - 10 < p.x + PIPE_W;
      if (inX && heliHitPipe(s.heliY, r, p.topH, p.gap)) {
        triggerCrash();
        return;
      }
    }
    s.pipes = s.pipes.filter((p) => p.x > -100);

    if (s.heliY + r >= groundY || s.heliY - r <= 0) {
      triggerCrash();
    }
  }

  function drawPixelClouds(ctx, w, offset) {
    ctx.fillStyle = "rgba(241, 252, 250, 0.94)";
    for (let x = -offset; x < w + 280; x += 260) {
      ctx.beginPath();
      ctx.arc(x + 34, 96, 18, 0, Math.PI * 2);
      ctx.arc(x + 58, 86, 24, 0, Math.PI * 2);
      ctx.arc(x + 86, 94, 19, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x + 174, 146, 15, 0, Math.PI * 2);
      ctx.arc(x + 196, 138, 20, 0, Math.PI * 2);
      ctx.arc(x + 218, 146, 15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCitySilhouette(ctx, w, groundY, farOffset, nearOffset) {
    ctx.fillStyle = "#6cc7d4";
    for (let base = -farOffset; base < w + 300; base += 280) {
      const farTowers = [
        { dx: 0, bw: 46, bh: 102 },
        { dx: 54, bw: 38, bh: 126 },
        { dx: 102, bw: 56, bh: 92 },
        { dx: 168, bw: 44, bh: 118 },
        { dx: 222, bw: 50, bh: 98 }
      ];
      for (const b of farTowers) {
        ctx.fillRect(base + b.dx, groundY - b.bh - 6, b.bw, b.bh);
      }
    }

    for (let base = -nearOffset; base < w + 320; base += 300) {
      const buildings = [
        { dx: 0, bw: 50, bh: 82, tone: "#d8f5f2", trim: "#58b0bd", spire: true },
        { dx: 56, bw: 42, bh: 108, tone: "#c7ece9", trim: "#469ca9", spire: false },
        { dx: 104, bw: 58, bh: 76, tone: "#e4f8f6", trim: "#62b7c4", spire: false },
        { dx: 168, bw: 46, bh: 98, tone: "#cdeef0", trim: "#4a9eab", spire: true },
        { dx: 220, bw: 66, bh: 86, tone: "#d9f5f2", trim: "#58b0bd", spire: false }
      ];
      for (const b of buildings) {
        const bx = base + b.dx;
        const by = groundY - b.bh - 6;

        ctx.fillStyle = b.tone;
        ctx.fillRect(bx, by, b.bw, b.bh);

        ctx.fillStyle = b.trim;
        ctx.fillRect(bx + 6, by - 6, b.bw - 12, 6);
        if (b.spire) {
          ctx.fillRect(bx + b.bw * 0.5 - 1.5, by - 20, 3, 14);
        }

        ctx.strokeStyle = b.trim;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(bx, by, b.bw, b.bh);

        for (let wy = by + 9; wy < groundY - 18; wy += 13) {
          for (let wx = bx + 7; wx < bx + b.bw - 10; wx += 11) {
            ctx.fillStyle = ((wx + wy) % 5 === 0) ? "#fef08a" : "#8bd2dc";
            ctx.fillRect(wx, wy, 5.5, 7);
          }
        }
      }
    }
  }

  function drawGround(ctx, w, h, groundY, offset) {
    const bottomDockTop = h - DOCK_H;

    ctx.fillStyle = "#56b326";
    ctx.fillRect(0, groundY - 2, w, 10);

    ctx.fillStyle = "#8ce043";
    for (let x = -offset; x < w + 36; x += 36) {
      ctx.fillRect(x, groundY - 2, 20, 4);
    }

    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY - 2);
    ctx.lineTo(w, groundY - 2);
    ctx.moveTo(0, groundY + 8);
    ctx.lineTo(w, groundY + 8);
    ctx.stroke();

    if (bottomDockTop > groundY + 8) {
      ctx.fillStyle = "#b88a50";
      ctx.fillRect(0, groundY + 8, w, bottomDockTop - (groundY + 8));
    }
  }

  // Plain, clean pipe without rivets or gold stripes
  function drawPipe(ctx, x, y, w, h, isTop) {
    if (h <= 0) return;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, "#5c8822");
    grad.addColorStop(0.26, "#9bd644");
    grad.addColorStop(0.55, "#d7ef86");
    grad.addColorStop(0.82, "#78b531");
    grad.addColorStop(1, "#456b17");

    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(x, y, w, h);

    const capH = 18;
    const capX = x - 4;
    const capW = w + 8;
    const capY = isTop ? y + h - capH : y;
    const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
    capGrad.addColorStop(0, "#4f771c");
    capGrad.addColorStop(0.28, "#a6e04b");
    capGrad.addColorStop(0.58, "#e4f6a1");
    capGrad.addColorStop(0.84, "#6aa829");
    capGrad.addColorStop(1, "#3c5e13");

    ctx.fillStyle = capGrad;
    ctx.fillRect(capX, capY, capW, capH);
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(capX, capY, capW, capH);
  }

  function drawCartoonHelicopter(ctx, s) {
    const tilt = s.over ? 0.45 : Math.max(-0.24, Math.min(0.32, s.vy * 0.04));
    ctx.save();
    ctx.translate(s.heliX, s.heliY);
    ctx.rotate(tilt);

    const tailGrad = ctx.createLinearGradient(-32, -5, -10, 5);
    tailGrad.addColorStop(0, "#15803d");
    tailGrad.addColorStop(1, "#facc15");
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(-10, -3);
    ctx.lineTo(-32, -6);
    ctx.lineTo(-32, 3);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(-28, -5);
    ctx.lineTo(-35, -13);
    ctx.lineTo(-30, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(-32, -2);
    ctx.rotate(s.rotorPhase * 1.5);
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(-1.6, -9, 3.2, 18);
    ctx.restore();

    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, 15);
    ctx.lineTo(18, 15);
    ctx.moveTo(-6, 10);
    ctx.lineTo(-6, 15);
    ctx.moveTo(10, 10);
    ctx.lineTo(10, 15);
    ctx.stroke();

    const bodyGrad = ctx.createLinearGradient(0, -14, 0, 14);
    bodyGrad.addColorStop(0, "#fef08a");
    bodyGrad.addColorStop(0.45, "#eab308");
    bodyGrad.addColorStop(1, "#a16207");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(3, 0, 19.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.roundRect(-12, -2, 16, 5, 2.5);
    ctx.fill();

    const glassGrad = ctx.createLinearGradient(8, -8, 20, 6);
    glassGrad.addColorStop(0, "#e0f2fe");
    glassGrad.addColorStop(0.55, "#38bdf8");
    glassGrad.addColorStop(1, "#0369a1");
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.ellipse(12, -1, 7.8, 6.4, 0, -Math.PI * 0.54, Math.PI * 0.54);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#111611";
    ctx.fillRect(1, -19, 4, 7);
    if (!s.over) {
      const span = 27 * Math.abs(Math.cos(s.rotorPhase));
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.beginPath();
      ctx.ellipse(3, -19, 27, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#15803d";
      ctx.fillRect(3 - span, -21, Math.max(4, span * 2), 4);
      ctx.strokeRect(3 - span, -21, Math.max(4, span * 2), 4);
    }

    ctx.restore();

    for (const d of s.debris) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.len * 0.5, -2.5, d.len, 5);
      ctx.strokeStyle = "#111611";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-d.len * 0.5, -2.5, d.len, 5);
      ctx.restore();
    }
  }

  function drawSky(ts) {
    if (!skyState || !canvasEl) return;
    if (!lastTs) lastTs = ts;
    const frameSec = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    accumulator += frameSec;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const groundY = h - GROUND_OFFSET;

    while (accumulator >= FIXED_STEP) {
      stepSky(w, h);
      accumulator -= FIXED_STEP;
    }

    const ctx = canvasEl.getContext("2d");
    const s = skyState;

    ctx.fillStyle = "#35a9ba";
    ctx.fillRect(0, 0, w, groundY);

    drawPixelClouds(ctx, w, s.cloudOffset);
    drawCitySilhouette(ctx, w, groundY, s.farBgOffset, s.bgOffset);

    for (const p of s.pipes) {
      drawPipe(ctx, p.x, 0, PIPE_W, p.topH, true);
      drawPipe(ctx, p.x, p.topH + p.gap, PIPE_W, groundY - (p.topH + p.gap), false);
    }

    drawGround(ctx, w, h, groundY, s.groundOffset);
    drawCartoonHelicopter(ctx, s);

    if (s.over) {
      ctx.fillStyle = "rgba(12,15,21,0.84)";
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - 148, h * 0.38, 296, 100, 16);
      ctx.fill();
      ctx.strokeStyle = "#f5d388";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#f5d388";
      ctx.font = "900 22px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("OUT", w * 0.5, h * 0.38 + 38);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 13.5px system-ui,sans-serif";
      ctx.fillText(`Score: ${s.score} • Tap to Retry`, w * 0.5, h * 0.38 + 72);
    }

    skyRaf = requestAnimationFrame(drawSky);
  }

  window.SkyMultiplierGame = { open: () => openSkyGame(true), close: closeSkyGame };

  const origSelectGame = window.selectGame;
  window.selectGame = function (id) {
    if (id === "flappy") {
      if (Array.isArray(window.GAMES) && typeof window.renderLobby === "function") {
        window.activeGame = window.GAMES[0];
        window.renderLobby();
      }
      openSkyGame(true);
      return;
    }
    if (typeof origSelectGame === "function") origSelectGame(id);
    if (window.statusToast) {
      window.statusToast.style.display = "block";
      window.statusToast.textContent = "LOCKED • COMING SOON";
    }
  };
})();
