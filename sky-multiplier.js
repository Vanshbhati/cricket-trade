(() => {
  const SKY_BEST_KEY = "w2e_sky_best";
  let skyRaf = null;
  let skyState = null;
  let modalEl = null;
  let canvasEl = null;
  let hudEl = null;

  function ensureModal() {
    if (modalEl) return;

    modalEl = document.createElement("div");
    modalEl.id = "skyModal";
    modalEl.className = "modal-bg";
    modalEl.style.display = "none";
    modalEl.innerHTML = `
      <div class="modal" style="max-width:430px;padding:14px;">
        <div class="card-hd" style="margin-bottom:8px;">
          <div>
            <span class="modal-sub">Sky Multiplier</span>
            <h3 class="title" id="skyHud">Score: 0 • Best: 0</h3>
          </div>
          <button type="button" class="close-btn" id="skyCloseBtn">✕</button>
        </div>
        <canvas id="skyCanvas" width="380" height="520" style="width:100%;height:auto;border-radius:12px;border:1px solid var(--line);display:block;touch-action:none;background:#1b8ec2;"></canvas>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button type="button" class="btn-login" id="skyFlapBtn" style="flex:1;padding:10px;">FLAP / START</button>
          <button type="button" class="btn-register" id="skyExitBtn" style="padding:10px 14px;">EXIT</button>
        </div>
      </div>
    `;

    document.body.appendChild(modalEl);
    canvasEl = modalEl.querySelector("#skyCanvas");
    hudEl = modalEl.querySelector("#skyHud");

    modalEl.addEventListener("click", (e) => {
      if (e.target === modalEl) closeSkyGame();
    });
    modalEl.querySelector("#skyCloseBtn").addEventListener("click", closeSkyGame);
    modalEl.querySelector("#skyExitBtn").addEventListener("click", closeSkyGame);
    modalEl.querySelector("#skyFlapBtn").addEventListener("click", () => flapSky(true));
    canvasEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      flapSky(true);
    });

    window.addEventListener("keydown", (e) => {
      if (modalEl && modalEl.style.display === "flex" && e.code === "Space") {
        e.preventDefault();
        flapSky(true);
      }
    });
  }

  function setScrollLock(locked) {
    if (typeof window.setBgScrollLock === "function") {
      window.setBgScrollLock(locked);
      return;
    }
    document.documentElement.style.overflow = locked ? "hidden" : "";
    document.body.style.overflow = locked ? "hidden" : "";
  }

  function createScenery() {
    const clouds = [
      { x: 40, y: 78, s: 0.9, v: 0.35 },
      { x: 195, y: 52, s: 1.15, v: 0.25 },
      { x: 330, y: 108, s: 0.78, v: 0.45 }
    ];
    const buildings = [];
    let bx = 0;
    while (bx < 520) {
      const w = 38 + ((bx * 17) % 28);
      const h = 58 + ((bx * 29) % 72);
      buildings.push({ x: bx, w, h, lit: (bx % 3) === 0 });
      bx += w + 4;
    }
    return { clouds, buildings, groundOffset: 0, sunAngle: 0 };
  }

  function openSkyGame() {
    ensureModal();
    if (skyRaf) {
      cancelAnimationFrame(skyRaf);
      skyRaf = null;
    }
    const best = Number(localStorage.getItem(SKY_BEST_KEY) || 0);
    skyState = {
      running: false,
      over: false,
      score: 0,
      best,
      birdY: 220,
      birdVy: 0,
      wingPhase: 0,
      pipes: [],
      frame: 0,
      speed: 2.4,
      scenery: createScenery()
    };
    hudEl.textContent = `Score: 0 • Best: ${best}`;
    modalEl.style.display = "flex";
    setScrollLock(true);
    drawSky();
  }

  function closeSkyGame() {
    if (skyRaf) cancelAnimationFrame(skyRaf);
    skyRaf = null;
    if (modalEl) modalEl.style.display = "none";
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
    skyState.birdVy = -7.2;
    skyState.wingPhase = 0.6;
  }

  function birdYRange(y, r, topH, gap) {
    return (y - r < topH) || (y + r > topH + gap);
  }

  function stepScenery(s, canvasWidth) {
    const sc = s.scenery;
    const scrollFactor = s.over ? 0 : (s.running ? s.speed : 0.9);
    sc.sunAngle += 0.008;
    sc.groundOffset = (sc.groundOffset + (s.over ? 0 : (s.running ? s.speed : 1.1))) % 28;

    for (const c of sc.clouds) {
      c.x -= c.v + scrollFactor * 0.14;
      if (c.x < -90) {
        c.x = canvasWidth + 55;
        c.y = 42 + Math.random() * 95;
      }
    }

    const totalCityW = sc.buildings.reduce((acc, b) => acc + b.w + 4, 0);
    for (const b of sc.buildings) {
      b.x -= scrollFactor * 0.35;
      if (b.x + b.w < -10) {
        b.x += totalCityW;
      }
    }
  }

  function stepSky() {
    if (!skyState) return;
    const s = skyState;
    const canvas = canvasEl;
    const groundY = canvas.height - 68;

    stepScenery(s, canvas.width);

    if (!s.running || s.over) return;

    s.frame++;
    s.wingPhase += 0.34;
    s.birdVy += 0.36;
    s.birdY += s.birdVy;

    // Fair difficulty scaling
    s.speed = Math.min(5.2, 2.4 + s.score * 0.00025);
    const gap = Math.max(118, 152 - s.score * 0.003);

    if (s.frame % 92 === 1) {
      const topH = 55 + Math.random() * (groundY - gap - 120);
      s.pipes.push({ x: canvas.width + 12, topH, gap, passed: false });
    }

    const birdX = 88;
    const birdR = 14;
    for (const p of s.pipes) {
      p.x -= s.speed;
      if (!p.passed && p.x + 58 < birdX) {
        p.passed = true;
        s.score += 250;
        if (s.score > s.best) {
          s.best = s.score;
          localStorage.setItem(SKY_BEST_KEY, String(s.best));
        }
        hudEl.textContent = `Score: ${s.score} • Best: ${s.best}`;
      }
      const hitX = birdX + birdR > p.x && birdX - birdR < p.x + 58;
      if (hitX && birdYRange(s.birdY, birdR, p.topH, p.gap)) s.over = true;
    }
    s.pipes = s.pipes.filter((p) => p.x > -76);

    if (s.birdY + birdR >= groundY || s.birdY - birdR <= 0) s.over = true;
  }

  function drawSun(ctx, angle) {
    const sx = 316;
    const sy = 76;

    ctx.save();
    ctx.translate(sx, sy);

    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 56);
    glow.addColorStop(0, "rgba(255, 232, 148, 0.72)");
    glow.addColorStop(1, "rgba(255, 214, 92, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(angle);
    ctx.strokeStyle = "rgba(255, 236, 168, 0.78)";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
      ctx.lineTo(Math.cos(a) * 35, Math.sin(a) * 35);
      ctx.stroke();
    }
    ctx.restore();

    const sunGrad = ctx.createRadialGradient(-5, -5, 3, 0, 0, 22);
    sunGrad.addColorStop(0, "#fff8d6");
    sunGrad.addColorStop(1, "#f5b82e");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCloud(ctx, c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(c.s, c.s);
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.arc(18, -6, 22, 0, Math.PI * 2);
    ctx.arc(38, 0, 17, 0, Math.PI * 2);
    ctx.roundRect(-18, 0, 74, 18, 9);
    ctx.fill();
    ctx.restore();
  }

  function drawPipeColumn(ctx, x, y, w, h, isTop) {
    if (h <= 0) return;

    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, "#295c16");
    grad.addColorStop(0.22, "#79cf2a");
    grad.addColorStop(0.45, "#c5f263");
    grad.addColorStop(0.75, "#559f1c");
    grad.addColorStop(1, "#1e4410");

    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    // Subtle vertical gold highlight strip
    ctx.fillStyle = "rgba(245, 211, 136, 0.22)";
    ctx.fillRect(x + 9, y, 5, h);

    ctx.strokeStyle = "#16330b";
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x, y, w, h);

    // Flared pole cap/lip
    const capH = 22;
    const capX = x - 5;
    const capW = w + 10;
    const capY = isTop ? y + h - capH : y;

    const capGrad = ctx.createLinearGradient(capX, 0, capX + capW, 0);
    capGrad.addColorStop(0, "#245213");
    capGrad.addColorStop(0.24, "#88de33");
    capGrad.addColorStop(0.5, "#f5d388");
    capGrad.addColorStop(0.78, "#5aa61f");
    capGrad.addColorStop(1, "#1a3b0d");

    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.roundRect(capX, capY, capW, capH, 5);
    ctx.fill();
    ctx.strokeStyle = "#16330b";
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  function drawBird(ctx, x, y, vy, wingPhase) {
    const tilt = Math.max(-0.48, Math.min(0.82, vy * 0.065));

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // Tail feathers
    ctx.fillStyle = "#d98218";
    ctx.beginPath();
    ctx.moveTo(-13, -1);
    ctx.lineTo(-24, -8);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-24, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#2b1b09";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Bird body
    const bodyGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, 18);
    bodyGrad.addColorStop(0, "#fff0a8");
    bodyGrad.addColorStop(0.55, "#f5b82e");
    bodyGrad.addColorStop(1, "#c87a12");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b1b09";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Cream belly
    ctx.fillStyle = "rgba(255, 248, 220, 0.72)";
    ctx.beginPath();
    ctx.ellipse(1, 5, 10, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animated wing
    const wingLift = Math.sin(wingPhase) * 6;
    ctx.fillStyle = "#ffe28a";
    ctx.beginPath();
    ctx.ellipse(-4, 1 + wingLift * 0.4, 9.5, 5.5, -0.25 + wingLift * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b1b09";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Beak
    ctx.fillStyle = "#ff6b2b";
    ctx.beginPath();
    ctx.moveTo(13, -3);
    ctx.lineTo(24, 1);
    ctx.lineTo(13, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#2b1b09";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(6.5, -4, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b1b09";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = "#11141a";
    ctx.beginPath();
    ctx.arc(8.2, -4, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(9.1, -5.2, 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSky() {
    if (!skyState || !canvasEl) return;
    const ctx = canvasEl.getContext("2d");
    const s = skyState;

    stepSky();

    const w = canvasEl.width;
    const h = canvasEl.height;
    const groundY = h - 68;

    // Live sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, "#1578b8");
    skyGrad.addColorStop(0.58, "#4ec0ca");
    skyGrad.addColorStop(1, "#bdecf0");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, groundY);

    drawSun(ctx, s.scenery.sunAngle);

    for (const c of s.scenery.clouds) {
      drawCloud(ctx, c);
    }

    // Parallax city skyline
    for (const b of s.scenery.buildings) {
      const by = groundY - b.h;
      ctx.fillStyle = "#5d99ad";
      ctx.fillRect(b.x, by, b.w, b.h);
      ctx.fillStyle = "rgba(255, 244, 194, 0.42)";
      for (let wy = by + 8; wy < groundY - 12; wy += 14) {
        for (let wx = b.x + 6; wx < b.x + b.w - 8; wx += 12) {
          if (((wx + wy) % 3) !== 0) ctx.fillRect(wx, wy, 5, 7);
        }
      }
    }

    // Attractive poles
    for (const p of s.pipes) {
      drawPipeColumn(ctx, p.x, 0, 58, p.topH, true);
      drawPipeColumn(ctx, p.x, p.topH + p.gap, 58, groundY - (p.topH + p.gap), false);
    }

    // Ground & moving turf
    const soilGrad = ctx.createLinearGradient(0, groundY + 14, 0, h);
    soilGrad.addColorStop(0, "#e2d49b");
    soilGrad.addColorStop(1, "#b89c56");
    ctx.fillStyle = soilGrad;
    ctx.fillRect(0, groundY + 14, w, h - (groundY + 14));

    ctx.fillStyle = "#4fa321";
    ctx.fillRect(0, groundY, w, 14);

    ctx.fillStyle = "#88db35";
    for (let gx = -28 + s.scenery.groundOffset; gx < w + 28; gx += 28) {
      ctx.beginPath();
      ctx.moveTo(gx, groundY + 14);
      ctx.lineTo(gx + 10, groundY);
      ctx.lineTo(gx + 20, groundY);
      ctx.lineTo(gx + 10, groundY + 14);
      ctx.closePath();
      ctx.fill();
    }

    drawBird(ctx, 88, s.birdY, s.birdVy, s.wingPhase);

    if (!s.running && !s.over) {
      ctx.fillStyle = "rgba(12,15,21,0.62)";
      ctx.beginPath();
      ctx.roundRect(34, 206, w - 68, 70, 12);
      ctx.fill();
      ctx.strokeStyle = "rgba(245, 211, 136, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 14.5px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TAP OR PRESS SPACE TO FLAP", w / 2, 247);
    }

    if (s.over) {
      ctx.fillStyle = "rgba(12,15,21,0.78)";
      ctx.beginPath();
      ctx.roundRect(30, 192, w - 60, 108, 14);
      ctx.fill();
      ctx.strokeStyle = "#f5d388";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = "#f5d388";
      ctx.font = "900 20px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("GAME OVER", w / 2, 232);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 13.5px system-ui,sans-serif";
      ctx.fillText(`Score: ${s.score}  •  Tap FLAP to Retry`, w / 2, 267);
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
