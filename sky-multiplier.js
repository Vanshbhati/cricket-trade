(() => {
  const DEMO_BAL_KEY = "w2e_demo_bal";
  const TEST_DEFAULT_BAL = 1000;
  let skyRaf = null;
  let lastTs = 0;
  let skyState = null;
  let overlayEl = null;
  let canvasEl = null;
  let balEl = null;
  let scoreEl = null;
  let halfBtn = null;
  let allBtn = null;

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

      <div style="position:absolute;left:0;right:0;bottom:0;height:112px;z-index:10;display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;background:#0c0f15;border-top:2px solid rgba(245,211,136,0.45);">
        <button id="skyHalfBetBtn" type="button" style="width:100%;height:100%;border-radius:14px;border:2px solid #fde68a;background:linear-gradient(180deg,#f59e0b,#b45309);color:#0c0f15;font-weight:900;font-size:16px;letter-spacing:0.9px;cursor:pointer;">HALF BET</button>
        <button id="skyAllInBtn" type="button" style="width:100%;height:100%;border-radius:14px;border:2px solid #fecaca;background:linear-gradient(180deg,#e11d48,#881337);color:#ffffff;font-weight:900;font-size:16px;letter-spacing:0.9px;cursor:pointer;">ALL IN</button>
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
    if (skyState.over) {
      openSkyGame(true);
      return;
    }
    skyState.bet = mode === "half" ? Math.max(100, Math.floor(skyState.balance / 2)) : Math.max(100, skyState.balance);
    skyState.running = true;
    skyState.vy = -4.2;
  }

  function spawnDebris(x, y) {
    return [
      { x: x - 4, y: y - 14, vx: -4.2, vy: -5.2, rot: -0.2, vr: -0.25, len: 22, color: "#15803d" },
      { x: x + 6, y: y - 12, vx: 3.6, vy: -4.5, rot: 0.3, vr: 0.22, len: 18, color: "#facc15" },
      { x: x - 14, y: y + 2, vx: -2.8, vy: -3.1, rot: 0.4, vr: 0.16, len: 12, color: "#16a34a" }
    ];
  }

  function openSkyGame(autoStart = true) {
    ensureOverlay();
    if (skyRaf) cancelAnimationFrame(skyRaf);
    skyRaf = null;
    lastTs = 0;

    overlayEl.style.display = "block";
    setScrollLock(true);
    resizeCanvas();

    const w = window.innerWidth;
    const h = window.innerHeight;
    const groundY = h - 196;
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
      heliY: groundY * 0.44,
      vy: autoStart ? -2.2 : 0,
      rotorPhase: 0,
      debris: [],
      pipes: [],
      spawnDist: 0,
      baseSpeed: 2.75,
      speed: 2.75,
      bgOffset: 0,
      cloudOffset: 0,
      groundOffset: 0
    };

    balEl.textContent = `BAL ${bal}`;
    scoreEl.textContent = "SCORE 0";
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
      openSkyGame(true);
      return;
    }
    if (!skyState.running) skyState.running = true;
    // Crisp, buttery arcade helicopter lift
    skyState.vy = Math.max(-6.8, skyState.vy * 0.38 - 4.35);
  }

  function triggerCrash() {
    const s = skyState;
    if (!s || s.over) return;
    s.over = true;
    s.debris = spawnDebris(s.heliX, s.heliY);
  }

  function heliHitPipe(y, r, topH, gap) {
    return (y - r < topH) || (y + r > topH + gap);
  }

  function stepSky(w, h, dt) {
    const s = skyState;
    const groundY = h - 196;
    const scrollSpeed = s.over ? 0 : (s.running ? s.speed : 0.9);

    s.cloudOffset = (s.cloudOffset + scrollSpeed * 0.16 * dt) % 240;
    s.bgOffset = (s.bgOffset + scrollSpeed * 0.35 * dt) % 260;
    s.groundOffset = (s.groundOffset + scrollSpeed * dt) % 48;
    s.rotorPhase += (s.over ? 0.12 : 0.62) * dt;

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

    // Smooth gravity + damping so flight feels fun & controllable
    s.vy += 0.22 * dt;
    s.vy *= Math.pow(0.986, dt);
    s.vy = Math.max(-7.2, Math.min(6.6, s.vy));
    s.heliY += s.vy * dt;

    // Smooth speed doubling every 3000 score
    const tier = Math.floor(s.score / 3000);
    const tierStart = tier * 3000;
    const progressInTier = Math.min(1, (s.score - tierStart) / 600);
    const prevMult = Math.pow(2, Math.max(0, tier - 1));
    const currMult = Math.pow(2, tier);
    const mult = tier === 0 ? 1 : prevMult + (currMult - prevMult) * progressInTier;
    const targetSpeed = Math.min(20, s.baseSpeed * mult);
    s.speed += (targetSpeed - s.speed) * Math.min(1, 0.04 * dt);

    s.scoreFloat += 1.9 * (s.speed / s.baseSpeed) * dt;
    const nextScore = Math.floor(s.scoreFloat);
    if (nextScore !== s.score) {
      s.score = nextScore;
      scoreEl.textContent = `SCORE ${s.score}`;
    }

    // Wide middle gap for enjoyable flow
    const gap = Math.max(150, Math.min(194, groundY * 0.33));
    const pipeW = 70;
    const pipeSpacing = Math.max(255, 232 + s.speed * 13);

    s.spawnDist += s.speed * dt;
    if (s.spawnDist >= pipeSpacing) {
      s.spawnDist = 0;
      const topH = 56 + Math.random() * Math.max(70, groundY - gap - 132);
      s.pipes.push({ x: w + 20, topH, gap, passed: false });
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
    s.pipes = s.pipes.filter((p) => p.x > -100);

    if (s.heliY + r >= groundY || s.heliY - r <= 0) {
      triggerCrash();
    }
  }

  function drawPixelClouds(ctx, w, groundY, offset) {
    ctx.fillStyle = "#eaf9f7";
    for (let x = -offset; x < w + 260; x += 240) {
      const cy = groundY - 124;
      ctx.fillRect(x, cy, 48, 80);
      ctx.fillRect(x + 28, cy - 22, 60, 102);
      ctx.fillRect(x + 76, cy - 6, 52, 86);
      ctx.fillRect(x + 124, cy - 26, 68, 106);
      ctx.fillRect(x + 186, cy + 4, 58, 76);
    }
  }

  function drawCitySilhouette(ctx, w, groundY, offset) {
    for (let base = -offset; base < w + 280; base += 260) {
      const buildings = [
        { dx: 0, bw: 44, bh: 74 },
        { dx: 50, bw: 36, bh: 92 },
        { dx: 92, bw: 48, bh: 68 },
        { dx: 146, bw: 40, bh: 88 },
        { dx: 192, bw: 56, bh: 72 }
      ];
      for (const b of buildings) {
        const bx = base + b.dx;
        const by = groundY - b.bh - 18;
        ctx.fillStyle = "#dff7f4";
        ctx.fillRect(bx, by, b.bw, b.bh);
        ctx.strokeStyle = "#8ed2d6";
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, b.bw, b.bh);

        ctx.fillStyle = "#a9dfe2";
        for (let wy = by + 10; wy < groundY - 30; wy += 16) {
          for (let wx = bx + 7; wx < bx + b.bw - 9; wx += 13) {
            ctx.fillRect(wx, wy, 7, 10);
          }
        }
      }
    }
  }

  function drawBushesAndField(ctx, w, groundY, offset) {
    // Bushes layer
    ctx.fillStyle = "#76c959";
    for (let x = -offset; x < w + 80; x += 48) {
      ctx.beginPath();
      ctx.arc(x + 24, groundY - 18, 22, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillRect(0, groundY - 22, w, 22);

    // Light green grass field strip
    ctx.fillStyle = "#95d96c";
    ctx.fillRect(0, groundY - 10, w, 10);
  }

  function drawGround(ctx, w, h, groundY, offset) {
    const bottomDockTop = h - 112;

    // Bright green grass border on top of ground
    ctx.fillStyle = "#59b527";
    ctx.fillRect(0, groundY, w, 14);
    ctx.strokeStyle = "#141815";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.moveTo(0, groundY + 14);
    ctx.lineTo(w, groundY + 14);
    ctx.stroke();

    // Brown dirt with wavy wood texture
    ctx.fillStyle = "#c19257";
    ctx.fillRect(0, groundY + 14, w, bottomDockTop - (groundY + 14));

    ctx.strokeStyle = "#8a5f2b";
    ctx.lineWidth = 2.5;
    for (let row = 0; row < 2; row++) {
      const y = groundY + 30 + row * 18;
      ctx.beginPath();
      for (let x = -offset; x < w + 64; x += 48) {
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 24, y + (row % 2 === 0 ? 7 : -6), x + 48, y);
      }
      ctx.stroke();
    }

    // Sandy beige strip at very bottom above bet bar
    const sandY = bottomDockTop - 22;
    ctx.fillStyle = "#f4e6b8";
    ctx.fillRect(0, sandY, w, 22);
    ctx.fillStyle = "#d9c287";
    for (let x = -offset; x < w + 48; x += 48) {
      ctx.fillRect(x + 8, sandY + 8, 16, 4);
      ctx.fillRect(x + 28, sandY + 14, 12, 3);
    }
  }

  function drawPipe(ctx, x, y, w, h, isTop) {
    if (h <= 0) return;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, "#7ea92d");
    grad.addColorStop(0.28, "#d7ef86");
    grad.addColorStop(0.58, "#8cc43e");
    grad.addColorStop(1, "#5c8822");

    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);

    // Pipe lip/cap
    const capH = 22;
    const capX = x - 4;
    const capW = w + 8;
    const capY = isTop ? y + h - capH : y;
    const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
    capGrad.addColorStop(0, "#6f9926");
    capGrad.addColorStop(0.3, "#e4f6a1");
    capGrad.addColorStop(0.65, "#8cc43e");
    capGrad.addColorStop(1, "#4f771c");

    ctx.fillStyle = capGrad;
    ctx.fillRect(capX, capY, capW, capH);
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(capX, capY, capW, capH);
  }

  function drawCartoonHelicopter(ctx, s) {
    const tilt = s.over ? 0.45 : Math.max(-0.26, Math.min(0.34, s.vy * 0.042));
    ctx.save();
    ctx.translate(s.heliX, s.heliY);
    ctx.rotate(tilt);

    // Tail boom (matches yellow/green theme)
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-30, -5);
    ctx.lineTo(-30, 3);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Green tail fin + spinning tail rotor
    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.moveTo(-27, -5);
    ctx.lineTo(-34, -12);
    ctx.lineTo(-29, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(-31, -2);
    ctx.rotate(s.rotorPhase * 1.4);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-1.5, -8, 3, 16);
    ctx.strokeRect(-1.5, -8, 3, 16);
    ctx.restore();

    // Landing skids
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-12, 15);
    ctx.lineTo(17, 15);
    ctx.moveTo(-5, 10);
    ctx.lineTo(-5, 15);
    ctx.moveTo(9, 10);
    ctx.lineTo(9, 15);
    ctx.stroke();

    // Main yellow cartoon body
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.ellipse(3, 0, 18, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#111611";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Green cap / stripe on top
    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.ellipse(2, -7.5, 12, 5.5, 0, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Cockpit window
    ctx.fillStyle = "#a5f3fc";
    ctx.beginPath();
    ctx.ellipse(11, -1, 7.5, 6.2, 0, -Math.PI * 0.52, Math.PI * 0.52);
    ctx.fill();
    ctx.stroke();

    // Top rotor mast + flat spinning blades
    ctx.fillStyle = "#111611";
    ctx.fillRect(1, -19, 4, 7);
    if (!s.over) {
      const span = 26 * Math.abs(Math.cos(s.rotorPhase));
      ctx.fillStyle = "#15803d";
      ctx.fillRect(3 - span, -21, span * 2, 4);
      ctx.strokeRect(3 - span, -21, span * 2, 4);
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
    const dt = Math.min(2, Math.max(0.5, (ts - lastTs) / 16.6667));
    lastTs = ts;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const ctx = canvasEl.getContext("2d");
    const s = skyState;

    stepSky(w, h, dt);

    const groundY = h - 196;

    // Bright turquoise blue sky
    ctx.fillStyle = "#35a9ba";
    ctx.fillRect(0, 0, w, groundY);

    drawPixelClouds(ctx, w, groundY, s.cloudOffset);
    drawCitySilhouette(ctx, w, groundY, s.bgOffset);
    drawBushesAndField(ctx, w, groundY, s.bgOffset);

    for (const p of s.pipes) {
      drawPipe(ctx, p.x, 0, 70, p.topH, true);
      drawPipe(ctx, p.x, p.topH + p.gap, 70, groundY - (p.topH + p.gap), false);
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
