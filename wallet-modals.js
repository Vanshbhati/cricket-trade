(() => {
  const SCANNER_URL = "https://via.placeholder.com/320x320.png?text=SCANNER+QR"; // Yahan apna scanner image URL daalo
  const KEYS = {
    bal: "w2e_demo_bal",
    deposits: "w2e_deposits_v1",
    withdrawals: "w2e_withdrawals_v1",
    lockedDeposit: "w2e_locked_deposit_v1",
    wagered: "w2e_wagered_v1"
  };

  const DEPOSIT_TIERS = [
    { amount: 200, bonus: 0 },
    { amount: 500, bonus: 200 },
    { amount: 1000, bonus: 350 },
    { amount: 2000, bonus: 700 },
    { amount: 5000, bonus: 2000 },
    { amount: 10000, bonus: 4000 }
  ];

  const loadJSON = (k, d) => {
    try { return JSON.parse(localStorage.getItem(k) || JSON.stringify(d)); }
    catch { return d; }
  };
  const saveJSON = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const getBal = () => Math.max(0, Number(localStorage.getItem(KEYS.bal) || 1000));
  const setBal = (n) => {
    const clean = Math.max(0, Math.floor(n));
    localStorage.setItem(KEYS.bal, String(clean));
    const pill = document.getElementById("balPill");
    if (pill) pill.textContent = `Bal: ${clean}`;
    const skyHud = document.getElementById("skyBalHud");
    if (skyHud) skyHud.textContent = `BAL ${clean}`;
  };

  // Game wagering hook: jab game mein bet lage toh yeh call karo
  window.W2EWallet = {
    recordBet(amount) {
      const amt = Math.max(0, Number(amount || 0));
      const cur = Number(localStorage.getItem(KEYS.wagered) || 0);
      localStorage.setItem(KEYS.wagered, String(cur + amt));
    },
    getBalance: getBal,
    setBalance: setBal
  };

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve("");
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  let selectedTier = DEPOSIT_TIERS[1]; // default 500
  let modalEl = null;

  function ensureStyles() {
    if (document.getElementById("w2eWalletCss")) return;
    const style = document.createElement("style");
    style.id = "w2eWalletCss";
    style.textContent = `
      .w2e-action-strip{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;padding:0 12px 10px;}
      .w2e-btn-dep{background:linear-gradient(180deg,#22c55e,#15803d);color:#fff;border:1.5px solid #86efac;border-radius:10px;padding:9px 10px;font-weight:900;font-size:12.5px;letter-spacing:.6px;cursor:pointer;}
      .w2e-btn-wd{background:linear-gradient(180deg,#f59e0b,#b45309);color:#0c0f15;border:1.5px solid #fde68a;border-radius:10px;padding:9px 10px;font-weight:900;font-size:12.5px;letter-spacing:.6px;cursor:pointer;}
      .w2e-btn-adm{background:#181e29;color:#f5d388;border:1.5px solid rgba(245,211,136,.5);border-radius:10px;padding:9px 10px;font-weight:800;font-size:11px;cursor:pointer;}
      .w2e-modal{position:fixed;inset:0;z-index:1200;display:none;background:rgba(6,9,14,.84);backdrop-filter:blur(4px);padding:14px;overflow-y:auto;}
      .w2e-card{max-width:460px;margin:16px auto;background:#111622;border:1.5px solid rgba(245,211,136,.55);border-radius:16px;padding:16px;color:#fff;font-family:system-ui,sans-serif;}
      .w2e-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0;}
      .w2e-tier{background:#1a2234;border:1.5px solid rgba(255,255,255,.16);border-radius:12px;padding:10px 6px;text-align:center;color:#fff;cursor:pointer;}
      .w2e-tier.active{border-color:#f5d388;background:rgba(245,211,136,.16);}
      .w2e-tier b{display:block;font-size:15px;}
      .w2e-tier span{display:block;font-size:10.5px;color:#86efac;margin-top:2px;}
      .w2e-input{width:100%;box-sizing:border-box;background:#0b0f18;border:1.5px solid rgba(255,255,255,.2);border-radius:10px;padding:10px 12px;color:#fff;font-size:13.5px;margin-top:6px;}
      .w2e-primary{width:100%;margin-top:12px;background:linear-gradient(180deg,#f5d388,#c7922b);color:#0c0f15;border:none;border-radius:12px;padding:12px;font-weight:900;font-size:14px;cursor:pointer;}
      .w2e-list{margin-top:14px;display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;}
      .w2e-row{background:#171f30;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:9px 11px;font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;}
      .badge-PENDING{color:#fde047;font-weight:800;}
      .badge-APPROVED{color:#4ade80;font-weight:800;}
      .badge-REJECTED{color:#f87171;font-weight:800;}
    `;
    document.head.appendChild(style);
  }

  function injectActionStrip() {
    if (document.getElementById("w2eActionStrip")) return;
    const strip = document.createElement("div");
    strip.id = "w2eActionStrip";
    strip.className = "w2e-action-strip";
    strip.innerHTML = `
      <button id="w2eOpenDeposit" type="button" class="w2e-btn-dep">DEPOSIT</button>
      <button id="w2eOpenWithdraw" type="button" class="w2e-btn-wd">WITHDRAW</button>
      <button id="w2eOpenAdmin" type="button" class="w2e-btn-adm">ADMIN</button>
    `;

    const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,div,section"));
    const featuredEl = headings.find((el) => /FEATURED GAMES/i.test((el.textContent || "").trim()) && el.children.length === 0);
    if (featuredEl && featuredEl.parentElement) {
      featuredEl.parentElement.insertBefore(strip, featuredEl);
    } else {
      document.body.prepend(strip);
    }

    strip.querySelector("#w2eOpenDeposit").addEventListener("click", () => openModal("deposit"));
    strip.querySelector("#w2eOpenWithdraw").addEventListener("click", () => openModal("withdraw"));
    strip.querySelector("#w2eOpenAdmin").addEventListener("click", () => openModal("admin"));
  }

  function renderHistory(type) {
    const items = loadJSON(type === "deposit" ? KEYS.deposits : KEYS.withdrawals, []);
    if (!items.length) return `<div style="color:#94a3b8;font-size:12px;margin-top:10px;">Koi ${type} record nahi hai.</div>`;
    return `
      <div class="w2e-list">
        ${items.map((it) => `
          <div class="w2e-row">
            <div>
              <div><b>₹${it.amount}</b> ${it.bonus ? `<span style="color:#86efac;">(+₹${it.bonus} bonus)</span>` : ""}</div>
              <div style="color:#94a3b8;font-size:11px;">${it.utr ? `UTR: ${it.utr}` : "Scanner Withdraw"} • ${it.time}</div>
            </div>
            <div class="badge-${it.status}">${it.status}</div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function openModal(tab, step = 1) {
    if (!modalEl) {
      modalEl = document.createElement("div");
      modalEl.className = "w2e-modal";
      document.body.appendChild(modalEl);
    }
    modalEl.style.display = "block";

    if (tab === "deposit") {
      if (step === 1) {
        modalEl.innerHTML = `
          <div class="w2e-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <h3 style="margin:0;color:#f5d388;">DEPOSIT AMOUNT</h3>
              <button id="w2eClose" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;">✕</button>
            </div>
            <div class="w2e-grid">
              ${DEPOSIT_TIERS.map((t, i) => `
                <button type="button" class="w2e-tier ${selectedTier.amount === t.amount ? "active" : ""}" data-idx="${i}">
                  <b>₹${t.amount}</b>
                  <span>${t.bonus ? `Bonus ₹${t.bonus}` : "No Bonus"}</span>
                </button>
              `).join("")}
            </div>
            <button id="w2eContinueDep" type="button" class="w2e-primary">CONTINUE (₹${selectedTier.amount})</button>
            <div style="margin-top:14px;font-size:12.5px;font-weight:800;color:#cbd5e1;">MY DEPOSITS</div>
            ${renderHistory("deposit")}
          </div>
        `;
        modalEl.querySelectorAll(".w2e-tier").forEach((btn) => {
          btn.addEventListener("click", () => {
            selectedTier = DEPOSIT_TIERS[Number(btn.dataset.idx)];
            openModal("deposit", 1);
          });
        });
        modalEl.querySelector("#w2eContinueDep").addEventListener("click", () => openModal("deposit", 2));
      } else {
        modalEl.innerHTML = `
          <div class="w2e-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <h3 style="margin:0;color:#f5d388;">SCAN & PAY • ₹${selectedTier.amount}</h3>
              <button id="w2eClose" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;">✕</button>
            </div>
            <div style="text-align:center;margin:12px 0;">
              <img src="${SCANNER_URL}" alt="Payment Scanner" style="width:200px;height:200px;border-radius:12px;border:2px solid #f5d388;object-fit:cover;" />
              <div style="font-size:12px;color:#86efac;margin-top:6px;">Bonus on approval: ₹${selectedTier.bonus}</div>
            </div>
            <label style="font-size:12px;color:#cbd5e1;">Upload Payment Screenshot</label>
            <input id="depProof" type="file" accept="image/*" class="w2e-input" />
            <label style="font-size:12px;color:#cbd5e1;display:block;margin-top:10px;">UTR / Reference Number</label>
            <input id="depUtr" type="text" placeholder="12-digit UTR daalein" class="w2e-input" />
            <button id="depSubmit" type="button" class="w2e-primary">SUBMIT DEPOSIT (PENDING)</button>
            <button id="depBack" type="button" style="width:100%;margin-top:8px;background:#1e293b;color:#fff;border:none;border-radius:10px;padding:10px;cursor:pointer;">BACK</button>
          </div>
        `;
        modalEl.querySelector("#depBack").addEventListener("click", () => openModal("deposit", 1));
        modalEl.querySelector("#depSubmit").addEventListener("click", async () => {
          const utr = modalEl.querySelector("#depUtr").value.trim();
          const file = modalEl.querySelector("#depProof").files[0];
          if (!utr) return alert("Please UTR number daalein.");
          const proofUrl = await fileToDataUrl(file);
          const list = loadJSON(KEYS.deposits, []);
          list.unshift({
            id: "DEP-" + Date.now(),
            amount: selectedTier.amount,
            bonus: selectedTier.bonus,
            utr,
            proofUrl,
            status: "PENDING",
            time: new Date().toLocaleTimeString()
          });
          saveJSON(KEYS.deposits, list);
          openModal("deposit", 1);
        });
      }
    } else if (tab === "withdraw") {
      const locked = Number(localStorage.getItem(KEYS.lockedDeposit) || 0);
      const wagered = Number(localStorage.getItem(KEYS.wagered) || 0);
      const canWithdraw = wagered >= locked;

      modalEl.innerHTML = `
        <div class="w2e-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3 style="margin:0;color:#f5d388;">WITHDRAW (MIN ₹500)</h3>
            <button id="w2eClose" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;">✕</button>
          </div>
          <div style="margin-top:8px;font-size:12px;color:#cbd5e1;">
            Balance: <b>₹${getBal()}</b> • Game Played: <b>₹${wagered}</b> / Required: <b>₹${locked}</b>
          </div>
          ${!canWithdraw ? `
            <div style="margin-top:10px;background:rgba(239,68,68,.16);border:1px solid #f87171;border-radius:10px;padding:9px;font-size:12px;color:#fecaca;">
              Rule alert: Deposit kiya hua paisa bina game mein lagaye withdraw nahi ho sakta.
            </div>
          ` : ""}
          <label style="font-size:12px;color:#cbd5e1;display:block;margin-top:10px;">Amount (Min 500)</label>
          <input id="wdAmt" type="number" min="500" placeholder="500" class="w2e-input" />
          <label style="font-size:12px;color:#cbd5e1;display:block;margin-top:10px;">Upload Your Scanner / QR</label>
          <input id="wdQr" type="file" accept="image/*" class="w2e-input" />
          <button id="wdSubmit" type="button" class="w2e-primary">REQUEST WITHDRAW</button>
          <div style="margin-top:14px;font-size:12.5px;font-weight:800;color:#cbd5e1;">MY WITHDRAWALS</div>
          ${renderHistory("withdraw")}
        </div>
      `;
      modalEl.querySelector("#wdSubmit").addEventListener("click", async () => {
        const amt = Number(modalEl.querySelector("#wdAmt").value || 0);
        const file = modalEl.querySelector("#wdQr").files[0];
        if (!canWithdraw) return alert("Rule ke khilaf hai: pehle deposit amount game mein lagayein.");
        if (amt < 500) return alert("Minimum withdrawal ₹500 hai.");
        if (amt > getBal()) return alert("Insufficient balance.");
        if (!file) return alert("Apna scanner/QR upload karein.");
        const qrUrl = await fileToDataUrl(file);
        setBal(getBal() - amt);
        const list = loadJSON(KEYS.withdrawals, []);
        list.unshift({
          id: "WD-" + Date.now(),
          amount: amt,
          qrUrl,
          status: "PENDING",
          time: new Date().toLocaleTimeString()
        });
        saveJSON(KEYS.withdrawals, list);
        openModal("withdraw");
      });
    } else {
      const deps = loadJSON(KEYS.deposits, []);
      const wds = loadJSON(KEYS.withdrawals, []);
      modalEl.innerHTML = `
        <div class="w2e-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3 style="margin:0;color:#f5d388;">ADMIN APPROVALS (LOCAL)</h3>
            <button id="w2eClose" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;">✕</button>
          </div>
          <div style="margin-top:10px;font-size:12px;font-weight:800;">DEPOSITS</div>
          <div class="w2e-list">
            ${deps.map((d, i) => `
              <div class="w2e-row">
                <div><b>₹${d.amount}</b> (+₹${d.bonus}) • UTR ${d.utr} <span class="badge-${d.status}">${d.status}</span></div>
                <div style="display:flex;gap:6px;">
                  <button data-dep-ok="${i}" style="background:#16a34a;color:#fff;border:none;border-radius:6px;padding:4px 8px;cursor:pointer;">Approve</button>
                  <button data-dep-no="${i}" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 8px;cursor:pointer;">Reject</button>
                </div>
              </div>
            `).join("") || `<div style="color:#94a3b8;font-size:12px;">Koi deposit nahi.</div>`}
          </div>
          <div style="margin-top:12px;font-size:12px;font-weight:800;">WITHDRAWALS</div>
          <div class="w2e-list">
            ${wds.map((w, i) => `
              <div class="w2e-row">
                <div><b>₹${w.amount}</b> <span class="badge-${w.status}">${w.status}</span></div>
                <div style="display:flex;gap:6px;">
                  <button data-wd-ok="${i}" style="background:#16a34a;color:#fff;border:none;border-radius:6px;padding:4px 8px;cursor:pointer;">Approve</button>
                  <button data-wd-no="${i}" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:4px 8px;cursor:pointer;">Reject</button>
                </div>
              </div>
            `).join("") || `<div style="color:#94a3b8;font-size:12px;">Koi withdrawal nahi.</div>`}
          </div>
        </div>
      `;
      modalEl.querySelectorAll("[data-dep-ok]").forEach((b) => b.addEventListener("click", () => {
        const list = loadJSON(KEYS.deposits, []);
        const item = list[Number(b.dataset.depOk)];
        if (item && item.status === "PENDING") {
          item.status = "APPROVED";
          setBal(getBal() + item.amount + item.bonus);
          const locked = Number(localStorage.getItem(KEYS.lockedDeposit) || 0);
          localStorage.setItem(KEYS.lockedDeposit, String(locked + item.amount));
          saveJSON(KEYS.deposits, list);
          openModal("admin");
        }
      }));
      modalEl.querySelectorAll("[data-dep-no]").forEach((b) => b.addEventListener("click", () => {
        const list = loadJSON(KEYS.deposits, []);
        if (list[Number(b.dataset.depNo)]) list[Number(b.dataset.depNo)].status = "REJECTED";
        saveJSON(KEYS.deposits, list);
        openModal("admin");
      }));
      modalEl.querySelectorAll("[data-wd-ok]").forEach((b) => b.addEventListener("click", () => {
        const list = loadJSON(KEYS.withdrawals, []);
        if (list[Number(b.dataset.wdOk)]) list[Number(b.dataset.wdOk)].status = "APPROVED";
        saveJSON(KEYS.withdrawals, list);
        openModal("admin");
      }));
      modalEl.querySelectorAll("[data-wd-no]").forEach((b) => b.addEventListener("click", () => {
        const list = loadJSON(KEYS.withdrawals, []);
        const item = list[Number(b.dataset.wdNo)];
        if (item && item.status === "PENDING") {
          item.status = "REJECTED";
          setBal(getBal() + item.amount);
          saveJSON(KEYS.withdrawals, list);
          openModal("admin");
        }
      }));
    }

    modalEl.querySelector("#w2eClose").addEventListener("click", () => {
      modalEl.style.display = "none";
    });
  }

  function init() {
    ensureStyles();
    injectActionStrip();
    setBal(getBal());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
