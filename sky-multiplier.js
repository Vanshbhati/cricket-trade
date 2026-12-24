(() => {
  const DEMO_BAL_KEY = "w2e_demo_bal";
  let skyRaf = null;
  let lastTs = 0;
  let skyState = null;
  let overlayEl = null;
  let canvasEl = null;
  let blurLayerEl = null;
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
      "background:#0c0f15;overflow:hidden;touch-action:none;user-select:none;"
    ].join("");

    overlayEl.innerHTML = `
      <canvas id="skyCanvas" style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;"></canvas>

      <div id="skyPreBlur" style="position:absolute;inset:0;bottom:118px;z-index:6;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(12,15,21,0.34);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);pointer-events:none;">
        <div style="background:rgba(12,15,21,0.84);border:1.5px solid #f5d388;border-radius:16px;padding:16px 20px;text-align:center;max-width:320px;">
          <div style="color:#f5d388;font-weight:900;font-size:14px;letter-spacing:0.9px;text-transform:uppercase;">Choose Your Bet</div>
          <div style="color:#e2e8f0;font-size:12.5px;margin-top:6px;line-height:1.45;">Tap <b>HALF BET</b> or <b>ALL IN</b> below to start</div>
        </div>
      </div>

      <div style="position:absolute;top:14px;left:14px;right:14px;z-index:10;display:flex;align-items:flex-start;justify-content:space-between;pointer-events:none;">
        <button id="skyExitBtn" type="button" style="pointer-events:auto;background:linear-gradient(180deg,#ef4444,#b91c1c);color:#ffffff;border:1px solid #fca5a5;border-radius:12px;padding:10px 16px;font-weight:900;font-size:12.5px;letter-spacing:0.8px;box-shadow:0 8px 20px rgba(185,28,28,0.45);cursor:pointer;">EXIT</button>

        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
          <div id="skyBalHud" style="background:linear-gradient(180deg,#1d2433,#0f131b);color:#f5d388;border:1px solid #dca943;border-radius:12px;padding:8px 14px;font-weight:900;font-size:13px;letter-spacing:0.6px;box-shadow:0 8px 18px rgba(0,0,0,0.35);font-variant-numeric:tabular-nums;">BAL 1000</div>
          <div id="skyScoreHud" style="background:rgba(12,15,21,0.78);color:#ffffff;border:1px solid rgba(255,255,255,0.22);border-radius:10px;padding:6px 12px;font-weight:800;font-size:13px;letter-spacing:0.6px;font-variant-numeric:tabular-nums;">SCORE 0</div>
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
    scoreEl = overlayEl.querySelector("#skyScoreHud");
    halfBtn = overlayEl.querySelector("#skyHalfBetBtn");
    allBtn = overlayEl.querySelector("#skyAllInBtn");

    overlayEl.querySelector("#skyExitBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      closeSkyGame();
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
      flapSky();
    });

    window.addEventListener("keydown", (e) => {
      if (overlayEl && overlayEl.style.display === "block" && e.code === "Space") {
        e.preventDefault();
        flapSky();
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
    if (!skyState || !halfBtn || !allBtn || !blurLayerEl) return;
    const locked = skyState.running || skyState.over;
    halfBtn.disabled = locked || skyState.balance <= 0;
    allBtn.disabled = locked || skyState.balance <= 0;
    const alpha = locked ? "0.48" : "1";
    halfBtn.style.opacity = alpha;
    allBtn.style.opacity = alpha;
    blurLayerEl.style.display = (!skyState.running && !skyState.over) ? "flex" : "none";
  }

  function placeBet(mode) {
    if (!skyState || skyState.running || skyState.over) return;
    const bal = skyState.balance;
    if (bal <= 0) return;
    const stake = mode === "half" ? Math.max(1, Math.floor(bal / 2)) : bal;
    skyState.bet = stake;
    skyState.balance = bal - stake;
    writeBalance(skyState.balance);
    skyState.running = true;
    skyState.birdVy = -7.6;
    skyState.wingPhase = 0.8;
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
        hue: idx % 2 === 0 ? "#4c7d96" : "#3f6c85"
      });
      bx += bw + 8;
      idx++;
    }
    return { clouds, buildings, groundY, groundOffset: 0 };
  }

  function spawnBrokenWings(x, y) {
    return [
      { x: x - 3, y: y - 2, vx: -4.0, vy: -5.4, rot: -0.35, vr: -0.22, len: 12, color: "#fff1b8" },
      { x: x - 6, y: y + 2, vx: -2.2, vy: -3.8, rot: 0.45, vr: 0.18, len: 10, color: "#f5b82e" },
      { x: x + 2, y: y - 3, vx: 2.2, vy: -4.4, rot: 0.2, vr: 0.24, len: 9, color: "#fde68a" }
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
      balance: bal,
      bet: 0,
      scoreFloat: 0,
      score: 0,
      birdX: Math.min(114, w * 0.25),
      birdY: scenery.groundY * 0.46,
      birdVy: 0,
      wingPhase: 0,
      brokenWings: [],
      pipes: [],
      spawnDist: 0,
      baseSpeed: 2.8,
      speed: 2.8,
      scenery
    };

    balEl.textContent = `BAL ${bal}`;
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

  function flapSky() {
    if (!skyState) return;
    if (skyState.over) {
      openSkyGame();
      return;
    }
    if (!skyState.running) return;
    skyState.birdVy = -7.6;
    skyState.wingPhase = 0.8;
  }

  function triggerCrash() {
    const s = skyState;
    if (!s || s.over) return;
    s.over = true;
    s.brokenWings = spawnBrokenWings(s.birdX, s.birdY);
    syncOverlayUi();
  }

  function birdHitPipe(y, r, topH, gap) {
    return (y - r < topH) || (y + r > topH + gap);
  }

  function stepSky(w, h, dt) {
    const s = skyState;
    const sc = s.scenery;
    const groundY = h - 134;
    sc.groundY = groundY;

    const scrollSpeed = s.over ? 0 : (s.running ? s.speed : 0.85);
    sc.groundOffset = (sc.groundOffset + scrollSpeed * dt) % 32;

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
      for (const bw of s.brokenWings) {
        bw.vy += 0.34 * dt;
        bw.x += bw.vx * dt;
        bw.y += bw.vy * dt;
        bw.rot += bw.vr * dt;
        if (bw.y > groundY - 4) {
          bw.y = groundY - 4;
          bw.vy *= -0.32;
          bw.vx *= 0.72;
        }
      }
      if (s.birdY + 12 < groundY) {
        s.birdVy += 0.45 * dt;
        s.birdY = Math.min(groundY - 12, s.birdY + s.birdVy * dt);
      }
      return;
    }

    if (!s.running) return;

    s.wingPhase += 0.36 * dt;
    s.birdVy += 0.37 * dt;
    s.birdY += s.birdVy * dt;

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

    const gap = Math.max(126, Math.min(168, groundY * 0.28));
    const pipeW = 64;
    const pipeSpacing = Math.max(245, 220 + s.speed * 14);

    s.spawnDist += s.speed * dt;
    if (s.spawnDist >= pipeSpacing) {
      s.spawnDist = 0;
      const topH = 68 + Math.random() * Math.max(85, groundY - gap - 165);
      s.pipes.push({ x: w + 18, topH, gap, passed: false });
    }

    const r = 11;
    for (const p of s.pipes) {
      p.x -= s.speed * dt;
      if (!p.passed && p.x + pipeW < s.birdX) {
        p.passed = true;
        s.scoreFloat += 35;
        s.score = Math.floor(s.scoreFloat);
        scoreEl.textContent = `SCORE ${s.score}`;
      }
      const inX = s.birdX + r > p.x && s.birdX - r < p.x + pipeW;
      if (inX && birdHitPipe(s.birdY, r, p.topH, p.gap)) {
        triggerCrash();
        return;
      }
    }
    s.pipes = s.pipes.filter((p) => p.x > -96);

    if (s.birdY + r >= groundY || s.birdY - r <= 0) {
      triggerCrash();
    }
  }

  function drawCleanSun(ctx, w) {
    const sx = w - 76;
    const sy = 158;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 86);
    glow.addColorStop(0, "rgba(255, 240, 170, 0.92)");
    glow.addColorStop(0.45, "rgba(251, 191, 36, 0.28)");
    glow.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, 86, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(sx, sy, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFluffyCloud(ctx, c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.s, c.s);

    ctx.fillStyle = "rgba(186, 224, 236, 0.72)";
    ctx.beginPath();
    ctx.roundRect(-34, 6, 104, 22, 11);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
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

      if (b.roof === 1) {
        ctx.fillStyle = "#334155";
        ctx.fillRect(b.x + b.w * 0.25, by - 8, b.w * 0.5, 8);
      } else if (b.roof === 2) {
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.5, by);
        ctx.lineTo(b.x + b.w * 0.5, by - 22);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(254, 240, 138, 0.55)";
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
    grad.addColorStop(0, "#1f4d13");
    grad.addColorStop(0.26, "#65bd24");
    grad.addColorStop(0.52, "#b8ea5b");
    grad.addColorStop(0.8, "#478d18");
    grad.addColorStop(1, "#17390d");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#122b0a";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    const capH = 22;
    const capX = x - 5;
    const capW = w + 10;
    const capY = isTop ? y + h - capH : y;
    const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
    capGrad.addColorStop(0, "#1b4510");
    capGrad.addColorStop(0.25, "#77cf2d");
    capGrad.addColorStop(0.52, "#f5d388");
    capGrad.addColorStop(0.8, "#4f961b");
    capGrad.addColorStop(1, "#13300a");
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.roundRect(capX, capY, capW, capH, 5);
    ctx.fill();
    ctx.strokeStyle = "#122b0a";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawBird(ctx, s) {
    const tilt = s.over ? 0.58 : Math.max(-0.42, Math.min(0.7, s.birdVy * 0.055));
    ctx.save();
    ctx.translate(s.birdX, s.birdY);
    ctx.rotate(tilt);

    // Compact clean body
    const bodyGrad = ctx.createLinearGradient(0, -11, 0, 11);
    bodyGrad.addColorStop(0, "#fff0a6");
    bodyGrad.addColorStop(0.55, "#f5b82e");
    bodyGrad.addColorStop(1, "#d97706");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13.5, 10.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Clean wing only while alive
    if (!s.over) {
      const wy = Math.sin(s.wingPhase) * 3.2;
      ctx.fillStyle = "#fffbeb";
      ctx.beginPath();
      ctx.ellipse(-3.5, wy + 1, 6.2, 3.6, -0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Crisp beak
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(10.5, -2.6);
    ctx.lineTo(19, 0.8);
    ctx.lineTo(10.5, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Clean eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(5.5, -3.2, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(6.7, -3.2, 1.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    for (const bw of s.brokenWings) {
      ctx.save();
      ctx.translate(bw.x, bw.y);
      ctx.rotate(bw.rot);
      ctx.fillStyle = bw.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, bw.len * 0.5, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 1.4;
      ctx.stroke();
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
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, "#0ea5e9");
    skyGrad.addColorStop(0.55, "#67e8f9");
    skyGrad.addColorStop(1, "#e0f2fe");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, groundY);

    drawCleanSun(ctx, w);
    for (const c of s.scenery.clouds) drawFluffyCloud(ctx, c);
    drawCity(ctx, s.scenery.buildings, groundY);

    for (const p of s.pipes) {
      drawPipe(ctx, p.x, 0, 64, p.topH, true);
      drawPipe(ctx, p.x, p.topH + p.gap, 64, groundY - (p.topH + p.gap), false);
    }

    ctx.fillStyle = "#cdb87d";
    ctx.fillRect(0, groundY + 14, w, h - (groundY + 14));
    ctx.fillStyle = "#4fa321";
    ctx.fillRect(0, groundY, w, 14);
    ctx.fillStyle = "#84cc16";
    for (let gx = -32 + s.scenery.groundOffset; gx < w + 32; gx += 32) {
      ctx.fillRect(gx, groundY + 2, 17, 10);
    }

    drawBird(ctx, s);

    if (s.over) {
      ctx.fillStyle = "rgba(12,15,21,0.82)";
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - 152, h * 0.41, 304, 102, 16);
      ctx.fill();
      ctx.strokeStyle = "#f5d388";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = "#f5d388";
      ctx.font = "900 22px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("OUT", w * 0.5, h * 0.41 + 38);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 13.5px system-ui,sans-serif";
      const betTxt = s.bet > 0 ? ` • Bet: ${s.bet}` : "";
      ctx.fillText(`Score: ${s.score}${betTxt} • Tap to Retry`, w * 0.5, h * 0.41 + 72);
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
