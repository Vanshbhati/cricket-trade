(() => {
  let skyRaf = null;
  let skyState = null;
  let overlayEl = null;
  let canvasEl = null;
  let scoreEl = null;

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
      <div style="position:absolute;top:14px;left:14px;right:14px;z-index:10;display:flex;align-items:center;justify-content:space-between;pointer-events:none;">
        <button id="skyExitBtn" type="button" style="pointer-events:auto;background:rgba(12,15,21,0.78);color:#ffffff;border:1px solid rgba(245,211,136,0.75);border-radius:10px;padding:9px 14px;font-weight:800;font-size:12px;letter-spacing:0.6px;cursor:pointer;">EXIT</button>
        <div id="skyScoreHud" style="background:rgba(12,15,21,0.78);color:#f5d388;border:1px solid rgba(245,211,136,0.75);border-radius:10px;padding:9px 14px;font-weight:900;font-size:14px;letter-spacing:0.8px;font-variant-numeric:tabular-nums;">0</div>
      </div>
    `;

    document.body.appendChild(overlayEl);
    canvasEl = overlayEl.querySelector("#skyCanvas");
    scoreEl = overlayEl.querySelector("#skyScoreHud");

    overlayEl.querySelector("#skyExitBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      closeSkyGame();
    });

    canvasEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      flapSky(true);
    });

    window.addEventListener("keydown", (e) => {
      if (overlayEl && overlayEl.style.display === "block" && e.code === "Space") {
        e.preventDefault();
        flapSky(true);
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

  function createScenery(w, h) {
    const groundY = h - 86;
    const clouds = [
      { x: w * 0.15, y: h * 0.16, s: 0.95, v: 0.35 },
      { x: w * 0.58, y: h * 0.12, s: 1.12, v: 0.25 },
      { x: w * 0.88, y: h * 0.23, s: 0.8, v: 0.42 }
    ];
    const buildings = [];
    let bx = 0;
    while (bx < w + 240) {
      const bw = 46 + ((bx * 17) % 34);
      const bh = 70 + ((bx * 29) % 85);
      buildings.push({ x: bx, w: bw, h: bh });
      bx += bw + 6;
    }
    return { clouds, buildings, groundY, groundOffset: 0, sunAngle: 0 };
  }

  function spawnBrokenWings(x, y) {
    return [
      { x: x - 4, y: y - 2, vx: -3.6, vy: -5.4, rot: -0.3, vr: -0.18, len: 15, color: "#ffe28a" },
      { x: x - 8, y: y + 3, vx: -2.2, vy: -3.8, rot: 0.4, vr: 0.16, len: 12, color: "#f5b82e" },
      { x: x + 2, y: y - 4, vx: 2.1, vy: -4.6, rot: 0.2, vr: 0.2, len: 10, color: "#fff0a8" }
    ];
  }

  function openSkyGame() {
    ensureOverlay();
    if (skyRaf) {
      cancelAnimationFrame(skyRaf);
      skyRaf = null;
    }

    overlayEl.style.display = "block";
    setScrollLock(true);
    resizeCanvas();

    const w = window.innerWidth;
    const h = window.innerHeight;
    const scenery = createScenery(w, h);

    skyState = {
      running: false,
      over: false,
      scoreFloat: 0,
      score: 0,
      birdX: Math.min(120, w * 0.26),
      birdY: scenery.groundY * 0.46,
      birdVy: 0,
      wingPhase: 0,
      brokenWings: [],
      pipes: [],
      frame: 0,
      speed: 2.7,
      scenery
    };

    scoreEl.textContent = "0";
    drawSky();
  }

  function closeSkyGame() {
    if (skyRaf) cancelAnimationFrame(skyRaf);
    skyRaf = null;
    if (overlayEl) overlayEl.style.display = "none";
    setScrollLock(false);
  }

  function flapSky(fromBtn = false) {
    if (!skyState) return;
    if (skyState.over) {
      openSkyGame();
      return;
    }
    if (fromBtn) skyState.running = true;
    skyState.running = true;
    skyState.birdVy = -7.6;
    skyState.wingPhase = 0.7;
  }

  function triggerCrash() {
    const s = skyState;
    if (!s || s.over) return;
    s.over = true;
    s.brokenWings = spawnBrokenWings(s.birdX, s.birdY);
  }

  function birdHitPipe(y, r, topH, gap) {
    return (y - r < topH) || (y + r > topH + gap);
  }

  function stepSky(w, h) {
    const s = skyState;
    const sc = s.scenery;
    const groundY = h - 86;
    sc.groundY = groundY;

    const scrollSpeed = s.over ? 0 : (s.running ? s.speed : 1.1);
    sc.sunAngle += 0.007;
    sc.groundOffset = (sc.groundOffset + scrollSpeed) % 30;

    for (const c of sc.clouds) {
      c.x -= c.v + scrollSpeed * 0.14;
      if (c.x < -100) {
        c.x = w + 70;
        c.y = 50 + Math.random() * (groundY * 0.32);
      }
    }

    const totalCityW = sc.buildings.reduce((sum, b) => sum + b.w + 6, 0);
    for (const b of sc.buildings) {
      b.x -= scrollSpeed * 0.35;
      if (b.x + b.w < -12) b.x += totalCityW;
    }

    if (s.over) {
      for (const bw of s.brokenWings) {
        bw.vy += 0.34;
        bw.x += bw.vx;
        bw.y += bw.vy;
        bw.rot += bw.vr;
        if (bw.y > groundY - 4) {
          bw.y = groundY - 4;
          bw.vy *= -0.35;
          bw.vx *= 0.75;
        }
      }
      if (s.birdY + 15 < groundY) {
        s.birdVy += 0.45;
        s.birdY = Math.min(groundY - 15, s.birdY + s.birdVy);
      }
      return;
    }

    if (!s.running) return;

    s.frame++;
    s.wingPhase += 0.35;
    s.birdVy += 0.38;
    s.birdY += s.birdVy;

    // Subway Surfers style smooth speed score
    s.speed = Math.min(5.6, 2.7 + s.score * 0.00022);
    s.scoreFloat += 1.65 * (s.speed / 2.7);
    const nextScore = Math.floor(s.scoreFloat);
    if (nextScore !== s.score) {
      s.score = nextScore;
      scoreEl.textContent = String(s.score);
    }

    const gap = Math.max(126, Math.min(168, groundY * 0.28));
    const pipeW = 62;
    const spawnEvery = Math.max(76, Math.round(255 / s.speed));

    if (s.frame % spawnEvery === 1) {
      const topH = 64 + Math.random() * Math.max(80, groundY - gap - 150);
      s.pipes.push({ x: w + 16, topH, gap, passed: false });
    }

    const r = 14;
    for (const p of s.pipes) {
      p.x -= s.speed;
      if (!p.passed && p.x + pipeW < s.birdX) {
        p.passed = true;
        s.scoreFloat += 35;
        s.score = Math.floor(s.scoreFloat);
        scoreEl.textContent = String(s.score);
      }
      const inX = s.birdX + r > p.x && s.birdX - r < p.x + pipeW;
      if (inX && birdHitPipe(s.birdY, r, p.topH, p.gap)) {
        triggerCrash();
        return;
      }
    }
    s.pipes = s.pipes.filter((p) => p.x > -90);

    if (s.birdY + r >= groundY || s.birdY - r <= 0) {
      triggerCrash();
    }
  }

  function drawSun(ctx, w, angle) {
    const sx = w - 68;
    const sy = 96;
    ctx.save();
    ctx.translate(sx, sy);

    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 62);
    glow.addColorStop(0, "rgba(255, 232, 148, 0.7)");
    glow.addColorStop(1, "rgba(255, 214, 92, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(255, 238, 174, 0.75)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      ctx.lineTo(Math.cos(a) * 37, Math.sin(a) * 37);
      ctx.stroke();
    }
    ctx.restore();

    const sunGrad = ctx.createRadialGradient(-5, -5, 3, 0, 0, 23);
    sunGrad.addColorStop(0, "#fff9dc");
    sunGrad.addColorStop(1, "#f5b82e");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCloud(ctx, c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.s, c.s);
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.arc(20, -7, 23, 0, Math.PI * 2);
    ctx.arc(42, 0, 18, 0, Math.PI * 2);
    ctx.roundRect(-20, 0, 80, 19, 9);
    ctx.fill();
    ctx.restore();
  }

  function drawPipe(ctx, x, y, w, h, isTop) {
    if (h <= 0) return;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, "#245414");
    grad.addColorStop(0.25, "#74ca29");
    grad.addColorStop(0.5, "#c2ef62");
    grad.addColorStop(0.78, "#529b1b");
    grad.addColorStop(1, "#1a3e0e");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#14300a";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    const capH = 22;
    const capX = x - 5;
    const capW = w + 10;
    const capY = isTop ? y + h - capH : y;
    const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
    capGrad.addColorStop(0, "#204b12");
    capGrad.addColorStop(0.25, "#83da32");
    capGrad.addColorStop(0.52, "#f5d388");
    capGrad.addColorStop(0.8, "#55a01d");
    capGrad.addColorStop(1, "#16350c");
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.roundRect(capX, capY, capW, capH, 5);
    ctx.fill();
    ctx.strokeStyle = "#14300a";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawSimpleBird(ctx, s) {
    const tilt = s.over ? 0.55 : Math.max(-0.45, Math.min(0.78, s.birdVy * 0.06));
    ctx.save();
    ctx.translate(s.birdX, s.birdY);
    ctx.rotate(tilt);

    // Simple clean body
    ctx.fillStyle = "#f5c23b";
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#141820";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Clean wing only while alive
    if (!s.over) {
      const wy = Math.sin(s.wingPhase) * 4.5;
      ctx.fillStyle = "#fff1b8";
      ctx.beginPath();
      ctx.ellipse(-4, wy, 8.5, 4.8, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#141820";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Beak
    ctx.fillStyle = "#ff6b2b";
    ctx.beginPath();
    ctx.moveTo(13, -3);
    ctx.lineTo(23, 1);
    ctx.lineTo(13, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#141820";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(7, -4, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0c0f15";
    ctx.beginPath();
    ctx.arc(8.4, -4, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Broken wings flying off on crash
    for (const bw of s.brokenWings) {
      ctx.save();
      ctx.translate(bw.x, bw.y);
      ctx.rotate(bw.rot);
      ctx.fillStyle = bw.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, bw.len * 0.55, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#141820";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSky() {
    if (!skyState || !canvasEl) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ctx = canvasEl.getContext("2d");
    const s = skyState;

    stepSky(w, h);

    const groundY = h - 86;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, "#1578b8");
    skyGrad.addColorStop(0.6, "#4ec0ca");
    skyGrad.addColorStop(1, "#c4f0f3");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, groundY);

    drawSun(ctx, w, s.scenery.sunAngle);
    for (const c of s.scenery.clouds) drawCloud(ctx, c);

    for (const b of s.scenery.buildings) {
      const by = groundY - b.h;
      ctx.fillStyle = "#5c98ad";
      ctx.fillRect(b.x, by, b.w, b.h);
      ctx.fillStyle = "rgba(255,246,204,0.38)";
      for (let wy = by + 10; wy < groundY - 14; wy += 16) {
        for (let wx = b.x + 8; wx < b.x + b.w - 10; wx += 14) {
          if (((wx + wy) % 3) !== 0) ctx.fillRect(wx, wy, 5, 7);
        }
      }
    }

    for (const p of s.pipes) {
      drawPipe(ctx, p.x, 0, 62, p.topH, true);
      drawPipe(ctx, p.x, p.topH + p.gap, 62, groundY - (p.topH + p.gap), false);
    }

    ctx.fillStyle = "#d9ca8e";
    ctx.fillRect(0, groundY + 14, w, h - (groundY + 14));
    ctx.fillStyle = "#4fa321";
    ctx.fillRect(0, groundY, w, 14);
    ctx.fillStyle = "#88db35";
    for (let gx = -30 + s.scenery.groundOffset; gx < w + 30; gx += 30) {
      ctx.fillRect(gx, groundY + 2, 16, 10);
    }

    drawSimpleBird(ctx, s);

    if (!s.running && !s.over) {
      ctx.fillStyle = "rgba(12,15,21,0.62)";
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - 145, h * 0.45, 290, 56, 12);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 14px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TAP OR SPACE TO START", w * 0.5, h * 0.45 + 34);
    }

    if (s.over) {
      ctx.fillStyle = "rgba(12,15,21,0.78)";
      ctx.beginPath();
      ctx.roundRect(w * 0.5 - 145, h * 0.42, 290, 92, 14);
      ctx.fill();
      ctx.strokeStyle = "#f5d388";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = "#f5d388";
      ctx.font = "900 20px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("OUT", w * 0.5, h * 0.42 + 36);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 13.5px system-ui,sans-serif";
      ctx.fillText(`Score: ${s.score} • Tap to Retry`, w * 0.5, h * 0.42 + 68);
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
