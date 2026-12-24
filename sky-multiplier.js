(() => {
  const DEMO_BAL_KEY = "w2e_demo_bal";
  let skyRaf = null;
  let lastTs = 0;
  let skyState = null;
  let overlayEl = null;
  let canvasEl = null;
  let blurLayerEl = null;
  let balEl = null;
  let multEl = null;
  let scoreEl = null;
  let cashBtn = null;
  let halfBtn = null;
  let allBtn = null;

  function readBalance() {
    const pill = document.getElementById("balPill");
    if (pill && pill.offsetParent !== null) {
      const num = Number(String(pill.textContent || "").replace(/[^\d.]/g, ""));
      if (!Number.isNaN(num) && num > 0) return Math.floor(num);
    }
    const saved = localStorage.getItem(DEMO_BAL_KEY);
    if (saved === null) {
      localStorage.setItem(DEMO_BAL_KEY, "1000");
      return 1000;
    }
    return Math.max(0, Math.floor(Number(saved) || 0));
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
      "background:#090c12;overflow:hidden;touch-action:none;user-select:none;"
    ].join("");

    overlayEl.innerHTML = `
      <canvas id="skyCanvas" style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;"></canvas>

      <div id="skyPreBlur" style="position:absolute;inset:0;bottom:118px;z-index:6;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(9,12,18,0.42);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);pointer-events:none;">
        <div style="background:rgba(12,15,21,0.9);border:1.5px solid #f5d388;border-radius:16px;padding:18px 22px;text-align:center;max-width:330px;box-shadow:0 16px 40px rgba(0,0,0,0.5);">
          <div style="color:#f5d388;font-weight:900;font-size:14px;letter-spacing:1px;text-transform:uppercase;">Place Stake to Launch</div>
          <div style="color:#e2e8f0;font-size:12.5px;margin-top:6px;line-height:1.45;">Tap <b>HALF BET</b> or <b>ALL IN</b> below • Cash out before crash</div>
        </div>
      </div>

      <div style="position:absolute;top:14px;left:14px;right:14px;z-index:10;display:flex;align-items:flex-start;justify-content:space-between;pointer-events:none;">
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button id="skyExitBtn" type="button" style="pointer-events:auto;background:linear-gradient(180deg,#ef4444,#b91c1c);color:#ffffff;border:1px solid #fca5a5;border-radius:12px;padding:10px 16px;font-weight:900;font-size:12.5px;letter-spacing:0.8px;box-shadow:0 8px 20px rgba(185,28,28,0.45);cursor:pointer;">EXIT</button>
          <button id="skyCashBtn" type="button" style="display:none;pointer-events:auto;background:linear-gradient(180deg,#fde68a,#dca943);color:#0c0f15;border:1px solid #fef3c7;border-radius:12px;padding:9px 14px;font-weight:900;font-size:12px;letter-spacing:0.7px;box-shadow:0 8px 20px rgba(220,169,67,0.4);cursor:pointer;">CASH OUT</button>
        </div>

        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
          <div id="skyBalHud" style="background:linear-gradient(180deg,#1d2433,#0f131b);color:#f5d388;border:1px solid #dca943;border-radius:12px;padding:8px 14px;font-weight:900;font-size:13px;letter-spacing:0.6px;box-shadow:0 8px 18px rgba(0,0,0,0.35);font-variant-numeric:tabular-nums;">BAL 1000</div>
          <div id="skyMultHud" style="background:rgba(12,15,21,0.86);color:#fbbf24;border:1px solid rgba(251,191,36,0.45);border-radius:10px;padding:5px 11px;font-weight:900;font-size:12.5px;letter-spacing:0.6px;font-variant-numeric:tabular-nums;">1.00x</div>
          <div id="skyScoreHud" style="background:rgba(12,15,21,0.78);color:#ffffff;border:1px solid rgba(255,255,255,0.22);border-radius:10px;padding:6px 12px;font-weight:800;font-size:12.5px;letter-spacing:0.6px;font-variant-numeric:tabular-nums;">SCORE 0</div>
        </div>
      </div>

      <div style="position:absolute;left:0;right:0;bottom:0;height:118px;z-index:10;display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;background:#0c0f15;border-top:1px solid rgba(245,211,136,0.35);">
        <button id="skyHalfBetBtn" type="button" style="width:100%;height:100%;border-radius:14px;border:1.5px solid #fde68a;background:linear-gradient(180deg,#f59e0b,#b45309);color:#0c0f15;font-weight:900;font-size:16px;letter-spacing:0.9px;box-shadow:0 8px 20px rgba(217,119,6,0.35);cursor:pointer;">HALF BET</button>
        <button id="skyAllInBtn" type="button" style="width:100%;height:100%;border-radius:14px;border:1.5px solid #fecaca;background:linear-gradient(180deg,#e11d48,#881337);color:#ffffff;font-weight:900;font-size:16px;letter-spacing:0.9px;box-shadow:0 8px 20px rgba(225,29,72,0.38);cursor:pointer;">ALL IN</button>
      </div>
    `;

    document.body.appendChild(overlayEl);
    canvasEl = overlayEl.querySelector("#skyCanvas");
    blurLayerEl = overlayEl.querySelector("#skyPreBlur");
    balEl = overlayEl.querySelector("#skyBalHud");
    multEl = overlayEl.querySelector("#skyMultHud");
    scoreEl = overlayEl.querySelector("#skyScoreHud");
    cashBtn = overlayEl.querySelector("#skyCashBtn");
    halfBtn = overlayEl.querySelector("#skyHalfBetBtn");
    allBtn = overlayEl.querySelector("#skyAllInBtn");

    overlayEl.querySelector("#skyExitBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      closeSkyGame();
    });

    cashBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      cashOutRound();
    });

    halfBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      placeBet("half");
    });

    allBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      placeBet("all");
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

  function syncOverlayUi() {
    if (!skyState || !halfBtn || !allBtn || !blurLayerEl || !cashBtn) return;
    const locked = skyState.running || skyState.over;
    halfBtn.disabled = locked || skyState.balance <= 0;
    allBtn.disabled = locked || skyState.balance <= 0;
    const alpha = locked ? "0.48" : "1";
    halfBtn.style.opacity = alpha;
    allBtn.style.opacity = alpha;
    blurLayerEl.style.display = (!skyState.running && !skyState.over) ? "flex" : "none";

    const canCash = skyState.running && !skyState.over && !skyState.cashedOut && skyState.bet > 0;
    if (canCash) {
      const payout = Math.floor(skyState.bet * skyState.multiplier);
      cashBtn.textContent = `CASH OUT ${payout}`;
      cashBtn.style.display = "block";
    } else {
      cashBtn.style.display = "none";
    }
  }

  function cashOutRound() {
    const s = skyState;
    if (!s || !s.running || s.over || s.cashedOut || s.bet <= 0) return;
    const payout = Math.floor(s.bet * s.multiplier);
    s.cashedOut = true;
    s.cashoutPayout = payout;
    s.balance += payout;
    writeBalance(s.balance);
    syncOverlayUi();
  }

  function placeBet(mode) {
    if (!skyState || skyState.running || skyState.over) return;
    const bal = skyState.balance;
    if (bal <= 0) return;
    const stake = mode === "half" ? Math.max(1, Math.floor(bal / 2)) : bal;
    skyState.bet = stake;
    skyState.cashedOut = false;
    skyState.cashoutPayout = 0;
    skyState.multiplier = 1.0;
    skyState.balance = bal - stake;
    writeBalance(skyState.balance);
    skyState.running = true;
    skyState.vy = -4.6;
    syncOverlayUi();
  }

  function createScenery(w, h) {
    const groundY = h - 134;
    const clouds = [
      { x: w * 0.14, y: h * 0.18, s: 1.0, v: 0.28 },
      { x: w * 0.56, y: h * 0.13, s: 1.25, v: 0.2 },
      { x: w * 0.88, y: h * 0.25, s: 0.88, v: 0.34 }
    ];
    const buildings = [];
    let bx = 0;
    let idx = 0;
    while (bx < w + 260) {
      const bw = 54 + ((idx * 19) % 34);
      const bh = 86 + ((idx * 37) % 105);
      buildings.push({
        x: bx,
        w: bw,
        h: bh,
        roof: idx % 3,
        hue: idx % 2 === 0 ? "#24344d" : "#1b283d"
      });
      bx += bw + 8;
      idx++;
    }
    return { clouds, buildings, groundY, groundOffset: 0 };
  }

  function spawnDebris(x, y) {
    return [
      { x: x - 6, y: y - 14, vx: -4.4, vy: -5.2, rot: -0.2, vr: -0.28, len: 24, color: "#fde68a" },
      { x: x + 4, y: y - 12, vx: 3.6, vy: -4.6, rot: 0.3, vr: 0.25, len: 18, color: "#f59e0b" },
      { x: x - 14, y: y + 2, vx: -2.6, vy: -3.2, rot: 0.5, vr: 0.16, len: 14, color: "#e11d48" }
    ];
  }

  function openSkyGame() {
    ensureOverlay();
    if (skyRaf) cancelAnimationFrame(skyRaf);
    skyRaf = null;
    lastTs = 0;

    overlayEl.style.display = "block";
    setScrollLock(true);
    resizeCanvas();

    const w = window.innerWidth;
    const h = window.innerHeight;
    const scenery = createScenery(w, h);
    const bal = readBalance();

    skyState = {
      running: false,
      over: false,
      cashedOut: false,
      cashoutPayout: 0,
      balance: bal,
      bet: 0,
      multiplier: 1.0,
      scoreFloat: 0,
      score: 0,
      heliX: Math.min(122, w * 0.26),
      heliY: scenery.groundY * 0.46,
      vy: 0,
      rotorPhase: 0,
      debris: [],
      pipes: [],
      spawnDist: 0,
      baseSpeed: 2.8,
      speed: 2.8,
      scenery
    };

    balEl.textContent = `BAL ${bal}`;
    multEl.textContent = "1.00x";
    scoreEl.textContent = "SCORE 0";
    syncOverlayUi();
    skyRaf = requestAnimationFrame(drawSky);
  }

  function closeSkyGame() {
    if (skyRaf) cancelAnimationFrame(skyRaf);
    skyRaf = null;
    if (overlayEl) overlayEl.style.display = "none";
    setScrollLock(false);
  }

  function liftHeli() {
    if (!skyState) return;
    if (skyState.over) {
      openSkyGame();
      return;
    }
    if (!skyState.running) return;
    // Smooth, controlled helicopter lift (no sudden snap)
    skyState.vy = Math.max(-6.8, skyState.vy * 0.42 - 4.4);
  }

  function triggerCrash() {
    const s = skyState;
    if (!s || s.over) return;
    s.over = true;
    s.debris = spawnDebris(s.heliX, s.heliY);
    syncOverlayUi();
  }

  function heliHitPipe(y, r, topH, gap) {
    return (y - r < topH) || (y + r > topH + gap);
  }

  function stepSky(w, h, dt) {
    const s = skyState;
    const sc = s.scenery;
    const groundY = h - 134;
    sc.groundY = groundY;

    const scrollSpeed = s.over ? 0 : (s.running ? s.speed : 0.85);
    sc.groundOffset = (sc.groundOffset + scrollSpeed * dt) % 32;
    s.rotorPhase += (s.over ? 0.14 : 0.58) * dt;

    for (const c of sc.clouds) {
      c.x -= (c.v + scrollSpeed * 0.11) * dt;
      if (c.x < -120) {
        c.x = w + 85;
        c.y = 58 + Math.random() * (groundY * 0.28);
      }
    }

    const totalCityW = sc.buildings.reduce((sum, b) => sum + b.w + 8, 0);
    for (const b of sc.buildings) {
      b.x -= scrollSpeed * 0.32 * dt;
      if (b.x + b.w < -16) b.x += totalCityW;
    }

    if (s.over) {
      for (const d of s.debris) {
        d.vy += 0.32 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.rot += d.vr * dt;
        if (d.y > groundY - 4) {
          d.y = groundY - 4;
          d.vy *= -0.3;
          d.vx *= 0.72;
        }
      }
      if (s.heliY + 14 < groundY) {
        s.vy = Math.min(8.5, s.vy + 0.36 * dt);
        s.heliY = Math.min(groundY - 14, s.heliY + s.vy * dt);
      }
      return;
    }

    if (!s.running) return;

    // Gentle gravity + damping for smooth flight feel
    s.vy += 0.23 * dt;
    s.vy *= Math.pow(0.985, dt);
    s.vy = Math.max(-7.2, Math.min(6.8, s.vy));
    s.heliY += s.vy * dt;

    // Smooth doubling every 3000 score
    const tier = Math.floor(s.score / 3000);
    const tierStart = tier * 3000;
    const progressInTier = Math.min(1, (s.score - tierStart) / 600);
    const prevMult = Math.pow(2, Math.max(0, tier - 1));
    const currMult = Math.pow(2, tier);
    const mult = tier === 0 ? 1 : prevMult + (currMult - prevMult) * progressInTier;
    const targetSpeed = Math.min(22, s.baseSpeed * mult);
    s.speed += (targetSpeed - s.speed) * Math.min(1, 0.04 * dt);

    s.scoreFloat += 1.9 * (s.speed / s.baseSpeed) * dt;
    const nextScore = Math.floor(s.scoreFloat);
    if (nextScore !== s.score) {
      s.score = nextScore;
      scoreEl.textContent = `SCORE ${s.score}`;
    }

    // Live gambling multiplier climb
    s.multiplier = Math.min(50, s.multiplier + 0.0045 * (s.speed / s.baseSpeed) * dt);
    multEl.textContent = `${s.multiplier.toFixed(2)}x`;
    if (!s.cashedOut && s.bet > 0 && cashBtn && cashBtn.style.display === "block") {
      cashBtn.textContent = `CASH OUT ${Math.floor(s.bet * s.multiplier)}`;
    }

    const gap = Math.max(134, Math.min(176, groundY * 0.29));
    const pipeW = 64;
    const pipeSpacing = Math.max(250, 228 + s.speed * 14);

    s.spawnDist += s.speed * dt;
    if (s.spawnDist >= pipeSpacing) {
      s.spawnDist = 0;
      const topH = 68 + Math.random() * Math.max(85, groundY - gap - 165);
      s.pipes.push({ x: w + 18, topH, gap, passed: false });
    }

    const r = 13;
    for (const p of s.pipes) {
      p.x -= s.speed * dt;
      if (!p.passed && p.x + pipeW < s.heliX) {
        p.passed = true;
        s.scoreFloat += 35;
        s.score = Math.floor(s.scoreFloat);
        scoreEl.textContent = `SCORE ${s.score}`;
      }
      const inX = s.heliX + r + 8 > p.x && s.heliX - r - 10 < p.x + pipeW;
      if (inX && heliHitPipe(s.heliY, r, p.topH, p.gap)) {
        triggerCrash();
        return;
      }
    }
    s.pipes = s.pipes.filter((p) => p.x > -96);

    if (s.heliY + r >= groundY || s.heliY - r <= 0) {
      triggerCrash();
    }
  }

  function drawCleanSun(ctx, w) {
    const sx = w - 76;
    const sy = 166;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 86);
    glow.addColorStop(0, "rgba(253, 224, 71, 0.72)");
    glow.addColorStop(0.5, "rgba(245, 158, 11, 0.2)");
    glow.addColorStop(1, "rgba(245, 158, 11, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, 86, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(sx, sy, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFluffyCloud(ctx, c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.s, c.s);
    ctx.fillStyle = "rgba(226, 232, 240, 0.35)";
    ctx.beginPath();
    ctx.roundRect(-34, 6, 104, 22, 11);
    ctx.fill();

    ctx.fillStyle = "rgba(248, 250, 252, 0.84)";
    ctx.beginPath();
    ctx.arc(-16, 6, 18, 0, Math.PI * 2);
    ctx.arc(6, -6, 25, 0, Math.PI * 2);
    ctx.arc(32, -2, 21, 0, Math.PI * 2);
    ctx.arc(52, 8, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCity(ctx, buildings, groundY) {
    for (const b of buildings) {
      const by = groundY - b.h;
      ctx.fillStyle = b.hue;
      ctx.beginPath();
      ctx.roundRect(b.x, by, b.w, b.h, [6, 6, 0, 0]);
      ctx.fill();

      ctx.fillStyle = "rgba(245, 211, 136, 0.45)";
      for (let wy = by + 12; wy < groundY - 16; wy += 16) {
        for (let wx = b.x + 8; wx < b.x + b.w - 12; wx += 14) {
          if (((wx + wy) % 4) !== 0) ctx.fillRect(wx, wy, 6, 8);
        }
      }
    }
  }

  function drawPipe(ctx, x, y, w, h, isTop) {
    if (h <= 0) return;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, "#1c2230");
    grad.addColorStop(0.28, "#b45309");
    grad.addColorStop(0.55, "#f5d388");
    grad.addColorStop(0.82, "#92400e");
    grad.addColorStop(1, "#111622");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#090c12";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    const capH = 22;
    const capX = x - 5;
    const capW = w + 10;
    const capY = isTop ? y + h - capH : y;
    ctx.fillStyle = "#dca943";
    ctx.beginPath();
    ctx.roundRect(capX, capY, capW, capH, 5);
    ctx.fill();
    ctx.strokeStyle = "#090c12";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawHelicopter(ctx, s) {
    const tilt = s.over ? 0.42 : Math.max(-0.28, Math.min(0.35, s.vy * 0.042));
    ctx.save();
    ctx.translate(s.heliX, s.heliY);
    ctx.rotate(tilt);

    // Tail boom
    ctx.fillStyle = "#b91c1c";
    ctx.beginPath();
    ctx.moveTo(-12, -2);
    ctx.lineTo(-32, -6);
    ctx.lineTo(-32, 3);
    ctx.lineTo(-12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#090c12";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Tail rotor
    ctx.save();
    ctx.translate(-32, -2);
    ctx.rotate(s.rotorPhase * 1.4);
    ctx.fillStyle = "#fde68a";
    ctx.fillRect(-2, -9, 4, 18);
    ctx.restore();

    // Landing skids
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, 14);
    ctx.lineTo(18, 14);
    ctx.moveTo(-6, 9);
    ctx.lineTo(-6, 14);
    ctx.moveTo(10, 9);
    ctx.lineTo(10, 14);
    ctx.stroke();

    // Body
    const bodyGrad = ctx.createLinearGradient(0, -13, 0, 12);
    bodyGrad.addColorStop(0, "#fde68a");
    bodyGrad.addColorStop(0.45, "#e11d48");
    bodyGrad.addColorStop(1, "#881337");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(3, 0, 19, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#090c12";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cockpit glass
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.ellipse(11, -2, 7.5, 6.5, 0, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fill();
    ctx.strokeStyle = "#090c12";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Rotor mast & spinning blades (only while alive)
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(1, -18, 4, 6);
    if (!s.over) {
      const span = 24 * Math.abs(Math.cos(s.rotorPhase));
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(3 - span, -18);
      ctx.lineTo(3 + span, -18);
      ctx.stroke();
    }

    ctx.restore();

    for (const d of s.debris) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.color;
      ctx.fillRect(-d.len * 0.5, -2.5, d.len, 5);
      ctx.restore();
    }
  }

  function drawSky(ts) {
    if (!skyState || !canvasEl) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(2, Math.max(0.5, (ts - lastTs) / 16.6667));
    lastTs = ts;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const ctx = canvasEl.getContext("2d");
    const s = skyState;

    stepSky(w, h, dt);

    const groundY = h - 134;
    // Gambling dark-gold sky backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, "#0b1120");
    skyGrad.addColorStop(0.58, "#162642");
    skyGrad.addColorStop(1, "#2b2530");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, groundY);

    drawCleanSun(ctx, w);
    for (const c of s.scenery.clouds) drawFluffyCloud(ctx, c);
    drawCity(ctx, s.scenery.buildings, groundY);

    for (const p of s.pipes) {
      drawPipe(ctx, p.x, 0, 64, p.topH, true);
      drawPipe(ctx, p.x, p.topH + p.gap, 64, groundY - (p.topH + p.gap), false);
    }

    ctx.fillStyle = "#141923";
    ctx.fillRect(0, groundY + 14, w, h - (groundY + 14));
    ctx.fillStyle = "#dca943";
    ctx.fillRect(0, groundY, w, 14);
    ctx.fillStyle = "#0c0f15";
    for (let gx = -32 + s.scenery.groundOffset; gx < w + 32; gx += 32) {
      ctx.fillRect(gx, groundY + 2, 16, 10);
    }

    drawHelicopter(ctx, s);

    if (s.over) {
      ctx.fillStyle = "rgba(9,12,18,0.86)";
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - 158, h * 0.39, 316, 114, 16);
      ctx.fill();
      ctx.strokeStyle = "#f5d388";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = s.cashedOut ? "#4ade80" : "#f87171";
      ctx.font = "900 22px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(s.cashedOut ? `CASHED ${s.cashoutPayout}` : "CRASHED", w * 0.5, h * 0.39 + 40);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 13.5px system-ui,sans-serif";
      const info = s.cashedOut
        ? `Locked ${s.multiplier.toFixed(2)}x • Tap to Retry`
        : `Lost ${s.bet} at ${s.multiplier.toFixed(2)}x • Tap to Retry`;
      ctx.fillText(info, w * 0.5, h * 0.39 + 76);
    }

    skyRaf = requestAnimationFrame(drawSky);
  }

  window.SkyMultiplierGame = { open: openSkyGame, close: closeSkyGame };

  const origSelectGame = window.selectGame;
  window.selectGame = function (id) {
    if (id === "flappy") {
      if (Array.isArray(window.GAMES) && typeof window.renderLobby === "function") {
        window.activeGame = window.GAMES[0];
        window.renderLobby();
      }
      openSkyGame();
      return;
    }
    if (typeof origSelectGame === "function") origSelectGame(id);
    if (window.statusToast) {
      window.statusToast.style.display = "block";
      window.statusToast.textContent = "LOCKED • COMING SOON";
    }
  };
})();
