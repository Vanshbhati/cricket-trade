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
        <canvas id="skyCanvas" width="380" height="520" style="width:100%;height:auto;border-radius:12px;border:1px solid var(--line);display:block;touch-action:none;background:#4ec0ca;"></canvas>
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
    canvasEl.addEventListener("pointerdown", () => flapSky(true));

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

  function openSkyGame() {
    ensureModal();
    const best = Number(localStorage.getItem(SKY_BEST_KEY) || 0);
    skyState = {
      running: false,
      over: false,
      score: 0,
      best,
      birdY: 220,
      birdVy: 0,
      pipes: [],
      frame: 0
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
  }

  function birdYRange(y, r, topH, gap) {
    return (y - r < topH) || (y + r > topH + gap);
  }

  function stepSky() {
    if (!skyState || !skyState.running || skyState.over) return;
    const s = skyState;
    const groundY = canvasEl.height - 68;

    s.frame++;
    s.birdVy += 0.36;
    s.birdY += s.birdVy;

    // Fair difficulty scaling (no forced out)
    const speed = Math.min(5.2, 2.4 + s.score * 0.00025);
    const gap = Math.max(118, 152 - s.score * 0.003);

    if (s.frame % 92 === 1) {
      const topH = 55 + Math.random() * (groundY - gap - 120);
      s.pipes.push({ x: canvasEl.width + 10, topH, gap, passed: false });
    }

    const birdX = 86;
    const birdR = 14;
    for (const p of s.pipes) {
      p.x -= speed;
      if (!p.passed && p.x + 56 < birdX) {
        p.passed = true;
        s.score += 250;
        if (s.score > s.best) {
          s.best = s.score;
          localStorage.setItem(SKY_BEST_KEY, String(s.best));
        }
        hudEl.textContent = `Score: ${s.score} • Best: ${s.best}`;
      }
      const hitX = birdX + birdR > p.x && birdX - birdR < p.x + 56;
      if (hitX && birdYRange(s.birdY, birdR, p.topH, p.gap)) s.over = true;
    }
    s.pipes = s.pipes.filter((p) => p.x > -70);

    if (s.birdY + birdR >= groundY || s.birdY - birdR <= 0) s.over = true;
  }

  function drawSky() {
    if (!skyState || !canvasEl) return;
    const ctx = canvasEl.getContext("2d");
    const s = skyState;

    stepSky();

    const groundY = canvasEl.height - 68;
    ctx.fillStyle = "#4ec0ca";
    ctx.fillRect(0, 0, canvasEl.width, groundY);

    ctx.fillStyle = "#9be0c5";
    for (let x = 0; x < canvasEl.width; x += 48) {
      const h = 55 + ((x * 13) % 45);
      ctx.fillRect(x, groundY - h, 40, h);
    }

    for (const p of s.pipes) {
      ctx.fillStyle = "#73bf2e";
      ctx.fillRect(p.x, 0, 56, p.topH);
      ctx.fillRect(p.x, p.topH + p.gap, 56, groundY - (p.topH + p.gap));
      ctx.strokeStyle = "#2d5211";
      ctx.lineWidth = 3;
      ctx.strokeRect(p.x, 0, 56, p.topH);
      ctx.strokeRect(p.x, p.topH + p.gap, 56, groundY - (p.topH + p.gap));
    }

    ctx.fillStyle = "#ded895";
    ctx.fillRect(0, groundY, canvasEl.width, canvasEl.height - groundY);
    ctx.fillStyle = "#558c22";
    ctx.fillRect(0, groundY, canvasEl.width, 12);

    ctx.fillStyle = "#f5d388";
    ctx.beginPath();
    ctx.arc(86, s.birdY, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0c0f15";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (!s.running && !s.over) {
      ctx.fillStyle = "rgba(12,15,21,0.55)";
      ctx.fillRect(36, 210, canvasEl.width - 72, 68);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 15px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("TAP OR PRESS SPACE TO FLAP", canvasEl.width / 2, 250);
    }

    if (s.over) {
      ctx.fillStyle = "rgba(12,15,21,0.72)";
      ctx.fillRect(34, 195, canvasEl.width - 68, 104);
      ctx.fillStyle = "#f5d388";
      ctx.font = "800 20px system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("GAME OVER", canvasEl.width / 2, 234);
      ctx.fillStyle = "#ffffff";
      ctx.font = "600 14px system-ui,sans-serif";
      ctx.fillText(`Score: ${s.score}  •  Tap FLAP to Retry`, canvasEl.width / 2, 268);
    }

    skyRaf = requestAnimationFrame(drawSky);
  }

  window.SkyMultiplierGame = { open: openSkyGame, close: closeSkyGame };

  if (typeof window.selectGame === "function") {
    const origSelectGame = window.selectGame;
    window.selectGame = function (id) {
      if (id === "flappy") {
        if (typeof window.GAMES !== "undefined" && typeof window.renderLobby === "function") {
          window.activeGame = window.GAMES[0];
          window.renderLobby();
        }
        if (!window.user) {
          if (window.statusToast) {
            window.statusToast.style.display = "block";
            window.statusToast.textContent = "PLEASE LOG IN AND SIGN UP";
          }
          return;
        }
        openSkyGame();
        return;
      }
      origSelectGame(id);
      if (window.statusToast) window.statusToast.textContent = "LOCKED • COMING SOON";
    };
  }
})();
