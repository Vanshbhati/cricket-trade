(() => {
  const MIN_DEPOSIT_REQUIRED = 200;
  const PIPE_W = 38;
  const DOCK_H = 112;
  const GROUND_OFFSET = 122;
  const FIXED_STEP = 1 / 60;

  let skyRaf = null;
  let lastTs = 0;
  let accumulator = 0;
  let skyState = null;
  let overlayEl = null;
  let unavailableEl = null;
  let canvasEl = null;
  let balEl = null;
  let scoreEl = null;
  let halfBtn = null;
  let allBtn = null;

  let viewW = 390;
  let viewH = 844;
  let pipeBodyGrad = null;
  let pipeCapGrad = null;
  let pipeGradW = 0;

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

  function isMobileDevice() {
    const ua = navigator.userAgent || "";
    const uaMobile = /Android|iPhone|iPad|iPod|Mobile|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const smallScreen = Math.min(window.innerWidth, window.innerHeight) <= 640 && window.innerWidth <= 900;
    const coarsePointer = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    return uaMobile || (coarsePointer && smallScreen);
  }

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
    if (!isMobileDevice()) return;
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
    const baseHz = Math.min(145, 54 + (speedRatio - 1) * 16 + liftBoost);
    rotorOsc.frequency.setTargetAtTime(baseHz, now, 0.06);
    rotorSubOsc.frequency.setTargetAtTime(baseHz * 2, now, 0.06);
    rotorChopOsc.frequency.setTargetAtTime(Math.min(28, 13.5 + (speedRatio - 1) * 3.5), now, 0.08);
    rotorFilter.frequency.setTargetAtTime(Math.min(980, 480 + liftBoost * 42), now, 0.06);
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

  function readRealBalance() {
    if (window.W2EWallet && typeof window.W2EWallet.getBalance === "function") {
      const val = Number(window.W2EWallet.getBalance());
      return Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
    }
    return 0;
  }

  function writeRealBalance(val) {
    const clean = Math.max(0, Math.floor(Number(val) || 0));
    if (window.W2EWallet && typeof window.W2EWallet.setBalance === "function") {
      window.W2EWallet.setBalance(clean);
    }
    const pill = document.getElementById("balPill");
    if (pill) pill.textContent = `Bal: ${clean}`;
    if (balEl) balEl.textContent = `BAL ${clean}`;
  }

  function syncBetButtonsUI(bal) {
    const half = Math.floor(bal / 2);
    if (halfBtn) halfBtn.textContent = `HALF BET (₹${half})`;
    if (allBtn) allBtn.textContent = `ALL IN (₹${bal})`;
  }

  function redirectToDeposit(msg) {
    closeSkyGame();
    if (window.statusToast) {
      window.statusToast.style.display = "block";
      window.statusToast.textContent = msg;
    }
    if (typeof window.openDepositPage === "function") {
      window.openDepositPage(1);
    }
  }

  function ensureOverlay() {
    if (overlayEl) return;

    overlayEl = document.createElement("div");
    overlayEl.id = "skyFullscreen";
    overlayEl.style.cssText = [
      "position:fixed;inset:0;width:100vw;height:100dvh;z-index:999;display:none;",
      "background:#35a9ba;overflow:hidden;touch-action:none;user-select:none;"
    ].join("");

    overlayEl.innerHTML = `
      <canvas id="skyCanvas" style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;"></canvas>

      <div id="skyHudLayer" style="position:absolute;top:max(12px,env(safe-area-inset-top));left:12px;right:12px;z-index:10;display:flex;align-items:flex-start;justify-content:space-between;pointer-events:none;">
        <button id="skyExitBtn" type="button" style="pointer-events:auto;background:linear-gradient(180deg,#ef4444,#b91c1c);color:#ffffff;border:2px solid #0c0f15;border-radius:12px;padding:9px 16px;font-weight:900;font-size:12.5px;letter-spacing:0.8px;box-shadow:0 4px 0 rgba(0,0,0,0.28);cursor:pointer;">EXIT</button>

        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
          <div id="skyBalHud" style="background:#0c0f15;color:#f5d388;border:2px solid #dca943;border-radius:12px;padding:6px 13px;font-weight:900;font-size:12.5px;letter-spacing:0.6px;font-variant-numeric:tabular-nums;">BAL 0</div>
          <div id="skyScoreHud" style="background:rgba(12,15,21,0.85);color:#ffffff;border:2px solid rgba(255,255,255,0.28);border-radius:10px;padding:4px 11px;font-weight:800;font-size:12.5px;letter-spacing:0.6px;font-variant-numeric:tabular-nums;">SCORE 0</div>
          <div id="skyMinWinHud" style="background:rgba(12,15,21,0.9);color:#fde68a;border:1.5px solid rgba(245,211,136,0.75);border-radius:8px;padding:3px 9px;font-weight:800;font-size:10px;letter-spacing:0.5px;white-space:nowrap;">MINIMUM WIN 10K SCORE</div>
        </div>
      </div>

      <div id="skyDockLayer" style="position:absolute;left:0;right:0;bottom:0;height:calc(${DOCK_H}px + env(safe-area-inset-bottom));padding:8px 10px calc(10px + env(safe-area-inset-bottom));z-index:10;display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#0c0f15;border-top:2px solid rgba(245,211,136,0.45);">
        <button id="skyHalfBetBtn" type="button" style="width:100%;height:100%;border-radius:15px;border:2px solid #fde68a;background:linear-gradient(180deg,#fbbf24,#b45309);color:#0c0f15;font-weight:900;font-size:15px;letter-spacing:0.8px;box-shadow:0 5px 0 rgba(120,53,15,0.55);cursor:pointer;">HALF BET</button>
        <button id="skyAllInBtn" type="button" style="width:100%;height:100%;border-radius:15px;border:2px solid #fecaca;background:linear-gradient(180deg,#f43f5e,#881337);color:#ffffff;font-weight:900;font-size:15px;letter-spacing:0.8px;box-shadow:0 5px 0 rgba(136,19,55,0.55);cursor:pointer;">ALL IN</button>
      </div>

      <div id="skyUnavailableBox" style="display:none;position:absolute;inset:0;z-index:25;background:#0c0f15;color:#ffffff;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;gap:14px;">
        <div style="background:#181e29;border:2px solid #dca943;border-radius:18px;padding:24px 26px;max-width:360px;width:100%;">
          <div style="color:#f5d388;font-weight:900;font-size:19px;letter-spacing:1px;margin-bottom:8px;">GAME UNAVAILABLE</div>
          <div style="color:#cbd5e1;font-size:13.5px;line-height:1.5;margin-bottom:18px;">Sky Multiplier is available on mobile devices only.</div>
          <button id="skyUnavailExitBtn" type="button" style="background:linear-gradient(180deg,#ef4444,#b91c1c);color:#fff;border:2px solid #0c0f15;border-radius:12px;padding:10px 20px;font-weight:900;font-size:13px;cursor:pointer;">CLOSE</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlayEl);
    canvasEl = overlayEl.querySelector("#skyCanvas");
    unavailableEl = overlayEl.querySelector("#skyUnavailableBox");
    balEl = overlayEl.querySelector("#skyBalHud");
    scoreEl = overlayEl.querySelector("#skyScoreHud");
    halfBtn = overlayEl.querySelector("#skyHalfBetBtn");
    allBtn = overlayEl.querySelector("#skyAllInBtn");

    overlayEl.querySelector("#skyExitBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      closeSkyGame();
    });

    overlayEl.querySelector("#skyUnavailExitBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      closeSkyGame();
    });

    halfBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      startBetRound("half");
    });

    allBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      startBetRound("all");
    });

    canvasEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      liftHeli();
    });

    window.addEventListener("keydown", (e) => {
      if (overlayEl && overlayEl.style.display === "block" && isMobileDevice() && e.code === "Space") {
        e.preventDefault();
        liftHeli();
      }
    });

    window.addEventListener("resize", () => {
      if (!overlayEl || overlayEl.style.display === "none") return;
      syncMobileGate();
      resizeCanvas();
    });
  }

  function syncMobileGate() {
    if (!overlayEl || !unavailableEl) return;
    const mobile = isMobileDevice();
    const hud = overlayEl.querySelector("#skyHudLayer");
    const dock = overlayEl.querySelector("#skyDockLayer");
    if (!mobile) {
      stopRotorSound();
      unavailableEl.style.display = "flex";
      if (hud) hud.style.display = "none";
      if (dock) dock.style.display = "none";
      if (canvasEl) canvasEl.style.display = "none";
    } else {
      unavailableEl.style.display = "none";
      if (hud) hud.style.display = "flex";
      if (dock) dock.style.display = "grid";
      if (canvasEl) canvasEl.style.display = "block";
    }
  }

  function resizeCanvas() {
    if (!canvasEl || !overlayEl || overlayEl.style.display === "none") return;
    const vv = window.visualViewport;
    viewW = Math.max(280, Math.round(vv ? vv.width : window.innerWidth));
    viewH = Math.max(460, Math.round(vv ? vv.height : window.innerHeight));

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvasEl.width = Math.floor(viewW * dpr);
    canvasEl.height = Math.floor(viewH * dpr);
    const ctx = canvasEl.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (pipeGradW !== PIPE_W) {
      pipeBodyGrad = ctx.createLinearGradient(0, 0, PIPE_W, 0);
      pipeBodyGrad.addColorStop(0, "#5c8822");
      pipeBodyGrad.addColorStop(0.26, "#9bd644");
      pipeBodyGrad.addColorStop(0.55, "#d7ef86");
      pipeBodyGrad.addColorStop(0.82, "#78b531");
      pipeBodyGrad.addColorStop(1, "#456b17");

      const capW = PIPE_W + 8;
      pipeCapGrad = ctx.createLinearGradient(0, 0, capW, 0);
      pipeCapGrad.addColorStop(0, "#4f771c");
      pipeCapGrad.addColorStop(0.28, "#a6e04b");
      pipeCapGrad.addColorStop(0.58, "#e4f6a1");
      pipeCapGrad.addColorStop(0.84, "#6aa829");
      pipeCapGrad.addColorStop(1, "#3c5e13");
      pipeGradW = PIPE_W;
    }
  }

  function setScrollLock(locked) {
    if (typeof window.setBgScrollLock === "function") {
      window.setBgScrollLock(locked);
      return;
    }
    document.documentElement.style.overflow = locked ? "hidden" : "";
    document.body.style.overflow = locked ? "hidden" : "";
  }

  function startBetRound(mode) {
    if (!skyState || !isMobileDevice()) return;
    ensureAudio();

    const freshBal = readRealBalance();
    if (freshBal < MIN_DEPOSIT_REQUIRED) {
      redirectToDeposit(`MIN DEPOSIT ₹${MIN_DEPOSIT_REQUIRED} REQUIRED`);
      return;
    }

    if (skyState.over) {
      openSkyGame(false);
      return;
    }

    const stake = mode === "all" ? freshBal : Math.floor(freshBal / 2);
    if (stake <= 0) return;

    const nextBal = freshBal - stake;
    writeRealBalance(nextBal);
    if (window.W2EWallet && typeof window.W2EWallet.recordBet === "function") {
      window.W2EWallet.recordBet(stake);
    }

    skyState.balance = nextBal;
    skyState.bet = stake;
    skyState.running = true;
    skyState.vy = -4.1;
    syncBetButtonsUI(nextBal);
    startRotorSound();
  }

  function spawnDebris(x, y) {
    return [
      { x: x - 4, y: y - 14, vx: -4.2, vy: -5.2, rot: -0.2, vr: -0.25, len: 22, color: "#dc2626" },
      { x: x + 6, y: y - 12, vx: 3.6, vy: -4.5, rot: 0.3, vr: 0.22, len: 18, color: "#f59e0b" },
      { x: x - 14, y: y + 2, vx: -2.8, vy: -3.1, rot: 0.4, vr: 0.16, len: 12, color: "#1e293b" }
    ];
  }

  function openSkyGame(autoStart = false) {
    if (!window.user) {
      if (typeof window.openModal === "function") window.openModal("login");
      return;
    }

    const bal = readRealBalance();
    if (bal < MIN_DEPOSIT_REQUIRED) {
      if (window.statusToast) {
        window.statusToast.style.display = "block";
        window.statusToast.textContent = `MIN DEPOSIT ₹${MIN_DEPOSIT_REQUIRED} REQUIRED`;
      }
      if (typeof window.openDepositPage === "function") window.openDepositPage(1);
      return;
    }

    ensureOverlay();
    if (skyRaf) cancelAnimationFrame(skyRaf);
    skyRaf = null;
    lastTs = 0;
    accumulator = 0;

    overlayEl.style.display = "block";
    setScrollLock(true);
    syncMobileGate();
    resizeCanvas();

    if (!isMobileDevice()) return;

    const groundY = viewH - GROUND_OFFSET;

    skyState = {
      running: false,
      over: false,
      balance: bal,
      bet: 0,
      scoreFloat: 0,
      score: 0,
      heliX: Math.min(108, viewW * 0.25),
      heliY: groundY * 0.46,
      vy: 0,
      rotorPhase: 0,
      worldTime: 0,
      debris: [],
      pipes: [],
      spawnDist: 0,
      baseSpeed: 2.75,
      speed: 2.75,
      eightKBoost: 1,
      farBgOffset: 0,
      bgOffset: 0,
      cloudOffset: 0,
      groundOffset: 0
    };

    balEl.textContent = `BAL ${bal}`;
    scoreEl.textContent = "SCORE 0";
    syncBetButtonsUI(bal);

    if (autoStart) startBetRound("half");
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
    if (!skyState || !isMobileDevice()) return;
    ensureAudio();
    if (skyState.over) {
      openSkyGame(false);
      return;
    }
    if (!skyState.running) return;
    startRotorSound();
    skyState.vy = Math.max(-6.6, skyState.vy * 0.4 - 4.2);
  }

  function triggerCrash() {
    const s = skyState;
    if (!s || s.over) return;
    s.over = true;
    s.running = false;
    s.debris = spawnDebris(s.heliX, s.heliY);
    playCrashSound();
    if (window.W2ESkyChallenge && typeof window.W2ESkyChallenge.finish === "function") {
      window.W2ESkyChallenge.finish(s.score >= 10000, s.score);
    }
    const latestBal = readRealBalance();
    s.balance = latestBal;
    if (balEl) balEl.textContent = `BAL ${latestBal}`;
    syncBetButtonsUI(latestBal);
  }

  function heliHitPipe(y, r, topH, gap) {
    return (y - r < topH) || (y + r > topH + gap);
  }

  function getPipeTopH(p, groundY, worldTime) {
    if (!p.moving) return p.topH;
    const minTop = 36;
    const maxTop = Math.max(minTop + 20, groundY - p.gap - 36);
    const raw = p.topH + Math.sin(worldTime * p.bobSpeed + p.bobPhase) * p.bobAmp;
    return Math.max(minTop, Math.min(maxTop, raw));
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
    if (!s.over && s.running) s.worldTime += 1;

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

    const eightKTier = s.score >= 8000 ? Math.pow(2, Math.floor((s.score - 8000) / 8000) + 1) : 1;
    const targetEightKBoost = s.score >= 8000 ? eightKTier : 1;
    s.eightKBoost += (targetEightKBoost - s.eightKBoost) * 0.06;

    const targetSpeed = Math.min(24, s.baseSpeed * mult * s.eightKBoost);
    s.speed += (targetSpeed - s.speed) * 0.04;

    updateRotorSound(s.speed / s.baseSpeed, s.vy);

    s.scoreFloat += 1.9 * (s.speed / s.baseSpeed);
    const nextScore = Math.floor(s.scoreFloat);
    if (nextScore !== s.score) {
      s.score = nextScore;
      scoreEl.textContent = `SCORE ${s.score}`;
      if (window.W2ESkyChallenge && typeof window.W2ESkyChallenge.onScore === "function") {
        window.W2ESkyChallenge.onScore(s.score);
      }
    }

    const hardMode = s.score >= 6000;
    const gap = hardMode
      ? Math.max(132, Math.min(162, groundY * 0.27))
      : Math.max(152, Math.min(196, groundY * 0.33));
    const pipeSpacing = hardMode
      ? Math.max(210, 195 + s.speed * 10)
      : Math.max(250, 228 + s.speed * 13);

    s.spawnDist += s.speed;
    if (s.spawnDist >= pipeSpacing) {
      s.spawnDist = 0;
      const topH = 56 + Math.random() * Math.max(70, groundY - gap - 132);
      const bobAmp = hardMode ? 36 + Math.random() * 26 : 0;
      const bobSpeed = hardMode ? 0.032 + Math.random() * 0.018 : 0;
      s.pipes.push({
        x: w + 20,
        topH,
        gap,
        moving: hardMode,
        bobAmp,
        bobSpeed,
        bobPhase: Math.random() * Math.PI * 2,
        passed: false
      });
    }

    const r = 13;
    for (const p of s.pipes) {
      p.x -= s.speed;
      const topH = getPipeTopH(p, groundY, s.worldTime);
      p.currentTopH = topH;

      if (!p.passed && p.x + PIPE_W < s.heliX) {
        p.passed = true;
        s.scoreFloat += 35;
        s.score = Math.floor(s.scoreFloat);
        scoreEl.textContent = `SCORE ${s.score}`;
        if (window.W2ESkyChallenge && typeof window.W2ESkyChallenge.onScore === "function") {
          window.W2ESkyChallenge.onScore(s.score);
        }
      }
      const inX = s.heliX + r + 8 > p.x && s.heliX - r - 10 < p.x + PIPE_W;
      if (inX && heliHitPipe(s.heliY, r, topH, p.gap)) {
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

  function drawGround(ctx, w, h, groundY) {
    const bottomDockTop = h - DOCK_H;
    const stripH = Math.max(0, bottomDockTop - groundY);
    if (stripH <= 0) return;

    ctx.fillStyle = "#9c6638";
    ctx.fillRect(0, groundY, w, stripH);

    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();
  }

  function drawPipe(ctx, x, y, w, h, isTop) {
    if (h <= 0) return;
    ctx.save();
    ctx.translate(x, 0);
    ctx.fillStyle = pipeBodyGrad;
    ctx.fillRect(0, y, w, h);
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(0, y, w, h);

    const capH = 18;
    const capW = w + 8;
    const capY = isTop ? y + h - capH : y;
    ctx.fillStyle = pipeCapGrad;
    ctx.fillRect(-4, capY, capW, capH);
    ctx.strokeRect(-4, capY, capW, capH);
    ctx.restore();
  }

  function drawCartoonHelicopter(ctx, s) {
    const tilt = s.over ? 0.45 : Math.max(-0.24, Math.min(0.32, s.vy * 0.04));
    ctx.save();
    ctx.translate(s.heliX, s.heliY);
    ctx.rotate(tilt);

    ctx.fillStyle = "#dc2626";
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
    ctx.fillStyle = "#fde68a";
    ctx.fillRect(-1.6, -9, 3.2, 18);
    ctx.restore();

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, 15);
    ctx.lineTo(18, 15);
    ctx.moveTo(-6, 10);
    ctx.lineTo(-6, 15);
    ctx.moveTo(10, 10);
    ctx.lineTo(10, 15);
    ctx.stroke();

    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.ellipse(3, 0, 19.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.roundRect(-12, -2.5, 16, 5, 2.5);
    ctx.fill();

    ctx.fillStyle = "#7dd3fc";
    ctx.beginPath();
    ctx.ellipse(12, -1, 7.8, 6.4, 0, -Math.PI * 0.54, Math.PI * 0.54);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(1, -19, 4, 7);
    if (!s.over) {
      const span = 27 * Math.abs(Math.cos(s.rotorPhase));
      ctx.fillStyle = "rgba(255,255,255,0.24)";
      ctx.beginPath();
      ctx.ellipse(3, -19, 27, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f59e0b";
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
    if (!skyState || !canvasEl || !isMobileDevice()) return;
    if (!lastTs) lastTs = ts;
    const frameSec = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    accumulator += frameSec;

    const w = viewW;
    const h = viewH;
    const groundY = h - GROUND_OFFSET;

    let steps = 0;
    while (accumulator >= FIXED_STEP && steps < 3) {
      stepSky(w, h);
      accumulator -= FIXED_STEP;
      steps++;
    }
    if (steps === 3) accumulator = 0;

    const ctx = canvasEl.getContext("2d");
    const s = skyState;

    ctx.fillStyle = "#35a9ba";
    ctx.fillRect(0, 0, w, groundY);

    drawPixelClouds(ctx, w, s.cloudOffset);
    drawCitySilhouette(ctx, w, groundY, s.farBgOffset, s.bgOffset);

    for (const p of s.pipes) {
      const topH = typeof p.currentTopH === "number" ? p.currentTopH : p.topH;
      drawPipe(ctx, p.x, 0, PIPE_W, topH, true);
      drawPipe(ctx, p.x, topH + p.gap, PIPE_W, groundY - (topH + p.gap), false);
    }

    drawGround(ctx, w, h, groundY);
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

  window.SkyMultiplierGame = { open: () => openSkyGame(false), close: closeSkyGame };

  const origSelectGame = window.selectGame;
  window.selectGame = function (id) {
    if (id === "flappy") {
      if (Array.isArray(window.GAMES) && typeof window.renderLobby === "function") {
        window.activeGame = window.GAMES[0];
        window.renderLobby();
      }
      openSkyGame(false);
      return;
    }
    if (typeof origSelectGame === "function") origSelectGame(id);
    if (window.statusToast) {
      window.statusToast.style.display = "block";
      window.statusToast.textContent = "LOCKED • COMING SOON";
    }
  };
})();
